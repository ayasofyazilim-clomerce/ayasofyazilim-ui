/**
 * Pure helpers for a day cut into periods: `{ start, end, kind }` with minutes
 * since 00:00 and `end` up to 1440. Server-safe (no React, no "use client").
 *
 * A day value is sorted, does not overlap, and has no period of the empty
 * kind: a gap means "the empty kind". Every helper that returns periods returns
 * that shape. Periods that overlap on the way in are resolved: a later one in
 * the list wins where they meet.
 */

export const MINUTES_PER_DAY = 1440;

export type DayPeriod = {
  /** Minutes since 00:00, 0 to 1439. */
  start: number;
  /** Minutes since 00:00, 1 to 1440 (1440 is midnight at the end of the day). */
  end: number;
  /** The id of the kind; what it means is the caller's business. */
  kind: string;
};

/** The sizes a day can be cut into, in minutes. All of them divide the day. */
export type DayBlockMinutes = 15 | 30 | 60;

const isMinute = (value: number) => Number.isFinite(value);

/**
 * Reads a time of day typed by a person: `6:00`, `06:00`, `600` and `0600` all
 * mean 06:00. Returns minutes since 00:00, or `null` when the text is not a
 * time. `24:00` (midnight at the end of the day) is only read with
 * `allowMidnight`, for an end.
 */
