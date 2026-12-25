import fs from "node:fs";
import path from "node:path";
import React from "react";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToString } from "react-dom/server";
import { formatHex, interpolate, wcagContrast } from "culori";
import { Sheet, SheetContent, SheetTitle } from "../components/sheet";
import {
  RiskMatrix,
  type RiskMatrixItem,
  type RiskMatrixProps,
} from "../custom/risk-matrix";

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({ children, onClick, ...props }: React.ComponentProps<"a">) => (
    <a
      {...props}
      onClick={(event) => {
        onClick?.(event);
        event.preventDefault();
      }}
    >
      {children}
    </a>
  ),
}));

const axis = (title: string, ...labels: string[]) => ({
  title,
  values: labels.map((label) => ({ id: label.toLowerCase(), label })),
});
const numbered = (title: string, count: number) =>
  axis(title, ...Array.from({ length: count }, (_, n) => `${title}${n + 1}`));

const levels = [
  { id: "low", label: "Low", mark: "L" },
  { id: "medium", label: "Medium", mark: "M" },
  { id: "high", label: "High", mark: "H" },
];

/** Items of one cell, Major and Likely when nothing else is said. */
const itemsOf = (
  labels: string[],
  rest: Partial<RiskMatrixItem> = {}
): RiskMatrixItem[] =>
  labels.map((label) => ({
    id: `i${label}`,
    label,
    description: `Risk ${label}`,
    x: "likely",
    y: "major",
    ...rest,
  }));
const upTo = (count: number) =>
  Array.from({ length: count }, (_, n) => String(n + 1));

const full = {
  yAxis: axis("Severity", "Minor", "Major"),
  xAxis: axis("Likelihood", "Rare", "Likely"),
  levels,
  cells: [
    { y: "minor", x: "rare", level: "low" },
    { y: "minor", x: "likely", level: "medium" },
    { y: "major", x: "rare", level: "medium" },
    { y: "major", x: "likely", level: "high" },
  ],
  items: [] as RiskMatrixItem[],
};

const Matrix = (props: Partial<RiskMatrixProps>) => (
  <RiskMatrix {...full} {...({ "aria-label": "Before", ...props } as RiskMatrixProps)} />
);

const slot = (name: string, root: ParentNode = document) =>
  Array.from(root.querySelectorAll<HTMLElement>(`[data-slot="risk-matrix-${name}"]`));
const texts = (nodes: Iterable<Element>) =>
  Array.from(nodes, (node) => node.textContent);
const textOfIds = (ids: string | null) =>
  ids?.split(" ").map((id) => document.getElementById(id)?.textContent);
const theCount = () => screen.getByRole("button", { name: /^\d+ items/ });
const legend = () => texts(slot("legend")[0]?.children ?? []);

