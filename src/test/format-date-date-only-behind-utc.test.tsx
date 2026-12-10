/**
 * @time-zone America/New_York
 */
import { render, screen } from "@testing-library/react";
import type { Column, Row } from "@tanstack/react-table";
import { formatToLocalizedDate } from "../lib/format-date";
import { CellRenderer } from "../custom/master-data-grid/components/table/cell-renderer";

// #1169: `new Date("2025-03-05")` is UTC midnight, the evening of the 4th in
// a zone behind UTC, so a date-only value was shown as the day before. A
// `yyyy-MM-dd` value is a calendar day and reads as that day in every zone.

const localization = {
  lang: "en",
  locale: "en-US",
  timeZone: "America/New_York",
};
const dateOptions: Intl.DateTimeFormatOptions = {
  day: "2-digit",
  month: "short",
  year: "numeric",
};

describe("formatToLocalizedDate with a date-only string behind UTC", () => {
  it("runs behind UTC", () => {
    expect(new Date(2025, 2, 5).getTimezoneOffset()).toBeGreaterThan(0);
  });

  it("shows the day in the process zone", () => {
    expect(
      formatToLocalizedDate({ localization, date: "2025-03-05", dateOptions })
    ).toBe("Mar 05, 2025");
  });

  it("shows the day in a given zone, ahead of or behind UTC", () => {
    for (const timeZone of [
      "America/New_York",
      "Pacific/Honolulu",
      "UTC",
      "Asia/Tokyo",
    ]) {
      expect(
        formatToLocalizedDate({
          localization,
          date: "2025-03-05",
          dateOptions,
          timeZone,
        })
      ).toBe("Mar 05, 2025");
    }
  });

  it("still reads a full ISO moment in the given zone", () => {
    const date = "2025-03-05T02:00:00Z";
    expect(
      formatToLocalizedDate({ localization, date, dateOptions })
    ).toBe("Mar 04, 2025");
    expect(
      formatToLocalizedDate({ localization, date, dateOptions, timeZone: "UTC" })
    ).toBe("Mar 05, 2025");
  });
});

describe("MasterDataGrid date cell with a date-only value behind UTC", () => {
  it("shows the stored day", () => {
    render(
      <CellRenderer
        value="2025-03-05"
        row={{} as Row<unknown>}
        column={{} as Column<unknown>}
        columnId="due"
        isEditing={false}
        schemaProperty={{ type: "string", format: "date" }}
        localization={localization}
      />
    );
    expect(screen.getByText("Mar 05, 2025")).toBeInTheDocument();
    expect(screen.queryByText(/Mar 04, 2025/)).not.toBeInTheDocument();
  });
});
