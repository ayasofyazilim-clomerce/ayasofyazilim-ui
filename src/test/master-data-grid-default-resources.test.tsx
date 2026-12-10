// Import the helper FIRST: its jest.mock calls must register before the grid loads.
import { renderGrid, setupGridMocks } from "./helpers/grid-test-setup";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MasterDataGrid } from "../custom/master-data-grid/components/master-data-grid";
import { ServerFilterContent } from "../custom/master-data-grid/components/filters/server-filter";
import {
  DEFAULT_MASTER_DATA_GRID_RESOURCES,
  MasterDataGridResourcesProvider,
  type MasterDataGridConfig,
  type MasterDataGridResources,
  type ServerFilterConfig,
} from "../custom/master-data-grid";
import {
  getColumnName,
  getTranslations,
} from "../custom/master-data-grid/utils/translation-utils";

/**
 * Issue #1164: a grid rendered without `t` showed raw resource keys
 * (`toolbar.search`, `pagination.firstPage`) and left the checkboxes, the row
 * menu and the row-edit buttons without a name. It now falls back to the
 * English defaults, and an app's resources still win key by key.
 */

setupGridMocks();

interface Row {
  name: string;
}
const data: Row[] = [{ name: "Alice" }, { name: "Bob" }];
const columns = [{ id: "name", accessorKey: "name" }];
const localization = { locale: "en-US", timeZone: "UTC", lang: "en" };

// Partial on purpose: the interface demands every key, an app may not.
const partial = (resources: Record<string, string>) =>
  resources as MasterDataGridResources;

const RAW_KEY =
  /\b(cell|column|filter|pagination|table|toolbar|validation)\.[a-zA-Z]/;

describe("MasterDataGrid without t", () => {
  it("shows English text, not resource keys", () => {
    const { container } = renderGrid(data, { columns, t: undefined });

    expect(screen.getByPlaceholderText("Search...")).toBeInTheDocument();
    expect(screen.getByTitle("Go to first page")).toHaveAccessibleName(
      "Go to first page"
    );
    expect(screen.getByTitle("Go to next page")).toBeInTheDocument();
    expect(screen.getByText("Rows per page")).toBeInTheDocument();
    expect(container.textContent).not.toMatch(RAW_KEY);
    expect(container.innerHTML).not.toMatch(RAW_KEY);
  });

  it("names the select-all and row checkboxes", () => {
    renderGrid(data, { columns, t: undefined, selection: { enabled: true } });

    expect(
      within(document.querySelector("thead")!).getByRole("checkbox")
    ).toHaveAccessibleName("Select all");
    expect(
      within(screen.getByText("Alice").closest("tr")!).getByRole("checkbox")
    ).toHaveAccessibleName("Select row");
    expect(
      screen.getAllByRole("checkbox", { name: /select/i }).length
    ).toBeGreaterThan(0);
  });

  it("names the row actions menu", () => {
    renderGrid(data, {
      columns,
      t: undefined,
      rowActions: [{ id: "open", label: "Open", onClick: jest.fn() }],
    });
    expect(screen.getAllByRole("button", { name: "Open menu" })).toHaveLength(
      2
    );
  });

  it("names the row-edit buttons and their header", async () => {
    const user = userEvent.setup();
    renderGrid(data, {
      columns,
      t: undefined,
      editing: { enabled: true, mode: "row" },
    });

    const edit = screen.getAllByRole("button", { name: "Edit" });
    expect(edit).toHaveLength(2);
    expect(edit[0]).toHaveTextContent("Edit");
    await user.click(edit[0]!);
    expect(screen.getByRole("button", { name: "Save" })).toHaveTextContent(
      "Save"
    );
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveTextContent(
      "Cancel"
    );
  });

  it("shows Yes and No in boolean cells", () => {
    renderGrid([{ active: true }, { active: false }], {
      t: undefined,
      schema: { type: "object", properties: { active: { type: "boolean" } } },
    });
    expect(screen.getByText("Yes")).toBeInTheDocument();
    expect(screen.getByText("No")).toBeInTheDocument();
  });
});

