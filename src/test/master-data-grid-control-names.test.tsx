// Import the helper FIRST: its jest.mock calls must register before the grid loads.
import { renderGrid, setupGridMocks } from "./helpers/grid-test-setup";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FilterValueEditor } from "../custom/master-data-grid/components/filters/filter-value-editor";
import { ServerFilterBar } from "../custom/master-data-grid/components/filters/server-filter-bar";
import type {
  MasterDataGridConfig,
  MasterDataGridResources,
  ServerFilterConfig,
} from "../custom/master-data-grid/types";

/**
 * Issue #1165: the filter tag and clear buttons, the filter chip's remove
 * button, the rows-per-page select, the search box and the inline edit fields
 * had no accessible name (or, for the chip, the filter's label). Each now takes
 * its name from a resource key with an English default; inline edit fields are
 * named after their column.
 */

const { setSearchParams } = setupGridMocks();

// Partial on purpose: the interface demands every key, an app may not.
const partial = (resources: Record<string, string>) =>
  resources as MasterDataGridResources;

const tagsFilter: ServerFilterConfig = {
  type: "string-array",
  key: "tags",
  label: "Tags",
  placeholder: "Filter with Tags",
};
const dateFilter: ServerFilterConfig = {
  type: "date",
  key: "created",
  label: "Created",
  placeholder: "Filter with Created",
};
const rangeFilter: ServerFilterConfig = {
  type: "date-range",
  key: "period",
  keyFrom: "periodFrom",
  keyTo: "periodTo",
  label: "Period",
  placeholder: "Filter with Period",
};
const textFilter: ServerFilterConfig = {
  type: "string",
  key: "code",
  label: "Code",
  placeholder: "Filter with Code",
};

describe("FilterValueEditor button names", () => {
  it("names each tag's remove button after the tag", () => {
    render(
      <FilterValueEditor
        filter={tagsFilter}
        value={["red", "blue"]}
        onChange={jest.fn()}
      />
    );
    expect(
      screen.getByRole("button", { name: "Remove red" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Remove blue" })
    ).toBeInTheDocument();
  });

  it.each([
    ["date", dateFilter, "2026-09-15T00:00:00.000Z"],
    [
      "date-range",
      rangeFilter,
      { from: "2026-09-01T00:00:00.000Z", to: "2026-09-08T00:00:00.000Z" },
    ],
    ["string", textFilter, "abc"],
  ] as const)("names the %s clear button", (_, filter, value) => {
    render(
      <FilterValueEditor filter={filter} value={value} onChange={jest.fn()} />
    );
    expect(
      screen.getByRole("button", { name: "Clear filter" })
    ).toBeInTheDocument();
  });

  it("takes the names from t", () => {
    const t = partial({
      "filter.clearFilter": "Filtreyi temizle",
      "filter.removeValue": "{value} kaldır",
    });
    const { unmount } = render(
      <FilterValueEditor
        filter={tagsFilter}
        value={["red"]}
        t={t}
        onChange={jest.fn()}
      />
    );
    expect(
      screen.getByRole("button", { name: "red kaldır" })
    ).toBeInTheDocument();
    unmount();

    render(
      <FilterValueEditor
        filter={dateFilter}
        value="2026-09-15T00:00:00.000Z"
        t={t}
        onChange={jest.fn()}
      />
    );
    expect(
      screen.getByRole("button", { name: "Filtreyi temizle" })
    ).toBeInTheDocument();
  });
});

describe("ServerFilterBar chip remove button", () => {
  const barConfig = (
    t?: MasterDataGridResources
  ): MasterDataGridConfig<{ name: string }> => ({
    localization: { locale: "en-GB", timeZone: "UTC", lang: "en" },
    schema: { type: "object", properties: { name: { type: "string" } } },
    serverFilters: [dateFilter, textFilter],
    t,
  });

  it("says what it does, not just the filter's label", () => {
    setSearchParams("code=abc");
    render(<ServerFilterBar config={barConfig()} />);
    expect(screen.getByTestId("server-filter-remove-code")).toHaveAccessibleName(
      "Remove filter: Code"
    );
  });

  it("takes its name from t", () => {
    setSearchParams("code=abc");
    render(
      <ServerFilterBar
        config={barConfig(
          partial({ "filter.removeAppliedFilter": "Filtreyi kaldır: {filter}" })
        )}
      />
    );
    expect(screen.getByTestId("server-filter-remove-code")).toHaveAccessibleName(
      "Filtreyi kaldır: Code"
    );
  });
});

describe("MasterDataGrid toolbar and pagination names", () => {
  const data = [{ name: "Alice" }];
  const columns = [{ id: "name", accessorKey: "name" }];

  it("names the search box and the rows-per-page select", () => {
    renderGrid(data, { columns, t: undefined });
    expect(screen.getByRole("textbox", { name: "Search" })).toHaveAttribute(
      "placeholder",
      "Search..."
    );
    expect(
      screen.getByRole("combobox", { name: "Rows per page" })
    ).toHaveTextContent("10");
  });

  it("takes both names from t", () => {
    renderGrid(data, {
      columns,
      t: partial({
        "toolbar.searchLabel": "Ara",
        "pagination.rowsPerPage": "Sayfa başına satır",
      }),
    });
    expect(screen.getByRole("textbox", { name: "Ara" })).toBeInTheDocument();
    expect(
      screen.getByRole("combobox", { name: "Sayfa başına satır" })
    ).toBeInTheDocument();
  });
});

describe("MasterDataGrid inline edit field names", () => {
  interface Person {
    name: string;
    age: number;
    active: boolean;
    role: string;
  }
  const people: Person[] = [
    { name: "Alice", age: 30, active: true, role: "admin" },
  ];
  const schema = {
    type: "object",
    properties: {
      name: { type: "string", title: "Name" },
      age: { type: "integer", title: "Age" },
      active: { type: "boolean", title: "Active" },
      role: { type: "string", title: "Role", enum: ["admin", "user"] },
    },
  };

  const startEditing = async (t?: MasterDataGridResources) => {
    const user = userEvent.setup();
    renderGrid(people, {
      schema: schema as MasterDataGridConfig<Person>["schema"],
      t,
      editing: { enabled: true, mode: "row" },
    });
    await user.click(screen.getByRole("button", { name: t ? "Düzenle" : "Edit" }));
    return within(
      screen.getByRole("button", { name: "Save" }).closest("tr")!
    );
  };

  it("names each field after its column title", async () => {
    const row = await startEditing();
    expect(row.getByRole("textbox", { name: "Name" })).toHaveValue("Alice");
    expect(row.getByRole("spinbutton", { name: "Age" })).toHaveValue(30);
    expect(row.getByRole("switch", { name: "Active" })).toBeChecked();
    expect(row.getByRole("combobox", { name: "Role" })).toHaveTextContent(
      "admin"
    );
  });

  it("uses the app's column label when t defines one", async () => {
    const row = await startEditing(
      partial({ "column.edit": "Düzenle", "column.name": "Ad" })
    );
    expect(row.getByRole("textbox", { name: "Ad" })).toHaveValue("Alice");
    expect(row.getByRole("spinbutton", { name: "Age" })).toBeInTheDocument();
  });
});
