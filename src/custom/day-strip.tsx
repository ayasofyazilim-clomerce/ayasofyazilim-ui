"use client";

import * as React from "react";
import * as RadioGroupPrimitive from "@radix-ui/react-radio-group";

import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import {
  MINUTES_PER_DAY,
  formatTime,
  mergePeriods,
  minutesPerKind,
  paintPeriods,
  periodsToBlocks,
  type DayBlockMinutes,
  type DayPeriod,
} from "@ayasofyazilim-clomerce/ui/lib/day-periods";

/** Theme-token colours a kind can take. */
export type DayStripTone =
  | "primary"
  | "success"
  | "warning"
  | "info"
  | "destructive"
  | "muted"
  | "chart-1"
  | "chart-2"
  | "chart-3"
  | "chart-4"
  | "chart-5";

export type DayStripKind = {
  /** Unique in the list; what a period's `kind` holds. */
  id: string;
  label: string;
  /** Without it the kind takes the next colour of a built-in set. */
  tone?: DayStripTone;
  /**
   * What an unpainted block is. Exactly one kind should have it; without one,
   * the strip adds a neutral kind with the id `EMPTY_KIND_ID` and `labels.emptyKind`.
   */
  empty?: boolean;
};

/**
 * A time range and its kind, for a label. `start` and `end` are `HH:mm`;
 * `startMinutes` and `endMinutes` are minutes since 00:00 (`endMinutes` up to
 * 1440), for an app that writes times its own way.
 */
export type DayStripTimeInfo = {
  start: string;
  end: string;
  startMinutes: number;
  endMinutes: number;
  kind: string;
};

export type DayStripLabels = {
  /** A block's accessible name. Default: "06:00 to 06:30, Work". */
  block?: (info: DayStripTimeInfo) => string;
  /** Announced after a block or a range is painted. Default: "Painted 06:00 to 08:00, Work". */
  painted?: (info: DayStripTimeInfo) => string;
  /** Announced when a key paints and no kind is picked. */
  noBrush?: string;
  /** Announced when a key paints and the strip is read only. */
  readOnly?: string;
  /** The changed marker's text, for screen readers and its tooltip. */
  changed?: string;
  /** Name of the neutral kind added when no kind has `empty`. */
  emptyKind?: string;
  /** The brush legend's group name. */
  brush?: string;
};

const DEFAULT_LABELS = {
  block: ({ start, end, kind }) => `${start} to ${end}, ${kind}`,
  painted: ({ start, end, kind }) => `Painted ${start} to ${end}, ${kind}`,
  noBrush: "Pick a kind first.",
  readOnly: "This day is read only.",
  changed: "Changed",
  emptyKind: "Empty",
  brush: "Kind to paint",
} satisfies Required<DayStripLabels>;

