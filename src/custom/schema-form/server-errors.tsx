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
  getByPath,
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
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type {
  SchemaFormServerError,
  SchemaFormServerErrorLabels,
} from "./types";
import {
  findField,
  type MemberPath,
  parseMember,
  rowsMoved,
  startsWithPath,
  toErrorSchemaTree,
  valueAt,
  withoutErrors,
  withValueAt,
} from "./utils/server-errors";

export const DEFAULT_SERVER_ERROR_LABELS: Required<SchemaFormServerErrorLabels> =
  {
    notSaved: "Couldn't save.",
    checkField: "Couldn't save. Check the marked field.",
    checkFields: "Couldn't save. Check the {count} marked fields.",
  };

/** What the form shows of the server errors; undefined when there are none. */
type ServerErrorsView = {
  /** Counts the arrays taken in, so a repeated failure is announced again. */
  version: number;
  /** The user has changed something since, so the line updates in silence. */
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
  /** The user has changed the field, so the error is done with. */
  cleared: boolean;
};

/**
 * Which server errors are open and which field shows each. It lives outside
 * React state because RJSF asks for it in the middle of an event: an array
 * operation has to move the errors before the form applies it.
 *
 * "Which fields exist" is not worked out from the schema: each field's error
 * slot registers itself while it is on screen. That covers `filter`, hidden
 * widgets, dependencies, `oneOf`, `ui:hideError` and an app's own templates
 * alike, and an error whose field has no slot is listed instead of lost.
 */
export class ServerErrorStore {
  private source: readonly SchemaFormServerError[] | undefined;
  private entries: Entry[] = [];
  private fields = new Set<FieldPathList>();
  private data: unknown;
  private reported: unknown;
  private submitted = false;
  private version = 0;
  private quiet = false;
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

  /**
   * Takes in the prop. An app may build the array inline, so an equal one is
   * not news, except after a submit: then it is the same failure again.
   */
  setErrors(source: readonly SchemaFormServerError[] | undefined) {
    if (source === this.source) return;
    const isEqual = deepEquals(source ?? [], this.source ?? []);
    this.source = source;
    if (isEqual && !this.submitted) return;
    this.submitted = false;
    this.version += 1;
    this.quiet = false;
    this.entries = (source ?? []).flatMap(({ message, members }, error) =>
      (members?.length ? members : [""]).map((member) => ({
        error,
        message,
        member: parseMember(member),
        path: undefined,
        cleared: false,
      }))
    );
    this.place();
  }

