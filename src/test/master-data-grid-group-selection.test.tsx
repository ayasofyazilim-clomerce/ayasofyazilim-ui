// Import the helper FIRST: its jest.mock calls must register before the grid loads.
import { setupGridMocks, testResources } from "./helpers/grid-test-setup";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { MasterDataGrid } from "../custom/master-data-grid";
import type {
  GroupingConfig,
  MasterDataGridConfig,
  SelectionConfig,
  ServerFilterConfig,
} from "../custom/master-data-grid/types";

const { navigateMock, setSearchParams } = setupGridMocks();

interface Item {
  id: string;
  name: string;
  kind: string;
  shelf: string;
}
const item = (id: string, name: string, kind: string, shelf = "x"): Item => ({
  id,
  name,
  kind,
  shelf,
});
const data = [
  item("1", "Alpha", "A"),
  item("2", "Bravo", "A"),
  item("3", "Charlie", "A", "y"),
  item("4", "Delta", "B"),
  item("5", "Echo", "B", "y"),
  item("6", "Foxtrot", "C"),
];
const all = data.map((row) => row.id);

type Options = Partial<
  Omit<MasterDataGridConfig<Item>, "selection" | "grouping">
> & {
  selection?: Partial<SelectionConfig<Item>>;
  grouping?: GroupingConfig | null;
};

const folded: GroupingConfig = { enabled: true, groupBy: ["kind"] };

const configOf = ({ selection, grouping = folded, ...rest }: Options) =>
  ({
    localization: { locale: "en-US", timeZone: "UTC", lang: "en" },
    schema: {
      type: "object",
      properties: {
        name: { type: "string", title: "Name" },
        kind: { type: "string", title: "Kind" },
        shelf: { type: "string", title: "Shelf" },
      },
    },
    t: testResources,
    getRowId: (row: Item) => row.id,
    ...(grouping && { grouping }),
    selection: {
      enabled: true,
      rowLabel: (row: Item) => `Select ${row.name}`,
      ...selection,
    },
    ...rest,
  }) as unknown as MasterDataGridConfig<Item>;

function setup(options: Options = {}, rows = data) {
  const onSelectionChange = jest.fn();
  const element = (next: Options, nextRows: Item[]) => (
    <MasterDataGrid
      data={nextRows}
      config={configOf({
        ...next,
        selection: { onSelectionChange, ...next.selection },
      })}
    />
  );
  const view = render(element(options, rows));
  return {
    ...view,
    onSelectionChange,
    /** What the last call reported, as sorted ids: [from the rows, the ids]. */
    reported: () => {
      const [selected, ids] = onSelectionChange.mock.calls.at(-1) as [
        Item[],
        string[],
      ];
      return [selected.map((row) => row.id).sort(), [...ids].sort()];
    },
    update: (next: Options, nextRows = rows) =>
      view.rerender(element(next, nextRows)),
  };
}

const both = (...ids: string[]) => [ids, ids];
const lines = () =>
  Array.from(document.querySelectorAll("tbody tr")).map((row) =>
    row.textContent!.trim()
  );
const names = () =>
  data.map((row) => row.name).filter((name) => screen.queryByText(name));
const group = (value: string) =>
  Array.from(document.querySelectorAll<HTMLElement>("tbody tr")).find(
    (row) =>
      row.querySelector("td[colspan]") && row.textContent!.startsWith(value)
  )!;
const toggle = (value: string) => fireEvent.click(group(value));
const box = (name: string) =>
  screen.getByRole("checkbox", { name: `Select ${name}` });
const tick = (name: string) => fireEvent.click(box(name));
const selectAll = () =>
  screen.getByRole("checkbox", { name: "column.selectAll" });
const groupBox = (value: string) =>
  screen.getByRole("checkbox", { name: `Select group ${value}` });
const total = () => screen.getByTestId("row-count-summary").textContent;
const footerCount = () =>
  document.body.textContent!.match(
    /(\d+) pagination\.of (\d+) pagination\.rowsSelected/
  )?.[0];
