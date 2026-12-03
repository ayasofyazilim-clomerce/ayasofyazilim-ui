"use client";

import {
  PhoneInput,
  PhoneInputLabels,
  PhoneInputProps,
} from "@ayasofyazilim-clomerce/ui/custom/phone-input";
import { WidgetProps } from "@rjsf/utils";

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
        props.labels ??
        (props.options?.labels as PhoneInputLabels | undefined)
      }
    />
  );
}
export const PhoneWithParseWidget = CustomPhoneFieldWithParse;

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
