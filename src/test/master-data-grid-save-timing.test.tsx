// Import the helper FIRST: its jest.mock calls must register before the grid loads.
import { setupGridMocks, testResources } from "./helpers/grid-test-setup";
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  within,
} from "@testing-library/react";
import type { Column, Row } from "@tanstack/react-table";
import { StrictMode, startTransition, useState } from "react";
import { MasterDataGrid } from "../custom/master-data-grid/components/master-data-grid";
import { CellRenderer } from "../custom/master-data-grid/components/table/cell-renderer";
import { useEditing } from "../custom/master-data-grid/hooks/use-editing";
import type { MasterDataGridConfig } from "../custom/master-data-grid/types";

setupGridMocks();

// A text editor hands its change over 150 ms after the last keystroke. These
// tests click in the same turn as that timer, before React has rendered it.
const DEBOUNCE_DELAY = 150;

// Real time, for a busy machine: the first test also loads the grid.
jest.setTimeout(30_000);

interface NoteRow {
  id: string;
  done: boolean;
  note: string;
}

type RowSave = (
  row: NoteRow,
  changes: Partial<NoteRow>
) => void | boolean | Promise<void | boolean>;

const schema = {
  type: "object",
  properties: {
    done: { type: "boolean", title: "Done" },
    note: { type: "string", title: "Note" },
  },
};

function Notes({
  memoizeRows,
  onRowSave,
}: {
  memoizeRows: boolean;
  onRowSave?: RowSave;
}) {
  const [data, setData] = useState<NoteRow[]>([
    { id: "one", done: false, note: "" },
    { id: "two", done: false, note: "" },
  ]);
  return (
    <>
      <output data-testid="data">{JSON.stringify(data)}</output>
      <MasterDataGrid
        data={data}
        onDataChange={setData}
        config={
          {
            schema,
            localization: { locale: "en-US", timeZone: "UTC", lang: "en" },
            t: testResources,
            getRowId: (row: NoteRow) => row.id,
            memoizeRows,
            editing: {
              enabled: true,
              mode: "cell",
              booleanEditor: "checkbox",
              cellLabel: (column: string, row: NoteRow) =>
                `${column}, ${row.id}`,
              onRowSave,
            },
          } as MasterDataGridConfig<NoteRow>
        }
      />
    </>
  );
}

const note = (id: string) =>
  screen.getByRole<HTMLInputElement>("textbox", { name: `Note, ${id}` });
const done = (id: string) =>
  screen.getByRole("checkbox", { name: `Done, ${id}` });
const button = (id: string, name: "save" | "cancel") =>
  within(note(id).closest("tr") as HTMLElement).getByRole("button", {
    name: `column.${name}`,
  });
const savedNotes = () =>
  (
    JSON.parse(screen.getByTestId("data").textContent ?? "[]") as NoteRow[]
  ).map((row) => row.note);

const type = (id: string, value: string) =>
  fireEvent.change(note(id), { target: { value } });
const sendTyped = () => act(() => jest.advanceTimersByTime(DEBOUNCE_DELAY));

/** The timer hands the typed text over and the button is clicked before a render. */
async function clickAsTimerFires(target: HTMLElement) {
  await act(async () => {
    jest.advanceTimersByTime(DEBOUNCE_DELAY);
    target.click();
  });
}

