import { StrictMode, type ComponentProps } from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DatePicker, type DateEntry } from "../custom/date-picker";

const box = (part: 1 | 2 = 1) => screen.getByTestId(`d_calendar_input_${part}`);
const segment = (type: string, part: 1 | 2 = 1) =>
  box(part).querySelector<HTMLElement>(`[data-type="${type}"]`)!;

type Options = Partial<ComponentProps<typeof DatePicker>> & { strict?: boolean };

async function setup({ strict, ...props }: Options = {}) {
  const user = userEvent.setup();
  const entries: DateEntry[] = [];
  const onCalendarDateChange = jest.fn();
  const picker = (
    <>
      <DatePicker
        id="d"
        locale="en-GB"
        emitOnMount={false}
        defaultValue={new Date(2026, 11, 31, 10, 30)}
        onCalendarDateChange={onCalendarDateChange}
        onClear={() => {}}
        onEntryChange={(entry) => entries.push(entry)}
        {...props}
      />
      <button>next</button>
    </>
  );
  render(strict ? <StrictMode>{picker}</StrictMode> : picker);
  await waitFor(() => expect(segment("day")).toBeTruthy());
  await act(async () => {});
  return {
    user,
    entries,
    onCalendarDateChange,
    last: () => entries.at(-1),
    leave: () => user.click(screen.getByRole("button", { name: "next" })),
    type: async (type: string, keys: string, part?: 1 | 2) => {
      await user.click(segment(type, part));
      await user.keyboard(keys);
    },
  };
}

describe.each([
  ["a date", {}],
  ["a date in StrictMode", { strict: true }],
  ["a date with a time", { useTime: true }],
] as const)("onEntryChange of %s", (_name, options) => {
  const time = "useTime" in options ? " 10:30" : "";

  it("reports nothing on mount", async () => {
    const { entries } = await setup(options);
    expect(entries).toEqual([]);
  });

  it("tells a day that does not exist, and that the picker changed it", async () => {
    const { type, leave, last } = await setup(options);
    await type("month", "02");
    expect(last()).toEqual({ status: "impossible", text: `31/02/2026${time}` });

    await leave();
    expect(last()).toEqual({
      status: "adjusted",
      text: `28/02/2026${time}`,
      typedText: `31/02/2026${time}`,
    });
  });

  it("tells a date with a part missing", async () => {
    const { type, leave, last } = await setup(options);
    await type("day", "{Backspace}{Backspace}");
    expect(last()).toEqual({ status: "incomplete", text: `dd/12/2026${time}` });

    await leave();
    expect(last()?.status).toBe("incomplete");
  });

  it("tells a year that is not typed to the end", async () => {
    const { type, user, last } = await setup(options);
    await type("year", "{Backspace}{Backspace}");
    expect(last()?.status).toBe("incomplete");
    await user.keyboard("27");
    expect(last()).toEqual({ status: "complete", text: `31/12/2027${time}` });
  });

  it("tells an empty box", async () => {
    const { type, last } = await setup(options);
    for (const part of ["day", "month", "year"])
      await type(part, "{Backspace}{Backspace}{Backspace}{Backspace}");
    expect(last()?.status).toBe("empty");
  });
});

describe("what counts as adjusted", () => {
  it("is not the user's own way to the same day", async () => {
    const { type, user, leave, last } = await setup();
    await type("month", "02");
    await user.click(segment("day"));
    await user.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}");
    expect(last()).toEqual({ status: "complete", text: "28/02/2026" });
    await leave();
    expect(last()).toEqual({ status: "complete", text: "28/02/2026" });
  });

  it("is not a step to another part of the box", async () => {
    const { type, user, last } = await setup();
    await type("month", "02");
    await user.click(segment("year"));
    expect(last()?.status).toBe("impossible");
    await type("month", "03");
    expect(last()).toEqual({ status: "complete", text: "31/03/2026" });
  });

  it("is also a correction back to the stored day, which reports no value", async () => {
    const { type, leave, last, onCalendarDateChange } = await setup({
      defaultValue: new Date(2026, 1, 28),
    });
    await type("day", "{ArrowUp}");
    expect(last()?.status).toBe("impossible");
    await leave();
    expect(last()).toEqual({
      status: "adjusted",
      text: "28/02/2026",
      typedText: "29/02/2026",
    });
    expect(onCalendarDateChange).not.toHaveBeenCalled();
  });

  it("comes from going on to the time, too", async () => {
    const { type, user, last } = await setup({ useTime: true });
    await type("month", "02");
    await user.click(segment("hour", 2));
    expect(last()?.status).toBe("adjusted");
    // The user goes on with the time and may not have seen what became of the day.
    await user.keyboard("1145");
    expect(last()).toEqual({
      status: "adjusted",
      text: "28/02/2026 11:45",
      typedText: "31/02/2026 11:45",
    });
    await user.keyboard("{Backspace}{Backspace}");
    expect(last()?.status).toBe("incomplete");
    await user.keyboard("50");
    expect(last()?.status).toBe("adjusted");
    await type("day", "{ArrowDown}");
    expect(last()).toEqual({ status: "complete", text: "27/02/2026 11:50" });
  });

  it("ends when the user changes a part", async () => {
    const { type, leave, last } = await setup();
    await type("month", "02");
    await leave();
    await type("day", "{ArrowDown}");
    expect(last()).toEqual({ status: "complete", text: "27/02/2026" });
  });

  it.each([28, 12])("ends when the user picks day %i", async (day) => {
    const { type, user, leave, last } = await setup();
    await type("month", "02");
    await leave();
    expect(last()?.status).toBe("adjusted");
    await user.click(screen.getByTestId("d_calendar_icon"));
    await user.click(
      await screen.findByRole("button", {
        name: new RegExp(`\\b${day} February 2026`),
      })
    );
    expect(last()).toEqual({ status: "complete", text: `${day}/02/2026` });
  });
});

describe("the rest of the box", () => {
  it("is incomplete with a part of the time missing", async () => {
    const { type, last } = await setup({ useTime: true });
    await type("minute", "{Backspace}{Backspace}", 2);
    expect(last()?.status).toBe("incomplete");
    await type("minute", "45", 2);
    expect(last()).toEqual({ status: "complete", text: "31/12/2026 10:45" });
  });

  it("does not take the year of another calendar for a short one", async () => {
    const { type, last } = await setup({ locale: "ja-JP-u-ca-japanese" });
    await type("day", "{ArrowDown}");
    expect(last()?.status).toBe("complete");
  });

  it("goes back to its last date without onClear, and says so", async () => {
    const { type, last } = await setup({ onClear: undefined });
    for (const part of ["day", "month", "year"])
      await type(part, "{Backspace}{Backspace}{Backspace}{Backspace}");
    // The first Backspace on "31" made it the 3rd.
    expect(last()).toEqual({ status: "complete", text: "03/12/2026" });
  });

  it("keeps a year below 100 as typed, with a time", async () => {
    const onChange = jest.fn();
    const { type } = await setup({ useTime: true, onChange });
    await type("year", "{Backspace}{Backspace}");
    const date = onChange.mock.calls.at(-1)[0] as Date;
    expect([
      date.getFullYear(),
      date.getMonth(),
      date.getDate(),
      date.getHours(),
      date.getMinutes(),
    ]).toEqual([20, 11, 31, 10, 30]);
  });
});
