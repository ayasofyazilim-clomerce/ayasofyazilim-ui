// Import the helper FIRST: its jest.mock calls must register before the grid loads.
import { setupGridMocks, testResources } from "./helpers/grid-test-setup";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import { z } from "zod";
import { ServerFilterBar } from "../custom/master-data-grid/components/filters/server-filter-bar";
import { MasterDataGrid } from "../custom/master-data-grid/components/master-data-grid";
import type {
  MasterDataGridConfig,
  ServerFilterConfig,
} from "../custom/master-data-grid/types";
import { getGridUrlParams } from "../custom/master-data-grid/utils/grid-url-params";

const { navigateMock, routerPushMock, setSearchParams } = setupGridMocks();

const PATH = "/en/management/logs/audit";
const REPLACE = { replace: true };

interface Row {
  name: string;
}
const rows = (n: number): Row[] =>
  Array.from({ length: n }, (_, i) => ({ name: `Row ${i}` }));

const search: ServerFilterConfig = {
  key: "filter",
  type: "string",
  searchBox: true,
  label: "Find a row",
  placeholder: "Name or number",
  validator: z.string().max(8, "Too long"),
};
const userName: ServerFilterConfig = {
  key: "userName",
  type: "string",
  label: "User name",
  placeholder: "Type a name",
};
const serverFilters = [search, userName];

type Config = Partial<MasterDataGridConfig<Row>>;

/** A grid whose address moves only when the test lands a navigation. */
function setup(config: Config = {}, qs = "", data = rows(10)) {
  let current = { data, config };
  const element = () => (
    <MasterDataGrid
      data={current.data}
      config={
        {
          localization: { locale: "en-US", timeZone: "UTC", lang: "en" },
          schema: { type: "object", properties: { name: { type: "string" } } },
          t: testResources,
          rowCount: 50,
          serverFilters,
          ...current.config,
        } as MasterDataGridConfig<Row>
      }
    />
  );
  setSearchParams(qs);
  const view = render(element());
  const update = (next: Partial<typeof current>) => {
    current = { ...current, ...next };
    view.rerender(element());
  };
  return {
    ...view,
    update,
    /** The address is now `query`. */
    land: (query: string) => {
      setSearchParams(query);
      update({});
    },
  };
}

const box = () =>
  screen.getByRole<HTMLInputElement>("textbox", { name: search.label });
const type = (value: string) => fireEvent.change(box(), { target: { value } });
const wait = (ms: number) => act(() => jest.advanceTimersByTime(ms));
const nextPage = () =>
  fireEvent.click(screen.getByTitle("pagination.nextPage"));
const lastQuery = () =>
  (navigateMock.mock.calls.at(-1)?.[0] as string).split("?")[1] ?? "";

/** Commits a value through the chip that is already on the bar. */
function editUserName(value: string) {
  fireEvent.click(screen.getByTestId("server-filter-chip-userName"));
  const input = screen.getByPlaceholderText(userName.placeholder);
  fireEvent.change(input, { target: { value } });
  fireEvent.keyDown(input, { key: "Enter" });
}

beforeAll(() => {
  // Radix Select needs these, and jsdom lacks them.
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.releasePointerCapture = () => undefined;
  Element.prototype.scrollIntoView = () => undefined;
});
beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.useRealTimers();
  navigateMock.mockReset();
});