/** Types in a search box and waits for the search, which runs after a pause. */
const search = (text: string, placeholder = "toolbar.search") => {
  jest.useFakeTimers();
  fireEvent.change(screen.getByPlaceholderText(placeholder), {
    target: { value: text },
  });
  act(() => {
    jest.advanceTimersByTime(1000);
  });
  jest.useRealTimers();
};

describe("what onSelectionChange reports", () => {
  it("keeps a row ticked in a group that is folded since", () => {
    const { reported } = setup();
    toggle("A");
    tick("Alpha");
    toggle("A");
    toggle("B");
    tick("Delta");
    expect(reported()).toEqual(both("1", "4"));
  });

  it("keeps every id of a controlled selection but the row that is unticked", () => {
    const { reported } = setup({ selection: { selectedIds: ["1", "4", "6"] } });
    toggle("A");
    tick("Bravo");
    expect(reported()).toEqual(both("1", "2", "4", "6"));
    tick("Alpha");
    expect(reported()).toEqual(both("4", "6"));
  });

  it("stays whole when the app saves what it is given", () => {
    function App() {
      const [selectedIds, setSelectedIds] = useState(["1", "4", "6"]);
      return (
        <>
          <output>{[...selectedIds].sort().join()}</output>
          <MasterDataGrid
            data={data}
            config={configOf({
              selection: {
                selectedIds,
                onSelectionChange: (_rows, ids) => setSelectedIds(ids),
              },
            })}
          />
        </>
      );
    }
    render(<App />);
    toggle("A");
    tick("Bravo");
    toggle("A");
    toggle("C");
    tick("Foxtrot");
    expect(screen.getByRole("status")).toHaveTextContent(/^1,2,4$/);
  });

  it("keeps a row on another page of a client-paged list", () => {
    const { reported } = setup({ grouping: null, pageSize: 2 });
    tick("Alpha");
    fireEvent.click(
      screen.getByRole("button", { name: "pagination.nextPage" })
    );
    tick("Charlie");
    expect(reported()).toEqual(both("1", "3"));
  });

  it("keeps a row that a search hides", () => {
    const { reported } = setup({
      grouping: null,
      selection: { defaultSelectedIds: ["1", "4", "6"] },
    });
    search("echo");
    tick("Echo");
    expect(reported()).toEqual(both("1", "4", "5", "6"));
  });

  it("gives the ids of rows that a server-paged list no longer has", () => {
    const options: Options = { grouping: null, rowCount: 6, pageSize: 3 };
    const { reported, update } = setup(options, data.slice(0, 3));
    tick("Bravo");
    update(options, data.slice(3));
    tick("Echo");
    expect(reported()).toEqual([["5"], ["2", "5"]]);
  });

  it("gives the rows in data order", () => {
    const { onSelectionChange } = setup({ grouping: null });
    tick("Echo");
    tick("Bravo");
    expect(onSelectionChange).toHaveBeenLastCalledWith(
      [data[1], data[4]],
      ["2", "5"]
    );
  });
});

