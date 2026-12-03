import { EmailInput } from "@ayasofyazilim-clomerce/ui/custom/email-input";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import { ariaDescribedByIds, WidgetProps } from "@rjsf/utils";

/**
 * Email input with domain suggestions (`ui:baseList`).
 *
 * Controlled by the form value, so a new seed, a reset or setFieldValue shows
 * up; a cleared input reports the field's emptyValue, so a required email that
 * was cleared fails validation instead of submitting "".
 */
export const EmailInputWidget = (props: WidgetProps) => {
  const {
    id,
    htmlName,
    uiSchema,
    options,
    onChange,
    onBlur,
    onFocus,
    value,
    disabled,
    readonly,
    required,
    autofocus,
    placeholder,
    rawErrors = [],
  } = props;

  return (
    <EmailInput
      id={id}
      name={htmlName || id}
      disabled={disabled}
      readOnly={readonly}
      required={required}
      autoFocus={autofocus}
      autoComplete={options.autocomplete as string | undefined}
      value={typeof value === "string" ? value : ""}
      onValueChange={(val) => onChange(val === "" ? options.emptyValue : val)}
      onBlur={(event) => onBlur(id, event.target.value)}
      onFocus={(event) => onFocus(id, event.target.value)}
      placeholder={placeholder || "Try typing 'john@gmail.com'"}
      aria-invalid={rawErrors.length > 0 || undefined}
      aria-describedby={ariaDescribedByIds(id)}
      className={cn("w-full", {
        "border-destructive": rawErrors.length > 0,
      })}
      suggestions={uiSchema?.["ui:baseList"] ?? []}
    />
  );
};
