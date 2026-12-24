// No "use client": server pages read these too (see feedback-access.ts).

import type { FeedbackView } from "@ayasofyazilim-clomerce/ui/lib/feedback-access";
import type {
  FeedbackStatus,
  FeedbackVisibility,
} from "@ayasofyazilim-clomerce/ui/lib/feedback-list-query";

export interface FeedbackListLabels {
  /** In place of the user's own name. */
  you: string;
  statuses: Record<FeedbackStatus, string>;
  visibilities: Record<FeedbackVisibility, string>;
  /** The accessible name of the row of views. */
  viewsLabel: string;
  views: Record<FeedbackView, string>;
  /** The line under the views: what the current one holds. */
  hints: Record<FeedbackView, string>;
  columns: Record<
    | "status"
    | "message"
    | "sender"
    | "organisation"
    | "module"
    | "visibility"
    | "images"
    | "sent",
    string
  >;
  /** `any` is the placeholder of every filter. */
  filters: Record<
    "status" | "module" | "visibility" | "organisation" | "any",
    string
  >;
  /** A sender's link in a row; `{0}` is the name. */
  filterBySender: string;
  /** The chip of the chosen sender; `{0}` is the name. */
  sentBy: string;
  /** The same chip when no row on the page gives the name. */
  sentByUnknown: string;
  /** The button that removes the chosen sender. */
  clearSender: string;
  empty: string;
  emptyMine: string;
  /** Nothing matches the filters. */
  noResults: string;
}

/** Labels to pass in: any part of them. A missing or `undefined` one keeps its English default. */
export type FeedbackLabelsInput<T> = T extends string
  ? string
  : { [K in keyof T]?: FeedbackLabelsInput<T[K]> | undefined };

export const DEFAULT_FEEDBACK_LIST_LABELS: FeedbackListLabels = {
  you: "You",
  statuses: {
    New: "New",
    UnderReview: "Under review",
    Planned: "Planned",
    Done: "Done",
    Declined: "Declined",
  },
  visibilities: { Public: "Public", Private: "Private" },
  viewsLabel: "View",
  views: {
    mine: "Mine",
    shared: "Shared with everyone",
    organisation: "Whole organisation",
    all: "All organisations",
  },
  hints: {
    mine: "The feedback you sent.",
    shared: "What people in your organisation made public, yours included.",
    organisation:
      "You see everything your organisation has sent, private items too.",
    all: "You see everything every organisation has sent, private items too.",
  },
  columns: {
    status: "Status",
    message: "Message",
    sender: "Sender",
    organisation: "Organisation",
    module: "Module",
    visibility: "Who can see it",
    images: "Images",
    sent: "Sent",
  },
  filters: {
    status: "Status",
    module: "Module",
    visibility: "Who can see it",
    organisation: "Organisation",
    any: "Any",
  },
  filterBySender: "Show only feedback from {0}",
  sentBy: "Sent by {0}",
  sentByUnknown: "Sent by the chosen person",
  clearSender: "Show every sender",
  empty: "No feedback here yet.",
  emptyMine:
    "You have not sent any feedback yet. The Feedback button sends it.",
  noResults: "No feedback matches these filters.",
};
