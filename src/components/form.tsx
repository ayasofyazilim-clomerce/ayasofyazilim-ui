"use client";

import * as React from "react";
import * as LabelPrimitive from "@radix-ui/react-label";
import { Slot } from "@radix-ui/react-slot";
import {
  Controller,
  FormProvider,
  useFormContext,
  useFormState,
  type ControllerProps,
  type FieldPath,
  type FieldValues,
} from "react-hook-form";
export {
  Controller,
  ErrorMessage,
  FieldArray,
  FormProvider,
  FormState,
  FormStateSubscribe,
  Watch,
  appendErrors,
  createFormControl,
  get,
  set,
  useController,
  useFieldArray,
  useForm,
  useFormContext,
  useFormState,
  useWatch,
} from "react-hook-form";
export type {
  ArrayPath,
  BatchFieldArrayUpdate,
  BrowserNativeObject,
  ChangeHandler,
  Control,
  ControllerFieldState,
  ControllerProps,
  ControllerRenderProps,
  CriteriaMode,
  CustomElement,
  DeepMap,
  DeepPartial,
  DeepPartialSkipArrayKey,
  DeepRequired,
  DefaultValues,
  DelayCallback,
  EmptyObject,
  ErrorMessageProps,
  ErrorNamespacePath,
  ErrorOption,
  EventType,
  ExtractObjects,
  Field,
  FieldArrayMethodProps,
  FieldArrayPath,
  FieldArrayPathByValue,
  FieldArrayPathValue,
  FieldArrayProps,
  FieldArrayWithId,
  FieldElement,
  FieldError,
  FieldErrors,
  FieldErrorsImpl,
  FieldName,
  FieldNamesMarkedBoolean,
  FieldPath,
  FieldPathByValue,
  FieldPathError,
  FieldPathValue,
  FieldPathValues,
  FieldRefs,
  FieldValue,
  FieldValues,
  FormProps,
  FormProviderProps,
  FormStateProps,
  FormStateProxy,
  FormStateSubjectRef,
  FormStateSubscribeProps,
  FormSubmitHandler,
  FormValidateResult,
  FromSubscribe,
  GetErrorsResult,
  GetIsDirty,
  GetValuesConfig,
  GlobalError,
  InputValidationRules,
  InternalFieldErrors,
  InternalFieldName,
  InternalNameSet,
  IsAny,
  IsEqual,
  IsFlatObject,
  IsNever,
  KeepStateOptions,
  LiteralUnion,
  MaxType,
  Merge,
  Message,
  MinType,
  Mode,
  MultipleFieldErrors,
  Names,
  NativeFieldValue,
  NestedValue,
  NonUndefined,
  Noop,
  OpaqueType,
  OpaqueTypes,
  Path,
  PathString,
  PathValue,
  Primitive,
  ReadFormState,
  Ref,
  RefCallBack,
  RegisterOptions,
  ResetFieldConfig,
  Resolver,
  ResolverError,
  ResolverOptions,
  ResolverResult,
  ResolverSuccess,
  SetFieldValue,
  SetFocusOptions,
  SetValueConfig,
  Subjects,
  SubmitErrorHandler,
  SubmitHandler,
  TriggerConfig,
  UseControllerProps,
  UseControllerReturn,
  UseFieldArrayAppend,
  UseFieldArrayInsert,
  UseFieldArrayMove,
  UseFieldArrayPrepend,
  UseFieldArrayProps,
  UseFieldArrayRemove,
  UseFieldArrayReplace,
  UseFieldArrayReturn,
  UseFieldArraySwap,
  UseFieldArrayUpdate,
  UseFormClearErrors,
  UseFormGetErrors,
  UseFormGetFieldState,
  UseFormGetValues,
  UseFormHandleSubmit,
  UseFormProps,
  UseFormRegister,
  UseFormRegisterReturn,
  UseFormReset,
  UseFormResetDefaultValues,
  UseFormResetField,
  UseFormReturn,
  UseFormSetError,
  UseFormSetFocus,
  UseFormSetValue,
  UseFormSetValues,
  UseFormStateProps,
  UseFormStateReturn,
  UseFormSubscribe,
  UseFormTrigger,
  UseFormUnregister,
  UseFormWatch,
  UseWatchProps,
  Validate,
  ValidateForm,
  ValidateFormEventType,
  ValidateResult,
  ValidationMode,
  ValidationModeFlags,
  ValidationRule,
  ValidationValue,
  ValidationValueMessage,
  WatchDefaultValue,
  WatchInternal,
  WatchName,
  WatchObserver,
  WatchProps,
  WatchRenderValue,
  WatchValue,
} from "react-hook-form";

