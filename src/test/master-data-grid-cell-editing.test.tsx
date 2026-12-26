// Import the helper FIRST: its jest.mock calls must register before the grid loads.
import { setupGridMocks, testResources } from "./helpers/grid-test-setup";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode, useMemo, useState } from "react";
import type { Column, Row } from "@tanstack/react-table";
import { MasterDataGrid } from "../custom/master-data-grid/components/master-data-grid";
import { CellRenderer } from "../custom/master-data-grid/components/table/cell-renderer";
import type {
  CellEditConfig,
  MasterDataGridConfig,
} from "../custom/master-data-grid/types";

// Virtual mode needs layout, which jsdom lacks. Render every row. The
// windowed body keeps the real module's other exports.
jest.mock("@tanstack/react-virtual", () => ({
  ...jest.requireActual("@tanstack/react-virtual"),
  useVirtualizer: ({ count }: { count: number }) => ({
    getVirtualItems: () =>
      Array.from({ length: count }, (_, i) => ({
        index: i,
        start: i * 36,
        end: (i + 1) * 36,
        key: i,
      })),
    getTotalSize: () => count * 36,
  }),
}));

setupGridMocks();

// A roles × permissions matrix: one boolean column per permission. "Export"
// is retired: a role that holds it may drop it, but no role may gain it.
interface RoleRow {
  id: string;
  role: string;
  read: boolean;
  write: boolean;
  export: boolean;
  note?: string;
  children?: RoleRow[];
}

const rows = (): RoleRow[] => [
  { id: "admin", role: "Admin", read: true, write: true, export: true },
  { id: "editor", role: "Editor", read: true, write: true, export: false },
  { id: "viewer", role: "Viewer", read: true, write: false, export: false },
];

/** Ten roles, so a windowed body has more rows than the three above. */
const tenRows = (): RoleRow[] => [
  ...rows(),
  ...Array.from({ length: 7 }, (_, i) => ({
    id: `role-${i + 4}`,
    role: `Role ${i + 4}`,
    read: false,
    write: false,
    export: false,
  })),
];

const localization = { locale: "en-US", timeZone: "UTC", lang: "en" };

const schema = {
  type: "object",
  properties: {
    role: { type: "string", title: "Role" },
    read: { type: "boolean", title: "Read" },
    write: { type: "boolean", title: "Write" },
    export: { type: "boolean", title: "Export" },
  },
};

const cellLabel = (columnLabel: string, row: RoleRow) =>
  `${columnLabel}, ${row.role}`;

const isColumnEditable = (columnId: string, row: RoleRow) =>
  columnId !== "role" && (columnId !== "export" || row.export);

function matrixConfig(
  memoizeRows: boolean,
  editing: Partial<CellEditConfig<RoleRow>> = {},
  extra: Partial<MasterDataGridConfig<RoleRow>> = {}
): MasterDataGridConfig<RoleRow> {
  return {
    localization,
    t: testResources,
    getRowId: (row: RoleRow) => row.id,
    memoizeRows,
    editing: {
      enabled: true,
      mode: "cell",
      booleanEditor: "checkbox",
      cellLabel,
      isColumnEditable,
      ...editing,
    },
    ...extra,
  } as MasterDataGridConfig<RoleRow>;
}

/** The grid with its rows kept in state, as an app keeps them. */
function Matrix({
  config,
  initial = rows(),
  gridSchema = schema,
}: {
  config: MasterDataGridConfig<RoleRow>;
  initial?: RoleRow[];
  gridSchema?: typeof schema;
}) {
  const [data, setData] = useState(initial);
  return (
    <MasterDataGrid
      data={data}
      config={{ ...config, schema: gridSchema } as MasterDataGridConfig<RoleRow>}
      onDataChange={setData}
    />
  );
}

const box = (name: string) => screen.getByRole("checkbox", { name });
const rowOf = (name: string) => box(name).closest("tr") as HTMLElement;
const saveIn = (row: HTMLElement) =>
  within(row).queryByRole("button", { name: "column.save" });
const cancelIn = (row: HTMLElement) =>
  within(row).queryByRole("button", { name: "column.cancel" });

const withNote = {
  ...schema,
  properties: { ...schema.properties, note: { type: "string", title: "Note" } },
} as typeof schema;

const withDue = {
  ...schema,
  properties: {
    ...schema.properties,
    due: { type: "string", format: "date", title: "Due" },
  },
} as typeof schema;

