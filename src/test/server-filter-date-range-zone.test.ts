/**
 * @time-zone Europe/Istanbul
 */
import { formatFilterValue } from "../custom/master-data-grid/utils/server-filter-utils";
import type { ServerFilterConfig } from "../custom/master-data-grid/types";

// #1151: the browser is ahead of `localization.timeZone`. The date-range picker
// stores the start of each picked day in the browser's zone (UTC+3 here), so
// 1 Jan 2027 is 2026-12-31T21:00:00.000Z, and reads it back in that zone.

const range: ServerFilterConfig = {
  type: "date-range",
  key: "range",
  keyFrom: "from",
  keyTo: "to",
  label: "Range",
  placeholder: "Range",
};

/** What the picker writes for a picked day: its local midnight as ISO. */
const picked = (year: number, month: number, day: number) =>
  new Date(year, month - 1, day).toISOString();

describe("date-range chip in a browser ahead of localization.timeZone", () => {
  it("runs in UTC+3", () => {
    expect(picked(2027, 1, 1)).toBe("2026-12-31T21:00:00.000Z");
  });

  it.each(["UTC", "America/New_York"])(
    "shows the picked days with timeZone %s",
    (timeZone) => {
      expect(
        formatFilterValue(
          range,
          { from: picked(2027, 1, 1), to: picked(2027, 1, 31) },
          { locale: "en-GB", timeZone, lang: "en" }
        )
      ).toBe("01/01/2027 – 31/01/2027");
    }
  );

  it("shows a half-open range's picked day", () => {
    expect(
      formatFilterValue(
        range,
        { to: picked(2027, 3, 1) },
        { locale: "en-GB", timeZone: "UTC", lang: "en" }
      )
    ).toBe(" – 01/03/2027");
  });

  it("keeps the date filter in localization.timeZone", () => {
    const date: ServerFilterConfig = {
      type: "date",
      key: "day",
      label: "Day",
      placeholder: "Day",
    };
    expect(
      formatFilterValue(date, "2027-01-01T00:00:00.000Z", {
        locale: "en-GB",
        timeZone: "UTC",
        lang: "en",
      })
    ).toBe("01/01/2027");
  });
});
