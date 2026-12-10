/**
 * @time-zone Europe/Istanbul
 */
import { describeDateFilterRoundTrip } from "./helpers/date-filter-round-trip";

// #1167: the browser is in Istanbul (UTC+3). It is ahead of a UTC tenant,
// which always worked, and behind a Tokyo tenant, which reopened the filter
// on the day before.
describe("date filter, browser in Istanbul", () => {
  it("runs in UTC+3", () => {
    expect(new Date(2026, 8, 15).getTimezoneOffset()).toBe(-180);
  });

  describeDateFilterRoundTrip([
    {
      name: "ahead of a UTC tenant",
      timeZone: "UTC",
      stored: "2026-09-15T00:00:00.000Z",
    },
    {
      name: "in the tenant's own zone",
      timeZone: "Europe/Istanbul",
      tenantTimeZone: "Europe/Istanbul",
      stored: "2026-09-14T21:00:00.000Z",
    },
    {
      name: "behind a Tokyo tenant",
      timeZone: "Asia/Tokyo",
      tenantTimeZone: "Asia/Tokyo",
      stored: "2026-09-14T15:00:00.000Z",
    },
  ]);
});
