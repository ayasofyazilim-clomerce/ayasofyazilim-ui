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
  it("a row's focused control keeps the focus", () => {
    const { refresh } = mount();
    const ping = inRow("Alpha").getByRole("button", { name: "Ping" });
    act(() => ping.focus());
    refresh(...ALL, "data");
    expect(document.activeElement).toBe(ping);
  });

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

/** With `getRowId` a menu or dialog follows its record, wherever that goes. */
describe("with getRowId, an open menu or dialog stays with its record", () => {
  const [alpha, beta] = makeRows() as [Item, Item];
  const zeta: Item = { id: "z", name: "Zeta", status: "open", team: "north" };
  let told: string[] = [];
  beforeEach(() => {
    told = [];
  });

  const setup = (display: "inline" | "dropdown") => {
    const config = () =>
      configOf(inputs(), {
        rowActionsDisplay: display,
        rowActions: [
          {
            id: "ping",
            label: "Ping",
            onClick: (row) => {
              told.push(`ping ${row.id}`);
            },
          },
          {
            id: "delete",
            type: "dialog",
            label: "Delete",
            title: (row) => `About ${row.name}`,
            children: ({ row, close }) => (
              <button
                type="button"
                onClick={() => {
                  told.push(`delete ${row.id}`);
                  close();
                }}
              >{`Delete ${row.name}`}</button>
            ),
          },
        ],
      });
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
  const openMenu = () =>
    userEvent.click(
      inRow("Alpha").getByRole("button", { name: "column.openMenu" })
    );
  const openDialog = async (display: "inline" | "dropdown") => {
    if (display === "inline") {
      await userEvent.click(
        inRow("Alpha").getByRole("button", { name: "Delete" })
      );
    } else {
      await openMenu();
      await userEvent.click(
        await screen.findByRole("menuitem", { name: "Delete" })
      );
    }
    await screen.findByRole("dialog", { name: "About Alpha" });
  };

  describe.each(["inline", "dropdown"] as const)("a dialog, %s", (display) => {
    it("when a row arrives on top", async () => {
      const refresh = setup(display);
      await openDialog(display);
      refresh([zeta, alpha, beta]);
      await userEvent.click(
        screen.getByRole("button", { name: "Delete Alpha" })
      );
      expect(told).toEqual(["delete a"]);
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    });

    it("when its record changes", async () => {
      const refresh = setup(display);
      await openDialog(display);
      refresh([{ ...alpha, name: "Alpha 2" }, beta]);
      screen.getByRole("dialog", { name: "About Alpha 2" });
    });

    it("when its record leaves the page", async () => {
      const refresh = setup(display);
      await openDialog(display);
      refresh([beta]);
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("when it is clicked again while it closes", async () => {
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
        const refresh = setup(display);
        await openDialog(display);
        const button = screen.getByRole("button", { name: "Delete Alpha" });
        fireEvent.click(button);
        refresh([zeta, alpha, beta]);
        expect(button.closest("[role=dialog]")).toHaveAttribute(
          "data-state",
          "closed"
        );
        fireEvent.click(button);
        expect(told).toEqual(["delete a", "delete a"]);
      } finally {
        spy.mockRestore();
      }
    });
  });

  it("a menu, when a row arrives on top and when its record leaves", async () => {
    const refresh = setup("dropdown");
    await openMenu();
    const item = await screen.findByRole("menuitem", { name: "Ping" });
    refresh([zeta, alpha, beta]);
    expect(screen.getByRole("menuitem", { name: "Ping" })).toBe(item);
    refresh([zeta, beta]);
    expect(screen.queryByRole("menu")).toBeNull();
    expect(told).toEqual([]);
  });
});

/**
 * Without `getRowId` a row is a position, and a refresh can put another record
 * there. So nothing changes for the rows: what mounted again before the fix
 * mounts again, for the same causes, and all of these pass there too. Each step
 * is prepared for Alpha, then Zeta arrives on top, then the user goes on.
 */
describe("which record a row's control acts on after a row arrived on top", () => {
  interface Site extends Item {
    site: string;
    active: boolean;
    kind: string;
  }
  const record = (id: string, name: string): Site => ({
    id,
    name,
    status: "open",
    team: "north",
    site: `https://example.com/${id}`,
    active: false,
    kind: "all",
  });
  const before = () => [record("a", "Alpha"), record("b", "Beta")];
  const after = () => [record("z", "Zeta"), ...before()];

  let told: string[] = [];
  const tell = (what: string, row: { id: string }) => {
    told.push(`${what} ${row.id}`);
  };
  function Sure({ row, what }: { row: Site; what: string }) {
    const [open, setOpen] = useState(false);
    return open ? (
      <button type="button" onClick={() => tell(what, row)}>
        Yes
      </button>
    ) : (
      <button type="button" onClick={() => setOpen(true)}>
        {what}
      </button>
    );
  }

  type SiteConfig = MasterDataGridConfig<Site>;
  const configFor = (extra: Partial<SiteConfig>) =>
    ({
      schema: {
        type: "object",
        properties: {
          name: { type: "string", readOnly: true },
          status: { type: "string", enum: ["open", "done", "locked"] },
          team: { type: "string", readOnly: true },
          site: { type: "string", format: "uri", readOnly: true },
          active: { type: "boolean" },
          kind: { type: "string", readOnly: true },
        },
      },
      localization: make.localization(),
      t: make.t(),
      enablePagination: false,
      rowActionsDisplay: "inline",
      selection: {
        enabled: true,
        onSelectionChange: (rows) => rows.forEach((row) => tell("tick", row)),
      },
      columns: [
        {
          id: "own",
          cell: ({ row }) => <Sure row={row.original} what="own cell" />,
        },
      ],
      customRenderers: {
        team: ({ row }) => <Sure row={row.original} what="renderer" />,
      },
      rowActions: [
        { id: "ping", label: "Ping", onClick: (row) => tell("ping", row) },
        {
          id: "delete",
          type: "dialog",
          label: "Delete",
          // Names nobody, so the user cannot see a change of record.
          title: "Delete this item?",
          children: ({ row }) => (
            <button type="button" onClick={() => tell("delete", row)}>
              Confirm
            </button>
          ),
        },
        {
          id: "render",
          render: (row) => (
            <button type="button" onClick={() => tell("render", row)}>
              Render
            </button>
          ),
        },
      ],
      ...extra,
    }) as SiteConfig;

  const modes: Record<string, Partial<SiteConfig>> = {
    memoizeRows: { memoizeRows: true },
    windowedRows: { windowedRows: {} },
    "windowedRows and memoizeRows": { windowedRows: {}, memoizeRows: true },
    virtualization: { virtualization: { enabled: true } },
    "tree rows": {
      subRows: {
        getSubRows: (row: Site) => row.parts as Site[] | undefined,
        expanderColumn: "name",
      },
    } as Partial<SiteConfig>,
    "grouped rows": { grouping: { enabled: true, groupBy: ["kind"] } },
    "expander columns": {
      expansion: {
        enabled: true,
        expanderColumns: ["status", "site", "active"],
        renderContent: (row) => row.id,
      },
    },
  };

  // Plain selectors: hundreds of grids are drawn here, and role queries are slow.
  const find = (selector: string, name?: string) => {
    const link = document.querySelector('a[href="https://example.com/a"]')!;
    const found = [
      ...link.closest("tr")!.querySelectorAll<HTMLElement>(selector),
    ].find(
      (element) =>
        name === undefined ||
        (element.getAttribute("aria-label") ?? element.textContent) === name
    );
    if (!found) throw new Error(`No ${selector} ${name ?? ""} in Alpha's row`);
    return found;
  };
  const button = (name: string) => () => find("button", name);
  const focus = (element: HTMLElement) => act(() => element.focus());
  const press = (keys: string) => async () => {
    await userEvent.keyboard(keys);
  };
  const dropdown: Partial<SiteConfig> = { rowActionsDisplay: "dropdown" };
  const cells: Partial<SiteConfig> = {
    editing: {
      enabled: true,
      mode: "cell",
      onDirtyChange: () => told.push("change"),
    },
  };
  const rows: Partial<SiteConfig> = {
    editing: { enabled: true, mode: "row", onRowSave: (row) => tell("save", row) },
  };
  const confirm = (name: string) => async () => {
    await userEvent.click(button(name)());
    focus(button("Yes")());
  };
  const editThen = (name: string) => async () => {
    await userEvent.click(button("column.edit")());
    focus(button(name)());
  };
  const editing = () => screen.queryAllByText("column.save").length;

  /** A control: extra config, what happens before and after the refresh. */
  const steps: Record<
    string,
    [Partial<SiteConfig>, () => Promise<void> | void, () => Promise<void>]
  > = {
    "own cell's button": [{}, () => focus(button("own cell")()), press("{Enter}{Enter}")],
    "own cell's open confirm": [{}, confirm("own cell"), press("{Enter}")],
    "renderer's open confirm": [{}, confirm("renderer"), press("{Enter}")],
    link: [
      {},
      () => focus(find("a")),
      async () => {
        const link = document.activeElement?.getAttribute("href");
        if (link) told.push(`link ${link.split("/").pop()}`);
      },
    ],
    checkbox: [{}, () => focus(find("[role=checkbox]")), press(" ")],
    "`onClick` action": [{}, () => focus(button("Ping")()), press("{Enter}")],
    "`render` action": [{}, () => focus(button("Render")()), press("{Enter}")],
    "dialog button, twice": [
      {},
      () => focus(button("Delete")()),
      async () => {
        await userEvent.keyboard("{Enter}");
        await userEvent.keyboard("{Enter}");
      },
    ],
    "open dialog": [
      {},
      async () => {
        await userEvent.click(button("Delete")());
        focus(await screen.findByText("Confirm"));
      },
      press("{Enter}"),
    ],
    "menu button, twice": [
      dropdown,
      () => focus(button("column.openMenu")()),
      async () => {
        await userEvent.keyboard("{Enter}");
        await userEvent.keyboard("{Enter}");
      },
    ],
    "open menu": [
      dropdown,
      async () => {
        focus(button("column.openMenu")());
        await userEvent.keyboard("{Enter}");
      },
      press("{Enter}"),
    ],
    switch: [cells, () => focus(find("[role=switch]")), press(" ")],
    "open list of an editor": [
      cells,
      async () => {
        focus(find("[role=combobox]"));
        await userEvent.keyboard("{Enter}");
        await screen.findByRole("listbox");
      },
      async () => {
        await userEvent.keyboard("{ArrowDown}{Enter}");
        // An editor hands its change over after 150 ms.
        await act(() => new Promise((resolve) => setTimeout(resolve, 200)));
      },
    ],
    Edit: [
      rows,
      () => focus(button("column.edit")()),
      async () => {
        await userEvent.keyboard("{Enter}");
        if (editing()) told.push("edit");
      },
    ],
    Save: [rows, editThen("column.save"), press("{Enter}")],
    Cancel: [
      rows,
      editThen("column.cancel"),
      async () => {
        await userEvent.keyboard("{Enter}");
        if (!editing()) told.push("cancel");
      },
    ],
  };

  /** What each control told the app, for one kind of grid. */
  const run = async (
    mode: Partial<SiteConfig>,
    { withId, inline }: { withId: boolean; inline: boolean },
    names = Object.keys(steps)
  ) => {
    const results: Record<string, string> = {};
    for (const name of names) {
      const [extra, prepare, goOn] = steps[name]!;
      told = [];
      const build = () => ({
        ...configFor({ ...mode, ...extra } as Partial<SiteConfig>),
        ...(withId && { getRowId: (row: Site) => row.id }),
      });
      const once = build();
      const grid = (shown: Site[]) => (
        <MasterDataGrid<Site>
          data={
            mode.subRows
              ? [{ ...record("p", "Parent"), parts: shown }]
              : shown
          }
          config={inline ? build() : once}
        />
      );
      const { rerender } = render(grid(before()));
      if (mode.subRows) {
        await userEvent.click(
          screen.getByRole("button", { name: "Expand row" })
        );
      }
      if (mode.grouping) {
        await userEvent.click(screen.getByRole("button", { name: /^all/ }));
      }
      await prepare();
      rerender(grid(after()));
      await goOn();
      results[name] = told.join(", ") || "nothing";
      cleanup();
    }
    return results;
  };
  /** Every control acting on the record with this id. */
  const allOn = (id: string) => ({
    "own cell's button": `own cell ${id}`,
    "own cell's open confirm": `own cell ${id}`,
    "renderer's open confirm": `renderer ${id}`,
    link: `link ${id}`,
    checkbox: `tick ${id}`,
    "`onClick` action": `ping ${id}`,
    "`render` action": `render ${id}`,
    "dialog button, twice": `delete ${id}`,
    "open dialog": `delete ${id}`,
    "menu button, twice": `ping ${id}`,
    "open menu": `ping ${id}`,
    switch: "change",
    "open list of an editor": "change",
    Edit: "edit",
    Save: `save ${id}`,
    Cancel: "cancel",
  });
  const nothing = Object.fromEntries(
    Object.keys(steps).map((name) => [name, "nothing"])
  );

  describe("every control, in a plain grid", () => {
    it("without getRowId, an inline config: on none, as before", async () => {
      expect(await run({}, { withId: false, inline: true })).toEqual(nothing);
    }, 120_000);

    it("without getRowId, a config that stays the same: on the new one, as before", async () => {
      expect(await run({}, { withId: false, inline: false })).toEqual(
        allOn("z")
      );
    }, 120_000);

    it("with getRowId, an inline config: on its own", async () => {
      expect(await run({}, { withId: true, inline: true })).toEqual(
        allOn("a")
      );
    }, 120_000);
  });

  // One of each kind: a focused button, an open dialog and an own cell's state.
  describe.each(Object.keys(modes))("an inline config, with %s", (mode) => {
    it.each([
      ["without getRowId: on none, as before", false, "nothing"],
      ["with getRowId: on its own", true, undefined],
    ])(
      "%s",
      async (_name, withId, expected) => {
        const results = await run(modes[mode]!, { withId, inline: true }, [
          "`onClick` action",
          "open dialog",
          "own cell's open confirm",
        ]);
        expect(results).toEqual({
          "`onClick` action": expected ?? "ping a",
          "open dialog": expected ?? "delete a",
          "own cell's open confirm": expected ?? "own cell a",
        });
      },
      60_000
    );
  });

  it("an id built from the index is taken at its word", async () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    const grid = (shown: Site[]) => (
      <MasterDataGrid<Site>
        data={shown}
        config={{ ...configFor({}), getRowId: (_, index) => String(index) }}
      />
    );
    told = [];
    const { rerender } = render(grid(before()));
    focus(button("Ping")());
    rerender(grid(after()));
    await userEvent.keyboard("{Enter}");
    expect(told).toEqual(["ping z"]);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]![0]).toContain("getRowId returns the index");
    warn.mockRestore();
  });

  it("an id from a list beside a single row gives no warning, and no error", () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    const ids = [{ id: "0" }];
    render(
      <MasterDataGrid<Site>
        data={[record("a", "Alpha")]}
        config={{ ...configFor({}), getRowId: (_, index) => ids[index]!.id }}
      />
    );
    screen.getByText("Alpha");
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it("the records' own ids 0, 1 and 2 give no warning", () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    render(
      <MasterDataGrid<Site>
        data={["0", "1", "2"].map((id) => record(id, `Item ${id}`))}
        config={{ ...configFor({}), getRowId: (row) => row.id }}
      />
    );
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe("without getRowId, the parts of the grid", () => {
  const ROW_PARTS = [
    "schema cell",
    "customRenderers cell",
    "expander cell",
    "select checkbox",
    "inline action",
    "inline `render` action",
    "inline dialog action",
    "edit action",
  ];

  it.each(ALL)("in the rows are replaced by a new `%s`, as before", (input) => {
    const { refresh } = mount({ getRowId: undefined });
    const replaced = replacedBy(() => refresh(input));
    expect(replaced.filter((part) => ROW_PARTS.includes(part))).toEqual(
      ROW_PARTS
    );
    expect(replaced.includes("custom column cell")).toBe(input === "columns");
  });

  it("in the rows are replaced also when an untyped app passes null", () => {
    const { refresh } = mount({ getRowId: null as never });
    const replaced = replacedBy(() => refresh("rowActions"));
    expect(replaced.filter((part) => ROW_PARTS.includes(part))).toEqual(
      ROW_PARTS
    );
  });

  it("in the header and footer are kept", () => {
    const { refresh } = mount({ getRowId: undefined });
    const replaced = replacedBy(() => refresh(...ALL, "data"));
    expect(
      replaced.filter((part) => /header|footer/.test(part))
    ).toEqual([]);
  });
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
  });

  it("a dialog stays open when its `preventClose` goes from left out to `false`", async () => {
    const user = userEvent.setup();
    const config = (preventClose?: boolean) =>
      configOf(inputs(), {
        rowActions: [
          {
            id: "details",
            type: "dialog",
            label: "Details",
            title: "Details",
            preventClose,
            children: () => <input aria-label="Note" />,
          },
        ],
      });
    const { rerender } = render(
      <MasterDataGrid<Item> data={oneItem} config={config()} />
    );
    await user.click(screen.getByRole("button", { name: "Details" }));
    await user.type(await screen.findByLabelText("Note"), "half");
    rerender(<MasterDataGrid<Item> data={oneItem} config={config(false)} />);
    expect((screen.getByLabelText("Note") as HTMLInputElement).value).toBe(
      "half"
    );
  });

  it.each([true, false])(
    "`setPreventClose` from a dialog's content lasts until the next change (getRowId: %s)",
    async (withId) => {
      const user = userEvent.setup();
      const config = {
        ...configOf(inputs(), {
          rowActions: [
            {
              id: "details",
              type: "dialog",
              label: "Details",
              title: "Details",
              preventClose: true,
              children: ({ setPreventClose }) => (
                <button type="button" onClick={() => setPreventClose(false)}>
                  Allow
                </button>
              ),
            },
          ],
        }),
        getRowId: withId ? getRowId : undefined,
      } as Config;
      render(<MasterDataGrid<Item> data={oneItem} config={config} />);
      const open = () =>
        user.click(screen.getByRole("button", { name: "Details" }));
      await open();
      await user.click(await screen.findByText("Allow"));
      await user.keyboard("{Escape}");
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      await open();
      await screen.findByText("Allow");
      await user.keyboard("{Escape}");
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    }
  );

  it.each([true, false])(
    "a column with an accessor and no `cell` stays empty (getRowId: %s)",
    (withId) => {
      const config = (columns: ColumnConfig<Item>[]) =>
        ({
          ...configOf(inputs(), { columns }),
          getRowId: withId ? getRowId : undefined,
        }) as Config;
      const row = oneItem.map((item) => ({ ...item, note: "a note" }));
      const accessor = { id: "note", accessorKey: "note" } as ColumnConfig<Item>;
      const { rerender } = render(
        <MasterDataGrid<Item> data={row} config={config([accessor])} />
      );
      expect(screen.queryByText("a note")).toBeNull();
      rerender(
        <MasterDataGrid<Item>
          data={row}
          config={config([{ ...accessor, cell: undefined }])}
        />
      );
      expect(screen.queryByText("a note")).toBeNull();
    }
  );

  // A change, accepted: the hooks were the cell's, and are the menu item's now.
  it.each([true, false])(
    "state from hooks in a menu `render` action starts over with the menu (getRowId: %s)",
    async (withId) => {
      const user = userEvent.setup();
      const config = {
        ...configOf(inputs(), {
          rowActionsDisplay: "dropdown",
          rowActions: [
            {
              id: "count",
              render: () => {
                // eslint-disable-next-line react-hooks/rules-of-hooks
                const [count, setCount] = useState(0);
                return (
                  <button type="button" onClick={() => setCount(count + 1)}>
                    {`count ${count}`}
                  </button>
                );
              },
            },
          ],
        }),
        getRowId: withId ? getRowId : undefined,
      } as Config;
      render(<MasterDataGrid<Item> data={oneItem} config={config} />);
      const open = () =>
        user.click(screen.getByRole("button", { name: "column.openMenu" }));
      await open();
      await user.click(await screen.findByText("count 0"));
      await screen.findByText("count 1");
      await user.keyboard("{Escape}");
      await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
      await open();
      await screen.findByText("count 0");
    }
  );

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
