/**
 * @time-zone Europe/Istanbul
 */
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TanstackTableDateFilter } from "../custom/tanstack-table/fields/tanstack-table-filter-date";
import type { TanstackTableDateFilterType } from "../custom/tanstack-table/types";

// #1174: the browser is ahead of UTC. The date filter sent each picked day as
// the browser's midnight, so 1 Jan 2027 went to the URL and the API as
// 2026-12-31T21:00:00.000Z, and a server reading the day in UTC filtered from
// the day before. It now sends midnight in the zone DatePicker writes a day in
// (`localStorage.tenantTimeZone`, UTC when unset).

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

describe("tanstack-table date filter in a browser ahead of UTC", () => {
  it("runs ahead of UTC", () => {
    expect(new Date(2027, 0, 1).toISOString()).toBe(
      "2026-12-31T21:00:00.000Z"
    );
  });

  it("sends a picked range as midnight of each day in UTC", async () => {
    const user = userEvent.setup();
    const { onFilterMultiple } = renderFilter(range);

    await user.click(trigger());
    await user.click(await screen.findByTestId("from_calendar_icon"));
    await user.click(screen.getByRole("button", { name: /^Today,/ }));
    await user.keyboard("{ArrowRight}{Enter}");

    expect(onFilterMultiple).toHaveBeenLastCalledWith([
      { accessorKey: "from", selectedValues: "2026-09-15T00:00:00.000Z" },
      { accessorKey: "to", selectedValues: "2026-09-16T00:00:00.000Z" },
    ]);
  }, 30000);

  it("sends a picked day as midnight in UTC", async () => {
    const user = userEvent.setup();
    const { onFilter } = renderFilter(single);

    await user.click(trigger());
    await user.click(await screen.findByTestId("_calendar_icon"));
    await user.click(screen.getByRole("button", { name: /^Today,/ }));

    expect(onFilter).toHaveBeenLastCalledWith(
      "day",
      "2026-09-15T00:00:00.000Z"
    );
  }, 30000);

  it("shows the range's days and leaves the URL alone", () => {
    const { onFilterMultiple } = renderFilter(
      range,
      "from=2027-01-01T00:00:00.000Z&to=2027-01-31T00:00:00.000Z"
    );
    expect(trigger()).toHaveTextContent("01/01/2027 - 31/01/2027");
    expect(onFilterMultiple).not.toHaveBeenCalled();
  });

  it("shows a yyyy-MM-dd value as that day and leaves the URL alone", () => {
    const { onFilter } = renderFilter(single, "day=2027-01-01");
    expect(trigger()).toHaveTextContent("01/01/2027");
    expect(onFilter).not.toHaveBeenCalled();
  });
});
