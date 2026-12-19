# Changelog

## 0.2.1 (2026-12-20)

### Fixed

- `createSchemaSections`' `nest` gives every section an object, an empty one where the data has no value in it. Before, a section left out was never validated, so a new record's form (`nest(undefined)`) let its required fields go unchecked. (#1286)

## 0.2.0 (2026-12-14)

### Added

- `errorMessages` on `SchemaFormCoreProps`: texts for the validation messages by ajv keyword, in place of the validator's English. `{param}` placeholders take the error's params, `{title}` the field's title; a function gets the error. Applied before `transformErrors`. Exported with `SchemaFormErrorMessages` and `applyErrorMessages`. (#1238)
- `createSchemaSections({ schema, uiSchema, sections })`: groups a flat object schema into titled sections (nested objects), with the uiSchema's entries moved into them, and returns `nest` and `flatten` to move the data between the flat and sectioned shapes and `path` for `fieldDependencies`. Exported with `SchemaSection` and `SchemaSections`. (#1240)

### Changed

- A `fieldDependencies` target that is not in the controlling field's object is ignored, with one console warning. Before, a top-level target of a nested field was always hidden, and a dotted target of a top-level field showed up as a property literally named `"a.b"`. (#1237)

### Fixed

- `applyFieldDependencies` (SchemaForm's `fieldDependencies`): a rule on a field inside a nested object, keyed `"section.field"`, now hides, shows and requires its targets in that object, written `"section.target"`. Before, HIDES looked the targets up among the top-level fields, and the branches used the full path as the property name, so the rule did nothing. (#1237)
- `useSchemaForm`'s `transformErrors` drops the errors of `dependencies` `oneOf` branches the value did not take ("must be equal to one of the allowed values", "must match exactly one schema in oneOf"), so a `fieldDependencies` rule that is not met shows only its own error. When that would leave none of a `oneOf`'s errors, all of them stay. Exported as `dropOtherBranchErrors`. (#1238)

## 0.1.1 (2026-12-08)

### Fixed

- `createUiSchemaWithResource` and `bulkCreateUiSchema` keep arrays as arrays. Their cleanup step rebuilt every array
  as an object, so `ui:enumNames` `["A", "B", "C"]` came out as `{ "0": "A", "1": "B", "2": "C" }`. RJSF reads an
  object `ui:enumNames` as keyed by value, so in an integer enum `1..n` each option showed the label of the next value,
  the last one showed its bare number, and picking a label saved a different value; read-only selects showed the same
  wrong label. In `bulkCreateUiSchema` a `ui:order` or any other array in the config became an object too. Arrays now
  keep every element in place (an `undefined` element is not dropped, so later labels do not shift); undefined values,
  empty objects and empty arrays are still removed from objects. Functions and other non-plain objects in the config, such as a component
  passed as `ui:widget` to `bulkCreateUiSchema`, are kept as they are; before they were dropped. (#1136)

## 0.1.0 (2026-12-03)

### Added

- First version: `useSchemaForm`, `SchemaFormCoreProps`, `LEGACY_STRIP_SCHEMA_KEYS`, `DEFAULT_FORM_STATE_BEHAVIOR` and
  the schema helpers, moved unchanged out of `@ayasofyazilim-clomerce/ui`'s SchemaForm, which now depends on this
  package.
