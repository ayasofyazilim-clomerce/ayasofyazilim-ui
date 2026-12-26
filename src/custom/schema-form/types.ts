import type { IChangeEvent } from "@rjsf/core";
import type { SchemaFormCoreProps } from "@ayasofyazilim-clomerce/schema-form-core";
import type { DateEntry } from "../date-picker";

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
  /**
   * Shown as it is, so already in the user's language. Without a text, the
   * error marks nothing.
   */
  message?: string | null;
  /**
   * The fields it is about, as paths: `email`, `company.registerNumber`,
   * `items[0].name` (an index in brackets). Case and a leading `$.` do not
   * matter. Empty or missing for an error about the whole form.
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

/**
 * A string takes `{typed}`, what the user typed, and `{date}`, what the box
 * shows now; a function gets the entry.
 */
type DateEntryLabel = string | ((entry: DateEntry) => string);

/** Errors of a date field that a submit finds. */
export type SchemaFormDateEntryLabels = {
  /** A part is missing. Default: "Enter the whole date, or clear it." */
  incomplete?: DateEntryLabel;
  /**
   * The same in a field with a time. Default: "Enter the whole date and time, or
   * clear the date.", or your `incomplete`.
   */
  incompleteDateTime?: DateEntryLabel;
  /** No such day. Default: "{typed} is not a date. Enter another day." */
  impossible?: DateEntryLabel;
  /**
   * No such day, and the picker made it another when the user left the field.
   * Default: "{typed} is not a date, so it was changed to {date}. Check it and
   * save again."
   */
  adjusted?: DateEntryLabel;
};

/** The web SchemaForm's props: the core's plus web-only options. */
export type SchemaFormProps<T = unknown> = SchemaFormCoreProps<T> & {
  /** Render arrays of objects as a table (web only). */
  useTableForArrayFields?: boolean;
  /**
   * What the backend rejected in the last submit. Each message shows under its
   * field until the user edits that field, and a line above the form sums them
   * up, with the messages that have no visible field listed below it. They
   * never block a submit.
   *
   * The array's reference identifies the failure, so keep it in state (or
   * memoise it): `setServerErrors(response.validationErrors)`. A new reference
   * is a new failure, also with equal content. An array built inline while
   * rendering is therefore a new failure on every render: errors the user has
   * edited away come back, and the line is read out again.
   *
   * When rows of an array are added, removed, copied or moved, the errors in
   * its rows go to the list above the form and stay there. So do those of a
   * row the app changes, unless it has an `id` that no other row has. Rows
   * that changed between the submit and its answer count too.
   *
   * Pass `undefined` when you reset the form or load another record.
   */
  serverErrors?: readonly SchemaFormServerError[] | null;
  /** Texts of the line above the form. One passed as `undefined` keeps its default. */
  serverErrorLabels?: SchemaFormServerErrorLabels;
  /**
   * Texts for a date that is half typed or does not exist. A submit is blocked
   * then, once for a date the picker changed. `ui:options.labels` takes the
   * same keys for one field.
   */
  dateEntryLabels?: SchemaFormDateEntryLabels;
};
export type RJSFChangeEvent<T = unknown> = IChangeEvent<T>;
