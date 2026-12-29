// Import the helper FIRST: its jest.mock calls must register before the grid loads.
import { setupGridMocks, testResources } from "./helpers/grid-test-setup";
import { act, render } from "@testing-library/react";
import { StrictMode } from "react";
import { renderToString } from "react-dom/server";
import { MasterDataGrid } from "../custom/master-data-grid";
import type { MasterDataGridConfig } from "../custom/master-data-grid/types";

// A server-paged grid on an empty page past the last one: it should go to the
// last page. See docs/plans/2026-12-29-grid-page-past-end.md.
const { navigateMock, setSearchParams } = setupGridMocks();

interface Row {
  id: string;
  name: string;
}
const onPaginationChange = jest.fn();
let address = "";
const go = (query: string) => {
  address = query;
  setSearchParams(query);
};

interface Mode {
  config: object;
  size: number;
  key: string;
}
const modes: [string, Mode][] = [
  ["default", { config: {}, size: 10, key: "skipCount" }],
  [
    "omitPageSize",
    {
      config: { urlState: { omitPageSize: true }, pageSize: 25 },
      size: 25,
      key: "skipCount",
    },
  ],
  [
    "prefix",
    { config: { urlState: { prefix: "a" } }, size: 10, key: "a.skipCount" },
  ],
  ["urlState none", { config: { urlState: "none" }, size: 10, key: "" }],
];

/** What a server page renders for the address, or for the page it was told. */
const served = (
  { config, size, key }: Mode,
  total: number | undefined,
  extra: { emptyComponent?: React.ReactNode; loading?: boolean } = {},
) => {
  const asked = onPaginationChange.mock.calls.at(-1)?.[0].pageIndex ?? 0;
  const skip = key
    ? Number(new URLSearchParams(address).get(key)) || 0
    : asked * size;
  const count = Math.max(0, Math.min(size, (total ?? 0) - skip));
  const data: Row[] = Array.from({ length: count }, (_, i) => ({
    id: String(skip + i),
    name: `Row ${skip + i}.`,
  }));
  return (
    <MasterDataGrid
      data={data}
      config={
        {
          localization: { locale: "en-US", timeZone: "UTC", lang: "en" },
          schema: { type: "object", properties: { name: { type: "string" } } },
          t: testResources,
          onPaginationChange,
          manualPagination: true,
          rowCount: total,
          ...config,
          ...extra,
        } as unknown as MasterDataGridConfig<Row>
      }
    />
  );
};
const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
const page = () =>
  /pagination\.page\s*(\d+)\s*pagination\.of\s*(\d+)/
    .exec(document.body.textContent ?? "")
    ?.slice(1)
    .join("/");
const firstRow = () => /Row \d+/.exec(document.body.textContent ?? "")?.[0];
/** The pretend server answers until the grid has settled. */
const answer = async (
  view: ReturnType<typeof render>,
  element: () => React.ReactElement,
) => {
  for (let i = 0; i < 4; i++) {
    await settle();
    view.rerender(element());
  }
  await settle();
};

beforeEach(() => {
  onPaginationChange.mockClear();
  navigateMock.mockReset();
  navigateMock.mockImplementation((url: string) => go(url.split("?")[1] ?? ""));
  go("");
});

