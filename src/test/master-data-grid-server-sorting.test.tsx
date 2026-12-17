// Import the helper FIRST: its jest.mock calls must register before the grid loads.
import { setupGridMocks, testResources } from "./helpers/grid-test-setup";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Column } from "@tanstack/react-table";
import { getGridUrlParams, MasterDataGrid } from "../custom/master-data-grid";
import type {
  MasterDataGridConfig,
  ServerFilterConfig,
} from "../custom/master-data-grid/types";

const { navigateMock, routerPushMock, setSearchParams } = setupGridMocks();

const PATH = "/en/management/logs/audit";

interface Row {
  name: string;
  city: string;
}
// Not in any order, so a sort by the grid itself would show.
const data: Row[] = [
  { name: "Cem", city: "Rome" },
  { name: "Ada", city: "Oslo" },
  { name: "Bram", city: "Paris" },
];
const newestFirst = { id: "city", desc: true };

const userName: ServerFilterConfig = {
  key: "userName",
  type: "string",
  label: "User name",
  placeholder: "Type a name",
};

type Config = Partial<MasterDataGridConfig<Row>>;

/** A grid whose address moves only when the test lands a navigation. */
function setup(config: Config = {}, qs = "") {
  let current = data;
  const element = () => (
    <MasterDataGrid
      data={current}
      config={
        {
          localization: { locale: "en-US", timeZone: "UTC", lang: "en" },
          schema: {
            type: "object",
            properties: {
              name: { type: "string", title: "Name" },
              city: { type: "string", title: "City" },
            },
          },
          t: testResources,
          rowCount: 50,
          serverSorting: true,
          ...config,
        } as MasterDataGridConfig<Row>
      }
    />
  );
  setSearchParams(qs);
  const view = render(element());
  const land = (query: string, rows = current) => {
    current = rows;
    setSearchParams(query);
    view.rerender(element());
  };
  const configure = (next: Config, rows = current) => {
    config = next;
    current = rows;
    view.rerender(element());
  };
  return { ...view, land, configure, follow: () => land(lastQuery()) };
}

const lastQuery = () =>
  (navigateMock.mock.calls.at(-1)?.[0] as string).split("?")[1] ?? "";
const header = (name: string) =>
  within(document.querySelector("thead")!).getByRole("button", { name });
/** Picks a sort in a column's menu. */
async function sort(name: string, direction: "asc" | "desc") {
  const user = userEvent.setup();
  await user.click(header(name));
  await user.click(
    await screen.findByText(
      direction === "asc" ? "column.sortAsc" : "column.sortDesc",
    ),
  );
}
const arrow = (name: string) => {
  const icons = within(header(name));
  if (icons.queryByTestId("lucide-arrow-up")) return "asc";
  return icons.queryByTestId("lucide-arrow-down") ? "desc" : null;
};
const names = () =>
  [...document.querySelectorAll("tbody tr")].map(
    (row) => /Ada|Bram|Cem/.exec(row.textContent ?? "")?.[0],
  );
const page = () =>
  Number(
    /page\s*(\d+)/.exec(
      screen.getByText(/pagination\.page \d/).textContent ?? "",
    )?.[1],
  );
const nextPage = () =>
  fireEvent.click(screen.getByTitle("pagination.nextPage"));
const resetButton = () =>
  screen.queryAllByRole("button", { name: /toolbar\.reset/ })[0];

/** Commits a value through the chip that is already on the bar. */
function editUserName(value: string) {
  fireEvent.click(screen.getByTestId("server-filter-chip-userName"));
  const input = screen.getByPlaceholderText(userName.placeholder);
  fireEvent.change(input, { target: { value } });
  fireEvent.keyDown(input, { key: "Enter" });
}

beforeAll(() => {
  // Radix menus need these, and jsdom lacks them.
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.releasePointerCapture = () => undefined;
  Element.prototype.scrollIntoView = () => undefined;
});
beforeEach(() => {
  navigateMock.mockReset();
  routerPushMock.mockReset();
});

