import {
  deepEquals,
  ERRORS_KEY,
  type ErrorSchema,
  type FieldPathList,
} from "@rjsf/utils";

/**
 * The pure part of SchemaForm's `serverErrors`: reading the paths a backend
 * names its fields with, finding the form's field for one, and working with
 * RJSF error schemas. No React here.
 */

/** A backend path, split: a property name, or a number for an `[n]` index. */
export type MemberPath = readonly (string | number)[];

// The paths come from a response, so a name that reaches an object's prototype
// is an unknown field.
const UNSAFE_NAMES = new Set(["__proto__", "constructor", "prototype"]);

/**
 * `"$.items[0].Name"` → `["items", 0, "Name"]`. Undefined for a path that
 * names no field: an empty one, one this syntax does not cover, or one with an
 * unsafe name.
 */
export function parseMember(member: string): MemberPath | undefined {
  const path = member.trim().replace(/^\$(?=[.[]|$)\.?/, "");
  if (!path) return undefined;
  const segments: (string | number)[] = [];
  for (const part of path.split(/\.|(?=\[)/)) {
    const index = /^\[(\d+)\]$/.exec(part);
    if (index) {
      segments.push(Number(index[1]));
    } else if (!part || /[[\]]/.test(part) || UNSAFE_NAMES.has(part)) {
      return undefined;
    } else {
      segments.push(part);
    }
  }
  return segments;
}

function sameSegment(a: string | number, b: string | number): boolean {
  if (typeof a === "string" && typeof b === "string")
    return a.toLowerCase() === b.toLowerCase();
  return a === b;
}

/** Whether `path` is `prefix` or lies below it, ignoring case. */
export function startsWithPath(path: MemberPath, prefix: MemberPath): boolean {
  return (
    path.length >= prefix.length &&
    prefix.every((segment, index) => sameSegment(segment, path[index]!))
  );
}

/**
 * The field `member` names among the form's `fields`, ignoring case. When
 * several differ only by case, the one with the most segments in the exact
 * case; undefined when that still leaves two, rather than a guess.
 */
export function findField(
  member: MemberPath,
  fields: readonly FieldPathList[]
): FieldPathList | undefined {
  let best: FieldPathList | undefined;
  let bestExact = -1;
  let tied = false;
  for (const field of fields) {
    if (field.length !== member.length || !startsWithPath(field, member))
      continue;
    const exact = field.filter((part, index) => part === member[index]).length;
    if (exact > bestExact) {
      best = field;
      bestExact = exact;
      tied = false;
    } else if (exact === bestExact && !deepEquals(field, best)) {
      // The same field can be drawn twice (a oneOf and its chosen option).
      tied = true;
    }
  }
  return tied ? undefined : best;
}

/** The value at `path`, through own properties only. */
export function valueAt(data: unknown, path: MemberPath): unknown {
  let current = data;
  for (const key of path) {
    if (!current || typeof current !== "object" || !Object.hasOwn(current, key))
      return undefined;
    current = (current as Record<string | number, unknown>)[key];
  }
  return current;
}

/** A copy of `data` with `value` at `path`; unchanged when the path is not there. */
export function withValueAt(
  data: unknown,
  path: MemberPath,
  value: unknown
): unknown {
  const [key, ...rest] = path;
  if (key === undefined) return value;
  if (!data || typeof data !== "object") return data;
  const copy = (Array.isArray(data) ? [...data] : { ...data }) as Record<
    string | number,
    unknown
  >;
  copy[key] = withValueAt(copy[key], rest, value);
  return copy;
}

/**
 * Whether the rows of the array at `path` may have moved between two values:
 * another length, or more than one row changed (an edit changes one).
 */
export function rowsMoved(
  path: MemberPath,
  before: unknown,
  after: unknown
): boolean {
  const old = valueAt(before, path);
  const now = valueAt(after, path);
  if (old === now) return false;
  if (!Array.isArray(old) || !Array.isArray(now)) return true;
  return (
    old.length !== now.length ||
    old.filter((row, index) => !deepEquals(row, now[index])).length > 1
  );
}

type ErrorNode = { [key: string]: ErrorNode | string[] | undefined };

/** An RJSF error schema from fields and their messages. */
export function toErrorSchemaTree(
  errors: readonly { path: FieldPathList; message: string }[]
): ErrorSchema {
  const root: ErrorNode = {};
  for (const { path, message } of errors) {
    let node = root;
    for (const key of path) {
      node = (node[key] ??= {}) as ErrorNode;
    }
    const messages = (node[ERRORS_KEY] ??= []) as string[];
    if (!messages.includes(message)) messages.push(message);
  }
  return root as ErrorSchema;
}

/**
 * `errorSchema` without the messages of `remove`, which holds the same fields.
 * Errors directly on the root stay: there they are ones a widget just raised.
 */
export function withoutErrors(
  errorSchema: ErrorSchema,
  remove: ErrorSchema | undefined
): ErrorSchema {
  const strip = (node: ErrorNode, gone: ErrorNode, isRoot: boolean) => {
    const kept: ErrorNode = {};
    for (const [key, value] of Object.entries(node)) {
      const goneValue = Object.hasOwn(gone, key) ? gone[key] : undefined;
      if (!goneValue || !value) {
        kept[key] = value;
      } else if (key === ERRORS_KEY) {
        const left = [...(value as string[])];
        if (!isRoot) {
          for (const message of goneValue as string[]) {
            const at = left.lastIndexOf(message);
            if (at !== -1) left.splice(at, 1);
          }
        }
        if (left.length > 0) kept[key] = left;
      } else {
        const child = strip(value as ErrorNode, goneValue as ErrorNode, false);
        if (Object.keys(child).length > 0) kept[key] = child;
      }
    }
    return kept;
  };
  return remove
    ? (strip(errorSchema as ErrorNode, remove as ErrorNode, true) as ErrorSchema)
    : errorSchema;
}
