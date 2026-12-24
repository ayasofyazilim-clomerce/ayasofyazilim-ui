import fs from "node:fs";
import path from "node:path";
import React from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToString } from "react-dom/server";
import { formatHex, interpolate, wcagContrast } from "culori";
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
const legend = () => texts(slot("legend")[0]?.children ?? []);

describe("RiskMatrix", () => {
  it("renders on the server", () => {
    const html = renderToString(<Matrix items={itemsOf(upTo(4))} />);
    expect(html).toContain("Severity");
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
