/**
 * Checkbox on @rn-primitives/checkbox, adapted from React Native Reusables
 * ("new-york", MIT, see LICENSE). The box takes the app's tokens; the check
 * is a text glyph, so the package needs no icon library.
 */
import * as CheckboxPrimitive from "@rn-primitives/checkbox";
import type { ComponentProps } from "react";
import { View } from "react-native";
import { cn } from "../../lib/cn";
import { Text } from "./text";

type CheckboxProps = ComponentProps<typeof CheckboxPrimitive.Root>;

/** The box with its check, drawn inside a checkbox root. */
function CheckboxBox({ checked }: { checked?: boolean }) {
  return (
    <View
      className={cn(
        "size-4 shrink-0 items-center justify-center rounded-sm border border-primary shadow-sm shadow-black/5",
        checked ? "bg-primary" : "bg-background dark:bg-input/30"
      )}
    >
      <CheckboxPrimitive.Indicator>
        <Text className="text-xs font-bold text-primary-foreground">✓</Text>
      </CheckboxPrimitive.Indicator>
    </View>
  );
}

/** The box alone: the control beside a label you draw yourself. */
export function Checkbox({ className, ...props }: CheckboxProps) {
  return (
    <CheckboxPrimitive.Root
      className={cn(props.disabled && "opacity-50", className)}
      {...props}
    >
      <CheckboxBox checked={props.checked} />
    </CheckboxPrimitive.Root>
  );
}

/** A box with its label in one pressable row (the option of a checkboxes group). */
export function CheckboxItem({
  label,
  className,
  ...props
}: CheckboxProps & { label: string }) {
  return (
    <CheckboxPrimitive.Root
      className={cn(
        "flex-row items-center gap-3 py-1",
        props.disabled && "opacity-50",
        className
      )}
      {...props}
    >
      <CheckboxBox checked={props.checked} />
      <Text>{label}</Text>
    </CheckboxPrimitive.Root>
  );
}
