// Import the helper FIRST: its jest.mock calls must register before the grid loads.
import { setupGridMocks } from "./helpers/grid-test-setup";
import { Activity, StrictMode, useState } from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MasterDataGrid } from "../custom/master-data-grid";
import { CellRenderer } from "../custom/master-data-grid/components/table";
import type {
  CellEditConfig,
  MasterDataGridConfig,
} from "../custom/master-data-grid/types";
// The cell loads this on demand, which can outlast a test's timeout.
import "../custom/date-picker";

setupGridMocks();

type Item = {
  id: string;
  name: string | null;
  due: string | null;
  at: string;
  count: number;
  extra: number | null;
  rank: number;
  mail: string | null;
};
const item = (id = "a", more: Partial<Item> = {}): Item => ({
  id,
  name: `Item ${id}`,
  due: "2026-12-31",
  at: "2026-12-31T10:30:00.000Z",
  count: 12,
  extra: null,
  rank: 1,
  mail: null,
  ...more,
});
const schema = {
  type: "object",
  properties: {
    name: { type: "string", title: "Name" },
    due: { type: "string", format: "date", title: "Due" },
    at: { type: "string", format: "date-time", title: "At" },
    count: { type: "integer", title: "Count" },
    extra: { type: "number", title: "Extra" },
    rank: { type: "integer", enum: [1, 2, 3], title: "Rank" },
    mail: { type: "string", format: "email", title: "Mail" },
  },
};

const INCOMPLETE = "Enter the whole date.";
const IMPOSSIBLE = /^02\/31\/2026 is not a date\. Enter another day\.$/;
const ADJUSTED =
  "02/31/2026 is not a date, so it was changed to 02/28/2026. Check it and save again.";
const CLEAR = "{Backspace}{Backspace}";

let clock = 0;
/** More than a double click later. */
const pause = () => {
  clock += 1000;
};
beforeEach(() => {
  const now = performance.now.bind(performance);
  jest.spyOn(performance, "now").mockImplementation(() => now() + clock);
});
afterEach(() => jest.restoreAllMocks());

const settle = (ms = 200) =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });

type Extra = Partial<MasterDataGridConfig<Item>>;
let show: (update: { rows?: Item[]; config?: Extra; hidden?: boolean }) => void;
function Grid({ rows, config }: { rows: Item[]; config: Extra }) {
  const [state, setState] = useState({ rows, config, hidden: false });
  show = (update) => setState((prev) => ({ ...prev, ...update }));
  return (
    <Activity mode={state.hidden ? "hidden" : "visible"}>
      <MasterDataGrid<Item>
        data={state.rows}
        onDataChange={(next) => setState((prev) => ({ ...prev, rows: next }))}
        config={
          {
            schema,
            getRowId: (row: Item) => row.id,
            localization: { locale: "en-US", timeZone: "UTC", lang: "en" },
            ...state.config,
          } as MasterDataGridConfig<Item>
        }
      />
    </Activity>
  );
}

async function setup(
  mode: "cell" | "row",
  {
    editing,
    rows = [item()],
    isStrict = false,
    ...config
  }: Omit<Extra, "editing"> & {
    editing?: CellEditConfig<Item>;
    rows?: Item[];
    isStrict?: boolean;
  } = {}
) {
  const user = userEvent.setup();
  const onRowSave = jest.fn();
  const onDirtyChange = jest.fn();
  const full = {
    ...config,
    editing: { enabled: true, mode, onRowSave, onDirtyChange, ...editing },
  } as Extra;
  const grid = <Grid rows={rows} config={full} />;
  render(isStrict ? <StrictMode>{grid}</StrictMode> : grid);
  await settle();

  const rowOf = (id = "a") => {
    const all = [...document.querySelectorAll<HTMLElement>("tbody tr")];
    return all[rows.findIndex((row) => row.id === id)]!;
  };
  const button = (name: string, id?: string) =>
    within(rowOf(id)).queryByRole("button", { name });
  if (mode === "row")
    for (const { id } of rows) await user.click(button("Edit", id)!);
  await settle();

  const box = (label: string, id?: string) =>
    rowOf(id).querySelector<HTMLElement>(`[role="group"][aria-label="${label}"]`)!;
  const field = (label: string, id?: string) =>
    rowOf(id).querySelector<HTMLInputElement>(`input[aria-label="${label}"]`)!;
  const part = (type: string, label = "Due", id?: string) =>
    box(label, id).querySelector<HTMLElement>(`[data-type="${type}"]`)!;
  return {
    user,
    full,
    onRowSave,
    onDirtyChange,
    rowOf,
    button,
    field,
    part,
    text: (label = "Due", id?: string) =>
      box(label, id).querySelector('[data-testid$="_calendar_input_1"]')!
        .textContent,
    /** Clicks the part of the date and types. */
    type: async (type: string, keys: string, label?: string, id?: string) => {
      await user.click(part(type, label, id));
      await user.keyboard(keys);
    },
    save: async (id?: string) => {
      // In cell mode the button comes with the change, a moment after the key.
      if (!button("Save", id)) await settle();
      await user.click(button("Save", id)!);
      await settle();
    },
    cancel: async (id?: string) => {
      await user.click(button("Cancel", id)!);
      await settle();
    },
    changes: () => onRowSave.mock.calls.map(([, changes]) => changes),
  };
}
const message = (text: string | RegExp) =>
  screen.queryAllByText(text, { selector: "span[id]" })[0] ?? null;

