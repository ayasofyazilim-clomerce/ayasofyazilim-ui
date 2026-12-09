/**
 * Radio group on @rn-primitives/radio-group, adapted from React Native
 * Reusables ("new-york", MIT, see LICENSE). An item is the whole row: the
 * circle and its label are one pressable, so pressing the label selects it.
 */
import * as RadioGroupPrimitive from "@rn-primitives/radio-group";
import type { ComponentProps } from "react";
import { View } from "react-native";
import { cn } from "../../lib/cn";
import { Text } from "./text";

export function RadioGroup({
  className,
  ...props
}: ComponentProps<typeof RadioGroupPrimitive.Root>) {
  return (
    <RadioGroupPrimitive.Root className={cn("gap-2", className)} {...props} />
  );
}

export function RadioGroupItem({
  label,
  className,
  ...props
}: Omit<ComponentProps<typeof RadioGroupPrimitive.Item>, "children"> & {
  label: string;
}) {
  return (
    <RadioGroupPrimitive.Item
      className={cn(
        "flex-row items-center gap-3 py-1",
        props.disabled && "opacity-50",
        className
      )}
      {...props}
    >
      <View className="size-4 items-center justify-center rounded-full border border-primary shadow-sm shadow-black/5">
        <RadioGroupPrimitive.Indicator className="size-2 rounded-full bg-primary" />
      </View>
      <Text>{label}</Text>
    </RadioGroupPrimitive.Item>
  );
}
