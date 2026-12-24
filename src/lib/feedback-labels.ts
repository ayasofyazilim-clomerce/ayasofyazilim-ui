// No "use client": server pages read these too (see feedback-access.ts).

import type { FeedbackNotesViewLabelsInput } from "@ayasofyazilim-clomerce/ui/custom/feedback-notes-view";
import type { FeedbackThreadTexts } from "@ayasofyazilim-clomerce/ui/custom/feedback-thread";
import type { FeedbackView } from "@ayasofyazilim-clomerce/ui/lib/feedback-access";
import type { FeedbackFileKind } from "@ayasofyazilim-clomerce/ui/lib/feedback-item";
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

/** What `buildFeedbackThread` says. */
export interface FeedbackThreadLabels
  extends Pick<FeedbackListLabels, "you" | "statuses"> {
  /** In place of a name the service does not have. */
  unknownUser: string;
  /** After a name, such as "changed the status from {0} to {1}". */
  statusChanged: string;
}

/** Every text of the item screen. */
export interface FeedbackItemLabels
  extends FeedbackThreadLabels, Pick<FeedbackListLabels, "visibilities"> {
  /** A request that got no answer: its callback rejected. */
  noAnswer: string;
  /** The button that closes a dialog without doing anything. */
  cancel: string;
  header: {
    /** Before the address of the page. */
    sentFrom: string;
    openPage: string;
  };
  status: {
    /** The accessible name of the select. */
    label: string;
    /** `{0}` is the new status. */
    saved: string;
  };
  thread: FeedbackThreadTexts;
  images: {
    /** Describes a picture: `{0}` of `{1}`. */
    alt: string;
    /** For a user who may not see the pictures; `{0}` is how many there are. */
    hidden: string;
    removeTitle: string;
    removeDescription: string;
    removeConfirm: string;
    removed: string;
  };
  /** In the texts that name a file, `{0}` of `{1}` is its place and `{2}` its name, type and size. */
  files: {
    /** `{0}` is how many there are. */
    heading: string;
    kinds: Record<FeedbackFileKind, string>;
    /** One per step of 1024, from bytes up. Larger sizes stay in the last one. */
    sizeUnits: readonly string[];
    download: string;
    downloadLabel: string;
    read: string;
    readLabel: string;
    hide: string;
    hideLabel: string;
    loading: string;
    /** The accessible name of the text that was read. */
    contentLabel: string;
    emptyText: string;
    noText: string;
    truncated: string;
    removeLabel: string;
    removeTitle: string;
    removeDescription: string;
    removeConfirm: string;
    removed: string;
  };
  reply: {
    label: string;
    /** In place of `label` for the person who sent the item. */
    labelOwn: string;
    placeholder: string;
    hint: string;
    send: string;
    sent: string;
  };
  issue: {
    label: string;
    open: string;
    add: string;
    change: string;
    title: string;
    description: string;
    field: string;
    placeholder: string;
    invalid: string;
    remove: string;
    save: string;
    saved: string;
    removed: string;
    /** The dialog's close button. */
    close: string;
  };
  menu: { label: string; delete: string };
  delete: { title: string; description: string; confirm: string; done: string };
  notes: {
    /** `{0}` is how many there are. */
    heading: string;
    asSent: string;
    copy: string;
    copied: string;
    copyFailed: string;
    /** The texts of `FeedbackNotesView`, which has its own English defaults. */
    view: FeedbackNotesViewLabelsInput;
  };
}

/** Labels to pass in: any part of them. A missing or `undefined` one keeps its English default. */
export type FeedbackLabelsInput<T> = T extends string
  ? string
  : T extends readonly string[]
    ? T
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

export const DEFAULT_FEEDBACK_ITEM_LABELS: FeedbackItemLabels = {
  you: DEFAULT_FEEDBACK_LIST_LABELS.you,
  statuses: DEFAULT_FEEDBACK_LIST_LABELS.statuses,
  visibilities: DEFAULT_FEEDBACK_LIST_LABELS.visibilities,
  unknownUser: "Unknown user",
  statusChanged: "changed the status from {0} to {1}",
  noAnswer: "No answer came back. Check your connection, then try again.",
  cancel: "Cancel",
  header: {
    sentFrom: "Sent from",
    openPage: "Open the page in this app",
  },
  status: { label: "Status", saved: "Status changed to {0}." },
  thread: {
    conversation: "Replies and status changes",
    images: "Pictures sent with the message",
    openImage: "Opens the picture in a new tab",
    removeImage: "Remove this picture",
    empty: "No replies yet.",
  },
  images: {
    alt: "Picture {0} of {1}",
    hidden: "Pictures sent with the message: {0}. You may not view them.",
    removeTitle: "Remove this picture?",
    removeDescription:
      "The picture is deleted from the feedback. This cannot be undone.",
    removeConfirm: "Remove",
    removed: "Picture removed.",
  },
  files: {
    heading: "Files ({0})",
    kinds: {
      markdown: "Markdown file",
      json: "JSON file",
      text: "Text file",
      log: "Log file",
      csv: "CSV file",
      pdf: "PDF document",
      other: "File",
    },
    sizeUnits: ["B", "KB", "MB"],
    download: "Download",
    downloadLabel: "Download file {0} of {1}: {2}",
    read: "Read",
    readLabel: "Read file {0} of {1}: {2}",
    hide: "Hide",
    hideLabel: "Hide file {0} of {1}: {2}",
    loading: "Reading the file…",
    contentLabel: "Content of file {0} of {1}: {2}",
    emptyText: "This file has no text.",
    noText: "This file has no text to show. Download it instead.",
    truncated:
      "Only the start of the file is shown. Download it to read the rest.",
    removeLabel: "Remove file {0} of {1}: {2}",
    removeTitle: "Remove this file?",
    removeDescription:
      "The file is deleted from the feedback. This cannot be undone.",
    removeConfirm: "Remove",
    removed: "File removed.",
  },
  reply: {
    label: "Reply to the sender",
    labelOwn: "Reply in this conversation",
    placeholder: "Write a reply…",
    hint: "Ctrl+Enter sends.",
    send: "Send reply",
    sent: "Reply sent.",
  },
  issue: {
    label: "Issue",
    open: "Open the issue in a new tab",
    add: "Link an issue",
    change: "Change the issue link",
    title: "Link to an issue",
    description:
      "The address of the issue that tracks this feedback. Leave it empty to remove the link.",
    field: "Address",
    placeholder: "https://",
    invalid: "Enter an absolute http or https address with no user name.",
    remove: "Remove link",
    save: "Save",
    saved: "Issue link saved.",
    removed: "Issue link removed.",
    close: "Close",
  },
  menu: { label: "More actions", delete: "Delete" },
  delete: {
    title: "Delete this feedback?",
    description:
      "The message, its replies, its pictures and its files are deleted. This cannot be undone.",
    confirm: "Delete",
    done: "Feedback deleted.",
  },
  notes: {
    heading: "Notes on the page · {0}",
    asSent: "Text as sent",
    copy: "Copy",
    copied: "Text copied.",
    copyFailed: "The text could not be copied. Select it and copy it yourself.",
    view: {},
  },
};
