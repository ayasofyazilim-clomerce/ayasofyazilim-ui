import * as React from "react";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { getViewportForBounds } from "@xyflow/react";
import { RelationCanvas } from "@ayasofyazilim-clomerce/ui/custom/relation-canvas";
import { boxOf } from "@ayasofyazilim-clomerce/ui/custom/relation-canvas/flow";
import {
  layoutGraph,
  type RelationCanvasCard,
  type RelationCanvasFrame,
  type RelationCanvasGraph,
} from "@ayasofyazilim-clomerce/ui/custom/relation-canvas/graph";
import {
  mockReactFlow,
  setCanvasSize,
  setChipsHeight,
  setPanelHeight,
} from "./helpers/react-flow";

beforeAll(() => {
  mockReactFlow();
  window.matchMedia = ((query: string) => ({
    matches: query.includes("reduce"),
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
});

beforeEach(() => {
  setCanvasSize(1200, 800);
  setPanelHeight(1);
  setChipsHeight(40);
});

/** A root with one frame of 3 by 3 cards to its right: 1450 by 268 px. */
const graph: RelationCanvasGraph = {
  root: { id: "r", group: "a", title: "Root", status: "ok", tone: "success" },
  groups: [{ id: "a", title: "A" }],
  frames: [
    {
      id: "f",
      group: "a",
      title: "F",
      side: "right",
      depth: 1,
      lane: "a",
      columns: 4,
      cards: Array.from({ length: 9 }, (_, i) => ({
        id: `c${i}`,
        group: "a",
        title: `Card ${i}`,
        status: "ok",
        tone: "success" as const,
      })),
    },
  ],
  links: [],
};

const transform = (container: HTMLElement) =>
  container.querySelector<HTMLElement>(".react-flow__viewport")?.style
    .transform;

const shown = ({ x, y, zoom }: { x: number; y: number; zoom: number }) =>
  `translate(${x}px,${y}px) scale(${zoom})`;

/** React Flow's own fit, as `fitView` worked it out. */
const everything = (width: number, height: number) =>
  shown(
    getViewportForBounds(
      { x: 0, y: -134, width: 1450, height: 268 },
      width,
      height,
      0.15,
      1,
      { top: 60, bottom: 64, left: 20, right: 20 },
    ),
  );

describe("RelationCanvas's opening view", () => {
  it("fits everything on a wide canvas", async () => {
    const { container } = render(<RelationCanvas graph={graph} />);
    await waitFor(() =>
      expect(transform(container)).toBe(everything(1200, 800)),
    );
  });

  it("fits everything once a canvas mounted hidden is shown", async () => {
    setCanvasSize(0, 0);
    const { container } = render(
      <React.StrictMode>
        <RelationCanvas graph={graph} />
      </React.StrictMode>,
    );
    await act(() => new Promise((done) => setTimeout(done, 50)));
    act(() => setCanvasSize(1000, 700));
    await waitFor(() =>
      expect(transform(container)).toBe(everything(1000, 700)),
    );
  });
});

const card = (
  id: string,
  tone: RelationCanvasCard["tone"] = "success",
): RelationCanvasCard => ({
  id,
  group: "a",
  title: id,
  status: tone,
  tone,
});

const frame = (
  id: string,
  cards: RelationCanvasCard[],
  more: Partial<RelationCanvasFrame> = {},
): RelationCanvasFrame => ({
  id,
  group: "a",
  title: id,
  side: "right",
  depth: 1,
  lane: id,
  columns: 1,
  cards,
  ...more,
});

const cards = (count: number, prefix = "c") =>
  Array.from({ length: count }, (_, i) => card(`${prefix}${i}`));

const board = (
  frames: RelationCanvasFrame[],
  root: RelationCanvasCard | null = card("root"),
): RelationCanvasGraph => ({
  root: root ?? undefined,
  groups: [
    { id: "a", title: "Group A" },
    { id: "b", title: "Group B" },
  ],
  frames,
  links: [],
});

const viewport = (container: HTMLElement) => {
  const [x, y, zoom] = (transform(container) ?? "")
    .match(/-?[\d.]+(e-?\d+)?/g)!
    .map(Number);
  return { x: x!, y: y!, zoom: zoom! };
};

/** Where the middle of a card is on the canvas. */
function middle(
  container: HTMLElement,
  data: RelationCanvasGraph,
  id: string,
  expanded = new Set<string>(),
) {
  const box = boxOf(layoutGraph(data, expanded), id)!;
  const { x, y, zoom } = viewport(container);
  return {
    x: x + (box.x + box.width / 2) * zoom,
    y: y + (box.y + box.height / 2) * zoom,
  };
}

async function open(
  data: RelationCanvasGraph,
  size = { width: 390, height: 600 },
  props: Partial<React.ComponentProps<typeof RelationCanvas>> = {},
) {
  setCanvasSize(size.width, size.height);
  const result = render(<RelationCanvas graph={data} {...props} />);
  await waitFor(() =>
    expect(transform(result.container)).not.toBe("translate(0px,0px) scale(1)"),
  );
  return result;
}

/** d3, which pans the canvas, can't handle jsdom's mouse events. */
async function press(user: UserEvent, button: HTMLElement) {
  button.focus();
  await user.keyboard("{Enter}");
}

const fitButton = () =>
  screen.getByRole("button", { name: "Fit everything on the screen" });

const resize = (width: number, height: number) =>
  act(async () => {
    setCanvasSize(width, height);
    await new Promise((done) => setTimeout(done, 20));
  });

describe("RelationCanvas on a narrow canvas", () => {
  const plain = board([frame("f", cards(9), { columns: 4 })]);

  it("opens on the root at a size that can be read", async () => {
    const { container } = await open(plain);
    expect(viewport(container).zoom).toBe(0.9);
    expect(middle(container, plain, "root").x).toBeCloseTo(195);
  });

  it("opens on a red card before an amber one", async () => {
    const data = board([
      frame("f", [card("a"), card("amber", "warning")]),
      frame("g", [card("red", "destructive")]),
    ]);
    const { container } = await open(data);
    expect(middle(container, data, "red").x).toBeCloseTo(195);
  });

  it("does not count the root as needing attention", async () => {
    const data = board(
      [frame("f", [card("a"), card("amber", "warning")])],
      card("root", "destructive"),
    );
    const { container } = await open(data);
    expect(middle(container, data, "amber").x).toBeCloseTo(195);
  });

  it("opens on the selected card, and passes it over once filtered out", async () => {
    const chosen = { ...card("chosen"), group: "b" };
    const data = board([
      frame("f", [card("red", "destructive")]),
      frame("g", [chosen], { group: "b", depth: 2 }),
    ]);
    const view = { selected: "chosen", attention: false, hiddenGroups: [] };
    const { container, rerender } = await open(data, undefined, { view });
    expect(middle(container, data, "chosen").x).toBeCloseTo(195);
    rerender(
      <RelationCanvas graph={data} view={{ ...view, hiddenGroups: ["b"] }} />,
    );
    await waitFor(() =>
      expect(
        middle(container, { ...data, frames: [data.frames[0]!] }, "red").x,
      ).toBeCloseTo(195),
    );
  });

  it("does not aim at a card held back behind Show more", async () => {
    const data = board([
      frame("f", [...cards(14), card("red", "destructive")]),
    ]);
    const { container } = await open(data);
    expect(middle(container, data, "root").x).toBeCloseTo(195);
  });

  it("is narrow below 640 px", async () => {
    const at639 = await open(plain, { width: 639, height: 600 });
    expect(viewport(at639.container).zoom).toBe(0.9);
    at639.unmount();
    const at640 = await open(plain, { width: 640, height: 600 });
    expect(transform(at640.container)).toBe(everything(640, 600));
  });

  it("fits everything that can be read as a whole", async () => {
    const data = board([frame("f", cards(1))], null);
    const { container } = await open(data);
    expect(viewport(container).zoom).toBe(1);
  });

  it("opens on the first card of frames with no root", async () => {
    const data = board([frame("f", cards(9)), frame("g", cards(9, "d"))], null);
    const { container } = await open(data);
    expect(middle(container, data, "c0").x).toBeCloseTo(195);
  });

  it("aligns a frame without cards by its title", async () => {
    const data = board(
      [
        frame("f", [], { error: "No." }),
        frame("g", [], { error: "No." }),
        frame("h", [], { error: "No." }),
        frame("i", [], { error: "No." }),
      ],
      null,
    );
    const { container } = await open(data, { width: 320, height: 300 });
    const box = layoutGraph(data).frames[0]!;
    const { x, y, zoom } = viewport(container);
    expect(zoom).toBe(0.9);
    expect(x + box.x * zoom).toBeCloseTo(20);
    expect(y + box.y * zoom).toBeCloseTo(60);
  });

  it("shows everything with one press, and comes back after a filter", async () => {
    const user = userEvent.setup();
    const { container } = await open(plain);
    await press(user, fitButton());
    await waitFor(() =>
      expect(transform(container)).toBe(everything(390, 600)),
    );
    await press(user, screen.getByRole("button", { name: "Group B" }));
    await waitFor(() => expect(viewport(container).zoom).toBe(0.9));
  });

  it("keeps the person's view when the phone is turned", async () => {
    const user = userEvent.setup();
    const { container } = await open(plain);
    await press(user, fitButton());
    const chosen = transform(container);
    await resize(600, 390);
    expect(transform(container)).toBe(chosen);
  });

  it("follows a new width until the person moves the view", async () => {
    const { container } = await open(plain);
    const first = transform(container);
    await resize(390, 500);
    expect(transform(container)).toBe(first);
    await resize(844, 390);
    await waitFor(() =>
      expect(transform(container)).toBe(everything(844, 390)),
    );
  });

  it("keeps the pressed place in view through Show more and Show fewer", async () => {
    const user = userEvent.setup();
    const data = board([frame("f", cards(40)), frame("g", cards(3, "d"))]);
    const { container } = await open(data);
    const at = (id: string, expanded?: Set<string>) =>
      middle(container, data, id, expanded);
    const all = new Set(["f"]);
    // Focus first: it brings the button into view, before the press.
    const more = screen.getByRole("button", { name: "Show 28 more" });
    act(() => more.focus());
    const title = at("frame:f");
    await user.keyboard("{Enter}");
    await waitFor(() => expect(at("frame:f", all).y).toBeCloseTo(title.y));
    const fewer = screen.getByRole("button", { name: "Show fewer" });
    act(() => fewer.focus());
    const toggle = at("toggle:f", all);
    await user.keyboard("{Enter}");
    await waitFor(() => expect(at("toggle:f").y).toBeCloseTo(toggle.y));
    expect(viewport(container).zoom).toBe(0.9);
  });

  it("moves to a frame's title and a Show more button the keyboard reaches", async () => {
    const data = board([
      frame("f", cards(20), { href: "/f" }),
      frame("g", cards(3, "d"), { href: "/g" }),
    ]);
    const { container } = await open(data);
    act(() => screen.getByRole("link", { name: "g" }).focus());
    await waitFor(() => {
      const { y } = middle(container, data, "frame:g");
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(600);
    });
    act(() => screen.getByRole("button", { name: "Show 8 more" }).focus());
    await waitFor(() => {
      const { x } = middle(container, data, "toggle:f");
      expect(x).toBeGreaterThan(0);
      expect(x).toBeLessThan(390);
    });
  });

  it("puts a frame chosen in the root's details at the top, readable", async () => {
    const user = userEvent.setup();
    const data = board([frame("f", cards(9))]);
    const { container } = await open(data, undefined, {
      defaultView: { selected: "root" },
    });
    await press(user, fitButton());
    await press(user, screen.getByRole("button", { name: /^f\b/ }));
    const box = layoutGraph(data).frames[0]!;
    await waitFor(() => {
      const { x, y, zoom } = viewport(container);
      expect(zoom).toBe(0.9);
      expect(x + box.x * zoom).toBeCloseTo(20);
      expect(y + box.y * zoom).toBeCloseTo(60);
    });
  });

  it("holds the button of a frame the selected card opened, once closed", async () => {
    const user = userEvent.setup();
    const data = board([frame("f", cards(20)), frame("g", cards(3, "d"))]);
    const { container } = await open(data, undefined, {
      defaultView: { selected: "c18" },
    });
    const fewer = screen.getByRole("button", { name: "Show fewer" });
    act(() => fewer.focus());
    const toggle = middle(container, data, "toggle:f", new Set(["f"]));
    await user.keyboard("{Enter}");
    await waitFor(() =>
      expect(middle(container, data, "toggle:f").y).toBeCloseTo(toggle.y),
    );
  });
});

/** Lets a move that has a duration finish. */
const settle = () => act(() => new Promise((done) => setTimeout(done, 400)));

/** Half a card at 90 %. */
const HALF = { width: 115.2, height: 28.8 };

describe("RelationCanvas's view with a card selected", () => {
  const data = board([frame("f", cards(9), { columns: 4 })]);
  const view = (selected: string | null) => ({
    selected,
    attention: false,
    hiddenGroups: [],
  });

  it("stays clear of the panel when the phone is turned", async () => {
    const { container } = await open(
      data,
      { width: 390, height: 844 },
      {
        view: view("c6"),
      },
    );
    await resize(844, 390);
    await settle();
    const { zoom } = viewport(container);
    // The panel takes 376 px on the right of a canvas this wide.
    expect(middle(container, data, "c6").x + 128 * zoom).toBeLessThanOrEqual(
      844 - 376,
    );
  });

  it("stays above a bottom panel when a small phone is turned", async () => {
    // Below `md` the panel stays along the bottom, however wide the canvas.
    const window768 = window.innerWidth;
    window.innerWidth = 640;
    setPanelHeight(192);
    try {
      const { container } = await open(
        data,
        { width: 320, height: 640 },
        { view: view("c6") },
      );
      await resize(640, 320);
      await settle();
      const { zoom } = viewport(container);
      expect(middle(container, data, "c6").y + 32 * zoom).toBeLessThanOrEqual(
        320 - 216,
      );
    } finally {
      window.innerWidth = window768;
    }
  });

  it("opens above a panel along the bottom", async () => {
    setPanelHeight(300);
    const { container } = await open(data, undefined, { view: view("c6") });
    await settle();
    expect(middle(container, data, "c6").y + HALF.height).toBeLessThanOrEqual(
      600 - 324,
    );
  });

  it("brings a card chosen later above the panel", async () => {
    setPanelHeight(300);
    const { container, rerender } = await open(data, undefined, {
      view: view(null),
    });
    rerender(<RelationCanvas graph={data} view={view("c8")} />);
    await settle();
    expect(middle(container, data, "c8").y + HALF.height).toBeLessThanOrEqual(
      600 - 324,
    );
  });

  it("opens a wide canvas without room for the panel", async () => {
    const { container } = await open(
      graph,
      { width: 1200, height: 800 },
      { view: view("r") },
    );
    await settle();
    expect(transform(container)).toBe(everything(1200, 800));
  });
});

describe("RelationCanvas after the person has moved the view", () => {
  const data = board([frame("f", cards(9), { columns: 4, href: "/f" })]);
  const more = board([
    frame("f", cards(9), { columns: 4, href: "/f" }),
    frame("g", [card("red", "destructive")]),
  ]);

  /** Turns the phone, and says whether the view stayed. */
  async function stays(container: HTMLElement) {
    await settle();
    const before = transform(container);
    await resize(600, 390);
    await settle();
    return transform(container) === before;
  }

  const zoomIn = (user: UserEvent) =>
    press(user, screen.getByRole("button", { name: "Zoom in" }));

  it("takes new frames into the view until then", async () => {
    const { container, rerender } = await open(data);
    rerender(<RelationCanvas graph={more} />);
    await settle();
    expect(middle(container, more, "red").x).toBeCloseTo(195);
  });

  it("keeps the view over new frames after a zoom button", async () => {
    const user = userEvent.setup();
    const { container, rerender } = await open(data);
    await zoomIn(user);
    await settle();
    const before = transform(container);
    rerender(<RelationCanvas graph={more} />);
    await settle();
    expect(transform(container)).toBe(before);
  });

  it("keeps it on a turn after a zoom button", async () => {
    const user = userEvent.setup();
    const { container } = await open(data);
    await zoomIn(user);
    expect(await stays(container)).toBe(true);
  });

  it("keeps it on a turn after the wheel or a drag", async () => {
    const { container } = await open(data);
    fireEvent.wheel(container.querySelector(".react-flow__pane")!, {
      deltaY: -100,
    });
    expect(await stays(container)).toBe(true);
  });

  it("keeps it on a turn after a focus moved it", async () => {
    const { container } = await open(data);
    act(() => screen.getByRole("link", { name: "f" }).focus());
    expect(await stays(container)).toBe(true);
  });

  it("keeps it on a turn after a frame was chosen", async () => {
    const user = userEvent.setup();
    const { container } = await open(data, undefined, {
      defaultView: { selected: "root" },
    });
    await press(user, screen.getByRole("button", { name: /^f\b/ }));
    expect(await stays(container)).toBe(true);
  });

  it("keeps it on a turn after a selection moved it", async () => {
    const { container, rerender } = await open(data);
    rerender(
      <RelationCanvas
        graph={data}
        view={{ selected: "c8", attention: false, hiddenGroups: [] }}
      />,
    );
    expect(await stays(container)).toBe(true);
  });

  it("follows again once a filter has arranged the view", async () => {
    const user = userEvent.setup();
    const { container } = await open(data);
    await zoomIn(user);
    await settle();
    await press(user, screen.getByRole("button", { name: "Group B" }));
    expect(await stays(container)).toBe(false);
  });

  it("moves nothing from one wide width to another", async () => {
    const { container } = await open(data, { width: 1200, height: 800 });
    const before = transform(container);
    await resize(1000, 800);
    await settle();
    expect(transform(container)).toBe(before);
  });

  it("keeps the view when every group is switched off", async () => {
    const bare = board([frame("f", cards(9))], null);
    const { container, rerender } = await open(bare);
    const before = transform(container);
    rerender(
      <RelationCanvas
        graph={bare}
        view={{ selected: null, attention: false, hiddenGroups: ["a"] }}
      />,
    );
    await settle();
    expect(transform(container)).toBe(before);
  });

  it("marks a canvas as narrow below 640 px", async () => {
    const narrow = await open(data, { width: 639, height: 600 });
    expect(narrow.container.firstChild).toHaveAttribute("data-narrow");
    narrow.unmount();
    const wide = await open(data, { width: 640, height: 600 });
    expect(wide.container.firstChild).not.toHaveAttribute("data-narrow");
  });
});

describe("RelationCanvas and its rows of chips", () => {
  // Taller than the canvas is wide, so the height decides the zoom.
  const tall = board([frame("f", cards(8))]);
  /** Where rows of chips 400 px high leave the drawing: 16 px below them. */
  const BELOW = 420;
  const top = (container: HTMLElement, id: string) =>
    middle(container, tall, id).y - 32 * viewport(container).zoom;
  const drawingTop = (container: HTMLElement) => {
    const layout = layoutGraph(tall, new Set());
    const { y, zoom } = viewport(container);
    return (
      y + Math.min(layout.root!.y, ...layout.frames.map((f) => f.y)) * zoom
    );
  };
  const view = (selected: string | null) => ({
    selected,
    attention: false,
    hiddenGroups: [],
  });
  const chips = () => screen.getByRole("group", { name: "Groups" });

  it("keeps 60 px for one row", async () => {
    const { container } = await open(tall, { width: 1000, height: 300 });
    expect(drawingTop(container)).toBeCloseTo(60, 0);
  });

  it("fits everything below the rows of a wide canvas", async () => {
    setChipsHeight(400);
    const user = userEvent.setup();
    const { container } = await open(tall, { width: 1000, height: 640 });
    await press(user, fitButton());
    await settle();
    expect(drawingTop(container)).toBeGreaterThanOrEqual(BELOW - 1);
  });

  it("brings a chosen card below the rows and beside the panel", async () => {
    // One row as it opens; the panel then takes width and the chips wrap.
    const { container, rerender } = await open(
      tall,
      { width: 1000, height: 640 },
      { view: view(null) },
    );
    setChipsHeight(400);
    rerender(<RelationCanvas graph={tall} view={view("c0")} />);
    await settle();
    expect(top(container, "c0")).toBeGreaterThanOrEqual(BELOW - 1);
    expect(middle(container, tall, "c0").x).toBeLessThan(1000 - 376);
  });

  it("centres a card in the width the panel leaves", async () => {
    const { container, rerender } = await open(
      tall,
      { width: 1000, height: 640 },
      { view: view(null) },
    );
    setChipsHeight(400);
    rerender(<RelationCanvas graph={tall} view={view("c0")} />);
    await settle();
    expect(middle(container, tall, "c0").x).toBeCloseTo((1000 - 376) / 2, 0);
  });

  it("moves a card that only the rows cover", async () => {
    const { container, rerender } = await open(
      tall,
      { width: 1000, height: 640 },
      { view: view(null) },
    );
    // Lower than one row reaches, higher than the rows that then come.
    const before = top(container, "root");
    expect(before).toBeGreaterThan(64);
    setChipsHeight(Math.round(before));
    rerender(<RelationCanvas graph={tall} view={view("root")} />);
    await settle();
    expect(top(container, "root")).toBeGreaterThanOrEqual(before + 19);
  });

  it("shows a frame from the panel below the rows", async () => {
    setChipsHeight(400);
    const user = userEvent.setup();
    const { container } = await open(
      tall,
      { width: 1000, height: 640 },
      { view: view("root") },
    );
    const panel = container.querySelector<HTMLElement>(
      '[data-slot="relation-canvas-panel"]',
    )!;
    await press(user, within(panel).getByRole("button", { name: /^f/ }));
    await settle();
    const { y, zoom } = viewport(container);
    const box = boxOf(layoutGraph(tall, new Set()), "frame:f")!;
    expect(y + box.y * zoom).toBeGreaterThanOrEqual(BELOW - 1);
  });

  it("brings a card between the chips and a bottom panel", async () => {
    setPanelHeight(300);
    const { container, rerender } = await open(tall, undefined, {
      view: view(null),
    });
    rerender(<RelationCanvas graph={tall} view={view("c7")} />);
    await settle();
    expect(top(container, "c7")).toBeGreaterThanOrEqual(59);
    expect(middle(container, tall, "c7").y + HALF.height).toBeLessThanOrEqual(
      600 - 324,
    );
  });

  it("scrolls one row on a narrow canvas and wraps on a wide one", async () => {
    await open(tall);
    expect(chips().className).toContain("overflow-x-auto");
    expect(chips().className).not.toContain("flex-wrap");
    await resize(1200, 800);
    expect(chips().className).toContain("flex-wrap");
    expect(chips().className).toContain("max-h-[40%]");
  });

  it("brings a chip reached by Tab fully into view", async () => {
    const user = userEvent.setup();
    const scrolled = jest.fn();
    HTMLElement.prototype.scrollIntoView = scrolled;
    await open(tall);
    const first = screen.getByRole("button", { name: "Group A" });
    first.focus();
    await user.tab();
    expect(scrolled).toHaveBeenCalledWith({
      block: "nearest",
      inline: "nearest",
    });
    expect(scrolled.mock.contexts).toContain(
      screen.getByRole("button", { name: "Group B" }),
    );
  });

  it("says a chip's whole title on hover", async () => {
    await open(tall);
    expect(screen.getByRole("button", { name: "Group A" })).toHaveAttribute(
      "title",
      "Group A",
    );
  });
});