export function parseTime(
  text: string,
  { allowMidnight = false }: { allowMidnight?: boolean } = {},
): number | null {
  const match = /^(\d{1,2}):?(\d{2})$/.exec(text.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (minutes > 59) return null;
  if (hours === 24 && minutes === 0)
    return allowMidnight ? MINUTES_PER_DAY : null;
  if (hours > 23) return null;
  return hours * 60 + minutes;
}

/** `HH:mm` for minutes since 00:00; 1440 is `24:00`. */
export function formatTime(minutes: number): string {
  const clamped = Math.min(Math.max(Math.round(minutes), 0), MINUTES_PER_DAY);
  const hours = Math.floor(clamped / 60);
  const rest = clamped % 60;
  return `${String(hours).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}

function cut(
  list: DayPeriod[],
  start: number,
  end: number,
): DayPeriod[] {
  const kept: DayPeriod[] = [];
  for (const period of list) {
    if (period.end <= start || period.start >= end) {
      kept.push(period);
      continue;
    }
    if (period.start < start) kept.push({ ...period, end: start });
    if (period.end > end) kept.push({ ...period, start: end });
  }
  return kept;
}

/**
 * Sorts, drops what is not a period, resolves overlaps (a later period in the
 * list wins; one of the empty kind clears what is before it and is not kept)
 * and joins neighbours of the same kind.
 */
export function mergePeriods(
  periods: readonly DayPeriod[],
  emptyKind?: string,
): DayPeriod[] {
  let placed: DayPeriod[] = [];
  for (const period of periods) {
    if (!isMinute(period.start) || !isMinute(period.end)) continue;
    const start = Math.max(period.start, 0);
    const end = Math.min(period.end, MINUTES_PER_DAY);
    if (end <= start) continue;
    // A period of the empty kind cuts what is there and adds nothing.
    placed =
      period.kind === emptyKind
        ? cut(placed, start, end)
        : [...cut(placed, start, end), { start, end, kind: period.kind }];
  }
  placed.sort((a, b) => a.start - b.start);
  const merged: DayPeriod[] = [];
  for (const period of placed) {
    const last = merged[merged.length - 1];
    if (last && last.kind === period.kind && last.end >= period.start) {
      last.end = Math.max(last.end, period.end);
    } else {
      merged.push({ ...period });
    }
  }
  return merged;
}

/**
 * Puts `kind` on `[start, end)` and cuts whatever was there. Painting the empty
 * kind clears the range. Works on minutes, so a period that does not sit on the
 * block size keeps its own edges outside the painted range.
 */
export function paintPeriods(
  periods: readonly DayPeriod[],
  start: number,
  end: number,
  kind: string,
  emptyKind?: string,
): DayPeriod[] {
  const from = Math.max(Math.min(start, end), 0);
  const to = Math.min(Math.max(start, end), MINUTES_PER_DAY);
  if (to <= from) return mergePeriods(periods, emptyKind);
  const kept: DayPeriod[] = [];
  for (const period of mergePeriods(periods, emptyKind)) {
    if (period.end <= from || period.start >= to) {
      kept.push(period);
      continue;
    }
    if (period.start < from) kept.push({ ...period, end: from });
    if (period.end > to) kept.push({ ...period, start: to });
  }
  if (kind !== emptyKind) kept.push({ start: from, end: to, kind });
  return mergePeriods(kept, emptyKind);
}

/** True when every start and end sits on the block size. */
export function isOnGrid(
  periods: readonly DayPeriod[],
  blockMinutes: DayBlockMinutes,
): boolean {
  return periods.every(
    (period) =>
      period.start % blockMinutes === 0 && period.end % blockMinutes === 0,
  );
}

/**
 * The kind of every block of the day, in order. A block that a period covers
 * only in part takes the kind that covers most of it (the earlier one on a tie;
 * a gap counts as the empty kind).
 */
export function periodsToBlocks(
  periods: readonly DayPeriod[],
  blockMinutes: DayBlockMinutes,
  emptyKind: string,
): string[] {
  const merged = mergePeriods(periods, emptyKind);
  const count = MINUTES_PER_DAY / blockMinutes;
  const blocks: string[] = [];
  for (let index = 0; index < count; index += 1) {
    const from = index * blockMinutes;
    const to = from + blockMinutes;
    const covered = new Map<string, number>();
    let used = 0;
    for (const period of merged) {
      const overlap = Math.min(period.end, to) - Math.max(period.start, from);
      if (overlap > 0) {
        covered.set(period.kind, (covered.get(period.kind) ?? 0) + overlap);
        used += overlap;
      }
    }
    if (blockMinutes - used > 0) {
      covered.set(
        emptyKind,
        (covered.get(emptyKind) ?? 0) + blockMinutes - used,
      );
    }
    let best = emptyKind;
    let bestMinutes = -1;
    for (const [kind, minutes] of covered) {
      if (minutes > bestMinutes) {
        best = kind;
        bestMinutes = minutes;
      }
    }
    blocks.push(best);
  }
  return blocks;
}

/** The periods of a day given as one kind per block; neighbours are joined. */
export function blocksToPeriods(
  blocks: readonly string[],
  blockMinutes: DayBlockMinutes,
  emptyKind: string,
): DayPeriod[] {
  return mergePeriods(
    blocks.map((kind, index) => ({
      start: index * blockMinutes,
      end: (index + 1) * blockMinutes,
      kind,
    })),
    emptyKind,
  );
}

/**
 * Minutes per kind. Gaps are counted under `emptyKind` when it is given;
 * without it they are left out.
 */
export function minutesPerKind(
  periods: readonly DayPeriod[],
  emptyKind?: string,
): Record<string, number> {
  const totals: Record<string, number> = {};
  let used = 0;
  for (const period of mergePeriods(periods, emptyKind)) {
    const minutes = period.end - period.start;
    totals[period.kind] = (totals[period.kind] ?? 0) + minutes;
    used += minutes;
  }
  if (emptyKind !== undefined) {
    totals[emptyKind] = (totals[emptyKind] ?? 0) + MINUTES_PER_DAY - used;
  }
  return totals;
}

export type DayPeriodRow = { start: string; end: string; kind: string };

export type DayPeriodRowErrorCode =
  | "invalid-time"
  | "off-grid"
  | "not-after-start"
  | "overlap"
  | "missing-kind"
  | "unknown-kind";

export type DayPeriodRowError = {
  /** Index of the row in the list given. */
  row: number;
  field: "start" | "end" | "kind";
  code: DayPeriodRowErrorCode;
};

export type ValidateRowsOptions = {
  blockMinutes: DayBlockMinutes;
  /** When given, a row's kind must be one of these ids. */
  kinds?: readonly string[];
  /** Rows of this kind are an error too: gaps already mean it. */
  emptyKind?: string;
};

/**
 * Checks typed rows. `periods` is set only when there are no errors: sorted,
 * joined where the same kind touches. A row with nothing in it is skipped, so
 * a list with no rows is valid and means an empty day.
 */
export function validatePeriodRows(
  rows: readonly DayPeriodRow[],
  { blockMinutes, kinds, emptyKind }: ValidateRowsOptions,
): { periods: DayPeriod[] | null; errors: DayPeriodRowError[] } {
  const errors: DayPeriodRowError[] = [];
  const parsed: { row: number; start: number; end: number; kind: string }[] =
    [];
  rows.forEach((row, index) => {
    if (!row.start.trim() && !row.end.trim() && !row.kind) return;
    const start = parseTime(row.start);
    const end = parseTime(row.end, { allowMidnight: true });
    if (start === null)
      errors.push({ row: index, field: "start", code: "invalid-time" });
    else if (start % blockMinutes !== 0)
      errors.push({ row: index, field: "start", code: "off-grid" });
    if (end === null)
      errors.push({ row: index, field: "end", code: "invalid-time" });
    else if (end % blockMinutes !== 0)
      errors.push({ row: index, field: "end", code: "off-grid" });
    if (start !== null && end !== null && end <= start) {
      errors.push({ row: index, field: "end", code: "not-after-start" });
    }
    if (!row.kind || row.kind === emptyKind) {
      errors.push({ row: index, field: "kind", code: "missing-kind" });
    } else if (kinds && !kinds.includes(row.kind)) {
      errors.push({ row: index, field: "kind", code: "unknown-kind" });
    }
    if (start !== null && end !== null && end > start) {
      parsed.push({ row: index, start, end, kind: row.kind });
    }
  });
  const sorted = [...parsed].sort((a, b) => a.start - b.start || a.end - b.end);
  let furthestEnd = 0;
  for (const current of sorted) {
    if (current.start < furthestEnd) {
      errors.push({ row: current.row, field: "start", code: "overlap" });
    }
    furthestEnd = Math.max(furthestEnd, current.end);
  }
  if (errors.length > 0) {
    const order = { start: 0, end: 1, kind: 2 };
    errors.sort((a, b) => a.row - b.row || order[a.field] - order[b.field]);
    return { periods: null, errors };
  }
  return {
    periods: mergePeriods(
      parsed.map(({ start, end, kind }) => ({ start, end, kind })),
      emptyKind,
    ),
    errors,
  };
}

/** One row per period, as the typed-times dialog starts from. */
export function periodsToRows(periods: readonly DayPeriod[]): DayPeriodRow[] {
  return periods.map((period) => ({
    start: formatTime(period.start),
    end: formatTime(period.end),
    kind: period.kind,
  }));
}