describe("default mode", () => {
  it("writes a sort with one push, on page one, and leaves the rows' order to the server", async () => {
    const onSortingChange = jest.fn();
    const onPaginationChange = jest.fn();
    const grid = setup({ onSortingChange, onPaginationChange });
    nextPage();
    grid.follow();
    nextPage();
    grid.follow();
    expect(page()).toBe(3);
    navigateMock.mockClear();
    onPaginationChange.mockClear();

    await sort("Name", "asc");
    // The arrow and the page do not wait for the server.
    expect(arrow("Name")).toBe("asc");
    expect(page()).toBe(1);
    grid.follow();

    expect(navigateMock.mock.calls).toEqual([
      [`${PATH}?sorting=name+asc`, undefined],
    ]);
    expect(arrow("Name")).toBe("asc");
    expect(page()).toBe(1);
    expect(names()).toEqual(["Cem", "Ada", "Bram"]);
    expect(onSortingChange.mock.calls).toEqual([
      [[{ id: "name", desc: false }]],
    ]);
    expect(onPaginationChange.mock.calls).toEqual([
      [{ pageIndex: 0, pageSize: 10 }],
    ]);
  });

  it("follows Back and Forward, with the page, and reports neither", async () => {
    const onSortingChange = jest.fn();
    const grid = setup({ onSortingChange }, "sorting=name+asc");
    nextPage();
    grid.follow();
    await sort("City", "desc");
    grid.follow();
    expect([arrow("Name"), arrow("City"), page()]).toEqual([null, "desc", 1]);
    navigateMock.mockClear();
    onSortingChange.mockClear();

    grid.land("sorting=name+asc&skipCount=10");
    expect([arrow("Name"), arrow("City"), page()]).toEqual(["asc", null, 2]);
    grid.land("sorting=city+desc");
    expect([arrow("Name"), arrow("City"), page()]).toEqual([null, "desc", 1]);
    expect(navigateMock).not.toHaveBeenCalled();
    expect(onSortingChange).not.toHaveBeenCalled();
  });

  it("does nothing for the sort that is already applied", async () => {
    const onSortingChange = jest.fn();
    setup({ onSortingChange }, "sorting=name+asc");
    await sort("Name", "asc");
    expect(navigateMock).not.toHaveBeenCalled();
    expect(onSortingChange).not.toHaveBeenCalled();
  });

  it("forgets a sort that is undone before it lands", async () => {
    const grid = setup({}, "sorting=name+asc");
    await sort("Name", "desc");
    await sort("Name", "asc");
    expect(lastQuery()).toBe("sorting=name+asc");
    grid.land("sorting=name+desc");
    expect(arrow("Name")).toBe("desc");
  });

  it("is harmless with a column the grid does not have", () => {
    setup({}, "sorting=nothing+asc");
    expect([arrow("Name"), arrow("City")]).toEqual([null, null]);
    expect(names()).toEqual(["Cem", "Ada", "Bram"]);
  });
});

describe("a sort and another change before the first lands", () => {
  const serverFilters = [userName];

  it("keeps a sort and then a chip", async () => {
    const grid = setup({ serverFilters }, "userName=ann");
    await sort("Name", "desc");
    editUserName("john");
    expect(lastQuery()).toBe("sorting=name+desc&userName=john");
    grid.follow();
    expect(arrow("Name")).toBe("desc");
  });

  it("keeps a chip and then a sort", async () => {
    setup({ serverFilters }, "userName=ann");
    editUserName("john");
    await sort("Name", "desc");
    expect(lastQuery()).toBe("userName=john&sorting=name+desc");
  });

  it("keeps a sort and then a page, and its history entry", async () => {
    setup();
    await sort("Name", "desc");
    nextPage();
    expect(navigateMock.mock.calls).toEqual([
      [`${PATH}?sorting=name+desc`, undefined],
      // The router drops the first, so this one has to add the entry.
      [`${PATH}?sorting=name+desc&skipCount=10`, undefined],
    ]);
  });
});