const TONE_BACKGROUND: Record<DayStripTone, string> = {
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

// Six tones that stay apart in light and dark (chart-5 matches warning in
// light, and chart-3 matches warning in dark, so they are left out).
const DEFAULT_TONES: DayStripTone[] = [
  "chart-1",
  "chart-2",
  "chart-3",
  "chart-4",
  "destructive",
  "primary",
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
  emptyLabel: string = DEFAULT_LABELS.emptyKind,
): ResolvedDayStripKinds {
  let next = 0;
  const all = kinds.map<ResolvedDayStripKind>((kind) => ({
    ...kind,
    tone:
      kind.tone ??
      (kind.empty ? "muted" : DEFAULT_TONES[next++ % DEFAULT_TONES.length] ?? "primary"),
  }));
  const empty =
    all.find((kind) => kind.empty) ??
    ({
      id: EMPTY_KIND_ID,
      label: emptyLabel,
      empty: true,
      tone: "muted",
    } as const);
  const list = all.includes(empty as ResolvedDayStripKind)
    ? all
    : [...all, empty];
  return {
    kinds: list,
    byId: new Map(list.map((kind) => [kind.id, kind])),
    empty,
  };
}

/** The id of the neutral kind added when no kind has `empty`. */
export const EMPTY_KIND_ID = "__empty__";

const UNKNOWN_BACKGROUND = "bg-muted-foreground/30";

function blockCount(blockMinutes: DayBlockMinutes) {
  return MINUTES_PER_DAY / blockMinutes;
}

/**
 * A strip is `--day-strip-block` wide per block at least: narrower than that
 * it needs a horizontal scroller around it (and around `DayStripHours`).
 */
function minWidthStyle(blockMinutes: DayBlockMinutes): React.CSSProperties {
  return {
    minWidth: `calc(var(--day-strip-block) * ${blockCount(blockMinutes)})`,
  };
}

const MIN_WIDTH_CLASS =
  "[--day-strip-block:10px] pointer-coarse:[--day-strip-block:24px]";

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

const sameValue = (a: readonly DayPeriod[], b: readonly DayPeriod[]) =>
  a.length === b.length &&
  a.every(
    (period, index) =>
      period.start === b[index]?.start &&
      period.end === b[index]?.end &&
      period.kind === b[index]?.kind,
  );

export type DayStripSummaryInfo = {
  periods: DayPeriod[];
  /** Minutes per kind id, gaps counted under the empty kind. */
  totals: Record<string, number>;
  emptyKind: string;
};

export type DayStripProps = {
  kinds: readonly DayStripKind[];
  /** The day's periods: sorted, not overlapping, gaps mean the empty kind. */
  value: readonly DayPeriod[];
  /** Called once per gesture (a drag, a key press) with the new periods, when they differ. */
  onValueChange?: (periods: DayPeriod[]) => void;
  /** 15, 30 or 60 minutes. Default 30. */
  blockMinutes?: DayBlockMinutes;
  /** The strip's accessible name, such as whose day it is. */
  label: string;
  /** The id of the kind painted by a drag or by Space and Enter; `null` or `undefined` paints nothing. */
  brush?: string | null;
  /** Locked: blocks stay focusable and announced, nothing paints. */
  readOnly?: boolean;
  /** Not focusable, nothing paints, dimmed. */
  disabled?: boolean;
  /** Shows a marker next to the strip that the value differs from what was saved. */
  changed?: boolean;
  /** A line under the strip. */
  note?: React.ReactNode;
  /** Next to the strip: a node, or a function of the day's totals. */
  summary?: React.ReactNode | ((info: DayStripSummaryInfo) => React.ReactNode);
  /** Draw the hour labels above the strip. Several strips usually share one `DayStripHours` instead. */
  showHours?: boolean;
  labels?: DayStripLabels;
  className?: string;
};

type Drag = { pointerId: number; from: number; to: number };

/**
 * One day as a row of equal blocks. A drag across blocks paints the `brush`
 * kind; the keyboard does the same (arrows move, Shift extends, Space or Enter
 * paints, Delete clears). The strip never saves and never knows what a kind
 * means.
 */
export function DayStrip({
  kinds,
  value,
  onValueChange,
  blockMinutes = 30,
  label,
  brush,
  readOnly = false,
  disabled = false,
  changed = false,
  note,
  summary,
  showHours = false,
  labels,
  className,
}: DayStripProps) {
  const text = { ...DEFAULT_LABELS, ...stripUndefined(labels) };
  const resolved = React.useMemo(
    () => resolveDayStripKinds(kinds, text.emptyKind),
    [kinds, text.emptyKind],
  );
  const emptyId = resolved.empty.id;
  const count = blockCount(blockMinutes);
  const perHour = 60 / blockMinutes;
  const editable = !readOnly && !disabled;

  const committed = React.useMemo(
    () => mergePeriods(value, emptyId),
    [value, emptyId],
  );
  const [draft, setDraft] = React.useState<{ from: number; to: number } | null>(
    null,
  );
  const brushKind = brush === null || brush === undefined ? undefined : brush;
  // The draft is only a range: it is painted on the value as it is now, so a
  // value that arrives during a drag is kept.
  const shown = React.useMemo(
    () =>
      draft && brushKind !== undefined
        ? paintPeriods(
            committed,
            Math.min(draft.from, draft.to) * blockMinutes,
            (Math.max(draft.from, draft.to) + 1) * blockMinutes,
            brushKind,
            emptyId,
          )
        : committed,
    [draft, brushKind, committed, blockMinutes, emptyId],
  );
  const blocks = React.useMemo(
    () => periodsToBlocks(shown, blockMinutes, emptyId),
    [shown, blockMinutes, emptyId],
  );

  const [active, setActive] = React.useState(0);
  const [anchor, setAnchor] = React.useState<number | null>(null);
  const [message, setMessage] = React.useState("");
  const trackRef = React.useRef<HTMLDivElement>(null);
  const drag = React.useRef<Drag | null>(null);

  const range = (a: number, b: number) => ({
    from: Math.min(a, b) * blockMinutes,
    to: (Math.max(a, b) + 1) * blockMinutes,
  });

  const kindLabel = (id: string) => resolved.byId.get(id)?.label ?? id;

  const commit = (next: DayPeriod[]) => {
    if (!sameValue(next, committed)) onValueChange?.(next);
  };

  const paintRange = (
    base: DayPeriod[],
    a: number,
    b: number,
    kind: string,
  ) => {
    const { from, to } = range(a, b);
    return paintPeriods(base, from, to, kind, emptyId);
  };

  const focusCell = (index: number, preventScroll = false) => {
    setActive(index);
    trackRef.current
      ?.querySelector<HTMLElement>(`[data-index="${index}"]`)
      ?.focus({ preventScroll });
  };

  const indexAt = (clientX: number, fallback?: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (rect && rect.width > 0 && Number.isFinite(clientX)) {
      return clamp(
        Math.floor(((clientX - rect.left) / rect.width) * count),
        0,
        count - 1,
      );
    }
    return fallback;
  };

  const endDrag = React.useCallback(() => {
    drag.current = null;
    setDraft(null);
  }, []);

  React.useEffect(() => {
    if (!draft) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        endDrag();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [draft, endDrag]);

  // A drag is over when the strip stops being editable or its scale or brush
  // changes under it.
  React.useEffect(() => {
    if (!editable) endDrag();
  }, [editable, endDrag]);
  React.useEffect(() => {
    endDrag();
  }, [blockMinutes, brushKind, endDrag]);

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    setAnchor(null);
    if (!editable || brushKind === undefined) return;
    if (
      !event.isPrimary ||
      (event.pointerType === "mouse" && event.button !== 0)
    )
      return;
    const cell = (event.target as HTMLElement).closest<HTMLElement>(
      "[data-index]",
    );
    const index = indexAt(
      event.clientX,
      cell ? Number(cell.dataset.index) : undefined,
    );
    if (index === undefined) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    drag.current = {
      pointerId: event.pointerId,
      from: index,
      to: index,
    };
    setAnchor(null);
    focusCell(index, true);
    setDraft({ from: index, to: index });
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    if (brushKind === undefined) return;
    const index = indexAt(event.clientX);
    if (index === undefined || index === current.to) return;
    current.to = index;
    setDraft({ from: current.from, to: index });
  };

  const onPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    const to = indexAt(event.clientX) ?? current.to;
    const { from } = current;
    endDrag();
    if (brushKind === undefined) return;
    const next = paintRange(committed, from, to, brushKind);
    commit(next);
    if (!sameValue(next, committed)) {
      const { from: start, to: end } = range(from, to);
      setMessage(
        text.painted({
          start: formatTime(start),
          end: formatTime(end),
          startMinutes: start,
          endMinutes: end,
          kind: kindLabel(brushKind),
        }),
      );
    }
  };

  const onPointerCancel = (event: React.PointerEvent<HTMLDivElement>) => {
    if (drag.current?.pointerId === event.pointerId) endDrag();
  };

  React.useEffect(() => {
    setActive((current) => Math.min(current, count - 1));
    setAnchor((current) => (current === null ? null : Math.min(current, count - 1)));
  }, [count]);

  const paintSelection = (kind: string | undefined) => {
    if (readOnly) {
      setMessage(text.readOnly);
      return;
    }
    if (kind === undefined) {
      setMessage(text.noBrush);
      return;
    }
    const first = anchor ?? active;
    const next = paintRange(committed, first, active, kind);
    const { from, to } = range(first, active);
    setAnchor(null);
    if (sameValue(next, committed)) return;
    commit(next);
    setMessage(
      text.painted({
        start: formatTime(from),
        end: formatTime(to),
        startMinutes: from,
        endMinutes: to,
        kind: kindLabel(kind),
      }),
    );
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (drag.current) {
      if (event.key.startsWith("Arrow") || event.key === " " || event.key.startsWith("Page"))
        event.preventDefault();
      return;
    }
    const moveTo = (index: number) => {
      const next = clamp(index, 0, count - 1);
      if (event.shiftKey) setAnchor((current) => current ?? active);
      else setAnchor(null);
      setActive(next);
      focusCell(next);
    };
    switch (event.key) {
      case "ArrowLeft":
        moveTo(active - 1);
        break;
      case "ArrowRight":
        moveTo(active + 1);
        break;
      case "Home":
        moveTo(0);
        break;
      case "End":
        moveTo(count - 1);
        break;
      case "PageUp":
        moveTo(active - perHour);
        break;
      case "PageDown":
        moveTo(active + perHour);
        break;
      case " ":
      case "Enter":
        paintSelection(brushKind);
        break;
      case "Delete":
      case "Backspace":
        paintSelection(emptyId);
        break;
      case "Escape":
        if (anchor === null) return;
        setAnchor(null);
        break;
      default:
        return;
    }
    event.preventDefault();
    if (event.key === "Escape") event.stopPropagation();
  };

  const lo = anchor === null ? active : Math.min(anchor, active);
  const hi = anchor === null ? active : Math.max(anchor, active);

  const summaryNode =
    typeof summary === "function"
      ? summary({
          periods: committed,
          totals: minutesPerKind(committed, emptyId),
          emptyKind: emptyId,
        })
      : summary;

  return (
    <div
      data-slot="day-strip"
      data-changed={changed || undefined}
      data-read-only={readOnly || undefined}
      data-disabled={disabled || undefined}
      className={cn("relative grid gap-1", className)}
    >
      <div className="flex items-center gap-2">
        <div
          role="group"
          aria-label={label}
          data-slot="day-strip-group"
          className={cn(
            "min-w-0 flex-1",
            MIN_WIDTH_CLASS,
            disabled && "opacity-50",
          )}
          style={minWidthStyle(blockMinutes)}
        >
          {showHours ? (
            <div aria-hidden>
              <HourLabels blockMinutes={blockMinutes} step={1} />
            </div>
          ) : null}
          <div
            ref={trackRef}
            role="grid"
            dir="ltr"
            aria-multiselectable
            aria-label={label}
            aria-readonly={readOnly || undefined}
            aria-disabled={disabled || undefined}
            data-slot="day-strip-track"
            className={cn(
              "flex h-8 w-full overflow-hidden rounded-md border select-none",
              editable && brushKind !== undefined
                ? "cursor-crosshair touch-pan-y"
                : "cursor-default",
            )}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerCancel}
            onKeyDown={onKeyDown}
          >
            <div role="row" className="flex min-w-0 flex-1">
              {blocks.map((kind, index) => {
                const start = formatTime(index * blockMinutes);
                const end = formatTime((index + 1) * blockMinutes);
                const info = resolved.byId.get(kind);
                const name = text.block({
                  start,
                  end,
                  startMinutes: index * blockMinutes,
                  endMinutes: (index + 1) * blockMinutes,
                  kind: info?.label ?? kind,
                });
                return (
                  <div
                    key={index}
                    role="gridcell"
                    data-index={index}
                    data-kind={kind}
                    aria-label={name}
                    aria-selected={
                      index >= lo && index <= hi && anchor !== null
                    }
                    title={name}
                    tabIndex={disabled ? undefined : index === active ? 0 : -1}
                    onFocus={() => setActive(index)}
                    className={cn(
                      "relative min-w-0 flex-1 border-l outline-none motion-reduce:transition-none",
                      "transition-colors focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                      "aria-selected:z-10 focus-visible:ring-[3px] aria-selected:ring-2 aria-selected:ring-foreground focus-visible:aria-selected:ring-[3px] focus-visible:aria-selected:ring-ring aria-selected:ring-inset",
                      index === 0
                        ? "border-l-transparent"
                        : index % perHour === 0
                          ? "border-l-foreground/40"
                          : "border-l-background/60",
                      info ? TONE_BACKGROUND[info.tone] : UNKNOWN_BACKGROUND,
                    )}
                  />
                );
              })}
            </div>
          </div>
        </div>
        <span
          data-slot="day-strip-changed"
          title={changed ? text.changed : undefined}
          className="relative inline-flex size-2 shrink-0 items-center"
        >
          {changed ? (
            <>
              <span aria-hidden className="size-2 rounded-full bg-warning" />
              <span className="sr-only">{text.changed}</span>
            </>
          ) : null}
        </span>
        {summaryNode !== undefined && summaryNode !== null ? (
          <div data-slot="day-strip-summary" className="shrink-0 text-sm">
            {summaryNode}
          </div>
        ) : null}
      </div>
      {note ? (
        <div
          data-slot="day-strip-note"
          className="text-muted-foreground text-xs"
        >
          {note}
        </div>
      ) : null}
      <span role="status" aria-live="polite" className="sr-only">
        {message}
      </span>
    </div>
  );
}

