/**
 * The Feedback screens in an app, with made-up data and permission names. It is
 * type-checked and rendered in `feedback-screens-example.test.tsx`; the guide is
 * docs/components/feedback-wiring.md.
 *
 * In an app, `FeedbackPage` is `app/[lang]/feedback/page.tsx`, a server
 * component, and the service is a real one.
 */
import * as React from "react";
import { FeedbackList } from "@ayasofyazilim-clomerce/ui/custom/feedback-list";
import {
  feedbackAccess,
  isFeedbackAvailable,
  type FeedbackCapabilities,
} from "@ayasofyazilim-clomerce/ui/lib/feedback-access";
import type { FeedbackListItem } from "@ayasofyazilim-clomerce/ui/lib/feedback-item";
import {
  feedbackListQuery,
  type FeedbackListQuery,
} from "@ayasofyazilim-clomerce/ui/lib/feedback-list-query";

const ALEX = "aaaaaaaa-0000-4000-8000-000000000001";
const SAM = "aaaaaaaa-0000-4000-8000-000000000002";

// What the app knows of the signed-in user.
const session = {
  userId: ALEX,
  permissions: ["feedback", "feedback.send", "feedback.organisation"],
};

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
    // No `canOpen`: this app has no item page yet, so a row does not link to one.
  };
}

const ITEMS: FeedbackListItem[] = [
  {
    id: "cccccccc-0000-4000-8000-000000000001",
    title: "The report opens on the wrong month",
    text: "The report opens on the wrong month. I expected this month.",
    status: "New",
    visibility: "Public",
    module: "reports",
    creatorUserRef: SAM,
    creatorDisplayName: "Sam",
    imageCount: 1,
    creationTime: "2026-12-16T14:12:00Z",
  },
  {
    id: "cccccccc-0000-4000-8000-000000000002",
    title: "Add a dark mode",
    text: "Add a dark mode",
    status: "Planned",
    visibility: "Private",
    module: "settings",
    creatorUserRef: ALEX,
    creatorDisplayName: "Alex",
    imageCount: 0,
    creationTime: "2026-12-15T09:30:00Z",
  },
];

/** The service: it filters and pages, and checks the permissions again. */
async function loadItems(query: FeedbackListQuery) {
  const matches = ITEMS.filter(
    (item) =>
      (!query.status || item.status === query.status) &&
      (!query.module || item.module === query.module) &&
      (!query.visibility || item.visibility === query.visibility) &&
      (!query.filterCreatorUserId ||
        item.creatorUserRef === query.filterCreatorUserId)
  );
  return {
    items: matches.slice(
      query.skipCount,
      query.skipCount + query.maxResultCount
    ),
    totalCount: matches.length,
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
      moduleOptions={[
        { value: "reports", label: "Reports" },
        { value: "settings", label: "Settings" },
      ]}
    />
  );
}
