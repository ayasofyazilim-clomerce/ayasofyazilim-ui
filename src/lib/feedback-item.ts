// No "use client": server pages call these (see feedback-access.ts).

import type { BadgeVariant } from "@ayasofyazilim-clomerce/ui/components/badge";
import type { FeedbackStatus } from "@ayasofyazilim-clomerce/ui/lib/feedback-list-query";

/** An item as the list shows it. Ids are GUIDs in lower case. */
export interface FeedbackListItem {
  id?: string;
  title?: string | null;
  text?: string | null;
  /** A `FeedbackStatus`; a newer service may send one that is not known here. */
  status?: string;
  /** A `FeedbackVisibility`. */
  visibility?: string;
  module?: string | null;
  creatorUserRef?: string | null;
  creatorDisplayName?: string | null;
  tenantName?: string | null;
  imageCount?: number;
  /** An ISO moment. */
  creationTime?: string;
}

export interface FeedbackOption {
  value: string;
  label: string;
}

const STATUS_BADGES: Record<FeedbackStatus, BadgeVariant> = {
  New: "info",
  UnderReview: "warning",
  Planned: "purple",
  Done: "success",
  Declined: "gray",
};

/** How a status looks. An unknown one is gray, so it does not read as a call to action. */
export function feedbackStatusLook(status: string | undefined): {
  badge: BadgeVariant;
} {
  return { badge: STATUS_BADGES[status as FeedbackStatus] ?? "gray" };
}

/** A module's name as the filter lists it, or the raw value when it is not an option. */
export function feedbackModuleLabel(
  options: readonly FeedbackOption[],
  value: string
): string {
  return options.find((option) => option.value === value)?.label ?? value;
}
