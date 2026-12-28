"use client";

import { GregorianCalendar, toCalendar } from "@internationalized/date";
import { createContext, useContext, useLayoutEffect, useState } from "react";
import {
  DateFieldStateContext,
  type DateFieldState,
  TimeFieldStateContext,
} from "react-aria-components";

/** What the box of a `DatePicker` holds. */
export type DateEntryStatus =
  /** No part is filled. */
  | "empty"
  /** A part is missing, or the year is below 1000. */
  | "incomplete"
  /** Every part is filled, but there is no such day (31 February). Only while the box has the focus. */
  | "impossible"
  /** The user left the box with an impossible day, and the picker made it the last day of that month. */
  | "adjusted"
  | "complete";

export type DateEntry = {
  status: DateEntryStatus;
  /** What the box shows, as shown: "31/02/2026". */
  text: string;
  /** With `adjusted`: the same with the day the user typed. */
  typedText?: string;
};

/** What the two boxes of a `DateRangePicker` hold. */
export type DateRangeEntry = { start: DateEntry; end: DateEntry };

/** The date and the time of a picker are two inputs. */
type InputName = "date" | "time";
type InputEntry = {
  status: Exclude<DateEntryStatus, "adjusted">;
  text: string;
};

/** Below this, a year is taken for one that is still being typed. */
const FIRST_FULL_YEAR = 1000;

/** Invisible characters React Aria puts around a time for right-to-left text. */
const DIRECTION_MARKS = /[\u2066-\u2069]/g;

function readInput(state: DateFieldState): InputEntry {
  const parts = state.segments.filter((segment) => segment.isEditable);
  const missing = parts.filter((segment) => segment.isPlaceholder).length;
  const { value } = state;
  const isValue = (type: "year" | "month" | "day") => {
    const part = parts.find((segment) => segment.type === type);
    return !part || part.value === value?.[type];
  };
  return {
    text: state.segments
      .map((segment) => segment.text)
      .join("")
      .replace(DIRECTION_MARKS, ""),
    status:
      missing > 0
        ? missing === parts.length
          ? "empty"
          : "incomplete"
        : // React Aria takes over only a date that exists; any other is just shown.
          !value || !isValue("year") || !isValue("month") || !isValue("day")
          ? "impossible"
          : toCalendar(value, new GregorianCalendar()).year < FIRST_FULL_YEAR
            ? "incomplete"
            : "complete",
  };
}

/**
 * Works out a picker's entry from what its inputs show. React Aria reports only
 * dates that exist; this is about all the others.
 */
class DateEntryTracker {
  onEntryChange: ((entry: DateEntry) => void) | undefined;
  private inputs: Partial<Record<InputName, InputEntry>> = {};
  /** The date as it was before the picker's correction, until the user changes the date. */
  private typedDate: string | undefined;
  /** The date was left while impossible: what it shows next is a correction. */
  private isLeft = false;

  /** What one input shows now. */
  readInput = (name: InputName, next: InputEntry) => {
    const before = this.inputs[name];
    if (before?.status === next.status && before.text === next.text) return;
    this.inputs = { ...this.inputs, [name]: next };
    if (!before) {
      // The box as it was mounted is no news.
      return;
    }
    // Going on with the time says nothing about the day.
    if (name === "date") {
      const isCorrected =
        this.isLeft &&
        before.status === "impossible" &&
        next.status === "complete";
      this.typedDate = isCorrected ? before.text : undefined;
      this.isLeft = false;
    }
    this.report();
  };

  /** The focus leaves the date. React Aria corrects an impossible day in the same event. */
  leaveDate() {
    this.isLeft = this.inputs.date?.status === "impossible";
  }

  /** A day picked in the calendar is the user's own, also when it is the corrected one. */
  pickDay() {
    if (this.typedDate === undefined) return;
    this.typedDate = undefined;
    this.report();
  }

  getEntry(): DateEntry {
    const { date, time } = this.inputs;
    const withTime = (dateText: string | undefined) =>
      [dateText, time?.text].filter(Boolean).join(" ");
    const text = withTime(date?.text);
    const status = date?.status ?? "empty";
    if (status !== "complete") return { status, text };
    if (time && time.status !== "complete") return { status: "incomplete", text };
    return this.typedDate === undefined
      ? { status, text }
      : { status: "adjusted", text, typedText: withTime(this.typedDate) };
  }

  private report() {
    this.onEntryChange?.(this.getEntry());
  }
}

export function useDateEntryTracker(
  onEntryChange: ((entry: DateEntry) => void) | undefined
) {
  const [tracker] = useState(() => new DateEntryTracker());
  useLayoutEffect(() => {
    tracker.onEntryChange = onEntryChange;
  });
  return tracker;
}

/** Set by `DatePicker` around its inputs, for `DateInputReader`. */
export const ReadInputContext = createContext<
  DateEntryTracker["readInput"] | null
>(null);

/**
 * Hands what a `DateInput` shows to the picker around it. `DateInput` has room
 * for segments only, so its first segment renders this.
 */
export function DateInputReader({ segment }: { segment: unknown }) {
  const readInputOf = useContext(ReadInputContext);
  const date = useContext(DateFieldStateContext);
  const time = useContext(TimeFieldStateContext);
  const state = date ?? time;
  const isFirst = state?.segments[0] === segment;
  useLayoutEffect(() => {
    if (readInputOf && state && isFirst)
      readInputOf(date ? "date" : "time", readInput(state));
  });
  return null;
}
