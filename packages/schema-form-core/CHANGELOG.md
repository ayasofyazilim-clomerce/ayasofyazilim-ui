# Changelog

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
