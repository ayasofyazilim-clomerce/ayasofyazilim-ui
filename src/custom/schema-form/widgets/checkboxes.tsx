import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import { Widgets } from "@rjsf/shadcn";
import type { WidgetProps } from "@rjsf/utils";
import type { ComponentType } from "react";

const StockCheckboxesWidget =
  Widgets.CheckboxesWidget as ComponentType<WidgetProps>;

/**
 * A group of checkboxes for an array of enums (`ui:widget: "checkboxes"`).
 *
 * The `@rjsf/shadcn` widget, unchanged, with the theme's field fill
 * (`--field`) on each box so a gray page does not show through it. The stock
 * widget passes `className` to every checkbox, so this adds the fill there and
 * an app's own `bg-*` class still wins. A checked box keeps its primary fill.
 *
 * The stock widget describes each checkbox but cannot mark one as invalid, so
 * the error is on a group around them, named by the field's label.
 */
export const CheckboxesWidget = ({ className, ...props }: WidgetProps) => (
  <div
    role="group"
    aria-label={props.label || undefined}
    aria-invalid={(props.rawErrors ?? []).length > 0 || undefined}
  >
    <StockCheckboxesWidget {...props} className={cn("bg-field", className)} />
  </div>
);
