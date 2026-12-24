// No "use client": server pages and route handlers call these rules, and an
// export of a client module reaches them as a reference they cannot call.

/** How far a user sees: what they sent, their organisation, or every organisation. */
export type FeedbackScope = "own" | "organisation" | "all";

/**
 * A view of the list. `mine`: what the user sent. `shared`: the items made
 * public in the user's organisation. `organisation`: every item of it. `all`:
 * every item of every organisation.
 */
export type FeedbackView = "mine" | "shared" | "organisation" | "all";

/**
 * What the app's permissions allow. A missing value is "no". `canSeeOwn`,
 * `canSeeOrganisation`, `canSeeAll` and `canSend` must each include the app's
 * base permission for the module: the rules cannot check it.
 *
 * `canReply` is a reply to any item the user manages, `canReplyOwn` one to an
 * item they sent.
 */
export type FeedbackCapabilities = Partial<
  Record<
    | "canSeeOwn"
    | "canSeeOrganisation"
    | "canSeeAll"
    | "canList"
    | "canOpen"
    | "canSend"
    | "canReply"
    | "canReplyOwn"
    | "canSetStatus"
    | "canSetIssueLink"
    | "canDelete"
    | "canDeleteImages"
    | "canDeleteFiles"
    | "canViewImages"
    | "canDownloadFiles"
    | "canReadFiles",
    boolean
  >
>;

export interface FeedbackAccess {
  /** The widest scope the user has; `null`: they see no feedback. */
  scope: FeedbackScope | null;
  /** Whether the user handles other people's items: the scope is not only their own. */
  canManage: boolean;
  /** Whether the user has a list at all. */
  canList: boolean;
  /** The views offered, in the order they are shown. */
  views: FeedbackView[];
  /** The view that opens first; `null` without a list. */
  defaultView: FeedbackView | null;
  /** Whether the Organisation filter is offered. */
  canFilterByOrganisation: boolean;
  /** Whether a row of the list opens its item. */
  canOpenItem: boolean;
}

/** What the user may do with one item. */
export type FeedbackItemActions = Record<
  | "setStatus"
  | "reply"
  | "setIssueLink"
  | "deleteItem"
  | "deleteImage"
  | "viewImages"
  | "downloadFile"
  | "readFile"
  | "deleteFile"
  | "isAuthor",
  boolean
>;

export function feedbackScope(can: FeedbackCapabilities): FeedbackScope | null {
  if (can.canSeeAll) return "all";
  if (can.canSeeOrganisation) return "organisation";
  if (can.canSeeOwn) return "own";
  return null;
}

const isManager = (scope: FeedbackScope | null) =>
  scope === "organisation" || scope === "all";

function viewsOf(
  scope: FeedbackScope,
  can: FeedbackCapabilities
): Pick<FeedbackAccess, "views" | "defaultView"> {
  if (scope === "own") {
    return { views: ["mine", "shared"], defaultView: "mine" };
  }
  if (scope === "organisation") {
    return { views: ["mine", "organisation"], defaultView: "organisation" };
  }
  // Someone who sees everything has a Mine only when they also send feedback.
  return {
    views: can.canSend && can.canSeeOwn ? ["mine", "all"] : ["all"],
    defaultView: "all",
  };
}

/** What the user sees of the list. */
export function feedbackAccess(can: FeedbackCapabilities): FeedbackAccess {
  const scope = feedbackScope(can);
  const canManage = isManager(scope);
  if (scope === null || !can.canList) {
    return {
      scope,
      canManage,
      canList: false,
      views: [],
      defaultView: null,
      canFilterByOrganisation: false,
      canOpenItem: false,
    };
  }
  return {
    scope,
    canManage,
    canList: true,
    ...viewsOf(scope, can),
    canFilterByOrganisation: scope === "all",
    canOpenItem: Boolean(can.canOpen),
  };
}

/** Whether the user may open one item, by a link too. It does not need the list. */
export function canOpenFeedbackItem(can: FeedbackCapabilities): boolean {
  return feedbackScope(can) !== null && Boolean(can.canOpen);
}

/** A user's id as items carry it (`creatorUserRef`): lower case. */
export function feedbackUserRef(id: string | null | undefined): string | null {
  return id ? id.toLowerCase() : null;
}

/** Whether the user sent the item. Never without an id on both sides. */
export function isFeedbackAuthor(
  userId: string | null | undefined,
  creatorRef: string | null | undefined
): boolean {
  const user = feedbackUserRef(userId);
  return user !== null && user === feedbackUserRef(creatorRef);
}

/**
 * What the user may do with one item. Status, issue link and a reply to
 * someone else need the capability and a scope wider than their own; removing
 * needs the capability and to be the author or to have that scope.
 */
export function feedbackItemActions(
  can: FeedbackCapabilities,
  isAuthor: boolean
): FeedbackItemActions {
  const manages = isManager(feedbackScope(can));
  const mayRemove = manages || isAuthor;
  return {
    setStatus: manages && Boolean(can.canSetStatus),
    reply:
      (manages && Boolean(can.canReply)) ||
      (isAuthor && Boolean(can.canReplyOwn)),
    setIssueLink: manages && Boolean(can.canSetIssueLink),
    deleteItem: mayRemove && Boolean(can.canDelete),
    deleteImage: mayRemove && Boolean(can.canDeleteImages),
    viewImages: Boolean(can.canViewImages),
    downloadFile: Boolean(can.canDownloadFiles),
    readFile: Boolean(can.canReadFiles),
    deleteFile: mayRemove && Boolean(can.canDeleteFiles),
    isAuthor,
  };
}

/**
 * Whether to offer the feedback button. `getAvailability` asks the service
 * whether feedback is on; it is called only when the rest allows it, and a
 * call that fails, or gives no answer in time, counts as off.
 */
export async function isFeedbackAvailable({
  enabled,
  canSend,
  getAvailability,
  timeoutMs = 3000,
}: {
  /** False when the deployment has switched feedback off. */
  enabled: boolean;
  canSend: boolean;
  getAvailability: () => Promise<boolean>;
  /** How long to wait for the answer, in milliseconds, as `setTimeout` takes it. Default `3000`. */
  timeoutMs?: number;
}): Promise<boolean> {
  if (!enabled || !canSend) return false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<false>((resolve) => {
    timer = setTimeout(() => resolve(false), timeoutMs);
  });
  try {
    return (await Promise.race([getAvailability(), late])) === true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
