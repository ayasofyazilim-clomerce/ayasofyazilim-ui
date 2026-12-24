"use client";

import * as React from "react";

import {
  Sheet,
  SheetContent,
  SheetTitle,
} from "@ayasofyazilim-clomerce/ui/components/sheet";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";

export interface FeedbackItemSheetProps {
  /** Names the drawer for screen readers. The item shows its own title. */
  title?: string;
  /** More room, for an item with notes: they get a column of their own. */
  wide?: boolean;
  /** The user closed the drawer: go back to the list. */
  onClose: () => void;
  /** The accessible name of the close button. */
  closeLabel?: string;
  children: React.ReactNode;
}

/** The drawer for a `FeedbackItemView` over the list. It is open as long as it is rendered. */
export function FeedbackItemSheet({
  title = "Feedback",
  wide = false,
  onClose,
  closeLabel = "Close",
  children,
}: FeedbackItemSheetProps) {
  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        aria-describedby={undefined}
        closeLabel={closeLabel}
        // The close button sits in the top corner: the content starts below it.
        className={cn(
          "w-full overflow-y-auto p-4 pt-12 sm:w-3/4",
          wide ? "sm:max-w-[1000px]" : "sm:max-w-2xl"
        )}
      >
        <SheetTitle className="sr-only">{title}</SheetTitle>
        {children}
      </SheetContent>
    </Sheet>
  );
}