describe("clearing the filters keeps the sort", () => {
  const qs = "userName=ann&sorting=name+desc&maxResultCount=20";

  it("on the filter bar", () => {
    setup({ serverFilters: [userName], pageSize: 20 }, qs);
    fireEvent.click(screen.getByTestId("server-filter-reset"));
    expect(lastQuery()).toBe("sorting=name+desc&maxResultCount=20");
  });

  it("in the side panel", () => {
    setup(
      {
        serverFilters: [userName],
        serverFilterLocation: "right",
        pageSize: 20,
      },
      qs,
    );
    fireEvent.click(screen.getByRole("button", { name: "filter.clear" }));
    expect(routerPushMock.mock.calls).toEqual([
      [`${PATH}?maxResultCount=20&sorting=name+desc`, { scroll: false }],
    ]);
  });

  it("in the side panel of a grid without the flag, the sort goes as before", () => {
    setup(
      {
        serverFilters: [userName],
        serverFilterLocation: "right",
        pageSize: 20,
        serverSorting: undefined,
      },
      qs,
    );
    fireEvent.click(screen.getByRole("button", { name: "filter.clear" }));
    expect(routerPushMock.mock.calls).toEqual([
      [`${PATH}?maxResultCount=20`, { scroll: false }],
    ]);
  });
});

describe("prefix mode", () => {
  const urlState = { prefix: "a" };

  it("touches only its own keys", async () => {
    const grid = setup(
      { urlState },
      "a.skipCount=20&b.sorting=x+asc&b.skipCount=10&sorting=url+asc",
    );
    expect(arrow("Name")).toBeNull();
    await sort("Name", "desc");
    expect([arrow("Name"), page()]).toEqual(["desc", 1]);
    grid.follow();
    expect(navigateMock.mock.calls).toEqual([
      [
        `${PATH}?b.sorting=x+asc&b.skipCount=10&sorting=url+asc&a.sorting=name+desc`,
        undefined,
      ],
    ]);
    expect([arrow("Name"), page()]).toEqual(["desc", 1]);
  });

  it("resets the sort, the page and the page size with one navigation", () => {
    const onSortingChange = jest.fn();
    const onPaginationChange = jest.fn();
    const grid = setup(
      { urlState, onSortingChange, onPaginationChange },
      "a.sorting=name+desc&a.skipCount=40&a.maxResultCount=20&tab=log",
    );
    fireEvent.click(resetButton()!);
    grid.follow();
    expect(navigateMock.mock.calls).toEqual([[`${PATH}?tab=log`, undefined]]);
    expect([arrow("Name"), page()]).toEqual([null, 1]);
    expect(onSortingChange.mock.calls).toEqual([[[]]]);
    expect(onPaginationChange.mock.calls).toEqual([
      [{ pageIndex: 0, pageSize: 10 }],
    ]);
    expect(resetButton()).toBeUndefined();
  });
});

describe('"none" mode', () => {
  it("reports the sort, then page one, and never navigates", async () => {
    const calls: unknown[] = [];
    setup({
      urlState: "none",
      onSortingChange: (next) => calls.push(next),
      onPaginationChange: (next) => calls.push(next),
    });
    nextPage();
    nextPage();
    calls.length = 0;

    await sort("Name", "desc");
    expect(calls).toEqual([
      [{ id: "name", desc: true }],
      { pageIndex: 0, pageSize: 10 },
    ]);
    expect([arrow("Name"), page()]).toEqual(["desc", 1]);
    expect(names()).toEqual(["Cem", "Ada", "Bram"]);
    expect(navigateMock).not.toHaveBeenCalled();
  });

  it("starts with the default sort, and Reset returns to it", async () => {
    const onSortingChange = jest.fn();
    setup({
      urlState: "none",
      serverSorting: { defaultSort: newestFirst },
      onSortingChange,
    });
    expect(arrow("City")).toBe("desc");
    expect(resetButton()).toBeUndefined();
    await sort("Name", "asc");
    onSortingChange.mockClear();
    fireEvent.click(resetButton()!);
    expect([arrow("Name"), arrow("City")]).toEqual([null, "desc"]);
    expect(onSortingChange.mock.calls).toEqual([[[newestFirst]]]);
  });
});