  /** The form was sent, so the next array is an answer to it. */
  markSubmitted() {
    this.submitted = true;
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

  /** RJSF reported a change. */
  reportChange(
    event: Pick<IChangeEvent, "formData" | "errorSchema">,
    id: string | undefined
  ) {
    this.reported = event.formData;
    // `reset()` reports without a field id, after dropping every shown error.
    if (
      id === undefined &&
      this.view?.markedFields &&
      Object.keys(event.errorSchema ?? {}).length === 0
    ) {
      this.data = event.formData;
      this.entries = [];
      this.place();
      return;
    }
    this.changeData(event.formData);
  }

  /** The form's `formData` prop. A new seed is a change like any other. */
  setSeed(formData: unknown) {
    if (formData === undefined || formData === this.data) return;
    // What RJSF filled in while mounting, now coming back: not a change.
    if (formData === this.reported) this.data = formData;
    else this.changeData(formData);
  }

  private changeData(after: unknown) {
    const before = this.data;
    this.data = after;
    let changed = false;
    for (const entry of this.entries) {
      if (entry.cleared) continue;
      const { path } = entry;
      if (
        path &&
        (!deepEquals(valueAt(before, path), valueAt(after, path)) ||
          this.arraysOn(path).some((array) => rowsMoved(array, before, after)))
      ) {
        entry.cleared = true;
        changed = true;
      } else if (
        !path &&
        entry.member &&
        this.arraysOn(entry.member).some((array) =>
          rowsMoved(array, before, after)
        )
      ) {
        // Listed; its row is no longer known, so it stays in the list.
        entry.member = undefined;
      }
    }
    if (changed) {
      this.quiet = true;
      this.update();
    }
  }

  /** The arrays a path goes through, by the names the form uses. */
  private arraysOn(path: MemberPath): MemberPath[] {
    return path.flatMap((segment, depth) => {
      if (typeof segment !== "number") return [];
      const array = path.slice(0, depth);
      return [findField(array, [...this.fields]) ?? array];
    });
  }

  /**
   * An array button added, removed or moved rows. Each error follows its row
   * (`newIndexOf`, undefined for a removed one); the array's own errors go.
   */
  moveRows(
    array: FieldPathList,
    newIndexOf: (index: number) => number | undefined,
    rows: unknown
  ) {
    this.data = withValueAt(this.data, array, rows);
    const depth = array.length;
    let changed = false;
    for (const entry of this.entries) {
      if (entry.cleared) continue;
      const { path, member } = entry;
      if (path && startsWithPath(array, path)) {
        entry.cleared = true;
        changed = true;
      } else if (path && startsWithPath(path, array)) {
        const index = newIndexOf(path[depth] as number);
        if (index === undefined) entry.cleared = true;
        else {
          entry.path = [...array, index, ...path.slice(depth + 1)];
          entry.member = entry.path;
        }
        changed = true;
      } else if (!path && member && startsWithPath(member, array)) {
        entry.member = undefined;
      }
    }
    if (changed) {
      this.quiet = true;
      this.update();
    }
  }

  /**
   * RJSF hands errors on with some changes (an array operation, an optional
   * object) and then keeps them as the form's own. Ours must not be among
   * them, or they would outlive the prop.
   */
  withoutServerErrors(path: FieldPathList, errorSchema: ErrorSchema) {
    const shown = this.view?.errorSchema;
    // RJSF's `getByPath` finds nothing at the root.
    return withoutErrors(
      errorSchema,
      path.length > 0 ? getByPath(shown, path) : shown
    );
  }

  /** Fields come and go by the dozen in one commit: look once, after it. */
  private placeSoon() {
    if (this.isPlacing || this.entries.length === 0) return;
    this.isPlacing = true;
    queueMicrotask(() => {
      this.isPlacing = false;
      this.place();
    });
  }

  /** Finds each open error's field among those on screen. */
  private place() {
    const fields = [...this.fields];
    for (const entry of this.entries) {
      entry.path =
        entry.cleared || !entry.member
          ? undefined
          : findField(entry.member, fields);
    }
    this.update();
  }

  private update() {
    const shown = this.entries.flatMap(({ cleared, path, message }) =>
      path && !cleared ? [{ path, message }] : []
    );
    // An error is seen on any of its fields, and settled by editing one.
    const settled = new Set(
      this.entries.filter((e) => e.cleared || e.path).map((e) => e.error)
    );
    const listed = [
      ...new Map(
        this.entries
          .filter((entry) => !settled.has(entry.error))
          .map((entry) => [entry.error, entry.message])
      ).values(),
    ];
    const next: ServerErrorsView | undefined =
      shown.length + listed.length === 0
        ? undefined
        : {
            version: this.version,
            quiet: this.quiet,
            errorSchema: shown.length > 0 ? toErrorSchemaTree(shown) : undefined,
            markedFields: new Set(shown.map(({ path }) => JSON.stringify(path)))
              .size,
            listed,
          };
    if (deepEquals(next, this.view)) return;
    if (next && deepEquals(next.errorSchema, this.view?.errorSchema))
      next.errorSchema = this.view?.errorSchema;
    this.view = next;
    for (const listener of this.listeners) listener();
  }
}

export function useServerErrorStore() {
  return useState(() => new ServerErrorStore())[0];
}

/** Feeds the store SchemaForm's props, and returns what to show. */
export function useServerErrors(
  store: ServerErrorStore,
  serverErrors: readonly SchemaFormServerError[] | undefined,
  formData: unknown
) {
  // Layout effects: the fields below have registered by now, and the errors
  // show in the same paint. The seed first, so that data and errors arriving
  // together do not clear each other.
  useLayoutEffect(() => store.setSeed(formData), [store, formData]);
  useLayoutEffect(() => store.setErrors(serverErrors), [store, serverErrors]);
  return useSyncExternalStore(store.subscribe, store.getView, () => undefined);
}

/** The store, and the components the tracking ones below stand in for. */
type Tracking = {
  store: ServerErrorStore;
  FieldErrorTemplate: ComponentType<FieldErrorProps>;
  ArrayField: ComponentType<FieldProps>;
  SchemaField: ComponentType<FieldProps>;
};

const TrackingContext = createContext<Tracking | null>(null);

function useTracking() {
  const tracking = useContext(TrackingContext);
  if (!tracking) throw new Error("Only SchemaForm renders this component");
  return tracking;
}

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
  const value = useMemo<Tracking>(() => {
    const defaults = getDefaultRegistry().fields;
    return {
      store,
      FieldErrorTemplate: (templates?.FieldErrorTemplate ??
        Templates.FieldErrorTemplate) as ComponentType<FieldErrorProps>,
      ArrayField: (fields?.ArrayField ??
        defaults.ArrayField) as ComponentType<FieldProps>,
      SchemaField: (fields?.SchemaField ??
        defaults.SchemaField) as ComponentType<FieldProps>,
    };
  }, [store, fields, templates]);
  return <TrackingContext value={value}>{children}</TrackingContext>;
}

