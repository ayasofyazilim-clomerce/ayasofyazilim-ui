import * as React from "react";
import { Slot } from "radix-ui/slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center justify-center rounded-full border font-medium w-fit whitespace-nowrap shrink-0 [&>svg]:size-3 gap-1 [&>svg]:pointer-events-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive transition-[color,box-shadow] overflow-hidden",
  {
    variants: {
      variant: {
        default:
          "border-transparent bg-primary text-primary-foreground [a&]:hover:bg-primary/90",
        secondary:
          "border-transparent bg-secondary text-secondary-foreground [a&]:hover:bg-secondary/90",
        destructive:
          "border-badge-destructive-line bg-badge-destructive text-badge-destructive-text dark:bg-badge-destructive-strong dark:border-badge-destructive-line-strong [a&]:hover:bg-badge-destructive-strong focus-visible:ring-destructive/20",
        warning:
          "border-badge-warning-line bg-badge-warning text-badge-warning-text dark:bg-badge-warning-strong dark:border-badge-warning-line-strong [a&]:hover:bg-badge-warning-strong focus-visible:ring-warning/20",
        info: "border-badge-info-line bg-badge-info text-badge-info-text dark:bg-badge-info-strong dark:border-badge-info-line-strong [a&]:hover:bg-badge-info-strong focus-visible:ring-info/20",
        success:
          "border-badge-success-line bg-badge-success text-badge-success-text dark:bg-badge-success-strong dark:border-badge-success-line-strong [a&]:hover:bg-badge-success-strong focus-visible:ring-success/20",
        gray: "border-border bg-muted text-muted-foreground dark:bg-muted/60 [a&]:hover:bg-muted/80",
        purple:
          "border-purple-300 dark:border-purple-900 bg-purple-100 text-purple-700 dark:text-purple-300 [a&]:hover:bg-purple-200 [a&]:hover:text-purple-800 dark:[a&]:hover:bg-purple-900/90 dark:[a&]:hover:text-purple-300 focus-visible:ring-purple-100/20 dark:focus-visible:ring-purple-900/40 dark:bg-purple-900/60",
        emerald:
          "border-emerald-300 dark:border-emerald-900 bg-emerald-100 text-emerald-700 dark:text-emerald-300 [a&]:hover:bg-emerald-200 [a&]:hover:text-emerald-800 dark:[a&]:hover:bg-emerald-900/90 dark:[a&]:hover:text-emerald-300 focus-visible:ring-emerald-100/20 dark:focus-visible:ring-emerald-900/40 dark:bg-emerald-900/60",
        cyan: "border-cyan-300 dark:border-cyan-900 bg-cyan-100 text-cyan-700 dark:text-cyan-300 [a&]:hover:bg-cyan-200 [a&]:hover:text-cyan-800 dark:[a&]:hover:bg-cyan-900/90 dark:[a&]:hover:text-cyan-300 focus-visible:ring-cyan-100/20 dark:focus-visible:ring-cyan-900/40 dark:bg-cyan-900/60",
        orange:
          "border-orange-300 dark:border-orange-900 bg-orange-100 text-orange-700 dark:text-orange-300 [a&]:hover:bg-orange-200 [a&]:hover:text-orange-800 dark:[a&]:hover:bg-orange-900/90 dark:[a&]:hover:text-orange-300 focus-visible:ring-orange-100/20 dark:focus-visible:ring-orange-900/40 dark:bg-orange-900/60",
        lime: "border-lime-300 dark:border-lime-900 bg-lime-100 text-lime-700 dark:text-lime-300 [a&]:hover:bg-lime-200 [a&]:hover:text-lime-800 dark:[a&]:hover:bg-lime-900/90 dark:[a&]:hover:text-lime-300 focus-visible:ring-lime-100/20 dark:focus-visible:ring-lime-900/40 dark:bg-lime-900/60",
        teal: "border-teal-300 dark:border-teal-900 bg-teal-100 text-teal-700 dark:text-teal-300 [a&]:hover:bg-teal-200 [a&]:hover:text-teal-800 dark:[a&]:hover:bg-teal-900/90 dark:[a&]:hover:text-teal-300 focus-visible:ring-teal-100/20 dark:focus-visible:ring-teal-900/40 dark:bg-teal-900/60",
        blue: "border-blue-300 dark:border-blue-900 bg-blue-100 text-blue-700 dark:text-blue-300 [a&]:hover:bg-blue-200 [a&]:hover:text-blue-800 dark:[a&]:hover:bg-blue-900/90 dark:[a&]:hover:text-blue-300 focus-visible:ring-blue-100/20 dark:focus-visible:ring-blue-900/40 dark:bg-blue-900/60",
        indigo:
          "border-indigo-300 dark:border-indigo-900 bg-indigo-100 text-indigo-700 dark:text-indigo-300 [a&]:hover:bg-indigo-200 [a&]:hover:text-indigo-800 dark:[a&]:hover:bg-indigo-900/90 dark:[a&]:hover:text-indigo-300 focus-visible:ring-indigo-100/20 dark:focus-visible:ring-indigo-900/40 dark:bg-indigo-900/60",
        pink: "border-pink-300 dark:border-pink-900 bg-pink-100 text-pink-700 dark:text-pink-300 [a&]:hover:bg-pink-200 [a&]:hover:text-pink-800 dark:[a&]:hover:bg-pink-900/90 dark:[a&]:hover:text-pink-300 focus-visible:ring-pink-100/20 dark:focus-visible:ring-pink-900/40 dark:bg-pink-900/60",
        rose: "border-rose-300 dark:border-rose-900 bg-rose-100 text-rose-700 dark:text-rose-300 [a&]:hover:bg-rose-200 [a&]:hover:text-rose-800 dark:[a&]:hover:bg-rose-900/90 dark:[a&]:hover:text-rose-300 focus-visible:ring-rose-100/20 dark:focus-visible:ring-rose-900/40 dark:bg-rose-900/60",

        outline:
          "bg-field text-foreground [a&]:hover:bg-accent [a&]:hover:text-accent-foreground",
      },
      size: {
        sm: "px-1 py-0.1 text-[10px]",
        md: "px-2 py-0.5 text-xs",
        lg: "px-3 py-1 text-sm",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "md",
    },
  }
);

function Badge({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "span";

  return (
    <Comp
      data-slot="badge"
      className={cn(badgeVariants({ variant, size }), className)}
      {...props}
    />
  );
}

export type BadgeVariant = VariantProps<typeof badgeVariants>["variant"];
export { Badge, badgeVariants };
