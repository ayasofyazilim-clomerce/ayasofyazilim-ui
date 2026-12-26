"use client";

import {
  deepEquals,
  type ErrorSchema,
  type FieldPathList,
  type RJSFValidationError,
} from "@rjsf/utils";
import {
  type ComponentProps,
  createContext,
  type ElementType,
  type FormEvent,
  type ReactNode,
  type RefObject,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import type { DateEntry } from "../date-picker";
import type { SchemaFormDateEntryLabels } from "./types";
import {
  messageKey,
  toErrorSchemaTree,
  withoutMessages,
} from "./utils/server-errors.internal";

export const DEFAULT_DATE_ENTRY_LABELS: Required<SchemaFormDateEntryLabels> = {
  incomplete: "Enter the whole date, or clear it.",
  incompleteDateTime: "Enter the whole date and time, or clear the date.",
  impossible: "{typed} is not a date. Enter another day.",
  adjusted:
    "{typed} is not a date, so it was changed to {date}. Check it and save again.",
};

/** A second click of a double click is not an answer to what the first one showed. */
const SAME_ACTION_MS = 500;

/** One date widget on screen. */
type DateField = {
  /** The id of the picker's group. */
  id: string;
  path: FieldPathList;
  labels: SchemaFormDateEntryLabels | undefined;
  hasTime: boolean;
  /** Disabled or read-only: the user could not correct it, so it blocks nothing. */
  isLocked: boolean;
  /** What the picker last said; undefined while it holds what the form gave it. */
  entry: DateEntry | undefined;
  /** The error on the field. */
  shown: string | undefined;
  /**
   * How far the question about an `adjusted` day is. It is over with the next
   * date: the picker always reports `impossible` before another correction.
   */
  question: "asked" | "answered" | undefined;
};

function isDone(entry: DateEntry | undefined) {
  return !entry || entry.status === "empty" || entry.status === "complete";
}

/** The first text that says something: a blank one would block without a word. */
function toMessage(
  entry: DateEntry,
  { hasTime, labels }: DateField,
  formLabels: SchemaFormDateEntryLabels | undefined
) {
  const status = entry.status as "incomplete" | "impossible" | "adjusted";
  const key =
    hasTime && status === "incomplete" ? "incompleteDateTime" : status;
  const fill = (text: string) =>
    text
      .replaceAll("{typed}", () => entry.typedText ?? entry.text)
      .replaceAll("{date}", () => entry.text);
  for (const label of [
    labels?.[key],
    labels?.[status],
    formLabels?.[key],
    formLabels?.[status],
  ]) {
    const text = typeof label === "function" ? label(entry) : fill(label ?? "");
    if (text?.trim()) return text;
  }
  return fill(DEFAULT_DATE_ENTRY_LABELS[key] as string);
}

/**
 * The dates of a form that are not what the form would save: half typed, or
 * changed by the picker. A submit asks here first. The errors go to RJSF as
 * `extraErrors`, and appear and change only on a submit, so nothing moves under
 * the pointer on its way to the button.
 */
export class DateEntryStore {
  private fields = new Set<DateField>();
  private errorSchema: ErrorSchema | undefined;
  /** `messageKey`s of all errors shown so far. */
  private shownKeys = new Set<string>();
  private blockedAt = -Infinity;
  /** A blocked submit's form, until its errors arrive. */
  private toFocus: HTMLFormElement | undefined;
  private listeners = new Set<() => void>();

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** For `extraErrors`: the reference changes only with the content. */
  getErrorSchema = () => this.errorSchema;

  /**
   * A picker is on screen, until the returned call. It may come back with what
   * it held: React takes a form off the screen and shows it again (`Activity`,
   * a `Suspense` boundary around it).
   */
  addField(field: DateField) {
    this.fields.add(field);
    this.update();
    return () => {
      this.fields.delete(field);
      this.update();
    };
  }

  report(field: DateField, entry: DateEntry) {
    field.entry = entry;
    // `incomplete` may be about the time only.
    if (entry.status !== "adjusted" && entry.status !== "incomplete")
      field.question = undefined;
    if (field.shown === undefined || !isDone(entry)) return;
    field.shown = undefined;
    // The new value usually follows, and `update` with it. Not when it is the
    // value the form has already (the same month typed again).
    setTimeout(() => this.update());
  }

  /** Whether the submit has to wait. Shows why, and what the user has seen is settled. */
  submit(form: HTMLFormElement, labels: SchemaFormDateEntryLabels | undefined) {
    const now = performance.now();
    const isSameAction = now - this.blockedAt < SAME_ACTION_MS;
    let isBlocked = false;
    for (const field of this.fields) {
      const { entry, question, isLocked } = field;
      if (!entry || isLocked || isDone(entry)) continue;
      if (entry.status === "adjusted") {
        if (question === "answered" || (question && !isSameAction)) {
          field.question = "answered";
          field.shown = undefined;
          continue;
        }
        field.question = "asked";
      }
      field.shown = toMessage(entry, field, labels);
      isBlocked = true;
    }
    if (isBlocked) this.blockedAt = now;
    this.toFocus = isBlocked ? form : undefined;
    this.update();
    return isBlocked;
  }

  /**
   * The errors of a blocked submit are on the fields. Moves the focus to the
   * first of the dates, if nothing else is wrong.
   */
  showErrors({
    errors = [],
    canFocus = true,
  }: { errors?: readonly RJSFValidationError[]; canFocus?: boolean } = {}) {
    const form = this.toFocus;
    this.toFocus = undefined;
    if (!form) return;
    // The user sees the errors only now: on a slow page that is what counts.
    this.blockedAt = performance.now();
    if (!canFocus) return;
    const shown = this.shownFields();
    const isDateError = ({ property, message }: RJSFValidationError) =>
      shown.some(
        ({ path, shown }) =>
          property === `.${path.join(".")}` && message === shown
      );
    if (!errors.every(isDateError)) return;
    const ids = new Set(shown.map(({ id }) => id));
    const box = [...form.querySelectorAll("[id]")].find(({ id }) => ids.has(id));
    const part =
      box?.querySelector<HTMLElement>("[data-type][data-placeholder]") ??
      box?.querySelector<HTMLElement>('[data-type]:not([data-type="literal"])');
    part?.focus();
  }

  /**
   * Gives RJSF the errors again, after it took them off the fields: it takes
   * them in under a new reference.
   */
  handOver() {
    if (!this.errorSchema) return;
    this.errorSchema = { ...this.errorSchema };
    this.notify();
  }

  /** See `ServerErrorStore.withoutServerErrors`. */
  withoutDateErrors(path: FieldPathList, errorSchema: ErrorSchema) {
    return withoutMessages(errorSchema, path, this.shownKeys);
  }

  update() {
    const shown = this.shownFields().map(({ path, shown }) => ({
      path,
      message: shown,
    }));
    for (const { path, message } of shown)
      this.shownKeys.add(messageKey(path, message));
    const next = shown.length > 0 ? toErrorSchemaTree(shown) : undefined;
    if (deepEquals(next, this.errorSchema)) return;
    this.errorSchema = next;
    this.notify();
  }

  private shownFields() {
    return [...this.fields].filter(
      (field): field is DateField & { shown: NonNullable<DateField["shown"]> } =>
        field.shown !== undefined && !field.isLocked
    );
  }

  private notify() {
    for (const listener of this.listeners) listener();
  }
}

type FormOptions = {
  /** The caller's: an element's name or a component. */
  tagName: ElementType | undefined;
  labels: SchemaFormDateEntryLabels | undefined;
  noValidate: boolean | undefined;
};
type DateEntries = {
  store: DateEntryStore;
  /**
   * Read, not subscribed to: RJSF decides when its form element renders, and
   * `tagName` has to follow that. One written inline is a new component each
   * time, and would mount all fields anew on renders RJSF skips.
   */
  optionsRef: RefObject<FormOptions>;
  /** Renders the form element for another `tagName`. As in RJSF, all components are equal. */
  tagKind: string;
};

const DateEntriesContext = createContext<DateEntries | null>(null);
/** The path of the field around, as text: RJSF builds new arrays for the same path. */
export const DateFieldPathContext = createContext<string | null>(null);

export function useDateEntryStore() {
  return useState(() => new DateEntryStore())[0];
}

/** The store of the SchemaForm around, if there is one. */
export function useDateEntries() {
  return useContext(DateEntriesContext)?.store;
}

export function DateEntriesProvider({
  store,
  tagName,
  labels,
  noValidate,
  children,
}: FormOptions & { store: DateEntryStore; children: ReactNode }) {
  const optionsRef = useRef<FormOptions>({ tagName, labels, noValidate });
  optionsRef.current = { tagName, labels, noValidate };
  const tagKind =
    typeof tagName === "string" || !tagName ? (tagName ?? "form") : "component";
  const value = useMemo<DateEntries>(
    () => ({ store, optionsRef, tagKind }),
    [store, tagKind]
  );
  return <DateEntriesContext value={value}>{children}</DateEntriesContext>;
}

/** The form element of a SchemaForm. A submit passes here before RJSF gets it. */
export function DateEntryForm({ onSubmit, ...props }: ComponentProps<"form">) {
  const entries = useContext(DateEntriesContext);
  if (!entries) throw new Error("Only SchemaForm renders this component");
  const { store, optionsRef } = entries;
  const Form = optionsRef.current.tagName ?? "form";
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    const { labels, noValidate } = optionsRef.current;
    // The submit of a form in a dialog inside this one comes by here too.
    const isOwn = event.target === event.currentTarget;
    if (isOwn && store.submit(event.currentTarget, labels) && noValidate) {
      // RJSF ignores all errors then, and would submit.
      event.preventDefault();
      store.showErrors();
      return;
    }
    onSubmit?.(event as Parameters<typeof onSubmit>[0]);
  };
  return <Form {...props} onSubmit={handleSubmit} />;
}

