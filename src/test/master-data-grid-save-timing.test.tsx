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
import { StrictMode, useState } from "react";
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

describe("useEditing", () => {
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
