// Import the helper FIRST: its jest.mock calls must register before the grid loads.
import { setupGridMocks, testResources } from "./helpers/grid-test-setup";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { StrictMode, useState, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { MasterDataGrid } from "../custom/master-data-grid";
import type {
  GridUrlState,
  MasterDataGridConfig,
} from "../custom/master-data-grid/types";

const { navigateMock, setSearchParams } = setupGridMocks();

const PATH = "/en/management/logs/audit";
const REPLACE = { replace: true };

interface Row {
  id: string;
  name: string;
  group: string;
}
const rows = (count: number, from = 0): Row[] =>
  Array.from({ length: count }, (_, i) => ({
    id: String(from + i),
    name: `Row ${from + i}.`,
    group: `Group ${(from + i) % 15}.`,
  }));
const server = { manualPagination: true, rowCount: 100 };

const onPaginationChange = jest.fn();
const grid = (data: Row[], config: object = {}): ReactElement => (
  <MasterDataGrid
    data={data}
    config={
      {
        localization: { locale: "en-US", timeZone: "UTC", lang: "en" },
        schema: {
          type: "object",
          properties: { name: { type: "string" }, group: { type: "string" } },
        },
        t: testResources,
        onPaginationChange,
        ...config,
      } as unknown as MasterDataGridConfig<Row>
    }
  />
);
const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
const open = async (query: string, element: ReactElement, strict = false) => {
  setSearchParams(query);
  const view = render(element, { wrapper: strict ? StrictMode : undefined });
  await settle();
  return view;
};
const page = () =>
  /pagination\.page\s*(\d+)\s*pagination\.of\s*(\d+)/
    .exec(document.body.textContent ?? "")
    ?.slice(1)
    .join("/");
const firstRow = () => /Row \d+/.exec(document.body.textContent ?? "")?.[0];
const next = () => fireEvent.click(screen.getByTitle("pagination.nextPage"));

beforeEach(() => {
  onPaginationChange.mockClear();
  navigateMock.mockReset();
  // The address follows each navigation, as with the real router.
  navigateMock.mockImplementation((url: string) =>
    setSearchParams(url.split("?")[1] ?? "")
  );
});

describe.each([
  ["", false],
  [" in StrictMode", true],
])("a default grid opens on its address's page%s", (_, strict) => {
  it.each([
    ["server rows", "skipCount=10", rows(10, 10), server, "2/10", "Row 10", 1, 10],
    [
      "server rows, own size",
      "maxResultCount=25&skipCount=25",
      rows(25, 25),
      { ...server, pageSize: 25 },
      "2/4",
      "Row 25",
      1,
      25,
    ],
    [
      "client rows, chosen size",
      "maxResultCount=20&skipCount=20",
      rows(60),
      {},
      "2/3",
      "Row 20",
      1,
      20,
    ],
    [
      "only a chosen size",
      "maxResultCount=20",
      rows(60),
      {},
      "1/3",
      "Row 0",
      0,
      20,
    ],
    [
      "server rows past the end",
      "skipCount=500",
      [...rows(1)],
      server,
      "51/10",
      "Row 0",
      50,
      10,
    ],
    ["a row inside a page", "skipCount=15", rows(30), {}, "2/3", "Row 10", 1, 10],
  ])(
    "%s",
    async (_name, query, data, config, shown, first, pageIndex, pageSize) => {
      await open(query, grid(data as Row[], config), strict);
      expect(page()).toBe(shown);
      expect(firstRow()).toBe(first);
      expect(navigateMock).not.toHaveBeenCalled();
      expect(onPaginationChange.mock.calls).toEqual([[{ pageIndex, pageSize }]]);
    }
  );

  it.each(["", "skipCount=abc", "skipCount=-5", "maxResultCount=0", "other=1"])(
    "stays on page one, silently, for '%s'",
    async (query) => {
      await open(query, grid(rows(30)), strict);
      expect(page()).toBe("1/3");
      expect(navigateMock).not.toHaveBeenCalled();
      expect(onPaginationChange).not.toHaveBeenCalled();
    }
  );
});

describe("client rows", () => {
  it("shows the last page when the address names one past it", async () => {
    await open("skipCount=500&other=keep", grid(rows(25)));
    expect(page()).toBe("3/3");
    expect(firstRow()).toBe("Row 20");
    expect(onPaginationChange.mock.calls).toEqual([
      [{ pageIndex: 2, pageSize: 10 }],
    ]);
    expect(navigateMock.mock.calls).toEqual([
      [`${PATH}?skipCount=20&other=keep`, REPLACE],
    ]);
  });

  it.each([
    ["at once", false],
    ["later", true],
  ])("does the same with a prefix, rows %s", async (_, late) => {
    const urlState = { prefix: "a" };
    const data = rows(12);
    const view = await open(
      "a.skipCount=50",
      grid(late ? [] : data, { urlState })
    );
    view.rerender(grid(data, { urlState }));
    await settle();
    view.rerender(grid(data, { urlState }));
    expect(navigateMock.mock.calls).toEqual([
      [`${PATH}?a.skipCount=10`, REPLACE],
    ]);
    expect(page()).toBe("2/2");
    expect(firstRow()).toBe("Row 10");
  });

  it.each([
    ["behind the skeleton", true, undefined],
    ["in an empty table", false, undefined],
    ["behind the skeleton, with a prefix", true, { prefix: "a" }],
    ["in an empty table, with a prefix", false, { prefix: "a" }],
  ] as [string, boolean, GridUrlState | undefined][])(
    "keeps the address's page when the rows come later: %s",
    async (_, loading, urlState) => {
      const view = await open(
        urlState ? "a.skipCount=20" : "skipCount=20",
        grid([], { loading, urlState })
      );
      view.rerender(grid(rows(30), { urlState }));
      await settle();
      expect(page()).toBe("3/3");
      expect(firstRow()).toBe("Row 20");
      expect(navigateMock).not.toHaveBeenCalled();
    }
  );

  it("goes to the last page when the later rows don't reach the address's", async () => {
    const view = await open("skipCount=50", grid([]));
    view.rerender(grid(rows(12)));
    await settle();
    expect(page()).toBe("2/2");
    expect(firstRow()).toBe("Row 10");
  });

  it("keeps it outside act, where React and TanStack queue as in a browser", async () => {
    const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
    const before = env.IS_REACT_ACT_ENVIRONMENT;
    env.IS_REACT_ACT_ENVIRONMENT = false;
    const element = document.body.appendChild(document.createElement("div"));
    const root = createRoot(element);
    const wait = () => new Promise((resolve) => setTimeout(resolve, 100));
    try {
      setSearchParams("skipCount=20");
      root.render(grid([], { loading: true }));
      await wait();
      root.render(grid(rows(30)));
      await wait();
      expect(page()).toBe("3/3");
      expect(navigateMock).not.toHaveBeenCalled();
    } finally {
      root.unmount();
      await wait();
      element.remove();
      env.IS_REACT_ACT_ENVIRONMENT = before;
    }
  });

  it("still goes to page one when the rows change afterwards", async () => {
    const view = await open("skipCount=20", grid(rows(30)));
    view.rerender(grid(rows(40, 100)));
    await settle();
    expect(page()).toBe("1/4");
    expect(firstRow()).toBe("Row 100");
  });

  it.each([
    ["grouped", { grouping: { enabled: true, groupBy: ["group"] } }, "2/2"],
    ["tree", { subRows: { getSubRows: () => undefined } }, "2/3"],
  ])("opens %s rows on the address's page", async (_, config, shown) => {
    await open("skipCount=10", grid(rows(30), config));
    expect(page()).toBe(shown);
    expect(navigateMock).not.toHaveBeenCalled();
  });
});

describe("after it opened", () => {
  it("pages on from the address's page", async () => {
    await open("skipCount=10", grid(rows(10, 10), server));
    next();
    await settle();
    expect(page()).toBe("3/10");
    expect(navigateMock.mock.calls).toEqual([[`${PATH}?skipCount=20`, REPLACE]]);
  });

  it("does not take the address's page again when the pager comes back", async () => {
    const view = await open("skipCount=10", grid(rows(10, 10), server));
    view.rerender(grid([], { ...server, loading: true }));
    await settle();
    view.rerender(grid(rows(10, 10), server));
    await settle();
    expect(page()).toBe("2/10");
    expect(onPaginationChange).toHaveBeenCalledTimes(1);
    expect(navigateMock).not.toHaveBeenCalled();
  });

  it.each([false, true])(
    "follows Back while the app's first refetch hides the pager (StrictMode: %s)",
    async (strict) => {
      // The callback itself hides the pager, before the table's move shows.
      let load: (loading: boolean) => void = () => undefined;
      const App = () => {
        const [loading, setLoading] = useState(false);
        load = setLoading;
        return grid(loading ? [] : rows(10), {
          ...server,
          loading,
          onPaginationChange: () => setLoading(true),
        });
      };
      await open("skipCount=20", <App />, strict);
      expect(page()).toBeUndefined();
      setSearchParams("");
      act(() => load(false));
      await settle();
      act(() => load(false));
      await settle();
      expect(page()).toBe("1/10");
      expect(navigateMock).not.toHaveBeenCalled();
    }
  );

  it("comes back to 10 chosen rows, which the address leaves out", async () => {
    await open(
      "skipCount=20",
      grid(rows(10, 20), { ...server, pageSize: 25 })
    );
    expect(page()).toBe("3/10");
    expect(navigateMock).not.toHaveBeenCalled();
    expect(onPaginationChange.mock.calls).toEqual([
      [{ pageIndex: 2, pageSize: 10 }],
    ]);
  });

  it("goes back to the grid's own page size on Reset", async () => {
    await open(
      "maxResultCount=20&skipCount=20",
      grid(rows(60))
    );
    // Reset shows once there is something to reset.
    fireEvent.change(screen.getByPlaceholderText("toolbar.search"), {
      target: { value: "Row" },
    });
    await waitFor(() => expect(page()).toBe("1/3"));
    fireEvent.click(screen.getByRole("button", { name: "toolbar.reset" }));
    await settle();
    expect(page()).toBe("1/6");
    expect(navigateMock.mock.calls.at(-1)).toEqual([`${PATH}?`, REPLACE]);
  });

  it("ignores the address without a pager and with urlState 'none'", async () => {
    const plain = await open(
      "skipCount=10",
      grid(rows(30), { enablePagination: false })
    );
    expect(firstRow()).toBe("Row 0");
    plain.unmount();
    const prefixed = await open(
      "a.skipCount=50",
      grid(rows(12), { enablePagination: false, urlState: { prefix: "a" } })
    );
    expect(firstRow()).toBe("Row 0");
    prefixed.unmount();
    await open("skipCount=10", grid(rows(30), { urlState: "none" }));
    expect(page()).toBe("1/3");
    expect(navigateMock).not.toHaveBeenCalled();
    expect(onPaginationChange).not.toHaveBeenCalled();
  });
});

describe("urlState { omitPageSize }", () => {
  const own = { ...server, pageSize: 25, pageSizeOptions: [10, 25] };
  const omit = { ...own, urlState: { omitPageSize: true } };

  it.each([
    ["without it", own],
    ["with false", { ...own, urlState: { omitPageSize: false } }],
  ])("writes the page size on the first load %s", async (_, config) => {
    await open("", grid(rows(25), config));
    expect(navigateMock.mock.calls).toEqual([
      [`${PATH}?maxResultCount=25`, REPLACE],
    ]);
  });

  it.each([
    [{ omitPageSize: true }],
    [{ omitPageSize: true, prefix: undefined }],
  ])("writes nothing on the first load with %j, and does not warn", async (urlState) => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
    await open("", grid(rows(25), { ...own, urlState }), true);
    expect(page()).toBe("1/4");
    expect(navigateMock).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it("opens on the address's page, read in its own size", async () => {
    await open("skipCount=25", grid(rows(25, 25), omit));
    expect(page()).toBe("2/4");
    expect(navigateMock).not.toHaveBeenCalled();
  });

  it("names another size, 10 too, and leaves its own out again", async () => {
    Element.prototype.hasPointerCapture = () => false;
    Element.prototype.scrollIntoView = () => undefined;
    const choose = async (size: string) => {
      fireEvent.keyDown(screen.getByRole("combobox"), { key: "Enter" });
      const option = await screen.findByRole("option", { name: size });
      fireEvent.keyDown(option, { key: "Enter" });
      await settle();
    };
    await open("", grid(rows(25), omit));
    await choose("10");
    expect(navigateMock.mock.calls).toEqual([
      [`${PATH}?maxResultCount=10`, REPLACE],
    ]);
    await choose("25");
    expect(navigateMock.mock.calls.at(-1)).toEqual([`${PATH}?`, REPLACE]);
  });

  it("keeps its own size out of the address when a server sort is reset", async () => {
    await open(
      "sorting=name%20desc&skipCount=25",
      grid(rows(25, 25), { ...omit, serverSorting: true })
    );
    navigateMock.mockClear();
    fireEvent.click(screen.getByText("toolbar.reset"));
    await settle();
    expect(navigateMock).toHaveBeenCalled();
    navigateMock.mock.calls.forEach(([url]) =>
      expect(url).not.toContain("maxResultCount")
    );
  });
});
