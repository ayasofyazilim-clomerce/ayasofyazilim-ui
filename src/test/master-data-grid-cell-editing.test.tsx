// Import the helper FIRST: its jest.mock calls must register before the grid loads.
import { setupGridMocks, testResources } from "./helpers/grid-test-setup";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { MasterDataGrid } from "../custom/master-data-grid/components/master-data-grid";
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
}

const rows = (): RoleRow[] => [
  { id: "admin", role: "Admin", read: true, write: true, export: true },
  { id: "editor", role: "Editor", read: true, write: true, export: false },
  { id: "viewer", role: "Viewer", read: true, write: false, export: false },
];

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
    localization: { locale: "en-US", timeZone: "UTC", lang: "en" },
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
    const withNote = {
      ...schema,
      properties: {
        ...schema.properties,
        note: { type: "string", title: "Note" },
      },
    };
    render(
      <Matrix
        config={matrixConfig(memoizeRows)}
        gridSchema={withNote as typeof schema}
        initial={rows().map((row) => ({ ...row, note: "" }))}
      />
    );
    const note = screen.getByRole("textbox", { name: "Note, Viewer" });
    await user.type(note, "x");
    await waitFor(() =>
      expect(note.closest("tr")).toHaveAttribute("data-dirty", "true")
    );
  });
});

describe.each([
  ["virtual", { enableVirtualization: true }],
  ["windowed", { windowedRows: {} }],
] as const)("MasterDataGrid cell editing in the %s body", (_, body) => {
  it.each([false, true])(
    "marks a changed row (memoizeRows: %s)",
    async (memoizeRows) => {
      const user = userEvent.setup();
      render(
        <Matrix
          config={matrixConfig(
            memoizeRows,
            {},
            body as Partial<MasterDataGridConfig<RoleRow>>
          )}
        />
      );
      await user.click(box("Write, Viewer"));
      expect(rowOf("Write, Viewer")).toHaveAttribute("data-dirty", "true");
      expect(rowOf("Write, Editor")).not.toHaveAttribute("data-dirty");
    }
  );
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
