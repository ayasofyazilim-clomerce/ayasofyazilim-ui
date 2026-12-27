/**
 * @time-zone America/New_York
 */
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ServerFilterBar } from "../custom/master-data-grid/components/filters/server-filter-bar";
import {
  dateFilterDay,
  formatFilterValue,
} from "../custom/master-data-grid/utils/server-filter-utils";
import type {
  MasterDataGridConfig,
  ServerFilterConfig,
} from "../custom/master-data-grid/types";

// #1158, #1167: the browser is behind the zone the date picker writes in.
// DatePicker writes a picked day as midnight in `localStorage.tenantTimeZone`,
// or UTC when that is unset, but reads `defaultValue` in the browser's zone,
// so 15 Sep (2026-09-15T00:00:00.000Z) reopened on 14 Sep in New York. The
// chip formatted it in `localization.timeZone` and could show 14 Sep as well.

const push = jest.fn();
let search = new URLSearchParams();

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: (...args: unknown[]) => push(...args) }),
  usePathname: () => "/en/orders",
  useSearchParams: () => search,
}));

const day: ServerFilterConfig = {
  type: "date",
  key: "day",
  label: "Day",
  placeholder: "Day",
};

const config = (timeZone: string): MasterDataGridConfig<{ name: string }> => ({
  localization: { locale: "en-GB", timeZone, lang: "en" },
  schema: { type: "object", properties: { name: { type: "string" } } },
  serverFilters: [day],
});

/** The picker's shown day and month, from its date field's segments. */
function pickerDay() {
  const segment = (type: string) =>
    document.querySelector<HTMLElement>(
      `[data-testid="day_calendar_input_1"] [role="spinbutton"][data-type="${type}"]`
    )?.textContent;
  return `${segment("day")}/${segment("month")}/${segment("year")}`;
}

function lastPushedParams() {
  const url = String(push.mock.calls[push.mock.calls.length - 1][0]);
  return new URLSearchParams(url.slice(url.indexOf("?") + 1));
}

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
    addListener: jest.fn(),
    removeListener: jest.fn(),
    dispatchEvent: jest.fn(),
  })) as unknown as typeof window.matchMedia;
});

// 08:00 on 15 Sep 2026 in New York (15:00 in Istanbul), so the calendar's
// "Today" is the 15th in every zone used here.
beforeEach(() => {
  push.mockClear();
  search = new URLSearchParams();
  localStorage.removeItem("tenantTimeZone");
  jest.useFakeTimers({
    now: Date.parse("2026-09-15T12:00:00.000Z"),
    doNotFake: [
      "nextTick",
      "setImmediate",
      "clearImmediate",
      "setInterval",
      "clearInterval",
      "setTimeout",
      "clearTimeout",
      "queueMicrotask",
      "requestAnimationFrame",
      "cancelAnimationFrame",
      "requestIdleCallback",
      "cancelIdleCallback",
      "hrtime",
      "performance",
    ],
  });
});

afterEach(() => {
  jest.useRealTimers();
  localStorage.removeItem("tenantTimeZone");
});

