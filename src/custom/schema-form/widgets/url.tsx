import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@ayasofyazilim-clomerce/ui/components/input-group";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import { ariaDescribedByIds, WidgetProps } from "@rjsf/utils";

/**
 * URL input with a prefix addon.
 *
 * The addon text is `ui:options.prefix`, falling back to `ui:placeholder` (the
 * key this widget has always used for it). The input's own placeholder is
 * `ui:options.inputPlaceholder`, default "example.com".
 *
 * Controlled by the form value; a cleared input reports the field's
 * emptyValue.
 */
export const URLInputWidget = (props: WidgetProps) => {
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
  const prefix = (options.prefix as string | undefined) ?? placeholder;

  return (
    <InputGroup>
      <InputGroupInput
        placeholder={
          (options.inputPlaceholder as string | undefined) ?? "example.com"
        }
        id={id}
        data-testid={id}
        name={htmlName || id}
        type={(options.inputType as string | undefined) ?? "text"}
        className={cn(prefix && "pl-1!", {
          "border-destructive": rawErrors.length > 0,
        })}
        required={required}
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
        onKeyDown={(e) => {
          if (e.key === "Enter") e.preventDefault();
        }}
      />
      {prefix ? (
        <InputGroupAddon>
          <InputGroupText>{prefix}</InputGroupText>
        </InputGroupAddon>
      ) : null}
    </InputGroup>
  );
};