describe("the default sort", () => {
  const serverSorting = { defaultSort: newestFirst };
  // Headers of the app's own, which toggle the sort without the column menu.
  const columns = ["name", "city"].map((id) => ({
    id,
    header: (info: { column: Column<Row> }) => (
      <button onClick={info.column.getToggleSortingHandler()}>
        {id} {String(info.column.getIsSorted())}
      </button>
    ),
    cell: ({ row }: { row: { original: Row } }) =>
      row.original[id as keyof Row],
  })) as Config["columns"];
  const ownHeader = (id: string) =>
    screen.getByRole("button", { name: new RegExp(`^${id} `) });
  const toggle = (id: string, init?: MouseEventInit) => {
    fireEvent.click(ownHeader(id), init);
    return ["name", "city"].map((name) => ownHeader(name).textContent);
  };

  it("shows without a key, and picking it removes the key", async () => {
    const grid = setup({ serverSorting });
    expect(arrow("City")).toBe("desc");
    expect(navigateMock).not.toHaveBeenCalled();
    await sort("Name", "asc");
    grid.follow();
    expect(lastQuery()).toBe("sorting=name+asc");
    await sort("City", "desc");
    grid.follow();
    expect(navigateMock.mock.calls.at(-1)).toEqual([PATH, undefined]);
    expect([arrow("Name"), arrow("City")]).toEqual([null, "desc"]);
  });

  // The third step of TanStack's toggle removes the sort, which here brings the
  // default one back: on the default column that step would change nothing.
  it.each<[string, Config]>([
    ["default", {}],
    ["prefix", { urlState: { prefix: "a" } }],
    ['"none"', { urlState: "none" }],
  ])("a custom header can toggle it, in %s mode", (_, config) => {
    const onSortingChange = jest.fn();
    setup({ ...config, serverSorting, onSortingChange, columns });
    expect(toggle("city")).toEqual(["name false", "city asc"]);
    expect(toggle("city")).toEqual(["name false", "city desc"]);
    expect(toggle("city")).toEqual(["name false", "city asc"]);
    expect(onSortingChange).toHaveBeenCalledTimes(3);
    // Another column goes back to the default after its two directions.
    expect(toggle("name")).toEqual(["name asc", "city false"]);
    expect(toggle("name")).toEqual(["name desc", "city false"]);
    expect(toggle("name")).toEqual(["name false", "city desc"]);
  });

  it("gives way to a column picked with Shift, as one column sorts at a time", () => {
    const onSortingChange = jest.fn();
    setup({ serverSorting, onSortingChange, columns });
    expect(toggle("name", { shiftKey: true })).toEqual([
      "name asc",
      "city false",
    ]);
    expect(lastQuery()).toBe("sorting=name+asc");
    expect(onSortingChange.mock.calls).toEqual([
      [[{ id: "name", desc: false }]],
    ]);
  });

  it("is what the server page reads, for the same address", () => {
    const read = (qs: string, options = {}) =>
      getGridUrlParams(new URLSearchParams(qs), options).sorting;
    const options = { defaultSort: newestFirst };
    expect(read("", options)).toEqual(newestFirst);
    expect(read("sorting=name+asc", options)).toEqual({
      id: "name",
      desc: false,
    });
    expect(read("")).toBeUndefined();
    expect(read("a.sorting=first+name+DESC", { prefix: "a" })).toEqual({
      id: "first name",
      desc: true,
    });
    expect(read("sorting=name")).toEqual({ id: "name", desc: false });
    expect(
      getGridUrlParams({ sorting: "name desc", skipCount: "20" }).sorting,
    ).toEqual({ id: "name", desc: true });
  });
});

