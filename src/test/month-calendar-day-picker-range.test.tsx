/**
 * @time-zone America/New_York
 */
import React from "react";
import { render } from "@testing-library/react";
import type * as DayPickerModule from "react-day-picker";
import { MonthCalendar } from "../custom/month-calendar";

// The package allows react-day-picker from 9.11, whose CalendarDay has no
// `isoDate`. Strip it from every day so the calendar can't depend on it.
jest.mock("react-day-picker", () => {
  const actual =
    jest.requireActual<typeof DayPickerModule>("react-day-picker");
  const DayPicker = (props: DayPickerModule.DayPickerProps) => {
    const Day = props.components?.Day;
    return (
      <actual.DayPicker
        {...props}
        components={{
          ...props.components,
          ...(Day && {
            Day: (dayProps: DayPickerModule.DayProps) => {
              const day = Object.assign(
                Object.create(Object.getPrototypeOf(dayProps.day)),
                dayProps.day,
                { isoDate: undefined }
              );
              return <Day {...dayProps} day={day} />;
            },
          }),
        }}
      />
    );
  };
  return { ...actual, DayPicker };
});

it("finds a day's items without CalendarDay.isoDate", () => {
  const { container } = render(
    <MonthCalendar
      items={[{ id: "a", date: "2026-12-03", label: "Annual review" }]}
      today={new Date(2026, 11, 14)}
    />
  );
  const cell = container.querySelector('td[data-day="2026-12-03"]');
  expect(
    cell?.querySelector('ul [data-slot="month-calendar-item"]')
  ).toHaveTextContent("Annual review");
});
