import { formatToLocalizedDate } from "../lib/format-date";
import { FORMAT_CASES } from "./format-to-localized-date.cases";

// The table is a byte-for-byte copy of web-utils' `test/format-to-localized-date.cases.ts`.
// Never edit it here alone: change it, and both functions, in both repositories.
describe("formatToLocalizedDate: the contract shared with web-utils", () => {
  it("has cases", () => {
    expect(FORMAT_CASES.length).toBeGreaterThan(0);
  });

  it.each(FORMAT_CASES)("$name", (testCase) => {
    expect(
      formatToLocalizedDate({
        localization: {
          lang: testCase.lang,
          locale: testCase.lang,
          timeZone: testCase.timeZone ?? "UTC",
          dateLocale: testCase.dateLocale,
        },
        date: testCase.date,
        dateOptions: testCase.dateOptions,
        timeZone: testCase.timeZone,
      })
    ).toBe(testCase.expected);
  });
});
