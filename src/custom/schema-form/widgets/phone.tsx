"use client";

import {
  PhoneInput,
  PhoneInputLabels,
  PhoneInputProps,
  PhoneInputValues,
} from "@ayasofyazilim-clomerce/ui/custom/phone-input";
import { WidgetProps } from "@rjsf/utils";

/**
 * PhoneInput for use outside a form's widget registry: `onChange` gets
 * `{ value, parsed }`. As an RJSF widget use `PhoneWithParseWidget`, which
 * stores only the number.
 */
export function CustomPhoneFieldWithParse<T>(
  props: Partial<Omit<WidgetProps<T>, "onChange" | "id">> &
    Omit<PhoneInputProps, "required" | "defaultValue" | "id">
) {
  const required = props.required || props.uiSchema?.["ui:required"];
  return (
    <PhoneInput
      {...props}
      id={props.id || ""}
      disabled={props.disabled || props.readonly}
      required={required}
      defaultValue={undefined}
      labels={
        props.labels ?? (props.options?.labels as PhoneInputLabels | undefined)
      }
    />
  );
}

/**
 * The `phone-with-parse` widget: stores the number as a string, like
 * `phone`, and hands the parsed number (libphonenumber's PhoneNumber, or
 * undefined) to `ui:options.onParsedChange`. A cleared number reports the
 * field's emptyValue.
 */
export const PhoneWithParseWidget = function PhoneWithParseWidget(
  props: WidgetProps & { defaultCountry?: string }
) {
  const { onChange, options, uiSchema } = props;
  const required = uiSchema?.["ui:required"] || props.required;
  const onParsedChange = options.onParsedChange as
    | ((parsed: PhoneInputValues["parsed"]) => void)
    | undefined;
  return (
    <PhoneInput
      id={props.id}
      name={props.htmlName || props.name}
      placeholder={props.placeholder}
      value={typeof props.value === "string" ? props.value : undefined}
      defaultCountry={props.defaultCountry}
      className={props.className}
      disabled={props.disabled || props.readonly}
      required={required}
      labels={options.labels as PhoneInputLabels | undefined}
      onChange={(values) => {
        onChange(values.value || options.emptyValue);
        onParsedChange?.(values.parsed);
      }}
    />
  );
};

export const PhoneWithValueWidget = function CustomPhoneFieldWithValue(
  props: WidgetProps & { defaultCountry?: string }
) {
  const { onChange, uiSchema } = props;
  const required = uiSchema?.["ui:required"] || props.required;
  return (
    <PhoneInput
      {...props}
      disabled={props.disabled || props.readonly}
      required={required}
      defaultValue={undefined}
      labels={props.options?.labels as PhoneInputLabels | undefined}
      onChange={(values) => {
        onChange(values.value);
      }}
    />
  );
};