describe("the toolbar's Reset", () => {
  it("is offered on a link that opens sorted, and clears it with one navigation", () => {
    const onSortingChange = jest.fn();
    const grid = setup(
      { onSortingChange, pageSize: 20 },
      "sorting=name+desc&maxResultCount=20&tab=log",
    );
    nextPage();
    grid.follow();
    navigateMock.mockClear();

    fireEvent.click(resetButton()!);
    grid.follow();
    expect(navigateMock.mock.calls).toEqual([
      [`${PATH}?maxResultCount=20&tab=log`, undefined],
    ]);
    expect([arrow("Name"), page()]).toEqual([null, 1]);
    expect(onSortingChange.mock.calls).toEqual([[[]]]);
    expect(resetButton()).toBeUndefined();
  });

  it("restores a changed page size in the same navigation", () => {
    const grid = setup({ pageSize: 20 }, "sorting=name+desc&maxResultCount=20");
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "ArrowDown" });
    fireEvent.click(screen.getByRole("option", { name: "10" }));
    grid.follow();
    expect(lastQuery()).toBe("sorting=name+desc");
    navigateMock.mockClear();

    fireEvent.click(resetButton()!);
    grid.follow();
    expect(navigateMock.mock.calls).toEqual([
      [`${PATH}?maxResultCount=20`, undefined],
    ]);
  });

  it("writes no page size for a grid without a pager", () => {
    setup({ enablePagination: false, pageSize: 20 }, "sorting=name+desc");
    fireEvent.click(resetButton()!);
    expect(navigateMock.mock.calls).toEqual([[PATH, undefined]]);
  });

  it("tells a manualSorting app that its sort is gone", async () => {
    const onSortingChange = jest.fn();
    setup({ serverSorting: undefined, manualSorting: true, onSortingChange });
    await sort("Name", "asc");
    onSortingChange.mockClear();
    fireEvent.click(resetButton()!);
    expect(onSortingChange.mock.calls).toEqual([[[]]]);
  });

  it("is offered for a sorted list whose rows come back from a skeleton", async () => {
    const own = { serverSorting: undefined, manualSorting: true };
    const grid = setup(own);
    await sort("Name", "asc");
    grid.configure({ ...own, loading: true }, []);
    expect(resetButton()).toBeUndefined();
    grid.configure(own, data);
    expect(arrow("Name")).toBe("asc");
    expect(resetButton()).toBeDefined();
  });

  it("reports nothing for a grid that sorts its own rows", async () => {
    const onSortingChange = jest.fn();
    setup({ serverSorting: undefined, onSortingChange });
    await sort("Name", "asc");
    onSortingChange.mockClear();
    fireEvent.click(resetButton()!);
    expect(onSortingChange).not.toHaveBeenCalled();
    expect(names()).toEqual(["Cem", "Ada", "Bram"]);
  });
});

describe("without serverSorting", () => {
  it.each<[string, Config]>([
    ["no flag", { serverSorting: undefined }],
    ["false", { serverSorting: false }],
  ])(
    "sorts the loaded rows and ignores the address (%s)",
    async (_, config) => {
      setup(config, "sorting=city+desc");
      expect(arrow("City")).toBeNull();
      await sort("Name", "asc");
      expect(names()).toEqual(["Ada", "Bram", "Cem"]);
      expect(navigateMock).not.toHaveBeenCalled();
    },
  );

  // A static page with such a grid has no <Suspense> around it: reading the
  // address there fails `next build`.
  it.each<[string, number, Config]>([
    ["no flag", 0, { serverSorting: undefined }],
    ["the flag without sorting", 0, { enableSorting: false }],
    ['the flag with urlState "none"', 0, { urlState: "none" }],
    ["the flag", 1, {}],
  ])("a bare grid with %s reads the address %d times", (_, reads, config) => {
    const spy = jest.spyOn(
      jest.requireMock<typeof import("next/navigation")>("next/navigation"),
      "useSearchParams",
    );
    setup({ enablePagination: false, ...config });
    expect(spy).toHaveBeenCalledTimes(reads);
    spy.mockRestore();
  });

  it("does nothing when enableSorting is false", () => {
    setup({ enableSorting: false }, "sorting=name+asc");
    expect(arrow("Name")).toBeNull();
    expect(resetButton()).toBeUndefined();
  });
});
