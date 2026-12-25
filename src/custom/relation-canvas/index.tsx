"use client";

import "./relation-canvas.css";

import * as React from "react";
import {
  Background,
  type Edge,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  useViewportStore,
} from "@xyflow/react";
import {
  LoaderCircle,
  Maximize,
  Minus,
  Plus,
  RefreshCw,
} from "lucide-react";
import { Button } from "@ayasofyazilim-clomerce/ui/components/button";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import {
  boxOf,
  connectionsOf,
  fitAll,
  FRAME_NODE,
  hiddenIn,
  MAX_ZOOM,
  MIN_ZOOM,
  toFlow,
} from "./flow";
import {
  allCards,
  attentionCounts,
  filterGraph,
  layoutGraph,
  relatedCards,
  type RelationCanvasGraph,
} from "./graph";
import {
  type RelationCanvasLabels,
  type ResolvedLabels,
  resolveLabels,
} from "./labels";
import {
  type CanvasActions,
  CanvasActionsContext,
  type CanvasNode,
  NODE_TYPES,
} from "./nodes";
import { CanvasPanel } from "./panel";
import {
  CanvasIcon,
  IconsContext,
  type RelationCanvasIcons,
  ToneDot,
} from "./parts";

export type { RelationCanvasIcons, RelationCanvasLabels };

/** What a person has selected and filtered: plain data, so it fits an address. */
export type RelationCanvasView = {
  /** The selected card's id. An id that is not on the canvas selects nothing. */
  selected: string | null;
  /** Show only what needs attention, and what it hangs off. */
  attention: boolean;
  /** The ids of the groups switched off. */
  hiddenGroups: string[];
};

const EMPTY_VIEW: RelationCanvasView = {
  selected: null,
  attention: false,
  hiddenGroups: [],
};

export type RelationCanvasProps = {
  graph: RelationCanvasGraph;
  /** A component for each icon name in the graph. Keep it outside the render. */
  icons?: RelationCanvasIcons;
  labels?: RelationCanvasLabels;
  /** The view, when the app keeps it: pair it with `onViewChange`. */
  view?: RelationCanvasView;
  /** The view to start with, when the canvas keeps it. */
  defaultView?: Partial<RelationCanvasView>;
  onViewChange?: (view: RelationCanvasView) => void;
  /** Shows a refresh button that calls this. */
  onRefresh?: () => void;
  refreshing?: boolean;
  /** Controls at the end of the toolbar, such as a link to the same records as a list. */
  toolbarEnd?: React.ReactNode;
  className?: string;
};

/** The details panel's width with its margins, from `md` up. */
const PANEL_SPACE = 376;
const MD = 768;

const MOVE_MS = 300;

/** Above this many nodes, the ones outside the view are not drawn. */
const CULL_ABOVE = 200;

/**
 * React Flow's English texts for moving nodes with the keyboard. Nothing on
 * this canvas moves, and nothing points to them, so they are left empty.
 */
const ARIA_LABELS = {
  "node.a11yDescription.default": "",
  "node.a11yDescription.keyboardDisabled": "",
  "edge.a11yDescription.default": "",
};

/** Stands in for `icons`: a new object each render would render every node. */
const NO_ICONS: RelationCanvasIcons = {};

/**
 * A read-only canvas: frames of cards around a root (or side by side), joined
 * by the relations in the data. A person pans and zooms it, filters it, and
 * selects a card to see what it is connected to. It fills its parent, so the
 * parent needs a height.
 */
export function RelationCanvas(props: RelationCanvasProps) {
  return (
    <ReactFlowProvider>
      <IconsContext value={props.icons ?? NO_ICONS}>
        <Canvas {...props} />
      </IconsContext>
    </ReactFlowProvider>
  );
}

