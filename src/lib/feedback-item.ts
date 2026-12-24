// No "use client": server pages call these (see feedback-access.ts).

import type { BadgeVariant } from "@ayasofyazilim-clomerce/ui/components/badge";
import type { FeedbackNotesViewPicture } from "@ayasofyazilim-clomerce/ui/custom/feedback-notes-view";
import type {
  FeedbackThreadEntry,
  FeedbackThreadImage,
  FeedbackThreadMessage,
} from "@ayasofyazilim-clomerce/ui/custom/feedback-thread";
import type { TimelineTone } from "@ayasofyazilim-clomerce/ui/custom/timeline";
import { isFeedbackAuthor } from "@ayasofyazilim-clomerce/ui/lib/feedback-access";
import {
  DEFAULT_FEEDBACK_ITEM_LABELS,
  type FeedbackLabelsInput,
  type FeedbackThreadLabels,
} from "@ayasofyazilim-clomerce/ui/lib/feedback-labels";
import { mergeFeedbackLabels } from "./feedback-labels.internal";
import type { FeedbackStatus } from "@ayasofyazilim-clomerce/ui/lib/feedback-list-query";
import { fillTemplate } from "@ayasofyazilim-clomerce/ui/lib/fill-template";
import {
  parsePageNotesText,
  type ParsedPageNotes,
} from "@ayasofyazilim-clomerce/ui/lib/page-notes-text";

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

/** A picture sent with an item. */
export interface FeedbackImage {
  id?: string;
  fileName?: string | null;
  mimeType?: string | null;
}

/** A file sent with an item. */
export interface FeedbackFile extends FeedbackImage {
  sizeBytes?: number;
  /** An ISO moment. */
  creationTime?: string;
}

export interface FeedbackReply {
  id?: string;
  /** An ISO moment. */
  time?: string;
  text?: string | null;
  authorUserRef?: string | null;
  authorDisplayName?: string | null;
}

export interface FeedbackStatusChange {
  id?: string;
  /** An ISO moment. */
  time?: string;
  fromStatus?: string;
  toStatus?: string;
  userRef?: string | null;
  displayName?: string | null;
}

/** An item with its conversation, as its own screen shows it. */
export interface FeedbackItemDetail extends FeedbackListItem {
  /** The address the item was sent from. */
  url?: string | null;
  /** The name of the page it was sent from, shown when there is no `url`. */
  page?: string | null;
  issueLink?: string | null;
  /** Oldest first. */
  replies?: FeedbackReply[] | null;
  /** Oldest first. */
  statusChanges?: FeedbackStatusChange[] | null;
  images?: FeedbackImage[] | null;
  attachments?: FeedbackFile[] | null;
}

/**
 * What an action's callback answers. Every failure resets the control and keeps
 * the input and the focus. With a `message` the library shows it as a toast;
 * without one the app has shown its own error. A callback that rejects gives a
 * toast with the `noAnswer` label.
 */
export type FeedbackActionResult =
  | { ok: true }
  | { ok: false; message?: string };

/** What reading a file answers. A failure is told in the file's own row, never as a toast. */
export type FeedbackReadResult =
  | { ok: true; text: string; truncated?: boolean }
  | {
      ok: false;
      message?: string;
      /** The file is of a type that has no text. */
      noText?: boolean;
    };

interface StatusLook {
  badge: BadgeVariant;
  /** The colour of a change to this status in the thread. */
  tone: TimelineTone;
}

const STATUS_LOOKS = new Map<string | undefined, StatusLook>(
  Object.entries({
    New: { badge: "info", tone: "info" },
    UnderReview: { badge: "warning", tone: "warning" },
    Planned: { badge: "purple", tone: "primary" },
    Done: { badge: "success", tone: "success" },
    Declined: { badge: "gray", tone: "muted" },
  } satisfies Record<FeedbackStatus, StatusLook>)
);

/** How a status looks. An unknown one is gray, so it does not read as a call to action. */
export function feedbackStatusLook(status: string | undefined): StatusLook {
  return STATUS_LOOKS.get(status) ?? { badge: "gray", tone: "muted" };
}

/** A module's name as the filter lists it, or the raw value when it is not an option. */
export function feedbackModuleLabel(
  options: readonly FeedbackOption[],
  value: string
): string {
  return options.find((option) => option.value === value)?.label ?? value;
}

/**
 * The item's conversation for `FeedbackThread`: the message, then the replies
 * and the status changes, oldest first. At the same moment a reply comes first.
 * One whose time is missing or unreadable is last, with no time.
 */
