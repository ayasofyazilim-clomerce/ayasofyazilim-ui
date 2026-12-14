/**
 * @time-zone America/New_York
 */
import React from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToString } from "react-dom/server";
import { tr } from "date-fns/locale";
import {
  MonthCalendar,
  type MonthCalendarItem,
} from "../custom/month-calendar";

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({ children, onClick, ...props }: React.ComponentProps<"a">) => (
    <a
      {...props}
      onClick={(event) => {
        onClick?.(event);
        event.preventDefault();
      }}
    >
      {children}
    </a>
  ),
}));

// Every test runs behind UTC: a `yyyy-MM-dd` read as UTC midnight would land
// on the day before.
const today = new Date(2026, 11, 14);

const cell = (container: HTMLElement, isoDay: string) => {
  const found = container.querySelector<HTMLElement>(
    `td[data-day="${isoDay}"]`
  );
  if (!found) throw new Error(`no cell for ${isoDay}`);
  return found;
};

const chipTexts = (element: HTMLElement) =>
  Array.from(
    element.querySelectorAll('ul [data-slot="month-calendar-item"]')
  ).map((node) => node.textContent);

const caption = (container: HTMLElement) =>
  container.querySelector('[data-slot="month-calendar-caption"]')
    ?.textContent;

const crowded: MonthCalendarItem[] = [1, 2, 3, 4, 5].map((n) => ({
  id: `c${n}`,
  date: "2026-12-10",
  label: `Item ${n}`,
  description: `Owner ${n}`,
}));

