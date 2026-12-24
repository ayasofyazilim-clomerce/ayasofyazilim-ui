// No "use client": server pages call these (see feedback-access.ts).

import {
  feedbackUserRef,
  type FeedbackAccess,
  type FeedbackView,
} from "@ayasofyazilim-clomerce/ui/lib/feedback-access";

export type FeedbackStatus =
  | "New"
  | "UnderReview"
  | "Planned"
  | "Done"
  | "Declined";
export type FeedbackVisibility = "Public" | "Private";

export const FEEDBACK_STATUSES: readonly FeedbackStatus[] = [
  "New",
  "UnderReview",
  "Planned",
  "Done",
  "Declined",
];
export const FEEDBACK_VISIBILITIES: readonly FeedbackVisibility[] = [
  "Public",
  "Private",
];

export const FEEDBACK_MAX_PAGE_SIZE = 100;
export const FEEDBACK_DEFAULT_PAGE_SIZE = 10;
const MAX_MODULE_LENGTH = 128;
/** The id that no user has: a list filtered to it is empty. */
const NO_USER = "00000000-0000-0000-0000-000000000000";
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** What to ask the service for. */
export interface FeedbackListQuery {
  module?: string;
  status?: FeedbackStatus;
  visibility?: FeedbackVisibility;
  filterCreatorUserId?: string;
  filterTenantId?: string;
  skipCount: number;
  maxResultCount: number;
}

type RawValue = string | string[] | undefined;

const first = (value: RawValue) => (Array.isArray(value) ? value[0] : value);

function oneOf<T extends string>(
  value: RawValue,
  allowed: readonly T[]
): T | undefined {
  const text = first(value);
  return allowed.find((item) => item === text);
}

function guid(value: RawValue): string | undefined {
  const text = first(value)?.trim();
  return text && isFeedbackId(text) ? text.toLowerCase() : undefined;
}

function integer(value: RawValue): number | undefined {
  const text = first(value)?.trim();
  if (!text || !/^\d+$/.test(text)) return undefined;
  const number = Number(text);
  return Number.isSafeInteger(number) ? number : undefined;
}

/** Whether a value can be the id of an item or a user: a GUID, in either case. */
export function isFeedbackId(value: string): boolean {
  return GUID.test(value);
}

/**
 * Turns the list's address into the query for the service. Everything in the
 * address is checked: an unknown view falls back to the user's default, a
 * filter that is unknown or not theirs is dropped, and the page size is capped.
 */
export function feedbackListQuery({
  params,
  access,
  userId,
}: {
  /** The page's `searchParams`. */
  params: Readonly<Record<string, string | string[] | undefined>>;
  access: FeedbackAccess;
  userId: string | null | undefined;
}): {
  /** The view to show; `null` when the user has no list. */
  view: FeedbackView | null;
  query: FeedbackListQuery;
  /** The sender the user narrowed the list to; `null` in Mine, which has its own. */
  senderFilter: string | null;
} {
  const requested = first(params.view);
  const view =
    access.views.find((candidate) => candidate === requested) ??
    access.defaultView;

  const query: FeedbackListQuery = {
    skipCount: integer(params.skipCount) ?? 0,
    maxResultCount: Math.min(
      Math.max(integer(params.maxResultCount) ?? FEEDBACK_DEFAULT_PAGE_SIZE, 1),
      FEEDBACK_MAX_PAGE_SIZE
    ),
  };
  const status = oneOf(params.status, FEEDBACK_STATUSES);
  if (status) query.status = status;
  const moduleName = first(params.module)?.trim();
  if (moduleName) query.module = moduleName.slice(0, MAX_MODULE_LENGTH);
  const visibility =
    view === "shared"
      ? "Public"
      : oneOf(params.visibility, FEEDBACK_VISIBILITIES);
  if (visibility) query.visibility = visibility;

  let senderFilter: string | null = null;
  if (view === "mine") {
    // Without an id, Mine must show nothing rather than everything.
    query.filterCreatorUserId = feedbackUserRef(userId) ?? NO_USER;
  } else {
    senderFilter = guid(params.filterCreatorUserId) ?? null;
    if (senderFilter) query.filterCreatorUserId = senderFilter;
  }
  if (access.canFilterByOrganisation) {
    const organisation = guid(params.filterTenantId);
    if (organisation) query.filterTenantId = organisation;
  }
  return { view, query, senderFilter };
}

/**
 * The address of the list for a view, with the filters in `keep`. Paging is
 * not part of it: another view or filter starts on page one.
 */
export function feedbackListHref({
  basePath,
  view,
  keep,
}: {
  /** The list's path, such as `/en/feedback`. */
  basePath: string;
  view?: FeedbackView;
  keep?: Readonly<Record<string, string | undefined>>;
}): string {
  const search = new URLSearchParams();
  if (view) search.set("view", view);
  for (const [key, value] of Object.entries(keep ?? {})) {
    if (value) search.set(key, value);
  }
  const text = search.toString();
  return text ? `${basePath}?${text}` : basePath;
}