export function buildFeedbackThread({
  item,
  currentUserRef,
  formatTime,
  images,
  labels,
}: {
  item: FeedbackItemDetail;
  /** The signed-in user's id: their entries say "You". */
  currentUserRef: string | null;
  /** Words a moment for the reader, in their language and time zone. */
  formatTime: (iso: string) => string;
  /** Only the pictures the user may see. */
  images?: FeedbackThreadImage[];
  labels?: FeedbackLabelsInput<FeedbackThreadLabels>;
}): { message: FeedbackThreadMessage; entries: FeedbackThreadEntry[] } {
  const text = mergeFeedbackLabels<FeedbackThreadLabels>(
    DEFAULT_FEEDBACK_ITEM_LABELS,
    labels
  );
  const who = (
    ref: string | null | undefined,
    name: string | null | undefined
  ) =>
    isFeedbackAuthor(currentUserRef, ref)
      ? text.you
      : name?.trim() || text.unknownUser;
  /** Empty for a time that cannot be read: an app's formatter may throw on it. */
  const timeOf = (iso: string | undefined) =>
    iso && !Number.isNaN(Date.parse(iso))
      ? { time: formatTime(iso), dateTime: iso }
      : { time: "" };
  const statusName = (status = "") =>
    text.statuses[status as FeedbackStatus] ?? status;

  const replies = (item.replies ?? []).map((reply, index) => ({
    at: Date.parse(reply.time ?? ""),
    order: 0,
    entry: {
      kind: "reply" as const,
      id: `reply-${reply.id ?? `at-${index}`}`,
      who: who(reply.authorUserRef, reply.authorDisplayName),
      ...timeOf(reply.time),
      text: reply.text ?? "",
    },
  }));
  const changes = (item.statusChanges ?? []).map((change, index) => ({
    at: Date.parse(change.time ?? ""),
    order: 1,
    entry: {
      kind: "event" as const,
      id: `status-${change.id ?? `at-${index}`}`,
      who: who(change.userRef, change.displayName),
      action: fillTemplate(
        text.statusChanged,
        statusName(change.fromStatus),
        statusName(change.toStatus)
      ),
      ...timeOf(change.time),
      tone: feedbackStatusLook(change.toStatus).tone,
    },
  }));

  return {
    message: {
      who: who(item.creatorUserRef, item.creatorDisplayName),
      ...timeOf(item.creationTime),
      text: item.text ?? "",
      images,
    },
    entries: [...replies, ...changes]
      .sort(
        (a, b) =>
          Number(Number.isNaN(a.at)) - Number(Number.isNaN(b.at)) ||
          a.at - b.at ||
          a.order - b.order
      )
      .map(({ entry }) => entry),
  };
}

/**
 * What the issue-link field holds: nothing removes the link (`null`), otherwise
 * an absolute `http` or `https` address with no user name or password. It needs
 * the `//`: a browser reads `https:page` as a path of the page it is on.
 */
export function parseFeedbackIssueLink(
  input: string
): { ok: true; value: string | null } | { ok: false } {
  const value = input.trim();
  if (value === "") return { ok: true, value: null };
  if (!/^https?:\/\//i.test(value)) return { ok: false };
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return { ok: false };
  }
  if (url.username || url.password) return { ok: false };
  return { ok: true, value };
}

/** Whether a stored issue link may be a link: an older service may have stored anything. */
export function isSafeIssueLink(link: string | null | undefined): boolean {
  if (!link) return false;
  const parsed = parseFeedbackIssueLink(link);
  return parsed.ok && parsed.value !== null;
}

export type FeedbackFileKind =
  | "markdown"
  | "json"
  | "text"
  | "log"
  | "csv"
  | "pdf"
  | "other";

const FILE_KINDS = new Map<string | null | undefined, FeedbackFileKind>([
  ["text/markdown", "markdown"],
  ["application/json", "json"],
  ["text/plain", "text"],
  ["text/x-log", "log"],
  ["text/csv", "csv"],
  ["application/pdf", "pdf"],
]);

/** The kind of a file, for its name and icon. A type that is not known is `other`. */
export function feedbackFileKind(
  mimeType: string | null | undefined
): FeedbackFileKind {
  return FILE_KINDS.get(mimeType) ?? "other";
}

/** Whether a file can be read in place: only a text type that is known. */
export function isFeedbackTextFile(
  mimeType: string | null | undefined
): boolean {
  const kind = feedbackFileKind(mimeType);
  return kind !== "pdf" && kind !== "other";
}

/** Control characters, and the ones that turn text around ("evil\u202Efdp.exe"). */
const UNSAFE_IN_NAME =
  // eslint-disable-next-line no-control-regex
  /[\u0000-\u001F\u007F-\u009F\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;

/**
 * A file's name, or `null` when there is none to show. The sender chose it, so
 * the characters that could hide its real ending are dropped.
 */
export function feedbackFileName(file: FeedbackFile): string | null {
  return file.fileName?.replace(UNSAFE_IN_NAME, "").trim() || null;
}

/** The notes that "Select on page" put in an item's text; `null` when it has none. */
export function readFeedbackNotes(
  text: string | null | undefined
): ParsedPageNotes | null {
  if (!text) return null;
  const notes = parsePageNotesText(text);
  return notes && notes.notes.length > 0 ? notes : null;
}

/** The message for the thread: with notes, only the sender's own words, because the notes are shown beside it. */
export function feedbackMessageText(
  text: string | null | undefined,
  notes: ParsedPageNotes | null
): string {
  return notes ? notes.before : (text ?? "");
}

/** No SVG: it can hold scripts, and a picture's link opens it as a page of the app. */
const RASTER_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);

/**
 * The item's own pictures by file name, for the notes that name one. Empty
 * without `canView`. A picture with no name or of another type is left out.
 */
export function feedbackNotesPictures({
  images,
  canView,
  imageHref,
}: {
  images: readonly FeedbackImage[] | null | undefined;
  canView: boolean;
  imageHref: (id: string) => string;
}): FeedbackNotesViewPicture[] {
  if (!canView) return [];
  return (images ?? []).flatMap(({ id, fileName, mimeType }) =>
    id && fileName && RASTER_TYPES.has((mimeType ?? "").toLowerCase())
      ? [{ name: fileName, src: imageHref(id) }]
      : []
  );
}
