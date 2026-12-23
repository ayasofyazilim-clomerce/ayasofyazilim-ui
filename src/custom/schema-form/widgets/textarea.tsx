import { Textarea } from "@ayasofyazilim-clomerce/ui/components/textarea";
import { KEEP_FOCUS_COLORS } from "@ayasofyazilim-clomerce/ui/lib/field-aria.internal";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import { ariaDescribedByIds, type WidgetProps } from "@rjsf/utils";

/**
 * Multi-line text (`ui:widget: "textarea"`).
 *
 * The `@rjsf/shadcn` widget on this library's `Textarea`: the stock one has no
 * way to say that the field is invalid. The markup, row count and sizing are
 * the stock widget's.
 */
export const TextareaWidget = ({
  id,
  htmlName,
  placeholder,
  value,
  required,
  disabled,
  readonly,
  autofocus,
  onChange,
  onBlur,
  onFocus,
  options,
  className,
  rawErrors = [],
}: WidgetProps) => (
  <div className="flex p-0.5">
    <Textarea
      id={id}
      name={htmlName || id}
      placeholder={placeholder}
      disabled={disabled}
      readOnly={readonly}
      value={value ?? ""}
      required={required}
      autoFocus={autofocus}
      rows={options.rows || 5}
      onChange={({ target }) =>
        onChange(target.value === "" ? options.emptyValue : target.value)
      }
      onBlur={({ target }) => onBlur(id, target.value)}
      onFocus={({ target }) => onFocus(id, target.value)}
      aria-invalid={rawErrors.length > 0 || undefined}
      aria-describedby={ariaDescribedByIds(id)}
      className={cn(
        "field-sizing-fixed aria-invalid:border-input",
        KEEP_FOCUS_COLORS,
        className
      )}
    />
  </div>
);
