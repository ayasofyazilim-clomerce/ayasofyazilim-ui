import type { DayStripKind, DayStripTone } from "./day-strip";

// Not public API: the strip and the dialog share these. The exports script
// skips `*.internal.ts`, so the file is built but has no subpath export.

/** The id of the neutral kind added when no kind has `empty`. */
export const EMPTY_KIND_ID = "__empty__";

export const TONE_BACKGROUND: Record<DayStripTone, string> = {
  primary: "bg-primary",
  success: "bg-success",
  warning: "bg-warning",
  info: "bg-info",
  destructive: "bg-destructive",
  muted: "bg-muted",
  "chart-1": "bg-chart-1",
  "chart-2": "bg-chart-2",
  "chart-3": "bg-chart-3",
  "chart-4": "bg-chart-4",
  "chart-5": "bg-chart-5",
};

// Six tones without the `destructive` token (an ordinary kind must not look like
// an error), in the order the first kinds take them. The order matters: worst
// pair over light and dark and normal, deutan and protan vision, in OKLab, is
// 0.379 for two kinds, 0.195 for three and 0.084 for four; from the fifth kind
// on `info` and `chart-4` can look alike with red-green colour blindness (0.007
// in dark), so five or more kinds that must be told apart need explicit tones.
// With normal vision up to five kinds stay 0.186 or more apart, the sixth
// (chart-1, an orange in light) brings the closest pair to 0.139. Do not
// reorder without redoing that check. warning and success are left out:
// chart-4 and chart-3 match warning in light and dark, and chart-2 matches
// success in dark.
const DEFAULT_TONES: DayStripTone[] = [
  "chart-4",
  "primary",
  "chart-3",
  "chart-2",
  "info",
  "chart-1",
];

export type ResolvedDayStripKind = DayStripKind & { tone: DayStripTone };

export type ResolvedDayStripKinds = {
  kinds: ResolvedDayStripKind[];
  byId: Map<string, ResolvedDayStripKind>;
  empty: ResolvedDayStripKind;
};

/** Gives every kind a tone and finds (or adds) the empty kind. */
export function resolveDayStripKinds(
  kinds: readonly DayStripKind[],
  emptyLabel = "Empty",
): ResolvedDayStripKinds {
  let next = 0;
  const all = kinds.map<ResolvedDayStripKind>((kind) => ({
    ...kind,
    tone:
      kind.tone ??
      (kind.empty
        ? "muted"
        : (DEFAULT_TONES[next++ % DEFAULT_TONES.length] ?? "primary")),
  }));
  const found = all.find((kind) => kind.empty);
  const empty: ResolvedDayStripKind = found ?? {
    id: EMPTY_KIND_ID,
    label: emptyLabel,
    empty: true,
    tone: "muted",
  };
  const list = found ? all : [...all, empty];
  return {
    kinds: list,
    byId: new Map(list.map((kind) => [kind.id, kind])),
    empty,
  };
}
