import { Textarea } from "@ayasofyazilim-clomerce/ui/components/textarea";
import { ariaDescribedByIds, WidgetProps } from "@rjsf/utils";
import type { ChangeEvent, FocusEvent } from "react";

/**
 * Multi-line text (`ui:widget: "textarea"`).
 *
 * The same behaviour as the `@rjsf/shadcn` widget it replaces, drawn with this
 * library's `Textarea`, so the field takes the theme's field fill (`--field`)
 * like every other field and a gray page does not show through it.
 */
export const TextareaWidget = (props: WidgetProps) => {
  const {
    id,
    htmlName,
    placeholder,
    value,
    required,
    disabled,
    autofocus,
    readonly,
    onBlur,
    onFocus,
    onChange,
    options,
    className,
    rawErrors = [],
  } = props;

  return (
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
        rows={(options.rows as number | undefined) || 5}
        onChange={({ target }: ChangeEvent<HTMLTextAreaElement>) =>
          onChange(target.value === "" ? options.emptyValue : target.value)
        }
        onBlur={({ target }: FocusEvent<HTMLTextAreaElement>) =>
          onBlur(id, target?.value)
        }
        onFocus={({ target }: FocusEvent<HTMLTextAreaElement>) =>
          onFocus(id, target?.value)
        }
        aria-invalid={rawErrors.length > 0 || undefined}
        aria-describedby={ariaDescribedByIds(id)}
        className={className}
      />
    </div>
  );
};
