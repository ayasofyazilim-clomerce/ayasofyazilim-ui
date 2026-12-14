/**
 * @ayasofyazilim-clomerce/schema-form-core: SchemaForm's platform-free
 * behaviour on top of react-jsonschema-form, shared by the web SchemaForm
 * (@ayasofyazilim-clomerce/ui) and the React Native one. No DOM, no React
 * Native, no styling.
 */
export {
  DEFAULT_FORM_STATE_BEHAVIOR,
  defaultValidator,
  LEGACY_STRIP_SCHEMA_KEYS,
  useSchemaForm,
  type SchemaFormCoreFormProps,
} from "./use-schema-form";
export type {
  CommonFilterType,
  CreateFieldConfigWithResourceProps,
  CreateSchemaWithFilters,
  FilteredObject,
  FilterType,
  GenericObjectType,
  SchemaFormCoreProps,
  UiSchema,
} from "./types";
export * from "./schema-dependency";
export * from "./schemas";
export * from "./sections";
export * from "./validation";
export {
  applyErrorMessages,
  dropOtherBranchErrors,
  type SchemaFormErrorMessages,
} from "./validation-messages";
