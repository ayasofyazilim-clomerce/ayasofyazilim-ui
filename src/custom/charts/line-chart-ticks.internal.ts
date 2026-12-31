// Calendar arithmetic in a time zone, for LineChart. Calendar steps are counted with `Date.UTC` and then moved to the
// zone with `Intl`, so one calculation serves every zone, the browser's own too.

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
// Further out, the neighbouring days that the calculations look at are no dates any more.
const LIMIT = 8.64e15 - 2 * DAY;

/** `Date.UTC`, which reads the years 0 to 99 as 1900 to 1999. */
function utc(year: number, month = 0, day = 1, h = 0, min = 0, s = 0): number {
  const date = new Date(0);
  date.setUTCFullYear(year, month, day);
  return date.setUTCHours(h, min, s, 0);
}

const clocks = new Map<string, Intl.DateTimeFormat>();

/** What the clock of `timeZone` shows at `t`, read as if it were a UTC time. */
function wallTime(t: number, timeZone: string | undefined): number {
  let clock = clocks.get(timeZone ?? "");
  if (!clock) {
    clock = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      era: "short",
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
  let before = false;
  for (const { type, value } of clock.formatToParts(t))
    if (type === "era") before = value.startsWith("B");
    else part[type] = +value;
  const seconds = utc(
    before ? 1 - part.year! : part.year!,
    part.month! - 1,
    part.day,
    part.hour,
    part.minute,
    part.second,
  );
  return seconds + (((t % 1000) + 1000) % 1000);
}

/**
 * The moment at which the clock of `timeZone` shows `wall` (a time written as if it were UTC). A time the clock skips
 * gives the moment after the jump; a time that comes twice gives the first one.
 */
function fromWall(wall: number, timeZone: string | undefined): number {
  const offset = (t: number) => wallTime(t, timeZone) - t;
  const before = wall - offset(wall - DAY);
  const after = wall - offset(wall + DAY);
  const exact = [before, after].filter((t) => wallTime(t, timeZone) === wall);
  return exact.length ? Math.min(...exact) : Math.max(before, after);
}

/** The first moment of a calendar day in `timeZone`. Month and day may run over, as in `Date.UTC`. */
export function startOfDay(
  year: number,
  month: number,
  day: number,
  timeZone: string | undefined,
): number {
  return fromWall(utc(year, month, day), timeZone);
}

/**
 * A point's `x` as milliseconds, or null when it is no date. A date without a time is the start of that day, and a
 * time without an offset is read on the clock of `timeZone`.
 */
export function toMoment(
  x: string | number | Date,
  timeZone: string | undefined,
): number | null {
  if (typeof x !== "string") return inRange(new Date(x).getTime());
  const date = /^(\d{4})-(\d{2})-(\d{2})/.exec(x);
  if (date) {
    const [year, month, day] = [+date[1]!, +date[2]! - 1, +date[3]!];
    // `Date` would take 30 February as 2 March.
    const check = new Date(utc(year, month, day));
    if (check.getUTCMonth() !== month || check.getUTCDate() !== day)
      return null;
    if (x.length === 10) return startOfDay(year, month, day, timeZone);
    if (/^.{10}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/i.test(x)) {
      const wall = inRange(Date.parse(`${x.replace(" ", "T")}Z`));
      return wall === null ? null : fromWall(wall, timeZone);
    }
  }
  return inRange(new Date(x).getTime());
}

const inRange = (t: number): number | null => (Math.abs(t) <= LIMIT ? t : null);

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
const STEPS: ["day" | "month", number, number][] = [
  ["day", 1, 1],
  ["day", 2, 2],
  ["day", 7, 7],
  ["day", 14, 14],
  ["month", 1, 30],
  ["month", 3, 91],
  ["month", 6, 182],
];

/** The day or month starts of one step that lie within the range. */
function stepTicks(
  min: number,
  max: number,
  unit: "day" | "month",
  size: number,
  timeZone: string | undefined,
): number[] {
  const first = new Date(wallTime(min, timeZone));
  const year = first.getUTCFullYear();
  const month = first.getUTCMonth();
  const ticks: number[] = [];
  for (let i = 0; ; i++) {
    const date = new Date(
      unit === "day"
        ? utc(year, month, first.getUTCDate() + i)
        : utc(year, month + i),
    );
    const y = date.getUTCFullYear();
    const m = date.getUTCMonth();
    const d = date.getUTCDate();
    // Counted from a fixed point, so the ticks stay put when the data moves. Day 4 of 1970 was a Monday.
    const count =
      unit === "day" ? date.getTime() / DAY - (size >= 7 ? 4 : 0) : m;
    const wanted = count % size === 0;
    if (!wanted && date.getTime() <= max + 2 * DAY) continue;
    const t = startOfDay(y, m, d, timeZone);
    if (t > max) return ticks;
    if (wanted && t >= min) ticks.push(t);
  }
}

/** The starts of years within the range, every so many years that at most `count` remain. */
function yearTicks(
  min: number,
  max: number,
  count: number,
  timeZone: string | undefined,
): number[] {
  const yearOf = (t: number) =>
    new Date(wallTime(t, timeZone)).getUTCFullYear();
  const from = yearOf(min);
  const first = startOfDay(from, 0, 1, timeZone) < min ? from + 1 : from;
  const last = yearOf(max);
  // Counted, not listed: a date far from the others makes for a great many years.
  const fits = (size: number) =>
    Math.floor(last / size) - Math.ceil(first / size) + 1 <= count;
  let size = Math.max(1, Math.floor((last - first) / count));
  while (!fits(size)) size++;
  const ticks: number[] = [];
  for (let y = Math.ceil(first / size) * size; y <= last; y += size)
    ticks.push(startOfDay(y, 0, 1, timeZone));
  return ticks;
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
  found ??= { unit: "year", ticks: yearTicks(min, max, count, timeZone) };
  // No calendar start in the range, or a single one in less than two days: the two ends say more.
  if (found.ticks.length > (days < 2 ? 1 : 0)) return found;
  return { unit: "time", ticks: min === max ? [min] : [min, max] };
}
