/**
 * Text, adapted from React Native Reusables ("new-york", MIT, see LICENSE):
 * the native variants only. A parent (Button) sets the text classes of its
 * children through TextClassContext.
 */
import { cva, type VariantProps } from "class-variance-authority";
import { createContext, useContext, type ComponentProps } from "react";
import { Text as RNText } from "react-native";
import { cn } from "../../lib/cn";

const textVariants = cva("text-base text-foreground", {
  variants: {
    variant: {
      default: "",
      large: "text-lg font-semibold",
      small: "text-sm font-medium leading-none",
      muted: "text-sm text-muted-foreground",
    },
  },
  defaultVariants: { variant: "default" },
});

export const TextClassContext = createContext<string | undefined>(undefined);

export function Text({
  className,
  variant,
  ...props
}: ComponentProps<typeof RNText> & VariantProps<typeof textVariants>) {
  const textClass = useContext(TextClassContext);
  return (
    <RNText
      className={cn(textVariants({ variant }), textClass, className)}
      {...props}
    />
  );
}
