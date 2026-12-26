"use client";

import { Form } from "@rjsf/shadcn";
import type { FormProps } from "@rjsf/core";
import {
  type ErrorSchema,
  mergeObjects,
  type RegistryFieldsType,
  type TemplatesType as RJSFTemplatesType,
} from "@rjsf/utils";
import {
  type ElementType,
  useCallback,
  useLayoutEffect,
  useMemo,
  useSyncExternalStore,
} from "react";
import { useSchemaForm } from "./core";
import {
  DateEntriesProvider,
  DateEntryForm,
  useDateEntryStore,
} from "./date-entries.internal";
import {
  ArrayFieldItemTemplate,
  ArrayFieldTemplate,
  BaseInputTemplate,
  FieldTemplate,
  ObjectFieldTemplate,
} from "./fields";
import {
  ServerErrorsProvider,
  ServerErrorsSummary,
  TrackedFieldErrorTemplate,
  TrackedSchemaField,
  useServerErrors,
  useServerErrorStore,
} from "./server-errors";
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
export { DEFAULT_DATE_ENTRY_LABELS } from "./date-entries.internal";
export { DEFAULT_SERVER_ERROR_LABELS } from "./server-errors";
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
  SchemaFormDateEntryLabels,
  SchemaFormErrorMessages,
  SchemaFormProps,
  SchemaFormServerError,
  SchemaFormServerErrorLabels,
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
 * options (`useTableForArrayFields`, `noHtml5Validate` on and `method` "post"
 * by default).
 */
export function SchemaForm<T = unknown>(props: SchemaFormProps<T>) {
  const {
    useTableForArrayFields = false,
    widgets,
    templates,
    fields,
    serverErrors,
    serverErrorLabels,
    dateEntryLabels,
    onChange,
    ...coreProps
  } = props;
  const store = useServerErrorStore();
  const dates = useDateEntryStore();
  const handleChange = useCallback<NonNullable<typeof onChange>>(
    (event, id) => {
      store.reportChange(event);
      if (!Object.keys(event.errorSchema ?? {}).length) dates.handOver();
      onChange?.(event, id);
    },
    [store, dates, onChange]
  );
  const formProps = useSchemaForm<T>({
    ...coreProps,
    onChange: handleChange,
  });
  const { onSubmit, onError, focusOnFirstError } = formProps;
  const handleSubmit = useCallback<NonNullable<typeof onSubmit>>(
    (data, event) => {
      store.submit();
      onSubmit?.(data, event);
    },
    [store, onSubmit]
  );
  const handleError = useCallback<NonNullable<typeof onError>>(
    (errors) => {
      const canFocus = typeof focusOnFirstError !== "function";
      dates.showErrors({ errors, canFocus });
      if (onError) onError(errors);
      // What RJSF does without an `onError`.
      else console.error("Form validation failed", errors);
    },
    [dates, onError, focusOnFirstError]
  );
  const view = useServerErrors(store, serverErrors, formProps.formData);
  // With live validation, RJSF checks data it is given without our errors.
  useLayoutEffect(() => dates.handOver(), [dates, formProps.formData]);
  const dateErrors = useSyncExternalStore(
    dates.subscribe,
    dates.getErrorSchema,
    () => undefined
  );
  const { extraErrors, extraErrorsBlockSubmit } = formProps;
  // RJSF compares `extraErrors` by reference, so all parts keep theirs.
  const extraErrorProps = useMemo<Partial<FormProps<T>> | undefined>(() => {
    const own = [view?.errorSchema, dateErrors].filter((errors) => !!errors);
    if (own.length === 0) return undefined;
    return {
      extraErrors: (extraErrors ? [extraErrors, ...own] : own).reduce(
        (all, errors) => mergeObjects(all, errors, "preventDuplicates")
      ) as ErrorSchema<T>,
      // The flag is about the caller's own errors; server errors never block.
      extraErrorsBlockSubmit:
        Boolean(dateErrors) || (extraErrors ? extraErrorsBlockSubmit : false),
    };
  }, [view?.errorSchema, dateErrors, extraErrors, extraErrorsBlockSubmit]);

  // Always build a fresh registry. These used to be lodash.merge'd INTO the
  // module-level defaults, so one form's widgets - and the table-mode array
  // templates - stayed registered for every form rendered after it.
  const memoizedWidgets = useMemo(
    () => ({ ...INTERNAL_WIDGETS, ...widgets }),
    [widgets]
  );
  const memoizedFields = useMemo<FormProps<T>["fields"]>(
    () => ({ ...fields, SchemaField: TrackedSchemaField }),
    [fields]
  );
  const memoizedTemplates = useMemo<FormProps<T>["templates"]>(
    () => ({
      ...INTERNAL_TEMPLATES,
      ...(useTableForArrayFields ? TABLE_ARRAY_TEMPLATES : {}),
      // A caller's own templates win, including over the table-mode ones.
      ...templates,
      FieldErrorTemplate: TrackedFieldErrorTemplate,
      ButtonTemplates: {
        ...INTERNAL_TEMPLATES.ButtonTemplates,
        ...templates?.ButtonTemplates,
      },
    }),
    [templates, useTableForArrayFields]
  );

  return (
    <ServerErrorsProvider
      store={store}
      fields={fields as RegistryFieldsType | undefined}
      templates={templates as Partial<RJSFTemplatesType> | undefined}
    >
      {view ? (
        <ServerErrorsSummary
          key={view.version}
          view={view}
          labels={serverErrorLabels}
        />
      ) : null}
      <DateEntriesProvider
        store={dates}
        tagName={formProps.tagName as ElementType | undefined}
        labels={dateEntryLabels}
        noValidate={formProps.noValidate}
      >
        <Form
          {...formProps}
          {...extraErrorProps}
          tagName={DateEntryForm}
          onSubmit={handleSubmit}
          onError={handleError}
          formContext={{
            ...formProps.formContext,
            useTableForArrayFields,
          }}
          widgets={memoizedWidgets}
          fields={memoizedFields}
          templates={memoizedTemplates}
          noHtml5Validate={formProps.noHtml5Validate ?? true}
          // Before hydration the browser submits the form itself, and its default,
          // GET, would put every field, passwords too, in the address.
          method={formProps.method ?? "post"}
        />
      </DateEntriesProvider>
    </ServerErrorsProvider>
  );
}
