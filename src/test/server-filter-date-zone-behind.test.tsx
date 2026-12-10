/**
 * @time-zone America/New_York
 */
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  day,
  describeDateFilterRoundTrip,
  segment,
  setSearchParams,
  settle,
} from "./helpers/date-filter-round-trip";
import { FilterValueEditor } from "../custom/master-data-grid/components/filters/filter-value-editor";
import { ServerFilterContent } from "../custom/master-data-grid/components/filters/server-filter";
import type { MasterDataGridConfig } from "../custom/master-data-grid/types";

// #1167: a `date` server filter stored midnight in the tenant's zone and read
// it back in the browser's, so a browser behind the tenant reopened it on the
// day before. The browser here is in New York, behind every tenant zone below.
describe("date filter, browser behind the tenant zone", () => {
  it("runs behind UTC", () => {
    expect(new Date(2026, 8, 15).getTimezoneOffset()).toBeGreaterThan(0);
  });

  describeDateFilterRoundTrip([
    {
      name: "tenant zone UTC, unset in localStorage",
      timeZone: "UTC",
      stored: "2026-09-15T00:00:00.000Z",
    },
    {
      name: "tenant zone Istanbul in both places",
      timeZone: "Europe/Istanbul",
      tenantTimeZone: "Europe/Istanbul",
      stored: "2026-09-14T21:00:00.000Z",
    },
    {
      // The chip formats in localization.timeZone; the picker used to write in
      // UTC (no tenantTimeZone), so the chip showed the day before.
      name: "localization.timeZone New York, tenantTimeZone unset",
      timeZone: "America/New_York",
      stored: "2026-09-15T04:00:00.000Z",
    },
  ]);

  it("opens the filter dialog on the URL's day in localization.timeZone", async () => {
    setSearchParams(new URLSearchParams("day=2026-09-14T21:00:00.000Z"));
    const config: MasterDataGridConfig<{ name: string }> = {
      localization: {
        locale: "en-GB",
        timeZone: "Europe/Istanbul",
        lang: "en",
      },
      schema: { type: "object", properties: { name: { type: "string" } } },
      serverFilters: [day],
    };
    // The server filter panel does not read the table.
    render(<ServerFilterContent config={config} table={{} as never} />);
    await screen.findByTestId("day_calendar_input_1", {}, { timeout: 10000 });
    expect(segment("day")).toBe("15");
    expect(segment("month")).toBe("09");
  }, 30000);

  it("without a timeZone prop, reads and writes in the picker's tenantTimeZone", async () => {
    localStorage.setItem("tenantTimeZone", "Europe/Istanbul");
    const onChange = jest.fn();
    render(
      <FilterValueEditor
        filter={day}
        value="2026-09-14T21:00:00.000Z"
        onChange={onChange}
      />,
    );
    await settle();
    await screen.findByTestId("day_calendar_input_1", {}, { timeout: 10000 });
    expect(segment("day")).toBe("15");

    const user = userEvent.setup();
    await user.click(screen.getByTestId("day_calendar_icon"));
    await user.click(screen.getByRole("button", { name: /^Today,/ }));
    expect(onChange).toHaveBeenLastCalledWith("2026-09-14T21:00:00.000Z");
  }, 30000);
});