describe("select all", () => {
  it("takes the rows of folded groups, each once, and no header", () => {
    const { reported, onSelectionChange } = setup();
    expect(selectAll()).toBeEnabled();
    fireEvent.click(selectAll());
    expect(reported()).toEqual(both(...all));
    expect(onSelectionChange).toHaveBeenCalledTimes(1);
    expect(selectAll()).toBeChecked();
    fireEvent.click(selectAll());
    expect(reported()).toEqual(both());
  });

  it("reports no row twice with every group open", () => {
    const { reported } = setup({ grouping: { ...folded, expanded: true } });
    fireEvent.click(selectAll());
    expect(reported()).toEqual(both(...all));
  });

  it("reads partly checked from a row in a folded group", () => {
    setup({ selection: { defaultSelectedIds: ["4"] } });
    expect(selectAll()).toBePartiallyChecked();
  });

  it("changes only the rows that match during a search", () => {
    const { reported } = setup({
      selection: { defaultSelectedIds: ["1", "5"] },
    });
    search("echo");
    expect(selectAll()).toBeChecked();
    fireEvent.click(selectAll());
    expect(reported()).toEqual(both("1"));
  });

  it.each([
    ["with groups", folded],
    ["without groups", null],
  ])("leaves a locked row's tick alone %s", (_label, grouping) => {
    const { reported } = setup({
      grouping,
      selection: {
        defaultSelectedIds: ["1"],
        rowSelectable: (row) => row.id !== "1",
      },
    });
    fireEvent.click(selectAll());
    expect(reported()).toEqual(both(...all));
    fireEvent.click(selectAll());
    expect(reported()).toEqual(both("1"));
  });

  it("is off when no row can be selected", () => {
    setup({ selection: { rowSelectable: () => false } });
    expect(selectAll()).toBeDisabled();
  });

  it("is left out with selectAll: false", () => {
    const { update } = setup({
      grouping: null,
      selection: { selectAll: false },
    });
    expect(
      screen.queryByRole("checkbox", { name: "column.selectAll" })
    ).toBeNull();
    expect(box("Alpha")).toBeInTheDocument();
    update({ grouping: null });
    expect(selectAll()).toBeInTheDocument();
  });
});

describe("the counts", () => {
  it("counts rows in the total, whatever is open", () => {
    setup();
    expect(total()).toBe("pagination.totalItems: 6");
    toggle("A");
    expect(total()).toBe("pagination.totalItems: 6");
    toggle("B");
    toggle("C");
    expect(total()).toBe("pagination.totalItems: 6");
  });

  it("counts the rows below a nested group in its header", () => {
    const groupFallbackRenderer = jest.fn(() => null);
    const grouping = { enabled: true, groupBy: ["kind", "shelf"] };
    const { update } = setup({ grouping });
    expect(lines()).toEqual(["A (3)", "B (2)", "C (1)"]);
    update({ grouping: { ...grouping, groupFallbackRenderer } });
    expect(groupFallbackRenderer).toHaveBeenCalledWith(
      expect.objectContaining({
        groupValue: "A",
        subRows: data.slice(0, 3),
        subRowCount: 3,
      })
    );
    const renderGroupLabel = jest.fn(() => null);
    update({ grouping: { ...grouping, renderGroupLabel } });
    expect(renderGroupLabel).toHaveBeenCalledWith(
      expect.objectContaining({
        groupValue: "A",
        subRows: data.slice(0, 3),
        subRowCount: 3,
        depth: 0,
      })
    );
  });

  it("counts the rows a search finds", () => {
    setup({ enablePagination: false });
    search("a"); // Alpha, Bravo, Charlie, Delta and the rows of kind A
    expect(total()).toBe("pagination.totalItems: 4 pagination.of 6");
  });

  it("takes the total of a server-paged list from rowCount", () => {
    setup({ rowCount: 48 });
    expect(total()).toBe("pagination.totalItems: 48");
  });

  it("keeps the footer's count after one row of all is unticked", () => {
    setup();
    fireEvent.click(selectAll());
    expect(footerCount()).toMatch(/^6 .* 6 /);
    toggle("C");
    tick("Foxtrot");
    expect(footerCount()).toMatch(/^5 .* 6 /);
  });

  it("keeps the footer's count with more ids selected than rows on the page", () => {
    setup(
      {
        grouping: null,
        rowCount: 6,
        pageSize: 2,
        selection: { selectedIds: ["1", "3", "4"] },
      },
      data.slice(0, 2)
    );
    expect(footerCount()).toMatch(/^1 .* 2 /);
  });

  it("shows no footer count on an empty list", () => {
    setup({ selection: { selectedIds: ["1"] } }, []);
    expect(footerCount()).toBeUndefined();
  });

  it("shows no footer count without a selection", () => {
    setup();
    expect(footerCount()).toBeUndefined();
  });

  it.each([true, false])(
    "hides the total with enableRowCount: false (pagination %s)",
    (enablePagination) => {
      setup({ enablePagination, enableRowCount: false });
      expect(screen.queryByTestId("row-count-summary")).toBeNull();
    }
  );
});