/** A field's error slot: on screen, so a server error can show here. */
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

/** Tells the store when the array's buttons move rows. */
export function TrackedArrayField(props: FieldProps) {
  const { store, ArrayField } = useTracking();
  const { errorSchema, onChange } = props;
  const { path: arrayPath } = props.childFieldPathId ?? props.fieldPathId;
  // Refs, as in RJSF's ArrayField: a new `onChange` renders every row again.
  const errorSchemaRef = useRef(errorSchema);
  errorSchemaRef.current = errorSchema;
  const arrayPathRef = useRef(arrayPath);
  arrayPathRef.current = arrayPath;
  const handleChange = useCallback<FieldProps["onChange"]>(
    (value, path, newErrorSchema, id) => {
      if (newErrorSchema && deepEquals(path, arrayPathRef.current)) {
        // RJSF has put each row's errors under the row's new index already.
        const after = Object.entries(newErrorSchema as object);
        store.moveRows(
          path,
          (index) => {
            const row = getByPath<ErrorSchema>(errorSchemaRef.current, [index]);
            const moved = row && after.find(([, errors]) => errors === row);
            return moved ? Number(moved[0]) : undefined;
          },
          value
        );
      }
      onChange(value, path, newErrorSchema, id);
    },
    [store, onChange]
  );
  return <ArrayField {...props} onChange={handleChange} />;
}

/** At the form's root, keeps server errors out of what RJSF stores itself. */
export function TrackedSchemaField(props: FieldProps) {
  const { store, SchemaField } = useTracking();
  const { onChange } = props;
  const isRoot = props.fieldPathId.path.length === 0;
  const handleChange = useCallback<FieldProps["onChange"]>(
    (value, path, newErrorSchema, id) =>
      onChange(
        value,
        path,
        newErrorSchema && store.withoutServerErrors(path, newErrorSchema),
        id
      ),
    [store, onChange]
  );
  return (
    <SchemaField {...props} onChange={isRoot ? handleChange : onChange} />
  );
}

/**
 * The line above the form. An alert, so it is read out when the errors arrive;
 * once the user is typing it keeps up with the open errors without a word.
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
