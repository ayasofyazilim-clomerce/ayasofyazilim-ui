import * as React from "react";
import {
  act,
  createEvent,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToString } from "react-dom/server";
import { Dialog, DialogContent, DialogTitle } from "../components/dialog";
import { LineChart, type LineChartProps } from "../custom/charts/line-chart";

// ResponsiveContainer measures its parent, which is 0x0 in jsdom, so the chart gets a fixed size instead.
jest.mock("recharts", () => {
  const actual = jest.requireActual("recharts");
  const { cloneElement } = jest.requireActual("react");
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: React.ReactElement }) =>
      cloneElement(children, { width: 640, height: 360 }),
  };
});

const emptyState = { icon: null, title: "No readings", description: "" };
const lines = [
  {
    key: "north",
    label: "North",
    points: [
      { x: "2026-07-01", y: 10, note: "first" },
      { x: "2026-07-05", y: 0, note: "zero" },
      { x: "2026-07-20", y: 12, note: "last" },
    ],
  },
  {
    key: "south",
    label: "South",
    points: [
      { x: "2026-07-03", y: 20, note: "a" },
      { x: "2026-07-05", y: null, note: "b" },
      { x: "2026-07-10", y: 21, note: "c" },
    ],
  },
];
const band = {
  label: "Expected",
  points: [
    { x: "2026-07-01", min: 5, max: 40 },
    { x: "2026-07-05", min: 6, max: 41 },
    { x: "2026-07-10", min: null, max: null },
    { x: "2026-07-20", min: 7, max: 42 },
  ],
};

function chart(
  props: Partial<LineChartProps<(typeof lines)[0]["points"][0]>> = {},
) {
  return (
    <LineChart
      title="Readings"
      lines={lines}
      emptyState={emptyState}
      locale="en-US"
      timeZone="UTC"
      {...props}
    />
  );
}

const all = (root: ParentNode, what: string) => [
  ...root.querySelectorAll<SVGElement>(`[data-line-chart="${what}"]`),
];
const moves = (path: Element) => path.getAttribute("d")!.split("M").length - 1;
const arcs = (path: Element) => path.getAttribute("d")!.split("a").length - 1;
const svgOf = (root: ParentNode) =>
  root.querySelector<SVGSVGElement>("svg.recharts-surface")!;
const tooltip = (root: ParentNode) =>
  root.querySelector(".recharts-tooltip-wrapper")!;

