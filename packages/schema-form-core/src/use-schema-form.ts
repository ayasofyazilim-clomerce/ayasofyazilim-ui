import { customizeValidator } from "@rjsf/validator-ajv8";
import type { FormProps, IChangeEvent } from "@rjsf/core";
import {
  deepEquals,
  type ErrorSchema,
  type Experimental_DefaultFormStateBehavior,
  type FormValidation,
  type RJSFValidationError,
  type UiSchema as RJSFUiSchema,
} from "@rjsf/utils";
import type { FormEvent } from "react";
import { useCallback, useMemo, useRef, useState } from "react";
import type { SchemaFormCoreProps } from "./types";
import {
  applyFieldDependencies,
  applyRuntimeRequirements,
  cleanFormDataForSubmit,
  cleanHiddenFieldsFromFormData,
  createRuntimeValidator,
  getActiveRuntimeRequirements,
  isValueEmpty,
} from "./schema-dependency";
import {
  createSchemaWithFilters,
  removeFieldsfromGenericSchema,
} from "./schemas";
import { applyErrorMessages, dropOtherBranchErrors } from "./validation-messages";

// RJSF 6.9+ starts a required boolean with no default as `false`, which lets a
// required "I agree" submit unanswered. SchemaForm keeps the earlier behaviour
// (left unset); a caller can still pass requiredBooleanDefault: "populateFalse".
export const DEFAULT_FORM_STATE_BEHAVIOR: Experimental_DefaultFormStateBehavior =
  {
    requiredBooleanDefault: "skip",
  };

/**
 * RJSF's ajv8 validator with its default options - the same as the package's
 * default export. Built from the named `customizeValidator` because a default
 * import does not survive the CommonJS build: tsup's interop hands back the
 * whole module object, and validation then fails with "validateFormData is
 * not a function" (seen in a React Native test run).
 */
export const defaultValidator = customizeValidator();

/**
 * The keys SchemaForm used to strip from every schema before 0.5.0. Pass as
 * `stripSchemaKeys` to keep that behaviour, e.g. for ABP-generated schemas whose
 * `additionalProperties: false` would reject the extra keys of a detail DTO
 * used as formData, and whose `extraProperties` would render as a field.
 */
export const LEGACY_STRIP_SCHEMA_KEYS: readonly string[] = [
  "extraProperties",
  "additionalProperties",
];

/**
 * The props for an RJSF `Form`, without the registry (`widgets`, `templates`,
 * `fields`), which each platform supplies.
 */
export type SchemaFormCoreFormProps<T = unknown> = Omit<
  FormProps<T>,
  "widgets" | "templates" | "fields"
>;

/**
 * SchemaForm's behaviour on top of RJSF, for any platform: spread the result
 * on a themed RJSF `Form` and add the platform's registry.
 *
 * - `formData` is a seed: the user's edits survive unrelated prop changes;
 *   the form resets only when the seed changes by value.
 * - `stripSchemaKeys`, `filter`, `fieldDependencies` and
 *   `runtimeDependencyConfig` shape the schema, the validation and the
 *   submitted data.
 * - `transformErrors` first drops format / minLength / pattern errors on empty
 *   values and the errors of `dependencies` branches the value did not take,
 *   puts in the `errorMessages` texts, then calls the caller's.
 * - Defaults: RJSF's ajv8 validator, `showErrorList: false`,
 *   `requiredBooleanDefault: "skip"`.
 */
export function useSchemaForm<T = unknown>(
  props: SchemaFormCoreProps<T>
): SchemaFormCoreFormProps<T> {
  const {
    validator: customValidator,
    schema: originalSchema,
    filter,
    formData,
    transformErrors: userTransformErrors,
    runtimeDependencyConfig,
    fieldDependencies,
    onSubmit: userOnSubmit,
    onChange: userOnChange,
    customValidate: userCustomValidate,
    experimental_defaultFormStateBehavior,
    stripSchemaKeys,
    errorMessages,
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

  // RJSF's own ajv8 validator. The old default added `removeAdditional: true`,
  // which only acts on `additionalProperties: false` - a keyword SchemaForm
  // used to strip first - so it never did anything and is gone.
  const validatorToUse = customValidator ?? defaultValidator;

  // Callers pass the keys as an inline array; key the memo on its content.
  const stripKey = stripSchemaKeys ? JSON.stringify(stripSchemaKeys) : "";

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
    return stripKey
      ? removeFieldsfromGenericSchema(schema, JSON.parse(stripKey) as string[])
      : schema;
  }, [
    originalSchema,
    stripKey,
    filter,
    runtimeDependencyConfig,
    runtimeActiveKey,
    fieldDependencies,
  ]);

  // transformErrors reads the schema the validator used, to tell which
  // `dependencies` branch each error comes from.
  const processedSchemaRef = useRef(processedSchema);
  processedSchemaRef.current = processedSchema;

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

      filteredErrors = dropOtherBranchErrors(
        filteredErrors,
        processedSchemaRef.current,
        liveFormDataRef.current
      );
      filteredErrors = applyErrorMessages(filteredErrors, errorMessages);

      if (userTransformErrors) {
        filteredErrors = userTransformErrors(filteredErrors, uiSchema);
      }

      return filteredErrors;
    },
    [userTransformErrors, errorMessages]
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
      event: FormEvent<HTMLFormElement>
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

  return {
    ...restProps,
    // SchemaForm accepts an untyped UiSchema too; RJSF types it as UiSchema<T>.
    uiSchema: restProps.uiSchema as RJSFUiSchema<T> | undefined,
    customValidate:
      runtimeDependencyConfig || userCustomValidate
        ? combinedCustomValidate
        : undefined,
    experimental_defaultFormStateBehavior: defaultFormStateBehavior,
    // SchemaForm accepts a Partial<T> seed; RJSF types formData as T.
    formData: (formData === undefined ? undefined : liveFormData) as
      | T
      | undefined,
    onChange: handleChange,
    onSubmit: handleSubmit,
    schema: processedSchema,
    transformErrors,
    validator: validatorToUse,
    showErrorList: restProps.showErrorList ?? false,
  };
}
