/**
 * @time-zone America/New_York
 */
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TanstackTableDateFilter } from "../custom/tanstack-table/fields/tanstack-table-filter-date";
import type { TanstackTableDateFilterType } from "../custom/tanstack-table/types";

// #1174: the browser is behind the zone the filter writes in. DatePicker
// writes a picked day as midnight in `localStorage.tenantTimeZone` (UTC when
// unset). The chip read it back in the browser's zone, on the day before, and
// reopening the picker read it there too and sent the day before to the URL.

const range: TanstackTableDateFilterType = {
  label: "Created",
  startAccessorKey: "from",
  endAccessorKey: "to",
};

const single: TanstackTableDateFilterType = {
  label: "Created",
  startAccessorKey: "day",
};

function renderFilter(dateItem: TanstackTableDateFilterType, search = "") {
  const onFilter = jest.fn();
  const onFilterMultiple = jest.fn();
  render(
    <TanstackTableDateFilter
      accessorKey={dateItem.label}
      dateItem={dateItem}
      locale="en-GB"
      params={new URLSearchParams(search)}
      onFilter={onFilter}
      onFilterMultiple={onFilterMultiple}
    />
  );
  return { onFilter, onFilterMultiple };
}

const trigger = () => screen.getByRole("button", { name: /^Created/ });

/** The single-date picker's shown day, from its date field's segments. */
function pickerDay() {
  const segment = (type: string) =>
    document.querySelector<HTMLElement>(
      `[data-testid="_calendar_input_1"] [role="spinbutton"][data-type="${type}"]`
    )?.textContent;
  return `${segment("day")}/${segment("month")}/${segment("year")}`;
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
// "Today" is the 15th in both zones.
beforeEach(() => {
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

describe("tanstack-table date filter in a browser behind the filter's zone", () => {
  it("runs behind UTC", () => {
    expect(new Date(2027, 0, 1).getTimezoneOffset()).toBeGreaterThan(0);
  });

  it("shows and reopens a URL value on its day without rewriting it", async () => {
    const user = userEvent.setup();
    const { onFilter } = renderFilter(single, "day=2027-01-01T00:00:00.000Z");

    expect(trigger()).toHaveTextContent("01/01/2027");
    await user.click(trigger());
    await screen.findByTestId("_calendar_input_1");
    expect(pickerDay()).toBe("01/01/2027");
    expect(onFilter).not.toHaveBeenCalled();
  }, 30000);

  it("sends a picked day as midnight in the tenant's zone", async () => {
    localStorage.setItem("tenantTimeZone", "Europe/Istanbul");
    const user = userEvent.setup();
    const { onFilter } = renderFilter(single);

    await user.click(trigger());
    await user.click(await screen.findByTestId("_calendar_icon"));
    await user.click(screen.getByRole("button", { name: /^Today,/ }));

    expect(onFilter).toHaveBeenLastCalledWith(
      "day",
      "2026-09-14T21:00:00.000Z"
    );
  }, 30000);

  it("sends a picked range as midnight of each day in the tenant's zone", async () => {
    localStorage.setItem("tenantTimeZone", "Europe/Istanbul");
    const user = userEvent.setup();
    const { onFilterMultiple } = renderFilter(range);

    await user.click(trigger());
    await user.click(await screen.findByTestId("from_calendar_icon"));
    await user.click(screen.getByRole("button", { name: /^Today,/ }));
    await user.keyboard("{ArrowRight}{Enter}");

    expect(onFilterMultiple).toHaveBeenLastCalledWith([
      { accessorKey: "from", selectedValues: "2026-09-14T21:00:00.000Z" },
      { accessorKey: "to", selectedValues: "2026-09-15T21:00:00.000Z" },
    ]);
  }, 30000);

  it("shows a range written in the tenant's zone on its days", () => {
    localStorage.setItem("tenantTimeZone", "Europe/Istanbul");
    const { onFilterMultiple } = renderFilter(
      range,
      "from=2026-12-31T21:00:00.000Z&to=2027-01-30T21:00:00.000Z"
    );
    expect(trigger()).toHaveTextContent("01/01/2027 - 31/01/2027");
    expect(onFilterMultiple).not.toHaveBeenCalled();
  });
});