import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import { Label } from "@ayasofyazilim-clomerce/ui/components/label";

const Form = FormProvider;

type FormFieldContextValue<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
> = {
  name: TName;
};

const FormFieldContext = React.createContext<FormFieldContextValue>(
  {} as FormFieldContextValue
);

const FormField = <
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
>({
  ...props
}: ControllerProps<TFieldValues, TName>) => {
  return (
    <FormFieldContext.Provider value={{ name: props.name }}>
      <Controller {...props} />
    </FormFieldContext.Provider>
  );
};

const useFormField = () => {
  const fieldContext = React.useContext(FormFieldContext);
  const itemContext = React.useContext(FormItemContext);
  const { getFieldState } = useFormContext();
  const formState = useFormState({ name: fieldContext.name });
  const fieldState = getFieldState(fieldContext.name, formState);

  if (!fieldContext) {
    throw new Error("useFormField should be used within <FormField>");
  }

  const { id } = itemContext;

  return {
    id,
    name: fieldContext.name,
    formItemId: `${id}-form-item`,
    formDescriptionId: `${id}-form-item-description`,
    formMessageId: `${id}-form-item-message`,
    ...fieldState,
  };
};

type FormItemContextValue = {
  id: string;
};

const FormItemContext = React.createContext<FormItemContextValue>(
  {} as FormItemContextValue
);

function FormItem({ className, ...props }: React.ComponentProps<"div">) {
  const id = React.useId();

  return (
    <FormItemContext.Provider value={{ id }}>
      <div
        data-slot="form-item"
        className={cn("grid gap-2", className)}
        {...props}
      />
    </FormItemContext.Provider>
  );
}

function FormLabel({
  className,
  ...props
}: React.ComponentProps<typeof LabelPrimitive.Root>) {
  const { error, formItemId } = useFormField();

  return (
    <Label
      data-slot="form-label"
      data-error={!!error}
      className={cn("data-[error=true]:text-destructive", className)}
      htmlFor={formItemId}
      {...props}
    />
  );
}

function FormControl({ ...props }: React.ComponentProps<typeof Slot>) {
  const { error, formItemId, formDescriptionId, formMessageId } =
    useFormField();

  return (
    <Slot
      data-slot="form-control"
      id={formItemId}
      aria-describedby={
        !error
          ? `${formDescriptionId}`
          : `${formDescriptionId} ${formMessageId}`
      }
      aria-invalid={!!error}
      {...props}
    />
  );
}

function FormDescription({ className, ...props }: React.ComponentProps<"p">) {
  const { formDescriptionId } = useFormField();

  return (
    <p
      data-slot="form-description"
      id={formDescriptionId}
      className={cn("text-muted-foreground text-sm", className)}
      {...props}
    />
  );
}

function FormMessage({ className, ...props }: React.ComponentProps<"p">) {
  const { error, formMessageId } = useFormField();
  const body = error ? String(error?.message ?? "") : props.children;

  if (!body) {
    return null;
  }

  return (
    <p
      data-slot="form-message"
      id={formMessageId}
      className={cn("text-destructive text-sm", className)}
      {...props}
    >
      {body}
    </p>
  );
}

export {
  useFormField,
  Form,
  FormItem,
  FormLabel,
  FormControl,
  FormDescription,
  FormMessage,
  FormField,
};