async function settle(ms = 0) {
  // the date picker is lazy-loaded; a text cell sends its change after a delay
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

function daySegment(container: HTMLElement, type: string) {
  return container.querySelector<HTMLElement>(
    `[data-testid$="_calendar_input_1"] [role="spinbutton"][data-type="${type}"]`
  )!;
}

const shownDay = (container: HTMLElement) =>
  ["year", "month", "day"]
    .map((type) => daySegment(container, type).textContent)
    .join("-");

describe.each([false, true])("MasterDataGrid cell editing (memoizeRows: %s)", (memoizeRows) => {
  it("shows a checkbox in every editable boolean cell, with no Edit button", () => {
    render(<Matrix config={matrixConfig(memoizeRows)} />);
    expect(box("Write, Viewer")).not.toBeChecked();
    expect(box("Read, Admin")).toBeChecked();
    expect(screen.getAllByRole("checkbox")).toHaveLength(9);
    expect(screen.queryByRole("button", { name: "column.edit" })).toBeNull();
  });

  it("ticks a box at once, keeps focus on the same node and marks only that row", async () => {
    const user = userEvent.setup();
    render(<Matrix config={matrixConfig(memoizeRows)} />);
    const before = box("Write, Viewer");
    await user.click(before);

    const after = box("Write, Viewer");
    expect(after).toBe(before);
    expect(after).toHaveFocus();
    expect(after).toBeChecked();

    const viewer = rowOf("Write, Viewer");
    expect(viewer).toHaveAttribute("data-dirty", "true");
    expect(viewer).toHaveClass("bg-warning/10");
    expect(saveIn(viewer)).toBeInTheDocument();
    expect(cancelIn(viewer)).toBeInTheDocument();

    const editor = rowOf("Write, Editor");
    expect(editor).not.toHaveAttribute("data-dirty");
    expect(saveIn(editor)).toBeNull();
  });

  it("clears the row when a box is ticked back", async () => {
    const user = userEvent.setup();
    render(<Matrix config={matrixConfig(memoizeRows)} />);
    await user.click(box("Write, Viewer"));
    await user.click(box("Write, Viewer"));

    const viewer = rowOf("Write, Viewer");
    expect(box("Write, Viewer")).not.toBeChecked();
    expect(viewer).not.toHaveAttribute("data-dirty");
    expect(saveIn(viewer)).toBeNull();
  });

  it("saves only the changed keys and keeps the new value", async () => {
    const user = userEvent.setup();
    const onRowSave = jest.fn();
    render(<Matrix config={matrixConfig(memoizeRows, { onRowSave })} />);
    await user.click(box("Write, Viewer"));
    await user.click(box("Read, Viewer"));
    await user.click(saveIn(rowOf("Write, Viewer"))!);

    expect(onRowSave).toHaveBeenCalledTimes(1);
    expect(onRowSave).toHaveBeenCalledWith(
      expect.objectContaining({ id: "viewer" }),
      { write: true, read: false }
    );
    await waitFor(() =>
      expect(rowOf("Write, Viewer")).not.toHaveAttribute("data-dirty")
    );
    expect(box("Write, Viewer")).toBeChecked();
    expect(box("Read, Viewer")).not.toBeChecked();
  });

  it("keeps the changes when the save returns false", async () => {
    const user = userEvent.setup();
    const onRowSave = jest.fn().mockResolvedValue(false);
    render(<Matrix config={matrixConfig(memoizeRows, { onRowSave })} />);
    await user.click(box("Write, Viewer"));
    await user.click(saveIn(rowOf("Write, Viewer"))!);

    await waitFor(() => expect(onRowSave).toHaveBeenCalled());
    expect(rowOf("Write, Viewer")).toHaveAttribute("data-dirty", "true");
    expect(box("Write, Viewer")).toBeChecked();
    expect(saveIn(rowOf("Write, Viewer"))).toBeEnabled();
  });

  it("keeps the changes when the save rejects", async () => {
    const user = userEvent.setup();
    const onRowSave = jest.fn().mockRejectedValue(new Error("offline"));
    render(<Matrix config={matrixConfig(memoizeRows, { onRowSave })} />);
    await user.click(box("Write, Viewer"));
    await user.click(saveIn(rowOf("Write, Viewer"))!);

    await waitFor(() =>
      expect(saveIn(rowOf("Write, Viewer"))).toBeEnabled()
    );
    expect(rowOf("Write, Viewer")).toHaveAttribute("data-dirty", "true");
    expect(box("Write, Viewer")).toBeChecked();
  });

  it("disables Save while the save runs", async () => {
    const user = userEvent.setup();
    let finish: () => void = () => undefined;
    const onRowSave = jest.fn(
      () => new Promise<void>((resolve) => (finish = resolve))
    );
    render(<Matrix config={matrixConfig(memoizeRows, { onRowSave })} />);
    await user.click(box("Write, Viewer"));
    await user.click(saveIn(rowOf("Write, Viewer"))!);

    expect(saveIn(rowOf("Write, Viewer"))).toBeDisabled();
    await act(async () => finish());
    await waitFor(() =>
      expect(rowOf("Write, Viewer")).not.toHaveAttribute("data-dirty")
    );
  });

  it("restores the values on Cancel", async () => {
    const user = userEvent.setup();
    const onRowCancel = jest.fn();
    render(<Matrix config={matrixConfig(memoizeRows, { onRowCancel })} />);
    await user.click(box("Write, Viewer"));
    await user.click(box("Read, Viewer"));
    await user.click(cancelIn(rowOf("Write, Viewer"))!);

    expect(onRowCancel).toHaveBeenCalledWith(
      expect.objectContaining({ id: "viewer" })
    );
    expect(box("Write, Viewer")).not.toBeChecked();
    expect(box("Read, Viewer")).toBeChecked();
    expect(rowOf("Write, Viewer")).not.toHaveAttribute("data-dirty");
  });

  it("lets a row untick and tick again a column it may only keep", async () => {
    const user = userEvent.setup();
    render(<Matrix config={matrixConfig(memoizeRows)} />);
    const adminExport = box("Export, Admin");
    expect(adminExport).toBeEnabled();

    await user.click(adminExport);
    expect(box("Export, Admin")).not.toBeChecked();
    expect(box("Export, Admin")).toBeEnabled();
    await user.click(box("Export, Admin"));
    expect(box("Export, Admin")).toBeChecked();
    expect(rowOf("Export, Admin")).not.toHaveAttribute("data-dirty");
  });

  it("shows a disabled box where the column can't be edited for the row", () => {
    render(<Matrix config={matrixConfig(memoizeRows)} />);
    expect(box("Export, Viewer")).toBeDisabled();
    expect(box("Export, Viewer")).not.toBeChecked();
  });

  it("shows disabled boxes in a row that can't be edited", () => {
    render(
      <Matrix
        config={matrixConfig(memoizeRows, {
          isRowEditable: (row: RoleRow) => row.id !== "admin",
        })}
      />
    );
    expect(box("Read, Admin")).toBeDisabled();
    expect(box("Read, Admin")).toBeChecked();
    expect(box("Read, Editor")).toBeEnabled();
  });

  it("reports the changed rows through onDirtyChange", async () => {
    const user = userEvent.setup();
    const onDirtyChange = jest.fn();
    render(<Matrix config={matrixConfig(memoizeRows, { onDirtyChange })} />);
    await user.click(box("Write, Viewer"));
    expect(onDirtyChange).toHaveBeenLastCalledWith(["viewer"]);
    await user.click(box("Read, Editor"));
    expect(onDirtyChange).toHaveBeenLastCalledWith(["editor", "viewer"]);
    await user.click(box("Write, Viewer"));
    expect(onDirtyChange).toHaveBeenLastCalledWith(["editor"]);
    expect(onDirtyChange).toHaveBeenCalledTimes(3);
  });

  it("names each box after its column without cellLabel", () => {
    render(<Matrix config={matrixConfig(memoizeRows, { cellLabel: undefined })} />);
    expect(screen.getAllByRole("checkbox", { name: "Write" })).toHaveLength(3);
  });

  it("uses a switch for booleans unless booleanEditor is checkbox", () => {
    render(
      <Matrix config={matrixConfig(memoizeRows, { booleanEditor: undefined })} />
    );
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.getByRole("switch", { name: "Write, Viewer" })).toBeEnabled();
  });

  it("edits a text cell at once and marks its row", async () => {
    const user = userEvent.setup();
    render(
      <Matrix
        config={matrixConfig(memoizeRows)}
        gridSchema={withNote}
        initial={rows().map((row) => ({ ...row, note: "" }))}
      />
    );
    const note = screen.getByRole("textbox", { name: "Note, Viewer" });
    await user.type(note, "x");
    await waitFor(() =>
      expect(note.closest("tr")).toHaveAttribute("data-dirty", "true")
    );
  });

  it("sends a switch's change at once", async () => {
    const user = userEvent.setup();
    render(
      <Matrix config={matrixConfig(memoizeRows, { booleanEditor: undefined })} />
    );
    await user.click(screen.getByRole("switch", { name: "Write, Viewer" }));
    // no wait: a toggle skips the text cells' delay
    expect(
      screen.getByRole("switch", { name: "Write, Viewer" }).closest("tr")
    ).toHaveAttribute("data-dirty", "true");
  });

  it("locks the row's editors while its save runs, keeping the same nodes", async () => {
    const user = userEvent.setup();
    let finish: (saved: boolean) => void = () => undefined;
    const onRowSave = jest.fn(
      () => new Promise<boolean>((resolve) => (finish = resolve))
    );
    render(<Matrix config={matrixConfig(memoizeRows, { onRowSave })} />);
    const read = box("Read, Viewer");
    await user.click(box("Write, Viewer"));
    await user.click(saveIn(rowOf("Write, Viewer"))!);

    expect(box("Read, Viewer")).toBe(read);
    expect(read).toBeDisabled();
    expect(box("Write, Viewer")).toBeDisabled();
    expect(cancelIn(rowOf("Write, Viewer"))).toBeDisabled();
    expect(box("Read, Editor")).toBeEnabled();

    await act(async () => finish(true));
    await waitFor(() =>
      expect(rowOf("Write, Viewer")).not.toHaveAttribute("data-dirty")
    );
    expect(box("Read, Viewer")).toBe(read);
    expect(read).toBeEnabled();
    expect(box("Write, Viewer")).toBeChecked();
  });

  it("unlocks the row and keeps its changes when the save fails", async () => {
    const user = userEvent.setup();
    let finish: (saved: boolean) => void = () => undefined;
    const onRowSave = jest.fn(
      () => new Promise<boolean>((resolve) => (finish = resolve))
    );
    render(<Matrix config={matrixConfig(memoizeRows, { onRowSave })} />);
    await user.click(box("Write, Viewer"));
    await user.click(saveIn(rowOf("Write, Viewer"))!);
    expect(box("Read, Viewer")).toBeDisabled();

    await act(async () => finish(false));
    await waitFor(() => expect(box("Read, Viewer")).toBeEnabled());
    expect(rowOf("Write, Viewer")).toHaveAttribute("data-dirty", "true");
    expect(cancelIn(rowOf("Write, Viewer"))).toBeEnabled();
  });

  it("leaves no hidden change when Cancel follows a keystroke at once", async () => {
    const user = userEvent.setup();
    const onRowSave = jest.fn();
    render(
      <Matrix
        config={matrixConfig(memoizeRows, { onRowSave })}
        gridSchema={withNote}
        initial={rows().map((row) => ({ ...row, note: "" }))}
      />
    );
    const note = screen.getByRole<HTMLInputElement>("textbox", {
      name: "Note, Viewer",
    });
    await user.type(note, "ab");
    await waitFor(() =>
      expect(note.closest("tr")).toHaveAttribute("data-dirty", "true")
    );
    await user.type(note, "c");
    await user.click(cancelIn(note.closest("tr") as HTMLElement)!);
    await settle(300);

    expect(note.value).toBe("");
    expect(note.closest("tr")).not.toHaveAttribute("data-dirty");
    expect(onRowSave).not.toHaveBeenCalled();
  });

  // The picker is lazy-loaded; the first test to load it compiles it.
  it("shows a date cell's loaded day again after Cancel", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <Matrix
        config={matrixConfig(memoizeRows)}
        gridSchema={withDue}
        initial={[{ ...rows()[2]!, due: "2026-12-09" } as RoleRow]}
      />
    );
    await waitFor(() => expect(shownDay(container)).toBe("2026-12-09"), {
      timeout: 20_000,
    });

    await user.click(daySegment(container, "day"));
    await user.keyboard("{ArrowUp}");
    const row = daySegment(container, "day").closest("tr") as HTMLElement;
    await waitFor(() => expect(row).toHaveAttribute("data-dirty", "true"));
    expect(shownDay(container)).toBe("2026-12-10");

    await user.click(cancelIn(row)!);
    await waitFor(() => expect(shownDay(container)).toBe("2026-12-09"));
    await settle(300);
    expect(shownDay(container)).toBe("2026-12-09");
    expect(row).not.toHaveAttribute("data-dirty");
  }, 40_000);

  it("reports a row id that contains a line break as one id", async () => {
    const user = userEvent.setup();
    const onDirtyChange = jest.fn();
    render(
      <Matrix
        config={matrixConfig(
          memoizeRows,
          { onDirtyChange },
          { getRowId: (row: RoleRow) => `${row.id}\n1` }
        )}
      />
    );
    await user.click(box("Write, Viewer"));
    expect(onDirtyChange).toHaveBeenLastCalledWith(["viewer\n1"]);
  });

  it("tints a changed row's pinned cells too", async () => {
    const user = userEvent.setup();
    render(
      <Matrix
        config={matrixConfig(memoizeRows, {}, { pinning: { left: ["role"] } })}
      />
    );
    await user.click(box("Write, Viewer"));
    expect(screen.getByText("Viewer").closest("td")).toHaveClass(
      "from-warning/10"
    );
    expect(screen.getByText("Editor").closest("td")).not.toHaveClass(
      "from-warning/10"
    );
  });

  it("saves a keystroke still waiting when Save is clicked", async () => {
    const user = userEvent.setup();
    let finish: (saved: boolean) => void = () => undefined;
    const onRowSave = jest.fn(
      () => new Promise<boolean>((resolve) => (finish = resolve))
    );
    render(
      <Matrix
        config={matrixConfig(memoizeRows, { onRowSave })}
        gridSchema={withNote}
        initial={rows().map((row) => ({ ...row, note: "" }))}
      />
    );
    const note = screen.getByRole<HTMLInputElement>("textbox", {
      name: "Note, Viewer",
    });
    await user.type(note, "ab");
    await waitFor(() =>
      expect(note.closest("tr")).toHaveAttribute("data-dirty", "true")
    );
    await user.type(note, "c");
    await user.click(saveIn(note.closest("tr") as HTMLElement)!);

    expect(onRowSave).toHaveBeenCalledWith(
      expect.objectContaining({ id: "viewer" }),
      { note: "abc" }
    );
    await settle(300);
    await act(async () => finish(true));
    await waitFor(() =>
      expect(note.closest("tr")).not.toHaveAttribute("data-dirty")
    );
    expect(note.value).toBe("abc");
  });

  it("disables number, choice and custom editors while the row saves", async () => {
    const user = userEvent.setup();
    let finish: (saved: boolean) => void = () => undefined;
    const onRowSave = jest.fn(
      () => new Promise<boolean>((resolve) => (finish = resolve))
    );
    const withMore = {
      ...schema,
      properties: {
        ...schema.properties,
        level: { type: "integer", title: "Level" },
        tier: { type: "string", enum: ["gold", "silver"], title: "Tier" },
        note: { type: "string", title: "Note" },
      },
    } as typeof schema;
    render(
      <Matrix
        config={matrixConfig(
          memoizeRows,
          { onRowSave },
          {
            customRenderers: {
              note: ({ row, disabled }) => (
                <input
                  aria-label={`Custom note, ${row.original.role}`}
                  disabled={disabled}
                  readOnly
                />
              ),
            },
          }
        )}
        gridSchema={withMore}
        initial={rows().map((row) => ({
          ...row,
          level: 1,
          tier: "gold",
          note: "",
        }))}
      />
    );
    const custom = screen.getByRole("textbox", { name: "Custom note, Viewer" });
    expect(custom).toBeEnabled();
    await user.click(box("Write, Viewer"));
    await user.click(saveIn(rowOf("Write, Viewer"))!);

    expect(screen.getByRole("spinbutton", { name: "Level, Viewer" })).toBeDisabled();
    expect(screen.getByRole("combobox", { name: "Tier, Viewer" })).toBeDisabled();
    expect(custom).toBeDisabled();
    expect(screen.getByRole("spinbutton", { name: "Level, Editor" })).toBeEnabled();

    await act(async () => finish(true));
    await waitFor(() => expect(custom).toBeEnabled());
  });

  it("marks a changed sub-row and reports its id", async () => {
    const user = userEvent.setup();
    const onDirtyChange = jest.fn();
    const tree: RoleRow[] = [
      {
        ...rows()[0]!,
        children: [
          { id: "admin-sub", role: "Sub", read: false, write: false, export: false },
        ],
      },
    ];
    render(
      <Matrix
        config={matrixConfig(
          memoizeRows,
          { onDirtyChange },
          {
            subRows: {
              getSubRows: (row: RoleRow) => row.children,
              expanderColumn: "role",
              defaultExpanded: true,
            },
          } as Partial<MasterDataGridConfig<RoleRow>>
        )}
        initial={tree}
      />
    );
    await user.click(box("Write, Sub"));

    expect(rowOf("Write, Sub")).toHaveAttribute("data-dirty", "true");
    expect(rowOf("Write, Admin")).not.toHaveAttribute("data-dirty");
    expect(onDirtyChange).toHaveBeenLastCalledWith(["admin-sub"]);
  });

  it("takes the first pick in an empty date cell", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <Matrix
        config={matrixConfig(memoizeRows)}
        gridSchema={withDue}
        initial={[{ ...rows()[2]!, due: undefined } as unknown as RoleRow]}
      />
    );
    await waitFor(() => expect(daySegment(container, "month")).toBeTruthy(), {
      timeout: 20_000,
    });
    // Year and month first, then the day: the date is complete only at the
    // last keystroke, so the picker reports exactly once.
    await user.click(daySegment(container, "year"));
    await user.keyboard("2026");
    await user.click(daySegment(container, "month"));
    await user.keyboard("12");
    await user.click(daySegment(container, "day"));
    await user.keyboard("9");

    const row = daySegment(container, "day").closest("tr") as HTMLElement;
    await waitFor(() => expect(row).toHaveAttribute("data-dirty", "true"));
    expect(shownDay(container)).toBe("2026-12-09");
  }, 40_000);

  it("loads date and date-time cells clean under StrictMode", async () => {
    const onDirtyChange = jest.fn();
    const withWhen = {
      ...schema,
      properties: {
        ...schema.properties,
        due: { type: "string", format: "date", title: "Due" },
        at: { type: "string", format: "date-time", title: "At" },
      },
    } as typeof schema;
    const { container } = render(
      <StrictMode>
        <Matrix
          config={matrixConfig(memoizeRows, { onDirtyChange })}
          gridSchema={withWhen}
          initial={rows().map(
            (row) =>
              ({
                ...row,
                due: "2026-12-09T00:00:00Z",
                at: "2026-12-09T10:30:00Z",
              }) as unknown as RoleRow
          )}
        />
      </StrictMode>
    );
    await waitFor(() => expect(daySegment(container, "day")).toBeTruthy(), {
      timeout: 20_000,
    });
    await settle(300);

    expect(container.querySelector('tr[data-dirty="true"]')).toBeNull();
    expect(onDirtyChange).not.toHaveBeenCalledWith(
      expect.arrayContaining([expect.any(String)])
    );
  }, 40_000);

  it("keeps cellClassName on a box that can't be edited", () => {
    render(
      <Matrix
        config={matrixConfig(memoizeRows, {}, { cellClassName: () => "marked" })}
      />
    );
    expect(box("Export, Viewer").parentElement).toHaveClass("marked");
  });
});

