import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import { Widgets } from "@rjsf/shadcn";
import type { WidgetProps } from "@rjsf/utils";
import type { ComponentType } from "react";

const StockTextareaWidget = Widgets.TextareaWidget as ComponentType<WidgetProps>;

/**
 * Multi-line text (`ui:widget: "textarea"`).
 *
 * The `@rjsf/shadcn` widget, unchanged, with the theme's field fill
 * (`--field`) so a gray page does not show through it. The stock widget passes
 * `className` to its textarea, so this adds the fill there and an app's own
 * `bg-*` class still wins. The stock row count and sizing are kept.
 */
export const TextareaWidget = ({ className, ...props }: WidgetProps) => (
  <StockTextareaWidget {...props} className={cn("bg-field", className)} />
);
