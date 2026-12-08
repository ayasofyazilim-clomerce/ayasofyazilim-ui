/**
 * Input and Textarea, adapted from React Native Reusables ("new-york", MIT,
 * see LICENSE).
 *
 * The placeholder colour is set with NativeWind's `placeholder:` variant in
 * `className`, which NativeWind moves to `placeholderTextColor`. A
 * `placeholderClassName` prop is not mapped for TextInput by NativeWind 4.2
 * (react-native-css-interop 0.2), so it would leave the system colour, which
 * is unreadable on a dark background.
 */
import type { ComponentProps } from "react";
import { TextInput } from "react-native";
import { cn } from "../../lib/cn";

type InputProps = ComponentProps<typeof TextInput> & {
  /** Draws the destructive border (the field has errors). */
  invalid?: boolean;
};

export const placeholderClass = "placeholder:text-muted-foreground";

export function Input({ className, invalid, ...props }: InputProps) {
  return (
    <TextInput
      className={cn(
        "h-10 w-full min-w-0 flex-row items-center rounded-md border border-input bg-background px-3 py-1 text-base leading-5 text-foreground shadow-sm shadow-black/5 dark:bg-input/30",
        placeholderClass,
        invalid && "border-destructive",
        props.editable === false && "opacity-50",
        className
      )}
      {...props}
    />
  );
}

export function Textarea({
  className,
  invalid,
  multiline = true,
  numberOfLines = 8, // the most lines before it scrolls
  ...props
}: InputProps) {
  return (
    <TextInput
      className={cn(
        "min-h-16 w-full flex-row rounded-md border border-input bg-transparent px-3 py-2 text-base text-foreground shadow-sm shadow-black/5 dark:bg-input/30",
        placeholderClass,
        invalid && "border-destructive",
        props.editable === false && "opacity-50",
        className
      )}
      multiline={multiline}
      numberOfLines={numberOfLines}
      textAlignVertical="top"
      {...props}
    />
  );
}