const roleId = (row: RoleRow) => row.id;

/** An app that changes its editing rules: "Lock" makes every row read-only. */
function RulesApp({
  memoizeRows,
  onDirtyChange,
}: {
  memoizeRows: boolean;
  onDirtyChange?: (rowIds: string[]) => void;
}) {
  const [locked, setLocked] = useState(false);
  const [data, setData] = useState(rows());
  const editing = useMemo(
    () => ({
      enabled: true,
      mode: "cell" as const,
      booleanEditor: "checkbox" as const,
      cellLabel: (column: string, row: RoleRow) =>
        locked ? `${column}, ${row.role} (locked)` : `${column}, ${row.role}`,
      isRowEditable: () => !locked,
      onDirtyChange,
    }),
    [locked, onDirtyChange]
  );
  return (
    <>
      <button type="button" onClick={() => setLocked(true)}>
        Lock
      </button>
      <MasterDataGrid
        data={data}
        onDataChange={setData}
        config={
          {
            schema,
            localization,
            t: testResources,
            memoizeRows,
            getRowId: roleId,
            editing,
          } as MasterDataGridConfig<RoleRow>
        }
      />
    </>
  );
}

describe.each([false, true])(
  "MasterDataGrid cell editing when the app changes its rules (memoizeRows: %s)",
  (memoizeRows) => {
    it("redraws every row with the new rules and names", async () => {
      const user = userEvent.setup();
      render(<RulesApp memoizeRows={memoizeRows} />);
      expect(box("Read, Admin")).toBeEnabled();
      await user.click(screen.getByRole("button", { name: "Lock" }));

      expect(box("Read, Admin (locked)")).toBeDisabled();
      expect(box("Write, Viewer (locked)")).toBeDisabled();
      expect(screen.queryByRole("checkbox", { name: "Read, Admin" })).toBeNull();
    });

    it("keeps Cancel, but not Save, on a changed row made read-only", async () => {
      const user = userEvent.setup();
      const onDirtyChange = jest.fn();
      render(<RulesApp memoizeRows={memoizeRows} onDirtyChange={onDirtyChange} />);
      await user.click(box("Write, Viewer"));
      await user.click(screen.getByRole("button", { name: "Lock" }));

      const viewer = rowOf("Write, Viewer (locked)");
      expect(viewer).toHaveAttribute("data-dirty", "true");
      expect(saveIn(viewer)).toBeNull();
      await user.click(cancelIn(viewer)!);

      expect(rowOf("Write, Viewer (locked)")).not.toHaveAttribute("data-dirty");
      expect(box("Write, Viewer (locked)")).not.toBeChecked();
      expect(onDirtyChange).toHaveBeenLastCalledWith([]);
    });
  }
);