describe("default mode: a server filter change lands on page one", () => {
  /** On page three, with every navigation landing as a router would. */
  const onPageThree = (qs = "") => {
    const grid = setup({}, qs);
    const follow = () => grid.land(lastQuery());
    nextPage();
    follow();
    nextPage();
    follow();
    expect(lastQuery()).toContain("skipCount=20");
    navigateMock.mockClear();
    return { ...grid, follow };
  };

  it("a search", () => {
    const { follow } = onPageThree();
    type("abc");
    wait(300);
    follow();
    expect(navigateMock.mock.calls).toEqual([[`${PATH}?filter=abc`, REPLACE]]);
  });

  it("a chip", () => {
    const { follow } = onPageThree("userName=ann");
    editUserName("john");
    follow();
    expect(navigateMock.mock.calls).toEqual([
      [`${PATH}?userName=john`, undefined],
    ]);
  });

  it("removing a chip", () => {
    const { follow } = onPageThree("userName=ann");
    fireEvent.click(screen.getByTestId("server-filter-remove-userName"));
    follow();
    expect(navigateMock.mock.calls).toEqual([[PATH, undefined]]);
  });

  it("Reset filters, which clears the search too", () => {
    const { follow } = onPageThree("filter=abc&userName=ann&tab=log");
    fireEvent.click(screen.getByTestId("server-filter-reset"));
    follow();
    expect(navigateMock.mock.calls).toEqual([[`${PATH}?tab=log`, undefined]]);
    expect(box()).toHaveValue("");
  });

  it("the side panel", () => {
    const onPaginationChange = jest.fn();
    const grid = setup({ serverFilterLocation: "right", onPaginationChange });
    nextPage();
    grid.land(lastQuery());
    navigateMock.mockClear();
    onPaginationChange.mockClear();

    const field = screen.getByPlaceholderText(userName.placeholder);
    fireEvent.change(field, { target: { value: "john" } });
    fireEvent.click(screen.getByRole("button", { name: "filter.apply" }));
    grid.land("userName=john");

    expect(routerPushMock.mock.calls).toEqual([
      [`${PATH}?userName=john`, { scroll: false }],
    ]);
    expect(navigateMock).not.toHaveBeenCalled();
    expect(onPaginationChange.mock.calls).toEqual([
      [{ pageIndex: 0, pageSize: 10 }],
    ]);
  });
});

describe("default mode: Back after a filter change", () => {
  const page = () => screen.getByText(/pagination\.page/).textContent;

  it.each<[string, Config]>([
    ["with rows", {}],
    ["from the empty state", { emptyComponent: <p>Nothing</p> }],
  ])("returns to the page it left (%s)", (_, config) => {
    const grid = setup(
      { serverFilters: [userName], ...config },
      "userName=ann",
    );
    nextPage();
    grid.land(lastQuery());
    nextPage();
    grid.land(lastQuery());
    const pageThree = page();
    fireEvent.click(screen.getByTestId("server-filter-remove-userName"));
    if (config.emptyComponent) grid.update({ data: [] });
    grid.land("");
    navigateMock.mockClear();

    setSearchParams("userName=ann&skipCount=20");
    grid.update({ data: rows(10) });
    expect(page()).toBe(pageThree);
    expect(navigateMock).not.toHaveBeenCalled();
  });

  it("returns to the list from a panel's Clear, which keeps the page size", () => {
    const grid = setup(
      { serverFilterLocation: "right", pageSize: 20 },
      "filter=abc&userName=ann&maxResultCount=20",
    );
    navigateMock.mockClear();
    type("not sent");
    fireEvent.click(screen.getByRole("button", { name: "filter.clear" }));
    wait(1000);
    grid.land("maxResultCount=20");
    expect(routerPushMock.mock.calls).toEqual([
      [`${PATH}?maxResultCount=20`, { scroll: false }],
    ]);
    expect(navigateMock).not.toHaveBeenCalled();
    expect(box()).toHaveValue("");
  });

  it("keeps the entry of a chip whose push a search overtakes", () => {
    const { land } = setup({}, "userName=ann");
    editUserName("john");
    type("abc");
    wait(300);
    // The router drops the chip's push, so this one has to add the entry.
    expect(navigateMock.mock.calls.map(([, options]) => options)).toEqual([
      undefined,
      undefined,
    ]);
    land("userName=john&filter=abc");
    type("abcd");
    wait(300);
    expect(navigateMock.mock.calls.at(-1)?.[1]).toEqual(REPLACE);
  });

  it("keeps the entry of a chip changed while the grid writes its page size", () => {
    setup({ pageSize: 20 }, "userName=ann");
    expect(lastQuery()).toBe("userName=ann&maxResultCount=20");
    editUserName("john");
    expect(navigateMock.mock.calls.slice(1)).toEqual([
      [`${PATH}?maxResultCount=20&userName=john`, undefined],
    ]);
  });
});

