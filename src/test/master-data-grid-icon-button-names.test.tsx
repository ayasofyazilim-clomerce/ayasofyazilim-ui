// Import the helper FIRST: its jest.mock calls must register before the grid loads.
import { renderGrid, setupGridMocks } from "./helpers/grid-test-setup";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { MasterDataGridResources } from "../custom/master-data-grid/types";

/**
 * Issue #1157: the client filter's remove button and the toolbar's mobile
 * actions button were icon-only with no accessible name. Both now read their
 * name from the resources, with an English default.
 */

setupGridMocks();

interface Row {
  name: string;
}
const data: Row[] = [{ name: "Alice" }, { name: "Bob" }];
const columns = [{ id: "name", accessorKey: "name" }];

// Partial on purpose: the interface demands every key, an app may not.
const partial = (resources: Record<string, string>) =>
  resources as MasterDataGridResources;

describe("MasterDataGrid icon-only buttons (#1157)", () => {
  it("names the mobile actions button with the English default", () => {
    renderGrid(data, { columns, t: undefined, enableFiltering: true });
    expect(
      screen.getByRole("button", { name: "Actions" })
    ).toBeInTheDocument();
  });

  it("names the mobile actions button with the app's toolbar.actions", () => {
    renderGrid(data, {
      columns,
      t: partial({ "toolbar.actions": "İşlemler" }),
      enableFiltering: true,
    });
    expect(
      screen.getByRole("button", { name: "İşlemler" })
    ).toBeInTheDocument();
  });

  it("names the client filter's remove button with the English default", async () => {
    const user = userEvent.setup();
    renderGrid(data, { columns, t: undefined, enableFiltering: true });
    await user.click(screen.getByRole("button", { name: "Filters" }));
    expect(
      await screen.findByRole("button", { name: "Remove filter" })
    ).toBeInTheDocument();
  });

  it("names the client filter's remove button with the app's filter.removeFilter", async () => {
    const user = userEvent.setup();
    renderGrid(data, {
      columns,
      t: partial({
        "toolbar.filters": "Filtreler",
        "filter.removeFilter": "Filtreyi kaldır",
      }),
      enableFiltering: true,
    });
    await user.click(screen.getByRole("button", { name: "Filtreler" }));
    expect(
      await screen.findByRole("button", { name: "Filtreyi kaldır" })
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Remove filter" })).toBeNull();
  });
});
