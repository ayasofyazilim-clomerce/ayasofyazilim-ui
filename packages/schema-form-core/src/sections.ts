import type { GenericObjectType, UiSchema } from "./types";

/** One titled group of fields: a nested object in the form. */
export type SchemaSection = {
  /** The nested object's key. It must not be the name of a field. */
  key: string;
  /** The section's heading; none renders the fields without one. */
  title?: string;
  /** A line under the heading. */
  description?: string;
  /**
   * The fields in the section, in the order they show. Names that the schema
   * does not have are skipped; a field listed in two sections stays in the
   * first.
   */
  fields: readonly string[];
  /** uiSchema for the section itself (`ui:classNames` …). */
  uiSchema?: UiSchema;
};

export type SchemaSections<T extends GenericObjectType = GenericObjectType> = {
  /** The schema with each section as a nested object. */
  schema: GenericObjectType;
  /** The uiSchema with each field's entry moved into its section. */
  uiSchema: UiSchema;
  /**
   * Flat data, such as a record from the API, as the sectioned form takes it.
   * Every section is in the result, an empty object where the data has no
   * value in it, so a new record (`nest(undefined)`) checks each section's
   * required fields too.
   */
  nest: (data: Partial<T> | undefined) => GenericObjectType;
  /** The sectioned form's data back in the flat shape. */
  flatten: (data: GenericObjectType | undefined) => T;
  /**
   * A field's path in the sectioned form, for `fieldDependencies` keys and
   * targets: `"validity.months"` for a field in the `validity` section, the
   * name itself for a field outside every section.
   */
  path: (field: string) => string;
};

/**
 * Groups a flat object schema into sections. A long form is easier to read
 * in titled groups, but an API schema has every field at the top level; this
 * builds the sectioned schema and uiSchema from the flat ones, and the two
 * functions that move the data between the shapes.
 *
 * - Each section becomes an object property, in the place of its first field.
 *   Fields in no section stay at the top level where they were.
 * - `required` moves with the fields: a section requires its own.
 * - The uiSchema's field entries move into their sections, which take their
 *   fields' order; the top-level `ui:*` keys stay, and a top-level `ui:order`
 *   names each section where its first field was.
 * - Labels made for the flat schema (`createUiSchemaWithResource`) stay valid:
 *   build the uiSchema from the flat schema first, then pass it here.
 *
 * - `nest` gives every section an object, empty where the data has no value in
 *   it. The validator checks a section's `required` only on an object that
 *   exists, so a new record's form needs them all.
 *
 * With no sections the schema and uiSchema come back unchanged, and `nest`
 * and `flatten` return the data as it is.
 */
export function createSchemaSections<
  T extends GenericObjectType = GenericObjectType,
>({
  schema,
  uiSchema = {},
  sections,
}: {
  /** A flat object schema. */
  schema: GenericObjectType;
  /** The flat schema's uiSchema. */
  uiSchema?: UiSchema;
  sections: readonly SchemaSection[];
}): SchemaSections<T> {
  const properties: Record<string, GenericObjectType> =
    schema.properties ?? {};
  const required: string[] = Array.isArray(schema.required)
    ? schema.required
    : [];

  // Each field's section, keeping only fields the schema has, once.
  const sectionOf = new Map<string, SchemaSection>();
  const fieldsOf = new Map<string, string[]>();
  const keys = new Set<string>();
  for (const section of sections) {
    if (section.key in properties || keys.has(section.key)) {
      throw new Error(
        `createSchemaSections: the section key "${section.key}" is a field's name or another section's key.`
      );
    }
    keys.add(section.key);
    const fields = section.fields.filter(
      (field) => field in properties && !sectionOf.has(field)
    );
    fields.forEach((field) => sectionOf.set(field, section));
    if (fields.length) fieldsOf.set(section.key, fields);
  }
  const used = sections.filter((section) => fieldsOf.has(section.key));

  const path = (field: string) => {
    const section = sectionOf.get(field);
    return section ? `${section.key}.${field}` : field;
  };

  if (!used.length) {
    return {
      schema,
      uiSchema,
      nest: (data) => ({ ...data }),
      flatten: (data) => ({ ...data }) as T,
      path,
    };
  }

  // The top level: each section in the place of its first field.
  const topLevel = (names: readonly string[]) => {
    const placed = new Set<string>();
    return names.flatMap((name) => {
      const section = sectionOf.get(name);
      const entry = section ? section.key : name;
      if (placed.has(entry)) return [];
      placed.add(entry);
      return [entry];
    });
  };

  const nestedProperties: Record<string, GenericObjectType> = {};
  for (const name of topLevel(Object.keys(properties))) {
    const fields = fieldsOf.get(name);
    if (!fields) {
      nestedProperties[name] = properties[name] as GenericObjectType;
      continue;
    }
    const section = used.find((candidate) => candidate.key === name)!;
    const sectionRequired = fields.filter((field) => required.includes(field));
    nestedProperties[name] = {
      type: "object",
      ...(section.title === undefined ? {} : { title: section.title }),
      ...(section.description === undefined
        ? {}
        : { description: section.description }),
      properties: Object.fromEntries(
        fields.map((field) => [field, properties[field]])
      ),
      ...(sectionRequired.length ? { required: sectionRequired } : {}),
    };
  }
  const topRequired = required.filter((field) => !sectionOf.has(field));
  const nestedSchema: GenericObjectType = { ...schema };
  delete nestedSchema.required;
  Object.assign(nestedSchema, {
    properties: nestedProperties,
    ...(topRequired.length ? { required: topRequired } : {}),
  });

  const nestedUiSchema: UiSchema = {};
  for (const [key, value] of Object.entries(uiSchema)) {
    if (key === "ui:order" || sectionOf.has(key)) continue;
    nestedUiSchema[key] = value;
  }
  if (Array.isArray(uiSchema["ui:order"])) {
    nestedUiSchema["ui:order"] = topLevel(
      (uiSchema["ui:order"] as string[]).filter(
        (name) => name === "*" || name in properties
      )
    );
  }
  for (const section of used) {
    const fields = fieldsOf.get(section.key)!;
    nestedUiSchema[section.key] = {
      ...section.uiSchema,
      ...Object.fromEntries(
        fields.flatMap((field) =>
          uiSchema[field] === undefined ? [] : [[field, uiSchema[field]]]
        )
      ),
      "ui:order": fields,
    };
  }

  return {
    schema: nestedSchema,
    uiSchema: nestedUiSchema,
    nest: (data) => {
      // Every section is there, empty when the data has no value in it: the
      // validator checks a section's `required` only on an object that exists,
      // so a section left out would let its required fields go unchecked.
      const nested: GenericObjectType = Object.fromEntries(
        used.map((section) => [section.key, {}])
      );
      for (const [key, value] of Object.entries(data ?? {})) {
        const section = sectionOf.get(key);
        if (!section) nested[key] = value;
        else (nested[section.key] ??= {})[key] = value;
      }
      return nested;
    },
    flatten: (data) => {
      const flat: GenericObjectType = {};
      for (const [key, value] of Object.entries(data ?? {})) {
        if (fieldsOf.has(key) && value && typeof value === "object")
          Object.assign(flat, value);
        else flat[key] = value;
      }
      return flat as T;
    },
    path,
  };
}
