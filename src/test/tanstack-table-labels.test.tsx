import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import TanstackTable from "../custom/tanstack-table";
import { ReactElement } from "react";
import { TanstackTableDateFilter } from "../custom/tanstack-table/fields/tanstack-table-filter-date";
import {
  DEFAULT_TANSTACK_TABLE_LABELS,
  TanstackTableLabelsProvider,
} from "../custom/tanstack-table/labels";
import { TanstackTableLabels } from "../custom/tanstack-table/types";
import { tanstackTableCreateColumnsByRowData } from "../custom/tanstack-table/utils";

/**
 * Every text `TanstackTable` renders comes from its `labels` prop, with the English it used to hard-code as the default.
 */
let mockSearch = "";
jest.mock("next/navigation", () => ({
  usePathname: () => "/list",
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  useSearchParams: () => new URLSearchParams(mockSearch),
}));

jest.mock("../hooks/use-media-query", () => ({
  useMediaQuery: () => true,
}));

type Row = { id: string; name: string; status: string };

const data: Row[] = [
  { id: "1", name: "One", status: "a" },
  { id: "2", name: "Two", status: "b" },
];

const columns = tanstackTableCreateColumnsByRowData<Row>({
  rows: {
    id: { type: "string" },
    name: { type: "string" },
    status: { type: "string" },
  },
  selectableRows: true,
  localization: { locale: "en", timeZone: "UTC", lang: "en" },
});

const turkish: Required<TanstackTableLabels> = {
  noResults: "Sonuç yok",
  resizeColumn: "Sütunu boyutlandır",
  selectAll: "Tümünü seç",
  selectRow: "Satırı seç",
  sortAscending: "Artan",
  sortDescending: "Azalan",
  actions: "İşlemler",
  openMenu: "Menüyü aç",
  moreActions: "Diğer işlemler",
  cleanFilter: "Filtreyi temizle",
  noFilterResults: "Filtre sonucu yok",
  selectedCount: (count) => `${count} seçili`,
  goToFirstPage: "İlk sayfa",
  goToPreviousPage: "Önceki sayfa",
  goToNextPage: "Sonraki sayfa",
  goToLastPage: "Son sayfa",
  rowsPerPage: "Sayfa başına satır",
  pageOf: (page, pageCount) => `Sayfa ${page} / ${pageCount}`,
  rowsSelected: (selected, total) => `${selected} / ${total} satır seçili`,
};

const noop = () => undefined;

function renderTable(
  props: { data?: Row[]; rowCount?: number; labels?: TanstackTableLabels } = {}
) {
  return render(
    <TanstackTable<Row, unknown>
      data={data}
      rowCount={data.length}
      columns={columns}
      rowActions={[
        { actionLocation: "row", cta: "Edit", type: "simple", onClick: noop },
        { actionLocation: "row", cta: "View", type: "simple", onClick: noop },
      ]}
      tableActions={[
        { actionLocation: "table", cta: "New", type: "simple", onClick: noop },
        { actionLocation: "table", cta: "Import", type: "simple", onClick: noop },
        { actionLocation: "table", cta: "Export", type: "simple", onClick: noop },
      ]}
      filters={{
        textFilters: ["name"],
        filterTitles: { name: "Search name" },
        facetedFilters: {
          status: {
            title: "Status",
            options: [
              { label: "A", value: "a" },
              { label: "B", value: "b" },
              { label: "C", value: "c" },
            ],
          },
        },
      }}
      {...props}
    />
  );
}