describe.each([
  ["cell", "plain"],
  ["cell", "memoized, in StrictMode"],
  ["row", "plain"],
  ["row", "memoized, in StrictMode"],
] as const)("a row with an unfinished cell (%s mode, %s)", (mode, kind) => {
  const options =
    kind === "plain" ? {} : { isStrict: true, memoizeRows: true };

  it("is not saved with a half-typed date, and says why", async () => {
    const { user, field, type, save, part, text, onRowSave } = await setup(
      mode,
      options
    );
    await user.type(field("Name"), "!");
    await type("day", CLEAR);
    expect(message(INCOMPLETE)).toBeNull();

    for (let attempt = 0; attempt < 3; attempt++) {
      await save();
      pause();
    }
    expect(onRowSave).not.toHaveBeenCalled();
    expect(text()).toBe("12/dd/2026");
    expect(message(INCOMPLETE)).toBeInTheDocument();
    expect(part("day")).toHaveFocus();
    expect(part("day")).toHaveAttribute("aria-invalid", "true");
    // The text is in the page for the part with the focus, not only the first.
    expect(part("day")).toHaveAccessibleDescription(INCOMPLETE);
  });

  it("is saved with the finished date, and the error goes at once", async () => {
    const { type, save, changes } = await setup(mode, options);
    await type("day", CLEAR);
    await save();
    await type("day", "15");
    expect(message(INCOMPLETE)).toBeNull();
    await save();
    expect(changes()).toEqual([{ due: "2026-12-15" }]);
  });

  it("sends a changed month also when it is typed a second time", async () => {
    const { type, save, changes } = await setup(mode, options);
    await type("month", "10");
    await settle();
    await type("month", CLEAR);
    await settle();
    await type("month", "10");
    await save();
    expect(changes()).toEqual([{ due: "2026-10-31" }]);
  });

  it("does not take a year that is half typed", async () => {
    const { type, save, onRowSave } = await setup(mode, options);
    await type("year", "20");
    await settle();
    await save();
    expect(onRowSave).not.toHaveBeenCalled();
    expect(message(INCOMPLETE)).toBeInTheDocument();
  });

  it("asks once about a day the picker changed", async () => {
    const { user, field, type, save, text, changes, onRowSave } = await setup(
      mode,
      options
    );
    await user.type(field("Name"), "!");
    await type("month", "02");
    await save();
    expect(onRowSave).not.toHaveBeenCalled();
    expect(text()).toBe("02/28/2026");
    expect(message(ADJUSTED)).toBeInTheDocument();
    // The second click of a double click.
    await save();
    expect(onRowSave).not.toHaveBeenCalled();

    pause();
    await save();
    expect(changes()).toEqual([{ name: "Item a!", due: "2026-02-28" }]);
    expect(message(ADJUSTED)).toBeNull();
  });

  it("forgets a corrected day on Cancel", async () => {
    const { user, type, cancel, button, field, save, text, changes } =
      await setup(mode, options);
    await type("month", "02");
    await cancel();
    expect(button("Save")).toBeNull();
    if (mode === "row") await user.click(button("Edit")!);
    await settle();
    expect(text()).toBe("12/31/2026");
    await user.type(field("Name"), "!");
    await save();
    expect(changes()).toEqual([{ name: "Item a!" }]);
  });

  it("asks for a missing minute", async () => {
    const { type, save, onRowSave, rowOf } = await setup(mode, options);
    await type("minute", CLEAR, "At");
    await save();
    expect(onRowSave).not.toHaveBeenCalled();
    expect(message("Enter the whole date and time.")).toBeInTheDocument();
    expect(rowOf().querySelector('[data-type="minute"]')).toHaveFocus();
  });

  it("is not saved with a cleared number", async () => {
    const { user, field, save, onRowSave, changes } = await setup(mode, options);
    const count = field("Count");
    await user.type(count, `${CLEAR}`);
    await settle();
    // The same input, with the focus, although the error came.
    expect(field("Count")).toBe(count);
    expect(count).toHaveFocus();
    expect(count).toHaveAttribute("aria-invalid", "true");
    await save();
    expect(onRowSave).not.toHaveBeenCalled();
    expect(count).toHaveFocus();

    await user.keyboard("7");
    expect(count).not.toHaveAttribute("aria-invalid");
    await save();
    expect(changes()).toEqual([{ count: 7 }]);
  });

  it("is free again when a cell loaded empty is typed in and cleared", async () => {
    const { user, field, save, changes } = await setup(mode, options);
    await user.type(field("Name"), "!");
    await user.type(field("Extra"), "5");
    await settle();
    await user.type(field("Extra"), "{Backspace}");
    await user.type(field("Mail"), "x");
    await user.type(field("Mail"), "{Backspace}");
    expect(field("Extra")).not.toHaveAttribute("aria-invalid");
    await save();
    expect(changes()).toEqual([{ name: "Item a!" }]);
  });

  it("does not leave a value behind when the cell goes with its problem", async () => {
    const { user, field, type, save, full, changes } = await setup(mode, options);
    await user.type(field("Name"), "!");
    // The first Backspace makes 31 a 3, and that is sent.
    await type("day", "{Backspace}");
    await settle();
    await user.keyboard("{Backspace}");
    act(() =>
      show({ config: { ...full, schemaColumns: { mode: "exclude", columns: ["due"] } } })
    );
    await settle();
    await save();
    expect(changes()).toEqual([{ name: "Item a!" }]);
  });

  it.each([
    ["day", "15", "12/15/2026"],
    ["month", "02", "02/28/2026"],
  ])(
    "shows the loaded date after Cancel when the cell had left the page (%s %s)",
    async (part, keys, changed) => {
      const { user, field, type, cancel, save, text, button, full, changes } =
        await setup(mode, options);
      await type(part, keys);
      await user.click(document.body);
      await settle();
      const schemaColumns = { mode: "exclude", columns: ["due"] } as const;
      act(() =>
        show({ config: { ...full, schemaColumns } as unknown as Extra })
      );
      await settle();
      act(() => show({ config: full }));
      await settle();
      expect(text()).toBe(changed);
      await cancel();
      if (mode === "row") await user.click(button("Edit")!);
      await settle();
      expect(text()).toBe("12/31/2026");
      await user.type(field("Name"), "!");
      await save();
      expect(changes()).toEqual([{ name: "Item a!" }]);
    }
  );

  it.each([
    ["month", "02"],
    ["day", CLEAR],
  ])("is as loaded after the grid's Reset (%s %s)", async (part, keys) => {
    const { user, type, text, button, rowOf } = await setup(mode, options);
    await user.click(screen.getByRole("button", { name: /^Name/ }));
    const menuItem = screen.queryByRole("menuitem", { name: "Sort ascending" });
    if (menuItem) await user.click(menuItem);
    await settle();
    await type(part, keys);
    await user.click(document.body);
    await settle();
    await user.click(screen.getByRole("button", { name: "Reset" }));
    await settle();
    expect(button("Save")).toBeNull();
    expect(rowOf()).not.toHaveAttribute("data-dirty");
    if (mode === "row") await user.click(button("Edit")!);
    await settle();
    expect(text()).toBe("12/31/2026");
  });

  it("keeps the half-typed date while React hides the grid", async () => {
    const { type, save, text, onRowSave } = await setup(mode, options);
    await type("day", CLEAR);
    act(() => show({ hidden: true }));
    await settle();
    act(() => show({ hidden: false }));
    await settle();
    expect(text()).toBe("12/dd/2026");
    await save();
    expect(onRowSave).not.toHaveBeenCalled();
    expect(message(INCOMPLETE)).toBeInTheDocument();
  });

  it("takes a new value from the app in place of a wrong one", async () => {
    const { user, field, save, changes } = await setup(mode, options);
    await user.type(field("Name"), "!");
    await user.type(field("Count"), CLEAR);
    await settle();
    act(() => show({ rows: [item("a", { count: 40 })] }));
    await settle();
    await user.type(field("Count"), CLEAR);
    await user.type(field("Count"), "40");
    await save();
    expect(changes()).toEqual([{ name: "Item a!" }]);
  });

  it("does not hold back other rows, or one it loaded with a wrong value", async () => {
    const { user, field, type, save, onRowSave, changes } = await setup(mode, {
      ...options,
      rows: [item("a"), item("b", { mail: "no mail" })],
    });
    await type("day", CLEAR, "Due", "a");
    await user.type(field("Name", "b"), "!");
    await save("b");
    expect(changes()).toEqual([{ name: "Item b!" }]);
    await save("a");
    expect(onRowSave).toHaveBeenCalledTimes(1);
  });

  it("asks in each row on its own, however quickly they follow", async () => {
    const { type, save, changes } = await setup(mode, {
      ...options,
      rows: [item("a"), item("b")],
    });
    await type("month", "02", "Due", "a");
    await type("month", "02", "Due", "b");
    await save("a");
    pause();
    await save("b");
    await save("a");
    expect(changes()).toEqual([{ due: "2026-02-28" }]);
  });

  it("takes the focus to the first problem on the page", async () => {
    const { user, field, type, save } = await setup(mode, options);
    await user.type(field("Extra"), "5");
    await user.type(field("Count"), CLEAR);
    await type("minute", CLEAR, "At");
    await save();
    expect(document.activeElement).toHaveAttribute("data-type", "minute");
  });

  it("takes an impossible day for unfinished while the box has the focus", async () => {
    const { type, button, onRowSave } = await setup(mode, options);
    await type("month", "02");
    // Without the pointer's focus change.
    act(() => button("Save")!.click());
    await settle();
    expect(onRowSave).not.toHaveBeenCalled();
    expect(message(IMPOSSIBLE)).toBeInTheDocument();
  });

  it("sends the last keystroke also when Save does not take the focus", async () => {
    const { user, field, button, changes } = await setup(mode, options);
    await user.type(field("Name"), "!");
    await settle();
    await user.type(field("Name"), "?");
    act(() => button("Save")!.click());
    await settle();
    expect(changes()).toEqual([{ name: "Item a!?" }]);
  });
});

