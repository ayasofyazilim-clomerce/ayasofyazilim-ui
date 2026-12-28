import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode, type ReactNode } from "react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "../components/dialog";
import { FilterValueEditor } from "../custom/master-data-grid/components/filters/filter-value-editor";
import { ServerFilterBar } from "../custom/master-data-grid/components/filters/server-filter-bar";
import { ServerFilterContent } from "../custom/master-data-grid/components/filters/server-filter";
import type {
  MasterDataGridConfig,
  ServerFilterConfig,
} from "../custom/master-data-grid/types";

// A range filter applied dates its box only passed through, and dropped an
// unfinished one without a word. The panel sent the date from before.

const push = jest.fn();
let search = new URLSearchParams();

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: (...args: unknown[]) => push(...args) }),
  usePathname: () => "/orders",
  useSearchParams: () => search,
}));

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
    addListener: jest.fn(),
    removeListener: jest.fn(),
    dispatchEvent: jest.fn(),
  })) as unknown as typeof window.matchMedia;
});

beforeEach(() => {
  push.mockClear();
  search = new URLSearchParams();
});

const span: ServerFilterConfig = {
  type: "date-range",
  key: "span",
  keyFrom: "from",
  keyTo: "to",
  label: "Span",
  placeholder: "Any",
};
const due: ServerFilterConfig = {
  type: "date",
  key: "due",
  label: "Due",
  placeholder: "Any",
};
const status: ServerFilterConfig = {
  type: "string",
  key: "status",
  label: "Status",
  placeholder: "Any",
};

const configOf = (
  filters: ServerFilterConfig[],
  more?: Partial<MasterDataGridConfig<object>>
): MasterDataGridConfig<object> => ({
  localization: { locale: "en-GB", timeZone: "UTC", lang: "en" },
  locale: "en-GB",
  schema: { type: "object", properties: { name: { type: "string" } } },
  serverFilters: filters,
  ...more,
});

const may = (day: number) => new Date(2026, 4, day).toISOString();
const MAY = { from: may(1), to: may(10) };
type End = "start" | "end";
const input = (end: End) =>
  screen.queryAllByTestId("span_calendar_input_2")[end === "start" ? 0 : 1];
const part = (end: End, type: string) =>
  input(end)!.querySelector<HTMLElement>(`[data-type="${type}"]`)!;
const shown = (end: End) =>
  ["day", "month", "year"].map((type) => part(end, type).textContent).join("/");
const chip = () => screen.queryByTestId("server-filter-chip-span");
const pushed = () =>
  push.mock.calls.map(([url]) => {
    const query = new URLSearchParams(String(url).split("?")[1]);
    return [query.get("from"), query.get("to")];
  });
const message = () => screen.queryByRole("alert")?.textContent ?? null;
const WHOLE = "Enter the whole date.";

const waitForPicker = () =>
  act(async () => {
    await screen.findAllByTestId(/_calendar_input_/, {}, { timeout: 30000 });
  });

async function open(
  applied?: Record<string, string>,
  {
    strict,
    children,
    ...config
  }: Partial<MasterDataGridConfig<object>> & {
    strict?: boolean;
    children?: ReactNode;
  } = {}
) {
  if (applied) search = new URLSearchParams(applied);
  const user = userEvent.setup();
  const bar = (
    <>
      <ServerFilterBar config={configOf([span, status], config)} />
      <button type="button">Outside</button>
      <input aria-label="Other field" />
      {children}
    </>
  );
  render(strict ? <StrictMode>{bar}</StrictMode> : bar);
  if (chip()) {
    await user.click(chip()!);
  } else {
    await user.click(screen.getByTestId("server-filter-add"));
    await user.click(screen.getByTestId("server-filter-option-span"));
  }
  await waitForPicker();
  await user.click(part("start", "day"));
  return user;
}

const clickOutside = async (user: ReturnType<typeof userEvent.setup>) => {
  // The first press outside a date part only takes the focus out of it.
  await user.click(screen.getByText("Outside", { ignore: "[hidden]" }));
  if (input("start") && !message())
    await user.click(screen.getByText("Outside"));
};

const emptyEnd = async (user: ReturnType<typeof userEvent.setup>, end: End) => {
  for (const [type, keys] of [
    ["year", 4],
    ["month", 1],
    ["day", end === "start" ? 1 : 2],
  ] as const) {
    await user.click(part(end, type));
    await user.keyboard("{Backspace}".repeat(keys));
  }
};

