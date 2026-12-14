import type { IChangeEvent } from "@rjsf/core";
import type { SchemaFormCoreProps } from "@ayasofyazilim-clomerce/schema-form-core";

// The platform-free types live in @ayasofyazilim-clomerce/schema-form-core.
export type {
  CommonFilterType,
  CreateFieldConfigWithResourceProps,
  CreateSchemaWithFilters,
  FilteredObject,
  FilterType,
  GenericObjectType,
  SchemaFormCoreProps,
  SchemaFormErrorMessages,
  UiSchema,
} from "@ayasofyazilim-clomerce/schema-form-core";
export type {
  FieldProps,
  ArrayFieldItemTemplateProps,
  ArrayFieldTemplateProps,
  FieldTemplateProps,
  ObjectFieldTemplateProps,
  TemplatesType,
  WidgetProps,
  RJSFSchema,
  StrictRJSFSchema,
} from "@rjsf/utils";

/** The web SchemaForm's props: the core's plus web-only options. */
export type SchemaFormProps<T = unknown> = SchemaFormCoreProps<T> & {
  /** Render arrays of objects as a table (web only). */
  useTableForArrayFields?: boolean;
};
export type RJSFChangeEvent<T = unknown> = IChangeEvent<T>;