/** The documented app: the whole config written inline, re-rendering on onDirtyChange. */
function InlineApp({ memoizeRows }: { memoizeRows: boolean }) {
  const [data, setData] = useState(rows());
  const [unsaved, setUnsaved] = useState(false);
  return (
    <>
      <output data-testid="unsaved">{String(unsaved)}</output>
      <MasterDataGrid
        data={data}
        onDataChange={(next) => setData(next)}
        config={
          {
            schema,
            localization,
            t: testResources,
            memoizeRows,
            getRowId: (row: RoleRow) => row.id,
            pinning: { left: ["role"] },
            editing: {
              enabled: true,
              mode: "cell",
              booleanEditor: "checkbox",
              cellLabel: (column: string, row: RoleRow) =>
                `${column}, ${row.role}`,
              isColumnEditable: (columnId: string, row: RoleRow) =>
                columnId !== "role" && (columnId !== "export" || row.export),
              onRowSave: async () => true,
              onDirtyChange: (rowIds: string[]) =>
                setUnsaved(rowIds.length > 0),
            },
          } as MasterDataGridConfig<RoleRow>
        }
      />
    </>
  );
}

describe.each([false, true])(
  "MasterDataGrid cell editing with an inline config (memoizeRows: %s)",
  (memoizeRows) => {
    it("keeps the same node and focus when the app re-renders on onDirtyChange", async () => {
      const user = userEvent.setup();
      render(<InlineApp memoizeRows={memoizeRows} />);
      const before = box("Write, Viewer");
      await user.click(before);

      expect(screen.getByTestId("unsaved")).toHaveTextContent("true");
      const after = box("Write, Viewer");
      expect(after).toBe(before);
      expect(after).toHaveFocus();
      expect(after).toBeChecked();
    });

    it("saves and reports the row clean again", async () => {
      const user = userEvent.setup();
      render(<InlineApp memoizeRows={memoizeRows} />);
      await user.click(box("Write, Viewer"));
      await user.click(saveIn(rowOf("Write, Viewer"))!);

      await waitFor(() =>
        expect(screen.getByTestId("unsaved")).toHaveTextContent("false")
      );
      expect(rowOf("Write, Viewer")).not.toHaveAttribute("data-dirty");
      expect(box("Write, Viewer")).toBeChecked();
    });
  }
);

