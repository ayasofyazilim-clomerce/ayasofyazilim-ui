"use client";

/**
 * Internal to `RelationCanvas`: its three node types. Their controls are real
 * buttons and links, so the keyboard and a screen reader reach every card in
 * reading order.
 */
import * as React from "react";
import Link from "next/link";
import {
  Handle,
  type Node,
  type NodeProps,
  type NodeTypes,
  Position,
} from "@xyflow/react";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import {
  FRAME_HEADER,
  needsAttention,
  type RelationCanvasCard,
  type RelationCanvasFrame,
} from "./graph";
import { FRAME_NODE, TOGGLE_NODE } from "./flow";
import { CanvasIcon, ToneDot } from "./parts";

export type CanvasActions = {
  select: (id: string) => void;
  /** A card got the keyboard's focus: bring it into view. */
  reveal: (id: string) => void;
  toggleFrame: (id: string) => void;
  showMore: (count: number) => string;
  showFewer: string;
  emptyFrame: string;
};

export const CanvasActionsContext = React.createContext<CanvasActions | null>(
  null,
);

function useCanvasActions() {
  const actions = React.useContext(CanvasActionsContext);
  if (!actions) throw new Error("A canvas node needs CanvasActionsContext.");
  return actions;
}

export type CardNode = Node<
  {
    card: RelationCanvasCard;
    selected: boolean;
    dimmed: boolean;
    /** The root is larger and has links on both sides. */
    root: boolean;
    side: "left" | "right";
  },
  "card"
>;
export type FrameNode = Node<
  { frame: RelationCanvasFrame; dimmed: boolean },
  "frame"
>;
export type ToggleNode = Node<
  { frameId: string; hidden: number; dimmed: boolean },
  "toggle"
>;
export type CanvasNode = CardNode | FrameNode | ToggleNode;

/** Where links start and end. They are only drawn, never made, so no dot shows. */
const HANDLE =
  "pointer-events-none !size-px !min-h-0 !min-w-0 !border-0 !bg-transparent opacity-0";

function Ends({ side }: { side: "left" | "right" }) {
  const near = side === "right" ? Position.Left : Position.Right;
  const far = side === "right" ? Position.Right : Position.Left;
  return (
    <>
      <Handle
        className={HANDLE}
        id="in"
        isConnectable={false}
        position={near}
        type="target"
      />
      <Handle
        className={HANDLE}
        id="out"
        isConnectable={false}
        position={far}
        type="source"
      />
    </>
  );
}

function RootEnds() {
  return (
    <>
      <Handle
        className={HANDLE}
        id="left"
        isConnectable={false}
        position={Position.Left}
        type="source"
      />
      <Handle
        className={HANDLE}
        id="right"
        isConnectable={false}
        position={Position.Right}
        type="source"
      />
    </>
  );
}

function CardView({ data }: NodeProps<CardNode>) {
  const { select, reveal } = useCanvasActions();
  const { card, selected, dimmed, root, side } = data;
  return (
    <>
      {root ? <RootEnds /> : <Ends side={side} />}
      <button
        aria-pressed={selected}
        className={cn(
          "bg-card text-card-foreground hover:border-foreground/30 focus-visible:ring-ring pointer-events-auto flex size-full cursor-pointer items-center gap-2.5 rounded-lg border px-2.5 text-left transition-[border-color,opacity] outline-none focus-visible:ring-2",
          root && "gap-3 rounded-xl px-4 shadow-sm",
          selected && "border-primary ring-primary/40 ring-2",
          dimmed && "opacity-35",
        )}
        data-card-id={card.id}
        data-dimmed={dimmed || undefined}
        data-slot="relation-canvas-card"
        onClick={() => select(card.id)}
        onFocus={(event) => {
          if (event.currentTarget.matches(":focus-visible")) reveal(card.id);
        }}
        type="button"
      >
        {card.icon ? (
          <span
            className={cn(
              "bg-muted text-muted-foreground flex size-8 shrink-0 items-center justify-center rounded-md",
              root && "bg-primary text-primary-foreground size-11 rounded-lg",
            )}
          >
            <CanvasIcon
              className={root ? "size-5" : undefined}
              name={card.icon}
            />
          </span>
        ) : null}
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span
            className={cn(
              "truncate text-sm font-medium",
              root && "text-base font-semibold",
            )}
            title={card.title}
          >
            {card.title}
          </span>
          <span className="flex min-w-0 items-center gap-1.5 text-xs">
            <ToneDot tone={card.tone} />
            <span className="shrink-0">{card.status}</span>
            {card.detail ? (
              <span className="text-muted-foreground truncate">
                {card.detail}
              </span>
            ) : null}
          </span>
        </span>
      </button>
    </>
  );
}

