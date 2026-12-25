/**
 * The data of a `ChangeList` (`custom/change-list`), and `groupChangesByDay`, which puts a flat list of entries under a
 * heading per calendar day in the reader's time zone. No React and no "use client", so a server page can group the
 * entries and pass the days on. `Intl` does the time zones and the words; `@internationalized/date` (already a
 * dependency, with no React) reads the moments. The other imports are types (React's node type for an entry's extras,
 * and the timeline's tone), so nothing of React or of the client module they name is loaded.
 */
import { parseAbsolute } from "@internationalized/date";
import type { ReactNode } from "react";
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
  /**
   * A short label after the action text, such as "Superseded" or "Correction". Rendered as given: keep it short, and
   * do not rely on its colour alone. `false`, `null`, `undefined` and `""` show nothing.
   */
  badge?: ReactNode;
  /**
   * The entry's own buttons, on a row of their own under its text and folds. Rendered as given, with no wrapper role:
   * give each button a name of its own, since the same button repeats on every entry. From a server page this must be
   * a client component element. `false`, `null`, `undefined` and `""` show nothing.
   */
  actions?: ReactNode;
  /**
   * The wording this entry had before. A string keeps its line breaks; a node may hold block elements. It has its own
   * fold, opened by `showEarlierText` and closed by `hideEarlierText`. `false`, `null`, `undefined` and `""` show no
   * fold.
   */
  earlierText?: ReactNode;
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
   * When it happened: a valid `Date`, or a string that `parseAbsolute` from `@internationalized/date` reads. That is an
   * ISO 8601 date-time that ends in `Z` or an offset (`+03:00`, `+0300`, `+03`), where the time and its parts may be left
   * out: `2026-12-16T14:12:00Z`, `2026-12-16T17:12:00.250+03:00`, `2026-12-16T14Z`, even `2026-12-16Z`. Send a full
   * time: a date with `Z` and no time is midnight UTC, the evening before for a reader behind UTC. The parser also reads
   * day `00` as the last day of the month before.
   *
   * Anything else throws a `RangeError`: no `Z` or offset (`2026-12-16T10:00`, `2026-12-16`), a day past the month's end
   * (`2026-02-30T10:00Z`), text such as `12/16/2026`, an invalid `Date`, and a value of another type.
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

function invalidMoment(entry: ChangeListDatedEntry, cause?: unknown) {
  return new RangeError(
    `groupChangesByDay: the dateTime of entry "${entry.id}" is not an ISO 8601 date-time with Z or an offset, or a valid Date`,
    { cause },
  );
}

/**
 * A string is read strictly, with `parseAbsolute`: `new Date(string)` takes "12/16/2026", "0" or 30 February and puts
 * them on some day, and reads a date-time without an offset in the runtime's zone, which differs between a server and
 * the browser. The zone passed to `parseAbsolute` only shapes its result; `toDate()` is the same instant in any zone.
 */
function readMoment(entry: ChangeListDatedEntry): Date {
  const { dateTime } = entry;
  if (typeof dateTime === "string") {
    try {
      return parseAbsolute(dateTime, "UTC").toDate();
    } catch (error) {
      throw invalidMoment(entry, error);
    }
  }
  // Untyped JSON can bring a number, `null` or nothing; they get the same error as a bad string.
  const time = dateTime instanceof Date ? dateTime.getTime() : Number.NaN;
  if (Number.isNaN(time)) throw invalidMoment(entry);
  return new Date(time);
}

/**
 * Puts entries under a heading per calendar day in `timeZone`: the newest day first, and in a day the newest entry
 * first (entries at the same moment keep their order). A day's `id` and `dateTime` are its date (`2026-12-16`); its
 * heading is written with `Intl.DateTimeFormat(locale, headingFormat)`. An entry keeps its fields; `time` is written
 * from the moment when it is left out, and `dateTime` becomes the moment's `toISOString()` (`2026-12-16T14:12:00.000Z`),
 * whatever form it came in.
 *
 * Throws a `RangeError` that names the entry, with the parser's error as its `cause` for a string, for a `dateTime` that
 * `parseAbsolute` does not read, that is not a valid `Date`, or that is of another type (and, as `Intl` does, for an
 * unknown time zone): an entry that cannot be placed is a bug in the data, and leaving it out would hide a change.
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
      // The parsed instant, not the app's string: short forms (`T10Z`, `+03`, a date with `Z` alone) are not valid
      // `datetime` values, and `toISOString()` is the same on a server and in the browser.
      dateTime: date.toISOString(),
    });
  }

  // Sorted again by key: where a zone turns its clocks back over midnight, a later moment can fall on an earlier day.
  // Keys compare as text, which holds for four-digit years; only a `Date` past 9999 (a string cannot be) would sort out
  // of place.
  return [...days.entries()]
    .sort(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0))
    .map(([key, day]) => ({
      id: key,
      heading: heading.format(day.date),
      dateTime: key,
      entries: day.entries,
    }));
}