describe.each([false, true])("StrictMode: %s", (strict) => {
  const options = strict ? { wrapper: StrictMode } : undefined;

  describe.each(modes.filter(([, mode]) => mode.key))("%s", (_, mode) => {
    const total = mode.size + 2;
    const lastPage = { pageIndex: 1, pageSize: mode.size };

    it.each([
      ["", undefined],
      [", with an emptyComponent", <p key="empty">Nothing here</p>],
    ])("opens a page past the end on the last one%s", async (_name, empty) => {
      go(`${mode.key}=${mode.size * 5}`);
      const element = () => served(mode, total, { emptyComponent: empty });
      const view = render(element(), options);
      await answer(view, element);
      expect(page()).toBe("2/2");
      expect(firstRow()).toBe(`Row ${mode.size}`);
      expect(address).toBe(`${mode.key}=${mode.size}`);
      expect(navigateMock.mock.calls.map(([, how]) => how)).toEqual([
        { replace: true },
      ]);
      expect(onPaginationChange.mock.calls.at(-1)).toEqual([lastPage]);
    });
  });

  describe.each(modes)("%s", (_, mode) => {
    it.each([
      ["", undefined],
      [", with an emptyComponent", <p key="empty">Nothing here</p>],
    ])(
      "leaves the last page when its last row goes%s",
      async (_name, empty) => {
        let total = mode.size + 1;
        if (mode.key) go(`${mode.key}=${mode.size}`);
        else onPaginationChange({ pageIndex: 1, pageSize: mode.size });
        const element = () => served(mode, total, { emptyComponent: empty });
        const view = render(element(), options);
        // Without an address the grid opens on page one: take it to page two.
        if (!mode.key) {
          await settle();
          act(() =>
            document
              .querySelector<HTMLButtonElement>('[title="pagination.nextPage"]')
              ?.click(),
          );
        }
        await answer(view, element);
        expect(firstRow()).toBe(`Row ${mode.size}`);

        total = mode.size;
        view.rerender(element());
        await answer(view, element);
        expect(page()).toBe("1/1");
        expect(firstRow()).toBe("Row 0");
        expect(address).toBe("");
        expect(onPaginationChange.mock.calls.at(-1)).toEqual([
          { pageIndex: 0, pageSize: mode.size },
        ]);
      },
    );
  });
});

describe.each(modes.filter(([, mode]) => mode.key))(
  "%s keeps the address's page",
  (_, mode) => {
    it.each([
      ["while loading", 3, true],
      ["with no rowCount", undefined, false],
      ["with a rowCount of 0", 0, false],
    ])("%s", async (_name, total, loading) => {
      go(`${mode.key}=${mode.size * 5}`);
      const element = () => served(mode, total, { loading });
      const view = render(element());
      await answer(view, element);
      expect(address).toBe(`${mode.key}=${mode.size * 5}`);
      expect(navigateMock).not.toHaveBeenCalled();
    });
  },
);

const row = (i: number): Row => ({ id: String(i), name: `Row ${i}.` });
const serverGrid = (data: Row[], config: object = {}) => (
  <MasterDataGrid
    data={data}
    config={
      {
        localization: { locale: "en-US", timeZone: "UTC", lang: "en" },
        schema: { type: "object", properties: { name: { type: "string" } } },
        t: testResources,
        onPaginationChange,
        manualPagination: true,
        ...config,
      } as unknown as MasterDataGridConfig<Row>
    }
  />
);

describe.each([false, true])(
  "moving off an empty page, StrictMode: %s",
  (strict) => {
    const options = strict ? { wrapper: StrictMode } : undefined;
    const reported = () =>
      onPaginationChange.mock.calls.map(([p]) => p.pageIndex);

    it.each(modes.filter(([, mode]) => mode.key))(
      "%s: reports the move once, and moves again the next time",
      async (_, mode) => {
        let total = mode.size + 1;
        go(`${mode.key}=${mode.size}`);
        const element = () => served(mode, total);
        const view = render(element(), options);
        await answer(view, element);
        for (let round = 0; round < 2; round++) {
          onPaginationChange.mockClear();
          navigateMock.mockClear();
          total = mode.size;
          view.rerender(element());
          await answer(view, element);
          expect(reported()).toEqual([0]);
          expect(navigateMock).toHaveBeenCalledTimes(1);

          total = mode.size + 1;
          go(`${mode.key}=${mode.size}`);
          view.rerender(element());
          await answer(view, element);
          expect(firstRow()).toBe(`Row ${mode.size}`);
        }
      },
    );

    it("keeps a page that has rows, though rowCount says it is past the end", async () => {
      go("skipCount=50");
      render(serverGrid([row(50)], { rowCount: 3 }), options);
      await settle();
      expect(page()).toBe("6/1");
      expect(firstRow()).toBe("Row 50");
      expect(navigateMock).not.toHaveBeenCalled();
    });

    it("leaves the pages of two prefix grids that are both past the end", async () => {
      go("a.skipCount=50&b.skipCount=70");
      const data = (prefix: string) => {
        const skip =
          Number(new URLSearchParams(address).get(`${prefix}.skipCount`)) || 0;
        return Array.from(
          { length: Math.max(0, Math.min(10, 12 - skip)) },
          (_, i) => row(skip + i),
        );
      };
      const element = () => (
        <>
          {["a", "b"].map((prefix) => (
            <div key={prefix}>
              {serverGrid(data(prefix), { rowCount: 12, urlState: { prefix } })}
            </div>
          ))}
        </>
      );
      const view = render(element(), options);
      await answer(view, element);
      await answer(view, element);
      expect(new URLSearchParams(address).get("a.skipCount")).toBe("10");
      expect(new URLSearchParams(address).get("b.skipCount")).toBe("10");
    });
  },
);