function Canvas({
  graph,
  labels: labelsProp,
  view: viewProp,
  defaultView,
  onViewChange,
  onRefresh,
  refreshing = false,
  toolbarEnd,
  className,
}: RelationCanvasProps) {
  const labels = resolveLabels(labelsProp);
  const [ownView, setOwnView] = React.useState<RelationCanvasView>(() => ({
    ...EMPTY_VIEW,
    ...defaultView,
  }));
  const view = viewProp ?? ownView;
  const { attention, selected: focus } = view;
  const flow = useReactFlow();
  const area = React.useRef<HTMLDivElement>(null);
  const [ready, setReady] = React.useState(false);

  // The app may pass a new array each render: the ids decide, not the array
  // or their order.
  const hiddenKey = JSON.stringify([...view.hiddenGroups].sort());
  const hiddenGroups = React.useMemo(
    () => new Set<string>(JSON.parse(hiddenKey) as string[]),
    [hiddenKey],
  );

  const shown = React.useMemo(
    () => filterGraph(graph, { hiddenGroups, attention }),
    [graph, hiddenGroups, attention],
  );

  // Frames a person opened with "Show more".
  const [expanded, setExpanded] = React.useState<ReadonlySet<string>>(
    () => new Set(),
  );
  // Frames opened to show the selected card, whoever selected it: a click, the
  // panel, the app (from its address, say) or a new graph. Worked out while
  // rendering, so the first frame drawn already shows the card. Only a new
  // card or frame counts: the same data again keeps a frame a person closed.
  const focusFrame = hiddenIn(shown, focus);
  const [opened, setOpened] = React.useState(() => ({
    focus,
    frame: focusFrame,
    frames: withFrame(new Set<string>(), focusFrame),
  }));
  if (opened.focus !== focus || opened.frame !== focusFrame) {
    setOpened({
      focus,
      frame: focusFrame,
      frames: withFrame(opened.frames, focusFrame),
    });
  }
  const open = React.useMemo(
    () => new Set([...expanded, ...opened.frames]),
    [expanded, opened.frames],
  );

  const layout = React.useMemo(() => layoutGraph(shown, open), [shown, open]);
  const cards = React.useMemo(
    () => new Map(allCards(shown).map((card) => [card.id, card])),
    [shown],
  );
  const selected = focus ? cards.get(focus) : undefined;
  const counts = React.useMemo(() => attentionCounts(graph), [graph]);
  const { nodes, edges } = React.useMemo(
    () =>
      toFlow(
        shown,
        layout,
        selected?.id,
        selected ? relatedCards(shown, selected.id) : null,
      ),
    [shown, layout, selected],
  );

  function changeView(changes: Partial<RelationCanvasView>) {
    const next = { ...view, ...changes };
    if (!viewProp) setOwnView(next);
    onViewChange?.(next);
  }

  const duration = () =>
    window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : MOVE_MS;
  const panelSpace = (open: boolean) =>
    open && window.innerWidth >= MD ? PANEL_SPACE : 0;

  const width = useViewportStore((state) => state.width);
  const height = useViewportStore((state) => state.height);

  function fit(open = Boolean(selected), animate = true) {
    void flow.setViewport(
      fitAll(layout, { width, height }, fitPadding(panelSpace(open))),
      { duration: animate ? duration() : 0 },
    );
  }

  /** Moves the canvas only when the card is not fully in view. */
  function reveal(id: string, open = Boolean(selected)) {
    const box = boxOf(layout, id);
    const size = area.current?.getBoundingClientRect();
    if (!box || !size) return;
    const { x, y, zoom } = flow.getViewport();
    const left = box.x * zoom + x;
    const top = box.y * zoom + y;
    const free = size.width - panelSpace(open);
    const margin = 16;
    const visible =
      left >= margin &&
      top >= margin + 48 &&
      left + box.width * zoom <= free - margin &&
      top + box.height * zoom <= size.height - margin - 56;
    if (visible) return;
    void flow.setCenter(
      box.x + box.width / 2 + panelSpace(open) / 2 / zoom,
      box.y + box.height / 2,
      { zoom, duration: duration() },
    );
  }

  function select(id: string) {
    changeView({ selected: id === focus ? null : id });
  }

  function showFrame(id: string) {
    void flow.fitView({
      nodes: [{ id: `${FRAME_NODE}${id}` }],
      duration: duration(),
      maxZoom: 1,
      padding: fitPadding(panelSpace(true)),
    });
  }

  function close() {
    const id = selected?.id;
    changeView({ selected: null });
    if (!id) return;
    area.current
      ?.querySelector<HTMLElement>(`[data-card-id="${CSS.escape(id)}"]`)
      ?.focus({ preventScroll: true });
  }

  function toggleFrame(id: string) {
    if (open.has(id)) {
      setExpanded((current) => without(current, id));
      setOpened((current) => ({
        ...current,
        frames: without(current.frames, id),
      }));
    } else {
      setExpanded((current) => new Set([...current, id]));
    }
  }

  // A card picked from the panel, or by the app, may be out of view.
  const selectedId = selected?.id;
  const onSelected = React.useRef(reveal);
  const onLayout = React.useRef(fit);
  React.useEffect(() => {
    onSelected.current = reveal;
    onLayout.current = fit;
  });
  // The opening view waits for the canvas to have a size: one mounted hidden,
  // in a tab or a dialog, has none yet.
  React.useEffect(() => {
    if (ready || !flow.viewportInitialized || !width || !height) return;
    onLayout.current(false, false);
    setReady(true);
  }, [ready, flow.viewportInitialized, width, height]);
  React.useEffect(() => {
    if (ready && selectedId) onSelected.current(selectedId, true);
  }, [ready, selectedId]);

  // Other frames or cards on the canvas, or a frame a person opened or closed:
  // show all of it again. A frame opened for the selected card does not count:
  // the canvas moves to that card instead.
  const frameIds = shown.frames.map((frame) => frame.id).join();
  const shape = `${hiddenKey}|${frameIds}|${attention}|${[...expanded].sort().join()}`;
  const lastShape = React.useRef(shape);
  React.useEffect(() => {
    if (lastShape.current === shape) return;
    lastShape.current = shape;
    onLayout.current();
  }, [shape]);

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === "Escape" && selected) {
      event.stopPropagation();
      close();
    }
  }

  const actions: CanvasActions = {
    select,
    reveal,
    toggleFrame,
    showMore: labels.showMore,
    showFewer: labels.showFewer,
    emptyFrame: labels.emptyFrame,
  };
  const empty =
    shown.frames.length === 0
      ? attention
        ? labels.allClear
        : labels.nothing
      : null;

  return (
    <div
      aria-label={labels.canvas}
      className={cn("relative size-full min-h-0 overflow-hidden", className)}
      data-slot="relation-canvas"
      onKeyDown={onKeyDown}
      ref={area}
      role="region"
    >
      <CanvasActionsContext value={actions}>
        <ReactFlow<CanvasNode, Edge>
          className={cn(
            "transition-opacity [--xy-background-color:transparent]",
            !ready && "opacity-0",
          )}
          ariaLabelConfig={ARIA_LABELS}
          deleteKeyCode={null}
          edges={edges}
          edgesFocusable={false}
          elementsSelectable={false}
          maxZoom={MAX_ZOOM}
          minZoom={MIN_ZOOM}
          multiSelectionKeyCode={null}
          nodes={nodes}
          nodesConnectable={false}
          nodesDraggable={false}
          nodesFocusable={false}
          nodeTypes={NODE_TYPES}
          onPaneClick={() => {
            if (focus) changeView({ selected: null });
          }}
          onlyRenderVisibleElements={nodes.length > CULL_ABOVE}
          selectionKeyCode={null}
        >
          <Background
            color="color-mix(in oklab, var(--foreground) 26%, transparent)"
            gap={24}
            size={2}
          />
        </ReactFlow>
      </CanvasActionsContext>

      <div
        aria-label={labels.groups}
        className={cn(
          "absolute top-3 left-3 z-5 flex flex-wrap gap-1.5",
          selected ? "right-3 md:right-97" : "right-3",
        )}
        role="group"
      >
        {graph.groups.map((group) => {
          const on = !hiddenGroups.has(group.id);
          const count = counts[group.id] ?? 0;
          return (
            <Button
              aria-pressed={on}
              className={cn(
                "bg-card h-8 gap-1.5 rounded-full px-3",
                !on && "text-muted-foreground border-dashed opacity-70",
              )}
              key={group.id}
              onClick={() =>
                changeView({
                  hiddenGroups: on
                    ? [...hiddenGroups, group.id]
                    : [...hiddenGroups].filter((id) => id !== group.id),
                })
              }
              size="sm"
              title={count > 0 ? labels.needAttention(count) : undefined}
              variant="outline"
            >
              <CanvasIcon className="size-3.5" name={group.icon} />
              {group.title}
              {count > 0 ? (
                <span className="bg-destructive/10 text-destructive rounded-full px-1.5 text-xs tabular-nums">
                  <span aria-hidden="true">{count}</span>
                  <span className="sr-only">{labels.needAttention(count)}</span>
                </span>
              ) : null}
            </Button>
          );
        })}
      </div>

      {ready ? null : (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <LoaderCircle
            aria-hidden="true"
            className="text-muted-foreground size-6 motion-safe:animate-spin"
          />
        </div>
      )}

      {empty ? (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1 pt-40 text-center">
          <p className="text-sm font-medium">{empty.title}</p>
          <p className="text-muted-foreground text-sm">{empty.description}</p>
        </div>
      ) : null}

      <Toolbar
        attention={attention}
        beside={Boolean(selected)}
        end={toolbarEnd}
        labels={labels}
        onFit={() => fit()}
        onRefresh={onRefresh}
        onShow={(next) => changeView({ attention: next })}
        refreshing={refreshing}
      />

      <ul
        aria-label={labels.legend}
        className="bg-card/90 text-muted-foreground absolute bottom-3 left-3 z-5 hidden gap-3 rounded-lg border px-3 py-1.5 text-xs 2xl:flex"
      >
        {(["destructive", "warning", "info", "success"] as const).map(
          (tone) => (
            <li className="flex items-center gap-1.5" key={tone}>
              <ToneDot tone={tone} />
              {labels.tones[tone]}
            </li>
          ),
        )}
      </ul>

      {selected ? (
        <CanvasPanel
          card={selected}
          connections={connectionsOf(
            graph,
            shown,
            selected.id,
            labels.emptyFrame,
          )}
          labels={labels}
          onClose={close}
          onSelect={select}
          onShowFrame={showFrame}
        />
      ) : null}
    </div>
  );
}