describe.each([
  [false, false],
  [true, false],
  [false, true],
  [true, true],
])(
  "MasterDataGrid save before the last change is rendered (memoizeRows: %s, StrictMode: %s)",
  (memoizeRows, strict) => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    const renderNotes = (onRowSave?: RowSave) =>
      render(<Notes memoizeRows={memoizeRows} onRowSave={onRowSave} />, {
        wrapper: strict ? StrictMode : undefined,
      });

    it("saves the last keystroke", async () => {
      const onRowSave = jest.fn(async () => true);
      renderNotes(onRowSave);
      type("one", "ab");
      sendTyped();
      type("one", "abc");
      await clickAsTimerFires(button("one", "save"));

      expect(onRowSave).toHaveBeenCalledTimes(1);
      expect(onRowSave).toHaveBeenCalledWith(
        expect.objectContaining({ id: "one" }),
        { note: "abc" }
      );
      expect(savedNotes()).toEqual(["abc", ""]);
      expect(note("one").value).toBe("abc");
      expect(note("one").closest("tr")).not.toHaveAttribute("data-dirty");
    });

    it("puts the last keystroke in the data without onRowSave", async () => {
      renderNotes();
      type("one", "ab");
      sendTyped();
      type("one", "abc");
      await clickAsTimerFires(button("one", "save"));

      expect(savedNotes()).toEqual(["abc", ""]);
    });

    it("saves only the new change in an edit right after a save", async () => {
      const onRowSave = jest.fn(async () => true);
      renderNotes(onRowSave);
      fireEvent.click(done("one"));
      type("one", "a");
      await clickAsTimerFires(button("one", "save"));
      type("one", "ab");
      sendTyped();
      type("one", "abc");
      await clickAsTimerFires(button("one", "save"));

      expect(onRowSave.mock.calls.map((call: unknown[]) => call[1])).toEqual([
        { done: true, note: "a" },
        { note: "abc" },
      ]);
    });

    it("keeps the earlier changes in the save after a failed one", async () => {
      const onRowSave = jest.fn(async () => false);
      renderNotes(onRowSave);
      fireEvent.click(done("one"));
      type("one", "a");
      await clickAsTimerFires(button("one", "save"));
      type("one", "ab");
      await clickAsTimerFires(button("one", "save"));

      expect(onRowSave.mock.calls.map((call: unknown[]) => call[1])).toEqual([
        { done: true, note: "a" },
        { done: true, note: "ab" },
      ]);
    });

    it("drops the last keystroke on Cancel, on screen and from the next save", async () => {
      const onRowSave = jest.fn(async () => true);
      renderNotes(onRowSave);
      fireEvent.click(done("one"));
      type("one", "a");
      await clickAsTimerFires(button("one", "cancel"));

      expect(note("one").value).toBe("");
      expect(note("one").closest("tr")).not.toHaveAttribute("data-dirty");

      fireEvent.click(done("one"));
      fireEvent.click(button("one", "save"));
      expect(onRowSave).toHaveBeenCalledWith(
        expect.objectContaining({ id: "one" }),
        { done: true }
      );
      await act(async () => undefined);
    });

    it("keeps both rows when two saves finish together", async () => {
      const finish: (() => void)[] = [];
      renderNotes(
        () => new Promise<void>((resolve) => void finish.push(resolve))
      );
      type("one", "a");
      type("two", "b");
      sendTyped();
      fireEvent.click(button("one", "save"));
      fireEvent.click(button("two", "save"));
      await act(async () => finish.forEach((resolve) => resolve()));

      expect(savedNotes()).toEqual(["a", "b"]);
    });
  }
);

interface OrderRow {
  id: string;
  note: string;
  version: number;
  children?: OrderRow[];
}

const loadedOrders = (): [OrderRow, OrderRow, OrderRow] => [
  { id: "one", note: "note one", version: 1 },
  { id: "two", note: "note two", version: 1 },
  { id: "three", note: "note three", version: 1 },
];
/** What the server has: a new row, a removed one, and changes in the others. */
const reloadedOrders = (): [OrderRow, OrderRow, OrderRow] => [
  { id: "new", note: "note new", version: 1 },
  { id: "one", note: "from server", version: 2 },
  { id: "two", note: "from someone else", version: 2 },
];

/** Every value drawn for row "one" since it was last emptied. */
const drawnForOne: unknown[] = [];

/** What a click on a note types, without the text editor's delay. */
let nextNote = "";

