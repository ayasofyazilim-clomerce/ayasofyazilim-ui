import {
  deepEquals,
  ERRORS_KEY,
  type ErrorSchema,
  type FieldPathList,
  isObject,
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
export function parseMember(member: unknown): MemberPath | undefined {
  if (typeof member !== "string") return undefined;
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

/** Whether `path` is `parent` or lies inside it. */
export function isWithin(path: MemberPath, parent: MemberPath): boolean {
  return deepEquals(path.slice(0, parent.length), parent);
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
    if (
      field.length !== member.length ||
      !field.every((part, index) => sameSegment(part, member[index]!))
    )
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

const isFilled = (value: unknown) =>
  value !== undefined && value !== null && value !== "";

/**
 * Whether the row at `index` is still the same row after the app (not the
 * user) changed the array. In doubt it is not: a wrong row must not be marked.
 *
 * A row with an `id` is known by it. Without one, the row is another as soon
 * as one of its values came from, or went to, another row. Otherwise it is the
 * same when it only gained values, when it kept one no other row has, or when
 * the change `isRecalculated`: the app's answer to what the user just typed.
 */
export function isSameRow(
  before: unknown,
  after: unknown,
  index: number,
  isRecalculated: boolean
): boolean {
  if (!Array.isArray(before) || !Array.isArray(after)) return false;
  if (before.length !== after.length) return false;
  const was: unknown = before[index];
  const now: unknown = after[index];
  if (deepEquals(was, now)) return true;
  if (!isObject(was) || !isObject(now)) return false;
  const wasId = valueAt(was, ["id"]);
  const nowId = valueAt(now, ["id"]);
  if (isFilled(wasId) || isFilled(nowId)) return deepEquals(wasId, nowId);

  let isReplaced = false;
  let isRecognised = false;
  for (const key of Object.keys({ ...was, ...now })) {
    const old = valueAt(was, [key]);
    const value = valueAt(now, [key]);
    const isElsewhere = (rows: unknown[], wanted: unknown) =>
      isFilled(wanted) &&
      rows.some((row, i) => i !== index && deepEquals(valueAt(row, [key]), wanted));
    if (!deepEquals(old, value)) {
      if (isElsewhere(before, value) || isElsewhere(after, old)) return false;
      isReplaced ||= isFilled(old);
    } else if (
      isFilled(old) &&
      !isElsewhere(before, old) &&
      !isElsewhere(after, old)
    ) {
      isRecognised = true;
    }
  }
  return isRecalculated || isRecognised || !isReplaced;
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

/** A message and its field, whichever row of an array the field is in. */
export function messageKey(path: MemberPath, message: string): string {
  const field = path.map((part) => (/^\d+$/.test(String(part)) ? "*" : part));
  return JSON.stringify([field, message]);
}

/**
 * `errorSchema`, for the field at `path`, without the messages in `remove`
 * (their `messageKey`s), in whichever row they are. Errors directly on the
 * field stay: those its widget just raised.
 */
export function withoutMessages(
  errorSchema: ErrorSchema,
  path: MemberPath,
  remove: ReadonlySet<string>
): ErrorSchema {
  const strip = (node: ErrorNode, at: MemberPath) => {
    const kept: ErrorNode = {};
    for (const [key, value] of Object.entries(node)) {
      if (Array.isArray(value)) {
        const left =
          at === path
            ? value
            : value.filter((message) => !remove.has(messageKey(at, message)));
        if (left.length > 0) kept[key] = left;
      } else if (value) {
        const child = strip(value, [...at, key]);
        if (Object.keys(child).length > 0) kept[key] = child;
      }
    }
    return kept;
  };
  return strip(errorSchema as ErrorNode, path) as ErrorSchema;
}
