// Import the helper FIRST: its jest.mock calls must register before the grid loads.
import { setupGridMocks, testResources } from "./helpers/grid-test-setup";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "../components/sheet";
import { MasterDataGrid, RowLink } from "../custom/master-data-grid";
import type {
  ColumnConfig,
  MasterDataGridConfig,
  RowAction,
} from "../custom/master-data-grid";

/**
 * An app that writes `rowActions`, `customRenderers` or `columns` inline, or
 * gets new `localization` and texts from a refreshed server page, hands the
 * grid the same content in new objects. The elements on the page must stay the
 * same ones: a replaced one loses the focus, an open menu and an open dialog.
 */

// Virtual mode needs layout, which jsdom lacks. Render every row.
jest.mock("@tanstack/react-virtual", () => ({
  ...jest.requireActual("@tanstack/react-virtual"),
  useVirtualizer: ({ count }: { count: number }) => ({
    getVirtualItems: () =>
      Array.from({ length: count }, (_, i) => ({
        index: i,
        start: i * 53,
        end: (i + 1) * 53,
        key: i,
      })),
    getTotalSize: () => count * 53,
  }),
}));

setupGridMocks();
// The window of `windowedRows` scrolls the page, which jsdom can't.
beforeAll(() => {
  window.scrollTo = jest.fn();
});

interface Item {
  id: string;
  name: string;
  status: string;
  team: string;
  parts?: Item[];
}
type Config = MasterDataGridConfig<Item>;

const makeRows = (): Item[] => [
  { id: "a", name: "Alpha", status: "open", team: "north" },
  { id: "b", name: "Beta", status: "done", team: "north" },
];
const data = makeRows();

// Each call makes new objects and functions with the same content, as a render
// of an app does.
const make = {
  schema: () => ({
    type: "object",
    properties: {
      name: { type: "string" },
      status: { type: "string" },
      team: { type: "string" },
    },
  }),
  columns: (): ColumnConfig<Item>[] => [
    {
      id: "custom",
      header: "Custom",
      cell: ({ row }) => <a href={`#${row.original.id}`}>open</a>,
      footer: () => <b>total</b>,
    },
  ],
  customRenderers: (): Config["customRenderers"] => ({
    status: ({ value }) => <i>{String(value)}</i>,
  }),
  rowActions: (): RowAction<Item>[] => [
    { id: "ping", label: "Ping", onClick: () => {} },
    { id: "own", render: () => <button type="button">Own</button> },
    {
      id: "details",
      type: "dialog",
      label: "Details",
      title: "Details",
      children: ({ row }) => <input aria-label={`Note on ${row.name}`} />,
    },
  ],
  localization: () => ({ locale: "en-US", timeZone: "UTC", lang: "en" }),
  t: () => ({ ...testResources }),
  dateOptions: (): Config["dateOptions"] => ({ day: "2-digit" }),
  cellClassName: () => () => "cell",
  rowLabel: () => (item: Item) => `Select ${item.name}`,
  expansion: (): Config["expansion"] => ({
    enabled: true,
    expanderColumns: ["team"],
  }),
  columnOrder: (): Config["columnOrder"] => ["name", "status"],
  columnVisibility: (): Config["columnVisibility"] => ({
    mode: "hide",
    columns: ["id"],
  }),
  schemaColumns: (): Config["schemaColumns"] => ({
    mode: "exclude",
    columns: ["id"],
  }),
  groupBy: () => [] as string[],
};
type Input = keyof typeof make;
type Inputs = { [K in Input]: ReturnType<(typeof make)[K]> };

const inputs = () =>
  Object.fromEntries(
    Object.entries(make).map(([key, build]) => [key, build()])
  ) as Inputs;

const getRowId = (item: Item) => item.id;
const configOf = (
  { rowLabel, groupBy, ...rest }: Inputs,
  extra: Partial<Config> = {}
) =>
  ({
    ...rest,
    getRowId,
    enablePagination: false,
    rowActionsDisplay: "inline",
    selection: { enabled: true, rowLabel },
    grouping: { groupBy },
    editing: { enabled: true, mode: "row" },
    ...extra,
  }) as Config;

const rowOf = (name: string) => screen.getByText(name).closest("tr")!;
const inRow = (name: string) => within(rowOf(name));
const thead = () => within(document.querySelector("thead")!);

/** One element of each part of the grid that TanStack renders from a column. */
const parts = () => ({
  "schema cell": screen.getByText("Alpha"),
  "customRenderers cell": inRow("Alpha").getByText("open", { selector: "i" }),
  "custom column cell": inRow("Alpha").getByRole("link"),
  "expander cell": rowOf("Alpha").querySelector(".expander")!,
  "select checkbox": inRow("Alpha").getByRole("checkbox"),
  "inline action": inRow("Alpha").getByRole("button", { name: "Ping" }),
  "inline `render` action": inRow("Alpha").getByRole("button", {
    name: "Own",
  }),
  "inline dialog action": inRow("Alpha").getByRole("button", {
    name: "Details",
  }),
  "edit action": inRow("Alpha").getByRole("button", { name: "column.edit" }),
  "header menu": thead().getByRole("button", { name: "name" }),
  "header select-all": thead().getByRole("checkbox"),
  footer: screen.getByText("total"),
});