describe("typing in a date-range chip", () => {
  it.each([false, true])(
    "applies a typed range once on Enter (StrictMode %s)",
    async (strict) => {
      const user = await open(undefined, { strict });
      await user.keyboard("0105202610052026");
      expect(push).not.toHaveBeenCalled();
      await user.keyboard("{Enter}");
      expect(pushed()).toEqual([[MAY.from, MAY.to]]);
      expect(input("start")).toBeUndefined();
    },
    60000
  );

  it("applies a typed range once when the editor closes", async () => {
    const user = await open();
    await user.keyboard("0105202610052026");
    await clickOutside(user);
    expect(pushed()).toEqual([[MAY.from, MAY.to]]);
  }, 60000);

  it.each([
    ["the year is not whole", "01052026100520", WHOLE],
    ["one end is missing", "01052026", "Enter both dates."],
    [
      "the end is before the start",
      "1005202601052026",
      "The end date is before the start date.",
    ],
  ])("stays open and says that %s; Escape leaves", async (_name, keys, text) => {
    const user = await open();
    await user.keyboard(keys);
    expect(message()).toBeNull();
    await clickOutside(user);
    expect(message()).toBe(text);
    expect(input("start")).toBeTruthy();
    await user.keyboard("{Escape}");
    expect(chip()).toBeNull();
    expect(push).not.toHaveBeenCalled();
  }, 60000);

  it("goes to the end that is at fault on Enter", async () => {
    const user = await open(MAY);
    await user.click(part("start", "year"));
    await user.keyboard("{Backspace}");
    await user.click(part("end", "day"));
    await user.keyboard("{Enter}");
    expect(message()).toBe(WHOLE);
    expect(part("start", "day")).toHaveFocus();
  }, 60000);

  it("goes to the empty end on Enter", async () => {
    const user = await open();
    await user.keyboard("01052026");
    await user.click(part("start", "day"));
    await user.keyboard("{Enter}");
    expect(message()).toBe("Enter both dates.");
    expect(part("end", "day")).toHaveFocus();
  }, 60000);

  it("applies an end that was changed while the start was unfinished", async () => {
    const user = await open(MAY);
    await user.keyboard("{Backspace}");
    await user.click(part("end", "day"));
    await user.keyboard("20");
    await user.click(part("start", "day"));
    await user.keyboard("01");
    expect([shown("start"), shown("end")]).toEqual(["01/05/2026", "20/05/2026"]);
    await user.keyboard("{Enter}");
    expect(pushed()).toEqual([[may(1), may(20)]]);
  }, 60000);

  it("removes the filter when both ends are emptied", async () => {
    const user = await open(MAY);
    await emptyEnd(user, "end");
    await emptyEnd(user, "start");
    await clickOutside(user);
    expect(pushed()).toEqual([[null, null]]);
  }, 60000);

  it("leaves without applying a whole range on Escape", async () => {
    const user = await open(MAY);
    await user.click(part("end", "day"));
    await user.keyboard("20{Escape}");
    expect(input("start")).toBeUndefined();
    expect(push).not.toHaveBeenCalled();
  }, 60000);

  it("applies nothing for a one-ended address that is only looked at", async () => {
    const user = await open({ from: MAY.from });
    await clickOutside(user);
    expect(input("start")).toBeUndefined();
    expect(push).not.toHaveBeenCalled();
  }, 60000);

  it("keeps a picked range's editor open, and applies it on closing", async () => {
    const user = await open(MAY);
    await user.click(screen.getByTestId("span_calendar_icon"));
    for (const day of [12, 15])
      await user.click(
        (await screen.findAllByRole("button", {
          name: new RegExp(`${day} May 2026`),
        }))[0]!
      );
    expect(shown("end")).toBe("15/05/2026");
    expect(push).not.toHaveBeenCalled();
    await user.keyboard("{Escape}");
    await clickOutside(user);
    expect(pushed()).toEqual([[may(12), may(15)]]);
  }, 60000);

  it.each(["server-filter-remove-span", "server-filter-reset"])(
    "forgets the problem with %s",
    async (button) => {
      const user = await open(MAY);
      await user.keyboard("{Backspace}{Enter}");
      expect(message()).toBe(WHOLE);
      fireEvent.click(screen.getByTestId(button));
      expect(pushed()).toEqual([[null, null]]);
      expect(input("start")).toBeUndefined();
    },
    60000
  );

  it("ties the text to every date part, and lets go of it", async () => {
    const user = await open();
    await user.keyboard("01052026{Enter}");
    const parts = (["start", "end"] as const).flatMap((end) =>
      ["day", "month", "year"].map((type) => part(end, type))
    );
    const { id } = screen.getByRole("alert");
    for (const datePart of parts) {
      expect(datePart).toHaveAttribute("aria-invalid", "true");
      expect(datePart.getAttribute("aria-describedby")).toContain(id);
    }
    await user.keyboard("10052026");
    expect(message()).toBeNull();
    for (const datePart of parts) {
      expect(datePart).not.toHaveAttribute("aria-invalid");
      expect(datePart.getAttribute("aria-describedby") ?? "").not.toContain(id);
    }
  }, 60000);

  it("leaves the typing in another field of the page alone", async () => {
    const user = await open();
    await user.keyboard("01052026");
    const other = screen.getByLabelText("Other field");
    await user.click(other);
    await user.click(other);
    await user.keyboard("9");
    expect(other).toHaveValue("9");
    expect(message()).toBe("Enter both dates.");
  }, 60000);

  it("does not fight a dialog for the focus", async () => {
    const user = await open(undefined, {
      children: (
        <Dialog>
          <DialogTrigger>Open dialog</DialogTrigger>
          <DialogContent aria-describedby={undefined}>
            <DialogTitle>Dialog</DialogTitle>
            <input aria-label="In dialog" />
          </DialogContent>
        </Dialog>
      ),
    });
    await user.keyboard("01052026");
    fireEvent.click(screen.getByText("Open dialog"));
    const field = await screen.findByLabelText("In dialog");
    await user.click(field);
    await user.keyboard("a");
    expect(field).toHaveValue("a");
  }, 60000);

  it("shows the app's texts, and English for a blank one", async () => {
    const t = {
      "filter.dateRangeIncomplete": "Zwei Daten.",
      "validation.dateIncomplete": " ",
    } as unknown as MasterDataGridConfig<object>["t"];
    const user = await open(undefined, { t });
    await user.keyboard("0105{Enter}");
    expect(message()).toBe(WHOLE);
    await user.click(part("start", "year"));
    await user.keyboard("2026{Enter}");
    expect(message()).toBe("Zwei Daten.");
  }, 60000);
});