const orderRenderers: MasterDataGridConfig<OrderRow>["customRenderers"] = {
  note: ({ value, row, onUpdate }) => {
    const { id } = row.original;
    if (id === "one") drawnForOne.push(value);
    return (
      <button
        type="button"
        data-testid={`note-${id}`}
        onClick={() => onUpdate?.(nextNote)}
      >
        {String(value)}
      </button>
    );
  },
};

type SetOrders = React.Dispatch<React.SetStateAction<OrderRow[]>>;
let setOrders: SetOrders;
let finishSave: Record<string, () => void>;

interface OrdersProps {
  memoizeRows: boolean;
  mode?: "cell" | "row";
  initial?: OrderRow[];
  withRowId?: boolean;
  /** The rows as the app hands them over, made again on every render. */
  derive?: (rows: OrderRow[]) => OrderRow[];
  onDataChange?: jest.Mock;
  /** How the app keeps the rows it gets from `onDataChange`. */
  store?: (set: SetOrders, rows: OrderRow[]) => void;
  showGrid?: boolean;
}

/** An app that keeps its rows in state; `finishSave[id]` ends a row's save. */
function Orders({
  memoizeRows,
  mode = "cell",
  initial,
  withRowId = true,
  derive = (rows) => rows,
  onDataChange,
  store = (set, rows) => set(rows),
  showGrid = true,
}: OrdersProps) {
  const [orders, set] = useState(() => initial ?? loadedOrders());
  setOrders = set;
  return (
    <>
      <output data-testid="orders">
        {orders.map(({ id, note }) => `${id}: ${note}`).join(", ")}
      </output>
      {showGrid && (
        <MasterDataGrid
          data={derive(orders)}
          onDataChange={(rows: OrderRow[]) => {
            onDataChange?.(rows);
            store(set, rows);
          }}
          config={
            {
              schema: {
                type: "object",
                properties: { note: { type: "string", title: "Note" } },
              },
              localization: { locale: "en-US", timeZone: "UTC", lang: "en" },
              t: testResources,
              getRowId: withRowId ? (row: OrderRow) => row.id : undefined,
              memoizeRows,
              customRenderers: orderRenderers,
              ...(initial?.some((row) => row.children) && {
                subRows: {
                  getSubRows: (row: OrderRow) => row.children,
                  defaultExpanded: true,
                },
              }),
              editing: {
                enabled: true,
                mode,
                onRowSave: ({ id }: OrderRow) =>
                  new Promise<void>((resolve) => {
                    finishSave[id] = resolve;
                  }),
              },
            } as MasterDataGridConfig<OrderRow>
          }
        />
      )}
    </>
  );
}

const orderNote = (id: string) => screen.getByTestId(`note-${id}`);
const orderButton = (id: string, name: "edit" | "save") =>
  within(orderNote(id).closest("tr") as HTMLElement).getByRole("button", {
    name: `column.${name}`,
  });
const storedOrders = () => screen.getByTestId("orders").textContent;
const drawnOrders = () =>
  screen.getAllByTestId(/^note-/).map((cell) => cell.textContent);

function typeNote(id: string, value = `typed ${id}`) {
  nextNote = value;
  fireEvent.click(orderNote(id));
}

function typeAndSave(id: string, value?: string) {
  typeNote(id, value);
  fireEvent.click(orderButton(id, "save"));
}

function finish(id: string) {
  const end = finishSave[id];
  if (!end) throw new Error(`row "${id}" is not saving`);
  end();
}

/** Ends the save right after the app set its rows, or after they were drawn. */
async function reloadAndFinish(rows: Parameters<SetOrders>[0], drawn: boolean) {
  if (drawn) act(() => setOrders(rows));
  await act(async () => {
    if (!drawn) setOrders(rows);
    finish("one");
  });
}