function Toolbar({
  labels,
  attention,
  beside,
  refreshing,
  end,
  onFit,
  onRefresh,
  onShow,
}: {
  labels: ResolvedLabels;
  attention: boolean;
  /** The details panel is open: keep clear of it. */
  beside: boolean;
  refreshing: boolean;
  end: React.ReactNode;
  onFit: () => void;
  onRefresh: (() => void) | undefined;
  onShow: (attention: boolean) => void;
}) {
  const flow = useReactFlow();
  const zoom = useViewportStore((state) => state.transform[2]);
  const icon = "size-8";
  return (
    <div
      className={cn(
        "bg-card absolute bottom-3 left-3 z-5 mx-auto flex w-fit max-w-[calc(100%-1.5rem)] items-center gap-1 overflow-x-auto rounded-xl border p-1 shadow-md",
        beside ? "right-3 md:right-97" : "right-3",
      )}
      data-slot="relation-canvas-toolbar"
    >
      <Button
        aria-label={labels.zoomOut}
        className={icon}
        onClick={() => void flow.zoomOut({ duration: 150 })}
        size="icon"
        title={labels.zoomOut}
        variant="ghost"
      >
        <Minus aria-hidden="true" className="size-4" />
      </Button>
      <span
        className="text-muted-foreground w-11 text-center text-xs tabular-nums"
        title={labels.zoom}
      >
        <span className="sr-only">{labels.zoom} </span>
        {Math.round(zoom * 100)}%
      </span>
      <Button
        aria-label={labels.zoomIn}
        className={icon}
        onClick={() => void flow.zoomIn({ duration: 150 })}
        size="icon"
        title={labels.zoomIn}
        variant="ghost"
      >
        <Plus aria-hidden="true" className="size-4" />
      </Button>
      <Button
        aria-label={labels.fit}
        className={icon}
        onClick={onFit}
        size="icon"
        title={labels.fit}
        variant="ghost"
      >
        <Maximize aria-hidden="true" className="size-4" />
      </Button>
      {onRefresh ? (
        <Button
          aria-label={labels.refresh}
          className={icon}
          disabled={refreshing}
          onClick={onRefresh}
          size="icon"
          title={labels.refresh}
          variant="ghost"
        >
          <RefreshCw
            aria-hidden="true"
            className={cn("size-4", refreshing && "motion-safe:animate-spin")}
          />
        </Button>
      ) : null}
      <Divider />
      <div aria-label={labels.show} className="flex gap-0.5" role="group">
        {[false, true].map((value) => (
          <Button
            aria-pressed={attention === value}
            className="h-8"
            key={String(value)}
            onClick={() => onShow(value)}
            size="sm"
            variant={attention === value ? "secondary" : "ghost"}
          >
            {value ? labels.attention : labels.everything}
          </Button>
        ))}
      </div>
      {end ? (
        <>
          <Divider />
          {end}
        </>
      ) : null}
    </div>
  );
}

function Divider() {
  return <span aria-hidden="true" className="bg-border mx-0.5 h-5 w-px" />;
}

function withFrame(
  frames: ReadonlySet<string>,
  frame: string | null,
): ReadonlySet<string> {
  return frame && !frames.has(frame) ? new Set([...frames, frame]) : frames;
}

function without(set: ReadonlySet<string>, id: string): ReadonlySet<string> {
  if (!set.has(id)) return set;
  const next = new Set(set);
  next.delete(id);
  return next;
}

/** Room for the chips above, the toolbar below and the panel on the right. */
function fitPadding(panel: number) {
  return { top: 60, bottom: 64, left: 20, right: 20 + panel };
}