/** The parts whose element is not the one it was before `change` ran. */
const replacedBy = (change: () => void) => {
  const before = parts();
  change();
  const after = parts();
  return (Object.keys(before) as (keyof typeof before)[]).filter(
    (part) => before[part] !== after[part]
  );
};

/** Mounts the grid; `refresh` hands it the given inputs again as new objects. */
const mount = (extra: Partial<Config> = {}, rows = data) => {
  let current = inputs();
  let shown = rows;
  const view = render(
    <MasterDataGrid<Item> data={shown} config={configOf(current, extra)} />
  );
  return {
    /** `"data"` hands it the same rows as new objects, as a reload does. */
    refresh: (...keys: (Input | "data")[]) => {
      const next = inputs();
      if (keys.includes("data")) shown = structuredClone(shown);
      current = {
        ...current,
        ...Object.fromEntries(
          keys.flatMap((key) => (key === "data" ? [] : [[key, next[key]]]))
        ),
      };
      view.rerender(
        <MasterDataGrid<Item> data={shown} config={configOf(current, extra)} />
      );
    },
  };
};
const ALL = Object.keys(make) as Input[];

describe("the same content in new objects replaces no element", () => {
  it.each(ALL)("a new `%s`", (input) => {
    const { refresh } = mount();
    expect(replacedBy(() => refresh(input))).toEqual([]);
  });

  it.each<[string, Partial<Config>]>([
    ["memoizeRows", { memoizeRows: true }],
    ["windowedRows", { windowedRows: {} }],
    ["virtualization", { virtualization: { enabled: true } }],
    ["responsive actions", { rowActionsDisplay: "responsive" }],
  ])("everything new, rows too, with %s", (_mode, extra) => {
    const { refresh } = mount(extra);
    expect(replacedBy(() => refresh(...ALL, "data"))).toEqual([]);
  });

  it("everything new, in a row under a group header", async () => {
    const { refresh } = mount({
      grouping: { enabled: true, groupBy: ["team"] },
      expansion: undefined,
      editing: undefined,
    });
    await userEvent.click(screen.getByRole("button", { name: /north/ }));
    const link = inRow("Alpha").getByRole("link");
    refresh("columns", "rowActions", "customRenderers", "localization", "t");
    expect(inRow("Alpha").getByRole("link")).toBe(link);
  });

  it("everything new, in a tree row and its child", async () => {
    const child: Item = { id: "c", name: "Child", status: "open", team: "x" };
    const { refresh } = mount(
      {
        expansion: undefined,
        subRows: {
          getSubRows: (item: Item) => item.parts,
          expanderColumn: "name",
        },
      } as Partial<Config>,
      [{ ...data[0]!, parts: [child] }]
    );
    const toggle = inRow("Alpha").getByRole("button", { name: "Expand row" });
    await userEvent.click(toggle);
    const link = inRow("Child").getByRole("link");
    refresh("columns", "rowActions", "customRenderers", "localization", "t");
    // The toggle is drawn by the grid around the cell, so it stayed before too.
    expect(inRow("Alpha").getByRole("button", { name: "Collapse row" })).toBe(
      toggle
    );
    expect(inRow("Child").getByRole("link")).toBe(link);
  });
});

