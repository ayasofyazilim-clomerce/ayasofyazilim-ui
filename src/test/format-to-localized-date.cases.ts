/**
 * The shared contract of `formatToLocalizedDate`. Two copies of the function
 * exist, because neither repository may depend on the other:
 *
 * - web-utils: `app-config/localization.ts` (server and client)
 * - ayasofyazilim-ui: `src/lib/format-date.ts` (server and client)
 *
 * This file is kept identical in both repositories, as
 * `test/format-to-localized-date.cases.ts` here and
 * `src/test/format-to-localized-date.cases.ts` in ui. A change to either
 * function changes this table in both, in the same day.
 *
 * Every case names its time zone, so the result doesn't depend on the zone
 * the tests run in. Options without an hour keep the text the same across ICU
 * versions.
 */

export interface FormatCase {
  name: string;
  date: string;
  lang: string;
  dateLocale?: string;
  timeZone?: string;
  dateOptions?: Intl.DateTimeFormatOptions;
  expected: string;
}

const short: Intl.DateTimeFormatOptions = {
  day: "2-digit",
  month: "short",
  year: "numeric",
};
const long: Intl.DateTimeFormatOptions = {
  day: "2-digit",
  month: "long",
  year: "numeric",
};

export const FORMAT_CASES: readonly FormatCase[] = [
  // A date-only value is a calendar day in every zone (ui #1212).
  ...["America/New_York", "Pacific/Honolulu", "UTC", "Asia/Tokyo"].map(
    (timeZone): FormatCase => ({
      name: `date-only in ${timeZone}`,
      date: "2025-03-05",
      lang: "en",
      dateLocale: "en-US",
      timeZone,
      dateOptions: short,
      expected: "Mar 05, 2025",
    })
  ),
  // A full ISO moment is read in the given zone.
  {
    name: "moment behind UTC",
    date: "2025-03-05T02:00:00Z",
    lang: "en",
    dateLocale: "en-US",
    timeZone: "America/New_York",
    dateOptions: short,
    expected: "Mar 04, 2025",
  },
  {
    name: "moment in UTC",
    date: "2025-03-05T02:00:00Z",
    lang: "en",
    dateLocale: "en-US",
    timeZone: "UTC",
    dateOptions: short,
    expected: "Mar 05, 2025",
  },
  {
    name: "moment ahead of UTC",
    date: "2025-03-05T22:00:00Z",
    lang: "en",
    dateLocale: "en-US",
    timeZone: "Asia/Tokyo",
    dateOptions: short,
    expected: "Mar 06, 2025",
  },
  // dateLocale wins over lang; without it, lang formats.
  {
    name: "dateLocale over lang",
    date: "2025-03-05",
    lang: "en",
    dateLocale: "en-GB",
    timeZone: "UTC",
    dateOptions: long,
    expected: "05 March 2025",
  },
  {
    name: "lang without dateLocale",
    date: "2025-03-05",
    lang: "tr",
    timeZone: "UTC",
    dateOptions: long,
    expected: "05 Mart 2025",
  },
  {
    name: "Turkish date locale for an English reader",
    date: "2026-09-29T08:11:00Z",
    lang: "en",
    dateLocale: "tr-TR",
    timeZone: "Europe/Istanbul",
    dateOptions: long,
    expected: "29 Eylül 2026",
  },
];