describe("a grid without grouping", () => {
  it.each<[string, Options["urlState"]]>([
    ["the default urlState", undefined],
    ["a prefix", { prefix: "a" }],
    ['urlState: "none"', "none"],
  ])("keeps its page while its rows are gone, with %s", async (_, urlState) => {
    const onPaginationChange = jest.fn();
    const options: Options = {
      grouping: null,
      pageSize: 2,
      emptyComponent: <p>No rows</p>,
      onPaginationChange,
      urlState,
    };
    if (typeof urlState === "object") setSearchParams("a.skipCount=2");
    const { update } = setup(options);
    if (typeof urlState !== "object") {
      fireEvent.click(
        screen.getByRole("button", { name: "pagination.nextPage" })
      );
    }
    expect(names()).toEqual(["Charlie", "Delta"]);
    onPaginationChange.mockClear();
    update(options, []);
    await act(async () => undefined);
    expect(screen.getByText("No rows")).toBeVisible();
    update(options, data);
    await act(async () => undefined);
    expect(names()).toEqual(["Charlie", "Delta"]);
    expect(onPaginationChange).not.toHaveBeenCalled();
  });
});

describe("a search", () => {
  it("opens the groups that hold a match, and folds them again when cleared", () => {
    setup();
    toggle("C");
    search("echo");
    expect(lines()).toEqual(["B (1)", expect.stringContaining("Echo")]);
    expect(names()).toEqual(["Echo"]);
    search("");
    expect(names()).toEqual(["Foxtrot"]);
  });

  it("lets a group be folded until the text changes", () => {
    setup();
    search("a");
    expect(names()).toEqual(["Alpha", "Bravo", "Charlie", "Delta"]);
    toggle("A");
    expect(names()).toEqual(["Delta"]);
    toggle("A");
    toggle("B");
    expect(names()).toEqual(["Alpha", "Bravo", "Charlie"]);
    search("el");
    expect(names()).toEqual(["Delta"]);
  });

  it("opens a group again when the same text is searched again", () => {
    setup();
    search("a");
    toggle("A");
    expect(names()).not.toContain("Alpha");
    search("");
    search("a");
    expect(names()).toContain("Alpha");
    toggle("A");
    search("al");
    search("a");
    expect(names()).toContain("Alpha");
  });

  it("leaves rows without a group hidden with hideNullGroups", () => {
    const loose = { ...item("7", "Echo loose", "A"), kind: null as never };
    setup({ grouping: { ...folded, hideNullGroups: true } }, [...data, loose]);
    search("echo");
    expect(names()).toEqual(["Echo"]);
    expect(screen.queryByText("Echo loose")).toBeNull();
  });

  it("opens nothing when the local search filters nothing (manualFiltering)", () => {
    setup({ manualFiltering: true });
    search("echo");
    expect(names()).toEqual([]);
  });

  it("does not fold the other groups of a list that started open", () => {
    setup({ grouping: { ...folded, expanded: true } });
    search("echo");
    toggle("B");
    expect(names()).toEqual([]);
    search("");
    expect(names()).toEqual(data.map((row) => row.name));
  });

  it("opens every level of nested groups", () => {
    setup({ grouping: { enabled: true, groupBy: ["kind", "shelf"] } });
    search("echo");
    expect(lines()).toEqual([
      "B (1)",
      "y (1)",
      expect.stringContaining("Echo"),
    ]);
  });

  it("leaves the rows' own details closed", () => {
    setup({
      expansion: {
        enabled: true,
        renderContent: (row) => <p>Details of {row.name}</p>,
      },
    });
    search("echo");
    expect(names()).toEqual(["Echo"]);
    expect(screen.queryByText("Details of Echo")).toBeNull();
  });

  it("keeps a row's details open, and a fold beside them, when the text goes", () => {
    const onExpandedChange = jest.fn();
    setup({
      grouping: { ...folded, onExpandedChange },
      expansion: {
        enabled: true,
        expanderColumns: ["name"],
        renderContent: (row) => <p>Details of {row.name}</p>,
      },
    });
    const openDetails = (name: string) =>
      fireEvent.click(screen.getByText(name).closest(".expander")!);
    search("a");
    toggle("B");
    openDetails("Alpha");
    expect(screen.getByText("Details of Alpha")).toBeVisible();
    expect(names()).not.toContain("Delta");
    expect(onExpandedChange.mock.calls).toEqual([[{ "1": true }]]);
    search("al");
    expect(screen.getByText("Details of Alpha")).toBeVisible();
    search("");
    toggle("A");
    expect(screen.getByText("Details of Alpha")).toBeVisible();
  });

  describe("on the server", () => {
    const nameFilter = {
      key: "name",
      type: "string",
      label: "Name",
      placeholder: "Type a name",
      searchBox: true,
    } as ServerFilterConfig;
    const found = [data[4]!];

    it.each([
      ["the default mode", undefined, "name=echo"],
      ["a prefix", { prefix: "p" }, "p.name=echo"],
    ])("opens the groups once its rows are in, with %s", (_l, urlState, qs) => {
      const options: Options = {
        rowCount: 6,
        serverFilters: [nameFilter],
        urlState,
      };
      const { update } = setup(options);
      expect(names()).toEqual([]);
      setSearchParams(qs);
      update(options, found);
      expect(names()).toEqual(["Echo"]);
      toggle("B");
      expect(names()).toEqual([]);
      setSearchParams("");
      update(options, data);
      expect(names()).toEqual([]);
      expect(navigateMock).not.toHaveBeenCalled();
    });

    it("keeps the grid when grouping is turned on later", () => {
      const options: Options = { rowCount: 6, serverFilters: [nameFilter] };
      const { update } = setup({ ...options, grouping: null });
      const table = screen.getByRole("table");
      update(options);
      expect(screen.getByRole("table")).toBe(table);
    });

    it.each<[string, Options, Options]>([
      [
        "comes late",
        { serverFilters: undefined },
        { serverFilters: [nameFilter] },
      ],
      [
        "goes away",
        { serverFilters: [nameFilter] },
        { serverFilters: [{ ...nameFilter, when: false }] },
      ],
      [
        "is switched off",
        { serverFilters: [nameFilter] },
        { serverFilters: [nameFilter], enableSearch: false },
      ],
    ])("keeps ticks and open groups when the box %s", (_, before, after) => {
      const { update } = setup({ rowCount: 6, ...before });
      const table = screen.getByRole("table");
      toggle("A");
      tick("Alpha");
      update({ rowCount: 6, ...after });
      expect(screen.getByRole("table")).toBe(table);
      expect(box("Alpha")).toBeChecked();
      expect(names()).toEqual(["Alpha", "Bravo", "Charlie"]);
    });

    it.each<[string, Options["urlState"]]>([
      ["the default urlState", undefined],
      ["a prefix", { prefix: "a" }],
    ])("waits for the rows while loading, with %s", (_, urlState) => {
      const options: Options = {
        rowCount: 6,
        serverFilters: [nameFilter],
        urlState,
      };
      const key = typeof urlState === "object" ? "a.name" : "name";
      const { update } = setup(options);
      setSearchParams(`${key}=echo`);
      update({ ...options, loading: true });
      expect(names()).toEqual([]);
      update(options, found);
      expect(names()).toEqual(["Echo"]);
      setSearchParams("");
      update({ ...options, loading: true }, found);
      expect(names()).toEqual(["Echo"]);
      update(options, data);
      expect(names()).toEqual([]);
    });

    it("ends a fold on a search that finds nothing, with emptyComponent", () => {
      const options: Options = {
        rowCount: 6,
        serverFilters: [nameFilter],
        emptyComponent: <p>Nothing found</p>,
      };
      const { update } = setup(options);
      const land = (text: string, rows: Item[]) => {
        setSearchParams(`name=${text}`);
        update(options, rows);
      };
      land("e", [data[2]!, data[4]!]);
      toggle("B");
      expect(names()).toEqual(["Charlie"]);
      land("ex", []);
      expect(screen.getByText("Nothing found")).toBeVisible();
      land("e", [data[2]!, data[4]!]);
      expect(names()).toEqual(["Charlie", "Echo"]);
    });

    it("keeps a fold on the next page, also beside a row's open details", () => {
      const options: Options = {
        rowCount: 4,
        pageSize: 2,
        serverFilters: [nameFilter],
        expansion: {
          enabled: true,
          expanderColumns: ["name"],
          renderContent: (row) => <p>Details of {row.name}</p>,
        },
      };
      setSearchParams("name=e");
      const { update } = setup(options, [data[2]!, data[3]!]);
      fireEvent.click(screen.getByText("Charlie").closest(".expander")!);
      toggle("B");
      expect(names()).toEqual(["Charlie"]);
      update(options, [data[4]!, data[5]!]);
      expect(names()).toEqual(["Foxtrot"]);
    });

    it('waits for the rows while loading, with urlState: "none"', () => {
      function App() {
        const [rows, setRows] = useState(data);
        const [loading, setLoading] = useState(false);
        const arrive = () => {
          setRows(rows === data ? found : data);
          setLoading(false);
        };
        return (
          <>
            <button onClick={arrive}>Rows arrive</button>
            <MasterDataGrid
              data={rows}
              config={configOf({
                rowCount: 6,
                serverFilters: [nameFilter],
                urlState: "none",
                loading,
                onServerFiltersChange: () => setLoading(true),
              })}
            />
          </>
        );
      }
      render(<App />);
      const arrive = () => fireEvent.click(screen.getByText("Rows arrive"));
      search("echo", "Type a name");
      expect(names()).toEqual([]);
      arrive();
      expect(names()).toEqual(["Echo"]);
      search("", "Type a name");
      expect(names()).toEqual(["Echo"]);
      arrive();
      expect(names()).toEqual([]);
    });

    it('opens the groups with urlState: "none"', () => {
      const options: Options = {
        rowCount: 6,
        serverFilters: [nameFilter],
        urlState: "none",
      };
      const { update } = setup(options);
      search("echo", "Type a name");
      update(options, found);
      expect(names()).toEqual(["Echo"]);
    });
  });
});