describe("RiskMatrix", () => {
  it("renders on the server", () => {
    const html = renderToString(<Matrix items={itemsOf(upTo(4))} />);
    expect(html).toContain("Severity");
    expect(html).toContain('aria-label="4 items"');
  });

  it.each([
    [1, 1],
    [3, 5],
    [10, 10],
  ])("draws %i by %i values, the highest first and from low to high", (y, x) => {
    const { container } = render(
      <Matrix xAxis={numbered("X", x)} yAxis={numbered("Y", y)} />
    );
    expect(texts(container.querySelectorAll("tbody th"))).toEqual(
      upTo(y).map((n) => `Y${n}`).reverse()
    );
    expect(texts(container.querySelectorAll("tfoot th"))).toEqual(
      upTo(x).map((n) => `X${n}`)
    );
    expect(container.querySelectorAll("tbody td")).toHaveLength(x * y);
  });

  it("points every cell's headers at its two labels", () => {
    const { container } = render(<Matrix />);
    expect(
      Array.from(container.querySelectorAll("tbody td"), (cell) =>
        textOfIds(cell.getAttribute("headers"))
      )
    ).toEqual([
      ["Major", "Rare"],
      ["Major", "Likely"],
      ["Minor", "Rare"],
      ["Minor", "Likely"],
    ]);
  });

  it("says each cell's level, and that a cell has none", () => {
    render(<Matrix cells={full.cells.slice(1)} items={itemsOf(["12"])} />);
    const cells = screen.getAllByRole("cell").filter((cell) => cell.closest("tbody"));
    const words = cells.map((cell) =>
      Array.from(cell.querySelectorAll("span:not([aria-hidden])"))
        .map((span) => span.textContent)
        .find((text) => ["Low", "Medium", "High", "No level"].includes(text ?? ""))
    );
    expect(words).toEqual(["Medium", "High", "No level", "Medium"]);
    expect(within(cells[2] as HTMLElement).getByText("–")).toHaveAttribute("aria-hidden");
    expect(legend()).toEqual(["LLow", "MMedium", "HHigh", "–No level"]);
  });

  it("names an item with its description, and describes it with its cell", () => {
    render(
      <Matrix items={itemsOf(["12"], { description: "Slippery floor", href: "/r/12" })} />
    );
    const item = screen.getByRole("link", { name: "12 Slippery floor" });
    expect(item).toHaveAccessibleDescription("Severity Major Likelihood Likely High");
    expect(item).toHaveAttribute("title", "12 Slippery floor");
  });

  it("draws an item as a link, a button or text", () => {
    const { rerender } = render(<Matrix items={itemsOf(["12"], { href: "/r/12" })} />);
    expect(screen.getByRole("link", { name: /^12/ })).toHaveAttribute("href", "/r/12");
    rerender(<Matrix items={itemsOf(["12"])} onSelect={jest.fn()} />);
    expect(screen.getByRole("button", { name: /^12/ })).toBeInTheDocument();
    rerender(<Matrix items={itemsOf(["12"])} />);
    expect(slot("item").map(({ tagName }) => tagName)).toEqual(["SPAN"]);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("selects the caller's own item once by click, Enter and Space", async () => {
    const user = userEvent.setup();
    const onSelect = jest.fn();
    const items = itemsOf(["12"]);
    const { rerender } = render(<Matrix items={items} onSelect={onSelect} />);
    const button = screen.getByRole("button", { name: /^12/ });
    await user.click(button);
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect.mock.calls[0][0]).toBe(items[0]);
    await user.keyboard("{Enter}");
    expect(onSelect).toHaveBeenCalledTimes(2);
    await user.keyboard(" ");
    expect(onSelect).toHaveBeenCalledTimes(3);

    const links = itemsOf(["12"], { href: "/r/12" });
    rerender(<Matrix items={links} onSelect={onSelect} />);
    await user.click(screen.getByRole("link", { name: /^12/ }));
    expect(onSelect).toHaveBeenCalledTimes(4);
    expect(onSelect.mock.calls[3][0]).toBe(links[0]);
  });

  it("lists the items without a cell under the matrix", async () => {
    const onSelect = jest.fn();
    const items = [...itemsOf(["1"]), ...itemsOf(["2"], { x: "gone" })];
    const { rerender } = render(<Matrix items={items} onSelect={onSelect} />);
    const list = screen.getByRole("list", { name: "Not in the matrix" });
    expect(list).not.toHaveAttribute("tabindex");
    const item = within(list).getByRole("button", { name: "2 Risk 2" });
    expect(item).not.toHaveAttribute("aria-describedby");
    await userEvent.click(item);
    expect(onSelect).toHaveBeenCalledWith(items[1]);

    rerender(<Matrix items={items} />);
    expect(screen.getByRole("list", { name: "Not in the matrix" })).not.toHaveAttribute("tabindex");
    rerender(<Matrix items={itemsOf(["1"])} />);
    expect(screen.queryByText("Not in the matrix")).toBeNull();
  });

  it("draws no table for an axis without values, and lists every item", () => {
    render(<Matrix items={itemsOf(["1", "2"])} yAxis={axis("Severity")} />);
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });

  it("keeps two matrices with the same data apart", () => {
    const items = [...itemsOf(upTo(3)), ...itemsOf(["9"], { x: undefined })];
    const { container } = render(
      <>
        <h2 id="after">After</h2>
        <Matrix items={items} />
        <RiskMatrix {...full} aria-labelledby="after" items={items} />
      </>
    );
    const ids = Array.from(container.querySelectorAll("[id]"), ({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(screen.getByRole("table", { name: "Before" })).toBeInTheDocument();
    expect(screen.getByRole("table", { name: "After" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "After" })).toBeInTheDocument();
  });

  it.each([
    ["ltr", undefined, false],
    ["rtl", undefined, true],
    ["rtl", "ltr", false],
    ["ltr", "rtl", true],
  ])("follows the nearest direction: a page in %s, a block in %s", (page, block, mirrored) => {
    render(
      <div dir={page}>
        <div dir={block}>
          <Matrix />
        </div>
      </div>
    );
    const [scroller] = slot("scroller");
    const inner = scroller?.firstElementChild;
    // The scroller runs against the direction, and the div in it with it.
    for (const [node, own] of [[scroller, "ltr"], [inner, "rtl"]] as const) {
      const variant = /\[&(\S+)\]:\[direction:(\w+)\]/.exec(node?.className ?? "");
      expect(variant?.[2]).toBe(own);
      expect(node?.matches(variant?.[1]?.replaceAll("_", " ") ?? "")).toBe(mirrored);
      // Lightning CSS, in Next.js, turns `:dir()` into a list of languages.
      expect(variant?.[1]).not.toContain(":dir(");
    }
  });

  it("has a named, focusable scroller, also with one column", async () => {
    const reveal = jest.mocked(Element.prototype.scrollIntoView);
    render(
      <Matrix
        items={itemsOf(["1"], { href: "/r/1" })}
        xAxis={axis("Likelihood", "Likely")}
      />
    );
    const user = userEvent.setup();
    reveal.mockClear();
    await user.tab();
    expect(screen.getByRole("group", { name: "Before" })).toHaveFocus();
    expect(reveal).not.toHaveBeenCalled();
    await user.tab();
    const item = screen.getByRole("link");
    expect(item).toHaveFocus();
    expect(reveal.mock.contexts).toEqual([item]);
    expect(reveal).toHaveBeenCalledWith({ block: "nearest", inline: "nearest" });
  });

  it("does not move an item that gets the focus by mouse", () => {
    const reveal = jest.mocked(Element.prototype.scrollIntoView);
    render(<Matrix items={itemsOf(["1"], { href: "/r/1" })} />);
    const item = screen.getByRole("link");
    // jsdom can't tell a mouse from a keyboard; in a browser this is false for a mouse.
    const matches = jest.spyOn(item, "matches").mockReturnValue(false);
    reveal.mockClear();
    act(() => item.focus());
    expect(item).toHaveFocus();
    expect(matches).toHaveBeenCalledWith(":focus-visible");
    expect(reveal).not.toHaveBeenCalled();
  });

  it("opens at the high end, keeps items clear of the labels and shows cells in forced colours", () => {
    const { container } = render(<Matrix />);
    // jsdom has no layout: these classes are what does it in a browser.
    expect(slot("scroller")[0]).toHaveClass(
      "[direction:rtl]",
      "[scroll-padding-inline-end:calc(var(--risk-labels)+4px)]"
    );
    for (const cell of container.querySelectorAll("tbody td")) {
      expect(cell).toHaveClass("forced-colors:outline");
    }
    expect(screen.getByRole("columnheader", { name: "Rare" })).toHaveAttribute("title", "Rare");
  });

  it.each([
    [[], null, null],
    [["12"], "flex", null],
    [["12", "123"], "hidden @[3.25rem]/cell:flex", "@[3.25rem]/cell:hidden"],
    [["1", "2", "3"], "hidden @[4.875rem]/cell:flex", "@[4.875rem]/cell:hidden"],
    [upTo(4), null, ""],
    [["R-12"], "hidden @[5.5rem]/cell:flex", "@[5.5rem]/cell:hidden"],
    [["1", "R-12"], null, ""],
  ])("shows %j as items from %j, and else as a count", (labels, items, count) => {
    render(<Matrix items={itemsOf(labels)} />);
    const [group] = slot("items");
    const [button] = slot("count");
    if (items === null) expect(group).toBeUndefined();
    else expect(group).toHaveClass(...items.split(" "));
    if (group) expect(slot("item", group)).toHaveLength(labels.length);
    if (count === null) expect(button).toBeUndefined();
    else {
      expect(button).toHaveTextContent(String(labels.length));
      if (count) expect(button).toHaveClass(count);
      else expect(button?.className).not.toMatch(/:hidden/);
    }
  });

  it("names the count with its cell, and describes it with the level", () => {
    render(<Matrix items={itemsOf(upTo(4))} />);
    const count = screen.getByRole("button", {
      name: "4 items Severity Major Likelihood Likely",
    });
    expect(count).toHaveAccessibleDescription("High");
  });

  it("opens a named list with every item", async () => {
    render(<Matrix items={itemsOf(upTo(200), { href: "/r" })} />);
    await userEvent.click(theCount());
    const name = "Severity Major · Likelihood Likely · High";
    expect(screen.getByRole("dialog", { name })).toBeInTheDocument();
    const items = within(screen.getByRole("list", { name })).getAllByRole("link");
    expect(items).toHaveLength(200);
    expect(items[0]).toHaveAccessibleName("1 Risk 1");
    expect(items.some((item) => item.hasAttribute("aria-describedby"))).toBe(false);
  });

  describe.each([
    ["links", { href: "/r" }],
    ["buttons", {}],
  ])("with %s", (_, rest) => {
    function WithDrawer({ items }: { items: RiskMatrixItem[] }) {
      const [selected, setSelected] = React.useState<RiskMatrixItem | null>(null);
      return (
        <>
          <Matrix items={items} onSelect={setSelected} />
          <Sheet onOpenChange={() => setSelected(null)} open={selected !== null}>
            <SheetContent aria-describedby={undefined}>
              <SheetTitle>Drawer {selected?.label}</SheetTitle>
            </SheetContent>
          </Sheet>
        </>
      );
    }
    const item = (label: string) => {
      const found = slot("item").find((node) => node.textContent === `${label} Risk ${label}`);
      if (!found) throw new Error(`no item ${label}`);
      return found;
    };

    it("moves the focus into the list, round in it, and back", async () => {
      const user = userEvent.setup();
      const reveal = jest.mocked(Element.prototype.scrollIntoView);
      render(<Matrix items={itemsOf(upTo(4), rest)} onSelect={jest.fn()} />);
      await user.tab();
      await user.tab();
      expect(theCount()).toHaveFocus();
      reveal.mockClear();
      const count = theCount();
      await user.keyboard("{Enter}");
      await waitFor(() => expect(item("1")).toHaveFocus());
      expect(reveal).not.toHaveBeenCalled();
      expect(item("1").closest("ul")).not.toHaveAttribute("tabindex");
      await user.tab({ shift: true });
      expect(item("4")).toHaveFocus();
      await user.tab();
      expect(item("1")).toHaveFocus();
      await user.keyboard("{Escape}");
      await waitFor(() => expect(count).toHaveFocus());
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("returns the focus from a drawer to the count", async () => {
      const user = userEvent.setup();
      render(<WithDrawer items={itemsOf(upTo(4), rest)} />);
      const count = theCount();
      await user.click(count);
      await user.click(item("3"));
      expect(await screen.findByRole("dialog", { name: "Drawer 3" })).toBeInTheDocument();
      await waitFor(() => expect(slot("list")).toHaveLength(0));
      await user.keyboard("{Escape}");
      await waitFor(() => expect(count).toHaveFocus());
    });

    it("returns the focus from a drawer to the item in its cell", async () => {
      const user = userEvent.setup();
      render(<WithDrawer items={itemsOf(["3"], rest)} />);
      const inCell = item("3");
      await user.click(inCell);
      expect(await screen.findByRole("dialog", { name: "Drawer 3" })).toBeInTheDocument();
      await user.keyboard("{Escape}");
      await waitFor(() => expect(inCell).toHaveFocus());
    });
  });

  it("focuses a list of plain texts itself, so the arrow keys scroll it", async () => {
    const user = userEvent.setup();
    render(<Matrix items={itemsOf(upTo(4))} />);
    await user.click(theCount());
    const list = screen.getByRole("list", { name: /^Severity Major/ });
    await waitFor(() => expect(list).toHaveFocus());
    expect(list).toHaveAttribute("tabindex", "0");
  });

  it("explains the count when some cell can show one", () => {
    const { rerender } = render(<Matrix items={itemsOf(["1"])} />);
    expect(legend()).toEqual(["LLow", "MMedium", "HHigh"]);
    rerender(<Matrix items={itemsOf(["1", "2"])} />);
    expect(legend()).toEqual(["LLow", "MMedium", "HHigh", "nNumber of items"]);
    rerender(<Matrix items={itemsOf(["R-12"])} />);
    expect(legend()).toContain("nNumber of items");
  });

  it("takes every text of its own from the caller", () => {
    render(
      <Matrix
        cells={[]}
        items={[...itemsOf(upTo(4)), ...itemsOf(["9"], { y: undefined })]}
        labels={{
          items: (count) => `${count} kayıt`,
          count: "Kayıt sayısı",
          countMark: "s",
          noLevel: "Düzey yok",
          outside: "Matriste olmayanlar",
        }}
      />
    );
    expect(screen.getByRole("button", { name: /^4 kayıt Severity/ })).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Matriste olmayanlar" })).toBeInTheDocument();
    expect(legend()).toEqual([
      "LLow",
      "MMedium",
      "HHigh",
      "–Düzey yok",
      "sKayıt sayısı",
    ]);
    expect(within(slot("legend")[0] as HTMLElement).getByText("s")).toHaveAttribute("aria-hidden");
    expect(document.body.textContent).not.toMatch(/item|No level|Not in the/i);
  });

  it("falls back to its own text for a label that is undefined", () => {
    render(
      <Matrix
        cells={[]}
        items={[...itemsOf(upTo(4)), ...itemsOf(["9"], { y: undefined })]}
        labels={{
          items: undefined,
          count: undefined,
          countMark: undefined,
          noLevel: undefined,
          outside: undefined,
        }}
      />
    );
    expect(theCount()).toHaveAccessibleDescription("No level");
    expect(screen.getByRole("list", { name: "Not in the matrix" })).toBeInTheDocument();
    expect(legend().slice(-2)).toEqual(["–No level", "nNumber of items"]);
  });

  it("draws levels that are the same twice without a key warning", () => {
    const error = jest.spyOn(console, "error").mockImplementation(() => {});
    render(
      <Matrix
        cells={[]}
        levels={[...levels, ...levels, { id: "none", label: "No level", mark: "–" }]}
      />
    );
    expect(legend()).toHaveLength(8);
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });

  it("keeps an open list with its cell when the axis gets a value before it", async () => {
    const items = itemsOf(upTo(2), { href: "/r" });
    const { rerender } = render(<Matrix items={items} />);
    await userEvent.click(theCount());
    const name = () => slot("list")[0]?.textContent;
    const before = name();
    expect(before).toContain("Likely");
    rerender(
      <Matrix
        items={[...items, ...itemsOf(["8", "9"], { href: "/r", x: "rare" })]}
        xAxis={axis("Likelihood", "Never", "Rare", "Likely")}
      />
    );
    expect(name()).toBe(before);
  });

  describe("when the cell gets room for its items while the list is open", () => {
    const original = window.ResizeObserver;
    // Radix watches the count as well, to place the list.
    const observed = new Map<ResizeObserverCallback, Set<Element>>();
    let resize: (target: Element, width: number) => void;
    beforeEach(() => {
      observed.clear();
      window.ResizeObserver = class {
        constructor(private callback: ResizeObserverCallback) {
          observed.set(callback, new Set());
        }
        observe(target: Element) {
          observed.get(this.callback)?.add(target);
        }
        unobserve() {}
        disconnect() {
          observed.delete(this.callback);
        }
      };
      const observer = { observe() {}, unobserve() {}, disconnect() {} };
      resize = (target, width) =>
        act(() => {
          const entry = { target, contentRect: { width } } as ResizeObserverEntry;
          for (const [callback, targets] of [...observed]) {
            if (targets.has(target)) callback([entry], observer);
          }
        });
    });
    afterEach(() => {
      window.ResizeObserver = original;
    });

    it.each([
      ["links", { href: "/r" }, () => slot("item", slot("items")[0])[0]],
      ["plain texts", {}, () => slot("scroller")[0]],
    ])("closes the list of %s and keeps the focus in the matrix", async (_, rest, target) => {
      render(<Matrix items={itemsOf(upTo(2), rest)} />);
      const count = theCount();
      await userEvent.click(count);
      await waitFor(() => expect(slot("list")[0]).toContainElement(document.activeElement as HTMLElement));
      resize(count, 22);
      expect(slot("list")).toHaveLength(1);
      resize(count, 0);
      expect(target()).toHaveFocus();
      await waitFor(() => expect(slot("list")).toHaveLength(0));
      expect(target()).toHaveFocus();
      expect(observed.size).toBe(0);
    });

    it("opens the list also without a ResizeObserver", async () => {
      Reflect.deleteProperty(window, "ResizeObserver");
      render(<Matrix items={itemsOf(upTo(2), { href: "/r" })} />);
      await userEvent.click(theCount());
      expect(slot("list")).toHaveLength(1);
    });
  });
});

describe.each([":root", ".dark"])("the fill of a level in %s", (mode) => {
  const css = fs.readFileSync(path.join(__dirname, "../styles/globals.css"), "utf8");
  const body = css.match(new RegExp(`^${mode.replace(".", "\\.")}\\s*\\{([\\s\\S]*?)^\\}`, "m"))?.[1];
  const token = (name: string) => {
    const value = body?.match(new RegExp(`^\\s*--${name}:\\s*([^;]+);`, "m"))?.[1];
    if (!value) throw new Error(`--${name} not found in ${mode}`);
    return value;
  };
  /** The colour of `var(--a)` or of a mix of two, as `--risk-level` is set. */
  const colorOf = (value: string) => {
    const names = Array.from(value.matchAll(/var\(--([\w-]+)\)/g), (m) => token(m[1] as string));
    if (names.length === 1) return names[0] as string;
    const share = Number(/([\d.]+)%/.exec(value)?.[1]) / 100;
    return formatHex(interpolate([names[1], names[0]] as string[], "oklab")(share));
  };

  it.each([1, 2, 3, 4, 5, 6, 7])("keeps its text at 4.5:1 with %i levels", (count) => {
    const { container } = render(
      <Matrix
        cells={upTo(count).map((n) => ({ y: "major", x: `x${n}`, level: n }))}
        levels={upTo(count).map((n) => ({ id: n, label: n, mark: n }))}
        xAxis={numbered("X", count)}
        yAxis={axis("Severity", "Major")}
      />
    );
    const cells = Array.from(container.querySelectorAll<HTMLElement>("tbody td"));
    expect(cells).toHaveLength(count);
    for (const cell of cells) {
      const mix = /bg-\[color-mix\(in_srgb,var\(--risk-level\)_(\d+)%,var\(--background\)\)\]/.exec(cell.className);
      if (!mix) throw new Error(`No fill in: ${cell.className}`);
      const level = colorOf(cell.style.getPropertyValue("--risk-level"));
      const fill = formatHex(interpolate([token("background"), level], "rgb")(Number(mix[1]) / 100));
      expect(wcagContrast(token("foreground"), fill)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