// The pager had just taken the address's page when the grid moved on to page one.
const pagedDefaults: [string, Mode][] = [
  ...modes.filter(([name]) => name === "default" || name === "omitPageSize"),
  [
    "serverSorting",
    { config: { serverSorting: true }, size: 10, key: "skipCount" },
  ],
];

describe.each([false, true])(
  "after leaving for a one-page total, StrictMode: %s",
  (strict) => {
    const options = strict ? { wrapper: StrictMode } : undefined;

    const open = async (mode: Mode, empty?: React.ReactNode) => {
      const rows = { total: 5 };
      go(`${mode.key}=${mode.size * 5}`);
      const element = () => served(mode, rows.total, { emptyComponent: empty });
      const view = render(element(), options);
      await answer(view, element);
      expect(firstRow()).toBe("Row 0");
      expect(address).toBe("");
      rows.total = mode.size * 2 + 5;
      view.rerender(element());
      await answer(view, element);
      return { view, element };
    };

    describe.each(pagedDefaults)("%s", (_, mode) => {
      it.each([
        ["", undefined],
        [", with an emptyComponent", <p key="empty">Nothing here</p>],
      ])("takes the first Next%s", async (_name, empty) => {
        const { view, element } = await open(mode, empty);
        act(() =>
          document
            .querySelector<HTMLButtonElement>('[title="pagination.nextPage"]')
            ?.click(),
        );
        await answer(view, element);
        expect(page()).toBe("2/3");
        expect(firstRow()).toBe(`Row ${mode.size}`);
        expect(address).toBe(`${mode.key}=${mode.size}`);
      });

      it.each([
        ["", undefined],
        [", with an emptyComponent", <p key="empty">Nothing here</p>],
      ])("follows a link%s", async (_name, empty) => {
        const { view, element } = await open(mode, empty);
        go(`${mode.key}=${mode.size * 2}`);
        view.rerender(element());
        await answer(view, element);
        expect(page()).toBe("3/3");
        expect(firstRow()).toBe(`Row ${mode.size * 2}`);
      });
    });
  },
);

// The address is read as the pager reads it.
describe.each([
  ["", undefined],
  [", with an emptyComponent", <p key="empty">Nothing here</p>],
])("a default grid's address%s", (_, empty) => {
  it.each([
    ["a bare skipCount is in pages of 10", "skipCount=50", "skipCount=10"],
    [
      "the address's page size counts",
      "maxResultCount=5&skipCount=50",
      "maxResultCount=5&skipCount=10",
    ],
  ])("with another pageSize: %s", async (_name, from, to) => {
    const size = Number(new URLSearchParams(from).get("maxResultCount")) || 10;
    const mode = { config: { pageSize: 25 }, size, key: "skipCount" };
    go(from);
    const element = () =>
      served(mode, 12 + (size === 5 ? 3 : 0), { emptyComponent: empty });
    const view = render(element());
    await answer(view, element);
    expect(address).toBe(to);
  });
});

it.each(modes.filter(([, mode]) => mode.key))(
  "%s without a pager keeps the address's page",
  async (_, mode) => {
    go(`${mode.key}=${mode.size * 5}`);
    const element = () =>
      served(
        { ...mode, config: { ...mode.config, enablePagination: false } },
        3,
      );
    const view = render(element());
    await answer(view, element);
    expect(address).toBe(`${mode.key}=${mode.size * 5}`);
    expect(navigateMock).not.toHaveBeenCalled();
    expect(onPaginationChange).not.toHaveBeenCalled();
  },
);

it("does not read the address while prerendering an empty default grid", () => {
  const navigation = jest.requireMock("next/navigation");
  const read = jest.spyOn(navigation, "useSearchParams");
  const html = renderToString(
    serverGrid([], {
      rowCount: 12,
      emptyComponent: <p>Nothing here</p>,
    }),
  );
  expect(html).toContain("Nothing here");
  expect(read).not.toHaveBeenCalled();
  read.mockRestore();
});