describe("a row in cell mode with only a problem", () => {
  it("counts as changed until the problem ends, without a gap", async () => {
    const { type, button, onDirtyChange, rowOf } = await setup("cell");
    expect(button("Save")).toBeNull();
    await type("day", CLEAR);
    expect(button("Cancel")).toBeInTheDocument();
    expect(rowOf()).toHaveAttribute("data-dirty", "true");

    await type("day", "31");
    for (let step = 0; step < 6; step++) await settle(40);
    expect(button("Save")).toBeNull();
    expect(onDirtyChange.mock.calls).toEqual([[["a"]], [[]]]);
  });

  it("keeps its buttons while the finished date is on its way", async () => {
    const { type, button, onDirtyChange } = await setup("cell");
    await type("day", CLEAR);
    await type("day", "15");
    for (let step = 0; step < 6; step++) {
      expect(button("Save")).toBeInTheDocument();
      await settle(40);
    }
    expect(onDirtyChange.mock.calls).toEqual([[["a"]]]);
  });

  it("keeps its buttons when another cell is changed back", async () => {
    const { user, field, type, button, text } = await setup("cell");
    await user.type(field("Name"), "!");
    await settle();
    await type("day", CLEAR);
    await user.type(field("Name"), "{Backspace}");
    await settle();
    expect(button("Save")).toBeInTheDocument();
    expect(text()).toBe("12/dd/2026");
  });

  it("shows the loaded date again on Cancel", async () => {
    const { type, cancel, text, button, onRowSave } = await setup("cell");
    await type("day", CLEAR);
    await cancel();
    expect(text()).toBe("12/31/2026");
    expect(button("Save")).toBeNull();
    expect(onRowSave).not.toHaveBeenCalled();
  });

  it("shows the loaded date again when the grid is reset", async () => {
    const { user, type, text, button } = await setup("cell");
    await user.click(screen.getByRole("button", { name: /^Name/ }));
    const menuItem = screen.queryByRole("menuitem", { name: "Sort ascending" });
    if (menuItem) await user.click(menuItem);
    await settle();
    await type("day", CLEAR);
    await user.click(screen.getByRole("button", { name: "Reset" }));
    await settle();
    expect(text()).toBe("12/31/2026");
    expect(button("Save")).toBeNull();
  });

  it("shows the loaded number again on Cancel, without the error", async () => {
    const { user, field, cancel } = await setup("cell");
    await user.type(field("Count"), "{Backspace}{Backspace}");
    await cancel();
    expect(field("Count")).toHaveValue(12);
    expect(field("Count")).not.toHaveAttribute("aria-invalid");
  });

  it("closes without a save when the corrected day is the loaded one", async () => {
    const { type, save, button, onRowSave } = await setup("cell", {
      rows: [item("a", { due: "2026-02-28" })],
    });
    await type("day", "31");
    await save();
    expect(message(ADJUSTED)).toBeInTheDocument();
    pause();
    await save();
    expect(onRowSave).not.toHaveBeenCalled();
    expect(button("Save")).toBeNull();
  });
});

