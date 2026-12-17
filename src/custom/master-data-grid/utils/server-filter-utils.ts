import type { Localization } from "@ayasofyazilim-clomerce/ui/lib/format-date";
import type { ServerFilterConfig, ServerFilterValue } from "../types";
import { scopedKey } from "./url-scope";

export type { ServerFilterValue };

/** The URL keys a filter writes, under `prefix` when one is given. */
export function urlKeysOf(
  filter: ServerFilterConfig,
  prefix?: string
): string[] {
  const keys =
    filter.type === "date-range"
      ? [filter.keyFrom, filter.keyTo]
      : [filter.key];
  return keys.map((key) => scopedKey(key, prefix));
}

export function visibleFilters(
  filters: ServerFilterConfig[] | undefined
): ServerFilterConfig[] {
  return (filters ?? []).filter((filter) => filter.when !== false);
}

export type SearchBoxFilter = Extract<ServerFilterConfig, { type: "string" }>;

/**
 * The filter drawn as the Search box: the first visible string filter with
 * `searchBox`, when search is on (a grid sets `enableSearch`; a filter bar
 * rendered without one has no box). Others with the flag stay chips.
 */
export function searchBoxFilter(
  filters: ServerFilterConfig[] | undefined,
  enableSearch: boolean | undefined
): SearchBoxFilter | undefined {
  if (!enableSearch) return undefined;
  return visibleFilters(filters).find(
    (filter): filter is SearchBoxFilter =>
      filter.type === "string" && filter.searchBox === true
  );
}

/** How many visible string filters carry `searchBox` (more than one is a mistake). */
export function searchBoxCount(filters: ServerFilterConfig[] | undefined) {
  return visibleFilters(filters).filter(
    (filter) => filter.type === "string" && filter.searchBox === true
  ).length;
}

/** The visible filters drawn as chips or panel fields: all but the Search box. */
export function chipFilters(
  filters: ServerFilterConfig[] | undefined,
  enableSearch: boolean | undefined
): ServerFilterConfig[] {
  const box = searchBoxFilter(filters, enableSearch);
  return visibleFilters(filters).filter((filter) => filter !== box);
}

/** A filter's value from its URL keys (under `prefix` when one is given). */
export function readFilterValue(
  filter: ServerFilterConfig,
  params: URLSearchParams,
  prefix?: string
): ServerFilterValue | undefined {
  if (filter.type === "date-range") {
    const from = params.get(scopedKey(filter.keyFrom, prefix)) ?? undefined;
    const to = params.get(scopedKey(filter.keyTo, prefix)) ?? undefined;
    return from || to ? { from, to } : undefined;
  }

  const key = scopedKey(filter.key, prefix);

  if (filter.type === "array" || filter.type === "string-array") {
    const all = params.getAll(key).filter(Boolean);
    return all.length ? all : undefined;
  }

  const raw = params.get(key);
  if (raw === null || raw === "") return undefined;

  if (filter.type === "boolean") {
    if (raw === "true") return true;
    if (raw === "false") return false;
    return undefined;
  }

  if (filter.type === "number") {
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : undefined;
  }

  return raw;
}

/** Every applied filter's value, keyed by the filter's own (un-prefixed) key. */
export function readFilterValues(
  filters: ServerFilterConfig[],
  params: URLSearchParams,
  prefix?: string
): Record<string, ServerFilterValue> {
  const values: Record<string, ServerFilterValue> = {};
  filters.forEach((filter) => {
    const value = readFilterValue(filter, params, prefix);
    if (value !== undefined) values[filter.key] = value;
  });
  return values;
}

/**
 * The zone a `date` filter's picker writes the picked day in: DatePicker
 * (without `useTime`) reports it as midnight in `localStorage.tenantTimeZone`,
 * or in UTC when that is unset or cannot be read (on the server).
 */
export function datePickerTimeZone(): string {
  if (typeof window === "undefined") return "UTC";
  try {
    return window.localStorage.getItem("tenantTimeZone") || "UTC";
  } catch {
    return "UTC";
  }
}

/** A day of the calendar; `month` runs from 1 to 12. */
export interface FilterCalendarDay {
  year: number;
  month: number;
  day: number;
}

const DAY_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * The calendar day a `date` filter's value stands for. A `yyyy-MM-dd` value is
 * that day; a moment is its day in `timeZone`, by default the zone the picker
 * wrote it in, so the day that was picked comes back whatever the browser's
 * zone and `localization.timeZone` are.
 */
export function dateFilterDay(
  value: string,
  timeZone: string = datePickerTimeZone()
): FilterCalendarDay | undefined {
  const dayOnly = DAY_ONLY.exec(value);
  if (dayOnly) {
    return {
      year: Number(dayOnly[1]),
      month: Number(dayOnly[2]),
      day: Number(dayOnly[3]),
    };
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return undefined;
  const options: Intl.DateTimeFormatOptions = {
    year: "numeric",
    month: "numeric",
    day: "numeric",
  };
  let format: Intl.DateTimeFormat;
  try {
    format = new Intl.DateTimeFormat("en-US", { ...options, timeZone });
  } catch {
    // An unknown zone name must not break the chip's render.
    format = new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" });
  }
  const parts = format.formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((entry) => entry.type === type)?.value);
  return { year: part("year"), month: part("month"), day: part("day") };
}

/** `timeZone` undefined formats in the browser's zone. */
function formatDate(
  value: string,
  locale: string | undefined,
  timeZone: string | undefined
): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(locale, {
    timeZone,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function labelOf(
  options: ReadonlyArray<{ label: string; value: string }>,
  value: string
): string {
  const hit = options.find((option) => option.value === value);
  return hit ? hit.label : value;
}

/**
 * A filter's value as its chip shows it. `dateTimeZone` is the zone a `date`
 * filter's moment is read in; it defaults to the zone the picker writes in
 * (see `datePickerTimeZone`).
 */
export function formatFilterValue(
  filter: ServerFilterConfig,
  value: ServerFilterValue,
  localization?: Localization,
  dateTimeZone?: string
): string {
  if (filter.type === "date-range") {
    // The range picker stores the start of each picked day in the browser's
    // zone and reads it back there, so the chip formats it there too. In
    // `localization.timeZone`, a zone behind the browser's, it showed the day
    // before each picked day.
    const range = value as { from?: string; to?: string };
    const locale = localization?.locale;
    const from = range.from ? formatDate(range.from, locale, undefined) : "";
    const to = range.to ? formatDate(range.to, locale, undefined) : "";
    return `${from} – ${to}`;
  }

  if (filter.type === "date") {
    // The picker writes the picked day as midnight in its own zone. Shown in
    // `localization.timeZone`, a zone behind that one, it was the day before.
    const day = dateFilterDay(String(value), dateTimeZone);
    if (!day) return String(value);
    return formatDate(
      new Date(Date.UTC(day.year, day.month - 1, day.day)).toISOString(),
      localization?.locale,
      "UTC"
    );
  }

  if (filter.type === "boolean") {
    const hit = filter.options.find((option) => option.value === value);
    return hit ? hit.label : String(value);
  }

  if (filter.type === "select") {
    return labelOf(filter.options, String(value));
  }

  if (filter.type === "array") {
    const values = value as string[];
    const shown = values.slice(0, 2).map((v) => labelOf(filter.options, v));
    const rest = values.length - shown.length;
    return rest > 0 ? `${shown.join(", ")} +${rest}` : shown.join(", ");
  }

  if (filter.type === "string-array") {
    return (value as string[]).join(", ");
  }

  return String(value);
}