describe("date filter in a browser behind the picker's zone", () => {
  it("runs behind UTC", () => {
    expect(new Date(2026, 8, 15).getTimezoneOffset()).toBeGreaterThan(0);
  });

  it.each([
    ["UTC", undefined, "2026-09-15T00:00:00.000Z"],
    ["America/New_York", undefined, "2026-09-15T00:00:00.000Z"],
    ["UTC", "Europe/Istanbul", "2026-09-14T21:00:00.000Z"],
    ["America/New_York", "Europe/Istanbul", "2026-09-14T21:00:00.000Z"],
  ])(
    "picks, shows and reopens on the picked day (timeZone %s, tenant zone %s)",
    async (timeZone, tenantTimeZone, written) => {
      if (tenantTimeZone) localStorage.setItem("tenantTimeZone", tenantTimeZone);
      const user = userEvent.setup();
      const { rerender } = render(<ServerFilterBar config={config(timeZone)} />);

      await user.click(screen.getByTestId("server-filter-add"));
      await user.click(screen.getByTestId("server-filter-option-day"));
      // The picker is lazy-loaded; allow for a slow first load.
      await user.click(
        await screen.findByTestId("day_calendar_icon", {}, { timeout: 10000 })
      );
      await user.click(screen.getByRole("button", { name: /^Today,/ }));

      // The URL value is unchanged: midnight of the day in the picker's zone.
      search = lastPushedParams();
      expect(search.get("day")).toBe(written);

      // The App Router re-renders with the new URL.
      rerender(<ServerFilterBar config={config(timeZone)} />);
      const chip = screen.getByTestId("server-filter-chip-day");
      expect(chip).toHaveTextContent("15/09/2026");

      await user.click(chip);
      await screen.findByTestId("day_calendar_input_1");
      expect(pickerDay()).toBe("15/09/2026");
    },
    30000
  );

  it("reopens a URL value on its day, picks the next day from there", async () => {
    search = new URLSearchParams("day=2027-01-01T00:00:00.000Z");
    const user = userEvent.setup();
    render(<ServerFilterBar config={config("America/New_York")} />);

    const chip = screen.getByTestId("server-filter-chip-day");
    expect(chip).toHaveTextContent("01/01/2027");
    await user.click(chip);
    await act(async () => {
      await screen.findByTestId("day_calendar_input_1", {}, { timeout: 10000 });
    });
    expect(pickerDay()).toBe("01/01/2027");

    const daySegment = document.querySelector<HTMLElement>(
      '[data-testid="day_calendar_input_1"] [role="spinbutton"][data-type="day"]'
    )!;
    await user.click(daySegment);
    await user.keyboard("{ArrowUp}{Enter}");
    expect(lastPushedParams().get("day")).toBe("2027-01-02T00:00:00.000Z");
  }, 30000);
});

describe("dateFilterDay and the date chip", () => {
  it("reads a moment in the picker's zone, not the browser's", () => {
    expect(dateFilterDay("2027-01-01T00:00:00.000Z")).toEqual({
      year: 2027,
      month: 1,
      day: 1,
    });
    localStorage.setItem("tenantTimeZone", "Europe/Istanbul");
    expect(dateFilterDay("2026-12-31T21:00:00.000Z")).toEqual({
      year: 2027,
      month: 1,
      day: 1,
    });
  });

  it("takes a yyyy-MM-dd value as that day", () => {
    localStorage.setItem("tenantTimeZone", "America/New_York");
    expect(dateFilterDay("2027-01-01")).toEqual({
      year: 2027,
      month: 1,
      day: 1,
    });
  });

  it.each(["UTC", "America/New_York", "Europe/Istanbul"])(
    "shows the picked day with timeZone %s",
    (timeZone) => {
      const localization = { locale: "en-GB", timeZone, lang: "en" };
      expect(
        formatFilterValue(day, "2027-01-01T00:00:00.000Z", localization)
      ).toBe("01/01/2027");
      expect(
        formatFilterValue(
          day,
          "2026-12-31T21:00:00.000Z",
          localization,
          "Europe/Istanbul"
        )
      ).toBe("01/01/2027");
      expect(formatFilterValue(day, "2027-01-01", localization)).toBe(
        "01/01/2027"
      );
    }
  );

  it("reads a moment in UTC when the stored zone is not a zone", () => {
    localStorage.setItem("tenantTimeZone", "Not/AZone");
    expect(dateFilterDay("2027-01-01T00:00:00.000Z")).toEqual({
      year: 2027,
      month: 1,
      day: 1,
    });
  });

  it("shows a value that is not a date as it is", () => {
    expect(formatFilterValue(day, "soon")).toBe("soon");
  });
});
