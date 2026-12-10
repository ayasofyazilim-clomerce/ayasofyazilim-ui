/**
 * SchemaForm for React Native: the shared core
 * (@ayasofyazilim-clomerce/schema-form-core, the same behaviour as the web
 * SchemaForm) rendered with the native theme.
 */
import {
  useSchemaForm,
  type SchemaFormCoreProps,
} from "@ayasofyazilim-clomerce/schema-form-core";
import type { FormProps } from "@rjsf/core";
import type { RegistryFieldsType, RegistryWidgetsType, TemplatesType } from "@rjsf/utils";
import { useRef, type ReactNode, type Ref, type RefObject } from "react";
import { NativeForm, templates as nativeTemplates, widgets as nativeWidgets } from "./theme";

export { NativeForm, nativeTemplates, nativeWidgets };
export type { NativeFormContext } from "./theme";

/** The part of RJSF's Form instance a native app uses: submit and the form state. */
export interface NativeSchemaFormHandle {
  onSubmit: (event: unknown) => void;
  reset: () => void;
  validateForm: () => boolean;
  setFieldValue: (path: string | (string | number)[], value: unknown) => void;
}

export type NativeSchemaFormProps<T = unknown> = SchemaFormCoreProps<T> & {
  /** Receives the Form instance; call `onSubmit(standInSubmitEvent())` to submit from your own button. */
  formRef?: RefObject<NativeSchemaFormHandle | null>;
  /** Widgets by name, merged over the native ones. */
  widgets?: RegistryWidgetsType;
  /** Templates merged over the native ones. */
  templates?: Partial<TemplatesType>;
  fields?: RegistryFieldsType;
  /**
   * Arrays of objects as a table: a header row of property titles, one row per
   * item, one cell per property (with its errors), scrolling sideways when wide.
   * Off (the default), arrays are cards. The web SchemaForm's prop of the same name.
   */
  useTableForArrayFields?: boolean;
};

/** What RJSF's Form.onSubmit needs from an event when there is no <form>. */
export function standInSubmitEvent() {
  const event: Record<string, unknown> = {
    preventDefault() {},
    persist() {},
    stopPropagation() {},
  };
  event.target = event;
  event.currentTarget = event;
  return event;
}

export function NativeSchemaForm<T = unknown>(props: NativeSchemaFormProps<T>) {
  const {
    formRef: outerRef,
    widgets,
    templates,
    fields,
    useTableForArrayFields,
    ...coreProps
  } = props;
  const innerRef = useRef<NativeSchemaFormHandle | null>(null);
  const ref = outerRef ?? innerRef;
  const formProps = useSchemaForm<T>(coreProps);
  // withTheme types the Form for any form data; this form is typed by T.
  const Form = NativeForm as unknown as (
    props: Omit<FormProps<T>, "ref"> & { ref?: Ref<NativeSchemaFormHandle | null> }
  ) => ReactNode;
  return (
    <Form
      {...formProps}
      ref={ref}
      // withTheme merges these over the native theme (ButtonTemplates too)
      widgets={widgets}
      templates={templates}
      fields={fields}
      formContext={{
        ...formProps.formContext,
        useTableForArrayFields,
        submit: () => ref.current?.onSubmit(standInSubmitEvent()),
      }}
    />
  );
}