describe("what the user is doing goes on", () => {
  it.each<Input>(["rowActions", "customRenderers", "localization", "t"])(
    "a row's focused control keeps the focus after a new `%s`",
    (input) => {
      const { refresh } = mount();
      const ping = inRow("Alpha").getByRole("button", { name: "Ping" });
      act(() => ping.focus());
      refresh(input);
      expect(inRow("Alpha").getByRole("button", { name: "Ping" })).toBe(ping);
      expect(document.activeElement).toBe(ping);
    }
  );

  it.each(["Ping", "Own"])("an open row menu stays open, on `%s`", async (name) => {
    const user = userEvent.setup();
    const { refresh } = mount({ rowActionsDisplay: "dropdown" });
    inRow("Alpha").getByRole("button", { name: "column.openMenu" }).focus();
    await user.keyboard("{Enter}");
    const item = await screen.findByRole("menuitem", { name });
    if (name === "Own") await user.keyboard("{ArrowDown}");
    await waitFor(() => expect(item).toHaveFocus());
    refresh("rowActions", "data");
    expect(screen.queryByRole("menuitem", { name })).toBe(item);
    expect(item).toHaveFocus();
  });

  it.each(["inline", "dropdown"] as const)(
    "an open row dialog keeps what was typed (%s)",
    async (rowActionsDisplay) => {
      const user = userEvent.setup();
      const { refresh } = mount({ rowActionsDisplay });
      if (rowActionsDisplay === "dropdown") {
        await user.click(
          inRow("Alpha").getByRole("button", { name: "column.openMenu" })
        );
        await user.click(
          await screen.findByRole("menuitem", { name: "Details" })
        );
      } else {
        await user.click(
          inRow("Alpha").getByRole("button", { name: "Details" })
        );
      }
      const note = await screen.findByRole("textbox", {
        name: "Note on Alpha",
      });
      await user.type(note, "half a sen");
      refresh("rowActions", "data");
      expect(screen.queryByRole("textbox", { name: "Note on Alpha" })).toBe(
        note
      );
      expect(note).toHaveValue("half a sen");
    }
  );

  it("an open column menu keeps the filter text typed in it", async () => {
    const user = userEvent.setup();
    const { refresh } = mount();
    await user.click(thead().getByRole("button", { name: "name" }));
    const filter = within(await screen.findByRole("menu")).getByRole("textbox");
    fireEvent.change(filter, { target: { value: "al" } });
    refresh("t");
    expect(within(screen.getByRole("menu")).getByRole("textbox")).toBe(filter);
    expect(filter).toHaveValue("al");
  });

  it.each([false, true])(
    "the focus returns to the link that opened a drawer, after the list was refreshed (memoizeRows: %s)",
    async (memoizeRows) => {
      const user = userEvent.setup();
      let refresh = () => {};
      function Page() {
        const [open, setOpen] = useState(false);
        const [, setCount] = useState(0);
        refresh = () => setCount((count) => count + 1);
        return (
          <>
            <MasterDataGrid<Item>
              data={makeRows()}
              config={configOf(inputs(), {
                memoizeRows,
                customRenderers: {
                  name: ({ row }) => (
                    <RowLink
                      label={row.original.name}
                      onClick={() => setOpen(true)}
                    />
                  ),
                },
              })}
            />
            <Sheet open={open} onOpenChange={setOpen}>
              <SheetContent>
                <SheetTitle>Drawer</SheetTitle>
                <SheetDescription>One item</SheetDescription>
              </SheetContent>
            </Sheet>
          </>
        );
      }
      render(<Page />);
      const link = screen.getByRole("button", { name: "Alpha" });
      act(() => link.focus());
      await user.keyboard("{Enter}");
      await screen.findByRole("dialog");
      act(() => refresh());
      await user.keyboard("{Escape}");
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      expect(screen.getByRole("button", { name: "Alpha" })).toBe(link);
      await waitFor(() => expect(link).toHaveFocus());
    }
  );
});

/**
 * Without `getRowId` a row is known by its position only, and a refresh can put
 * another record there. What the user opened for one record must not act on it.
 */
