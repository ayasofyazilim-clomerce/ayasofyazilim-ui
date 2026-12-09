// Import the helper FIRST: its jest.mock calls must register before the grid loads.
import {
  renderGrid,
  setupGridMocks,
  testResources,
} from "./helpers/grid-test-setup";
import { render, screen, within } from "@testing-library/react";
import { Skeleton } from "../components/skeleton";
import { Spinner } from "../components/spinner";
import type { MasterDataGridConfig } from "../custom/master-data-grid";
import { MasterDataGrid } from "../custom/master-data-grid/components/master-data-grid";
import { SKELETON_ROW_COUNT } from "../custom/master-data-grid/components/table/skeleton-body";

setupGridMocks();

interface Item {
  id: string;
  name: string;
  status: string;
  summary: string;
}

const schema = {
  type: "object",
  properties: {
    name: { type: "string" },
    status: { type: "string" },
    summary: { type: "string" },
  },
};
const getRowId = (item: Item) => item.id;
const items: Item[] = [
  { id: "a", name: "Invoice 1", status: "open", summary: "First" },
];

type Config = Partial<MasterDataGridConfig<Item>>;

/** The config `renderGrid` builds, for a `rerender` of the same element. */
const fullConfig = (config: Config) =>
  ({
    localization: { locale: "en-US", timeZone: "UTC", lang: "en" },
    t: testResources,
    ...config,
  }) as MasterDataGridConfig<Item>;

function renderLoading(config: Config = {}, data: Item[] = []) {
  return renderGrid<Item>(data, { schema, getRowId, loading: true, ...config });
}

const skeletonBody = () =>
  document.querySelector<HTMLElement>('[data-slot="table-body-skeleton"]');

function skeletonRows(): HTMLElement[] {
  return Array.from(skeletonBody()!.querySelectorAll<HTMLElement>("tr"));
}

describe("MasterDataGrid while loading with no rows", () => {
  it("draws the real header over placeholder rows instead of grey blocks", () => {
    renderLoading();

    const headers = within(document.querySelector("thead")!).getAllByRole(
      "columnheader"
    );
    expect(headers.map((th) => th.textContent)).toEqual(
      expect.arrayContaining([
        expect.stringContaining("name"),
        expect.stringContaining("status"),
        expect.stringContaining("summary"),
      ])
    );

    const rows = skeletonRows();
    expect(rows).toHaveLength(SKELETON_ROW_COUNT);
    for (const row of rows) {
      expect(row.querySelectorAll("td")).toHaveLength(headers.length);
      expect(row.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(
        headers.length
      );
    }
    // The old state: a bare 24rem bar with nothing in it.
    expect(document.querySelector(".h-96")).toBeNull();
  });

  it("marks the frame busy and hides the placeholder rows from assistive technology", () => {
    renderLoading();

    const body = skeletonBody()!;
    expect(body).toHaveAttribute("aria-hidden", "true");
    expect(body.closest('[aria-busy="true"]')).not.toBeNull();
    // No data row is announced while nothing has loaded.
    expect(screen.queryByText("table.noResults")).toBeNull();
  });

  it("gives each placeholder cell its column's width", () => {
    renderLoading({
      columns: [{ id: "name", width: 240, minWidth: 240 }] as Config["columns"],
    });

    const headers = within(document.querySelector("thead")!).getAllByRole(
      "columnheader"
    );
    const nameIndex = headers.findIndex((th) =>
      th.textContent?.includes("name")
    );
    const cell = skeletonRows()[0]!.querySelectorAll("td")[nameIndex]!;
    expect(cell.style.width).toBe("240px");
    expect(cell.style.minWidth).toBe("240px");
  });

  it("leaves out hidden columns and keeps the select column narrow", () => {
    renderLoading({
      selection: { enabled: true },
      columnVisibility: { mode: "hide", columns: ["summary"] },
    });

    const cells = skeletonRows()[0]!.querySelectorAll("td");
    const headers = within(document.querySelector("thead")!).getAllByRole(
      "columnheader"
    );
    expect(cells).toHaveLength(headers.length);
    expect(
      headers.some((th) => th.textContent?.includes("summary"))
    ).toBe(false);
    expect(cells[0]!.style.width).toBe("40px");
  });

  it("pins placeholder cells the way it pins the data cells", () => {
    renderLoading({ pinning: { left: ["name"] } });

    const headers = within(document.querySelector("thead")!).getAllByRole(
      "columnheader"
    );
    const nameIndex = headers.findIndex((th) =>
      th.textContent?.includes("name")
    );
    const cell = skeletonRows()[0]!.querySelectorAll("td")[nameIndex]!;
    expect(cell.style.position).toBe("sticky");
    expect(cell.className).toContain("bg-background");
  });

  it("applies a string cellClassName to the placeholder cells", () => {
    renderLoading({ cellClassName: "px-2!" });

    for (const cell of skeletonRows()[0]!.querySelectorAll("td")) {
      expect(cell.className).toContain("px-2!");
    }
  });

  it("swaps the placeholder rows for the data rows when they arrive", () => {
    const { rerender } = renderLoading();
    expect(skeletonBody()).not.toBeNull();

    rerender(
      <MasterDataGrid
        data={items}
        config={fullConfig({ schema, getRowId, loading: false })}
      />
    );

    expect(skeletonBody()).toBeNull();
    expect(screen.getByText("Invoice 1")).toBeInTheDocument();
  });

  it("keeps the rows it has, rather than placeholders, while it reloads", () => {
    renderLoading({}, items);

    expect(skeletonBody()).toBeNull();
    expect(screen.getByText("Invoice 1")).toBeInTheDocument();
  });
});

describe("loading indicators under reduced motion", () => {
  it("Skeleton stops pulsing", () => {
    render(<Skeleton data-testid="bar" />);
    expect(screen.getByTestId("bar").className).toContain(
      "motion-reduce:animate-none"
    );
  });

  it("Spinner stops spinning", () => {
    render(<Spinner />);
    expect(screen.getByRole("status").getAttribute("class")).toContain(
      "motion-reduce:animate-none"
    );
  });
});
