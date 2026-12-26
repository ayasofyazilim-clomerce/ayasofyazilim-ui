/**
 * Internal to `RelationCanvas`: from a graph and its layout to React Flow's
 * nodes and edges, and to what the details panel lists.
 */
import { type Edge, getViewportForBounds, type Viewport } from "@xyflow/react";
import {
  allCards,
  CARD_HEIGHT,
  CARD_WIDTH,
  FRAME_CAP,
  FRAME_HEADER,
  neighbourCards,
  type RelationCanvasGraph,
  type RelationCanvasLayout,
  ROOT_HEIGHT,
  ROOT_WIDTH,
} from "./graph";
import type { CanvasNode } from "./nodes";
import type { CanvasConnection } from "./panel";

export const FRAME_NODE = "frame:";

export const MIN_ZOOM = 0.15;
export const MAX_ZOOM = 1.75;

/** A canvas narrower than this opens on one card, not on everything. */
export const NARROW_CANVAS = 640;
/** The zoom a narrow canvas opens at: a card is 230 px, its text 12.6 px. */
export const READABLE_ZOOM = 0.9;
export const TOGGLE_NODE = "toggle:";

/**
 * React Flow describes a node in English, with keys that do nothing on a
 * read-only canvas. The card, frame or button inside it says what it is.
 */
const NODE_DOM: CanvasNode["domAttributes"] = {
  "aria-describedby": undefined,
  "aria-roledescription": undefined,
};

/** A line would be read as two ids; the details panel lists the connection. */
const EDGE_DOM: Edge["domAttributes"] = { "aria-hidden": true };

/** The frame that would hide a card behind "Show more", if one does. */
export function hiddenIn(
  graph: RelationCanvasGraph,
  id: string | null,
): string | null {
  if (!id) return null;
  const frame = graph.frames.find(
    (item) =>
      item.cards.length > FRAME_CAP + 1 &&
      item.cards.findIndex((card) => card.id === id) >= FRAME_CAP,
  );
  return frame?.id ?? null;
}

/** Room kept free around what is shown, in pixels of the canvas. */
export type CanvasPadding = Record<"top" | "bottom" | "left" | "right", number>;

/** @internal The view that shows the root and every frame. */
export function fitAll(
  layout: RelationCanvasLayout,
  size: { width: number; height: number },
  padding: CanvasPadding,
): Viewport | null {
  const boxes = [
    ...(layout.root
      ? [{ ...layout.root, width: ROOT_WIDTH, height: ROOT_HEIGHT }]
      : []),
    ...layout.frames,
  ];
  if (boxes.length === 0) return null;
  const x = Math.min(...boxes.map((box) => box.x));
  const y = Math.min(...boxes.map((box) => box.y));
  const bounds = {
    x,
    y,
    width: Math.max(...boxes.map((box) => box.x + box.width)) - x,
    height: Math.max(...boxes.map((box) => box.y + box.height)) - y,
  };
  return getViewportForBounds(
    bounds,
    size.width,
    size.height,
    MIN_ZOOM,
    1,
    padding,
  );
}

/**
 * Where a card is on the canvas; with `frame:` or `toggle:` before a frame's
 * id, its title or its "Show more".
 */
export function boxOf(layout: RelationCanvasLayout, id: string) {
  for (const item of layout.frames) {
    if (id === `${FRAME_NODE}${item.frame.id}`) {
      return {
        x: item.x,
        y: item.y,
        width: Math.min(item.width, CARD_WIDTH),
        height: FRAME_HEADER,
      };
    }
    if (item.toggle && id === `${TOGGLE_NODE}${item.frame.id}`) {
      return {
        x: item.x + item.toggle.x,
        y: item.y + item.toggle.y,
        width: CARD_WIDTH,
        height: CARD_HEIGHT,
      };
    }
  }
  if (layout.root?.card.id === id) {
    return {
      x: layout.root.x,
      y: layout.root.y,
      width: ROOT_WIDTH,
      height: ROOT_HEIGHT,
    };
  }
  for (const item of layout.frames) {
    const placed = item.cards.find(({ card }) => card.id === id);
    if (placed) {
      return {
        x: item.x + placed.x,
        y: item.y + placed.y,
        width: CARD_WIDTH,
        height: CARD_HEIGHT,
      };
    }
  }
  return null;
}

/**
 * What a narrow canvas opens on: the selected card, the first that needs
 * attention (red before amber), the root, the first card, the first frame.
 */
function anchorOf(
  shown: RelationCanvasGraph,
  layout: RelationCanvasLayout,
  selected: string | undefined,
): string | undefined {
  const cards = shown.frames.flatMap((frame) => frame.cards);
  const drawn = (id: string | undefined) =>
    id !== undefined && boxOf(layout, id) !== null;
  const toned = (tone: string) =>
    cards.find((card) => card.tone === tone && drawn(card.id))?.id;
  return (
    (drawn(selected) ? selected : undefined) ??
    toned("destructive") ??
    toned("warning") ??
    shown.root?.id ??
    cards.find((card) => drawn(card.id))?.id ??
    (shown.frames[0] && `${FRAME_NODE}${shown.frames[0].id}`)
  );
}

/** @internal A frame's title at the top left of the free room. */
export function atTop(
  box: { x: number; y: number },
  padding: CanvasPadding,
): Viewport {
  return {
    x: padding.left - box.x * READABLE_ZOOM,
    y: padding.top - box.y * READABLE_ZOOM,
    zoom: READABLE_ZOOM,
  };
}

/**
 * @internal The view a canvas of this size opens with: everything, unless the
 * canvas is narrow and everything would be too small to read.
 */