describe("an open menu or dialog stays with its record", () => {
  const [alpha, beta] = makeRows() as [Item, Item];
  const zeta: Item = { id: "z", name: "Zeta", status: "open", team: "north" };
  const deleted = jest.fn();
  const pinged = jest.fn();
  beforeEach(() => {
    deleted.mockClear();
    pinged.mockClear();
  });

  function Confirm({ name }: { name: string }) {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button type="button" onClick={() => setOpen(true)}>
          Remove
        </button>
        {open && <p>{`Remove ${name}?`}</p>}
      </>
    );
  }
  const setup = (withId: boolean, display: "inline" | "dropdown") => {
    const config = () =>
      ({
        ...configOf(inputs(), {
          rowActionsDisplay: display,
          rowActions: [
            { id: "ping", label: "Ping", onClick: (row) => pinged(row.id) },
            {
              id: "delete",
              type: "dialog",
              label: "Delete",
              title: (row) => `About ${row.name}`,
              children: ({ row, close }) => (
                <button
                  type="button"
                  onClick={() => {
                    deleted(row.id);
                    close();
                  }}
                >{`Delete ${row.name}`}</button>
              ),
            },
            { id: "own", render: (row) => <Confirm name={row.name} /> },
          ],
        }),
        getRowId: withId ? getRowId : undefined,
      }) as Config;
    const view = render(
      <MasterDataGrid<Item> data={[alpha, beta]} config={config()} />
    );
    return (rows: Item[]) =>
      view.rerender(
        <MasterDataGrid<Item>
          data={structuredClone(rows)}
          config={config()}
        />
      );
  };
  const openMenu = (name: string) =>
    userEvent.click(
      inRow(name).getByRole("button", { name: "column.openMenu" })
    );
  const openDialog = async (name: string, display: "inline" | "dropdown") => {
    if (display === "inline") {
      await userEvent.click(
        inRow(name).getByRole("button", { name: "Delete" })
      );
    } else {
      await openMenu(name);
      await userEvent.click(
        await screen.findByRole("menuitem", { name: "Delete" })
      );
    }
    await screen.findByRole("dialog", { name: `About ${name}` });
  };

  const cases = [
    [true, "inline"],
    [true, "dropdown"],
    [false, "inline"],
    [false, "dropdown"],
  ] as const;

  it.each(cases)(
    "a dialog, when a row arrives on top (getRowId: %s, %s)",
    async (withId, display) => {
      const refresh = setup(withId, display);
      await openDialog("Alpha", display);
      refresh([zeta, alpha, beta]);
      screen.getByRole("dialog", { name: "About Alpha" });
      await userEvent.click(
        screen.getByRole("button", { name: "Delete Alpha" })
      );
      expect(deleted.mock.calls).toEqual([["a"]]);
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      if (display === "dropdown" && !withId) {
        // Its menu hung on the row that is another record now.
        await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
      }
      if (display === "dropdown" && withId) await userEvent.keyboard("{Escape}");
      // The next one is about the row it is opened from.
      await openDialog("Zeta", display);
    }
  );

  it.each(cases)(
    "a dialog, when its record changes (getRowId: %s, %s)",
    async (withId, display) => {
      const refresh = setup(withId, display);
      await openDialog("Alpha", display);
      refresh([{ ...alpha, name: "Alpha 2" }, beta]);
      screen.getByRole("dialog", {
        name: withId ? "About Alpha 2" : "About Alpha",
      });
    }
  );

  it.each(cases)(
    "a dialog, when its record leaves the page (getRowId: %s, %s)",
    async (withId, display) => {
      const refresh = setup(withId, display);
      await openDialog("Alpha", display);
      refresh([beta]);
      if (withId) {
        expect(screen.queryByRole("dialog")).toBeNull();
      } else {
        // Beta is in its place now; the dialog is still about Alpha.
        screen.getByRole("dialog", { name: "About Alpha" });
        refresh([]);
        expect(screen.queryByRole("dialog")).toBeNull();
      }
    }
  );

  it("a menu, when a row arrives on top, with getRowId: it goes on", async () => {
    const refresh = setup(true, "dropdown");
    await openMenu("Alpha");
    const item = await screen.findByRole("menuitem", { name: "Ping" });
    refresh([zeta, alpha, beta]);
    expect(screen.getByRole("menuitem", { name: "Ping" })).toBe(item);
    await userEvent.click(item);
    expect(pinged.mock.calls).toEqual([["a"]]);
  });

  it("a menu, when a row arrives on top, without getRowId: it closes", async () => {
    const refresh = setup(false, "dropdown");
    const trigger = inRow("Alpha").getByRole("button", {
      name: "column.openMenu",
    });
    await openMenu("Alpha");
    await screen.findByRole("menuitem", { name: "Ping" });
    refresh([zeta, alpha, beta]);
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(pinged).not.toHaveBeenCalled();
  });

  it("a menu without getRowId stays open while the rows are the same objects", async () => {
    const user = userEvent.setup();
    const { refresh } = mount({
      rowActionsDisplay: "dropdown",
      getRowId: undefined,
    });
    await user.click(
      inRow("Alpha").getByRole("button", { name: "column.openMenu" })
    );
    const item = await screen.findByRole("menuitem", { name: "Ping" });
    refresh(...ALL);
    expect(screen.queryByRole("menuitem", { name: "Ping" })).toBe(item);
  });

  // The app's `rowActions` stay the same here. Before, both went on: the price
  // of never acting on another record when the grid cannot tell the records.
  it.each([true, false])(
    "with stable `rowActions`, the same records reloaded (getRowId: %s)",
    async (withId) => {
      const rowActions: RowAction<Item>[] = [
        { id: "own", render: () => <button type="button">Own</button> },
      ];
      const inputsOnce = inputs();
      const grid = (display: "inline" | "dropdown") => (
        <MasterDataGrid<Item>
          data={makeRows()}
          config={
            {
              ...configOf(inputsOnce, {
                rowActions,
                rowActionsDisplay: display,
              }),
              getRowId: withId ? getRowId : undefined,
            } as Config
          }
        />
      );
      const view = render(grid("inline"));
      const own = inRow("Alpha").getByRole("button", { name: "Own" });
      act(() => own.focus());
      view.rerender(grid("inline"));
      expect(document.activeElement).toBe(withId ? own : document.body);

      view.rerender(grid("dropdown"));
      await openMenu("Alpha");
      await screen.findByRole("menu");
      view.rerender(grid("dropdown"));
      await waitFor(() =>
        expect(screen.queryAllByRole("menu")).toHaveLength(withId ? 1 : 0)
      );
    }
  );

  it.each(["inline", "dropdown"] as const)(
    "a dialog without getRowId, when the new row hides its action (%s)",
    async (display) => {
      const config = () =>
        ({
          ...configOf(inputs(), {
            rowActionsDisplay: display,
            rowActions: [
              { id: "ping", label: "Ping", onClick: () => {} },
              {
                id: "delete",
                type: "dialog",
                label: "Delete",
                title: (row) => `About ${row.name}`,
                hidden: (row) => row.name === "Zeta",
                children: () => null,
              },
            ],
          }),
          getRowId: undefined,
        }) as Config;
      const { rerender } = render(
        <MasterDataGrid<Item> data={[alpha, beta]} config={config()} />
      );
      await openDialog("Alpha", display);
      rerender(
        <MasterDataGrid<Item> data={[zeta, alpha, beta]} config={config()} />
      );
      expect(
        screen.queryAllByRole("dialog", { name: "About Alpha" })
      ).toHaveLength(display === "dropdown" ? 1 : 0);
    }
  );

  it.each(["inline", "dropdown"] as const)(
    "a second click while the dialog closes, without getRowId (%s)",
    async (display) => {
      // jsdom runs no animations. With a name for the closing one, Radix keeps
      // the content until its end, which never comes here.
      const real = window.getComputedStyle.bind(window);
      const spy = jest
        .spyOn(window, "getComputedStyle")
        .mockImplementation((element, pseudo) => {
          const style = real(element, pseudo);
          if (element.getAttribute("role") !== "dialog") return style;
          return new Proxy(style, {
            get: (target, name) => {
              if (name === "animationName") {
                return element.getAttribute("data-state") === "open"
                  ? "enter"
                  : "exit";
              }
              const value: unknown = Reflect.get(target, name, target);
              return typeof value === "function" ? value.bind(target) : value;
            },
          });
        });
      try {
        const refresh = setup(false, display);
        await openDialog("Alpha", display);
        refresh([zeta, alpha, beta]);
        const button = screen.getByRole("button", { name: "Delete Alpha" });
        fireEvent.click(button);
        const dialog = button.closest("[role=dialog]");
        if (display === "inline") {
          expect(dialog).toHaveAttribute("data-state", "closed");
          expect(button).toBeInTheDocument();
        }
        if (button.isConnected) fireEvent.click(button);
        expect(new Set(deleted.mock.calls.flat())).toEqual(new Set(["a"]));
      } finally {
        spy.mockRestore();
      }
    }
  );

  it.each([true, false])(
    "what a `render` action opened, when a row arrives on top (getRowId: %s)",
    async (withId) => {
      const refresh = setup(withId, "inline");
      await userEvent.click(
        inRow("Alpha").getByRole("button", { name: "Remove" })
      );
      screen.getByText("Remove Alpha?");
      refresh([zeta, alpha, beta]);
      expect(screen.queryByText(/^Remove .*\?$/)?.textContent).toBe(
        withId ? "Remove Alpha?" : undefined
      );
    }
  );
});

