/**
 * @time-zone Europe/Istanbul
 */
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ServerFilterBar } from "../custom/master-data-grid/components/filters/server-filter-bar";
import { formatFilterValue } from "../custom/master-data-grid/utils/server-filter-utils";
import type {
  MasterDataGridConfig,
  ServerFilterConfig,
} from "../custom/master-data-grid/types";

// #1151: the browser is ahead of `localization.timeZone`. The date-range picker
// stores the start of each picked day in the browser's zone (UTC+3 here), so
// 1 Jan 2027 is 2026-12-31T21:00:00.000Z, and reads it back in that zone.

const push = jest.fn();
let search = new URLSearchParams();

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: (...args: unknown[]) => push(...args) }),
  usePathname: () => "/en/orders",
  useSearchParams: () => search,
}));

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

describe("date-range chip after a pick in the calendar, browser on UTC+3", () => {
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

  // 15:00 on 15 Sep 2026 in Istanbul, so the calendar's "Today" is the 15th.
  beforeEach(() => {
    push.mockClear();
    search = new URLSearchParams();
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
  });

  it("shows the picked days with localization.timeZone UTC", async () => {
    const config: MasterDataGridConfig<{ name: string }> = {
      localization: { locale: "en-GB", timeZone: "UTC", lang: "en" },
      schema: { type: "object", properties: { name: { type: "string" } } },
      serverFilters: [range],
    };
    const user = userEvent.setup();
    const { rerender } = render(<ServerFilterBar config={config} />);

    await user.click(screen.getByTestId("server-filter-add"));
    await user.click(screen.getByTestId("server-filter-option-range"));
    // The picker is lazy-loaded; allow for a slow first load.
    await user.click(
      await screen.findByTestId("range_calendar_icon", {}, { timeout: 10000 })
    );
    await user.click(screen.getByRole("button", { name: /^Today,/ }));
    await user.keyboard("{ArrowRight}{Enter}");
    await user.click(screen.getByTestId("server-filter-chip-range"));

    // The picker wrote the start of 15 and 16 Sep in UTC+3.
    const url = String(push.mock.calls[push.mock.calls.length - 1][0]);
    search = new URLSearchParams(url.slice(url.indexOf("?") + 1));
    expect(search.get("from")).toBe("2026-09-14T21:00:00.000Z");
    expect(search.get("to")).toBe("2026-09-15T21:00:00.000Z");

    // The App Router re-renders with the new URL.
    rerender(<ServerFilterBar config={config} />);
    expect(screen.getByTestId("server-filter-chip-range")).toHaveTextContent(
      "15/09/2026 – 16/09/2026"
    );
  }, 30000);
});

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