export function openingView(
  shown: RelationCanvasGraph,
  layout: RelationCanvasLayout,
  selected: string | undefined,
  size: { width: number; height: number },
  padding: CanvasPadding,
): Viewport | null {
  const all = fitAll(layout, size, padding);
  if (!all || size.width >= NARROW_CANVAS || all.zoom >= READABLE_ZOOM) {
    return all;
  }
  const anchor = anchorOf(shown, layout, selected);
  const box = anchor ? boxOf(layout, anchor) : null;
  if (!box) return all;
  if (anchor?.startsWith(FRAME_NODE)) return atTop(box, padding);
  return getViewportForBounds(
    box,
    size.width,
    size.height,
    READABLE_ZOOM,
    READABLE_ZOOM,
    padding,
  );
}

/** The panel's "Connected to": cards, or the frames around the root. */
export function connectionsOf(
  graph: RelationCanvasGraph,
  shown: RelationCanvasGraph,
  id: string,
  emptyFrame: string,
): CanvasConnection[] {
  if (id === graph.root?.id) {
    return shown.frames
      .filter(
        (frame) =>
          frame.depth === 1 || frame.cards.length > 0 || Boolean(frame.error),
      )
      .map((frame) => ({
        id: frame.id,
        frame: true,
        title: frame.title,
        status: frame.error ?? frame.status ?? frame.empty ?? emptyFrame,
        tone: frame.error ? "destructive" : (frame.tone ?? "muted"),
        icon: graph.groups.find((group) => group.id === frame.group)?.icon,
      }));
  }
  const cards = new Map(allCards(shown).map((card) => [card.id, card]));
  return neighbourCards(shown, id).flatMap((other) => {
    const card = cards.get(other);
    return card
      ? [
          {
            id: card.id,
            title: card.title,
            status: card.status,
            tone: card.tone,
            icon: card.icon,
          },
        ]
      : [];
  });
}

/** React Flow's nodes and edges for a layout. */
export function toFlow(
  graph: RelationCanvasGraph,
  layout: RelationCanvasLayout,
  selected: string | undefined,
  lit: Set<string> | null,
): { nodes: CanvasNode[]; edges: Edge[] } {
  const dim = (id: string) => (lit ? !lit.has(id) : false);
  const nodes: CanvasNode[] = [];
  if (layout.root) {
    nodes.push({
      id: layout.root.card.id,
      type: "card",
      domAttributes: NODE_DOM,
      position: { x: layout.root.x, y: layout.root.y },
      width: ROOT_WIDTH,
      height: ROOT_HEIGHT,
      data: {
        card: layout.root.card,
        selected: selected === layout.root.card.id,
        dimmed: false,
        root: true,
        side: "right",
      },
    });
  }
  const drawn = new Set(layout.root ? [layout.root.card.id] : []);
  for (const item of layout.frames) {
    const parentId = `${FRAME_NODE}${item.frame.id}`;
    nodes.push({
      id: parentId,
      type: "frame",
      domAttributes: NODE_DOM,
      position: { x: item.x, y: item.y },
      width: item.width,
      height: item.height,
      data: {
        frame: item.frame,
        dimmed: lit
          ? !item.frame.cards.some((card) => lit.has(card.id))
          : false,
      },
    });
    for (const { card, x, y } of item.cards) {
      drawn.add(card.id);
      nodes.push({
        id: card.id,
        type: "card",
        domAttributes: NODE_DOM,
        parentId,
        position: { x, y },
        width: CARD_WIDTH,
        height: CARD_HEIGHT,
        data: {
          card,
          selected: card.id === selected,
          dimmed: dim(card.id),
          root: false,
          side: item.frame.side,
        },
      });
    }
    if (item.toggle) {
      nodes.push({
        id: `${TOGGLE_NODE}${item.frame.id}`,
        type: "toggle",
        domAttributes: NODE_DOM,
        parentId,
        position: { x: item.toggle.x, y: item.toggle.y },
        width: CARD_WIDTH,
        height: CARD_HEIGHT,
        data: {
          frameId: item.frame.id,
          hidden: item.toggle.hidden,
          dimmed: lit !== null,
        },
      });
    }
  }

  const edges: Edge[] = [];
  const line = (active: boolean): Pick<Edge, "style" | "zIndex"> => ({
    style: {
      stroke: active
        ? "var(--primary)"
        : "color-mix(in oklab, var(--foreground) 28%, transparent)",
      strokeWidth: active ? 2 : 1.25,
      opacity: lit && !active ? 0.35 : 1,
    },
    zIndex: active ? 2 : 1,
  });
  if (layout.root) {
    for (const { frame } of layout.frames) {
      if (frame.depth !== 1) continue;
      const active = lit
        ? frame.cards.some((card) => lit.has(card.id))
        : selected === layout.root.card.id;
      edges.push({
        id: `root-${frame.id}`,
        source: layout.root.card.id,
        sourceHandle: frame.side,
        target: `${FRAME_NODE}${frame.id}`,
        targetHandle: "in",
        domAttributes: EDGE_DOM,
        ...line(active),
      });
    }
  }
  for (const { from, to } of graph.links) {
    // One end behind "Show more": the panel still lists the connection.
    if (!drawn.has(from) || !drawn.has(to)) continue;
    edges.push({
      id: `${from}>${to}`,
      source: from,
      sourceHandle: "out",
      target: to,
      targetHandle: "in",
      domAttributes: EDGE_DOM,
      ...line(Boolean(lit?.has(from) && lit.has(to))),
    });
  }
  return { nodes, edges };
}
