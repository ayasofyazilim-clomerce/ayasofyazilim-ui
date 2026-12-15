import { Label } from "@ayasofyazilim-clomerce/ui/components/label";
import {
  RadioGroup,
  RadioGroupItem,
} from "@ayasofyazilim-clomerce/ui/components/radio-group";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import {
  ariaDescribedByIds,
  enumOptionSelectedValue,
  enumOptionValueDecoder,
  enumOptionValueEncoder,
  getOptionValueFormat,
  optionId,
  WidgetProps,
} from "@rjsf/utils";
import type { FocusEvent } from "react";

/**
 * A radio group for an enum (`ui:widget: "radio"`).
 *
 * The same behaviour as the `@rjsf/shadcn` widget it replaces, drawn with this
 * library's `RadioGroup`, so each radio takes the theme's field fill
 * (`--field`) and a gray page does not show through it.
 */
export const RadioWidget = (props: WidgetProps) => {
  const {
    id,
    options,
    value,
    required,
    disabled,
    readonly,
    onChange,
    onBlur,
    onFocus,
    className,
    rawErrors = [],
  } = props;
  const { enumOptions, enumDisabled, emptyValue } = options;
  const optionValueFormat = getOptionValueFormat(options);
  const inline = Boolean(options?.inline);
  const selectedValue = enumOptionSelectedValue(
    value,
    enumOptions,
    false,
    optionValueFormat,
    ""
  );

  return (
    <div className="mb-0">
      <RadioGroup
        value={selectedValue as string}
        required={required}
        disabled={disabled || readonly}
        onValueChange={(next: string) =>
          onChange(
            enumOptionValueDecoder(
              next,
              enumOptions,
              optionValueFormat,
              emptyValue
            )
          )
        }
        onBlur={({ target }: FocusEvent<HTMLDivElement>) =>
          onBlur(
            id,
            enumOptionValueDecoder(
              (target as unknown as HTMLInputElement)?.value,
              enumOptions,
              optionValueFormat,
              emptyValue
            )
          )
        }
        onFocus={({ target }: FocusEvent<HTMLDivElement>) =>
          onFocus(
            id,
            enumOptionValueDecoder(
              (target as unknown as HTMLInputElement)?.value,
              enumOptions,
              optionValueFormat,
              emptyValue
            )
          )
        }
        aria-invalid={rawErrors.length > 0 || undefined}
        aria-describedby={ariaDescribedByIds(id)}
        orientation={inline ? "horizontal" : "vertical"}
        className={cn("flex flex-wrap", { "flex-col": !inline }, className)}
      >
        {Array.isArray(enumOptions) &&
          enumOptions.map((option, index) => {
            const itemDisabled =
              Array.isArray(enumDisabled) && enumDisabled.includes(option.value);
            return (
              <div className="flex items-center gap-2" key={optionId(id, index)}>
                <RadioGroupItem
                  value={enumOptionValueEncoder(
                    option.value,
                    index,
                    optionValueFormat
                  )}
                  id={optionId(id, index)}
                  disabled={itemDisabled}
                />
                <Label className="leading-tight" htmlFor={optionId(id, index)}>
                  {option.label}
                </Label>
              </div>
            );
          })}
      </RadioGroup>
    </div>
  );
};
