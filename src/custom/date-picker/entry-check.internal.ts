// Types only: the grid loads the picker on demand, and this file at once.
import type { DateEntry } from "./entry.internal";

// Not public API: what a form and a data grid do with an unfinished date.

/** How far the question about an `adjusted` day is. */
export type DateQuestion = "asked" | "answered" | undefined;

/** A second click of a double click is not an answer to what the first one showed. */
const SAME_ACTION_MS = 500;

export function isDateDone(entry: DateEntry | undefined) {
  return !entry || entry.status === "empty" || entry.status === "complete";
}

/** Whether a save has to stop for this date. */
export function isDateOpen(entry: DateEntry | undefined, question: DateQuestion) {
  return (
    !isDateDone(entry) &&
    !(entry?.status === "adjusted" && question === "answered")
  );
}

/**
 * The question is over with the next date: the picker always reports
 * `impossible` before another correction. `incomplete` may be about the time only.
 */
export function questionAfter(entry: DateEntry, question: DateQuestion) {
  return entry.status === "adjusted" || entry.status === "incomplete"
    ? question
    : undefined;
}

/**
 * The question after a try to save. A day the picker changed stops the first
 * one; the user then knows what the next one sends.
 */
export function questionAfterSave(
  entry: DateEntry | undefined,
  question: DateQuestion,
  blockedAt: number
): DateQuestion {
  if (entry?.status !== "adjusted" || question === "answered") return question;
  const isSameAction = performance.now() - blockedAt < SAME_ACTION_MS;
  return question && !isSameAction ? "answered" : "asked";
}

export function fillDateText(text: string, entry: DateEntry) {
  return text
    .replaceAll("{typed}", () => entry.typedText ?? entry.text)
    .replaceAll("{date}", () => entry.text);
}

/** Whether the box holds something that is no whole date. */
export function isDateUnfinished(entry: DateEntry | undefined) {
  return entry?.status === "incomplete" || entry?.status === "impossible";
}

/** Whether an element is a part of a date box: the day, the month or the year. */
export function isDatePart(element: EventTarget | null) {
  return element instanceof Element && !!element.closest("[data-type]");
}

/** The part of a date to go on with: the first that is missing, else the first. */
export function datePartToFocus(box: Element | null | undefined) {
  return (
    box?.querySelector<HTMLElement>("[data-type][data-placeholder]") ??
    box?.querySelector<HTMLElement>('[data-type]:not([data-type="literal"])')
  );
}