/**
 * What an app opens inside its own cell is the app's state, so the grid cannot
 * hold a row for it. Without `getRowId` such a cell mounts again exactly when
 * it did before the fix, so the cases without an id pass there too.
 */
describe("a confirm that an app's own cell opened", () => {
  const [alpha, beta] = makeRows() as [Item, Item];
  const zeta: Item = { id: "z", name: "Zeta", status: "locked", team: "north" };
  const onTop = [zeta, alpha, beta];

  function Sure({ name }: { name: string }) {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button type="button" onClick={() => setOpen(true)}>
          {`Remove ${name}`}
        </button>
        {open && <p>{`Sure about ${name}?`}</p>}
      </>
    );
  }
  const column = (id: string) => (): Partial<Config> => ({
    columns: [{ id, cell: ({ row }) => <Sure name={row.original.name} /> }],
  });
  /** The grid's options, and the ones that hold the app's own function. */
  const kinds: Record<string, [Partial<Config>, () => Partial<Config>]> = {
    "a custom column": [{}, column("custom")],
    "a schema column's `cell`": [{}, column("status")],
    "the same, in a grid with editing": [
      { editing: { enabled: true, mode: "row" } },
      column("status"),
    ],
    "an expander column's `cell`": [
      { expansion: { enabled: true, expanderColumns: ["status"] } },
      column("status"),
    ],
    "a custom renderer": [
      {},
      () => ({
        customRenderers: {
          status: ({ row }) => <Sure name={row.original.name} />,
        },
      }),
    ],
  };
  type Refresh = "inline function" | "same function, new texts" | "rows only";

  /** Opens it for Alpha, refreshes, and says for whom it is open then. */
  const askedAfter = async (
    kind: string,
    refresh: Refresh,
    rows: Item[],
    withId: boolean
  ) => {
    const [options, own] = kinds[kind]!;
    const fixed = {
      schema: make.schema(),
      localization: make.localization(),
      enablePagination: false,
      getRowId: withId ? getRowId : undefined,
      ...options,
    } as unknown as Config;
    let t = make.t();
    let app = own();
    const grid = (shown: Item[]) => (
      <MasterDataGrid<Item>
        data={shown}
        config={{ ...fixed, ...app, t } as Config}
      />
    );
    const { rerender } = render(grid([alpha, beta]));
    await userEvent.click(screen.getByRole("button", { name: "Remove Alpha" }));
    screen.getByText("Sure about Alpha?");
    if (refresh === "inline function") app = own();
    if (refresh !== "rows only") t = make.t();
    rerender(grid(rows));
    return screen.queryByText(/^Sure about/)?.textContent ?? "closed";
  };

  describe.each(Object.keys(kinds))("%s", (kind) => {
    it.each<[Refresh, string, Item[]]>([
      ["inline function", "the same rows", [alpha, beta]],
      ["inline function", "a row on top", onTop],
      ["same function, new texts", "a row on top", onTop],
      ["rows only", "a row on top", onTop],
    ])("with getRowId it stays: %s, %s", async (refresh, _rows, rows) => {
      expect(await askedAfter(kind, refresh, rows, true)).toBe(
        "Sure about Alpha?"
      );
    });

    it.each([
      ["the same rows", [alpha, beta]],
      ["a row on top", onTop],
    ])(
      "without getRowId it closes with an inline function: %s",
      async (_rows, rows) => {
        expect(await askedAfter(kind, "inline function", rows, false)).toBe(
          "closed"
        );
      }
    );

    // A function that stays the same never mounted its cell again, so there it
    // meets the other record, now as before. Only `getRowId` prevents that.
    it("without getRowId and with the same function, as before", async () => {
      const kept = ["a custom column", "a schema column's `cell`"];
      expect(
        await askedAfter(kind, "same function, new texts", onTop, false)
      ).toBe(kept.includes(kind) ? "Sure about Zeta?" : "closed");
      cleanup();
      expect(await askedAfter(kind, "rows only", onTop, false)).toBe(
        "Sure about Zeta?"
      );
    });
  });

  it.each([true, false])(
    "an open list of an editor, when a row arrives on top (getRowId: %s)",
    async (withId) => {
      const config = () =>
        ({
          localization: make.localization(),
          t: make.t(),
          enablePagination: false,
          getRowId: withId ? getRowId : undefined,
          editing: { enabled: true, mode: "cell" },
          schema: {
            type: "object",
            properties: {
              name: { type: "string", readOnly: true },
              status: { type: "string", enum: ["open", "done", "locked"] },
            },
          },
        }) as unknown as Config;
      const { rerender } = render(
        <MasterDataGrid<Item> data={[alpha, beta]} config={config()} />
      );
      const select = inRow("Alpha").getByRole("combobox");
      act(() => select.focus());
      await userEvent.keyboard("{Enter}");
      const list = await screen.findByRole("listbox");
      rerender(<MasterDataGrid<Item> data={onTop} config={config()} />);
      expect(screen.queryByRole("listbox")).toBe(withId ? list : null);
    }
  );
});