describe("groups opened by the app (grouping.onExpandedChange)", () => {
  function App({ onChange }: { onChange?: (next: unknown) => void }) {
    const [expanded, setExpanded] = useState<GroupingConfig["expanded"]>({});
    return (
      <>
        <button onClick={() => setExpanded(true)}>Open all</button>
        <button onClick={() => setExpanded({})}>Fold all</button>
        <MasterDataGrid
          data={data}
          config={configOf({
            grouping: {
              ...folded,
              expanded,
              onExpandedChange: (next) => {
                onChange?.(next);
                setExpanded(next);
              },
            },
          })}
        />
      </>
    );
  }
  const press = (name: string) =>
    fireEvent.click(screen.getByRole("button", { name }));

  it("follows grouping.expanded and reports a click", () => {
    const onChange = jest.fn();
    render(<App onChange={onChange} />);
    expect(names()).toEqual([]);
    press("Open all");
    expect(names()).toHaveLength(6);
    press("Fold all");
    toggle("B");
    expect(onChange).toHaveBeenLastCalledWith({ "kind:B": true });
    expect(names()).toEqual(["Delta", "Echo"]);
  });

  it("does not move until the app does", () => {
    const onExpandedChange = jest.fn();
    setup({ grouping: { ...folded, expanded: {}, onExpandedChange } });
    toggle("B");
    expect(onExpandedChange).toHaveBeenCalledTimes(1);
    expect(names()).toEqual([]);
  });

  it("keeps what a search opens to itself", () => {
    const onChange = jest.fn();
    render(<App onChange={onChange} />);
    search("a");
    toggle("A");
    expect(names()).toEqual(["Delta"]);
    expect(onChange).not.toHaveBeenCalled();
    press("Open all");
    expect(names()).toEqual(["Alpha", "Bravo", "Charlie", "Delta"]);
  });

  it("only listens without grouping.expanded", () => {
    const onExpandedChange = jest.fn();
    setup({ grouping: { ...folded, onExpandedChange } });
    toggle("A");
    expect(names()).toEqual(["Alpha", "Bravo", "Charlie"]);
    expect(onExpandedChange.mock.calls).toEqual([[{ "kind:A": true }]]);
  });

  it("reads grouping.expanded once without the callback", () => {
    const { update } = setup();
    update({ grouping: { ...folded, expanded: true } });
    expect(names()).toEqual([]);
  });
});

