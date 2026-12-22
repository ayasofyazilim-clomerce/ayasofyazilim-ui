// No "use client": server components call `formatToLocalizedDate` too.

export type Localization = {
  locale: string;
  timeZone: string;
  lang: string;
  /** Formats dates when given; otherwise they follow `lang`. */
  dateLocale?: string;
};

// `new Date("2025-03-05")` is UTC midnight, the day before in every zone
// behind UTC. A date-only value is a calendar day, not a moment.
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

// Same contract as web-utils app-config/localization.ts; change both together, with test/format-to-localized-date.cases.ts there and src/test/format-to-localized-date.cases.ts here.
export function formatToLocalizedDate({
  localization,
  date,
  dateOptions = {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  },
  timeZone,
}: {
  localization: Localization;
  date: string | Date;
  dateOptions?: Intl.DateTimeFormatOptions;
  timeZone?: string;
}) {
  const _date = typeof date === "string" ? new Date(date) : date;
  // Read a date-only value in the zone it was parsed in, so every zone shows that day.
  const dateOnly = typeof date === "string" && DATE_ONLY.test(date);
  const dateString = _date.toLocaleDateString(
    localization.dateLocale || localization.lang,
    { ...dateOptions, timeZone: dateOnly ? "UTC" : timeZone }
  );
  return dateString;
}
