import { StrictMode, type ComponentProps } from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  DatePicker,
  type DateEntry,
  DateRangePicker,
  type DateRangeEntry,
} from "../custom/date-picker";

type End = "start" | "end";
const box = (end: End) =>
  screen.getAllByTestId("r_calendar_input_2")[end === "start" ? 0 : 1]!;
const part = (end: End, type: string) =>
  box(end).querySelector<HTMLElement>(`[data-type="${type}"]`)!;
const shown = (end: End) =>
  ["day", "month", "year"].map((type) => part(end, type).textContent).join("/");

type Props = Partial<ComponentProps<typeof DateRangePicker>>;

async function setup({ strict, ...props }: Props & { strict?: boolean } = {}) {
  const user = userEvent.setup();
  const entries: DateRangeEntry[] = [];
  const onChange = jest.fn();
  const onClear = jest.fn();
  const picker = (
    <>
      <DateRangePicker
        id="r"
        locale="en-GB"
        emitOnMount={false}
        onChange={onChange}
        onClear={onClear}
        onEntryChange={(entry) => entries.push(entry)}
        {...props}
      />
      <button>next</button>
    </>
  );
  render(strict ? <StrictMode>{picker}</StrictMode> : picker);
  await waitFor(() => expect(part("start", "day")).toBeTruthy());
  await act(async () => {});
  return {
    user,
    entries,
    onChange,
    onClear,
    last: () => entries.at(-1)!,
    statuses: () => {
      const { start, end } = entries.at(-1)!;
      return [start.status, end.status];
    },
    leave: () => user.click(screen.getByRole("button", { name: "next" })),
    type: async (end: End, type: string, keys: string) => {
      await user.click(part(end, type));
      await user.keyboard(keys);
    },
    // One key more, and the focus goes to the part before: the other box.
    emptyEnd: async () => {
      for (const [type, keys] of [["year", 4], ["month", 1], ["day", 2]] as const) {
        await user.click(part("end", type));
        await user.keyboard("{Backspace}".repeat(keys));
      }
    },
  };
}

const MAY = {
  defaultValues: { start: new Date(2026, 4, 1), end: new Date(2026, 4, 10) },
};

describe.each([false, true])("DateRangePicker entry (StrictMode %s)", (strict) => {
  it("reports nothing on mount", async () => {
    const { entries, onChange } = await setup({ ...MAY, strict });
    expect(entries).toEqual([]);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("tells what both boxes hold while one is typed", async () => {
    const { type, last, statuses } = await setup({ strict });
    await type("start", "day", "0105");
    expect(statuses()).toEqual(["incomplete", "empty"]);
    await type("start", "year", "2026");
    expect(last()).toEqual({
      start: { status: "complete", text: "01/05/2026" },
      end: { status: "empty", text: "dd/mm/yyyy" },
    });
  });

  it("keeps an emptied end empty, and the other end as it is", async () => {
    const { emptyEnd, onClear, onChange, statuses } = await setup({ ...MAY, strict });
    await emptyEnd();
    expect(shown("start")).toBe("01/05/2026");
    expect(shown("end")).toBe("dd/mm/yyyy");
    expect(statuses()).toEqual(["complete", "empty"]);
    expect(onClear).toHaveBeenCalledTimes(1);
    expect(onChange).not.toHaveBeenCalledWith(
      expect.objectContaining({ end: undefined })
    );
  }, 20000);
});

it("reports the range on mount unless told not to", async () => {
  const { onChange } = await setup({ ...MAY, emitOnMount: undefined });
  expect(onChange).toHaveBeenCalledWith(MAY.defaultValues);
});

it("brings the last range back without onClear", async () => {
  const { emptyEnd } = await setup({ ...MAY, onClear: undefined });
  await emptyEnd();
  expect(shown("end")).not.toContain("d");
  expect(shown("start")).toBe("01/05/2026");
}, 20000);

it("tells that the picker changed a day, for that end only", async () => {
  const { type, leave, last } = await setup(MAY);
  await type("end", "day", "31");
  await type("end", "month", "02");
  expect(last().end.status).toBe("impossible");
  await leave();
  expect(last()).toEqual({
    start: { status: "complete", text: "01/05/2026" },
    end: {
      status: "adjusted",
      text: "28/02/2026",
      typedText: "31/02/2026",
    },
  });
});

it("takes a leap day typed into the start", async () => {
  const { type, last } = await setup();
  await type("start", "day", "29022024");
  expect(shown("start")).toBe("29/02/2024");
  expect(last().start.status).toBe("complete");
});

it("takes the whole year of an impossible day typed into the start", async () => {
  const { type, last } = await setup();
  await type("start", "day", "31022026");
  expect(last().start).toEqual({
    status: "adjusted",
    text: "28/02/2026",
    typedText: "31/02/2026",
  });
});

it("reports the year 20 as it is, not as 1920", async () => {
  const { type, onChange } = await setup(MAY);
  await type("end", "year", "20");
  expect(onChange.mock.lastCall[0].end.getFullYear()).toBe(20);
});

it("takes a pick in the calendar for the user's own days", async () => {
  const { type, leave, user, statuses } = await setup(MAY);
  await type("end", "day", "31");
  await type("end", "month", "02");
  await leave();
  expect(statuses()).toEqual(["complete", "adjusted"]);
  await user.click(screen.getByTestId("r_calendar_icon"));
  const days = await screen.findAllByRole("button", { name: /1[25] May 2026/ });
  for (const day of days) await user.click(day);
  expect(shown("end")).toBe("15/05/2026");
  expect(statuses()).toEqual(["complete", "complete"]);
}, 20000);

it("does not turn from uncontrolled to controlled", async () => {
  const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
  const { type } = await setup();
  await type("start", "day", "01052026");
  await type("end", "day", "10052026");
  expect(shown("end")).toBe("10/05/2026");
  expect(warn).not.toHaveBeenCalledWith(expect.stringContaining("controlled"));
  warn.mockRestore();
});

it("takes a leap day typed into a date with a time", async () => {
  const user = userEvent.setup();
  const entries: DateEntry[] = [];
  render(
    <DatePicker
      id="t"
      locale="en-GB"
      useTime
      onEntryChange={(entry) => entries.push(entry)}
    />
  );
  const date = screen.getByTestId("t_calendar_input_1");
  await waitFor(() =>
    expect(date.querySelector('[data-type="day"]')).toBeTruthy()
  );
  await user.click(date.querySelector('[data-type="day"]')!);
  await user.keyboard("29022024");
  expect(date.textContent).toContain("2024");
  expect(entries.at(-1)!.text).toContain("29/02/2024");
});