describe("MonthCalendar", () => {
  it("puts each item on its day, in the order given", () => {
    const { container } = render(
      <MonthCalendar
        items={[
          { id: "a", date: "2026-12-03", label: "Annual review" },
          { id: "b", date: "2026-12-22", label: "Contract renewal" },
          { id: "c", date: "2026-12-03", label: "Fire drill" },
        ]}
        today={today}
      />
    );
    expect(chipTexts(cell(container, "2026-12-03"))).toEqual([
      "Annual review",
      "Fire drill",
    ]);
    expect(chipTexts(cell(container, "2026-12-22"))).toEqual([
      "Contract renewal",
    ]);
    expect(chipTexts(cell(container, "2026-12-04"))).toEqual([]);
  });

  it("keeps a yyyy-MM-dd day on that day behind UTC, and a Date on its local day", () => {
    const { container } = render(
      <MonthCalendar
        items={[
          { id: "a", date: "2026-12-01", label: "First of the month" },
          { id: "b", date: new Date(2026, 11, 5, 23, 30), label: "Late" },
        ]}
        today={today}
      />
    );
    expect(chipTexts(cell(container, "2026-12-01"))).toEqual([
      "First of the month",
    ]);
    expect(chipTexts(cell(container, "2026-11-30"))).toEqual([]);
    expect(chipTexts(cell(container, "2026-12-05"))).toEqual(["Late"]);
  });

  it("shows up to maxItemsPerDay chips, then +N more with the day's full list", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <MonthCalendar items={crowded} maxItemsPerDay={2} today={today} />
    );
    const day = cell(container, "2026-12-10");
    expect(chipTexts(day)).toEqual(["Item 1", "Item 2"]);

    await user.click(within(day).getByRole("button", { name: "+3 more" }));

    const list = await screen.findByRole("dialog");
    expect(list).toHaveTextContent("Thursday, December 10th, 2026");
    const items = within(list).getAllByRole("listitem");
    expect(items.map((item) => item.textContent)).toEqual([
      "Item 1Owner 1",
      "Item 2Owner 2",
      "Item 3Owner 3",
      "Item 4Owner 4",
      "Item 5Owner 5",
    ]);
  });

  it("shows no +N more when the day fits", () => {
    const { container } = render(
      <MonthCalendar items={crowded.slice(0, 3)} today={today} />
    );
    const day = cell(container, "2026-12-10");
    expect(chipTexts(day)).toHaveLength(3);
    expect(
      day.querySelector('[data-slot="month-calendar-more"]')
    ).toBeNull();
  });

  it("gives a narrow day its count, which opens the same list", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <MonthCalendar items={crowded} today={today} />
    );
    const count = within(cell(container, "2026-12-10")).getByRole("button", {
      name: "5 items",
    });
    expect(count).toHaveTextContent("5");

    await user.click(count);
    expect(
      within(await screen.findByRole("dialog")).getAllByRole("listitem")
    ).toHaveLength(5);
  });

  it("links an item with an href, keeps one without as text, and reports clicks", async () => {
    const user = userEvent.setup();
    const onItemClick = jest.fn();
    const { container } = render(
      <MonthCalendar
        items={[
          {
            id: "a",
            date: "2026-12-03",
            label: "Annual review",
            href: "/records/a",
            tone: "destructive",
          },
          { id: "b", date: "2026-12-04", label: "No link" },
        ]}
        onItemClick={onItemClick}
        today={today}
      />
    );
    const link = within(cell(container, "2026-12-03")).getByRole("link", {
      name: "Annual review",
    });
    expect(link).toHaveAttribute("href", "/records/a");
    expect(link).toHaveAttribute("data-tone", "destructive");

    await user.click(link);
    expect(onItemClick).toHaveBeenCalledWith(
      expect.objectContaining({ id: "a" })
    );

    const plain = within(cell(container, "2026-12-04")).getByRole("button", {
      name: "No link",
    });
    await user.click(plain);
    expect(onItemClick).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: "b" })
    );
  });

  it("renders an item without href or onItemClick as plain text", () => {
    const { container } = render(
      <MonthCalendar
        items={[{ id: "a", date: "2026-12-03", label: "Just text" }]}
        today={today}
      />
    );
    const day = cell(container, "2026-12-03");
    expect(within(day).queryByRole("link")).toBeNull();
    expect(within(day).getByText("Just text").tagName).toBe("SPAN");
  });

  it("moves between months and back to today's month", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <MonthCalendar
        items={[{ id: "a", date: "2027-01-14", label: "Next year" }]}
        today={today}
      />
    );
    expect(caption(container)).toBe("December 2026");

    await user.click(screen.getByRole("button", { name: "Next month" }));
    expect(caption(container)).toBe("January 2027");
    expect(chipTexts(cell(container, "2027-01-14"))).toEqual(["Next year"]);

    await user.click(screen.getByRole("button", { name: "Previous month" }));
    await user.click(screen.getByRole("button", { name: "Previous month" }));
    expect(caption(container)).toBe("November 2026");

    await user.click(screen.getByRole("button", { name: "Today" }));
    expect(caption(container)).toBe("December 2026");
  });

  it("asks the app for the next month when the month is controlled", async () => {
    const user = userEvent.setup();
    const onMonthChange = jest.fn();
    const { container } = render(
      <MonthCalendar
        items={[]}
        month={new Date(2026, 11, 20)}
        onMonthChange={onMonthChange}
        today={today}
      />
    );

    await user.click(screen.getByRole("button", { name: "Next month" }));
    expect(onMonthChange).toHaveBeenCalledWith(new Date(2027, 0, 1));
    expect(caption(container)).toBe("December 2026");
  });

  it("uses the locale and the labels passed in", () => {
    const { container } = render(
      <MonthCalendar
        items={crowded}
        labels={{
          today: "Bugün",
          previousMonth: "Önceki ay",
          nextMonth: "Sonraki ay",
          more: (count) => `+${count} daha`,
          items: (count) => `${count} kayıt`,
        }}
        locale={tr}
        today={today}
      />
    );
    expect(caption(container)).toBe("Aralık 2026");
    expect(cell(container, "2026-12-14")).toHaveAttribute(
      "aria-label",
      "14 Aralık 2026 Pazartesi"
    );
    const weekdays = container.querySelectorAll("th");
    expect(weekdays[0]).toHaveTextContent("Pzt");
    expect(screen.getByRole("button", { name: "Bugün" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Önceki ay" })
    ).toBeInTheDocument();
    const day = cell(container, "2026-12-10");
    expect(
      within(day).getByRole("button", { name: "+2 daha" })
    ).toBeInTheDocument();
    expect(
      within(day).getByRole("button", { name: "5 kayıt" })
    ).toBeInTheDocument();
  });

  it("lets weekStartsOn win over the locale's week start", () => {
    const { container } = render(
      <MonthCalendar items={[]} locale={tr} today={today} weekStartsOn={0} />
    );
    expect(container.querySelectorAll("th")[0]).toHaveTextContent("Paz");
  });

  it("leaves today unmarked in a server render, even in today's month", () => {
    jest.useFakeTimers({ now: new Date(2026, 11, 14, 9) });
    try {
      const html = renderToString(
        <MonthCalendar items={[]} defaultMonth={new Date(2026, 11, 1)} />
      );
      expect(html).toContain('data-day="2026-12-14"');
      expect(html).not.toMatch(/data-today|rdp-today|aria-current|Today,/);
    } finally {
      jest.useRealTimers();
    }
  });

  it("marks a trusted today for sight and for screen readers", () => {
    const { container } = render(<MonthCalendar items={[]} today={today} />);
    const day = cell(container, "2026-12-14");
    expect(day).toHaveAttribute("data-today");
    expect(day).toHaveAttribute("aria-current", "date");
    expect(day).toHaveAttribute("aria-label", "Monday, December 14th, 2026");
    expect(cell(container, "2026-12-13")).not.toHaveAttribute("data-today");
    expect(cell(container, "2026-12-13")).not.toHaveAttribute("aria-current");
  });

  it("skips an item whose date is not a date", () => {
    const { container } = render(
      <MonthCalendar
        items={[
          { id: "a", date: "not a date", label: "Broken" },
          { id: "b", date: "2026-12-03", label: "Fine" },
        ]}
        today={today}
      />
    );
    expect(container).not.toHaveTextContent("Broken");
    expect(chipTexts(cell(container, "2026-12-03"))).toEqual(["Fine"]);
  });

  it("hides its own header with hideNavigation", () => {
    const { container } = render(
      <MonthCalendar hideNavigation items={[]} month={today} />
    );
    expect(caption(container)).toBeUndefined();
    expect(screen.queryByRole("button", { name: "Today" })).toBeNull();
  });
});
