/**
 * Select on @rn-primitives/select, adapted from React Native Reusables
 * ("new-york", MIT, see LICENSE). The list opens in a Portal, so the app
 * mounts `<PortalHost />` once at its root (see the package README).
 */
import * as SelectPrimitive from "@rn-primitives/select";
import type { ComponentProps, ReactNode } from "react";
import { StyleSheet } from "react-native";
import { cn } from "../../lib/cn";
import { Text } from "./text";

export const Select = SelectPrimitive.Root;

export function SelectTrigger({
  className,
  children,
  ...props
}: Omit<ComponentProps<typeof SelectPrimitive.Trigger>, "children"> & {
  children?: ReactNode;
}) {
  return (
    <SelectPrimitive.Trigger
      className={cn(
        "h-10 w-full min-w-0 flex-row items-center justify-between rounded-md border border-input bg-background px-3 shadow-sm shadow-black/5 dark:bg-input/30",
        props.disabled && "opacity-50",
        className
      )}
      {...props}
    >
      {children}
      <Text className="text-muted-foreground">▾</Text>
    </SelectPrimitive.Trigger>
  );
}

export function SelectValue(props: ComponentProps<typeof SelectPrimitive.Value>) {
  return <SelectPrimitive.Value className="flex-1 text-base text-foreground" {...props} />;
}

export function SelectContent({
  className,
  children,
  ...props
}: ComponentProps<typeof SelectPrimitive.Content>) {
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Overlay style={StyleSheet.absoluteFill}>
        <SelectPrimitive.Content
          className={cn(
            "max-h-72 min-w-[8rem] overflow-hidden rounded-md border border-border bg-popover shadow-md shadow-black/5",
            className
          )}
          {...props}
        >
          <SelectPrimitive.Viewport className="p-1">{children}</SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Overlay>
    </SelectPrimitive.Portal>
  );
}

export function SelectItem({
  className,
  label,
  value,
  disabled,
  children,
  ...props
}: {
  label: string;
  value: string;
  disabled?: boolean;
  children?: string;
  className?: string;
  testID?: string;
}) {
  return (
    <SelectPrimitive.Item
      value={value}
      label={label}
      disabled={disabled}
      className={cn(
        "flex-row items-center justify-between rounded-sm px-2 py-2",
        disabled && "opacity-50",
        className
      )}
      {...props}
    >
      <Text className="flex-1 text-base text-popover-foreground">
        {children ?? label}
      </Text>
      <SelectPrimitive.ItemIndicator>
        <Text className="text-primary">✓</Text>
      </SelectPrimitive.ItemIndicator>
    </SelectPrimitive.Item>
  );
}
