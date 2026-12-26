"use client";

import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@ayasofyazilim-clomerce/ui/components/alert";
import { getDefaultRegistry, type IChangeEvent } from "@rjsf/core";
import { Templates } from "@rjsf/shadcn";
import {
  deepEquals,
  type ErrorSchema,
  type FieldErrorProps,
  type FieldPathList,
  type FieldProps,
  type RegistryFieldsType,
  type TemplatesType,
} from "@rjsf/utils";
import {
  type ComponentType,
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { DateFieldPathContext, useDateEntries } from "./date-entries.internal";
import type {
  SchemaFormServerError,
  SchemaFormServerErrorLabels,
} from "./types";
import {
  findField,
  hasSameRows,
  isWithin,
  type MemberPath,
  messageKey,
  parseMember,
  toErrorSchemaTree,
  valueAt,
  withoutMessages,
} from "./utils/server-errors.internal";

export const DEFAULT_SERVER_ERROR_LABELS: Required<SchemaFormServerErrorLabels> =
  {
    notSaved: "Couldn't save.",
    checkField: "Couldn't save. Check the marked field.",
    checkFields: "Couldn't save. Check the {count} marked fields.",
  };

/** What the form shows of the server errors; undefined when there are none. */
type ServerErrorsView = {
  /** Counts the failures, so that each is announced, also a repeated one. */
  version: number;
  /** Changed since the failure arrived: the line updates without a word. */
  quiet: boolean;
  /** For RJSF's `extraErrors`. The reference changes only with the content. */
  errorSchema: ErrorSchema | undefined;
  markedFields: number;
  /** Messages no field shows. */
  listed: string[];
};

/** One member of one error. */
type Entry = {
  error: number;
  message: string;
  /** The path to look for; undefined when it can't be placed (any more). */
  member: MemberPath | undefined;
  /** The field that shows the message now. */
  path: FieldPathList | undefined;
  /** A field has shown it, so it is listed when that field no longer does. */
  wasShown: boolean;
  /** The user has edited the field, so the error is done with. */
  cleared: boolean;
};

/**
 * Which server errors are open and which field shows each. It lives outside
 * React state because RJSF hands the shown errors around in the middle of an
 * event, before anything renders.
 *
 * "Which fields exist" is not worked out from the schema: each field's error
 * slot registers itself while it is on screen. That covers `filter`, hidden
 * widgets, dependencies, `oneOf`, `ui:hideError` and an app's own templates
 * alike, and an error whose field has no slot is listed instead of lost.
 *
 * An error in an array row is on its field only while that row is known to be
 * the same one. After that it is in the list, for good.
 *
 * @internal
 */
export class ServerErrorStore {
  private source: readonly SchemaFormServerError[] | null | undefined;
  private entries: Entry[] = [];
  /** `messageKey`s of all that fields have shown of this failure. */
  private shownKeys = new Set<string>();
  private fields = new Set<FieldPathList>();
  private data: unknown;
  /** The data at the last submit, until a failure answers it. */
  private submitted: { data: unknown } | undefined;
  /** While a failure finds its fields: the data its rows are counted in. */
  private answered: { data: unknown } | undefined;
  /** A field just changed: RJSF's next report is about that. */
  private isEditing = false;
  private version = 0;
  /** The failure has reached its fields: what changes from now on is quiet. */
  private isSettled = false;
  private view: ServerErrorsView | undefined;
  private listeners = new Set<() => void>();
  private isPlacing = false;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getView = () => this.view;

  /** Takes in the prop. A new reference is a new failure, whatever is in it. */
  setErrors(source: readonly SchemaFormServerError[] | null | undefined) {
    if (source === this.source) return;
    if (source?.length) {
      this.answered = this.submitted;
      this.submitted = undefined;
    }
    this.source = source;
    this.version += 1;
    this.isSettled = false;
    this.shownKeys = new Set();
    // This is response data, whatever its type says.
    this.entries = (source ?? []).flatMap((item, error) => {
      const { message, members } = item ?? {};
      if (typeof message !== "string" || !message.trim()) return [];
      return (members?.length ? members : [undefined]).map((member) => ({
        error,
        message,
        member: parseMember(member),
        path: undefined,
        wasShown: false,
        cleared: false,
      }));
    });
    this.place();
    // Rows that arrive together with the errors register a moment later.
    this.placeSoon();
  }

  /** The form is valid and goes to the app: an answer is about these rows. */
  submit() {
    this.submitted = { data: this.data };
  }

  /** A field's error slot is on screen at `path`, until the returned call. */
  registerField(path: FieldPathList) {
    this.fields.add(path);
    this.placeSoon();
    return () => {
      this.fields.delete(path);
      this.placeSoon();
    };
  }

  /**
   * The user changed the field at `path`. Its error clears, and those of the
   * objects and arrays it is in. A change to a whole array may have moved its
   * rows, so their errors go to the list.
   */
  editField(path: FieldPathList, value: unknown) {
    this.isEditing = true;
    for (const entry of this.entries) {
      if (!entry.path) continue;
      if (isWithin(path, entry.path)) {
        // A widget may report the value it already has.
        if (!deepEquals(valueAt(this.data, path), value)) this.clear(entry);
      } else if (isWithin(entry.path, path)) {
        const rest = entry.path.slice(path.length);
        if (rest.some((part) => typeof part === "number")) this.unplace(entry);
        else if (
          !deepEquals(valueAt(this.data, entry.path), valueAt(value, rest))
        )
          this.clear(entry);
      }
    }
    this.update();
  }

  /** RJSF reported a change. */
  reportChange({
    formData,
    errorSchema,
  }: Pick<IChangeEvent, "formData" | "errorSchema">) {
    // Without an edit it is the app's doing: `setFieldValue`, `reset`.
    if (!this.isEditing) this.checkRows(formData);
    this.isEditing = false;
    this.data = formData;
    // No error left on any field: `reset` does that.
    if (!Object.keys(errorSchema ?? {}).length) this.handOver();
  }

  /** The form's `formData`: what RJSF reported, or what the app made of it. */
  setData(formData: unknown) {
    if (formData === undefined) return;
    if (formData !== this.data) {
      this.checkRows(formData);
      this.data = formData;
    }
    // With live validation, RJSF checks data it is given without our errors,
    // also when that is the user's own edit coming back.
    this.handOver();
  }

  /**
   * Gives RJSF the errors again, after it took them off the fields: it takes
   * them in under a new reference. Otherwise the line would count marks that
   * are not there.
   */
  private handOver() {
    if (!this.view?.errorSchema) return;
    this.view = { ...this.view, errorSchema: { ...this.view.errorSchema } };
    this.notify();
  }

  /**
   * RJSF hands errors on with some changes (an array operation, an optional
   * object) and then keeps them as the form's own. Ours must not be among
   * them, or they would outlive the prop.
   */
  withoutServerErrors(path: FieldPathList, errorSchema: ErrorSchema) {
    return withoutMessages(errorSchema, path, this.shownKeys);
  }

  /** The app changed the data: lists the errors of rows that may be others. */
  private checkRows(after: unknown) {
    for (const entry of this.entries) {
      if (entry.path && !hasSameRows(entry.path, this.data, after))
        this.unplace(entry);
    }
    this.update();
  }

  private clear(entry: Entry) {
    entry.cleared = true;
    entry.path = undefined;
  }

  /** Takes an error off its field, and leaves it in the list. */
  private unplace(entry: Entry) {
    entry.member = undefined;
    entry.path = undefined;
  }

  /** Fields come and go by the dozen in one commit: look once, after it. */
  private placeSoon() {
    if (this.isPlacing) return;
    this.isPlacing = true;
    queueMicrotask(() => {
      this.isPlacing = false;
      this.place();
      for (const entry of this.entries) {
        // By the time this field shows, the rows may have moved.
        if (!entry.path && entry.member?.some((p) => typeof p === "number"))
          entry.member = undefined;
      }
      this.answered = undefined;
      this.isSettled = true;
    });
  }

  /** Finds each open error's field among those on screen. */
  private place() {
    const fields = [...this.fields];
    for (const entry of this.entries) {
      if (entry.cleared || !entry.member) continue;
      entry.path = findField(entry.member, fields);
      if (!entry.path) continue;
      const { answered } = this;
      if (answered && !hasSameRows(entry.path, answered.data, this.data)) {
        this.unplace(entry);
        continue;
      }
      entry.wasShown = true;
      this.shownKeys.add(messageKey(entry.path, entry.message));
    }
    this.update();
  }

  private update() {
    const shown = this.entries.flatMap(({ path, message }) =>
      path ? [{ path, message }] : []
    );
    const listed = new Map<number, string>();
    for (const { error, message } of this.entries) {
      const members = this.entries.filter((entry) => entry.error === error);
      // Editing one of its fields settles an error, but for its others that
      // showed it too.
      const isOpen =
        !members.some((entry) => entry.cleared) ||
        members.some((entry) => entry.wasShown && !entry.cleared);
      if (isOpen && !members.some((entry) => entry.path))
        listed.set(error, message);
    }
    const next: ServerErrorsView = {
      version: this.version,
      quiet: this.isSettled,
      errorSchema: shown.length > 0 ? toErrorSchemaTree(shown) : undefined,
      markedFields: new Set(shown.map(({ path }) => JSON.stringify(path))).size,
      listed: [...listed.values()],
    };
    // Rejected without a word why: at least say that it was.
    const isBare = this.entries.length === 0 && Boolean(this.source?.length);
    const isEmpty = shown.length + next.listed.length === 0 && !isBare;
    if (isEmpty ? !this.view : this.isShown(next)) return;
    if (deepEquals(next.errorSchema, this.view?.errorSchema))
      next.errorSchema = this.view?.errorSchema;
    this.view = isEmpty ? undefined : next;
    this.notify();
  }

  private notify() {
    for (const listener of this.listeners) listener();
  }

  private isShown(next: ServerErrorsView) {
    return this.view && deepEquals({ ...next, quiet: this.view.quiet }, this.view);
  }
}

/** @internal */
export function useServerErrorStore() {
  return useState(() => new ServerErrorStore())[0];
}

/**
 * Feeds the store SchemaForm's props, and returns what to show.
 *
 * @internal
 */
export function useServerErrors(
  store: ServerErrorStore,
  serverErrors: readonly SchemaFormServerError[] | null | undefined,
  formData: unknown
) {
  // Layout effects: the fields below have registered by now, and the errors
  // show in the same paint. The data first: errors that arrive with it are
  // about its rows.
  useLayoutEffect(() => store.setData(formData), [store, formData]);
  useLayoutEffect(() => store.setErrors(serverErrors), [store, serverErrors]);
  return useSyncExternalStore(store.subscribe, store.getView, () => undefined);
}

/** The store, and the components the tracking ones below stand in for. */
type Tracking = {
  store: ServerErrorStore;
  FieldErrorTemplate: ComponentType<FieldErrorProps>;
  SchemaField: ComponentType<FieldProps>;
};

const TrackingContext = createContext<Tracking | null>(null);

function useTracking() {
  const tracking = useContext(TrackingContext);
  if (!tracking) throw new Error("Only SchemaForm renders this component");
  return tracking;
}

/** @internal */
export function ServerErrorsProvider({
  store,
  fields,
  templates,
  children,
}: {
  store: ServerErrorStore;
  /** The caller's own registry; its components are used when it has them. */
  fields?: RegistryFieldsType;
  templates?: Partial<TemplatesType>;
  children: ReactNode;
}) {
  const current = {
    FieldErrorTemplate: (templates?.FieldErrorTemplate ??
      Templates.FieldErrorTemplate) as ComponentType<FieldErrorProps>,
    SchemaField: (fields?.SchemaField ??
      getDefaultRegistry().fields.SchemaField) as ComponentType<FieldProps>,
  };
  // As RJSF does with its registry: a component written inline is another
  // function on every render, and passing it on would remount every field.
  const [components, setComponents] = useState(current);
  if (!deepEquals(components, current)) setComponents(current);
  const value = useMemo(() => ({ store, ...components }), [store, components]);
  return <TrackingContext value={value}>{children}</TrackingContext>;
}

/**
 * A field's error slot: on screen, so a server error can show here.
 *
 * @internal
 */
export function TrackedFieldErrorTemplate(props: FieldErrorProps) {
  const { store, FieldErrorTemplate } = useTracking();
  // As text, because RJSF builds new path arrays for the same path.
  const path = JSON.stringify(props.fieldPathId.path);
  useLayoutEffect(
    () => store.registerField(JSON.parse(path) as FieldPathList),
    [store, path]
  );
  return <FieldErrorTemplate {...props} />;
}

/**
 * Every change passes here on its way up to the form, with the path of what
 * the user changed: a field, or a whole array for its buttons.
 *
 * @internal
 */
export function TrackedSchemaField(props: FieldProps) {
  const { store, SchemaField } = useTracking();
  const dates = useDateEntries();
  const { onChange } = props;
  const handleChange = useCallback<FieldProps["onChange"]>(
    (value, path, newErrorSchema, id) => {
      store.editField(path, value);
      dates?.update();
      let errorSchema = newErrorSchema;
      if (errorSchema) {
        errorSchema = store.withoutServerErrors(path, errorSchema);
        errorSchema = dates?.withoutDateErrors(path, errorSchema) ?? errorSchema;
      }
      onChange(value, path, errorSchema, id);
    },
    [store, dates, onChange]
  );
  return (
    <DateFieldPathContext value={JSON.stringify(props.fieldPathId.path)}>
      <SchemaField {...props} onChange={handleChange} />
    </DateFieldPathContext>
  );
}

/**
 * The line above the form. An alert, so it is read out when the errors arrive;
 * after that it keeps up with the open errors without a word.
 *
 * @internal
 */
export function ServerErrorsSummary({
  view,
  labels,
}: {
  view: ServerErrorsView;
  labels: SchemaFormServerErrorLabels | undefined;
}) {
  const d = DEFAULT_SERVER_ERROR_LABELS;
  const { markedFields, listed, quiet } = view;
  const label =
    markedFields === 0
      ? (labels?.notSaved ?? d.notSaved)
      : markedFields === 1
        ? (labels?.checkField ?? d.checkField)
        : (labels?.checkFields ?? d.checkFields);
  return (
    <Alert
      variant="destructive"
      className="mb-4"
      aria-live={quiet ? "off" : undefined}
      data-testid="schema-form-server-errors"
    >
      <AlertTitle className="line-clamp-none">
        {typeof label === "function"
          ? label(markedFields)
          : label.replaceAll("{count}", String(markedFields))}
      </AlertTitle>
      {listed.length > 0 ? (
        <AlertDescription>
          <ul className="list-disc space-y-1 pl-4 wrap-anywhere">
            {listed.map((message, index) => (
              <li key={index}>{message}</li>
            ))}
          </ul>
        </AlertDescription>
      ) : null}
    </Alert>
  );
}
