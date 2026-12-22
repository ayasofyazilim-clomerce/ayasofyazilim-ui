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

/** One error a backend returned for a submit, in a neutral shape. */
export type SchemaFormServerError = {
  /** Shown as it is, so already in the user's language. */
  message: string;
  /**
   * The fields it is about, as paths: `email`, `company.registerNumber`,
   * `items[0].name`. Case and a leading `$.` do not matter. Empty or missing
   * for an error about the whole form.
   */
  members?: readonly string[] | null;
};

/** A string takes `{count}`, the number of marked fields; a function gets it. */
type CountLabel = string | ((count: number) => string);

export type SchemaFormServerErrorLabels = {
  /** With no field to mark. Default: "Couldn't save." */
  notSaved?: CountLabel;
  /** With one marked field. Default: "Couldn't save. Check the marked field." */
  checkField?: CountLabel;
  /** With several. Default: "Couldn't save. Check the {count} marked fields." */
  checkFields?: CountLabel;
};

/** The web SchemaForm's props: the core's plus web-only options. */
export type SchemaFormProps<T = unknown> = SchemaFormCoreProps<T> & {
  /** Render arrays of objects as a table (web only). */
  useTableForArrayFields?: boolean;
  /**
   * What the backend rejected in the last submit. Each message shows under its
   * field until the user edits that field, and a line above the form sums them
   * up, with the messages that have no visible field listed below it. They
   * never block a submit. Pass a new array for each response, and nothing (or
   * an empty one) once a save succeeds.
   */
  serverErrors?: readonly SchemaFormServerError[];
  /** Texts of the line above the form. One passed as `undefined` keeps its default. */
  serverErrorLabels?: SchemaFormServerErrorLabels;
};
export type RJSFChangeEvent<T = unknown> = IChangeEvent<T>;
