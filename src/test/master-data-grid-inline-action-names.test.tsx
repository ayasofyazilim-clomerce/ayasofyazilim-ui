// Import the helper FIRST: its jest.mock calls must register before the grid loads.
import { renderGrid, setupGridMocks } from "./helpers/grid-test-setup";
import { screen, within } from "@testing-library/react";
import { FileText, Pencil } from "lucide-react";
import type { RowAction } from "../custom/master-data-grid/types";

setupGridMocks();

interface Row {
  name: string;
}

const data: Row[] = [{ name: "Alice" }, { name: "Bob" }];
const columns = [{ id: "name", accessorKey: "name" }];

const actionCell = (name: string) =>
  screen.getByText(name).closest("tr")!.querySelector("td:last-child") as HTMLElement;

describe("MasterDataGrid inline row actions (#1152)", () => {
  it.each(["inline", "responsive"] as const)(
    "names an icon-only onClick action button by its label (%s)",
    (rowActionsDisplay) => {
      const rowActions: RowAction<Row>[] = [
        { id: "edit", label: "Edit", icon: Pencil, onClick: jest.fn() },
      ];
      renderGrid(data, { columns, rowActions, rowActionsDisplay });
      expect(
        within(actionCell("Alice")).getByRole("button", { name: "Edit" })
      ).toBeInTheDocument();
    }
  );

  it.each(["inline", "responsive"] as const)(
    "names an icon-only dialog action button by its label (%s)",
    (rowActionsDisplay) => {
      const rowActions: RowAction<Row>[] = [
        {
          id: "files",
          type: "dialog",
          label: "Files",
          icon: FileText,
          children: () => null,
        },
      ];
      renderGrid(data, { columns, rowActions, rowActionsDisplay });
      expect(
        within(actionCell("Alice")).getByRole("button", { name: "Files" })
      ).toBeInTheDocument();
    }
  );

  it("names the button by a per-row label", () => {
    const rowActions: RowAction<Row>[] = [
      {
        id: "edit",
        label: (row) => `Edit ${row.name}`,
        icon: Pencil,
        onClick: jest.fn(),
      },
      {
        id: "files",
        type: "dialog",
        label: (row) => `Files of ${row.name}`,
        icon: FileText,
        children: () => null,
      },
    ];
    renderGrid(data, { columns, rowActions, rowActionsDisplay: "inline" });
    const bob = within(actionCell("Bob"));
    expect(bob.getByRole("button", { name: "Edit Bob" })).toBeInTheDocument();
    expect(
      bob.getByRole("button", { name: "Files of Bob" })
    ).toBeInTheDocument();
  });

  it("keeps a text button named by its text, with no aria-label", () => {
    const rowActions: RowAction<Row>[] = [
      { id: "edit", label: "Edit", onClick: jest.fn() },
      {
        id: "files",
        type: "dialog",
        label: "Files",
        children: () => null,
      },
    ];
    renderGrid(data, { columns, rowActions, rowActionsDisplay: "inline" });
    const cell = within(actionCell("Alice"));
    for (const name of ["Edit", "Files"]) {
      const button = cell.getByRole("button", { name });
      expect(button).toHaveTextContent(name);
      expect(button).not.toHaveAttribute("aria-label");
    }
  });
});