describe("FilterValueEditor of a range on its own", () => {
  it("commits a pick once, and no date passed through", async () => {
    const onCommit = jest.fn();
    const user = userEvent.setup();
    render(
      <FilterValueEditor
        filter={span}
        value={MAY}
        locale="en-GB"
        onChange={() => {}}
        onCommit={onCommit}
      />
    );
    await waitForPicker();
    await user.click(part("end", "year"));
    await user.keyboard("2027");
    expect(onCommit).not.toHaveBeenCalled();
    await user.click(screen.getByTestId("span_calendar_icon"));
    for (const day of [12, 15])
      await user.click(
        (await screen.findAllByRole("button", {
          name: new RegExp(`${day} May 2026`),
        }))[0]!
      );
    expect(onCommit.mock.calls).toEqual([[{ from: may(12), to: may(15) }]]);
  }, 60000);

  it("commits only the picked range after a corrected day", async () => {
    const feb = (day: number) => new Date(2026, 1, day).toISOString();
    const onCommit = jest.fn();
    const user = userEvent.setup();
    render(
      <FilterValueEditor
        filter={span}
        value={{ from: feb(10), to: may(10) }}
        locale="en-GB"
        onChange={() => {}}
        onCommit={onCommit}
      />
    );
    await waitForPicker();
    await user.click(part("start", "day"));
    await user.keyboard("31");
    await user.click(screen.getByTestId("span_calendar_icon"));
    expect(shown("start")).toBe("28/02/2026");
    expect(onCommit).not.toHaveBeenCalled();
    for (const day of [12, 15])
      await user.click(
        (await screen.findAllByRole("button", {
          name: new RegExp(`${day} February 2026`),
        }))[0]!
      );
    expect(onCommit.mock.calls).toEqual([[{ from: feb(12), to: feb(15) }]]);
  }, 60000);
});