describe.each([
  [false, false],
  [true, false],
  [false, true],
  [true, true],
])(
  "MasterDataGrid rows that change during a save (memoizeRows: %s, StrictMode: %s)",
  (memoizeRows, strict) => {
    beforeEach(() => {
      finishSave = {};
    });

    const renderOrders = (props: Omit<OrdersProps, "memoizeRows"> = {}) => {
      const view = render(<Orders memoizeRows={memoizeRows} {...props} />, {
        wrapper: strict ? StrictMode : undefined,
      });
      return {
        update: (next: Omit<OrdersProps, "memoizeRows">) =>
          view.rerender(<Orders memoizeRows={memoizeRows} {...next} />),
      };
    };

    it.each(["cell", "row"] as const)(
      "keeps the rows of a reload awaited in onRowSave (%s mode)",
      async (mode) => {
        renderOrders({ mode });
        if (mode === "row") fireEvent.click(orderButton("one", "edit"));
        typeAndSave("one");
        await reloadAndFinish(reloadedOrders(), false);

        expect(storedOrders()).toBe(
          "new: note new, one: from server, two: from someone else"
        );
        expect(drawnOrders()).toEqual([
          "note new",
          "from server",
          "from someone else",
        ]);
      }
    );

    it.each([false, true])(
      "shows the server's value in the saved row (reload drawn: %s)",
      async (drawn) => {
        renderOrders();
        typeAndSave("one");
        await reloadAndFinish(reloadedOrders(), drawn);

        expect(orderNote("one")).toHaveTextContent("from server");
        expect(orderNote("one").closest("tr")).not.toHaveAttribute(
          "data-dirty"
        );
      }
    );

    it("does not write into another record when a reload moves the rows without getRowId", async () => {
      renderOrders({ withRowId: false });
      typeAndSave("one");
      await reloadAndFinish(reloadedOrders(), true);

      expect(storedOrders()).toBe(
        "new: note new, one: from server, two: from someone else"
      );
    });

    it("writes into the saved row's object where a reload moved it", async () => {
      renderOrders({ withRowId: false });
      typeAndSave("one");
      await reloadAndFinish((rows) => [...rows].reverse(), true);

      expect(storedOrders()).toBe(
        "three: note three, two: note two, one: typed one"
      );
    });

    it("does not write into a row object the app reused for another record", async () => {
      renderOrders({ withRowId: false });
      typeAndSave("one");
      const next = reloadedOrders();
      await reloadAndFinish(
        (rows) => rows.map((row, index) => Object.assign(row, next[index])),
        true
      );

      expect(storedOrders()).toBe(
        "new: note new, one: from server, two: from someone else"
      );
    });

    it.each([
      ["removed the saved row", false, "two: note two"],
      ["removed the saved row", true, "two: note two"],
      ["changed its id", false, "one-b: from server, two: note two"],
      ["changed its id", true, "one-b: from server, two: note two"],
    ])(
      "leaves the rows alone when the reload %s (reload drawn: %s)",
      async (change, drawn, expected) => {
        const onDataChange = jest.fn();
        renderOrders({ onDataChange });
        typeAndSave("one");
        const two = loadedOrders()[1];
        await reloadAndFinish(
          change === "changed its id"
            ? [{ id: "one-b", note: "from server", version: 2 }, two]
            : [two],
          drawn
        );

        expect(storedOrders()).toBe(expected);
        expect(onDataChange).not.toHaveBeenCalled();
      }
    );

    it("keeps a reload when two rows are saving", async () => {
      renderOrders();
      typeAndSave("one");
      typeAndSave("two");
      const [added, one] = reloadedOrders();
      await reloadAndFinish([added, one, loadedOrders()[1]], false);
      expect(orderNote("two")).toHaveTextContent("typed two");
      await act(async () => finish("two"));

      expect(storedOrders()).toBe(
        "new: note new, one: from server, two: typed two"
      );
    });

    it("gives the parent the saved value when the grid unmounted during the save", async () => {
      const { update } = renderOrders();
      typeAndSave("one");
      update({ showGrid: false });
      await act(async () => finish("one"));

      expect(storedOrders()).toBe(
        "one: typed one, two: note two, three: note three"
      );
    });

    const withBusy = (rows: OrderRow[]) =>
      rows.map((row) => ({ ...row, busy: row.id === "one" }));
    const withTags = (rows: OrderRow[]) =>
      rows.map((row) => ({ ...row, tags: [row.version] }));
    const bumpVersion = (rows: OrderRow[]) =>
      rows.map((row) =>
        row.id === "one" ? { ...row, version: row.version + 1 } : row
      );
    const poll = () => loadedOrders().map((row) => ({ ...row, version: 9 }));
    it.each([
      ["a busy flag", undefined, withBusy, undefined],
      ["a version the app bumps", undefined, undefined, bumpVersion],
      ["a poll", undefined, undefined, poll],
      ["an array rebuilt on every render", withTags, withTags, undefined],
    ])(
      "shows the saved value when another field of the row changes during the save: %s",
      async (_case, before, during, change) => {
        const { update } = renderOrders({ derive: before });
        typeAndSave("one");
        update({ derive: during });
        await reloadAndFinish(change ?? ((rows) => rows), true);

        expect(drawnOrders()).toEqual(["typed one", "note two", "note three"]);
      }
    );

    it("shows the saved value when the app copies its rows on every render", async () => {
      const derive = (rows: OrderRow[]) => rows.map((row) => ({ ...row }));
      const { update } = renderOrders({ withRowId: false, derive });
      typeAndSave("one");
      update({ withRowId: false, derive });
      await act(async () => finish("one"));

      expect(drawnOrders()).toEqual(["typed one", "note two", "note three"]);
    });

    it("never draws the old value after a save without a reload", async () => {
      renderOrders();
      typeAndSave("one");
      drawnForOne.length = 0;
      await act(async () => finish("one"));

      expect(new Set(drawnForOne)).toEqual(new Set(["typed one"]));
    });

    it("calls onDataChange after a sub-row's save", async () => {
      const onDataChange = jest.fn();
      const [one, two] = loadedOrders();
      const tree = [{ ...two, children: [one] }];
      renderOrders({ onDataChange, initial: tree });
      typeAndSave("one");
      await act(async () => finish("one"));

      expect(onDataChange).toHaveBeenCalledTimes(1);
      expect(onDataChange).toHaveBeenCalledWith(tree);
    });

    it("keeps another row's unsaved changes through a reload", async () => {
      renderOrders();
      typeNote("two");
      typeAndSave("one");
      await reloadAndFinish(reloadedOrders(), true);

      expect(orderNote("two")).toHaveTextContent("typed two");
      expect(orderNote("two").closest("tr")).toHaveAttribute("data-dirty");
    });

    it("keeps both values when two saves end together and the app stores them in a transition", async () => {
      renderOrders({
        store: (set, rows) => startTransition(() => set(rows)),
      });
      typeAndSave("one");
      typeAndSave("two");
      await act(async () => {
        finish("one");
        finish("two");
      });

      expect(storedOrders()).toBe(
        "one: typed one, two: typed two, three: note three"
      );
    });

    it.each([true, false])(
      "calls onDataChange when the app put the typed value into the row object (getRowId: %s)",
      async (withRowId) => {
        const onDataChange = jest.fn();
        const initial = loadedOrders();
        renderOrders({ withRowId, onDataChange, initial });
        typeAndSave("one");
        initial[0].note = "typed one";
        await act(async () => finish("one"));

        const [one, two, three] = loadedOrders();
        expect(onDataChange.mock.calls).toEqual([
          [[{ ...one, note: "typed one" }, two, three]],
        ]);
      }
    );

    it("gives the parent both values when two saves end after an unmount", async () => {
      const { update } = renderOrders();
      typeAndSave("one");
      typeAndSave("two");
      update({ showGrid: false });
      await act(async () => finish("one"));
      await act(async () => finish("two"));

      expect(storedOrders()).toBe(
        "one: typed one, two: typed two, three: note three"
      );
    });

    it("sends the new value when an app that ignores onDataChange saves the row again", async () => {
      const onDataChange = jest.fn();
      renderOrders({ onDataChange, store: () => undefined });
      for (const value of ["a", "b"]) {
        typeAndSave("one", value);
        await act(async () => finish("one"));
      }

      const sent = onDataChange.mock.calls.map(
        ([rows]: [OrderRow[]]) => rows[0]?.note
      );
      expect(sent).toEqual(["a", "b"]);
    });
  }
);

