import { Checkbox } from "@ayasofyazilim-clomerce/ui/components/checkbox";
import { Label } from "@ayasofyazilim-clomerce/ui/components/label";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import {
  ariaDescribedByIds,
  enumOptionsDeselectValue,
  enumOptionsIsSelected,
  enumOptionsSelectValue,
  enumOptionValueDecoder,
  getOptionValueFormat,
  optionId,
  WidgetProps,
} from "@rjsf/utils";
import type { FocusEvent } from "react";

/**
 * A group of checkboxes for an array of enums (`ui:widget: "checkboxes"`).
 *
 * The same behaviour as the `@rjsf/shadcn` widget it replaces, drawn with this
 * library's `Checkbox`, so each box takes the theme's field fill (`--field`)
 * and a gray page does not show through it.
 */
export const CheckboxesWidget = (props: WidgetProps) => {
  const {
    id,
    htmlName,
    disabled,
    options,
    value,
    autofocus,
    readonly,
    required,
    onChange,
    onBlur,
    onFocus,
    className,
    rawErrors = [],
  } = props;
  const { enumOptions, enumDisabled, inline, emptyValue } = options;
  const optionValueFormat = getOptionValueFormat(options);
  const checkedValues = Array.isArray(value) ? value : [value];

  const valueOf = ({ target }: FocusEvent<HTMLButtonElement>) =>
    enumOptionValueDecoder(
      (target as unknown as HTMLInputElement)?.value,
      enumOptions,
      optionValueFormat,
      emptyValue
    );

  return (
    <div
      className={cn({
        "flex flex-col gap-2": !inline,
        "flex flex-row flex-wrap gap-4": inline,
      })}
    >
      {Array.isArray(enumOptions) &&
        enumOptions.map((option, index) => {
          const itemDisabled =
            Array.isArray(enumDisabled) && enumDisabled.includes(option.value);
          const optionKey = optionId(id, index);
          return (
            <div className="flex items-center gap-2" key={optionKey}>
              <Checkbox
                id={optionKey}
                name={htmlName || id}
                required={required}
                disabled={disabled || itemDisabled || readonly}
                checked={enumOptionsIsSelected(option.value, checkedValues)}
                onCheckedChange={(state) =>
                  onChange(
                    state
                      ? enumOptionsSelectValue(index, checkedValues, enumOptions)
                      : enumOptionsDeselectValue(
                          index,
                          checkedValues,
                          enumOptions
                        )
                  )
                }
                className={className}
                autoFocus={autofocus && index === 0}
                onBlur={(event) => onBlur(id, valueOf(event))}
                onFocus={(event) => onFocus(id, valueOf(event))}
                aria-invalid={rawErrors.length > 0 || undefined}
                aria-describedby={ariaDescribedByIds(id)}
              />
              <Label className="leading-tight" htmlFor={optionKey}>
                {option.label}
              </Label>
            </div>
          );
        })}
    </div>
  );
};