it("saves again without a question when the first save failed", async () => {
  const onRowSave = jest.fn().mockResolvedValue(false);
  const { type, save } = await setup("cell", {
    editing: { enabled: true, mode: "cell", onRowSave },
  });
  await type("month", "02");
  await save();
  pause();
  await save();
  await save();
  expect(onRowSave).toHaveBeenCalledTimes(2);
});

it("holds the row back without `onRowSave` too", async () => {
  const { user, field, type, save, button } = await setup("cell", {
    editing: { enabled: true, mode: "cell", onRowSave: undefined },
  });
  await user.type(field("Name"), "!");
  await type("day", CLEAR);
  await save();
  expect(message(INCOMPLETE)).toBeInTheDocument();
  await type("day", "15");
  await save();
  expect(button("Save")).toBeNull();
  expect(field("Name")).toHaveValue("Item a!");
});

it("is not saved with a lone minus in a number cell that was empty", async () => {
  const { user, field, save, onRowSave, changes } = await setup("cell");
  await user.type(field("Name"), "!");
  // What a browser does: the text shows, but the value stays empty.
  const extra = field("Extra");
  let badInput = true;
  jest
    .spyOn(extra, "validity", "get")
    .mockImplementation(() => ({ badInput }) as ValidityState);
  fireEvent.input(extra);
  await save();
  expect(onRowSave).not.toHaveBeenCalled();
  expect(extra).toHaveAttribute("aria-invalid", "true");

  badInput = false;
  fireEvent.input(extra);
  expect(extra).not.toHaveAttribute("aria-invalid");
  await save();
  expect(changes()).toEqual([{ name: "Item a!" }]);
});