describe("two writes before the first lands", () => {
  it("keeps a chip and then a search", () => {
    const { land } = setup({}, "userName=ann");
    editUserName("john");
    type("abc");
    wait(300);
    expect(lastQuery()).toBe("userName=john&filter=abc");

    // The router drops the navigation that the search overtook.
    land("userName=john&filter=abc");
    expect(screen.getByTestId("server-filter-chip-userName")).toHaveTextContent(
      "john",
    );
    expect(box()).toHaveValue("abc");
    expect(navigateMock).toHaveBeenCalledTimes(2);
  });

  it("keeps a search and then a chip", () => {
    setup({}, "userName=ann");
    type("abc");
    wait(300);
    editUserName("john");
    expect(lastQuery()).toBe("filter=abc&userName=john");
  });

  it("keeps a search when a prefix grid then changes its page", () => {
    setup({ urlState: { prefix: "a" } });
    type("abc");
    wait(300);
    nextPage();
    expect(lastQuery()).toBe("a.filter=abc&a.skipCount=10");
  });

  it("keeps a prefix grid's page size, still in flight, with a search", () => {
    setup(
      { urlState: { prefix: "a" }, pageSize: 10, pageSizeOptions: [10, 50] },
      "a.skipCount=10",
    );
    act(() => screen.getByRole("combobox").focus());
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "Enter" });
    fireEvent.click(screen.getByRole("option", { name: "50" }));
    expect(lastQuery()).toBe("a.maxResultCount=50");
    type("abc");
    wait(300);
    expect(lastQuery()).toBe("a.maxResultCount=50&a.filter=abc");
  });

  it("forgets a push that lands while the filters are hidden", () => {
    const { land, update } = setup(
      { serverFilters: [userName], emptyComponent: <p>Nothing</p> },
      "userName=ann",
    );
    editUserName("john");
    update({ data: [] });
    land("userName=john");
    expect(screen.getByText("Nothing")).toBeInTheDocument();
    // Back
    setSearchParams("userName=ann");
    update({ data: rows(10) });
    expect(screen.getByTestId("server-filter-chip-userName")).toHaveTextContent(
      "ann",
    );
  });
});

describe("leaving for an address while a write is in flight", () => {
  const page = () => screen.getByText(/pagination\.page/).textContent;

  it.each<[string, Config, string]>([
    ["default", {}, ""],
    ["prefix", { urlState: { prefix: "a" } }, "a."],
  ])(
    "shows where Back went, also when a write named it (%s mode)",
    (_, config, prefix) => {
      const grid = setup(config, `${prefix}userName=ann`);
      editUserName("john");
      editUserName("bob");

      // Back, before bob lands, to an entry that holds john.
      grid.land(`${prefix}userName=john`);
      expect(
        screen.getByTestId("server-filter-chip-userName"),
      ).toHaveTextContent("john");
      nextPage();
      expect(lastQuery()).toBe(`${prefix}userName=john&${prefix}skipCount=10`);
    },
  );

  it("shows the page of a link, also when paging named it", () => {
    const grid = setup();
    nextPage();
    const pageTwo = page();
    nextPage();
    navigateMock.mockClear();

    grid.land("skipCount=10");
    expect(page()).toBe(pageTwo);
    expect(navigateMock).not.toHaveBeenCalled();
  });
});

describe("a change undone before it lands", () => {
  const page = () => screen.getByText(/pagination\.page/).textContent;

  it.each<[string, Config, string]>([
    ["default", {}, ""],
    ["prefix", { urlState: { prefix: "a" } }, "a."],
  ])("leaves the chip to Back (%s mode)", (_, config, prefix) => {
    const grid = setup(config, `${prefix}userName=ann`);
    editUserName("john");
    editUserName("ann");
    expect(lastQuery()).toBe(`${prefix}userName=ann`);

    // The address never moved, so nothing landed. Then Back, to an older entry.
    grid.land(`${prefix}userName=john`);
    expect(screen.getByTestId("server-filter-chip-userName")).toHaveTextContent(
      "john",
    );
  });

  it("adds no history entry to the next search", () => {
    setup({}, "userName=ann");
    editUserName("john");
    editUserName("ann");
    type("abc");
    wait(300);
    expect(navigateMock.mock.calls.at(-1)).toEqual([
      `${PATH}?userName=ann&filter=abc`,
      REPLACE,
    ]);
  });

  it("leaves the page to a link", () => {
    const grid = setup();
    const pageOne = page();
    nextPage();
    const pageTwo = page();
    fireEvent.click(screen.getByTitle("pagination.previousPage"));
    expect(page()).toBe(pageOne);
    navigateMock.mockClear();

    grid.land("skipCount=10");
    expect(page()).toBe(pageTwo);
    expect(navigateMock).not.toHaveBeenCalled();
  });
});

