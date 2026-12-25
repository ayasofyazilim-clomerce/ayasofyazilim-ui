import type { RelationCanvasTone } from "./graph";

/** Every text of a `RelationCanvas`. All optional; the defaults are English. */
export type RelationCanvasLabels = {
  /** The canvas's accessible name, e.g. "Canvas of Project A". */
  canvas?: string;
  zoom?: string;
  zoomIn?: string;
  zoomOut?: string;
  fit?: string;
  refresh?: string;
  /** Names the switch between everything and what needs attention. */
  show?: string;
  everything?: string;
  attention?: string;
  /** Names the row of chips that switch groups on and off. */
  groups?: string;
  /** A chip's count, for a tooltip and screen readers. */
  needAttention?: (count: number) => string;
  showMore?: (count: number) => string;
  showFewer?: string;
  /** A frame without cards that says nothing itself. */
  emptyFrame?: string;
  legend?: string;
  /** What each colour means, in the legend. */
  tones?: Partial<Record<Exclude<RelationCanvasTone, "muted">, string>>;
  /** Shown when only what needs attention is shown, and nothing does. */
  allClear?: { title: string; description: string };
  /** Shown when every group is switched off. */
  nothing?: { title: string; description: string };
  details?: string;
  closeDetails?: string;
  status?: string;
  connected?: string;
};

export const DEFAULT_LABELS = {
  canvas: "Canvas",
  zoom: "Zoom",
  zoomIn: "Zoom in",
  zoomOut: "Zoom out",
  fit: "Fit everything on the screen",
  refresh: "Read the data again",
  show: "What to show",
  everything: "Everything",
  attention: "Needs attention",
  groups: "Groups",
  needAttention: (count: number) =>
    count === 1 ? "1 needs attention" : `${count} need attention`,
  showMore: (count: number) => `Show ${count} more`,
  showFewer: "Show fewer",
  emptyFrame: "None",
  legend: "Colours",
  tones: {
    destructive: "Urgent",
    warning: "Soon",
    info: "Open",
    success: "In order",
  },
  allClear: {
    title: "Nothing needs attention",
    description:
      "Everything on this canvas is in order. Show everything to see it.",
  },
  nothing: {
    title: "No group is switched on",
    description: "Switch a group on at the top of the canvas.",
  },
  details: "Details",
  closeDetails: "Close",
  status: "Status",
  connected: "Connected to",
} satisfies Required<RelationCanvasLabels>;

/** The labels with a word for every text. */
export type ResolvedLabels = Omit<Required<RelationCanvasLabels>, "tones"> & {
  tones: Record<Exclude<RelationCanvasTone, "muted">, string>;
};

/** An app's labels over the defaults; a text passed as undefined keeps its default. */
export function resolveLabels(
  labels: RelationCanvasLabels = {},
): ResolvedLabels {
  const { tones, ...rest } = labels;
  return {
    ...DEFAULT_LABELS,
    ...defined(rest),
    tones: { ...DEFAULT_LABELS.tones, ...defined(tones ?? {}) },
  };
}

function defined<T extends object>(values: T) {
  return Object.fromEntries(
    Object.entries(values).filter(([, value]) => value !== undefined),
  ) as { [K in keyof T]?: Exclude<T[K], undefined> };
}
