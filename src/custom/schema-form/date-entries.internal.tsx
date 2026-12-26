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
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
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
  /** Disabled or read-only: the user could not correct it, so it blocks nothing. */
  isLocked: boolean;
  /** What the picker last said; undefined while it holds what the form gave it. */
  entry: DateEntry | undefined;
  /** The error on the field, and the entry it is about. */
  shown: { entry: DateEntry; message: string } | undefined;
};

function isDone(entry: DateEntry | undefined) {
  return !entry || entry.status === "empty" || entry.status === "complete";
}

function toMessage(
  entry: DateEntry,
  labels: SchemaFormDateEntryLabels | undefined,
  formLabels: SchemaFormDateEntryLabels | undefined
) {
  const key = entry.status as keyof SchemaFormDateEntryLabels;
  const label =
    labels?.[key] ?? formLabels?.[key] ?? DEFAULT_DATE_ENTRY_LABELS[key];
  return typeof label === "function"
    ? label(entry)
    : label
        .replaceAll("{typed}", () => entry.typedText ?? entry.text)
        .replaceAll("{date}", () => entry.text);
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

  /** A picker is on screen, with a date from the form, until the returned call. */
  addField(field: DateField) {
    field.entry = undefined;
    field.shown = undefined;
    this.fields.add(field);
    this.update();
    return () => {
      this.fields.delete(field);
      this.update();
    };
  }

  report(field: DateField, entry: DateEntry) {
    field.entry = entry;
    if (!isDone(entry) || !field.shown) return;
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
      const { entry, shown, isLocked } = field;
      if (!entry || isLocked || isDone(entry)) continue;
      if (
        entry.status === "adjusted" &&
        shown?.entry === entry &&
        !isSameAction
      ) {
        field.entry = undefined;
        field.shown = undefined;
        continue;
      }
      field.shown = { entry, message: toMessage(entry, field.labels, labels) };
      isBlocked = true;
    }
    if (isBlocked) this.blockedAt = now;
    this.toFocus = isBlocked ? form : undefined;
    this.update();
    return isBlocked;
  }

  /** After a blocked submit: to the first of the dates, if nothing else is wrong. */
  focusFirst(errors: readonly RJSFValidationError[] = []) {
    const form = this.toFocus;
    this.toFocus = undefined;
    if (!form) return;
    // The user sees the errors only now: on a slow page that is what counts.
    this.blockedAt = performance.now();
    const shown = this.shownFields();
    const isDateError = ({ property, message }: RJSFValidationError) =>
      shown.some(
        ({ path, shown }) =>
          property === `.${path.join(".")}` && message === shown.message
      );
    if (!errors.every(isDateError)) return;
    const ids = new Set(shown.map(({ id }) => id));
    [...form.querySelectorAll("[id]")]
      .find(({ id }) => ids.has(id))
      ?.querySelector<HTMLElement>('[data-type]:not([data-type="literal"])')
      ?.focus();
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
      message: shown.message,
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
        Boolean(field.shown) && !field.isLocked
    );
  }

  private notify() {
    for (const listener of this.listeners) listener();
  }
}

type DateEntries = {
  store: DateEntryStore;
  /** The element or component of the caller's `tagName`. */
  Form: ElementType;
  labels: SchemaFormDateEntryLabels | undefined;
  noValidate: boolean | undefined;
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
  tagName = "form",
  labels,
  noValidate,
  children,
}: {
  store: DateEntryStore;
  tagName?: ElementType;
  labels: SchemaFormDateEntryLabels | undefined;
  noValidate: boolean | undefined;
  children: ReactNode;
}) {
  // A component written inline is another function on every render, and would
  // remount the whole form: see `ServerErrorsProvider`.
  const [Form, setForm] = useState<ElementType>(() => tagName);
  if (!deepEquals(Form, tagName)) setForm(() => tagName);
  const value = useMemo(
    () => ({ store, Form, labels, noValidate }),
    [store, Form, labels, noValidate]
  );
  return <DateEntriesContext value={value}>{children}</DateEntriesContext>;
}

/** The form element of a SchemaForm. A submit passes here before RJSF gets it. */
export function DateEntryForm({ onSubmit, ...props }: ComponentProps<"form">) {
  const entries = useContext(DateEntriesContext);
  if (!entries) throw new Error("Only SchemaForm renders this component");
  const { store, Form, labels, noValidate } = entries;
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    // The submit of a form in a dialog inside this one comes by here too.
    const isOwn = event.target === event.currentTarget;
    if (isOwn && store.submit(event.currentTarget, labels) && noValidate) {
      // RJSF ignores all errors then, and would submit.
      event.preventDefault();
      store.focusFirst();
      return;
    }
    onSubmit?.(event as Parameters<typeof onSubmit>[0]);
  };
  return <Form {...props} onSubmit={handleSubmit} />;
}

/**
 * Makes a date widget known to its form. Returns the picker's `onEntryChange`;
 * undefined for a widget outside a SchemaForm.
 */
export function useDateEntryField({
  id,
  isLocked,
  labels,
  pickerKey,
}: {
  id: string;
  isLocked: boolean;
  labels: SchemaFormDateEntryLabels | undefined;
  /** The picker's `key`: a new picker holds the form's date again. */
  pickerKey: number;
}) {
  const store = useDateEntries();
  const path = useContext(DateFieldPathContext);
  const isInForm = path !== null;
  const [field] = useState<DateField>(() => ({
    id,
    path: [],
    labels,
    isLocked,
    entry: undefined,
    shown: undefined,
  }));
  useLayoutEffect(() => {
    field.id = id;
    field.labels = labels;
    field.isLocked = isLocked;
    if (path) field.path = JSON.parse(path) as FieldPathList;
  });
  useLayoutEffect(
    () => (isInForm ? store?.addField(field) : undefined),
    [store, field, pickerKey, isInForm]
  );
  // An array button moved the row, or the field was locked.
  useLayoutEffect(() => store?.update(), [store, path, isLocked]);
  const report = useCallback(
    (entry: DateEntry) => store?.report(field, entry),
    [store, field]
  );
  return store && isInForm ? report : undefined;
}