describe("the page and the address", () => {
  const page = () => screen.getByText(/pagination\.page/).textContent;

  it("removes a deep-linked skipCount on mount, also in StrictMode", () => {
    setSearchParams("skipCount=20");
    render(
      <StrictMode>
        <MasterDataGrid
          data={rows(10)}
          config={
            {
              localization: { locale: "en-US", timeZone: "UTC", lang: "en" },
              schema: {
                type: "object",
                properties: { name: { type: "string" } },
              },
              t: testResources,
              rowCount: 50,
            } as MasterDataGridConfig<Row>
          }
        />
      </StrictMode>,
    );
    expect(page()).toMatch(/page\s*1\s/);
    expect(navigateMock.mock.calls).toEqual([[`${PATH}?`, REPLACE]]);
  });

  it("a prefix grid shows page one before its filter change lands", () => {
    setup({ urlState: { prefix: "a" } }, "a.userName=ann&a.skipCount=20");
    expect(page()).toMatch(/page\s*3\s/);
    editUserName("john");
    expect(page()).toMatch(/page\s*1\s/);
  });

  it("a link into the middle of a page opens that page", () => {
    const grid = setup();
    grid.land("skipCount=25");
    expect(page()).toMatch(/page\s*3\s/);
  });
});

describe("typing", () => {
  it("sends five letters once, trimmed, 300 ms after the last", () => {
    setup();
    ["h", "he", "hel", "hell", "hello "].forEach((text) => {
      type(text);
      wait(100);
    });
    wait(199);
    expect(navigateMock).not.toHaveBeenCalled();
    wait(1);
    expect(navigateMock.mock.calls).toEqual([
      [`${PATH}?filter=hello`, REPLACE],
    ]);
    expect(box()).toHaveValue("hello ");
  });

  it("sends at once on Enter, and not again after it", () => {
    setup();
    type("abc");
    fireEvent.keyDown(box(), { key: "Enter" });
    expect(lastQuery()).toBe("filter=abc");
    fireEvent.keyDown(box(), { key: "Enter" });
    wait(1000);
    expect(navigateMock).toHaveBeenCalledTimes(1);
  });

  it("does not take the Enter of an IME composition for a search", () => {
    setup();
    type("abc");
    fireEvent.keyDown(box(), { key: "Enter", isComposing: true });
    expect(navigateMock).not.toHaveBeenCalled();
  });

  it("removes the key when the box is emptied", () => {
    setup({}, "filter=abc&tab=log");
    type("  ");
    wait(300);
    expect(navigateMock.mock.calls).toEqual([[`${PATH}?tab=log`, REPLACE]]);
  });

  it("does not send invalid text, and says why", () => {
    setup();
    type("far too long");
    wait(300);
    expect(navigateMock).not.toHaveBeenCalled();
    expect(box()).toHaveAttribute("aria-invalid", "true");
    expect(box()).toHaveAccessibleDescription("Too long");

    type("short");
    wait(300);
    expect(lastQuery()).toBe("filter=short");
    expect(box()).not.toHaveAttribute("aria-invalid");
  });
});

