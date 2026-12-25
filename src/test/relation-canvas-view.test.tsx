import * as React from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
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
import { mockReactFlow, setCanvasSize } from "./helpers/react-flow";

beforeAll(() => {
  mockReactFlow();
  window.matchMedia = ((query: string) => ({
    matches: query.includes("reduce"),
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
});

beforeEach(() => setCanvasSize(1200, 800));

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
