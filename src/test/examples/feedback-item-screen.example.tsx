"use client";

/**
 * The app's client component around the item (see feedback-screens.example.tsx):
 * a server page cannot pass the functions that `FeedbackItemView` needs.
 */
import * as React from "react";
import { useRouter } from "next/navigation";
import {
  FeedbackItemView,
  type FeedbackActionResult,
  type FeedbackItemViewProps,
} from "@ayasofyazilim-clomerce/ui/custom/feedback-item-view";
import {
  deleteFile,
  deleteItem,
  readFile,
  saveStatus,
  sendReply,
} from "./feedback-service.example";

const TIME: Intl.DateTimeFormatOptions = {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
};

export function FeedbackItemScreen({
  item,
  listHref,
  locale,
  ...data
}: Pick<
  FeedbackItemViewProps,
  | "item"
  | "actions"
  | "currentUserRef"
  | "notes"
  | "moduleLabel"
  | "locale"
  | "variant"
> & { listHref: string }) {
  const router = useRouter();
  const id = item.id ?? "";

  /** The service's answer as the library takes it. A success loads the page's data again. */
  async function answer(
    call: Promise<{ status: number; message?: string }>
  ): Promise<FeedbackActionResult> {
    const { status, message } = await call;
    if (status !== 200) return { ok: false, message };
    router.refresh();
    return { ok: true };
  }

  return (
    <FeedbackItemView
      {...data}
      item={item}
      locale={locale}
      formatTime={(iso) =>
        new Intl.DateTimeFormat(locale, TIME).format(new Date(iso))
      }
      imageHref={(imageId) => `/api/feedback/${id}/images/${imageId}`}
      fileHref={(fileId) => `/api/feedback/${id}/files/${fileId}`}
      onReply={(text) => answer(sendReply(id, text))}
      onSetStatus={(status) => answer(saveStatus(id, status))}
      onRemoveFile={(fileId) => answer(deleteFile(id, fileId))}
      onReadFile={async (fileId) => {
        const { status, message, text = "", truncated } = await readFile(
          id,
          fileId
        );
        if (status === 200) return { ok: true, text, truncated };
        return { ok: false, message, noText: status === 415 };
      }}
      onDelete={async () => {
        const { status, message } = await deleteItem(id);
        return status === 200 ? { ok: true } : { ok: false, message };
      }}
      onDeleted={({ stillShown }) => {
        // Not when the user has gone to another page in the meantime.
        if (stillShown) router.push(listHref);
        router.refresh();
      }}
      // An element of the layout, which stays when the item goes.
      focusAfterDeleteId="feedback-area"
    />
  );
}
