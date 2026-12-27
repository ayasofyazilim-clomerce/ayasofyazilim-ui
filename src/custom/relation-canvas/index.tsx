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
  getViewportForBounds,
  type Viewport,
} from "@xyflow/react";
import { LoaderCircle, Maximize, Minus, Plus, RefreshCw } from "lucide-react";
import { Button } from "@ayasofyazilim-clomerce/ui/components/button";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import {
  atTop,
  boxOf,
  connectionsOf,
  fitAll,
  FRAME_NODE,
  hiddenIn,
  MAX_ZOOM,
  MIN_ZOOM,
  NARROW_CANVAS,
  openingView,
  TOGGLE_NODE,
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

/**
 * The details panel's width with its margins. It is at the side when the window
 * is `md` or wider and the canvas is not narrow, else along the bottom.
 */
const PANEL_SPACE = 376;
const MD = 768;

const MOVE_MS = 300;

/** A chips box's height plus this is where it ends, and 16 px of air. */
const CHIPS_ROOM = 20;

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
  const width = useViewportStore((state) => state.width);
  const height = useViewportStore((state) => state.height);
  const narrow = width > 0 && width < NARROW_CANVAS;
  const panelSpace = (open: boolean) =>
    open && !narrow && window.innerWidth >= MD ? PANEL_SPACE : 0;
  // Set once the person has moved the view, until the canvas sets it again.
  const moved = React.useRef(false);

  /**
   * The room to keep free around what is shown, the chips' rows included.
   * `under`: also keep clear of the panel along the bottom.
   */
  function room(open: boolean, under = narrow) {
    const padding = fitPadding(panelSpace(open));
    // Read when needed: the rows change with the width and the panel.
    const chips = area.current?.querySelector<HTMLElement>(
      '[data-slot="relation-canvas-groups"]',
    );
    if (chips) {
      padding.top = Math.max(padding.top, chips.offsetHeight + CHIPS_ROOM);
    }
    if (open && under) {
      const panel = area.current?.querySelector<HTMLElement>(
        '[data-slot="relation-canvas-panel"]',
      );
      // The panel lies over the bottom, 12 px from the edge.
      if (panel) {
        padding.bottom = Math.max(padding.bottom, panel.offsetHeight + 24);
      }
    }
    return padding;
  }

  function move(viewport: Viewport | null, animate = true) {
    // An empty canvas has nothing to move to.
    if (!viewport) return;
    void flow.setViewport(viewport, { duration: animate ? duration() : 0 });
  }

  function fit(open = Boolean(selected)) {
    move(fitAll(layout, { width, height }, room(open)));
  }

  /** The view the canvas gives by itself: see `openingView`. */
  function arrange(animate = true, turned = false) {
    moved.current = false;
    // A wide canvas opens without room for the panel: a selected card that the
    // panel would hide is then brought out by `reveal`. After a new width
    // `reveal` doesn't run, so the room is kept here (`turned`), beside the
    // canvas or, in a window below `md`, along its bottom.
    move(
      openingView(
        shown,
        layout,
        selected?.id,
        { width, height },
        room(
          (turned || narrow) && Boolean(selected),
          narrow || window.innerWidth < MD,
        ),
      ),
      animate,
    );
  }

  /** Moves the canvas only when the card is not fully in view. */
  function reveal(id: string, open = Boolean(selected)) {
    const box = boxOf(layout, id);
    if (!box || !width) return;
    const { x, y, zoom } = flow.getViewport();
    const left = box.x * zoom + x;
    const top = box.y * zoom + y;
    const free = width - panelSpace(open);
    const margin = 16;
    const padding = room(open);
    const under = narrow ? padding.bottom : margin + 56;
    const visible =
      left >= margin &&
      top >= padding.top &&
      left + box.width * zoom <= free - margin &&
      top + box.height * zoom <= height - under;
    if (visible) return;
    moved.current = true;
    // Below the chips, clear of the panel. React Flow centres in the whole
    // canvas and only then shifts off a padded side: a wide canvas centres the
    // card in the width the panel leaves.
    const to = getViewportForBounds(box, width, height, zoom, zoom, padding);
    if (!narrow) to.x = free / 2 - (box.x + box.width / 2) * zoom;
    move(to);
  }

  function select(id: string) {
    changeView({ selected: id === focus ? null : id });
  }

  function showFrame(id: string) {
    moved.current = true;
    const box = boxOf(layout, `${FRAME_NODE}${id}`);
    if (narrow && box) {
      move(atTop(box, room(true)));
      return;
    }
    void flow.fitView({
      nodes: [{ id: `${FRAME_NODE}${id}` }],
      duration: duration(),
      maxZoom: 1,
      padding: room(true),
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

  // What was pressed, and where it was: a narrow canvas keeps it there while
  // the frames move around it. "Show more" holds the frame's title, "Show
  // fewer" holds its own button, as the title may be far above.
  const held = React.useRef<{ id: string; x: number; y: number } | null>(null);

  function toggleFrame(id: string) {
    const key = `${open.has(id) ? TOGGLE_NODE : FRAME_NODE}${id}`;
    const box = narrow ? boxOf(layout, key) : null;
    held.current = box ? { id: key, x: box.x, y: box.y } : null;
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

  React.useLayoutEffect(() => {
    const before = held.current;
    if (!before) return;
    held.current = null;
    const after = boxOf(layout, before.id);
    if (!after) return;
    const { x, y, zoom } = flow.getViewport();
    void flow.setViewport({
      x: x + (before.x - after.x) * zoom,
      y: y + (before.y - after.y) * zoom,
      zoom,
    });
  }, [layout, flow]);

  // A card picked from the panel, or by the app, may be out of view.
  const selectedId = selected?.id;
  const latest = React.useRef({ reveal, arrange, fit });
  React.useEffect(() => {
    latest.current = { reveal, arrange, fit };
  });
  // The opening view waits for the canvas to have a size: one mounted hidden,
  // in a tab or a dialog, has none yet.
  React.useEffect(() => {
    if (ready || !flow.viewportInitialized || !width || !height) return;
    latest.current.arrange(false);
    setReady(true);
  }, [ready, flow.viewportInitialized, width, height]);
  React.useEffect(() => {
    if (ready && selectedId) latest.current.reveal(selectedId, true);
  }, [ready, selectedId]);

  // Other frames or cards on the canvas, or a frame a person opened or closed.
  // A wide canvas shows all of it again. A narrow one goes back to its opening
  // view after a filter, and after new data only while the person has not moved
  // it; a frame opened or closed is held in place above. A frame opened for the
  // selected card does not count: the canvas moves to that card instead.
  const filterKey = `${hiddenKey}|${attention}`;
  const expandKey = [...expanded].sort().join();
  const frameIds = shown.frames.map((frame) => frame.id).join();
  const last = React.useRef({ filterKey, expandKey, frameIds });
  React.useEffect(() => {
    const before = last.current;
    const filtered = before.filterKey !== filterKey;
    const toggled = before.expandKey !== expandKey;
    if (!filtered && !toggled && before.frameIds === frameIds) return;
    last.current = { filterKey, expandKey, frameIds };
    if (!narrow) latest.current.fit();
    else if (filtered || (!toggled && !moved.current)) latest.current.arrange();
  }, [filterKey, expandKey, frameIds, narrow]);

  // A new width, such as a phone turned around: again the opening view, unless
  // the person has moved it. A new height alone, such as a phone browser's
  // address bar, moves nothing.
  const lastWidth = React.useRef(0);
  React.useEffect(() => {
    if (!ready || !width) return;
    const before = lastWidth.current;
    lastWidth.current = width;
    if (!before || before === width || moved.current) return;
    if (before < NARROW_CANVAS || width < NARROW_CANVAS) {
      latest.current.arrange(false, true);
    }
  }, [ready, width]);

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

  // One row until the canvas is known to be wide, so a phone never wraps.
  const wrapped = width >= NARROW_CANVAS;

  return (
    <div
      aria-label={labels.canvas}
      className={cn(
        "group/canvas relative size-full min-h-0 overflow-hidden",
        className,
      )}
      data-narrow={narrow || undefined}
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
          onMoveStart={(event) => {
            // Without an event, the canvas moved itself.
            if (event) moved.current = true;
          }}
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
          // The padding keeps a chip's focus ring inside the scroll box.
          "absolute top-2 left-2 z-5 flex gap-1.5 p-1 [scrollbar-width:thin]",
          wrapped
            ? "max-h-[40%] flex-wrap overflow-y-auto"
            : // One row that scrolls; the fade says there is more.
              "scroll-px-6 overflow-x-auto overscroll-x-contain pe-6 [mask-image:linear-gradient(to_right,black_calc(100%-1.5rem),transparent)] rtl:[mask-image:linear-gradient(to_left,black_calc(100%-1.5rem),transparent)]",
          selected
            ? "right-2 md:group-not-data-narrow/canvas:right-96"
            : "right-2",
        )}
        data-slot="relation-canvas-groups"
        onKeyUp={(event) => {
          // A browser leaves a focused chip that is partly in view where it is.
          if (event.key !== "Tab") return;
          (event.target as HTMLElement).scrollIntoView?.({
            block: "nearest",
            inline: "nearest",
          });
        }}
        role="group"
      >
        {graph.groups.map((group) => {
          const on = !hiddenGroups.has(group.id);
          const count = counts[group.id] ?? 0;
          return (
            <Button
              aria-pressed={on}
              className={cn(
                "bg-card h-8 max-w-full gap-1.5 rounded-full px-3",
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
              title={
                count > 0
                  ? `${group.title} · ${labels.needAttention(count)}`
                  : group.title
              }
              variant="outline"
            >
              <CanvasIcon className="size-3.5" name={group.icon} />
              <span className="min-w-0 truncate">{group.title}</span>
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
        onFit={() => {
          moved.current = true;
          fit();
        }}
        onZoom={() => {
          moved.current = true;
        }}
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
  onZoom,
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
  onZoom: () => void;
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
        beside ? "right-3 md:group-not-data-narrow/canvas:right-97" : "right-3",
      )}
      data-slot="relation-canvas-toolbar"
    >
      <Button
        aria-label={labels.zoomOut}
        className={icon}
        onClick={() => {
          onZoom();
          void flow.zoomOut({ duration: 150 });
        }}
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
        onClick={() => {
          onZoom();
          void flow.zoomIn({ duration: 150 });
        }}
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

/** Room for one row of chips above, the toolbar below and the panel on the right. */
function fitPadding(panel: number) {
  return { top: 60, bottom: 64, left: 20, right: 20 + panel };
}