/**
 * A control that acts at once must not keep the focus while another record
 * takes its row: the next key press would act on that one. Without `getRowId`
 * it mounts again as before the fix, so those cases pass there too.
 */
describe("a key press after a row arrived on top", () => {
  const [alpha, beta] = makeRows() as [Item, Item];
  const zeta: Item = { id: "z", name: "Zeta", status: "locked", team: "north" };

  /** What the grid told the app, as `<what> <record>`. */
  let told: string[] = [];
  beforeEach(() => {
    told = [];
  });
  const actions = (): RowAction<Item>[] => [
    {
      id: "ping",
      label: "Ping",
      onClick: (row) => {
        told.push(`ping ${row.id}`);
      },
    },
  ];
  const mountGrid = (
    withId: boolean,
    extra: Partial<Config>,
    rowActions = actions
  ) => {
    const grid = (rows: Item[]) => (
      <MasterDataGrid<Item>
        data={rows}
        config={
          {
            ...configOf(inputs(), {
              columns: undefined,
              customRenderers: undefined,
              expansion: undefined,
              rowActions: rowActions(),
              ...extra,
            }),
            getRowId: withId ? getRowId : undefined,
          } as Config
        }
      />
    );
    const { rerender } = render(grid([alpha, beta]));
    return () => rerender(grid([zeta, alpha, beta]));
  };

  it.each([true, false])(
    "on an inline action (getRowId: %s)",
    async (withId) => {
      const refresh = mountGrid(withId, { editing: undefined });
      act(() => inRow("Alpha").getByRole("button", { name: "Ping" }).focus());
      refresh();
      await userEvent.keyboard("{Enter}");
      expect(told).toEqual(withId ? ["ping a"] : []);
    }
  );

  // With nothing rebuilt it never mounted again: this is so before the fix too.
  it.each([true, false])(
    "on an inline action of a config that stays the same (getRowId: %s)",
    async (withId) => {
      const config = {
        ...configOf(inputs(), { editing: undefined, rowActions: actions() }),
        getRowId: withId ? getRowId : undefined,
      } as Config;
      const { rerender } = render(
        <MasterDataGrid<Item> data={[alpha, beta]} config={config} />
      );
      act(() => inRow("Alpha").getByRole("button", { name: "Ping" }).focus());
      rerender(
        <MasterDataGrid<Item> data={[zeta, alpha, beta]} config={config} />
      );
      await userEvent.keyboard("{Enter}");
      expect(told).toEqual([withId ? "ping a" : "ping z"]);
    }
  );

  it.each([
    ["column.save", true],
    ["column.save", false],
    ["column.cancel", true],
    ["column.cancel", false],
  ] as const)(
    "on `%s` of a row being edited (getRowId: %s)",
    async (name, withId) => {
      const refresh = mountGrid(withId, {
        editing: {
          enabled: true,
          mode: "row",
          onRowSave: (row) => {
            told.push(`save ${row.id}`);
          },
        },
      });
      await userEvent.click(
        inRow("Alpha").getByRole("button", { name: "column.edit" })
      );
      const button = screen.getByRole("button", { name });
      act(() => button.focus());
      refresh();
      await userEvent.keyboard("{Enter}");
      expect(told).toEqual(
        withId && name === "column.save" ? ["save a"] : []
      );
      // Without an id the row at that position is still being edited.
      expect(screen.queryAllByRole("button", { name })).toHaveLength(
        withId ? 0 : 1
      );
    }
  );

  it.each([true, false])(
    "on the switch of a cell (getRowId: %s)",
    async (withId) => {
      const refresh = mountGrid(withId, {
        schema: {
          type: "object",
          properties: {
            name: { type: "string", readOnly: true },
            active: { type: "boolean" },
          },
        },
        editing: {
          enabled: true,
          mode: "cell",
          onDirtyChange: (ids) => told.push(`changed ${ids.join()}`),
        },
      });
      act(() => inRow("Alpha").getByRole("switch").focus());
      refresh();
      await userEvent.keyboard(" ");
      expect(told).toEqual(withId ? ["changed a"] : []);
    }
  );
});