async function press(root: ParentNode, key: string) {
  await act(async () => {
    fireEvent.keyDown(svgOf(root), { key });
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
}
async function focus(root: ParentNode) {
  await act(async () => {
    svgOf(root).focus();
    fireEvent.focus(svgOf(root));
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
}

async function openTable() {
  await userEvent.click(screen.getByRole("button", { name: "Show as table" }));
  return screen.getByRole("table");
}
const cells = (table: HTMLElement) =>
  within(table)
    .getAllByRole("row")
    .map((row) => [...row.children].map((cell) => cell.textContent));

describe("LineChart drawing", () => {
  it("draws each line from its own points, with a dot for every reading", () => {
    const { container } = render(chart({ band }));
    const [north, south] = all(container, "line");
    expect(moves(north!)).toBe(1);
    expect(moves(south!)).toBe(1);
    expect(all(container, "dots").map(arcs)).toEqual([6, 4]);
  });

  it("breaks a line at a null only when connectGaps is false", () => {
    const { container } = render(chart({ band, connectGaps: false }));
    const [north, south] = all(container, "line");
    // South has no reading on the 5th; North's dates never break it.
    expect(moves(north!)).toBe(1);
    expect(moves(south!)).toBe(2);
  });

  it("applies connectGaps to the band", () => {
    const joined = render(chart({ band }));
    expect(moves(all(joined.container, "band")[0]!)).toBe(1);
    const broken = render(chart({ band, connectGaps: false }));
    expect(moves(all(broken.container, "band")[0]!)).toBe(2);
  });

  it("draws a band without any line", () => {
    const { container } = render(chart({ lines: [], band }));
    expect(all(container, "band")).toHaveLength(1);
    expect(all(container, "line")).toHaveLength(0);
  });

  it("shows a single reading, without a dot of recharts", () => {
    const { container } = render(
      chart({
        lines: [
          {
            key: "a",
            label: "A",
            points: [{ x: "2026-07-01", y: 5, note: "" }],
          },
        ],
        band: {
          label: "Range",
          points: [{ x: "2026-07-01", min: 1, max: 9 }],
        },
      }),
    );
    expect(all(container, "dots").map(arcs)).toEqual([2]);
    // Recharts keeps its circles for a single date; they paint nothing.
    for (const circle of container.querySelectorAll("circle")) {
      expect(circle).toHaveAttribute("fill", "none");
      expect(circle).toHaveAttribute("stroke-opacity", "0");
    }
    expect(all(container, "band")[0]!.getAttribute("d")).toMatch(/^M/);
    // The name stands beside the reading, not across the chart at its right.
    const reading = /^M([\d.]+)/.exec(
      all(container, "dots")[0]!.getAttribute("d")!,
    )![1];
    const label = all(container, "label")[0]!;
    expect(label.querySelector("path")).toBeNull();
    expect(
      Number(label.querySelector("foreignObject")!.getAttribute("x")),
    ).toBeCloseTo(Number(reading) + 2.5 + 12);
  });

  it("keeps a line's colour and dash when another is hidden", async () => {
    const { container } = render(chart());
    const style = () => {
      const path = all(container, "line").at(-1)!;
      return [
        path.getAttribute("style"),
        path.getAttribute("stroke-dasharray"),
      ];
    };
    const before = style();
    await userEvent.click(screen.getByRole("button", { name: "North" }));
    expect(all(container, "line")).toHaveLength(1);
    expect(style()).toEqual(before);
  });

  it("uses a colour of the app as it is", () => {
    const { container } = render(
      chart({ lines: [{ ...lines[0]!, color: "rebeccapurple" }] }),
    );
    expect(all(container, "line")[0]!.style.stroke).toBe("rebeccapurple");
  });

  it("shows the empty state and no controls without any value", () => {
    render(chart({ lines: [{ key: "a", label: "A", points: [] }] }));
    expect(screen.getByText("No readings")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("puts the ticks in the given time zone", () => {
    const seen: string[] = [];
    render(
      chart({
        timeZone: "Asia/Kolkata",
        xAxisTickFormatter: (date) => {
          seen.push(date.toISOString());
          return date.toISOString();
        },
      }),
    );
    expect(seen.length).toBeGreaterThan(0);
    for (const tick of seen) expect(tick).toMatch(/T18:30:00\.000Z$/);
  });
});

describe("LineChart tooltip", () => {
  it("lists the lines in their order with the date, and shows a real 0", async () => {
    const { container } = render(chart({ band, valueSuffix: " °C" }));
    await focus(container);
    await waitFor(() =>
      expect(tooltip(container)).toHaveTextContent(
        "Jul 1, 2026Expected5 °C – 40 °CNorth10 °C",
      ),
    );
    await press(container, "ArrowRight");
    await press(container, "ArrowRight");
    expect(tooltip(container)).toHaveTextContent(
      "Jul 5, 2026Expected6 °C – 41 °CNorth0 °C",
    );
    expect(tooltip(container)).not.toHaveTextContent("South");
  });

  it("marks the date's readings with a dot, and clears all after the focus leaves", async () => {
    const { container } = render(chart({ band }));
    await focus(container);
    await press(container, "ArrowRight");
    const dots = () =>
      container.querySelectorAll(".recharts-active-dot").length;
    const cursor = () =>
      container.querySelectorAll(".recharts-tooltip-cursor").length;
    expect(dots()).toBeGreaterThan(0);
    expect(cursor()).toBe(1);
    await blur(container);
    expect(dots()).toBe(0);
    expect(cursor()).toBe(0);
    expect(tooltip(container)).toHaveTextContent("");
  });
});

describe("LineChart names and legend", () => {
  it("names the svg once, by the title, with description and caption", () => {
    const { container } = render(
      chart({ description: "Per day", caption: "Made-up numbers" }),
    );
    expect(screen.getAllByRole("img", { name: "Readings" })).toHaveLength(1);
    expect(svgOf(container)).toHaveAccessibleDescription(
      "Per day Made-up numbers",
    );
    expect(svgOf(container)).toHaveAttribute("tabindex", "0");
    expect(screen.queryByRole("figure")).not.toBeInTheDocument();
    expect(container.querySelectorAll("[aria-labelledby]")).toHaveLength(1);
  });

  it("keeps the card inside its parent, unless the app's class says otherwise", () => {
    const card = (root: ParentNode) => root.querySelector('[data-slot="card"]');
    const { container, rerender } = render(chart());
    // Without them a grid, flex or dialog parent makes the card as wide as its content.
    expect(card(container)).toHaveClass("min-w-0", "max-w-full");
    rerender(chart({ classNames: { card: { container: "shadow-none" } } }));
    expect(card(container)).toHaveClass("min-w-0", "max-w-full", "shadow-none");
    rerender(chart({ classNames: { card: { container: "max-w-md" } } }));
    expect(card(container)).toHaveClass("min-w-0", "max-w-md");
    expect(card(container)).not.toHaveClass("max-w-full");
  });

  it("draws the svg left-to-right, also in a right-to-left page", () => {
    const { container } = render(chart());
    expect(container.querySelector('[data-slot="chart"]')).toHaveClass(
      "[&_.recharts-surface]:[direction:ltr]",
    );
  });

  it("takes aria-label for a chart without a title", () => {
    render(chart({ title: undefined, "aria-label": "Temperatures" }));
    expect(
      screen.getByRole("img", { name: "Temperatures" }),
    ).toBeInTheDocument();
  });

  it("switches a line off and on with the keyboard", async () => {
    const { container } = render(chart());
    const button = screen.getByRole("button", { name: "North" });
    act(() => button.focus());
    await userEvent.keyboard("{Enter}");
    expect(button).toHaveAttribute("aria-pressed", "false");
    expect(all(container, "line")).toHaveLength(1);
    await userEvent.keyboard(" ");
    expect(button).toHaveAttribute("aria-pressed", "true");
    expect(all(container, "line")).toHaveLength(2);
  });

  it("switches the band off", async () => {
    const { container } = render(chart({ band }));
    await userEvent.click(screen.getByRole("button", { name: "Expected" }));
    expect(all(container, "band")).toHaveLength(0);
  });

  it("can bring a hidden line back when showLegend is false", async () => {
    const { container } = render(
      chart({ showLegend: false, defaultHiddenKeys: ["south"] }),
    );
    expect(all(container, "line")).toHaveLength(1);
    await userEvent.click(screen.getByRole("button", { name: "South" }));
    expect(all(container, "line")).toHaveLength(2);
  });

  it("has no legend with showLegend false while every line has its name", () => {
    render(chart({ showLegend: false }));
    expect(
      screen.queryByRole("group", { name: "Legend" }),
    ).not.toBeInTheDocument();
  });

  it("keeps the y axis when every line is hidden", async () => {
    const { container } = render(chart());
    const ticks = () =>
      [...container.querySelectorAll(".recharts-yAxis tspan")].map(
        (tick) => tick.textContent,
      );
    const before = ticks();
    await userEvent.click(screen.getByRole("button", { name: "North" }));
    await userEvent.click(screen.getByRole("button", { name: "South" }));
    expect(ticks()).toEqual(before);
  });

  it("writes the names at the ends, whole in a title", () => {
    const long = "A very long name of a place that does not fit";
    const { container } = render(
      chart({ lines: [{ ...lines[0]!, label: long }] }),
    );
    const label = all(container, "label")[0]!;
    expect(label.querySelector("[title]")).toHaveAttribute("title", long);
    expect(
      Number(label.querySelector("foreignObject")!.getAttribute("width")),
    ).toBeLessThanOrEqual(640 * 0.3);
  });

  it("draws a leader line to a name whose line ends early", () => {
    const { container } = render(chart());
    const [north, south] = all(container, "label");
    expect(north!.querySelector("path")).toBeNull();
    expect(south!.querySelector("path")).not.toBeNull();
  });

  it("shows the legend when not every name fits at the ends", () => {
    const many = Array.from({ length: 24 }, (_, i) => ({
      key: `k${i}`,
      label: `Line ${i}`,
      points: [{ x: "2026-07-01", y: i, note: "" }],
    }));
    const { container } = render(chart({ lines: many, showLegend: false }));
    expect(all(container, "label").length).toBeLessThan(24);
    expect(screen.getByRole("group", { name: "Legend" })).toBeInTheDocument();
  });

  it("shows no names when both are switched off", () => {
    const { container } = render(
      chart({ showLegend: false, lineLabels: false }),
    );
    expect(all(container, "label")).toHaveLength(0);
    expect(screen.queryByRole("group")).not.toBeInTheDocument();
  });
});

describe("LineChart below 480 px", () => {
  const sizes = { offsetWidth: 360, offsetHeight: 260 };
  beforeAll(() => {
    for (const [name, value] of Object.entries(sizes))
      Object.defineProperty(HTMLDivElement.prototype, name, {
        configurable: true,
        get: () => value,
      });
  });
  afterAll(() => {
    for (const name of Object.keys(sizes))
      delete (HTMLDivElement.prototype as unknown as Record<string, unknown>)[
        name
      ];
  });

  it("names the lines in the legend instead of at their ends", () => {
    const { container } = render(chart({ showLegend: false }));
    expect(all(container, "label")).toHaveLength(0);
    expect(screen.getByRole("group", { name: "Legend" })).toBeInTheDocument();
  });
});

describe("LineChart table", () => {
  it("has one row per date with every line, hidden ones too", async () => {
    render(chart({ band, defaultHiddenKeys: ["south"] }));
    expect(cells(await openTable())).toEqual([
      ["Date", "North", "South", "Expected, lowest", "Expected, highest"],
      ["Jul 1, 2026", "10", "–", "5", "40"],
      ["Jul 3, 2026", "–", "20", "–", "–"],
      ["Jul 5, 2026", "0", "–", "6", "41"],
      ["Jul 10, 2026", "–", "21", "–", "–"],
      ["Jul 20, 2026", "12", "–", "7", "42"],
    ]);
    expect(screen.getByRole("region", { name: "Readings" })).toHaveAttribute(
      "tabindex",
      "0",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Show as chart" }),
    );
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("takes every text from the props", async () => {
    render(
      chart({
        band,
        formatValue: (v) => `~${v}`,
        formatX: (date) => date.toISOString().slice(5, 10),
        labels: {
          showTable: "Tablo",
          showChart: "Grafik",
          date: "Tarih",
          lowest: "en az",
          highest: "en çok",
          legend: "Açıklama",
          missing: "yok",
        },
      }),
    );
    expect(screen.getByRole("group", { name: "Açıklama" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Tablo" }));
    expect(cells(screen.getByRole("table")).slice(0, 2)).toEqual([
      ["Tarih", "North", "South", "Expected, en az", "Expected, en çok"],
      ["07-01", "~10", "yok", "~5", "~40"],
    ]);
    expect(screen.getByRole("button", { name: "Grafik" })).toBeInTheDocument();
  });

  it("opens a reading with a button and gives back the app's own point", async () => {
    const onPointClick = jest.fn();
    render(chart({ onPointClick, defaultView: "table" }));
    await userEvent.click(
      screen.getByRole("button", { name: "North, Jul 5, 2026, 0" }),
    );
    expect(onPointClick).toHaveBeenCalledWith({
      lineKey: "north",
      point: lines[0]!.points[1],
    });
  });

  it("draws the cell with renderTableCell", () => {
    render(
      chart({
        defaultView: "table",
        renderTableCell: ({ point, text }) => (
          <a href={`#${point.note}`}>{text}</a>
        ),
      }),
    );
    expect(screen.getByRole("link", { name: "0" })).toHaveAttribute(
      "href",
      "#zero",
    );
  });

  it("writes the same dates on the server as in the browser", () => {
    const element = chart({ defaultView: "table", timeZone: "Asia/Kolkata" });
    const server = document.createElement("div");
    server.innerHTML = renderToString(element);
    const { container } = render(element);
    const dates = (root: ParentNode) =>
      [...root.querySelectorAll("tbody th")].map((cell) => cell.textContent);
    expect(dates(server)).toEqual(dates(container));
    expect(dates(server)[0]).toBe("Jul 1, 2026");
  });

  it("can leave out the switch", () => {
    render(chart({ showViewSwitch: false }));
    expect(
      screen.queryByRole("button", { name: "Show as table" }),
    ).not.toBeInTheDocument();
  });
});

describe("LineChart click on a point", () => {
  // jsdom has no layout: the drawing is placed at 0,0 in its own size.
  function place(svg: SVGSVGElement) {
    svg.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 640, height: 360 }) as DOMRect;
  }

  it("opens the reading near the pointer, and nothing elsewhere", () => {
    const onPointClick = jest.fn();
    const { container } = render(chart({ onPointClick }));
    place(svgOf(container));
    const hit = all(container, "hit")[0]!;
    // The first arc of a line's dots starts 2.5 px left of its first reading.
    const [, x, y] = /^M([\d.]+),([\d.]+)/.exec(
      all(container, "dots")[0]!.getAttribute("d")!,
    )!;
    fireEvent.click(hit, { clientX: +x! + 2.5 + 8, clientY: +y! });
    expect(onPointClick).toHaveBeenLastCalledWith({
      lineKey: "north",
      point: lines[0]!.points[0],
    });
    onPointClick.mockClear();
    fireEvent.click(hit, { clientX: +x! + 40, clientY: +y! + 40 });
    expect(onPointClick).not.toHaveBeenCalled();
  });

  const dotsAt = (root: ParentNode, line: number) =>
    [
      .../M([\d.]+),([\d.]+)/g[Symbol.matchAll](
        all(root, "dots")[line]!.getAttribute("d")!,
      ),
    ].map((m) => ({ clientX: +m[1]! + 2.5, clientY: +m[2]! }));

  it("tells the second line's reading by its own key, and skips a hidden line", async () => {
    const onPointClick = jest.fn();
    const { container } = render(chart({ onPointClick }));
    place(svgOf(container));
    const [first] = dotsAt(container, 1);
    fireEvent.click(all(container, "hit")[0]!, first!);
    expect(onPointClick).toHaveBeenLastCalledWith({
      lineKey: "south",
      point: lines[1]!.points[0],
    });
    onPointClick.mockClear();
    await userEvent.click(screen.getByRole("button", { name: "South" }));
    place(svgOf(container));
    fireEvent.click(all(container, "hit")[0]!, first!);
    expect(onPointClick).not.toHaveBeenCalled();
  });

  it("has no click area without the callback", () => {
    const { container } = render(chart());
    expect(all(container, "hit")).toHaveLength(0);
  });
});

// jsdom puts the chart at 0,0, and gives a mouse event no page position.
async function hover(root: ParentNode, x: number) {
  const target = root.querySelector(".recharts-wrapper")!;
  const move = createEvent.mouseMove(target);
  Object.defineProperties(move, {
    pageX: { value: x },
    pageY: { value: 100 },
  });
  await act(async () => {
    fireEvent(target, move);
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
}
/** One focus event, as a browser gives; `focus` above fires a second one. */
async function focusOnce(root: ParentNode) {
  await act(async () => {
    svgOf(root).focus();
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
}
/** A pointer down at `x`. jsdom has no `PointerEvent`, and the one Testing Library makes instead has no position. */
function pointerDown(root: ParentNode, x = 570) {
  const event = { bubbles: true, clientX: x, clientY: 100 };
  fireEvent(svgOf(root), new MouseEvent("pointerdown", event));
}
/** What a mouse press does: the pointer goes down, then the chart takes the focus. */
async function pointerFocus(root: ParentNode, x?: number) {
  pointerDown(root, x);
  await focusOnce(root);
}
async function blur(root: ParentNode) {
  await act(async () => {
    svgOf(root).blur();
    fireEvent.blur(svgOf(root));
    // The tooltip closes a moment after the blur.
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
}

describe("LineChart focus", () => {
  // jsdom has no `pageX`, which recharts reads.
  beforeAll(() => {
    Object.defineProperty(MouseEvent.prototype, "pageX", {
      configurable: true,
      get(this: MouseEvent) {
        return this.clientX;
      },
    });
    Object.defineProperty(MouseEvent.prototype, "pageY", {
      configurable: true,
      get(this: MouseEvent) {
        return this.clientY;
      },
    });
  });
  afterAll(() => {
    const event = MouseEvent.prototype as { pageX?: number; pageY?: number };
    delete event.pageX;
    delete event.pageY;
  });

  it("keeps the date under the pointer when a press focuses the chart", async () => {
    const { container } = render(chart());
    await hover(container, 570);
    expect(tooltip(container)).toHaveTextContent("Jul 20, 2026");
    await pointerFocus(container);
    expect(tooltip(container)).toHaveTextContent("Jul 20, 2026");
  });

  it("moves with the arrows from the date on screen after a click", async () => {
    const { container } = render(chart());
    await hover(container, 570);
    await pointerFocus(container);
    fireEvent.click(svgOf(container));
    await press(container, "ArrowLeft");
    expect(tooltip(container)).toHaveTextContent("Jul 10, 2026");
    await press(container, "ArrowRight");
    expect(tooltip(container)).toHaveTextContent("Jul 20, 2026");
  });

  it("starts at the first date for the keyboard, also after a press without a click", async () => {
    const { container } = render(chart());
    pointerDown(container);
    fireEvent.keyDown(document.body, { key: "Tab" });
    await focusOnce(container);
    expect(tooltip(container)).toHaveTextContent("Jul 1, 2026");
  });

  it("lets the focus of a press reach the page", async () => {
    const around = jest.fn();
    const onPage = jest.fn();
    document.addEventListener("focusin", onPage);
    const { container } = render(<div onFocus={around}>{chart()}</div>);
    await hover(container, 570);
    await pointerFocus(container);
    document.removeEventListener("focusin", onPage);
    expect(around).toHaveBeenCalled();
    expect(onPage).toHaveBeenCalled();
    expect(tooltip(container)).toHaveTextContent("Jul 20, 2026");
  });

  it("shows the date under a press that no move came before, as a first tap", async () => {
    const { container } = render(chart());
    await pointerFocus(container);
    expect(tooltip(container)).toHaveTextContent("Jul 20, 2026");
  });

  it("shows no date for a press beside them, and the arrows still work", async () => {
    const { container } = render(chart());
    await pointerFocus(container, 5);
    expect(tooltip(container)).toHaveTextContent("");
    await press(container, "ArrowRight");
    expect(tooltip(container)).toHaveTextContent("Jul 3, 2026");
  });

  it.each([
    ["a click that gave no focus", fireEvent.click],
    ["a cancelled press", fireEvent.pointerCancel],
    ["a press and a blur", fireEvent.blur],
  ])("forgets the pointer after %s", async (_, end) => {
    const { container } = render(chart());
    pointerDown(container);
    // React hears a blur as `focusout`.
    if (end === fireEvent.blur) fireEvent.focusOut(svgOf(container));
    else end(svgOf(container));
    await focusOnce(container);
    expect(tooltip(container)).toHaveTextContent("Jul 1, 2026");
  });

  it("keeps the date on screen for a focus that comes back", async () => {
    const { container } = render(chart());
    await hover(container, 570);
    await pointerFocus(container);
    fireEvent.click(svgOf(container));
    await blur(container);
    await focusOnce(container);
    expect(tooltip(container)).toHaveTextContent("Jul 20, 2026");
  });

  it("stays open when the focus or the pointer is back before it closes", async () => {
    const { container } = render(chart());
    await focusOnce(container);
    for (const back of [
      () => fireEvent.focusIn(svgOf(container)),
      () => fireEvent.pointerMove(svgOf(container)),
    ]) {
      await act(async () => {
        fireEvent.focusOut(svgOf(container));
        back();
        await new Promise((resolve) => setTimeout(resolve, 30));
      });
      expect(tooltip(container)).toHaveTextContent("Jul 1, 2026");
    }
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("keeps one closing timer for two blurs", async () => {
    const { container } = render(chart());
    await focusOnce(container);
    jest.useFakeTimers();
    fireEvent.focusOut(svgOf(container));
    const timers = jest.getTimerCount();
    fireEvent.focusOut(svgOf(container));
    expect(jest.getTimerCount()).toBe(timers);
  });

  it("closes nothing after unmount", async () => {
    const { container, unmount } = render(chart());
    await focusOnce(container);
    jest.useFakeTimers();
    fireEvent.focusOut(svgOf(container));
    expect(jest.getTimerCount()).toBeGreaterThan(0);
    const clear = jest.spyOn(globalThis, "clearTimeout");
    unmount();
    expect(clear).toHaveBeenCalled();
    clear.mockRestore();
  });

  it("keeps one key listener for any number of presses, and none after unmount", () => {
    const listening = new Set<unknown>();
    const add = jest
      .spyOn(window, "addEventListener")
      .mockImplementation((type, listener) => {
        if (type === "keydown") listening.add(listener);
      });
    const remove = jest
      .spyOn(window, "removeEventListener")
      .mockImplementation((type, listener) => {
        if (type === "keydown") listening.delete(listener);
      });
    const { container, unmount } = render(chart());
    for (let i = 0; i < 50; i++) pointerDown(container);
    expect(listening.size).toBe(1);
    unmount();
    expect(listening.size).toBe(0);
    add.mockRestore();
    remove.mockRestore();
  });

  it("opens again for a focus and for a pointer after the focus left", async () => {
    const { container } = render(chart());
    await focus(container);
    await blur(container);
    expect(tooltip(container)).toHaveTextContent("");
    await focus(container);
    expect(tooltip(container)).toHaveTextContent("Jul 1, 2026");
    await blur(container);
    fireEvent.pointerMove(svgOf(container));
    await hover(container, 570);
    expect(tooltip(container)).toHaveTextContent("Jul 20, 2026");
  });
});

describe("LineChart axis texts", () => {
  const small = (values: number[]) => [
    {
      key: "a",
      label: "A",
      points: values.map((y, i) => ({
        x: `2026-07-0${i + 1}`,
        y,
        note: "",
      })),
    },
  ];
  const yTicks = (root: ParentNode) =>
    [...root.querySelectorAll(".recharts-yAxis text")].map(
      (tick) => tick.textContent,
    );

  it.each([
    [[0.00001, 0.00002, 0.00003]],
    [[1.00001, 1.00002, 1.00003]],
    [[0.00001, 100]],
  ])("never writes two ticks alike, nor a small value as 0: %j", async (v) => {
    const { container } = render(chart({ lines: small(v) }));
    const ticks = yTicks(container);
    expect(ticks.length).toBeGreaterThan(1);
    expect(new Set(ticks).size).toBe(ticks.length);
    const table = cells(await openTable());
    expect(table[1]![1]).toBe(String(v[0]!.toFixed(5)));
  });

  it("writes the ticks with yAxisTickFormatter", () => {
    const { container } = render(
      chart({ yAxisTickFormatter: (v: number) => `${v} m` }),
    );
    for (const tick of yTicks(container)) expect(tick).toMatch(/\sm$/);
  });

  it("writes the numbers in a changed locale", async () => {
    const values = small([1.5, 2.5]);
    const { container, rerender } = render(chart({ lines: values }));
    expect(yTicks(container)).toContain("1.5");
    rerender(chart({ lines: values, locale: "de-DE" }));
    expect(yTicks(container)).toContain("1,5");
  });

  it("keeps a tick's text with spaces on one line", () => {
    // jsdom measures nothing, so recharts would never break a text: its measuring span gets a width.
    const rect = HTMLElement.prototype.getBoundingClientRect;
    const measure = jest
      .spyOn(HTMLElement.prototype, "getBoundingClientRect")
      .mockImplementation(function (this: HTMLElement) {
        return this.id === "recharts_measurement_span"
          ? ({ width: this.textContent!.length * 8, height: 16 } as DOMRect)
          : rect.call(this);
      });
    const { container } = render(
      chart({
        lines: small([1200000, 9800000]),
        yAxisTickFormatter: (v: number) => `${v.toLocaleString("en")} EUR`,
      }),
    );
    measure.mockRestore();
    const ticks = [...container.querySelectorAll(".recharts-yAxis text")];
    expect(ticks.length).toBeGreaterThan(1);
    for (const tick of ticks) {
      expect(tick.querySelectorAll("tspan")).toHaveLength(1);
      expect(tick.textContent).toMatch(/\d\u00a0EUR$/);
    }
  });

  describe("width", () => {
    const measure = SVGElement.prototype as unknown as {
      getComputedTextLength?: () => number;
    };
    beforeAll(() => {
      measure.getComputedTextLength = () => 90;
    });
    afterAll(() => {
      delete measure.getComputedTextLength;
    });

    it("widens the y axis to its longest text, and settles", () => {
      const commits = jest.fn();
      const format = jest.fn((v: number) => `${v} million`);
      const { container } = render(
        <React.Profiler id="chart" onRender={commits}>
          {chart({ yLabel: "Sum", yAxisTickFormatter: format })}
        </React.Profiler>,
      );
      const axis = container.querySelector(".recharts-yAxis line")!;
      // 90 px of text, 14 px for the tick and 20 px for the label.
      expect(Number(axis.getAttribute("x1"))).toBeGreaterThanOrEqual(124);
      expect(commits.mock.calls.length).toBeLessThanOrEqual(6);
    });
  });

  it("leaves room for half of the last date's text when lines have no names", () => {
    const { container } = render(
      chart({
        lineLabels: false,
        xAxisTickFormatter: () => "a text of 26 characters...",
      }),
    );
    const line = container.querySelector(".recharts-xAxis line")!;
    expect(Number(line.getAttribute("x2"))).toBeLessThanOrEqual(640 - 91);
  });
});

describe("LineChart in a dialog", () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it("lets the focus leave the chart for the legend and go back", async () => {
    render(
      <Dialog defaultOpen>
        <DialogContent aria-describedby={undefined}>
          <DialogTitle>Readings dialog</DialogTitle>
          {chart()}
        </DialogContent>
      </Dialog>,
    );
    const dialog = screen.getByRole("dialog");
    const svg = svgOf(dialog);
    const before = screen.getByRole("button", { name: "Show as table" });
    const legend = screen.getByRole("button", { name: "North" });
    // A browser takes the focus away first: the page's observers run while `body` has it, and the dialog takes it back
    // if they saw nodes go. jsdom's `focus()` gives them no such moment, so the two steps are taken one by one.
    const move = async (to: HTMLElement) => {
      await focusOnce(dialog);
      expect(dialog.querySelector(".recharts-active-dot")).not.toBeNull();
      // Held back, so the close can't run before the next element has the focus, as in a browser.
      jest.useFakeTimers({ doNotFake: ["queueMicrotask"] });
      await act(async () => {
        svg.blur();
        await Promise.resolve();
      });
      expect(document.activeElement).toBe(document.body);
      to.focus();
      expect(document.activeElement).toBe(to);
      await act(async () => {
        jest.advanceTimersByTime(30);
      });
      jest.useRealTimers();
      expect(dialog.querySelector(".recharts-active-dot")).toBeNull();
    };
    await move(legend);
    await move(before);
  });
});
