"use client";

import { Form } from "@rjsf/shadcn";
import { customizeValidator } from "@rjsf/validator-ajv8";
import type { FormProps, IChangeEvent } from "@rjsf/core";
import type {
  ErrorSchema,
  Experimental_DefaultFormStateBehavior,
  RJSFValidationError,
  FormValidation,
  UiSchema as RJSFUiSchema,
} from "@rjsf/utils";
import { deepEquals } from "@rjsf/utils";
import { useCallback, useMemo, useRef, useState } from "react";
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
  createSchemaWithFilters,
  removeFieldsfromGenericSchema,
  isValueEmpty,
  cleanFormDataForSubmit,
  cleanHiddenFieldsFromFormData,
  createRuntimeValidator,
  applyRuntimeRequirements,
  getActiveRuntimeRequirements,
  applyFieldDependencies,
} from "./utils";
import {
  CheckboxWidget,
  DateTimeWidget,
  DateWidget,
  EmailInputWidget,
  PasswordInputWidget,
  PhoneWithParseWidget,
  PhoneWithValueWidget,
  SelectWidget,
  SwitchWidget,
  URLInputWidget,
} from "./widgets";

export * from "./custom";
export * from "./types";
export * from "./utils";
export * from "./widgets";

const INTERNAL_WIDGETS = {
  switch: SwitchWidget,
  checkbox: CheckboxWidget,
  date: DateWidget,
  "date-time": DateTimeWidget,
  email: EmailInputWidget,
  password: PasswordInputWidget,
  phone: PhoneWithValueWidget,
  "phone-with-parse": PhoneWithParseWidget,
  select: SelectWidget,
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

// RJSF 6.9+ starts a required boolean with no default as `false`, which lets a
// required "I agree" submit unanswered. SchemaForm keeps the earlier behaviour
// (left unset); a caller can still pass requiredBooleanDefault: "populateFalse".
const DEFAULT_FORM_STATE_BEHAVIOR: Experimental_DefaultFormStateBehavior = {
  requiredBooleanDefault: "skip",
};

const FIELDS_TO_REMOVE = ["extraProperties", "additionalProperties"];

export function SchemaForm<T = unknown>(props: SchemaFormProps<T>) {
  const {
    validator: customValidator,
    schema: originalSchema,
    widgets,
    fields,
    templates,
    filter,
    useTableForArrayFields = false,
    formData,
    transformErrors: userTransformErrors,
    runtimeDependencyConfig,
    fieldDependencies,
    onSubmit: userOnSubmit,
    onChange: userOnChange,
    customValidate: userCustomValidate,
    experimental_defaultFormStateBehavior,
    ...restProps
  } = props;

  // transformErrors below has to ask "is this field empty right now?". The
  // formData prop cannot answer that: it is the initial seed and never changes
  // as the user types, so a field seeded "" read as empty forever and its
  // minLength/format/pattern errors were suppressed for the life of the form -
  // a required field seeded "" submitted blank with nothing reported.
  // RJSF hands the live value to onChange, so mirror it into a ref and reset
  // that ref only when the prop genuinely changes (a new row, a reset). The
  // comparison must be deep: callers pass formData as an inline literal, so it
  // is a new object on every parent render and identity would clobber edits.
  //
  // The same rule decides what RJSF is given. RJSF re-reads `formData` from
  // props whenever ANY prop changes, so passing the seed straight through threw
  // the user's edits away on an unrelated change - `disabled={isPending}`
  // flipping on submit left a failed save showing the old values. A seeded
  // form therefore gets the live value, reset only when the seed changes.
  // An unseeded form stays uncontrolled, which RJSF already handles.
  const liveFormDataRef = useRef(formData);
  const lastFormDataPropRef = useRef(formData);
  const [liveFormData, setLiveFormData] = useState(formData);
  if (!deepEquals(lastFormDataPropRef.current, formData)) {
    lastFormDataPropRef.current = formData;
    liveFormDataRef.current = formData;
    setLiveFormData(formData);
  }

  const handleChange = useCallback(
    (data: IChangeEvent<T>, id?: string) => {
      liveFormDataRef.current = data.formData;
      setLiveFormData(data.formData);
      userOnChange?.(data, id);
    },
    [userOnChange]
  );

  const validatorToUse = useMemo(() => {
    if (customValidator) return customValidator;

    return customizeValidator({
      ajvOptionsOverrides: {
        removeAdditional: true,
      },
    });
  }, [customValidator]);

  // Which runtimeDependencyConfig objects are "active" (enough triggers filled)
  // follows the LIVE value: the formData prop is only the seed, so reading it
  // never noticed the user filling triggers in, and an unseeded form never
  // relaxed the schema at all. Only the flags go into the schema memo, so the
  // schema is rebuilt when one flips, not on every keystroke.
  const runtimeActiveKey = runtimeDependencyConfig
    ? JSON.stringify(
        getActiveRuntimeRequirements(
          liveFormData as Record<string, unknown> | undefined,
          runtimeDependencyConfig
        )
      )
    : "";

  const processedSchema = useMemo(() => {
    let schema = originalSchema;

    if (fieldDependencies) {
      schema = applyFieldDependencies(schema, fieldDependencies);
    }

    if (runtimeDependencyConfig) {
      schema = applyRuntimeRequirements(
        schema,
        runtimeDependencyConfig,
        JSON.parse(runtimeActiveKey) as Record<string, boolean>
      );
    }

    if (filter) {
      schema = createSchemaWithFilters({
        filter,
        schema,
      });
    }
    return removeFieldsfromGenericSchema(schema, FIELDS_TO_REMOVE);
  }, [
    originalSchema,
    filter,
    runtimeDependencyConfig,
    runtimeActiveKey,
    fieldDependencies,
  ]);

  const transformErrors = useCallback(
    (
      errors: RJSFValidationError[],
      uiSchema?: RJSFUiSchema<T>
    ): RJSFValidationError[] => {
      const errorsToFilterWhenEmpty = ["format", "minLength", "pattern"];

      let filteredErrors = errors.filter((error) => {
        if (!error.name || !errorsToFilterWhenEmpty.includes(error.name))
          return true;

        const path = (error.property || "")
          .replace(/^\./, "")
          .split(".")
          .filter(Boolean);

        const liveFormData = liveFormDataRef.current;
        if (path.length === 0 || !liveFormData) return true;

        let value: unknown = liveFormData;
        for (const key of path) {
          if (value && typeof value === "object" && key in value) {
            value = (value as Record<string, unknown>)[key];
          } else {
            return true;
          }
        }

        return !isValueEmpty(value);
      });

      if (userTransformErrors) {
        filteredErrors = userTransformErrors(filteredErrors, uiSchema);
      }

      return filteredErrors;
    },
    [userTransformErrors]
  );

  const combinedCustomValidate = useCallback(
    (
      formDataToValidate: T | undefined,
      errors: FormValidation<T>,
      uiSchema?: RJSFUiSchema<T>,
      errorSchema?: ErrorSchema<T>
    ): FormValidation<T> => {
      let validationErrors = errors;

      if (runtimeDependencyConfig) {
        const runtimeValidator = createRuntimeValidator(
          runtimeDependencyConfig
        );
        validationErrors = runtimeValidator(
          formDataToValidate as Record<string, unknown>,
          validationErrors as FormValidation<Record<string, unknown>>
        ) as FormValidation<T>;
      }

      if (userCustomValidate) {
        validationErrors = userCustomValidate(
          formDataToValidate,
          validationErrors,
          uiSchema,
          errorSchema
        );
      }

      return validationErrors;
    },
    [runtimeDependencyConfig, userCustomValidate]
  );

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

  const defaultFormStateBehavior = useMemo(
    () => ({
      ...DEFAULT_FORM_STATE_BEHAVIOR,
      ...experimental_defaultFormStateBehavior,
    }),
    [experimental_defaultFormStateBehavior]
  );

  const handleSubmit = useCallback(
    (
      data: Parameters<NonNullable<typeof userOnSubmit>>[0],
      event: React.FormEvent<HTMLFormElement>
    ) => {
      if (!userOnSubmit) return;

      let submitData = data;
      let cleanedFormData = data.formData as T;

      if (fieldDependencies && cleanedFormData) {
        cleanedFormData = cleanHiddenFieldsFromFormData(
          cleanedFormData as Record<string, unknown>,
          fieldDependencies
        ) as T;
      }

      if (runtimeDependencyConfig && cleanedFormData) {
        cleanedFormData = cleanFormDataForSubmit(
          cleanedFormData as Record<string, unknown>,
          runtimeDependencyConfig
        ) as T;
      }

      if (fieldDependencies || runtimeDependencyConfig) {
        submitData = { ...data, formData: cleanedFormData };
      }

      userOnSubmit(submitData, event);
    },
    [userOnSubmit, runtimeDependencyConfig, fieldDependencies]
  );

  return (
    <Form
      {...restProps}
      customValidate={
        runtimeDependencyConfig || userCustomValidate
          ? combinedCustomValidate
          : undefined
      }
      experimental_defaultFormStateBehavior={defaultFormStateBehavior}
      formContext={{
        ...restProps.formContext,
        useTableForArrayFields,
      }}
      formData={formData === undefined ? undefined : liveFormData}
      onChange={handleChange}
      onSubmit={handleSubmit}
      schema={processedSchema}
      transformErrors={transformErrors}
      validator={validatorToUse}
      widgets={memoizedWidgets}
      fields={memoizedFields}
      templates={memoizedTemplates}
      noHtml5Validate={restProps.noHtml5Validate ?? true}
      showErrorList={restProps.showErrorList ?? false}
    />
  );
}