describe("MasterDataGrid with t", () => {
  it("uses the app's text key by key and English for the rest", () => {
    renderGrid(data, {
      columns,
      t: partial({ "toolbar.search": "Ara...", "column.selectAll": "Tümünü seç" }),
      selection: { enabled: true },
    });

    expect(screen.getByPlaceholderText("Ara...")).toBeInTheDocument();
    expect(screen.queryByPlaceholderText("Search...")).toBeNull();
    expect(
      within(document.querySelector("thead")!).getByRole("checkbox")
    ).toHaveAccessibleName("Tümünü seç");
    expect(
      within(screen.getByText("Alice").closest("tr")!).getByRole("checkbox")
    ).toHaveAccessibleName("Select row");
    expect(screen.getByTitle("Go to next page")).toBeInTheDocument();
  });

  it("takes resources from the provider too", () => {
    render(
      <MasterDataGridResourcesProvider
        resources={partial({ "toolbar.search": "Suchen..." })}
      >
        <MasterDataGrid
          data={data}
          config={{
            localization,
            schema: { type: "object", properties: { name: { type: "string" } } },
            columns,
          }}
        />
      </MasterDataGridResourcesProvider>
    );
    expect(screen.getByPlaceholderText("Suchen...")).toBeInTheDocument();
    expect(screen.getByTitle("Go to next page")).toBeInTheDocument();
  });
});

describe("server filter validation fallback", () => {
  // A validator whose failure carries no message.
  const silentFilter = {
    type: "string",
    key: "code",
    label: "Code",
    placeholder: "Filter with Code",
    validator: {
      safeParse: () => ({ success: false, error: { issues: [{ message: "" }] } }),
    },
  } as unknown as ServerFilterConfig;

  const renderContent = (t?: MasterDataGridResources) =>
    render(
      <ServerFilterContent
        table={{} as never}
        config={
          {
            localization,
            schema: { type: "object", properties: {} },
            serverFilters: [silentFilter],
            t,
          } as MasterDataGridConfig<Row>
        }
      />
    );

  it("shows an English message instead of a hard-coded one", () => {
    renderContent();
    fireEvent.change(screen.getByPlaceholderText("Filter with Code"), {
      target: { value: "x" },
    });
    expect(screen.getByText("Invalid value")).toBeInTheDocument();
    expect(screen.queryByText("Hata")).toBeNull();
  });

  it("shows the app's filter.invalidValue", () => {
    renderContent(partial({ "filter.invalidValue": "Geçersiz değer" }));
    fireEvent.change(screen.getByPlaceholderText("Filter with Code"), {
      target: { value: "x" },
    });
    expect(screen.getByText("Geçersiz değer")).toBeInTheDocument();
  });
});

describe("DEFAULT_MASTER_DATA_GRID_RESOURCES", () => {
  it("is what getTranslations falls back to", () => {
    for (const [key, text] of Object.entries(
      DEFAULT_MASTER_DATA_GRID_RESOURCES
    )) {
      expect(getTranslations(key, undefined)).toBe(text);
    }
    expect(getTranslations("filter.operator.notEquals")).toBe(
      "Does not equal"
    );
    expect(getTranslations("some.unknown.key")).toBe("some.unknown.key");
  });

  it("does not rename a column whose id matches a static key", () => {
    expect(getColumnName("edit", undefined, "Edit date")).toBe("Edit date");
    expect(
      getColumnName("edit", partial({ "column.edit": "Düzenle" }), "Edit date")
    ).toBe("Düzenle");
  });

  it("cannot be changed by a consumer", () => {
    expect(Object.isFrozen(DEFAULT_MASTER_DATA_GRID_RESOURCES)).toBe(true);
  });
});