it("saves a choice of numbers as a number", async () => {
  // Radix's select needs these.
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.scrollIntoView ??= () => {};
  const { user, rowOf, save, changes } = await setup("cell");
  await user.click(within(rowOf()).getByRole("combobox"));
  await user.click(await screen.findByRole("option", { name: "3" }));
  expect(within(rowOf()).getByRole("combobox")).not.toHaveAttribute(
    "aria-invalid"
  );
  await save();
  expect(changes()).toEqual([{ rank: 3 }]);
});

describe.each(["tooltip", "inline", "both"] as const)(
  "an error shown as %s",
  (errorDisplayMode) => {
    it("leaves the editor and its focus alone, and is linked to it", async () => {
      const { user, field } = await setup("cell", {
        editing: { enabled: true, mode: "cell", errorDisplayMode },
      });
      const count = field("Count");
      await user.type(count, "{Backspace}{Backspace}");
      expect(field("Count")).toBe(count);
      expect(count).toHaveFocus();
      expect(
        document.getElementById(count.getAttribute("aria-describedby")!)
      ).toHaveTextContent("Must be a valid integer");
      const tooltip = screen.queryByRole("tooltip");
      if (errorDisplayMode === "inline") expect(tooltip).toBeNull();
      else expect(tooltip).toHaveTextContent("Must be a valid integer");
      await user.keyboard("5");
      expect(field("Count")).toBe(count);
      expect(count).toHaveFocus();
      expect(screen.queryByRole("tooltip")).toBeNull();
    });
  }
);