function FrameView({ data }: NodeProps<FrameNode>) {
  const { emptyFrame, reveal } = useCanvasActions();
  const { frame, dimmed } = data;
  const noteId = React.useId();
  const note = frame.cards.length === 0;
  // One column is too narrow for the words next to the title.
  const short =
    Math.min(frame.columns, frame.cards.length) < 2 && frame.tone
      ? String(frame.cards.filter(needsAttention).length)
      : null;
  const title = (
    <span className="truncate text-sm font-semibold" title={frame.title}>
      {frame.title}
    </span>
  );
  return (
    <>
      <Ends side={frame.side} />
      <section
        aria-label={frame.title}
        className={cn(
          "bg-muted/60 size-full rounded-xl border transition-opacity",
          dimmed && "opacity-35",
        )}
        data-frame-id={frame.id}
        data-slot="relation-canvas-frame"
      >
        <header
          className="flex items-center gap-2 px-3.5"
          style={{ height: FRAME_HEADER }}
        >
          {frame.href ? (
            <Link
              aria-describedby={note ? noteId : undefined}
              className="focus-visible:ring-ring pointer-events-auto flex min-w-0 items-center gap-1 rounded-sm outline-none hover:underline focus-visible:ring-2"
              href={frame.href}
              onFocus={(event) => {
                if (event.currentTarget.matches(":focus-visible")) {
                  reveal(`${FRAME_NODE}${frame.id}`);
                }
              }}
            >
              {title}
              <ArrowUpRight
                aria-hidden="true"
                className="text-muted-foreground size-3.5 shrink-0"
              />
            </Link>
          ) : (
            title
          )}
          {frame.status ? (
            <span
              className="text-muted-foreground ml-auto flex shrink-0 items-center gap-1.5 text-xs tabular-nums"
              title={short ? frame.status : undefined}
            >
              {frame.tone ? <ToneDot tone={frame.tone} /> : null}
              {short ? (
                <>
                  <span aria-hidden="true">{short}</span>
                  <span className="sr-only">{frame.status}</span>
                </>
              ) : (
                frame.status
              )}
            </span>
          ) : null}
        </header>
        {note ? (
          <p
            id={noteId}
            className={cn(
              "text-muted-foreground line-clamp-3 px-3.5 text-sm",
              frame.error && "text-destructive",
            )}
          >
            {frame.error ?? frame.empty ?? emptyFrame}
          </p>
        ) : null}
      </section>
    </>
  );
}

function ToggleView({ data }: NodeProps<ToggleNode>) {
  const { toggleFrame, reveal, showMore, showFewer } = useCanvasActions();
  return (
    <button
      className={cn(
        "text-muted-foreground hover:text-foreground hover:border-foreground/30 focus-visible:ring-ring pointer-events-auto size-full cursor-pointer rounded-lg border border-dashed text-sm transition-[color,border-color,opacity] outline-none focus-visible:ring-2",
        data.dimmed && "opacity-35",
      )}
      data-slot="relation-canvas-toggle"
      onClick={() => toggleFrame(data.frameId)}
      onFocus={(event) => {
        if (event.currentTarget.matches(":focus-visible")) {
          reveal(`${TOGGLE_NODE}${data.frameId}`);
        }
      }}
      type="button"
    >
      {data.hidden > 0 ? showMore(data.hidden) : showFewer}
    </button>
  );
}

/** Outside the component: a new object each render would mount every node again. */
export const NODE_TYPES = {
  card: CardView,
  frame: FrameView,
  toggle: ToggleView,
} satisfies NodeTypes;
