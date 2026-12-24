// Import the helper FIRST: its jest.mock calls must register before the grid loads.
import { setupGridMocks, testResources } from "./helpers/grid-test-setup";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { MasterDataGrid } from "../custom/master-data-grid";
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

const data: Item[] = [
  { id: "a", name: "Alpha", status: "open", team: "north" },
  { id: "b", name: "Beta", status: "done", team: "north" },
];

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
  const view = render(
    <MasterDataGrid<Item> data={rows} config={configOf(current, extra)} />
  );
  return {
    refresh: (...keys: Input[]) => {
      const next = inputs();
      current = {
        ...current,
        ...Object.fromEntries(keys.map((key) => [key, next[key]])),
      };
      view.rerender(
        <MasterDataGrid<Item> data={rows} config={configOf(current, extra)} />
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
  ])("everything new, with %s", (_mode, extra) => {
    const { refresh } = mount(extra);
    expect(replacedBy(() => refresh(...ALL))).toEqual([]);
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

  it("an open row menu stays open, on the same item", async () => {
    const user = userEvent.setup();
    const { refresh } = mount({ rowActionsDisplay: "dropdown" });
    inRow("Alpha").getByRole("button", { name: "column.openMenu" }).focus();
    await user.keyboard("{Enter}");
    const item = await screen.findByRole("menuitem", { name: "Ping" });
    await waitFor(() => expect(item).toHaveFocus());
    refresh("rowActions");
    expect(screen.queryByRole("menuitem", { name: "Ping" })).toBe(item);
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
      refresh("rowActions");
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
});

// These pass before the fix, because everything is mounted again. They keep a
// fix from being too simple: one that calls the newest function in a component
// that stays would throw, or show old content.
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