it("falls back to the default for a blank text, and fills in the app's", async () => {
  const { type, save } = await setup("cell", {
    t: {
      "validation.dateIncomplete": " ",
      "validation.dateAdjusted": "{typed} > {date}",
    } as unknown as MasterDataGridConfig<Item>["t"],
  });
  await type("day", CLEAR);
  await save();
  expect(message(INCOMPLETE)).toBeInTheDocument();
  await type("day", "31");
  await type("month", "02");
  await save();
  expect(message("02/31/2026 > 02/28/2026")).toBeInTheDocument();
});

it("shows an empty number again on Cancel after a lone minus", async () => {
  const { user, field, cancel, save, changes } = await setup("cell");
  await user.type(field("Name"), "!");
  const extra = field("Extra");
  // The browser keeps the "-" in the box: only a new input is really empty.
  jest
    .spyOn(extra, "validity", "get")
    .mockReturnValue({ badInput: true } as ValidityState);
  fireEvent.input(extra);
  await settle();
  await cancel();
  expect(field("Extra")).not.toBe(extra);
  await user.type(field("Name"), "?");
  await save();
  expect(changes()).toEqual([{ name: "Item a?" }]);
});

it("is unchanged again when new data takes the place of its only problem", async () => {
  const { user, field, button, onDirtyChange } = await setup("cell", {
    rows: [item("a", { count: 5 })],
  });
  await user.type(field("Count"), "{Backspace}");
  await settle();
  expect(button("Save")).toBeInTheDocument();
  act(() => show({ rows: [item("a", { count: 40 })] }));
  await settle();
  expect(field("Count")).toHaveValue(40);
  expect(button("Save")).toBeNull();
  expect(onDirtyChange).toHaveBeenLastCalledWith([]);
});

it("stays changed when new data solves one of two problems", async () => {
  const { user, field, type, button, save, onRowSave } = await setup("cell", {
    rows: [item("a", { count: 5 })],
  });
  await user.type(field("Count"), "{Backspace}");
  await type("month", "{Backspace}{Backspace}");
  await settle();
  act(() => show({ rows: [item("a", { count: 40 })] }));
  await settle();
  expect(button("Save")).toBeInTheDocument();
  await save();
  expect(onRowSave).not.toHaveBeenCalled();
  expect(message(INCOMPLETE)).toBeInTheDocument();
});

it("takes the choice of null for null", async () => {
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.scrollIntoView ??= () => {};
  const { user, rowOf, save, changes } = await setup("cell", {
    schema: {
      type: "object",
      properties: { rank: { enum: [1, 2, null], title: "Rank" } },
    } as MasterDataGridConfig<Item>["schema"],
  });
  await user.click(within(rowOf()).getByRole("combobox"));
  await user.click(await screen.findByRole("option", { name: "null" }));
  await save();
  expect(changes()).toEqual([{ rank: null }]);
});

it("saves the day the picker changed when its cell goes before a save", async () => {
  const { user, type, save, full, changes } = await setup("cell");
  await type("month", "02");
  await user.click(document.body);
  await settle();
  act(() =>
    show({
      config: { ...full, schemaColumns: { mode: "exclude", columns: ["due"] } },
    })
  );
  await settle();
  await save();
  expect(changes()).toEqual([{ due: "2026-02-28" }]);
});

it.each([true, false])(
  "lets a date be typed into an empty cell without `getRowId` (the app draws on `onDirtyChange`: %s)",
  async (isDrawing) => {
    const user = userEvent.setup();
    const onRowSave = jest.fn();
    const rows = [item("a", { due: null })];
    function App() {
      const [, setDirty] = useState<string[]>([]);
      return (
        <MasterDataGrid<Item>
          data={rows}
          config={
            {
              schema,
              localization: { locale: "en-US", timeZone: "UTC", lang: "en" },
              // New on each render, so the columns are too.
              rowActions: [],
              editing: {
                enabled: true,
                mode: "cell",
                onRowSave,
                onDirtyChange: isDrawing ? setDirty : undefined,
              },
            } as unknown as MasterDataGridConfig<Item>
          }
        />
      );
    }
    render(<App />);
    await settle();
    await user.click(
      document.querySelector<HTMLElement>(
        '[role="group"][aria-label="Due"] [data-type="month"]'
      )!
    );
    for (const keys of ["01", "15", "2027"]) {
      await user.keyboard(keys);
      await settle();
    }
    await user.click(screen.getByRole("button", { name: "Save" }));
    await settle();
    expect(onRowSave.mock.calls.map(([, changes]) => changes)).toEqual([
      { due: "2027-01-15" },
    ]);
  }
);

