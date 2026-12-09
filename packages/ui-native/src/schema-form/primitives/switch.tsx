/**
 * Switch on @rn-primitives/switch, adapted from React Native Reusables
 * ("new-york", MIT, see LICENSE). Unlike React Native's Switch, the track and
 * thumb take the app's tokens, so the off state stays visible in dark mode.
 */
import * as SwitchPrimitives from "@rn-primitives/switch";
import type { ComponentProps } from "react";
import { cn } from "../../lib/cn";

export function Switch({
  className,
  ...props
}: ComponentProps<typeof SwitchPrimitives.Root>) {
  return (
    <SwitchPrimitives.Root
      className={cn(
        "h-[1.15rem] w-8 shrink-0 flex-row items-center rounded-full border border-transparent shadow-sm shadow-black/5",
        props.checked ? "bg-primary" : "bg-input dark:bg-input/80",
        props.disabled && "opacity-50",
        className
      )}
      {...props}
    >
      <SwitchPrimitives.Thumb
        className={cn(
          "size-4 rounded-full bg-background",
          props.checked
            ? "translate-x-3.5 dark:bg-primary-foreground"
            : "translate-x-0 dark:bg-foreground"
        )}
      />
    </SwitchPrimitives.Root>
  );
}