describe("the box shows the address", () => {
  it("on first load, and after Back", () => {
    const { land } = setup({}, "filter=abc");
    expect(box()).toHaveValue("abc");
    land("filter=old");
    expect(box()).toHaveValue("old");
    land("");
    expect(box()).toHaveValue("");
  });

  it("but not over text that is still typed", () => {
    const { land } = setup({}, "filter=ab");
    type("abc");
    land("filter=old"); // Back
    expect(box()).toHaveValue("abc");
    wait(300);
    expect(lastQuery()).toBe("filter=abc");
  });

  it("sends nothing after the grid is gone", () => {
    const { unmount } = setup();
    type("abc");
    unmount();
    wait(1000);
    expect(navigateMock).not.toHaveBeenCalled();
  });

  it("drops text that was not sent yet on Reset filters", () => {
    setup({}, "userName=ann");
    type("abc");
    fireEvent.click(screen.getByTestId("server-filter-reset"));
    wait(1000);
    expect(box()).toHaveValue("");
    expect(navigateMock.mock.calls).toEqual([[PATH, undefined]]);
  });
});

describe("the box stays while there are no rows", () => {
  it.each<[string, Config]>([
    ["loading", { loading: true }],
    ["emptyComponent", { emptyComponent: <p>Nothing</p> }],
  ])("%s", (_, config) => {
    const { update } = setup();
    const before = box();
    before.focus();
    type("abc");

    update({ data: [], config });
    expect(box()).toBe(before);
    expect(before).toHaveFocus();
    expect(before).toHaveValue("abc");
    wait(300);
    expect(lastQuery()).toBe("filter=abc");

    update({ data: rows(1), config: {} });
    expect(box()).toBe(before);
    expect(before).toHaveFocus();
  });
});

it("does not reopen a dialog that the skeleton closed", () => {
  const config: Config = {
    tableActions: [
      {
        id: "add",
        type: "dialog",
        label: "Add",
        title: "Add a row",
        children: () => <p>Form</p>,
      },
    ],
  };
  const { update } = setup(config);
  fireEvent.click(screen.getByRole("button", { name: "Add" }));
  expect(screen.getByText("Form")).toBeInTheDocument();
  update({ data: [], config: { ...config, loading: true } });
  update({ data: rows(1), config });
  expect(screen.queryByText("Form")).toBeNull();
});

describe("one box", () => {
  it("is no chip and not offered as one; search alone shows no Reset filters", () => {
    setup({}, "filter=abc");
    expect(screen.queryByTestId("server-filter-chip-filter")).toBeNull();
    expect(screen.queryByTestId("server-filter-reset")).toBeNull();
    fireEvent.click(screen.getByTestId("server-filter-add"));
    expect(
      screen.getByTestId("server-filter-option-userName"),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("server-filter-option-filter")).toBeNull();
    expect(screen.queryByPlaceholderText("toolbar.search")).toBeNull();
  });

  it("leaves the side panel, whose Apply keeps the search", () => {
    setup({ serverFilterLocation: "right" }, "filter=abc");
    expect(screen.getAllByPlaceholderText(search.placeholder)).toHaveLength(1);
    const field = screen.getByPlaceholderText(userName.placeholder);
    fireEvent.change(field, { target: { value: "john" } });
    fireEvent.click(screen.getByRole("button", { name: "filter.apply" }));
    expect(routerPushMock).toHaveBeenCalledWith(
      `${PATH}?filter=abc&userName=john`,
      { scroll: false },
    );
  });

  it("leaves no empty side panel when it is the only server filter", () => {
    setup({ serverFilterLocation: "right", serverFilters: [search] });
    expect(screen.queryByRole("button", { name: "filter.apply" })).toBeNull();
    // Nor the client filters, which see the loaded rows only.
    expect(
      screen.queryByRole("button", { name: "toolbar.filters" }),
    ).toBeNull();
  });

  it("is a chip on a filter bar rendered without a grid", () => {
    setSearchParams("filter=abc");
    render(
      <ServerFilterBar config={{ t: testResources, serverFilters } as never} />,
    );
    expect(screen.getByTestId("server-filter-chip-filter")).toBeInTheDocument();
  });

  it("does not filter the server's rows a second time", () => {
    setup({}, "filter=12345");
    expect(screen.getByText("Row 3")).toBeInTheDocument();
    type("67890");
    wait(300);
    expect(screen.getByText("Row 3")).toBeInTheDocument();
  });

  it("is a chip when enableSearch is false", () => {
    setup({ enableSearch: false }, "filter=abc");
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByTestId("server-filter-chip-filter")).toHaveTextContent(
      "abc",
    );
  });

  it("ignores a hidden filter's flag and keeps the local search", () => {
    setup({ serverFilters: [{ ...search, when: false }, userName] });
    expect(screen.getByPlaceholderText("toolbar.search")).toBeInTheDocument();
  });

  it("warns about a second flag, which stays a chip", () => {
    const warn = jest
      .spyOn(console, "warn")
      .mockImplementation(() => undefined);
    setup(
      { serverFilters: [search, { ...userName, searchBox: true }] },
      "userName=ann",
    );
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).toContain("searchBox");
    expect(
      screen.getByTestId("server-filter-chip-userName"),
    ).toBeInTheDocument();
    warn.mockRestore();
  });
});