it("holds a sub-row back, and not its parent", async () => {
  const parent = { ...item("p"), children: [item("c")] };
  const { user, field, type, save, onRowSave, changes } = await setup("cell", {
    rows: [parent, item("c")],
    subRows: {
      getSubRows: (row: Item) => (row as typeof parent).children,
      defaultExpanded: true,
    },
  } as never);
  act(() => show({ rows: [parent] }));
  await settle();
  await type("day", CLEAR, "Due", "c");
  await save("c");
  expect(onRowSave).not.toHaveBeenCalled();
  expect(message(INCOMPLETE)).toBeInTheDocument();
  await user.type(field("Name", "p"), "!");
  await save("p");
  expect(changes()).toEqual([{ name: "Item p!" }]);
});

describe("a cell used on its own", () => {
  const props = {
    row: {} as never,
    column: {} as never,
    isEditing: true,
    editable: true,
  };
  const due = {
    ...props,
    value: "2026-12-31",
    columnId: "due",
    schemaProperty: { type: "string", format: "date", title: "Due" },
  } as const;
  const count = {
    ...props,
    value: 5,
    columnId: "count",
    schemaProperty: { type: "integer", title: "Count" },
  } as const;
  const part = (type: string) =>
    document.querySelector<HTMLElement>(`[data-type="${type}"]`)!;

  it("reports the day the picker changed, as nobody will ask about it", async () => {
    const user = userEvent.setup();
    const onUpdate = jest.fn();
    render(<CellRenderer {...due} onUpdate={onUpdate} />);
    await settle();
    await user.click(part("month"));
    await user.keyboard("02");
    await user.click(document.body);
    await settle();
    expect(onUpdate).toHaveBeenLastCalledWith("2026-02-28");
    expect(document.querySelector("[aria-invalid]")).toBeNull();
  });

  it.each(["leaves the page", "can't be edited any more"])(
    "sends nothing when it has a problem and %s",
    async (what) => {
      const user = userEvent.setup();
      const onUpdate = jest.fn();
      const cells = (isEditable: boolean) => (
        <>
          <CellRenderer {...due} editable={isEditable} onUpdate={onUpdate} />
          <CellRenderer {...count} editable={isEditable} onUpdate={onUpdate} />
        </>
      );
      const { rerender, unmount } = render(cells(true));
      await settle();
      await user.click(part("year"));
      await user.keyboard("{Backspace}{Backspace}{Backspace}{Backspace}");
      await user.type(screen.getByRole("spinbutton", { name: "Count" }), "{Backspace}");
      await settle();
      onUpdate.mockClear();
      if (what === "leaves the page") unmount();
      else rerender(cells(false));
      await settle();
      expect(onUpdate).not.toHaveBeenCalled();
    }
  );
});

describe.each(["cell", "row"] as const)("a number typed in %s mode", (mode) => {
  it.each([
    ["1.05", 1.05],
    ["-0.5", -0.5],
    ["0.007", 0.007],
    ["10.50", 10.5],
    ["1e3", 1000],
  ])("%s is saved as %s", async (keys, saved) => {
    const { user, field, save, changes } = await setup(mode);
    await user.type(field("Extra"), keys);
    expect(field("Extra").value).toBe(keys);
    // As a number is written, once the focus is elsewhere.
    await user.click(field("Name"));
    expect(field("Extra").value).toBe(String(saved));
    await save();
    expect(changes()).toEqual([{ extra: saved }]);
  });

  it("is not cut to a whole number in an integer cell", async () => {
    const { user, field, save, onRowSave, changes } = await setup(mode);
    await user.clear(field("Count"));
    await user.type(field("Count"), "1.5");
    await save();
    expect(field("Count").value).toBe("1.5");
    expect(field("Count")).toHaveAttribute("aria-invalid", "true");
    expect(message("Must be an integer")).toBeInTheDocument();
    expect(onRowSave).not.toHaveBeenCalled();
    await user.clear(field("Count"));
    await user.type(field("Count"), "15");
    await save();
    expect(changes()).toEqual([{ count: 15 }]);
  });
});
