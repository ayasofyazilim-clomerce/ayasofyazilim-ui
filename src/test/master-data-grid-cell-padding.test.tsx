// Import the helper FIRST: its jest.mock calls must register before the grid loads.
import { renderGrid, setupGridMocks } from "./helpers/grid-test-setup";
import { screen } from "@testing-library/react";
import { Pencil } from "lucide-react";
import type { RowAction } from "../custom/master-data-grid/types";

/**
 * A cell renderer that returns a button (a name that opens a side panel, say)
 * keeps the cell's padding, so its text lines up with the plain cells and the
 * header. Only the grid's own controls that fill a cell drop it.
 */

setupGridMocks();

interface Row {
  name: string;
}

const data: Row[] = [{ name: "Alice" }];

const cellOf = (element: HTMLElement) => element.closest("td") as HTMLElement;

describe("MasterDataGrid cell padding", () => {
  it("keeps the padding of a cell whose renderer returns a button", () => {
    renderGrid(data, {
      customRenderers: {
        name: ({ row }) => <button type="button">{row.original.name}</button>,
      },
    });
    const cell = cellOf(screen.getByRole("button", { name: "Alice" }));
    expect(cell).toHaveClass("p-2");
    expect(cell).not.toHaveClass("has-[button]:px-0");
    expect(cell).not.toHaveClass("px-0");
  });

  it("keeps the padding when the button sits in a span with other content", () => {
    renderGrid(data, {
      customRenderers: {
        name: ({ row }) => (
          <span>
            <button type="button">{row.original.name}</button> new
          </span>
        ),
      },
    });
    const cell = cellOf(screen.getByRole("button", { name: "Alice" }));
    expect(cell).not.toHaveClass("has-[button]:px-0");
    expect(cell).not.toHaveClass("px-0");
  });

  it("lets the row actions menu trigger fill its cell", () => {
    const rowActions: RowAction<Row>[] = [
      { id: "edit", label: "Edit", icon: Pencil, onClick: jest.fn() },
    ];
    renderGrid(data, { rowActions });
    const trigger = screen.getByRole("button", { name: "column.openMenu" });
    expect(cellOf(trigger)).toHaveClass("px-0");
  });

  it("starts a sortable header's label where a cell's text starts", () => {
    const { container } = renderGrid(data);
    const header = container.querySelector("thead th button") as HTMLElement;
    // The cell's p-2: 8 px on each side, beside the sort icon too.
    expect(header).toHaveClass("px-2", "has-[>svg]:px-2");
    expect(header).not.toHaveClass("px-4");
    expect(header).not.toHaveClass("has-[>svg]:px-3");
  });
});
