// Calendar arithmetic in a time zone, for LineChart. Calendar steps are counted with `Date.UTC` and then moved to the
// zone with `Intl`, so one calculation serves every zone, the browser's own too.

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

const clocks = new Map<string, Intl.DateTimeFormat>();

/** What the clock of `timeZone` shows at `t`, read as if it were a UTC time. */
function wallTime(t: number, timeZone: string | undefined): number {
  let clock = clocks.get(timeZone ?? "");
  if (!clock) {
    clock = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
    clocks.set(timeZone ?? "", clock);
  }
  const part: Record<string, number> = {};
  for (const { type, value } of clock.formatToParts(t)) part[type] = +value;
  const seconds = Date.UTC(
    part.year!,
    part.month! - 1,
    part.day,
    part.hour,
    part.minute,
    part.second,
  );
  return seconds + (((t % 1000) + 1000) % 1000);
}

/**
 * The first moment of a calendar day in `timeZone`. Month and day may run over, as in `Date.UTC`. Where the clock skips
 * midnight it is the first moment after the jump; where midnight comes twice it is the first one.
 */
export function startOfDay(
  year: number,
  month: number,
  day: number,
  timeZone: string | undefined,
): number {
  const wall = Date.UTC(year, month, day);
  const offset = (t: number) => wallTime(t, timeZone) - t;
  const before = wall - offset(wall - DAY);
  const after = wall - offset(wall + DAY);
  const exact = [before, after].filter((t) => wallTime(t, timeZone) === wall);
  return exact.length ? Math.min(...exact) : Math.max(before, after);
}

/** A point's `x` as milliseconds, or null when it is no date. A date without a time is the start of that day. */
export function toMoment(
  x: string | number | Date,
  timeZone: string | undefined,
): number | null {
  if (typeof x === "string") {
    const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(x);
    if (dateOnly) {
      const [year, month, day] = [+dateOnly[1]!, +dateOnly[2]!, +dateOnly[3]!];
      const check = new Date(Date.UTC(year, month - 1, day));
      if (check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day)
        return null;
      return startOfDay(year, month - 1, day, timeZone);
    }
  }
  const t = new Date(x).getTime();
  return Number.isNaN(t) ? null : t;
}

export function isStartOfDay(t: number, timeZone: string | undefined): boolean {
  const date = new Date(wallTime(t, timeZone));
  return (
    startOfDay(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate(),
      timeZone,
    ) === t
  );
}

export type TickUnit = "time" | "day" | "month" | "year";

// Smallest first: [unit, size of the step in that unit, rough length in days]. A step of 7 or 14 days is a week.
// Past these come steps of as many years as fit.
const STEPS: [Exclude<TickUnit, "time">, number, number][] = [
  ["day", 1, 1],
  ["day", 2, 2],
  ["day", 7, 7],
  ["day", 14, 14],
  ["month", 1, 30],
  ["month", 3, 91],
  ["month", 6, 182],
];

/** The calendar starts of one step that lie within the range. */
function stepTicks(
  min: number,
  max: number,
  unit: Exclude<TickUnit, "time">,
  size: number,
  timeZone: string | undefined,
): number[] {
  const first = new Date(wallTime(min, timeZone));
  const year = first.getUTCFullYear();
  const month = first.getUTCMonth();
  const ticks: number[] = [];
  for (let i = 0; ; i++) {
    let date: Date;
    if (unit === "day")
      date = new Date(Date.UTC(year, month, first.getUTCDate() + i));
    else if (unit === "month") date = new Date(Date.UTC(year, month + i, 1));
    else date = new Date(Date.UTC(year + i, 0, 1));
    const y = date.getUTCFullYear();
    const m = date.getUTCMonth();
    const d = date.getUTCDate();
    // Counted from a fixed point, so the ticks stay put when the data moves. Day 4 of 1970 was a Monday.
    const count =
      unit === "day"
        ? date.getTime() / DAY - (size >= 7 ? 4 : 0)
        : unit === "month"
          ? m
          : y;
    const wanted = count % size === 0;
    if (!wanted && date.getTime() <= max + 2 * DAY) continue;
    const t = startOfDay(y, m, d, timeZone);
    if (t > max) return ticks;
    if (wanted && t >= min) ticks.push(t);
  }
}

/** At most `count` (at least 2) axis ticks between `min` and `max`, on calendar steps in `timeZone`. */
export function timeTicks(
  min: number,
  max: number,
  count: number,
  timeZone: string | undefined,
): { unit: TickUnit; ticks: number[] } {
  const days = (max - min) / DAY;
  let found: { unit: TickUnit; ticks: number[] } | undefined;
  for (const [unit, size, length] of STEPS) {
    if (days / length > count + 1) continue;
    const ticks = stepTicks(min, max, unit, size, timeZone);
    if (ticks.length > count) continue;
    found = { unit, ticks };
    break;
  }
  const years = Math.max(1, Math.floor(days / 365 / (count + 1)));
  for (let size = years; !found; size++) {
    const ticks = stepTicks(min, max, "year", size, timeZone);
    if (ticks.length <= count) found = { unit: "year", ticks };
  }
  // No calendar start in the range, or a single one in less than two days: the two ends say more.
  if (found.ticks.length > (days < 2 ? 1 : 0)) return found;
  return { unit: "time", ticks: min === max ? [min] : [min, max] };
}
