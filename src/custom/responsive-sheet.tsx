"use client";

import * as React from "react";

import { SheetContent } from "@ayasofyazilim-clomerce/ui/components/sheet";
import { useMediaQuery } from "@ayasofyazilim-clomerce/ui/hooks/use-media-query";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";

/** The width, in pixels, below which the sheet opens from the bottom; the same 768 as `useIsMobile`. */
const DEFAULT_BREAKPOINT = 768;

export type ResponsiveSheetWideSide = "right" | "left";
export type ResponsiveSheetSide = ResponsiveSheetWideSide | "bottom";

export interface ResponsiveSheetOptions {
  /** Narrower than this many pixels, the sheet opens from the bottom. Default `768`. */
  breakpoint?: number;
  /** The side at `breakpoint` and wider. Default `"right"`. */
  wideSide?: ResponsiveSheetWideSide;
}

/**
 * The side a responsive sheet opens from: `wideSide` on wide screens, `"bottom"` on narrow ones. The server render and
 * the first client render return `wideSide`; the media query is read after mount.
 */
export function useResponsiveSheetSide({
  breakpoint = DEFAULT_BREAKPOINT,
  wideSide = "right",
}: ResponsiveSheetOptions = {}): ResponsiveSheetSide {
  // Query the narrow case: useMediaQuery is false until mounted, which keeps the first render on `wideSide`.
  const isNarrow = useMediaQuery(`(max-width: ${breakpoint - 1}px)`);
  return isNarrow ? "bottom" : wideSide;
}

export type ResponsiveSheetContentProps = Omit<
  React.ComponentProps<typeof SheetContent>,
  "side"
> &
  ResponsiveSheetOptions;

/** `SheetContent` from `wideSide` on wide screens and from the bottom, height-capped and scrollable, on narrow ones. */
export function ResponsiveSheetContent({
  breakpoint,
  wideSide,
  className,
  ...props
}: ResponsiveSheetContentProps) {
  const side = useResponsiveSheetSide({ breakpoint, wideSide });
  return (
    <SheetContent
      {...props}
      side={side}
      data-side={side}
      className={cn(
        side === "bottom" && "max-h-[85dvh] overflow-y-auto",
        className
      )}
    />
  );
}