describe("the group checkbox (selection.groupCheckbox)", () => {
  const groupCheckbox = true;

  it("is not there by default", () => {
    setup();
    expect(within(group("A")).queryByRole("checkbox")).toBeNull();
  });

  it("ticks only the rows of its group, and leaves the group folded", () => {
    const { reported } = setup({
      selection: { groupCheckbox, defaultSelectedIds: ["2", "4"] },
    });
    expect(groupBox("A")).toBePartiallyChecked();
    expect(groupBox("C")).not.toBeChecked();
    fireEvent.click(groupBox("A"));
    expect(reported()).toEqual(both("1", "2", "3", "4"));
    expect(groupBox("A")).toBeChecked();
    expect(names()).toEqual([]);
    fireEvent.click(groupBox("A"));
    expect(reported()).toEqual(both("4"));
  });

  it("changes only the rows a search shows", () => {
    const { reported } = setup({
      selection: { groupCheckbox, defaultSelectedIds: ["1"] },
    });
    search("bravo");
    fireEvent.click(groupBox("A"));
    expect(reported()).toEqual(both("1", "2"));
    fireEvent.click(groupBox("A"));
    expect(reported()).toEqual(both("1"));
  });

  it("passes over locked rows, and is off when all are", () => {
    const { reported } = setup({
      selection: {
        groupCheckbox,
        defaultSelectedIds: ["1"],
        rowSelectable: (row) => row.id !== "1" && row.kind !== "C",
      },
    });
    expect(groupBox("C")).toBeDisabled();
    fireEvent.click(groupBox("A"));
    expect(reported()).toEqual(both("1", "2", "3"));
    fireEvent.click(groupBox("A"));
    expect(reported()).toEqual(both("1"));
  });

  it("covers every row below a nested group", () => {
    const { reported } = setup({
      grouping: { enabled: true, groupBy: ["kind", "shelf"] },
      selection: { groupCheckbox },
    });
    fireEvent.click(groupBox("A"));
    expect(reported()).toEqual(both("1", "2", "3"));
    toggle("A");
    fireEvent.click(groupBox("y"));
    expect(reported()).toEqual(both("1", "2"));
    expect(groupBox("A")).toBePartiallyChecked();
  });

  it("stands before a custom group header", () => {
    const { reported } = setup({
      grouping: {
        ...folded,
        groupFallbackRenderer: ({ groupValue }) => <em>Group {groupValue}</em>,
      },
      selection: { groupCheckbox },
    });
    expect(screen.getByText("Group B")).toBeInTheDocument();
    fireEvent.click(groupBox("B"));
    expect(reported()).toEqual(both("4", "5"));
  });

  it("is named by the app's text, and by the group's label", () => {
    setup(
      {
        t: { ...testResources, "column.selectGroup": "Pick all of {group}" },
        grouping: { ...folded, groupLabelField: "name", groupBy: ["shelf"] },
        selection: { groupCheckbox },
      },
      [item("x", "Top $& shelf", "A", ""), item("1", "Alpha", "A", "x")]
    );
    expect(
      screen.getByRole("checkbox", { name: "Pick all of Top $& shelf" })
    ).toBeInTheDocument();
    // The group without a value is named by `table.noGroupValue`.
    expect(
      screen.getByRole("checkbox", { name: "Pick all of No value" })
    ).toBeInTheDocument();
  });

  it("is left out of a grid that selects one row", () => {
    setup({ selection: { groupCheckbox, mode: "single" } });
    expect(within(group("A")).queryByRole("checkbox")).toBeNull();
  });
});