describe.each([
  ["virtual", { enableVirtualization: true }],
  ["windowed", { windowedRows: {} }],
] as const)("MasterDataGrid cell editing in the %s body", (_, body) => {
  it.each([false, true])(
    "marks a changed row among ten (memoizeRows: %s)",
    async (memoizeRows) => {
      const user = userEvent.setup();
      render(
        <Matrix
          config={matrixConfig(
            memoizeRows,
            {},
            body as Partial<MasterDataGridConfig<RoleRow>>
          )}
          initial={tenRows()}
        />
      );
      expect(screen.getAllByRole("checkbox", { name: /^Write, / })).toHaveLength(
        10
      );
      await user.click(box("Write, Viewer"));
      expect(rowOf("Write, Viewer")).toHaveAttribute("data-dirty", "true");
      expect(rowOf("Write, Editor")).not.toHaveAttribute("data-dirty");
    }
  );

  it("does not save a row with an invalid cell", async () => {
    const user = userEvent.setup();
    const onRowSave = jest.fn();
    const role = { type: "string", title: "Role", minLength: 5 };
    render(
      <Matrix
        config={matrixConfig(
          false,
          { onRowSave, cellLabel: undefined, isColumnEditable: undefined },
          body as Partial<MasterDataGridConfig<RoleRow>>
        )}
        initial={tenRows()}
        gridSchema={{
          ...schema,
          properties: { ...schema.properties, role },
        }}
      />
    );
    const field = screen.getAllByRole("textbox", { name: "Role" })[2]!;
    const viewer = field.closest("tr")!;
    await user.type(field, "{Backspace}{Backspace}");
    await user.click(await waitFor(() => saveIn(viewer)!));
    expect(field).toHaveFocus();
    expect(onRowSave).not.toHaveBeenCalled();
    await user.type(field, "er");
    await user.type(field, "s");
    await user.click(saveIn(viewer)!);
    expect(onRowSave).toHaveBeenCalledWith(
      expect.objectContaining({ id: "viewer" }),
      { role: "Viewers" }
    );
  });
});

