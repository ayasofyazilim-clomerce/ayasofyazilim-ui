import { ariaDescribedByIds, WidgetProps } from "@rjsf/utils";
import {
  PasswordInput,
  PasswordInputLabels,
} from "@ayasofyazilim-clomerce/ui/custom/password-input";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";

/**
 * Password input with a show / hide toggle and an optional generator
 * (`ui:showGenerator`, `ui:passwordLength`). The buttons' text comes from
 * `ui:options.labels` (`show`, `hide`, `generate`), English by default.
 *
 * Controlled by the form value; a cleared input reports the field's
 * emptyValue. `ui:autocomplete` works from `ui:options` and global options as
 * well as from the top-level key.
 */
export const PasswordInputWidget = (props: WidgetProps) => {
  const {
    uiSchema,
    id,
    htmlName,
    options,
    onChange,
    onBlur,
    onFocus,
    value,
    disabled,
    readonly,
    autofocus,
    placeholder,
    rawErrors = [],
  } = props;

  const required = uiSchema?.["ui:required"] || props.required;

  return (
    <PasswordInput
      id={id}
      data-testid={id}
      name={htmlName || id}
      className={cn({ "border-destructive": rawErrors.length > 0 })}
      required={required}
      placeholder={placeholder}
      autoFocus={autofocus}
      value={typeof value === "string" ? value : ""}
      onChange={(event) =>
        onChange(
          event.target.value === "" ? options.emptyValue : event.target.value
        )
      }
      onBlur={(event) => onBlur(id, event.target.value)}
      onFocus={(event) => onFocus(id, event.target.value)}
      readOnly={readonly}
      disabled={disabled}
      aria-invalid={rawErrors.length > 0 || undefined}
      aria-describedby={ariaDescribedByIds(id)}
      autoComplete={
        (options.autocomplete as string | undefined) ??
        uiSchema?.["ui:autocomplete"]
      }
      showGenerator={uiSchema?.["ui:showGenerator"]}
      passwordLength={uiSchema?.["ui:passwordLength"] || 10}
      labels={options.labels as PasswordInputLabels | undefined}
    />
  );
};
