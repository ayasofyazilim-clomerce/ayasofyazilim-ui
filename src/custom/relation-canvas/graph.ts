/**
 * The plain data of a `RelationCanvas` and its geometry. No React and no
 * "use client", so a server page can build the graph with these types. This
 * file filters a graph, finds what is connected and works out where everything
 * sits.
 */

/** How urgent a card is. The word next to it always says the same. */
export type RelationCanvasTone =
  "destructive" | "warning" | "info" | "success" | "muted";

export type RelationCanvasFact = { label: string; value: string };

/** One row of a card's own list, shown in the details panel. */
export type RelationCanvasRow = {
  id: string;
  title: string;
  status: string;
  tone: RelationCanvasTone;
  href?: string;
};

export type RelationCanvasCard = {
  id: string;
  /** The group it belongs to: what the chips on top switch on and off. */
  group: string;
  /** A name in the canvas's `icons`. */
  icon?: string;
  title: string;
  /** The state in words. */
  status: string;
  tone: RelationCanvasTone;
  /** More about the state, muted: days left, a role, an owner. */
  detail?: string;
  facts?: RelationCanvasFact[];
  /** The records behind a card that stands for a list. */
  rows?: { label: string; items: RelationCanvasRow[] };
  /** The details panel's main button, such as the record's own page. */
  action?: { href: string; label: string };
  /** A second button beside it, such as the record's own canvas. */
  secondaryAction?: { href: string; label: string };
};

export type RelationCanvasFrame = {
  id: string;
  title: string;
  /** The group of an empty or failed frame: it has no card to tell. */
  group: string;
  cards: RelationCanvasCard[];
  /** Where it sits around the root card. Ignored without a root. */
  side: "left" | "right";
  depth: 1 | 2;
  /** Frames with the same lane start at the same height. */
  lane: string;
  columns: number;
  /** The page its title opens. */
  href?: string;
  status?: string;
  tone?: RelationCanvasTone;
  /** Said instead of cards when there are none. Default: `labels.emptyFrame`. */
  empty?: string;
  /** The read failed: shown in place of the cards. */
  error?: string;
};

/** A relation between two cards, from the side of the root outwards. */
export type RelationCanvasLink = { from: string; to: string };

/** A kind of card, with a chip that switches it on and off. */
export type RelationCanvasGroup = {
  id: string;
  title: string;
  /** A name in the canvas's `icons`. */
  icon?: string;
};

export type RelationCanvasGraph = {
  /** The card everything hangs off; none on a canvas of equal frames. */
  root?: RelationCanvasCard;
  groups: RelationCanvasGroup[];
  frames: RelationCanvasFrame[];
  links: RelationCanvasLink[];
};

export type RelationCanvasFilter = {
  /** Groups switched off. */
  hiddenGroups: ReadonlySet<string>;
  /** Only what needs attention, and what it hangs off. */
  attention: boolean;
};

export function needsAttention(card: { tone: RelationCanvasTone }): boolean {
  return card.tone === "destructive" || card.tone === "warning";
}

/** Every card: the root, then each frame's. */
export function allCards(graph: RelationCanvasGraph): RelationCanvasCard[] {
  return [
    ...(graph.root ? [graph.root] : []),
    ...graph.frames.flatMap((frame) => frame.cards),
  ];
}

/** How many cards of each group need attention. */
export function attentionCounts(
  graph: RelationCanvasGraph,
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const card of graph.frames.flatMap((frame) => frame.cards)) {
    if (needsAttention(card)) {
      counts[card.group] = (counts[card.group] ?? 0) + 1;
    }
  }
  return counts;
}

/**
 * The graph under a filter. With `attention`, a card that is fine stays only
 * when something that needs attention hangs off it: a project with a late
 * task, for example. A frame left without cards goes away, unless it
 * says something itself (an error, or "none" while everything is shown).
 */
