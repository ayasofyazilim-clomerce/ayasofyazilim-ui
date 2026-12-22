"use client";

import { Form } from "@rjsf/shadcn";
import type { FormProps } from "@rjsf/core";
import { useMemo } from "react";
import { useSchemaForm } from "./core";
import {
  ArrayFieldItemTemplate,
  ArrayFieldTemplate,
  BaseInputTemplate,
  FieldTemplate,
  ObjectFieldTemplate,
} from "./fields";
import { DescriptionFieldTemplate, SubmitButton } from "./templates";
import { SchemaFormProps } from "./types";
import {
  CheckboxesWidget,
  CheckboxWidget,
  DateTimeWidget,
  DateWidget,
  EmailInputWidget,
  PasswordInputWidget,
  PhoneWithParseWidget,
  PhoneWithValueWidget,
  SelectWidget,
  SwitchWidget,
  TextareaWidget,
  URLInputWidget,
} from "./widgets";

export { FieldLabel } from "./custom";
export type {
  ArrayFieldItemTemplateProps,
  ArrayFieldTemplateProps,
  CommonFilterType,
  CreateFieldConfigWithResourceProps,
  CreateSchemaWithFilters,
  FieldProps,
  FieldTemplateProps,
  FilterType,
  FilteredObject,
  GenericObjectType,
  ObjectFieldTemplateProps,
  RJSFChangeEvent,
  RJSFSchema,
  SchemaFormCoreProps,
  SchemaFormErrorMessages,
  SchemaFormProps,
  StrictRJSFSchema,
  TemplatesType,
  UiSchema,
  WidgetProps,
} from "./types";
export {
  EMPTY_GUID,
  applyFieldDependencies,
  applyRuntimeDependencies,
  applyRuntimeRequirements,
  bulkCreateUiSchema,
  cleanFormDataForSubmit,
  cleanHiddenFieldsFromFormData,
  createConditionalRequirements,
  createDynamicSchema,
  createEmptyValueTransformErrors,
  createRuntimeValidator,
  createSchemaSections,
  createSchemaWithFilters,
  createUiSchemaWithResource,
  customPasswordValidate,
  getActiveRuntimeRequirements,
  getChangedFields,
  getTemplate,
  getUiOptions,
  isValueEmpty,
  mergeUISchemaObjects,
  removeFieldsfromGenericSchema,
  shouldRequireFields,
} from "./utils";
export type {
  ConditionalFieldConfig,
  DependencyConfig,
  FieldDependencies,
  FieldDependencyRule,
  JSONSchema,
  RuntimeDependencyConfig,
  SchemaSection,
  SchemaSections,
} from "./utils";
export {
  AsyncComboboxWidget,
  CheckboxWidget,
  CheckboxesWidget,
  CustomComboboxWidget,
  CustomPhoneFieldWithParse,
  CustomSelectableWidget,
  CustomStringArrayWidget,
  DateTimeWidget,
  DateWidget,
  EmailInputWidget,
  PasswordInputWidget,
  PhoneWithParseWidget,
  PhoneWithValueWidget,
  SelectWidget,
  SwitchWidget,
  TextareaWidget,
  URLInputWidget,
} from "./widgets";
export {
  DEFAULT_FORM_STATE_BEHAVIOR,
  LEGACY_STRIP_SCHEMA_KEYS,
  useSchemaForm,
  type SchemaFormCoreFormProps,
} from "./core";

const INTERNAL_WIDGETS = {
  switch: SwitchWidget,
  checkbox: CheckboxWidget,
  checkboxes: CheckboxesWidget,
  date: DateWidget,
  "date-time": DateTimeWidget,
  email: EmailInputWidget,
  password: PasswordInputWidget,
  phone: PhoneWithValueWidget,
  "phone-with-parse": PhoneWithParseWidget,
  select: SelectWidget,
  textarea: TextareaWidget,
  url: URLInputWidget,
};

const INTERNAL_TEMPLATES = {
  ObjectFieldTemplate,
  BaseInputTemplate,
  FieldTemplate,
  DescriptionFieldTemplate,
  ButtonTemplates: { SubmitButton },
};

const TABLE_ARRAY_TEMPLATES = { ArrayFieldItemTemplate, ArrayFieldTemplate };

/**
 * The web SchemaForm: SchemaForm's platform-free core (`useSchemaForm`) with
 * the shadcn theme, this library's widgets and templates, and the web-only
 * options (`useTableForArrayFields`, `noHtml5Validate` on by default).
 */
export function SchemaForm<T = unknown>(props: SchemaFormProps<T>) {
  const {
    useTableForArrayFields = false,
    widgets,
    templates,
    fields,
    ...coreProps
  } = props;
  const formProps = useSchemaForm<T>(coreProps);

  // Always build a fresh registry. These used to be lodash.merge'd INTO the
  // module-level defaults, so one form's widgets - and the table-mode array
  // templates - stayed registered for every form rendered after it.
  const memoizedWidgets = useMemo(
    () => ({ ...INTERNAL_WIDGETS, ...widgets }),
    [widgets]
  );
  const memoizedFields = useMemo(() => fields, [fields]);
  const memoizedTemplates = useMemo<FormProps<T>["templates"]>(
    () => ({
      ...INTERNAL_TEMPLATES,
      ...(useTableForArrayFields ? TABLE_ARRAY_TEMPLATES : {}),
      // A caller's own templates win, including over the table-mode ones.
      ...templates,
      ButtonTemplates: {
        ...INTERNAL_TEMPLATES.ButtonTemplates,
        ...templates?.ButtonTemplates,
      },
    }),
    [templates, useTableForArrayFields]
  );

  return (
    <Form
      {...formProps}
      formContext={{
        ...formProps.formContext,
        useTableForArrayFields,
      }}
      widgets={memoizedWidgets}
      fields={memoizedFields}
      templates={memoizedTemplates}
      noHtml5Validate={formProps.noHtml5Validate ?? true}
    />
  );
}
