/**
 * Internal to `RelationCanvas`: from a graph and its layout to React Flow's
 * nodes and edges, and to what the details panel lists.
 */
import type { Edge } from "@xyflow/react";
import {
  allCards,
  CARD_HEIGHT,
  CARD_WIDTH,
  FRAME_CAP,
  neighbourCards,
  type RelationCanvasGraph,
  type RelationCanvasLayout,
  ROOT_HEIGHT,
  ROOT_WIDTH,
} from "./graph";
import type { CanvasNode } from "./nodes";
import type { CanvasConnection } from "./panel";

export const FRAME_NODE = "frame:";
const TOGGLE_NODE = "toggle:";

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

/** Where a card is on the canvas. */
export function boxOf(layout: RelationCanvasLayout, id: string) {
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