export function filterGraph(
  graph: RelationCanvasGraph,
  { hiddenGroups, attention }: RelationCanvasFilter,
): RelationCanvasGraph {
  const on = graph.frames
    .flatMap((frame) => frame.cards)
    .filter((card) => !hiddenGroups.has(card.group));
  const kept = new Set(
    on.filter((card) => !attention || needsAttention(card)).map((c) => c.id),
  );
  if (attention) {
    const visible = new Set(on.map((card) => card.id));
    for (const link of graph.links) {
      if (kept.has(link.to) && visible.has(link.from)) kept.add(link.from);
    }
  }
  const frames = graph.frames
    .map((frame) => ({
      ...frame,
      cards: frame.cards.filter((card) => kept.has(card.id)),
    }))
    .filter((frame, index) => {
      if (frame.cards.length > 0) return true;
      if (hiddenGroups.has(frame.group)) return false;
      if (frame.error) return true;
      return !attention && graph.frames[index]?.cards.length === 0;
    });
  const ids = new Set([...kept, ...(graph.root ? [graph.root.id] : [])]);
  return {
    ...graph,
    frames,
    links: graph.links.filter((link) => ids.has(link.from) && ids.has(link.to)),
  };
}

/**
 * Each card's neighbours: the ones it is linked to, plus the root for a card
 * that hangs off nothing else. The root's own neighbours are frames, so they
 * are not listed here.
 */
export function neighbourCards(
  graph: RelationCanvasGraph,
  id: string,
): string[] {
  const found: string[] = [];
  for (const link of graph.links) {
    if (link.to === id) found.push(link.from);
    if (link.from === id) found.push(link.to);
  }
  if (graph.root && id !== graph.root.id) {
    const incoming = graph.links.some((link) => link.to === id);
    const known = graph.frames.some((frame) =>
      frame.cards.some((card) => card.id === id),
    );
    if (known && !incoming) found.unshift(graph.root.id);
  }
  return [...new Set(found)];
}

/**
 * What lights up with a card: everything it hangs off, up to the root, and
 * everything that hangs off it. Null for the root: all of it is related.
 */
export function relatedCards(
  graph: RelationCanvasGraph,
  id: string,
): Set<string> | null {
  if (id === graph.root?.id) return null;
  const follow = (start: string, next: (at: string) => string[]) => {
    const seen = new Set([start]);
    const queue = [start];
    for (let at = queue.pop(); at !== undefined; at = queue.pop()) {
      for (const to of next(at)) {
        if (seen.has(to)) continue;
        seen.add(to);
        queue.push(to);
      }
    }
    return seen;
  };
  const up = follow(id, (at) =>
    graph.links.filter((link) => link.to === at).map((link) => link.from),
  );
  const down = follow(id, (at) =>
    graph.links.filter((link) => link.from === at).map((link) => link.to),
  );
  const ids = new Set([...up, ...down]);
  if (graph.root) ids.add(graph.root.id);
  return ids;
}

// --- Geometry ---------------------------------------------------------------

export const CARD_WIDTH = 256;
export const CARD_HEIGHT = 64;
export const ROOT_WIDTH = 264;
export const ROOT_HEIGHT = 84;
export const FRAME_HEADER = 44;
export const FRAME_PADDING = 12;
const CARD_GAP = 10;
const LANE_GAP = 36;
/** Between two stages: room for the links to bend. */
const STAGE_GAP = 108;
/** Between frames on a canvas without a root. */
const GRID_GAP = 36;
/** The shape to aim for without a root: a wide screen's. */
const GRID_RATIO = 1.7;

/** Cards a frame shows before "Show more". */
export const FRAME_CAP = 12;

export type PlacedCard = { card: RelationCanvasCard; x: number; y: number };

export type PlacedFrame = {
  frame: RelationCanvasFrame;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Positions inside the frame. */
  cards: PlacedCard[];
  /** The "Show 5 more" / "Show fewer" cell; none when all fit. */
  toggle?: { x: number; y: number; hidden: number };
};

export type RelationCanvasLayout = {
  root?: { card: RelationCanvasCard; x: number; y: number };
  frames: PlacedFrame[];
};

/** The cards a frame shows. One card over the cap shows: "1 more" takes its place. */
function shownCards(
  frame: RelationCanvasFrame,
  expanded: boolean,
): RelationCanvasCard[] {
  return expanded || frame.cards.length <= FRAME_CAP + 1
    ? frame.cards
    : frame.cards.slice(0, FRAME_CAP);
}