// These pass before the fix, because everything is mounted again. They keep a
// fix from being too simple: one component per cell that calls the newest
// function would throw, or show old content.
describe("a real change still shows, and is safe", () => {
  /** Two renderers with other hooks, and a state each. */
  const plain: ColumnConfig<Item>["cell"] = function Plain({ row }) {
    const [word] = useState("plain");
    return (
      <em>
        {word} {row.original.name}
      </em>
    );
  };
  const withState: ColumnConfig<Item>["cell"] = function Counter() {
    const [count, setCount] = useState(0);
    const [unit] = useState("times");
    return (
      <button type="button" onClick={() => setCount(count + 1)}>
        {`${count} ${unit}`}
      </button>
    );
  };
  const oneItem = [data[0]!];

  it("a `cell` swapped for one with other hooks, and back", async () => {
    const config = (cell: ColumnConfig<Item>["cell"]) =>
      configOf(inputs(), { columns: [{ id: "custom", cell }] });
    const { rerender } = render(
      <MasterDataGrid<Item> data={oneItem} config={config(plain)} />
    );
    rerender(<MasterDataGrid<Item> data={oneItem} config={config(withState)} />);
    await userEvent.click(screen.getByRole("button", { name: "0 times" }));
    screen.getByRole("button", { name: "1 times" });
    rerender(<MasterDataGrid<Item> data={oneItem} config={config(plain)} />);
    screen.getByText("plain Alpha");
  });

  it("a custom renderer swapped for one with other hooks, and back", () => {
    type Renderer = NonNullable<Config["customRenderers"]>["status"];
    const text: Renderer = ({ value }) => <em>{String(value)}</em>;
    const stateful: Renderer = function Stateful({ value }) {
      const [first] = useState(value);
      return <strong>{String(first)}</strong>;
    };
    const config = (status: Renderer) =>
      configOf(inputs(), { customRenderers: { status } });
    const { rerender } = render(
      <MasterDataGrid<Item> data={oneItem} config={config(text)} />
    );
    rerender(<MasterDataGrid<Item> data={oneItem} config={config(stateful)} />);
    screen.getByText("open", { selector: "strong" });
    rerender(<MasterDataGrid<Item> data={oneItem} config={config(text)} />);
    screen.getByText("open", { selector: "em" });
  });

  it("a row action's `render` and dialog content swapped for ones with other hooks", async () => {
    const user = userEvent.setup();
    const config = (hooks: boolean) =>
      configOf(inputs(), {
        rowActions: [
          {
            id: "render",
            render: hooks
              ? () => {
                  const [label] = useState("stateful action");
                  return <button type="button">{label}</button>;
                }
              : () => <button type="button">plain action</button>,
          },
          {
            id: "details",
            type: "dialog",
            label: "Details",
            title: "Details",
            children: hooks
              ? () => {
                  const [text] = useState("stateful content");
                  return <p>{text}</p>;
                }
              : () => <p>plain content</p>,
          },
        ],
      });
    const { rerender } = render(
      <MasterDataGrid<Item> data={oneItem} config={config(false)} />
    );
    rerender(<MasterDataGrid<Item> data={oneItem} config={config(true)} />);
    screen.getByRole("button", { name: "stateful action" });
    await user.click(screen.getByRole("button", { name: "Details" }));
    await screen.findByText("stateful content");
    rerender(<MasterDataGrid<Item> data={oneItem} config={config(false)} />);
    expect(screen.queryByText("stateful action")).toBeNull();
    screen.getByText("plain action");
  });

  /** An action whose `render` uses a hook. */
  const hooked = (id: string, hidden = false): RowAction<Item> => ({
    id,
    hidden,
    render: () => {
      // eslint-disable-next-line react-hooks/rules-of-hooks
      const [word] = useState(`hooked ${id}`);
      return <b>{word}</b>;
    },
  });

  it("a `render` action with a hook that is hidden, shown and hidden again", () => {
    const config = (hidden: boolean) =>
      configOf(inputs(), {
        rowActions: [hooked("one", hidden), hooked("two")],
      });
    const { rerender } = render(
      <MasterDataGrid<Item> data={oneItem} config={config(true)} />
    );
    rerender(<MasterDataGrid<Item> data={oneItem} config={config(false)} />);
    screen.getByText("hooked one");
    screen.getByText("hooked two");
    rerender(<MasterDataGrid<Item> data={oneItem} config={config(true)} />);
    expect(screen.queryByText("hooked one")).toBeNull();
    screen.getByText("hooked two");
  });

  it("`rowActionsDisplay` going from inline to responsive, with a hook in `render`", () => {
    const config = (rowActionsDisplay: "inline" | "responsive") =>
      configOf(inputs(), { rowActionsDisplay, rowActions: [hooked("one")] });
    const { rerender } = render(
      <MasterDataGrid<Item> data={oneItem} config={config("inline")} />
    );
    rerender(
      <MasterDataGrid<Item> data={oneItem} config={config("responsive")} />
    );
    screen.getByText("hooked one");
    inRow("Alpha").getByRole("button", { name: "column.openMenu" });
  });

  it("a dialog action's new `preventClose` holds when the dialog opens next", async () => {
    const user = userEvent.setup();
    const config = (preventClose: boolean) =>
      configOf(inputs(), {
        rowActions: [
          {
            id: "details",
            type: "dialog",
            label: "Details",
            title: "Details",
            preventClose,
            children: () => <p>content</p>,
          },
        ],
      });
    const { rerender } = render(
      <MasterDataGrid<Item> data={oneItem} config={config(false)} />
    );
    rerender(<MasterDataGrid<Item> data={oneItem} config={config(true)} />);
    await user.click(screen.getByRole("button", { name: "Details" }));
    await screen.findByText("content");
    await user.keyboard("{Escape}");
    screen.getByText("content");
    // While it is open, only its own content decides (`setPreventClose`).
    rerender(<MasterDataGrid<Item> data={oneItem} config={config(false)} />);
    await user.keyboard("{Escape}");
    screen.getByText("content");
  });

  it.each([false, true])(
    "a new renderer, action, text and locale show at once (memoizeRows: %s)",
    (memoizeRows) => {
      const dated = [{ ...oneItem[0]!, team: "2026-03-04" }];
      // The renderers are written once and read `word`, so only what they
      // close over differs between the two configs.
      const config = (word: string, locale: string) =>
        configOf(inputs(), {
          memoizeRows,
          expansion: undefined,
          schema: {
            type: "object",
            properties: {
              name: { type: "string" },
              status: { type: "string" },
              team: { type: "string", format: "date" },
            },
          },
          localization: { locale, timeZone: "UTC", lang: locale.slice(0, 2) },
          dateOptions: { month: "long" },
          t: { ...testResources, "column.edit": `${word} edit` },
          customRenderers: { status: () => <i>{word} renderer</i> },
          columns: [{ id: "custom", cell: () => <i>{word} cell</i> }],
          rowActions: [
            { id: "x", label: `${word} action`, onClick: () => {} },
            { id: "y", render: () => <i>{word} render</i> },
          ],
        });
      const { rerender } = render(
        <MasterDataGrid<Item> data={dated} config={config("old", "en-US")} />
      );
      const text = () => document.querySelector("tbody")!.textContent;
      expect(text()).toContain("March");
      expect(text()).toContain("old");
      rerender(
        <MasterDataGrid<Item> data={dated} config={config("new", "de-DE")} />
      );
      for (const part of ["renderer", "cell", "action", "render", "edit"]) {
        expect(text()).toContain(`new ${part}`);
      }
      expect(text()).toContain("März");
      expect(text()).not.toContain("old");
    }
  );
});