describe("dates in the filter panel", () => {
  const DEC_15 = "2026-12-15T00:00:00.000Z";
  const duePart = (type: string) =>
    screen
      .getByTestId("due_calendar_input_1")
      .querySelector<HTMLElement>(`[data-type="${type}"]`)!;
  // The panel does not read it.
  const noTable = { table: undefined as never };
  const apply = () => screen.getByRole("button", { name: "Apply" });
  const panel = (
    filters: ServerFilterConfig[] = [due, span, status],
    more?: Partial<MasterDataGridConfig<object>>
  ) => <ServerFilterContent config={configOf(filters, more)} {...noTable} />;

  async function openPanel(
    applied: Record<string, string>,
    ui: ReactNode = panel()
  ) {
    search = new URLSearchParams(applied);
    const user = userEvent.setup();
    const view = render(ui);
    await waitForPicker();
    return { user, ...view };
  }

  it("does not apply while a date is unfinished, and goes to it", async () => {
    const { user } = await openPanel({ due: DEC_15 });
    await user.type(document.querySelector("input#status")!, "open");
    await user.click(duePart("month"));
    await user.keyboard("{Backspace}{Backspace}");
    expect(message()).toBeNull();
    await user.click(apply());
    expect(push).not.toHaveBeenCalled();
    expect(message()).toBe(WHOLE);
    expect(duePart("month")).toHaveFocus();
    await user.keyboard("11");
    expect(message()).toBeNull();
    await user.click(apply());
    expect(push).toHaveBeenCalledTimes(1);
    expect(String(push.mock.calls[0][0])).toContain("due=2026-11-15");
    expect(String(push.mock.calls[0][0])).toContain("status=open");
  }, 60000);

  it("does not apply one end of a range", async () => {
    const { user } = await openPanel({});
    await user.click(part("start", "day"));
    await user.keyboard("01052026");
    await user.click(apply());
    expect(push).not.toHaveBeenCalled();
    expect(message()).toBe("Enter both dates.");
    expect(part("end", "day")).toHaveFocus();
  }, 60000);

  it("sends the day the picker made of 31 February, and keeps the text until then", async () => {
    const filter = {
      ...due,
      validator: { safeParse: (data: unknown) => ({ success: true, data }) },
    } as ServerFilterConfig;
    const { user } = await openPanel(
      { due: "2026-02-10T00:00:00.000Z" },
      panel([filter, status])
    );
    await user.click(duePart("day"));
    await user.keyboard("31");
    fireEvent.click(apply());
    const text = "31/02/2026 is not a date. Enter another day.";
    expect(message()).toBe(text);
    await act(async () => (document.activeElement as HTMLElement).blur());
    expect(duePart("day")).toHaveTextContent("28");
    expect(message()).toBe(text);
    await user.click(apply());
    expect(message()).toBeNull();
    expect(String(push.mock.calls[0][0])).toContain("due=2026-02-28");
  }, 60000);

  it("drops the text once a range with a corrected start is whole", async () => {
    const { user } = await openPanel({});
    await user.click(part("start", "day"));
    await user.keyboard("31022026100520");
    expect(shown("start")).toBe("28/02/2026");
    await user.click(apply());
    expect(message()).toBe(WHOLE);
    await user.click(part("end", "year"));
    await user.keyboard("2026");
    expect(message()).toBeNull();
    // React Aria's own check of the order (the year 20) lasts until the user
    // leaves the box.
    await user.tab();
    expect(part("end", "year")).not.toHaveAttribute("aria-invalid");
  }, 60000);

  it("keeps the text while the press on Apply corrects the start", async () => {
    const { user } = await openPanel({});
    await user.click(part("start", "day"));
    await user.keyboard("0105202628022026");
    await user.click(apply());
    const text = "The end date is before the start date.";
    expect(message()).toBe(text);
    await user.click(part("start", "day"));
    await user.keyboard("3102");
    await act(async () => (document.activeElement as HTMLElement).blur());
    expect(shown("start")).toBe("28/02/2026");
    expect(message()).toBe(text);
    await user.click(apply());
    expect(message()).toBeNull();
    expect(push).toHaveBeenCalledTimes(1);
  }, 60000);

  it("forgets the problem with Clear", async () => {
    const { user } = await openPanel({ due: DEC_15 });
    await user.click(duePart("month"));
    await user.keyboard("{Backspace}{Backspace}");
    await user.click(apply());
    await user.click(screen.getByRole("button", { name: "Clear" }));
    expect(message()).toBeNull();
    push.mockClear();
    await waitForPicker();
    await user.click(apply());
    expect(push).toHaveBeenCalledTimes(1);
  }, 60000);

  it("forgets the problem of a filter that is hidden and shown again", async () => {
    const { user, rerender } = await openPanel({ due: DEC_15 });
    await user.click(duePart("month"));
    await user.keyboard("{Backspace}{Backspace}");
    rerender(panel([{ ...due, when: false }, span, status]));
    rerender(panel());
    await waitForPicker();
    await user.click(apply());
    expect(message()).toBeNull();
    expect(push).toHaveBeenCalledTimes(1);
  }, 60000);

  it("forgets the problem when the address changes", async () => {
    const prefixed = panel([due, status], { urlState: { prefix: "a" } });
    const { user, rerender } = await openPanel({ "a.due": DEC_15 }, prefixed);
    await user.click(duePart("month"));
    await user.keyboard("{Backspace}{Backspace}");
    await user.click(apply());
    expect(message()).toBe(WHOLE);
    search = new URLSearchParams({ "a.due": "2026-12-20T00:00:00.000Z" });
    rerender(panel([due, status], { urlState: { prefix: "a" } }));
    await waitForPicker();
    expect(message()).toBeNull();
    expect(duePart("day")).toHaveTextContent("20");
  }, 60000);
});