/** Checks the texts on screen without opening a menu or popover. */
async function expectLabels(labels: Required<TanstackTableLabels>) {
  const user = userEvent.setup();

  expect(
    screen.getByRole("checkbox", { name: labels.selectAll })
  ).toBeInTheDocument();
  expect(
    screen.getAllByRole("checkbox", { name: labels.selectRow })
  ).toHaveLength(2);
  expect(
    screen.getAllByRole("button", { name: labels.resizeColumn }).length
  ).toBeGreaterThan(0);
  expect(
    screen.getAllByRole("button", {
      name: `${labels.actions} ${labels.openMenu}`,
    })
  ).toHaveLength(2);
  expect(
    screen.getByRole("button", { name: labels.moreActions })
  ).toBeInTheDocument();
  for (const name of [
    labels.goToFirstPage,
    labels.goToPreviousPage,
    labels.goToNextPage,
    labels.goToLastPage,
  ]) {
    expect(screen.getByRole("button", { name })).toBeInTheDocument();
  }
  expect(screen.getByText(labels.rowsPerPage)).toBeInTheDocument();
  expect(screen.getByText(labels.pageOf(1, 1))).toBeInTheDocument();
  expect(screen.getByText(labels.selectedCount(3))).toBeInTheDocument();

  await user.click(screen.getAllByRole("checkbox", { name: labels.selectRow })[0]!);
  expect(screen.getByText(labels.rowsSelected(1, 2))).toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: /^name/ }));
  const menu = await screen.findByRole("menu");
  expect(
    within(menu).getByRole("menuitem", { name: labels.sortAscending })
  ).toBeInTheDocument();
  expect(
    within(menu).getByRole("menuitem", { name: labels.sortDescending })
  ).toBeInTheDocument();
  await user.keyboard("{Escape}");

  await user.click(screen.getByRole("button", { name: /^Status/ }));
  expect(
    await screen.findByRole("option", { name: labels.cleanFilter })
  ).toBeInTheDocument();
  await user.type(screen.getByPlaceholderText("Status"), "zzz");
  expect(await screen.findByText(labels.noFilterResults)).toBeInTheDocument();
}

describe("TanstackTable labels", () => {
  beforeEach(() => {
    mockSearch = "status=a,b,c";
  });

  it("renders the English defaults when no labels are passed", async () => {
    renderTable();
    await expectLabels(DEFAULT_TANSTACK_TABLE_LABELS);
  });

  it("renders the labels passed in", async () => {
    renderTable({ labels: turkish });
    await expectLabels(turkish);
    for (const english of [
      "Select all",
      "Resize column",
      "Go to first page",
      "Rows per page",
    ]) {
      expect(screen.queryByText(english)).not.toBeInTheDocument();
      expect(screen.queryByLabelText(english)).not.toBeInTheDocument();
    }
  });

  it("uses the passed labels in the empty state and the text filter", async () => {
    const user = userEvent.setup();
    mockSearch = "";
    renderTable({ data: [], rowCount: 0, labels: turkish });
    expect(screen.getByText(turkish.noResults)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Search name" }));
    expect(
      await screen.findByRole("button", { name: turkish.cleanFilter })
    ).toBeInTheDocument();
  });

  it("keeps the default for a label passed as undefined", () => {
    mockSearch = "";
    renderTable({ data: [], rowCount: 0, labels: { noResults: undefined } });
    expect(
      screen.getByText(DEFAULT_TANSTACK_TABLE_LABELS.noResults)
    ).toBeInTheDocument();
  });
});

describe("TanstackTableDateFilter labels", () => {
  beforeAll(() => {
    window.matchMedia = ((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
      addListener: jest.fn(),
      removeListener: jest.fn(),
      dispatchEvent: jest.fn(),
    })) as unknown as typeof window.matchMedia;
  });

  async function openDateFilter(
    wrap: (filter: ReactElement) => ReactElement,
    labels?: TanstackTableLabels
  ) {
    const user = userEvent.setup();
    render(
      wrap(
        <TanstackTableDateFilter
          accessorKey="Created"
          dateItem={{ label: "Created", startAccessorKey: "day" }}
          params={new URLSearchParams()}
          onFilter={noop}
          onFilterMultiple={noop}
          labels={labels}
        />
      )
    );
    await user.click(screen.getByRole("button", { name: /^Created/ }));
  }

  it("names its clean button in English by default", async () => {
    await openDateFilter((filter) => filter);
    expect(
      await screen.findByRole("button", {
        name: DEFAULT_TANSTACK_TABLE_LABELS.cleanFilter,
      })
    ).toBeInTheDocument();
  });

  it("takes the table's labels", async () => {
    await openDateFilter((filter) => (
      <TanstackTableLabelsProvider value={turkish}>
        {filter}
      </TanstackTableLabelsProvider>
    ));
    expect(
      await screen.findByRole("button", { name: turkish.cleanFilter })
    ).toBeInTheDocument();
  });

  it("takes its own labels prop", async () => {
    await openDateFilter((filter) => filter, {
      cleanFilter: turkish.cleanFilter,
    });
    expect(
      await screen.findByRole("button", { name: turkish.cleanFilter })
    ).toBeInTheDocument();
  });
});