describe("MasterDataGrid row editing with isColumnEditable", () => {
  it("keeps a column read-only while its row is open", async () => {
    const user = userEvent.setup();
    render(
      <Matrix
        config={matrixConfig(false, {
          mode: "row",
          booleanEditor: undefined,
          cellLabel: undefined,
          isColumnEditable: (columnId: string) => columnId !== "role",
        })}
      />
    );
    const viewer = screen.getByText("Viewer").closest("tr") as HTMLElement;
    await user.click(
      within(viewer).getByRole("button", { name: "column.edit" })
    );
    const openRow = screen.getAllByRole("switch", { name: "Write" })[0]!
      .closest("tr") as HTMLElement;
    expect(within(openRow).getByText("Viewer")).toBeInTheDocument();
    expect(within(openRow).queryByRole("textbox", { name: "Role" })).toBeNull();
    expect(openRow).not.toHaveAttribute("data-dirty");
  });
});

describe("MasterDataGrid row editing", () => {
  const rowMode = (editing: Partial<CellEditConfig<RoleRow>> = {}) =>
    matrixConfig(false, {
      mode: "row",
      booleanEditor: undefined,
      cellLabel: undefined,
      isColumnEditable: undefined,
      ...editing,
    });
  const openRow = () =>
    screen.getAllByRole("switch", { name: "Write" })[0]!.closest(
      "tr"
    ) as HTMLElement;
  async function openViewer(user: ReturnType<typeof userEvent.setup>) {
    const viewer = screen.getByText("Viewer").closest("tr") as HTMLElement;
    await user.click(within(viewer).getByRole("button", { name: "column.edit" }));
  }

  it("keeps Save and Cancel after a change back, and then saves no key", async () => {
    const user = userEvent.setup();
    const onRowSave = jest.fn();
    render(<Matrix config={rowMode({ onRowSave })} />);
    await openViewer(user);
    const write = within(openRow()).getByRole("switch", { name: "Write" });
    await user.click(write);
    await user.click(write);

    expect(saveIn(openRow())).toBeInTheDocument();
    expect(cancelIn(openRow())).toBeInTheDocument();
    await user.click(saveIn(openRow())!);
    expect(onRowSave).toHaveBeenCalledWith(
      expect.objectContaining({ id: "viewer" }),
      {}
    );
  });

  it("keeps the row open when the save returns false", async () => {
    const user = userEvent.setup();
    const onRowSave = jest.fn().mockResolvedValue(false);
    render(<Matrix config={rowMode({ onRowSave })} />);
    await openViewer(user);
    await user.click(within(openRow()).getByRole("switch", { name: "Write" }));
    await user.click(saveIn(openRow())!);

    await waitFor(() => expect(saveIn(openRow())).toBeEnabled());
    expect(within(openRow()).getByRole("switch", { name: "Write" })).toBeChecked();
  });

  it("locks the open row's editors while its save runs", async () => {
    const user = userEvent.setup();
    let finish: () => void = () => undefined;
    const onRowSave = jest.fn(
      () => new Promise<void>((resolve) => (finish = resolve))
    );
    render(<Matrix config={rowMode({ onRowSave })} />);
    await openViewer(user);
    await user.click(within(openRow()).getByRole("switch", { name: "Write" }));
    await user.click(saveIn(openRow())!);

    expect(within(openRow()).getByRole("switch", { name: "Read" })).toBeDisabled();
    expect(cancelIn(openRow())).toBeDisabled();
    await act(async () => finish());
    await waitFor(() =>
      expect(screen.queryAllByRole("switch", { name: "Write" })).toHaveLength(0)
    );
  });
});

describe("CellRenderer with a value from outside", () => {
  type Item = { due: string };
  const cell = (value: string, onUpdate: (value: unknown) => void) => (
    <CellRenderer<Item>
      value={value}
      row={{ original: { due: value } } as unknown as Row<Item>}
      column={{ id: "due" } as unknown as Column<Item>}
      columnId="due"
      fieldName="due"
      schemaProperty={{ type: "string", format: "date", title: "Due" }}
      isEditing
      editable
      onUpdate={onUpdate}
    />
  );

  it("shows a date cell's new day and sends nothing back", async () => {
    const onUpdate = jest.fn();
    const { container, rerender } = render(cell("2026-12-09", onUpdate));
    await waitFor(() => expect(shownDay(container)).toBe("2026-12-09"), {
      timeout: 20_000,
    });

    rerender(cell("2026-12-11", onUpdate));
    await waitFor(() => expect(shownDay(container)).toBe("2026-12-11"));
    await settle(300);
    expect(onUpdate).not.toHaveBeenCalled();
  }, 40_000);
});