/**
 * Makes a date widget known to its form. Returns the picker's `key` and its
 * `onEntryChange`, which is undefined for a widget outside a SchemaForm.
 */
export function useDateEntryField({
  id,
  isLocked,
  hasTime,
  labels,
  valueKey,
}: Pick<DateField, "id" | "isLocked" | "hasTime" | "labels"> & {
  /** Changes with a value from outside: a new picker then holds the form's date. */
  valueKey: number;
}) {
  const store = useDateEntries();
  const path = useContext(DateFieldPathContext);
  const isInForm = path !== null;
  const [field] = useState<DateField>(() => ({
    id,
    path: [],
    labels,
    hasTime,
    isLocked,
    entry: undefined,
    shown: undefined,
    question: undefined,
  }));
  const [lockedUnfinished, showFormDate] = useReducer((n: number) => n + 1, 0);
  const pickerKey = `${valueKey}-${lockedUnfinished}`;
  const pickerKeyRef = useRef(pickerKey);
  useLayoutEffect(() => {
    field.id = id;
    field.labels = labels;
    field.hasTime = hasTime;
    field.isLocked = isLocked;
    if (path) field.path = JSON.parse(path) as FieldPathList;
    if (pickerKeyRef.current !== pickerKey) {
      pickerKeyRef.current = pickerKey;
      field.entry = undefined;
      field.shown = undefined;
      field.question = undefined;
      store?.update();
    }
  });
  useLayoutEffect(
    () => (isInForm ? store?.addField(field) : undefined),
    [store, field, isInForm]
  );
  useLayoutEffect(() => {
    // The user can't finish it any more, and the form sends its own date: show that.
    if (isLocked && !isDone(field.entry) && field.entry?.status !== "adjusted")
      showFormDate();
  }, [field, isLocked]);
  // An array button moved the row, or the field was locked.
  useLayoutEffect(() => store?.update(), [store, path, isLocked]);
  const report = useCallback(
    (entry: DateEntry) => store?.report(field, entry),
    [store, field]
  );
  return { pickerKey, onEntryChange: store && isInForm ? report : undefined };
}