/** One frame with its cards inside, at 0,0. */
function placeFrame(
  frame: RelationCanvasFrame,
  expanded: boolean,
): PlacedFrame {
  const shown = shownCards(frame, expanded);
  const long = frame.cards.length > FRAME_CAP + 1;
  const cells = Math.max(shown.length + (long ? 1 : 0), 1);
  const columns = Math.max(1, Math.min(frame.columns, cells));
  const rows = Math.ceil(cells / columns);
  const at = (index: number) => ({
    x: FRAME_PADDING + (index % columns) * (CARD_WIDTH + CARD_GAP),
    y: FRAME_HEADER + Math.floor(index / columns) * (CARD_HEIGHT + CARD_GAP),
  });
  return {
    frame,
    x: 0,
    y: 0,
    width: FRAME_PADDING * 2 + columns * CARD_WIDTH + (columns - 1) * CARD_GAP,
    height:
      FRAME_HEADER + rows * CARD_HEIGHT + (rows - 1) * CARD_GAP + FRAME_PADDING,
    cards: shown.map((card, index) => ({ card, ...at(index) })),
    toggle: long
      ? { ...at(shown.length), hidden: frame.cards.length - shown.length }
      : undefined,
  };
}

/** The frames on both sides of the root, each side centred on it. */
function placeAroundRoot(
  root: RelationCanvasCard,
  frames: PlacedFrame[],
): RelationCanvasLayout {
  const placed: PlacedFrame[] = [];
  for (const side of ["left", "right"] as const) {
    const own = frames.filter((item) => item.frame.side === side);
    const lanes = [...new Set(own.map((item) => item.frame.lane))].map((lane) =>
      own.filter((item) => item.frame.lane === lane),
    );
    const laneHeight = (lane: PlacedFrame[]) =>
      Math.max(...lane.map((item) => item.height));
    const total =
      lanes.reduce((sum, lane) => sum + laneHeight(lane), 0) +
      Math.max(0, lanes.length - 1) * LANE_GAP;
    const nearest = Math.max(
      0,
      ...own.filter((item) => item.frame.depth === 1).map((item) => item.width),
    );
    let y = -total / 2;
    for (const lane of lanes) {
      for (const item of lane) {
        const inner =
          item.frame.depth === 1 ? STAGE_GAP : STAGE_GAP * 2 + nearest;
        placed.push({
          ...item,
          x: side === "right" ? ROOT_WIDTH + inner : -inner - item.width,
          y,
        });
      }
      y += laneHeight(lane) + LANE_GAP;
    }
  }
  return {
    root: { card: root, x: 0, y: -ROOT_HEIGHT / 2 },
    frames: placed,
  };
}

/** Equal frames in rows, in as many columns as come closest to a wide screen. */
function placeInGrid(frames: PlacedFrame[]): RelationCanvasLayout {
  if (frames.length === 0) return { frames: [] };
  const width = Math.max(...frames.map((item) => item.width));
  const rowsOf = (columns: number) =>
    Array.from({ length: Math.ceil(frames.length / columns) }, (_, row) =>
      frames.slice(row * columns, (row + 1) * columns),
    );
  const heightOf = (row: PlacedFrame[]) =>
    Math.max(...row.map((item) => item.height));
  let best = 1;
  let bestOff = Infinity;
  for (let columns = 1; columns <= frames.length; columns += 1) {
    const rows = rowsOf(columns);
    const wide = columns * width + (columns - 1) * GRID_GAP;
    const high =
      rows.reduce((sum, row) => sum + heightOf(row), 0) +
      (rows.length - 1) * GRID_GAP;
    const off = Math.abs(Math.log(wide / high / GRID_RATIO));
    if (off < bestOff) {
      best = columns;
      bestOff = off;
    }
  }
  const placed: PlacedFrame[] = [];
  let y = 0;
  for (const row of rowsOf(best)) {
    row.forEach((item, column) => {
      placed.push({ ...item, x: column * (width + GRID_GAP), y });
    });
    y += heightOf(row) + GRID_GAP;
  }
  return { frames: placed };
}

/** Where everything sits. The same graph always gives the same picture. */
export function layoutGraph(
  graph: RelationCanvasGraph,
  expanded: ReadonlySet<string> = new Set(),
): RelationCanvasLayout {
  const frames = graph.frames.map((frame) =>
    placeFrame(frame, expanded.has(frame.id)),
  );
  return graph.root ? placeAroundRoot(graph.root, frames) : placeInGrid(frames);
}