describe("useEditing", () => {
  it("ends the save inside act, also when the data never changes", async () => {
    const row: NoteRow = { id: "one", done: false, note: "" };
    const data = [row];
    const onDataChange = jest.fn();
    const { result } = renderHook(() => {
      const [editingRows, setEditingRows] = useState<
        Record<string, Record<string, unknown>>
      >({});
      const editing = useEditing<NoteRow>({
        data,
        getRowId: ({ id }) => id,
        onDataChange,
        editingRows,
        setEditingRows,
        editing: { mode: "cell", onRowSave: async () => true },
      });
      return { ...editing, editingRows };
    });
    act(() => result.current.updateCellValue("one", "note", "a"));
    await act(async () => {
      expect(await result.current.saveEditingRow("one", row)).toBe(true);
    });

    expect(onDataChange).toHaveBeenCalledWith([{ ...row, note: "a" }]);
    expect(result.current.editingRows).toEqual({});
  });

  it("forgets changes its owner cleared, as the grid's Reset does", async () => {
    const onRowSave = jest.fn();
    const row: NoteRow = { id: "one", done: false, note: "" };
    const { result } = renderHook(() => {
      const [editingRows, setEditingRows] = useState<
        Record<string, Record<string, unknown>>
      >({});
      const editing = useEditing<NoteRow>({
        data: [row],
        getRowId: ({ id }) => id,
        editingRows,
        setEditingRows,
        editing: { mode: "cell", onRowSave },
      });
      return { ...editing, clear: () => setEditingRows({}) };
    });
    act(() => result.current.updateCellValue("one", "done", true));
    act(() => result.current.clear());
    await act(async () => {
      result.current.updateCellValue("one", "note", "a");
      await result.current.saveEditingRow("one", row);
    });

    expect(onRowSave).toHaveBeenCalledWith(row, { note: "a" });
  });
});

describe("CellRenderer when its row starts and stops editing", () => {
  // A cleared value goes up as `undefined`, and the grid then passes the loaded
  // value again, so `value` never changes here.
  const row: NoteRow = { id: "one", done: false, note: "loaded" };
  const cell = (isEditing: boolean) => (
    <CellRenderer<NoteRow>
      value={row.note}
      row={{ original: row } as unknown as Row<NoteRow>}
      column={{ id: "note" } as unknown as Column<NoteRow>}
      columnId="note"
      fieldName="note"
      isEditing={isEditing}
      editable
      onUpdate={jest.fn()}
      customRenderers={{
        note: ({ value, onUpdate }) => (
          <button type="button" onClick={() => onUpdate?.(undefined)}>
            {String(value ?? "empty")}
          </button>
        ),
      }}
    />
  );

  it("keeps a cleared value while editing and shows the loaded one after Cancel", () => {
    const { rerender } = render(cell(false));
    fireEvent.click(screen.getByRole("button", { name: "loaded" }));
    rerender(cell(true));
    expect(screen.getByRole("button")).toHaveTextContent("empty");

    rerender(cell(false));
    expect(screen.getByRole("button")).toHaveTextContent("loaded");
  });
});
