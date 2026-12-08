/** Label on @rn-primitives/label, adapted from React Native Reusables ("new-york", MIT, see LICENSE). */
import * as LabelPrimitive from "@rn-primitives/label";
import type { ComponentProps } from "react";
import { cn } from "../../lib/cn";

export function Label({
  className,
  onPress,
  disabled,
  ...props
}: ComponentProps<typeof LabelPrimitive.Text> & {
  onPress?: () => void;
  disabled?: boolean;
}) {
  return (
    <LabelPrimitive.Root
      className={cn("flex-row items-center gap-2", disabled && "opacity-50")}
      onPress={onPress}
      disabled={disabled}
      // a label without an action is not a control for screen readers
      accessible={onPress ? undefined : false}
    >
      <LabelPrimitive.Text
        className={cn("text-sm font-medium text-foreground", className)}
        {...props}
      />
    </LabelPrimitive.Root>
  );
}
