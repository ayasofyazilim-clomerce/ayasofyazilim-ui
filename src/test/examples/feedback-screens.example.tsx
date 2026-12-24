/**
 * The Feedback screens in an app, with made-up data and permission names. It is
 * type-checked and rendered in `feedback-screens-example.test.tsx`; the guide is
 * docs/components/feedback-wiring.md.
 *
 * In an app, `FeedbackPage` is `app/[lang]/feedback/page.tsx` and
 * `FeedbackItemPage` is `app/[lang]/feedback/[id]/page.tsx`, both server
 * components, and the service is a real one.
 */
import * as React from "react";
import { FeedbackList } from "@ayasofyazilim-clomerce/ui/custom/feedback-list";
import {
  canOpenFeedbackItem,
  feedbackAccess,
  feedbackItemActions,
  isFeedbackAuthor,
  isFeedbackAvailable,
  type FeedbackCapabilities,
} from "@ayasofyazilim-clomerce/ui/lib/feedback-access";
import {
  feedbackModuleLabel,
  readFeedbackNotes,
} from "@ayasofyazilim-clomerce/ui/lib/feedback-item";
import {
  feedbackListQuery,
  isFeedbackId,
} from "@ayasofyazilim-clomerce/ui/lib/feedback-list-query";
import { FeedbackItemScreen } from "./feedback-item-screen.example";
import { ALEX, loadItem, loadItems } from "./feedback-service.example";

// What the app knows of the signed-in user.
const session = {
  userId: ALEX,
  permissions: [
    "feedback",
    "feedback.send",
    "feedback.organisation",
    "feedback.reply",
    "feedback.status",
  ],
};

const MODULES = [
  { value: "reports", label: "Reports" },
  { value: "settings", label: "Settings" },
];

/** The app's permissions as capabilities. What is left out is a "no". */
export function feedbackCapabilities(
  permissions: readonly string[]
): FeedbackCapabilities {
  const has = (name: string) => permissions.includes(name);
  // The rules cannot check the base permission, so these four include it.
  const base = has("feedback");
  return {
    canSeeOwn: base,
    canSeeOrganisation: base && has("feedback.organisation"),
    canSeeAll: base && has("feedback.all"),
    canSend: base && has("feedback.send"),
    canList: base,
    canOpen: base,
    canReply: has("feedback.reply"),
    canReplyOwn: base,
    canSetStatus: has("feedback.status"),
    canDelete: base,
    canDeleteFiles: base,
    canViewImages: base,
    canDownloadFiles: base,
    canReadFiles: base,
  };
}

/** Whether to show the feedback button. */
export function showFeedbackButton() {
  return isFeedbackAvailable({
    enabled: true,
    canSend: Boolean(feedbackCapabilities(session.permissions).canSend),
    getAvailability: async () => {
      const answer = await Promise.resolve({ isEnabled: true });
      return answer.isEnabled === true;
    },
  });
}

export async function FeedbackPage({
  params,
  searchParams,
}: {
  params: Promise<{ lang: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { lang } = await params;
  const access = feedbackAccess(feedbackCapabilities(session.permissions));
  const { view, query } = feedbackListQuery({
    params: await searchParams,
    access,
    userId: session.userId,
  });
  if (!view) return <p>You have no access to feedback.</p>;

  const { items, totalCount } = await loadItems(query);
  return (
    <FeedbackList
      items={items}
      totalCount={totalCount}
      access={access}
      view={view}
      query={query}
      basePath={`/${lang}/feedback`}
      currentUserRef={session.userId}
      localization={{ lang, locale: "en-GB", timeZone: "UTC" }}
      moduleOptions={MODULES}
    />
  );
}

export async function FeedbackItemPage({
  params,
}: {
  params: Promise<{ lang: string; id: string }>;
}) {
  const { lang, id } = await params;
  const can = feedbackCapabilities(session.permissions);
  const item =
    canOpenFeedbackItem(can) && isFeedbackId(id) ? await loadItem(id) : null;
  if (!item) return <p>There is no such feedback.</p>;

  // Plain data only: the functions are in the client component.
  return (
    <FeedbackItemScreen
      item={item}
      actions={feedbackItemActions(
        can,
        isFeedbackAuthor(session.userId, item.creatorUserRef)
      )}
      currentUserRef={session.userId}
      notes={readFeedbackNotes(item.text)}
      moduleLabel={item.module && feedbackModuleLabel(MODULES, item.module)}
      listHref={`/${lang}/feedback`}
      locale="en-GB"
    />
  );
}