export type DayStripHoursProps = {
  blockMinutes?: DayBlockMinutes;
  /** A label every this many hours. Default 1. */
  step?: number;
  /** The text of an hour label, from 0 to 23. Default: two digits, `00` to `23`. */
  hourLabel?: (hour: number) => string;
  /**
   * Space after the hours that matches what sits beside each strip (its
   * `summary`), so the labels stay above their blocks: an empty element of the
   * same width, for example. A strip always leaves room for its changed marker;
   * the ruler does the same.
   */
  trailing?: React.ReactNode;
  className?: string;
};

/**
 * The hour labels (`00` to `23`) of a strip. Put one above several strips that
 * share a scroller: it has the same minimum width as `DayStrip`.
 */
export function DayStripHours({
  blockMinutes = 30,
  step = 1,
  hourLabel,
  trailing,
  className,
}: DayStripHoursProps) {
  return (
    <div
      aria-hidden
      data-slot="day-strip-hours"
      dir="ltr"
      className={cn("flex items-center gap-2", className)}
    >
      <HourLabels blockMinutes={blockMinutes} step={step} hourLabel={hourLabel} />
      <span className="size-2 shrink-0" />
      {trailing ? <div className="shrink-0">{trailing}</div> : null}
    </div>
  );
}

export type DayStripLegendProps = {
  kinds: readonly DayStripKind[];
  /** The picked kind (the brush) or `null` for none. */
  value: string | null | undefined;
  onValueChange: (kind: string) => void;
  disabled?: boolean;
  labels?: Pick<DayStripLabels, "brush" | "emptyKind">;
  className?: string;
};

