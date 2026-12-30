// Import the helper FIRST: its jest.mock calls must register before the grid loads.
import { setupGridMocks, testResources } from "./helpers/grid-test-setup";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { StrictMode, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { MasterDataGrid } from "../custom/master-data-grid";
import type { MasterDataGridConfig } from "../custom/master-data-grid/types";
import type { Column } from "@tanstack/react-table";

// A grid that pages its own rows keeps its page when those rows come again.
// See docs/plans/2026-12-30-grid-keeps-page.md.
const { navigateMock, setSearchParams } = setupGridMocks();
// Many renders each, and slow machines.
jest.setTimeout(30_000);

interface Row {
  id: string;
  name: string;
  group: string;
}
const rows = (count: number, from = 0): Row[] =>
  Array.from({ length: count }, (_, i) => ({
    id: String(from + i),
    name: `Row ${from + i}.`,
    group: `G${(from + i) % 3}`,
  }));
/** The same rows as new objects in a new array, as a server sends them. */
const again = (data: Row[]) => data.map((row) => ({ ...row }));
const edit = (data: Row[], ...at: number[]) =>
  again(data).map((row, i) =>
    at.includes(i) ? { ...row, name: `${row.name} edited` } : row,
  );
const byId = { getRowId: (row: Row) => row.id };

const onPaginationChange = jest.fn();
const reported = () => onPaginationChange.mock.calls.map(([page]) => page);
const pageOf = (pageIndex: number) => ({ pageIndex, pageSize: 10 });

const grid = (data: Row[], config: object = {}): ReactElement => (
  <MasterDataGrid
    data={data}
    config={
      {
        localization: { locale: "en-US", timeZone: "UTC", lang: "en" },
        schema: { type: "object", properties: { name: { type: "string" } } },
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
// The page last rendered, to render it again once the grid has written to the
// address.
let render_: (() => Promise<void>) | undefined;
// Where the grid navigated to. As with the real router, the address changes
// together with a render, not under one.
let landing: string | undefined;
const land = () => {
  if (landing !== undefined) setSearchParams(landing);
  landing = undefined;
};
const open = async (data: Row[], config: object = {}, strict = false) => {
  const view = render(grid(data, config), {
    wrapper: strict ? StrictMode : undefined,
  });
  await settle();
  let shown = data;
  let extras: object = {};
  render_ = async () => {
    land();
    view.rerender(grid(shown, { ...config, ...extras }));
    await settle();
  };
  /** The server renders the page: rows and address arrive together. */
  const show = async (next: Row[] = shown, extra: object = {}) => {
    shown = next;
    extras = extra;
    await render_?.();
    await render_?.();
  };
  return { view, show };
};
const page = () =>
  /pagination\.page\s*(\d+)\s*pagination\.of\s*(\d+)/
    .exec(document.body.textContent ?? "")
    ?.slice(1)
    .join("/");
const click = async (name: string) => {
  fireEvent.click(screen.getByTitle(name));
  await settle();
  await render_?.();
};
const next = () => click("pagination.nextPage");
const search = async (text: string) => {
  fireEvent.change(screen.getByPlaceholderText("toolbar.search"), {
    target: { value: text },
  });
  // The box waits before it searches.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 350));
  });
  await render_?.();
};
const forget = () => {
  onPaginationChange.mockClear();
  navigateMock.mockClear();
};

beforeEach(() => {
  onPaginationChange.mockClear();
  navigateMock.mockReset();
  landing = undefined;
  navigateMock.mockImplementation((url: string) => {
    landing = url.split("?")[1] ?? "";
  });
});

interface Mode {
  config: object;
  /** The address key of the page; none when the address holds no page. */
  key?: string;
}
const addressed: [string, Mode][] = [
  ["default", { config: {}, key: "skipCount" }],
  ["prefix", { config: { urlState: { prefix: "a" } }, key: "a.skipCount" }],
];
const modes: [string, Mode][] = [
  ...addressed,
  ["urlState none", { config: { urlState: "none" } }],
];
const ids: [string, object][] = [
  ["without getRowId", {}],
  ["with getRowId", byId],
];

describe.each(modes)("%s", (_, { config, key }) => {
  it("keeps page 2 when the address changes and the same rows come again", async () => {
    const data = rows(25);
    const { show } = await open(data, config);
    // No render in between: the address changes and the rows come at once.
    fireEvent.click(screen.getByTitle("pagination.nextPage"));
    await settle();
    await show(again(data));
    expect(page()).toBe("2/3");
    expect(reported()).toEqual([pageOf(1)]);
    expect(navigateMock).toHaveBeenCalledTimes(key ? 1 : 0);
  });

  describe.each(ids)("%s", (_name, id) => {
    const second = async (count = 25) => {
      const data = rows(count);
      const view = await open(data, { ...config, ...id });
      await next();
      await view.show();
      forget();
      return { ...view, data };
    };

    it.each([
      ["the same rows", again, "2/3"],
      ["one row edited", (d: Row[]) => edit(d, 12), "2/3"],
      ["one row added", (d: Row[]) => [...rows(1, 99), ...again(d)], "2/3"],
      ["one row removed", (d: Row[]) => again(d).slice(1), "2/3"],
    ])("keeps the page: %s", async (_case, change, expected) => {
      const { show, data } = await second();
      await show(change(data));
      expect(page()).toBe(expected);
      expect(reported()).toEqual([]);
      expect(navigateMock).not.toHaveBeenCalled();
    });

    it.each([
      ["quite other rows", () => rows(25, 100)],
      ["two rows removed", (d: Row[]) => again(d).slice(2)],
      ["an outside sort", (d: Row[]) => again(d).reverse()],
    ])("goes to page 1 on %s", async (_case, change) => {
      const { show, data } = await second();
      // Ids are the same rows in any order but not another order's page.
      await show(change(data));
      expect(page()).toMatch(/^1\//);
      expect(reported()).toEqual([pageOf(0)]);
    });

    it("goes to the last page when the last row of the last page goes", async () => {
      const data = rows(21);
      const { show } = await open(data, { ...config, ...id });
      await next();
      await next();
      await show();
      forget();
      await show(again(data).slice(0, 20));
      expect(page()).toBe("2/2");
      expect(reported()).toEqual([pageOf(1)]);
    });
  });

  it.each([
    ["a search", () => search("Row"), () => search("Row ")],
    ["a sort", () => click("probe.sort"), () => click("probe.sortBack")],
    [
      "a column filter",
      () => click("probe.filter"),
      () => click("probe.filterMore"),
    ],
    ["grouping", () => click("probe.group"), () => click("probe.group")],
  ])(
    "goes to page 1 on %s of its own, twice from the same page",
    async (_case, first, again_) => {
      const { show } = await open(rows(45), { ...config, ...probes });
      for (const change of [first, again_]) {
        await next();
        await next();
        await show();
        forget();
        await change();
        expect(page()).toMatch(/^1\//);
        expect(reported()).toEqual([pageOf(0)]);
      }
    },
  );

  it("goes to the last page each time the groups fold under it", async () => {
    const grouping = (expanded: boolean | object) => ({
      schema: {
        type: "object",
        properties: { name: { type: "string" }, group: { type: "string" } },
      },
      grouping: {
        enabled: true,
        groupBy: ["group"],
        expanded,
        onExpandedChange: () => undefined,
      },
    });
    const data = rows(50);
    const { show } = await open(data, { ...config, ...grouping(true) });
    for (const _time of [1, 2]) {
      await show(data, grouping(true));
      await click("pagination.lastPage");
      await show();
      expect(page()).toBe("6/6");
      await show(data, grouping({}));
      expect(page()).toBe("1/1");
    }
  });

  // Such a getRowId answers for the rows of its own render only.
  const idsOf = (data: Row[]) => ({
    getRowId: (_row: Row, i: number) => data[i]!.id,
  });

  it.each([
    ["one row removed", (d: Row[]) => again(d).slice(1), "2/3"],
    ["quite other rows", () => rows(25, 500), "1/3"],
  ])(
    "asks an index lookup getRowId about its own rows: %s",
    async (_case, change, expected) => {
      const data = rows(25, 100);
      const { show } = await open(data, { ...config, ...idsOf(data) });
      await next();
      await show();
      const changed = change(data);
      await show(changed, idsOf(changed));
      expect(page()).toBe(expected);
    },
  );

  it("compares by value when the old rows came without a getRowId", async () => {
    const data = rows(25, 100);
    const { show } = await open(data, config);
    await next();
    await show();
    const fewer = again(data).slice(1);
    await show(fewer, idsOf(fewer));
    expect(page()).toBe("2/3");
  });

  it('takes an index lookup getRowId with the one row "0" left', async () => {
    const data = rows(12);
    const { show } = await open(data, { ...config, ...idsOf(data) });
    await next();
    await show();
    const one = again(data).slice(0, 1);
    await show(one, idsOf(one));
    expect(page()).toBe("1/1");
  });

  it("counts several edited rows as the same rows only by id", async () => {
    const data = rows(25);
    const { show } = await open(data, { ...config, ...byId });
    await next();
    await show();
    await show(edit(data, 3, 12, 20));
    expect(page()).toBe("2/3");
  });

  it("goes to page 1 when several rows are edited and have no id", async () => {
    const data = rows(25);
    const { show } = await open(data, config);
    await next();
    await show();
    await show(edit(data, 3, 12, 20));
    expect(page()).toBe("1/3");
  });

  it("keeps the page through a loading state", async () => {
    const data = rows(25);
    const { show } = await open(data, config);
    await next();
    await show([], { loading: true });
    await show(again(data));
    expect(page()).toBe("2/3");
  });

  it("goes to page 1 when the rows are cleared and others come", async () => {
    const data = rows(25);
    const { show } = await open(data, {
      ...config,
      emptyComponent: <p>Nothing here</p>,
    });
    await next();
    await show();
    await show([]);
    await show(again(data));
    expect(page()).toBe("1/3");
  });

  it.each([
    ["a search", () => search("Row")],
    ["a sort", () => click("probe.sort")],
    ["a column filter", () => click("probe.filter")],
    ["grouping", () => click("probe.group")],
  ])("goes to page 1 on %s of its own, reported once", async (_case, act_) => {
    const { show } = await open(rows(45), { ...config, ...probes });
    await next();
    await show();
    forget();
    await act_();
    expect(page()).toMatch(/^1\//);
    expect(reported()).toEqual([pageOf(0)]);
  });

  it.each([
    ["manualSorting", "probe.sort"],
    ["manualFiltering", "probe.filter"],
  ])("leaves %s to the rows", async (option, probe) => {
    const data = rows(25);
    const { show } = await open(data, {
      ...config,
      ...probes,
      [option]: true,
    });
    await next();
    await show();
    forget();
    await click(probe);
    await show(again(data));
    expect(page()).toBe("2/3");
    expect(reported()).toEqual([]);
  });

  it("keeps the page of a grid whose server sorts and which pages itself", async () => {
    const data = rows(25);
    const { show } = await open(data, { ...config, serverSorting: {} });
    await next();
    await show();
    await show(again(data));
    expect(page()).toBe("2/3");
  });

  it("goes to page 1 on Reset from page 3, reported once", async () => {
    const data = rows(25);
    const { show } = await open(data, config);
    await search("Row");
    await next();
    await next();
    await show();
    forget();
    fireEvent.click(screen.getByRole("button", { name: "toolbar.reset" }));
    await settle();
    await render_?.();
    await show();
    expect(page()).toBe("1/3");
    expect(reported()).toEqual([pageOf(0)]);
  });

  it("goes to the last page when an edit takes its only row out of the search", async () => {
    const data = rows(11);
    const { show } = await open(data, { ...config, ...byId });
    await search("Row");
    await next();
    await show();
    forget();
    await show(
      again(data).map((row, i) => (i === 10 ? { ...row, name: "gone" } : row)),
    );
    expect(page()).toBe("1/1");
    expect(reported()).toEqual([pageOf(0)]);
  });

  it.each([
    [
      "tree rows without getRowId",
      { subRows: { getSubRows: () => undefined, expanderColumn: "name" } },
    ],
    [
      "a getRowId that returns the index",
      { getRowId: (_row: Row, i: number) => String(i) },
    ],
  ])(
    "goes to page 1 on quite other rows of the same count: %s",
    async (_case, extra) => {
      const warn = jest
        .spyOn(console, "warn")
        .mockImplementation(() => undefined);
      try {
        const { show } = await open(rows(25), { ...config, ...extra });
        await next();
        await show();
        await show(rows(25, 100));
        expect(page()).toBe("1/3");
      } finally {
        warn.mockRestore();
      }
    },
  );
});

/** Header buttons that change what only the grid itself changes. */
const probe = (title: string, onClick: () => void) => (
  <button type="button" title={title} onClick={onClick}>
    {title}
  </button>
);
const probes = {
  grouping: { enabled: true, expanded: true },
  columns: [
    {
      id: "name",
      header: ({ column }: { column: Column<Row> }) => (
        <>
          {probe("probe.sort", () => column.toggleSorting(true))}
          {probe("probe.sortBack", () => column.toggleSorting(false))}
          {probe("probe.filter", () => column.setFilterValue("Row"))}
          {probe("probe.filterMore", () => column.setFilterValue("Row "))}
          {probe("probe.group", () => column.toggleGrouping())}
        </>
      ),
    },
  ],
};

describe.each(addressed)("%s follows the address", (_, { config, key }) => {
  // A prefix grid's page is the address's: following it is not reported.
  const followed = key === "skipCount" ? [pageOf(1)] : [];
  const at = (skip: number, more = "") =>
    setSearchParams(`${key}=${skip}${more}`);
  const onThird = async (strict = false) => {
    const data = rows(25);
    const view = await open(data, config, strict);
    await next();
    await next();
    await view.show();
    forget();
    return { ...view, data };
  };

  it("goes to page 1 on a second sort while its writes have not landed", async () => {
    await open(rows(45), { ...config, ...probes });
    const press = async (title: string) => {
      fireEvent.click(screen.getByTitle(title));
      await settle();
    };
    for (const sort of ["probe.sort", "probe.sortBack"]) {
      await press("pagination.nextPage");
      await press("pagination.nextPage");
      expect(page()).toBe("3/5");
      await press(sort);
      expect(page()).toBe("1/5");
    }
  });

  it("goes to the last page for a page that is gone", async () => {
    const { show } = await onThird();
    at(50);
    await show();
    await show();
    expect(page()).toBe("3/3");
    expect(navigateMock).toHaveBeenCalledTimes(1);
    // A prefix grid is on the gone page until it moves, so it reports the move.
    expect(reported()).toEqual(key === "skipCount" ? [] : [pageOf(2)]);
  });

  it("takes the address's page when it changes with the rows", async () => {
    const { show } = await onThird();
    at(10);
    await show(rows(25, 100));
    await show();
    expect(page()).toBe("2/3");
    expect(reported()).toEqual(followed);
  });

  it("limits the address's page to the last page of those rows", async () => {
    const { show } = await onThird();
    at(10);
    await show(rows(8, 100));
    await show();
    expect(page()).toBe("1/1");
    expect(reported()).toEqual([pageOf(0)]);
  });

  it.each([false, true])(
    "takes the address's page after a skeleton, StrictMode: %s",
    async (strict) => {
      const { show } = await onThird(strict);
      at(10);
      await show([], { loading: true });
      await show(rows(25, 100));
      await show();
      expect(page()).toBe("2/3");
      expect(reported()).toEqual(followed);
    },
  );

  it("goes to page 1 on other rows that come later under the same address", async () => {
    const { show } = await onThird();
    await show(rows(25, 100));
    expect(page()).toBe("1/3");
  });

  it("goes to page 1 when a link changes another key and keeps the page", async () => {
    const { show } = await onThird();
    at(20, "&status=open");
    await show(rows(25, 100));
    expect(page()).toBe("1/3");
  });
});

describe.each([false, true])("once, StrictMode: %s", (strict) => {
  it.each(modes)("%s: after a skeleton with other rows", async (_, mode) => {
    const data = rows(25);
    const { show } = await open(data, mode.config, strict);
    await next();
    await show();
    forget();
    await show([], { loading: true });
    await show(rows(25, 100));
    await show();
    expect(page()).toBe("1/3");
    expect(reported()).toEqual([pageOf(0)]);
    expect(navigateMock).toHaveBeenCalledTimes(mode.key ? 1 : 0);
  });

  it.each(modes)("%s: after a skeleton with fewer rows", async (_, mode) => {
    const data = rows(25);
    const { show } = await open(data, mode.config, strict);
    await next();
    await next();
    await show();
    forget();
    await show([], { loading: true });
    await show(again(data).slice(0, 8));
    await show();
    expect(page()).toBe("1/1");
    expect(reported()).toEqual([pageOf(0)]);
    expect(navigateMock).toHaveBeenCalledTimes(mode.key ? 1 : 0);
  });
});

describe("outside act", () => {
  const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
  let before: boolean | undefined;
  beforeAll(() => {
    before = env.IS_REACT_ACT_ENVIRONMENT;
    env.IS_REACT_ACT_ENVIRONMENT = false;
  });
  afterAll(() => {
    env.IS_REACT_ACT_ENVIRONMENT = before;
  });
  const wait = () => new Promise((resolve) => setTimeout(resolve, 50));

  it.each(modes)(
    "%s keeps page 2 when the rows come again",
    async (_, mode) => {
      const container = document.body.appendChild(
        document.createElement("div"),
      );
      const root = createRoot(container);
      const data = rows(25);
      root.render(grid(data, mode.config));
      await wait();
      container
        .querySelector<HTMLButtonElement>('[title="pagination.nextPage"]')
        ?.click();
      await wait();
      land();
      root.render(grid(again(data), mode.config));
      await wait();
      expect(page()).toBe("2/3");
      root.unmount();
      container.remove();
    },
  );
});