describe("the other urlState modes", () => {
  it("prefix: touches only its own keys, and getGridUrlParams reads it back", () => {
    setup(
      { urlState: { prefix: "a" } },
      "filter=root&skipCount=5&a.skipCount=20&b.filter=bob",
    );
    expect(box()).toHaveValue("");
    type("abc");
    wait(300);
    expect(navigateMock).toHaveBeenCalledTimes(1);
    expect(navigateMock.mock.calls[0]?.[1]).toEqual(REPLACE);
    const params = new URLSearchParams(lastQuery());
    expect(Object.fromEntries(params)).toEqual({
      filter: "root",
      skipCount: "5",
      "b.filter": "bob",
      "a.filter": "abc",
    });
    expect(
      getGridUrlParams(params, { prefix: "a", filters: serverFilters }).query,
    ).toEqual({ filter: "abc" });
  });

  it("prefix: the side panel's Clear clears the search too", () => {
    setup(
      { urlState: { prefix: "a" }, serverFilterLocation: "right" },
      "a.filter=abc&a.userName=ann&b.filter=bob",
    );
    fireEvent.click(screen.getByRole("button", { name: "filter.clear" }));
    expect(routerPushMock.mock.calls).toEqual([
      [`${PATH}?b.filter=bob`, { scroll: false }],
    ]);
    expect(box()).toHaveValue("");
  });

  it('"none": reports it, goes to page one and never navigates', () => {
    const onServerFiltersChange = jest.fn();
    const onPaginationChange = jest.fn();
    setup({ urlState: "none", onServerFiltersChange, onPaginationChange });
    nextPage();
    onPaginationChange.mockClear();
    type("abc");
    wait(300);
    expect(onServerFiltersChange.mock.calls).toEqual([[{ filter: "abc" }]]);
    expect(onPaginationChange.mock.calls).toEqual([
      [{ pageIndex: 0, pageSize: 10 }],
    ]);
    expect(navigateMock).not.toHaveBeenCalled();
    expect(box()).toHaveValue("abc");
  });
});

describe("toolbar Reset", () => {
  it("clears the text of the local search, sent or not", () => {
    setup({ serverFilters: undefined, rowCount: undefined });
    const local = screen.getByPlaceholderText("toolbar.search");
    fireEvent.change(local, { target: { value: "Row 3" } });
    wait(300);
    expect(screen.queryByText("Row 4")).toBeNull();
    fireEvent.change(local, { target: { value: "Row 5" } });
    fireEvent.click(screen.getByRole("button", { name: "toolbar.reset" }));
    wait(1000);
    expect(local).toHaveValue("");
    expect(screen.getByText("Row 4")).toBeInTheDocument();
  });

  it("leaves the server search alone", async () => {
    // The column menu needs real animation frames.
    jest.useRealTimers();
    const user = userEvent.setup();
    setup({}, "filter=abc");
    await user.click(screen.getByRole("button", { name: "name" }));
    await user.click(await screen.findByText("column.sortDesc"));
    await user.click(screen.getByRole("button", { name: "toolbar.reset" }));
    expect(screen.queryByRole("button", { name: "toolbar.reset" })).toBeNull();
    expect(box()).toHaveValue("abc");
    expect(navigateMock).not.toHaveBeenCalled();
  }, 30000);
});
