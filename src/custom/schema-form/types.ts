import { FormProps, IChangeEvent } from "@rjsf/core";
import { GenericObjectType as _GenericObjectType } from "@rjsf/utils";
import { UiSchema as BaseUiSchema } from "@rjsf/utils";
import type {
  RuntimeDependencyConfig,
  DependencyConfig,
} from "./utils/schema-dependency";
export type GenericObjectType = _GenericObjectType;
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

/**
 * The props SchemaForm's platform-free core understands: RJSF's Form props plus
 * SchemaForm's own (filter, dependency configs, stripSchemaKeys). Every
 * platform's SchemaForm accepts these.
 */
export type SchemaFormCoreProps<T = unknown> = Omit<
  FormProps<T>,
  "validator" | "schema" | "uiSchema" | "formData"
> & {
  formData?: Partial<T> | FormProps<T>["formData"];
  schema: _GenericObjectType;
  validator?: FormProps<T>["validator"];
  uiSchema?: UiSchema | UiSchema<T>;
  filter?: FilterType<T>;
  runtimeDependencyConfig?: RuntimeDependencyConfig;
  fieldDependencies?: DependencyConfig;
  /**
   * Keys removed from the schema, at any depth, before it is rendered and
   * validated. Default: none, as in RJSF. `LEGACY_STRIP_SCHEMA_KEYS` restores
   * the pre-0.5.0 behaviour (`extraProperties`, `additionalProperties`).
   */
  stripSchemaKeys?: readonly string[];
};

/** The web SchemaForm's props: the core's plus web-only options. */
export type SchemaFormProps<T = unknown> = SchemaFormCoreProps<T> & {
  /** Render arrays of objects as a table (web only). */
  useTableForArrayFields?: boolean;
};
export type RJSFChangeEvent<T = unknown> = IChangeEvent<T>;

export type CreateFieldConfigWithResourceProps = {
  extend?: _GenericObjectType;
  name?: string;
  resources: _GenericObjectType;
  schema: _GenericObjectType;
};

export type UiSchema<T = unknown> = BaseUiSchema<T>;

export type CommonFilterType<T> = {
  keys: Array<keyof Partial<T> | string>;
};
export type FilterType<T> = CommonFilterType<T> & {
  type: "include" | "exclude" | "fullExclude";
};
export type CreateSchemaWithFilters<T> = {
  filter: FilterType<T>;
  name?: string;
  schema: _GenericObjectType;
};

export type FilteredObject<T> = {
  [K in keyof T]: T[K] extends object
    ? T[K] extends Array<unknown>
      ? T[K] // Keep arrays as they are
      : FilteredObject<T[K]>
    : T[K] extends undefined
      ? never
      : T[K];
};
