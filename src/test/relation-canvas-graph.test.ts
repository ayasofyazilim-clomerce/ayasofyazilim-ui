import {
  CARD_HEIGHT,
  CARD_WIDTH,
  filterGraph,
  FRAME_CAP,
  layoutGraph,
  neighbourCards,
  relatedCards,
  type RelationCanvasCard,
  type RelationCanvasFrame,
  type RelationCanvasGraph,
  type RelationCanvasLayout,
  type RelationCanvasTone,
} from "@ayasofyazilim-clomerce/ui/custom/relation-canvas/graph";

const NONE: ReadonlySet<string> = new Set();

function card(
  id: string,
  tone: RelationCanvasTone = "success",
  group = "g",
): RelationCanvasCard {
  return { id, group, title: id, status: tone, tone };
}

function frame(
  id: string,
  cards: RelationCanvasCard[],
  more: Partial<RelationCanvasFrame> = {},
): RelationCanvasFrame {
  return {
    id,
    title: id,
    group: cards[0]?.group ?? "g",
    cards,
    side: "right",
    depth: 1,
    lane: id,
    columns: 1,
    ...more,
  };
}

/** A project with two people; one of them has a late task. */
const project: RelationCanvasGraph = {
  root: card("project", "success", "project"),
  groups: [],
  frames: [
    frame("files", [card("brief", "success", "files")], { side: "left" }),
    frame("people", [
      card("ada", "success", "people"),
      card("bob", "success", "people"),
    ]),
    frame("tasks", [card("late", "destructive", "tasks")], {
      depth: 2,
      lane: "people",
    }),
  ],
  links: [{ from: "ada", to: "late" }],
};

const cardIds = (graph: RelationCanvasGraph) =>
  graph.frames.flatMap((item) => item.cards.map(({ id }) => id));

/** The pairs of frames that cover each other. */
function overlaps(layout: RelationCanvasLayout) {
  return layout.frames.flatMap((a, index) =>
    layout.frames
      .slice(index + 1)
      .filter(
        (b) =>
          a.x < b.x + b.width &&
          b.x < a.x + a.width &&
          a.y < b.y + b.height &&
          b.y < a.y + a.height,
      )
      .map((b) => `${a.frame.id}/${b.frame.id}`),
  );
}

describe("filterGraph", () => {
  it("keeps the person a late task hangs off", () => {
    const shown = filterGraph(project, { hiddenGroups: NONE, attention: true });
    expect(cardIds(shown)).toEqual(["ada", "late"]);
    expect(shown.links).toHaveLength(1);
  });

  it("drops a group and the links into it", () => {
    const shown = filterGraph(project, {
      hiddenGroups: new Set(["tasks"]),
      attention: false,
    });
    expect(cardIds(shown)).toEqual(["brief", "ada", "bob"]);
    expect(shown.links).toEqual([]);
  });

  it("shows an empty frame only while everything is shown, a failed one always", () => {
    const graph: RelationCanvasGraph = {
      ...project,
      links: [],
      frames: [frame("empty", []), frame("failed", [], { error: "Down" })],
    };
    const ids = (attention: boolean) =>
      filterGraph(graph, { hiddenGroups: NONE, attention }).frames.map(
        ({ id }) => id,
      );
    expect(ids(false)).toEqual(["empty", "failed"]);
    expect(ids(true)).toEqual(["failed"]);
  });
});

describe("relations", () => {
  it("lists a card's links, and the root for a card that has none above it", () => {
    expect(neighbourCards(project, "late")).toEqual(["ada"]);
    expect(neighbourCards(project, "ada")).toEqual(["project", "late"]);
    expect(neighbourCards(project, "brief")).toEqual(["project"]);
  });

  it("finds the way to the root and what hangs off a card, not its siblings", () => {
    expect(relatedCards(project, "late")).toEqual(
      new Set(["late", "ada", "project"]),
    );
    expect(relatedCards(project, "bob")).toEqual(new Set(["bob", "project"]));
    expect(relatedCards(project, "project")).toBeNull();
  });

  it("survives a loop in the data", () => {
    const loop = {
      ...project,
      links: [...project.links, { from: "late", to: "ada" }],
    };
    expect(relatedCards(loop, "ada")).toEqual(
      new Set(["ada", "late", "project"]),
    );
  });
});

describe("layoutGraph", () => {
  it("puts each side's frames on its side of the root, without overlaps", () => {
    const layout = layoutGraph(project);
    const at = (id: string) => {
      const found = layout.frames.find((item) => item.frame.id === id);
      if (!found) throw new Error(id);
      return found;
    };
    expect(at("files").x + at("files").width).toBeLessThan(0);
    expect(at("people").x).toBeGreaterThan(0);
    expect(at("tasks").x).toBeGreaterThan(at("people").x + at("people").width);
    expect(at("tasks").y).toBe(at("people").y);
    expect(overlaps(layout)).toEqual([]);
  });

  it("holds back the cards over the cap until the frame is expanded", () => {
    const many = Array.from({ length: FRAME_CAP + 5 }, (_, i) => card(`c${i}`));
    const graph = { ...project, frames: [frame("long", many)], links: [] };
    const [short] = layoutGraph(graph).frames;
    expect(short?.cards).toHaveLength(FRAME_CAP);
    expect(short?.toggle?.hidden).toBe(5);
    const [open] = layoutGraph(graph, new Set(["long"])).frames;
    expect(open?.cards).toHaveLength(FRAME_CAP + 5);
    expect(open?.toggle?.hidden).toBe(0);
  });

  it("shows one card over the cap instead of a button for it", () => {
    const many = Array.from({ length: FRAME_CAP + 1 }, (_, i) => card(`c${i}`));
    const graph = { ...project, frames: [frame("long", many)], links: [] };
    const [only] = layoutGraph(graph).frames;
    expect(only?.cards).toHaveLength(FRAME_CAP + 1);
    expect(only?.toggle).toBeUndefined();
  });

  it("keeps every card inside its frame", () => {
    for (const item of layoutGraph(project).frames) {
      for (const { x, y } of item.cards) {
        expect(x + CARD_WIDTH).toBeLessThanOrEqual(item.width);
        expect(y + CARD_HEIGHT).toBeLessThanOrEqual(item.height);
      }
    }
  });

  it("lays equal frames out in rows when there is no root", () => {
    const projects: RelationCanvasGraph = {
      groups: [],
      links: [],
      frames: Array.from({ length: 6 }, (_, i) =>
        frame(`p${i}`, [card(`a${i}`), card(`b${i}`)], { columns: 2 }),
      ),
    };
    const layout = layoutGraph(projects);
    expect(layout.root).toBeUndefined();
    expect(overlaps(layout)).toEqual([]);
    expect(new Set(layout.frames.map(({ y }) => y)).size).toBeGreaterThan(1);
    expect(layoutGraph({ ...projects, frames: [] }).frames).toEqual([]);
  });
});
