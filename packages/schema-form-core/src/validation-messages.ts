import { deepEquals, type RJSFValidationError } from "@rjsf/utils";

/**
 * Texts that replace the validator's English messages, by the error's keyword
 * (`error.name`): `required`, `minimum`, `maximum`, `minLength`, `maxLength`,
 * `pattern`, `format`, `enum`, `type` … A string may name the error's params
 * in braces, as the validator returns them: `{limit}` for `minimum` and
 * `minLength`, `{missingProperty}` for `required`, `{format}`, `{pattern}`.
 * `{title}` is the field's title. A function gets the whole error. Keywords
 * that are not listed keep the validator's message.
 */
export type SchemaFormErrorMessages = Partial<
  Record<string, string | ((error: RJSFValidationError) => string)>
>;

type SchemaNode = Record<string, unknown>;

/** `#/properties/a/dependencies/b/oneOf/2/...`: the object, the field, the branch. */
const DEPENDENCY_BRANCH = /^#((?:\/[^/]+)*?)\/dependencies\/([^/]+)\/oneOf(?:\/(\d+))?(?:\/|$)/;

function unescapePointer(segment: string): string {
  return segment.replace(/~1/g, "/").replace(/~0/g, "~");
}

/**
 * The data path of the object a schema pointer names, or undefined when the
 * pointer goes through anything but `properties` (an array item, a `$ref`, an
 * `allOf`), whose data path this cannot work out.
 */
function dataPathOf(segments: string[]): string[] | undefined {
  if (segments.length % 2 !== 0) return undefined;
  const path: string[] = [];
  for (let index = 0; index < segments.length; index += 2) {
    const name = segments[index + 1];
    if (segments[index] !== "properties" || name === undefined)
      return undefined;
    path.push(name);
  }
  return path;
}

function valueAt(data: unknown, path: string[]): unknown {
  let current = data;
  for (const key of path) {
    if (!current || typeof current !== "object") return undefined;
    current = (current as Record<string, unknown>)[key];
  }
  return current;
}

function nodeAt(schema: SchemaNode, segments: string[]): SchemaNode | undefined {
  let current: unknown = schema;
  for (const segment of segments) {
    if (!current || typeof current !== "object") return undefined;
    current = (current as Record<string, unknown>)[segment];
  }
  return current && typeof current === "object"
    ? (current as SchemaNode)
    : undefined;
}

/**
 * Whether the value takes a `dependencies` branch, by the branch's condition
 * on the field: an `enum` or a `const`. Undefined when the branch has neither,
 * so the caller cannot tell.
 */
function takesBranch(
  branch: SchemaNode | undefined,
  field: string,
  value: unknown
): boolean | undefined {
  const properties = branch?.properties as Record<string, SchemaNode> | undefined;
  const condition = properties?.[field];
  if (!condition) return undefined;
  if (Array.isArray(condition.enum))
    return condition.enum.some((option) => deepEquals(option, value));
  if ("const" in condition) return deepEquals(condition.const, value);
  return undefined;
}

/**
 * Drops the errors of `dependencies` branches the form's value did not take.
 *
 * A `oneOf` under `dependencies` (what `fieldDependencies` builds: one branch
 * per value of the controlling field) is checked branch by branch, so a
 * failed branch also reports every other branch: "must be equal to one of
 * the allowed values" under the controlling field, and "must match exactly
 * one schema in oneOf" on the object. Only the errors of the branch the
 * value takes are about something the user can change.
 *
 * Kept: every error outside a `dependencies` `oneOf`, the errors of the
 * branch the value takes, and the errors of a branch whose condition this
 * cannot read. Dropped: the `oneOf` error itself and the other branches'.
 * When the value takes no branch (an optional field left empty), nothing of
 * the `oneOf` is reported: the field's own schema says whether the value is
 * wrong.
 */
export function dropOtherBranchErrors(
  errors: RJSFValidationError[],
  schema: SchemaNode,
  formData: unknown
): RJSFValidationError[] {
  return errors.filter((error) => {
    const match = error.schemaPath?.match(DEPENDENCY_BRANCH);
    if (!match) return true;
    const [, objectPointer = "", rawField = "", rawIndex] = match;
    if (rawIndex === undefined) return false;

    const objectSegments = objectPointer
      .split("/")
      .filter(Boolean)
      .map(unescapePointer);
    const field = unescapePointer(rawField);
    const dataPath = dataPathOf(objectSegments);
    if (!dataPath) return true;

    const branch = nodeAt(schema, [
      ...objectSegments,
      "dependencies",
      field,
      "oneOf",
      rawIndex,
    ]);
    const taken = takesBranch(
      branch,
      field,
      valueAt(formData, [...dataPath, field])
    );
    return taken ?? true;
  });
}

function fillPlaceholders(text: string, error: RJSFValidationError): string {
  return text.replace(/\{(\w+)\}/g, (placeholder, key: string) => {
    const value =
      key === "title" ? error.title : (error.params as Record<string, unknown>)?.[key];
    return value === undefined || value === null ? placeholder : String(value);
  });
}

/** Replaces each error's message with the text given for its keyword. */
export function applyErrorMessages(
  errors: RJSFValidationError[],
  messages: SchemaFormErrorMessages | undefined
): RJSFValidationError[] {
  if (!messages) return errors;
  return errors.map((error) => {
    const text = error.name ? messages[error.name] : undefined;
    if (text === undefined) return error;
    const message =
      typeof text === "function" ? text(error) : fillPlaceholders(text, error);
    // The stack is the message, with the field's title in front for most
    // keywords: keep that title.
    const stack =
      error.message && error.stack.includes(error.message)
        ? error.stack.replace(error.message, message)
        : message;
    return { ...error, message, stack };
  });
}
