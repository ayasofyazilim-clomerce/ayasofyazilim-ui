import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

// Hoisting note: this jest.mock is hoisted to the top of THIS module and
// registers in the registry shared by the whole test file, so the filter bar
// imported below sees it. A test file imports this helper, not the bar.
import { ServerFilterBar } from "../../custom/master-data-grid/components/filters/server-filter-bar";
import type {
  MasterDataGridConfig,
  ServerFilterConfig,
} from "../../custom/master-data-grid/types";

const push = jest.fn();
let search = new URLSearchParams();

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: (...args: unknown[]) => push(...args) }),
  usePathname: () => "/en/orders",
  useSearchParams: () => search,
}));

/** The URL the mocked `useSearchParams` returns, until the next test. */
export function setSearchParams(params: URLSearchParams) {
  search = params;
}

/** The picker's date segment of `type` ("day", "month", "year"). */
export function segment(type: string) {
  return document
    .querySelector('[data-testid="day_calendar_input_1"]')
    ?.querySelector(`[role="spinbutton"][data-type="${type}"]`)?.textContent;
}

export const day: ServerFilterConfig = {
  type: "date",
  key: "day",
  label: "Day",
  placeholder: "Day",
};

export interface RoundTripCase {
  /** What the case is about, for the test name. */
  name: string;
  /** The grid's `localization.timeZone`. */
  timeZone: string;
  /** `localStorage.tenantTimeZone`, the zone DatePicker writes in; unset when omitted. */
  tenantTimeZone?: string;
  /** The URL value for 15 Sep 2026: midnight in `timeZone`. */
  stored: string;
}

function lastUrlValue() {
  const url = String(push.mock.calls[push.mock.calls.length - 1][0]);
  return new URLSearchParams(url.slice(url.indexOf("?") + 1));
}

export async function settle() {
  // The picker is lazy-loaded.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

/**
 * Picks 15 Sep 2026 in a `date` server filter, then checks the URL value, the
 * chip and the reopened picker.
 */
export function describeDateFilterRoundTrip(cases: RoundTripCase[]) {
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

  // 12:00 UTC on 15 Sep 2026: the calendar's "Today" is the 15th from
  // UTC-12 to UTC+11, which covers every zone these tests run in.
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

  it.each(cases)(
    "$name: reopens on the picked day and shows it in the chip",
    async ({ timeZone, tenantTimeZone, stored }) => {
      if (tenantTimeZone)
        localStorage.setItem("tenantTimeZone", tenantTimeZone);
      const config: MasterDataGridConfig<{ name: string }> = {
        localization: { locale: "en-GB", timeZone, lang: "en" },
        schema: { type: "object", properties: { name: { type: "string" } } },
        serverFilters: [day],
      };
      const user = userEvent.setup();
      const { rerender } = render(<ServerFilterBar config={config} />);

      await user.click(screen.getByTestId("server-filter-add"));
      await user.click(screen.getByTestId("server-filter-option-day"));
      // Allow for a slow first load of the lazy picker.
      await user.click(
        await screen.findByTestId("day_calendar_icon", {}, { timeout: 10000 }),
      );
      await user.click(screen.getByRole("button", { name: /^Today,/ }));

      search = lastUrlValue();
      expect(search.get("day")).toBe(stored);

      // The App Router re-renders with the new URL; the editor closes.
      rerender(<ServerFilterBar config={config} />);
      await user.keyboard("{Escape}");
      const chip = screen.getByTestId("server-filter-chip-day");
      expect(chip).toHaveTextContent("15/09/2026");

      // Reopen: the picker shows the picked day, not the day before.
      await user.click(chip);
      await settle();
      expect(segment("day")).toBe("15");
      expect(segment("month")).toBe("09");
      expect(segment("year")).toBe("2026");
    },
    30000,
  );
}