/** A swatch in a kind's colour. */
export function DayStripSwatch({
  tone,
  className,
}: {
  tone: DayStripTone;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      data-slot="day-strip-swatch"
      className={cn(
        "inline-block size-3 shrink-0 rounded-sm border",
        TONE_BACKGROUND[tone],
        className,
      )}
    />
  );
}

/**
 * The kinds as a radio group; the picked one is the brush the strips paint
 * with. Keep the picked id in state and pass it to every strip as `brush`.
 */
export function DayStripLegend({
  kinds,
  value,
  onValueChange,
  disabled,
  labels,
  className,
}: DayStripLegendProps) {
  const text = { ...DEFAULT_LABELS, ...stripUndefined(labels) };
  const resolved = React.useMemo(
    () => resolveDayStripKinds(kinds, text.emptyKind),
    [kinds, text.emptyKind],
  );
  return (
    <RadioGroupPrimitive.Root
      data-slot="day-strip-legend"
      aria-label={text.brush}
      orientation="horizontal"
      disabled={disabled}
      value={value ?? ""}
      onValueChange={onValueChange}
      className={cn("flex flex-wrap gap-2", className)}
    >
      {resolved.kinds.map((kind) => (
        <RadioGroupPrimitive.Item
          key={kind.id}
          value={kind.id}
          data-slot="day-strip-legend-item"
          className={cn(
            "bg-field inline-flex items-center gap-2 rounded-md border px-2 py-1 text-sm outline-none",
            "focus-visible:ring-ring/50 focus-visible:ring-[3px]",
            "data-[state=checked]:border-ring data-[state=checked]:ring-ring/50 data-[state=checked]:ring-[3px]",
            "disabled:cursor-not-allowed disabled:opacity-50",
          )}
        >
          <DayStripSwatch tone={kind.tone} />
          {kind.label}
        </RadioGroupPrimitive.Item>
      ))}
    </RadioGroupPrimitive.Root>
  );
}

function stripUndefined<T extends object>(value: T | undefined): Partial<T> {
  if (!value) return {};
  return Object.fromEntries(
    Object.entries(value).filter(([, entry]) => entry !== undefined),
  ) as Partial<T>;
}

function HourLabels({
  blockMinutes,
  step,
  hourLabel,
}: {
  blockMinutes: DayBlockMinutes;
  step: number;
  hourLabel?: (hour: number) => string;
}) {
  return (
    <div
      className={cn(
        "text-muted-foreground grid min-w-0 flex-1 text-[10px] leading-4 tabular-nums pointer-coarse:py-2",
        MIN_WIDTH_CLASS,
      )}
      style={{
        ...minWidthStyle(blockMinutes),
        gridTemplateColumns: "repeat(24, minmax(0, 1fr))",
      }}
    >
      {Array.from({ length: 24 }, (_, hour) => (
        <span key={hour} className="overflow-hidden pl-px">
          {hour % Math.max(step, 1) === 0
            ? (hourLabel?.(hour) ?? String(hour).padStart(2, "0"))
            : null}
        </span>
      ))}
    </div>
  );
}
