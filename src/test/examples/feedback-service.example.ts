/**
 * A made-up feedback service, in memory. In an app these are its server actions
 * and API calls; a real service checks the user's permissions in each of them.
 */
import type { FeedbackItemDetail } from "@ayasofyazilim-clomerce/ui/lib/feedback-item";
import type { FeedbackListQuery } from "@ayasofyazilim-clomerce/ui/lib/feedback-list-query";

export const ALEX = "aaaaaaaa-0000-4000-8000-000000000001";
const SAM = "aaaaaaaa-0000-4000-8000-000000000002";

let items: FeedbackItemDetail[] = [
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
    images: [
      {
        id: "dddddddd-0000-4000-8000-000000000001",
        fileName: "report.png",
        mimeType: "image/png",
      },
    ],
    attachments: [
      {
        id: "eeeeeeee-0000-4000-8000-000000000001",
        fileName: "report.csv",
        mimeType: "text/csv",
        sizeBytes: 1536,
      },
    ],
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

export async function loadItems(query: FeedbackListQuery) {
  const matches = items.filter(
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

export async function loadItem(id: string): Promise<FeedbackItemDetail | null> {
  return items.find((item) => item.id === id) ?? null;
}

type Answer = { status: number; message?: string };

async function change(
  id: string,
  changed: (item: FeedbackItemDetail) => Partial<FeedbackItemDetail>
): Promise<Answer> {
  if (!items.some((item) => item.id === id)) {
    return { status: 404, message: "This feedback is gone." };
  }
  items = items.map((item) =>
    item.id === id ? { ...item, ...changed(item) } : item
  );
  return { status: 200 };
}

export const sendReply = (id: string, text: string) =>
  change(id, ({ replies }) => ({
    replies: [
      ...(replies ?? []),
      {
        id: String(replies?.length ?? 0),
        time: "2026-12-17T08:00:00Z",
        text,
        authorUserRef: ALEX,
        authorDisplayName: "Alex",
      },
    ],
  }));

export const saveStatus = (id: string, status: string) =>
  change(id, () => ({ status }));

export const deleteFile = (id: string, fileId: string) =>
  change(id, ({ attachments }) => ({
    attachments: attachments?.filter((file) => file.id !== fileId),
  }));

export async function readFile(
  id: string,
  fileId: string
): Promise<Answer & { text?: string; truncated?: boolean }> {
  const item = await loadItem(id);
  if (!item?.attachments?.some((file) => file.id === fileId)) {
    return { status: 404, message: "This file is gone." };
  }
  return { status: 200, text: "month,total\nDecember,12", truncated: false };
}

export async function deleteItem(id: string): Promise<Answer> {
  items = items.filter((item) => item.id !== id);
  return { status: 200 };
}
