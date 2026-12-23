import { KEEP_FOCUS_COLORS } from "../../../lib/field-aria.internal";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import { Widgets } from "@rjsf/shadcn";
import type { WidgetProps } from "@rjsf/utils";
import { type ComponentType, useEffect, useRef } from "react";

const StockCheckboxesWidget =
  Widgets.CheckboxesWidget as ComponentType<WidgetProps>;

/** The border of a checkbox with an error, as it is without `aria-invalid`. */
const KEEP_BOX_COLORS =
  "aria-invalid:border-input aria-invalid:data-[state=checked]:border-primary aria-invalid:data-[state=checked]:focus-visible:border-primary";

/**
 * A group of checkboxes for an array of enums (`ui:widget: "checkboxes"`).
 *
 * The `@rjsf/shadcn` widget, unchanged, with the theme's field fill
 * (`--field`) on each box so a gray page does not show through it. The stock
 * widget passes `className` to every checkbox, so this adds the fill there and
 * an app's own `bg-*` class still wins. A checked box keeps its primary fill.
 *
 * The stock widget describes each checkbox but has no way to mark one as
 * invalid, so an effect does. `aria-invalid` is not for the group around them
 * (ARIA 1.2 lists it for a checkbox); the group has the field's label.
 */
export const CheckboxesWidget = ({ className, ...props }: WidgetProps) => {
  const groupRef = useRef<HTMLDivElement>(null);
  const invalid = (props.rawErrors ?? []).length > 0;
  // On every render: the options, and with them the checkboxes, can change.
  useEffect(() => {
    const boxes = groupRef.current?.querySelectorAll('[role="checkbox"]');
    boxes?.forEach((box) => {
      if (invalid) box.setAttribute("aria-invalid", "true");
      else box.removeAttribute("aria-invalid");
    });
  });
  return (
    <div ref={groupRef} role="group" aria-label={props.label || undefined}>
      <StockCheckboxesWidget
        {...props}
        className={cn(
          "bg-field",
          invalid && [KEEP_FOCUS_COLORS, KEEP_BOX_COLORS],
          className
        )}
      />
    </div>
  );
};
