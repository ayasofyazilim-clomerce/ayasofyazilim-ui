// Import the helper FIRST: its jest.mock calls must register before the grid loads.
import { setupGridMocks, testResources } from "./helpers/grid-test-setup";
import { act, render } from "@testing-library/react";
import { StrictMode } from "react";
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
  extra: { emptyComponent?: React.ReactNode; loading?: boolean } = {}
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
  element: () => React.ReactElement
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
  navigateMock.mockImplementation((url: string) =>
    go(url.split("?")[1] ?? "")
  );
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
    ])("leaves the last page when its last row goes%s", async (_name, empty) => {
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
            ?.click()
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
    });
  });
});

// These pass today, and have to stay that way.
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
  }
);
