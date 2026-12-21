/**
 * The data of a `ChangeList` (`custom/change-list`), and `groupChangesByDay`, which puts a flat list of entries under a
 * heading per calendar day in the reader's time zone. No React and no "use client", so a server page can group the
 * entries and pass the days on. `Intl` does the time zones and the words; nothing here depends on a date library.
 * The one import is a type, so nothing of the client module it names is loaded.
 */
import type { TimelineTone } from "@ayasofyazilim-clomerce/ui/custom/timeline";

/** One field an entry changed: its old and new value, already written for the reader. */
export interface ChangeListField {
  label: string;
  /** The value before. `null`: the field was empty. */
  from: string | null;
  /** The value after. `null`: the field was cleared. */
  to: string | null;
}

/** A value an entry that creates a record started with. It has no old value. */
export interface ChangeListFirstValue {
  label: string;
  value: string | null;
}

export interface ChangeListEntry {
  /** Unique in the list. */
  id: string;
  /** The user's name, or a word such as "System" when there is none. */
  who: string;
  /** What they did, after their name: "changed 2 fields", "added a file". */
  action: string;
  /** The time of day, as the reader should see it. */
  time: string;
  /** A machine-readable time (`2026-03-01T14:12:00Z`) for the `time` element. */
  dateTime?: string;
  /** The indicator's colour. Say what the tone means in `action` too. */
  tone?: TimelineTone;
  /** What changed, old value first. */
  fields?: ChangeListField[];
  /** One line under the fields, such as a file's name and size. */
  detail?: string;
  /** Shown next to the fold toggle, such as "with 9 fields filled". */
  summary?: string;
  /** The first values of a new record. They are folded behind a toggle. */
  firstValues?: ChangeListFirstValue[];
}

/** The entries of one day, under a heading. */
export interface ChangeListDay {
  /** Unique in the list. */
  id: string;
  /** The heading, as the reader should see it ("16 Dec 2026"). */
  heading: string;
  /** A machine-readable day (`2026-12-16`) for the heading's `time` element. */
  dateTime?: string;
  entries: ChangeListEntry[];
}

/**
 * An entry that is not yet under a day: a `ChangeListEntry` whose `dateTime` is the moment it happened, and is required.
 * `time` may be left out; it is then written from the moment.
 */
export interface ChangeListDatedEntry extends Omit<ChangeListEntry, "time" | "dateTime"> {
  /**
   * When it happened: an ISO 8601 date-time (`2026-12-16T14:12:00Z`) or a `Date`. Give a string its offset or `Z`:
   * `Date` reads one without as the runtime's local time. A date-only string (`2026-12-16`, `2026-12`) is a day, not a
   * moment, and throws.
   */
  dateTime: string | Date;
  /** The time of day as the reader should see it. Default: the moment's time in `timeZone`, written with `timeFormat`. */
  time?: string;
}

export interface GroupChangesByDayOptions {
  /**
   * The IANA time zone whose calendar days the entries go under, normally the reader's (`Europe/Istanbul`). Default: the
   * runtime's own. Pass it whenever the list is rendered on a server: a server's zone is not the reader's.
   */
  timeZone?: string;
  /** The BCP 47 locale the headings and times are written for (`tr-TR`). Default: the runtime's own. */
  locale?: string;
  /**
   * How a day's heading is written. Default `{ dateStyle: "medium" }` ("16 Dec 2026" in `en-GB`). It replaces the
   * default as a whole; its `timeZone` is ignored, the option above decides.
   */
  headingFormat?: Intl.DateTimeFormatOptions;
  /**
   * How an entry's time of day is written when it has no `time`. Default `{ timeStyle: "short" }` ("14:12" in `en-GB`).
   * It replaces the default as a whole; its `timeZone` is ignored.
   */
  timeFormat?: Intl.DateTimeFormatOptions;
}

const DEFAULT_HEADING_FORMAT: Intl.DateTimeFormatOptions = { dateStyle: "medium" };
const DEFAULT_TIME_FORMAT: Intl.DateTimeFormatOptions = { timeStyle: "short" };

// `new Date("2026-12-16")` is UTC midnight: the evening before in every zone behind UTC. So are `2026-12` and `2026`.
const DATE_ONLY = /^\d{4}(?:-\d{2}){0,2}$/;

function readMoment(entry: ChangeListDatedEntry): Date {
  const { dateTime } = entry;
  const date =
    typeof dateTime === "string" && DATE_ONLY.test(dateTime.trim())
      ? new Date(Number.NaN)
      : new Date(dateTime);
  if (Number.isNaN(date.getTime())) {
    throw new RangeError(
      `groupChangesByDay: the dateTime of entry "${entry.id}" is not a valid date-time`,
    );
  }
  return date;
}

/**
 * Puts entries under a heading per calendar day in `timeZone`: the newest day first, and in a day the newest entry
 * first (entries at the same moment keep their order). A day's `id` and `dateTime` are its date (`2026-12-16`); its
 * heading is written with `Intl.DateTimeFormat(locale, headingFormat)`. An entry keeps its fields; `time` is written
 * from the moment when it is left out, and `dateTime` becomes a string (a `Date` as its `toISOString()`, a string as
 * given).
 *
 * Throws a `RangeError` for an entry whose `dateTime` is not a valid date-time (and, as `Intl` does, for an unknown time
 * zone): an entry that cannot be placed is a bug in the data, and leaving it out would hide a change.
 */
export function groupChangesByDay(
  entries: readonly ChangeListDatedEntry[],
  {
    timeZone,
    locale,
    headingFormat = DEFAULT_HEADING_FORMAT,
    timeFormat = DEFAULT_TIME_FORMAT,
  }: GroupChangesByDayOptions = {},
): ChangeListDay[] {
  // The day's key in a fixed locale and calendar, so it is the same whatever `locale` is.
  const dayKey = new Intl.DateTimeFormat("en-US", {
    timeZone,
    calendar: "gregory",
    numberingSystem: "latn",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const heading = new Intl.DateTimeFormat(locale, { ...headingFormat, timeZone });
  const timeOfDay = new Intl.DateTimeFormat(locale, { ...timeFormat, timeZone });

  const sorted = entries
    .map((entry) => ({ entry, date: readMoment(entry) }))
    .sort((a, b) => b.date.getTime() - a.date.getTime());

  const days = new Map<string, { date: Date; entries: ChangeListEntry[] }>();
  for (const { entry, date } of sorted) {
    const parts = dayKey.formatToParts(date);
    const part = (type: Intl.DateTimeFormatPartTypes) =>
      parts.find((p) => p.type === type)?.value ?? "";
    const key = `${part("year").padStart(4, "0")}-${part("month")}-${part("day")}`;
    let day = days.get(key);
    if (!day) {
      day = { date, entries: [] };
      days.set(key, day);
    }
    day.entries.push({
      ...entry,
      time: entry.time ?? timeOfDay.format(date),
      dateTime:
        typeof entry.dateTime === "string" ? entry.dateTime : date.toISOString(),
    });
  }

  // Sorted again by key: where a zone turns its clocks back over midnight, a later moment can fall on an earlier day.
  return [...days.entries()]
    .sort(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0))
    .map(([key, day]) => ({
      id: key,
      heading: heading.format(day.date),
      dateTime: key,
      entries: day.entries,
    }));
}
