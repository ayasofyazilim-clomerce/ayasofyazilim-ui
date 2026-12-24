"use client";

import * as React from "react";
import Link from "next/link";
import {
  ExternalLinkIcon,
  GlobeIcon,
  LockIcon,
  MoreHorizontalIcon,
  Trash2Icon,
} from "lucide-react";

import { Badge } from "@ayasofyazilim-clomerce/ui/components/badge";
import { Button } from "@ayasofyazilim-clomerce/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@ayasofyazilim-clomerce/ui/components/dropdown-menu";
import { Spinner } from "@ayasofyazilim-clomerce/ui/components/spinner";
import { toast } from "@ayasofyazilim-clomerce/ui/components/sonner";
import {
  ConfirmProvider,
  useConfirm,
} from "@ayasofyazilim-clomerce/ui/custom/confirm-provider";
import { FeedbackIssueLinkDialog } from "@ayasofyazilim-clomerce/ui/custom/feedback-issue-link-dialog";
import { FeedbackItemFiles } from "@ayasofyazilim-clomerce/ui/custom/feedback-item-files";
import {
  FeedbackItemNotes,
  type FeedbackShowOnPage,
} from "@ayasofyazilim-clomerce/ui/custom/feedback-item-notes";
import { FeedbackReplyBox } from "@ayasofyazilim-clomerce/ui/custom/feedback-reply-box";
import { FeedbackStatusSelect } from "@ayasofyazilim-clomerce/ui/custom/feedback-status-select";
import { FeedbackThread } from "@ayasofyazilim-clomerce/ui/custom/feedback-thread";
import type { FeedbackItemActions } from "@ayasofyazilim-clomerce/ui/lib/feedback-access";
import {
  buildFeedbackThread,
  feedbackMessageText,
  feedbackNotesPictures,
  feedbackStatusLook,
  isSafeIssueLink,
  type FeedbackActionResult,
  type FeedbackItemDetail,
  type FeedbackReadResult,
} from "@ayasofyazilim-clomerce/ui/lib/feedback-item";
import {
  DEFAULT_FEEDBACK_ITEM_LABELS,
  type FeedbackItemLabels,
  type FeedbackLabelsInput,
} from "@ayasofyazilim-clomerce/ui/lib/feedback-labels";
import type { FeedbackStatus } from "@ayasofyazilim-clomerce/ui/lib/feedback-list-query";
import { fillTemplate } from "@ayasofyazilim-clomerce/ui/lib/fill-template";
import type { ParsedPageNotes } from "@ayasofyazilim-clomerce/ui/lib/page-notes-text";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import { useFocusAfterRemoval } from "../hooks/use-focus-after-removal.internal";
import { useFeedbackAction } from "../lib/feedback-action.internal";
import { labelOf, mergeFeedbackLabels } from "../lib/feedback-labels.internal";

export type { FeedbackActionResult, FeedbackReadResult, FeedbackShowOnPage };

/**
 * An action shows only when `actions` allows it and its callback is given. The
 * service must still check every call. After a successful call the app loads its
 * data again, inside the callback or, for a delete, in `onDeleted`.
 */
export interface FeedbackItemViewProps {
  /** Another object each time it was loaded, and only then: a saved status shows until the next one. */
  item: FeedbackItemDetail;
  /** From `feedbackItemActions`. */
  actions: FeedbackItemActions;
  /** The signed-in user's id: their entries say "You". */
  currentUserRef?: string | null;
  /** From `readFeedbackNotes(item.text)`. Without it the notes stay plain text in the message. */
  notes?: ParsedPageNotes | null;
  moduleLabel?: string | null;
  showOrganisation?: boolean;
  /** Makes "Sent from" a link. The app must have checked that it is a path of its own. */
  sentFromHref?: string | null;
  /** `drawer` inside a `FeedbackItemSheet`. */
  variant?: "page" | "drawer";
  /** The language file sizes are written in. */
  locale: string;
  /** Words a moment for the reader, in their language and time zone. */
  formatTime: (iso: string) => string;
  imageHref: (imageId: string) => string;
  fileHref: (fileId: string) => string;
  onReply?: (text: string) => Promise<FeedbackActionResult>;
  onSetStatus?: (status: FeedbackStatus) => Promise<FeedbackActionResult>;
  /** `null` removes the link. */
  onSetIssueLink?: (link: string | null) => Promise<FeedbackActionResult>;
  onRemoveImage?: (imageId: string) => Promise<FeedbackActionResult>;
  onRemoveFile?: (fileId: string) => Promise<FeedbackActionResult>;
  onReadFile?: (fileId: string) => Promise<FeedbackReadResult>;
  onDelete?: () => Promise<FeedbackActionResult>;
  /**
   * The item is deleted: load the list again and, only when `stillShown`, go to
   * it. Without that the user has left the item while the delete ran.
   */
  onDeleted?: (info: { stillShown: boolean }) => void;
  /** The id of an element that outlives the item. It gets focus when a deleted item leaves the screen. */
  focusAfterDeleteId?: string;
  showOnPage?: FeedbackShowOnPage | null;
  labels?: FeedbackLabelsInput<FeedbackItemLabels>;
}

/**
 * The notes are drawn twice and one is shown, by the room the item has: beside
 * the conversation from `@3xl`, else under the sender's words.
 */
const HIDE_INLINE_NOTES =
  "@3xl/item:[&>[data-slot=feedback-thread-after-message]]:hidden";

/**
 * How tall the notes column may be, so that all of it can be reached. The page
 * scrolls below the app's top bar; the drawer keeps 3rem for its close button.
 */
const NOTES_COLUMN_HEIGHT = {
  page: "@3xl/item:max-h-[calc(100dvh-var(--feedback-top,4rem)-2rem)]",
  drawer: "@3xl/item:max-h-[calc(100dvh-5rem)]",
};

/** One feedback item: what was sent, its files and notes, and the conversation. For a page or a drawer. */
export function FeedbackItemView(props: FeedbackItemViewProps) {
  const text = mergeFeedbackLabels(DEFAULT_FEEDBACK_ITEM_LABELS, props.labels);
  return (
    // Another item starts fresh: no draft, chosen status or open dialog of this one.
    <ConfirmProvider key={props.item.id} labels={{ cancel: text.cancel }}>
      <ItemView {...props} text={text} />
    </ConfirmProvider>
  );
}

function ItemView({
  item,
  actions,
  currentUserRef = null,
  notes = null,
  moduleLabel,
  showOrganisation = false,
  sentFromHref,
  variant = "page",
  locale,
  formatTime,
  imageHref,
  fileHref,
  onReply,
  onSetStatus,
  onSetIssueLink,
  onRemoveImage,
  onRemoveFile,
  onReadFile,
  onDelete,
  onDeleted,
  focusAfterDeleteId,
  showOnPage,
  labels,
  text,
}: FeedbackItemViewProps & { text: FeedbackItemLabels }) {
  const confirm = useConfirm();
  const articleRef = React.useRef<HTMLElement>(null);
  const titleRef = React.useRef<HTMLHeadingElement>(null);
  const deletion = useItemDeletion(text.noAnswer, focusAfterDeleteId);
  const imageRemoval = useFeedbackAction(text.noAnswer);
  const [removingImage, setRemovingImage] = React.useState<string>();

  const images = (actions.viewImages ? (item.images ?? []) : []).flatMap(
    ({ id }) => (id ? [id] : [])
  );
  const pictures = images.map((id, index) => ({
    id,
    src: imageHref(id),
    alt: fillTemplate(text.images.alt, index + 1, images.length),
  }));
  const removal = useFocusAfterRemoval({
    ids: images,
    buttonAt: (index) =>
      articleRef.current
        ?.querySelectorAll('[data-slot="feedback-thread-images"] > li')
        [index]?.querySelector("button"),
    fallback: titleRef,
  });

  async function deleteItem(call: NonNullable<typeof onDelete>) {
    if (deletion.busy || deletion.isDeleted()) return;
    const confirmed = await confirm({
      title: text.delete.title,
      description: text.delete.description,
      confirmLabel: text.delete.confirm,
      variant: "destructive",
    });
    if (!confirmed || !(await deletion.run(call))) return;
    toast.success(text.delete.done);
    onDeleted?.({ stillShown: deletion.isShown() });
  }

  async function removeImage(
    id: string,
    call: NonNullable<typeof onRemoveImage>
  ) {
    if (
      deletion.isDeleted() ||
      imageRemoval.busy ||
      removal.isRemoving(id)
    ) {
      return;
    }
    const confirmed = await confirm({
      title: text.images.removeTitle,
      description: text.images.removeDescription,
      confirmLabel: text.images.removeConfirm,
      variant: "destructive",
    });
    if (!confirmed) return;
    const removed = await imageRemoval.run(() => {
      setRemovingImage(id);
      removal.start(id);
      return call(id);
    });
    if (removed) toast.success(text.images.removed);
    else if (removed === false) removal.cancel(id);
  }

  const status = item.status ?? "New";
  const visibility = item.visibility ?? "Private";
  const { issueLink } = item;
  const sentFrom = item.url || item.page;
  const hiddenImages = actions.viewImages
    ? 0
    : (item.imageCount ?? item.images?.length ?? 0);
  const { message, entries } = buildFeedbackThread({
    item: { ...item, text: feedbackMessageText(item.text, notes) },
    currentUserRef,
    formatTime,
    images: pictures,
    labels: text,
  });
  const itemNotes = notes ? (
    <FeedbackItemNotes
      notes={notes}
      text={item.text ?? ""}
      pictures={feedbackNotesPictures({
        images: item.images,
        canView: actions.viewImages,
        imageHref,
      })}
      showOnPage={showOnPage}
      labels={labels}
    />
  ) : null;

  const conversation = (
    <>
      <header className="flex flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <h2
            ref={titleRef}
            // Gets focus when the last picture or file is removed.
            tabIndex={-1}
            dir="auto"
            className="min-w-0 flex-1 text-lg font-semibold break-words"
          >
            {item.title}
          </h2>
          {actions.deleteItem && onDelete ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={text.menu.label}
                  aria-busy={deletion.busy}
                  data-testid="feedback-item-menu"
                >
                  {deletion.busy ? (
                    <Spinner
                      aria-hidden="true"
                      aria-label={undefined}
                      role={undefined}
                    />
                  ) : (
                    <MoreHorizontalIcon aria-hidden="true" />
                  )}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  variant="destructive"
                  onSelect={() => void deleteItem(onDelete)}
                >
                  <Trash2Icon aria-hidden="true" />
                  {text.menu.delete}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {actions.setStatus && onSetStatus ? (
            <FeedbackStatusSelect
              status={status}
              onSetStatus={deletion.guard(onSetStatus)}
              loadKey={item}
              labels={labels}
            />
          ) : (
            <Badge
              variant={feedbackStatusLook(status).badge}
              data-testid="feedback-item-status"
            >
              {labelOf(text.statuses, status)}
            </Badge>
          )}
          <Badge variant="outline">
            {visibility === "Public" ? (
              <GlobeIcon aria-hidden="true" />
            ) : (
              <LockIcon aria-hidden="true" />
            )}
            {labelOf(text.visibilities, visibility)}
          </Badge>
          {issueLink ? (
            <IssueLink link={issueLink} text={text.issue} />
          ) : null}
          {actions.setIssueLink && onSetIssueLink ? (
            <FeedbackIssueLinkDialog
              issueLink={issueLink}
              onSetIssueLink={deletion.guard(onSetIssueLink)}
              labels={labels}
            />
          ) : null}
        </div>

        <div className="text-muted-foreground flex flex-wrap items-center gap-x-2 text-sm">
          {showOrganisation && item.tenantName ? (
            <span dir="auto">{item.tenantName}</span>
          ) : null}
          {moduleLabel ? <span dir="auto">{moduleLabel}</span> : null}
          {sentFrom ? (
            <span className="min-w-0 break-all">
              {text.header.sentFrom}:{" "}
              {sentFromHref ? (
                <Link
                  href={sentFromHref}
                  title={text.header.openPage}
                  dir="auto"
                  className="hover:underline"
                >
                  {sentFrom}
                </Link>
              ) : (
                <span dir="auto">{sentFrom}</span>
              )}
            </span>
          ) : null}
        </div>
      </header>

      <FeedbackItemFiles
        files={item.attachments ?? []}
        actions={actions}
        locale={locale}
        formatTime={formatTime}
        fileHref={fileHref}
        onReadFile={onReadFile && deletion.guard(onReadFile)}
        onRemoveFile={onRemoveFile && deletion.guard(onRemoveFile)}
        fallbackFocus={titleRef}
        labels={labels}
      />

      <FeedbackThread
        message={message}
        entries={entries}
        texts={text.thread}
        afterMessage={itemNotes}
        className={itemNotes ? HIDE_INLINE_NOTES : undefined}
        onRemoveImage={
          // Without the pictures there is none to choose.
          actions.deleteImage && actions.viewImages && onRemoveImage
            ? ({ id }) => void removeImage(id, deletion.guard(onRemoveImage))
            : undefined
        }
        removingImageId={imageRemoval.busy ? removingImage : undefined}
        composer={
          actions.reply && onReply ? (
            <FeedbackReplyBox
              onReply={deletion.guard(onReply)}
              isAuthor={actions.isAuthor}
              labels={labels}
            />
          ) : undefined
        }
      />
      {hiddenImages > 0 ? (
        <p className="text-muted-foreground text-sm">
          {fillTemplate(text.images.hidden, hiddenImages)}
        </p>
      ) : null}
    </>
  );

  return (
    <article
      ref={articleRef}
      aria-busy={deletion.busy}
      className="flex flex-col gap-4"
      data-slot="feedback-item"
    >
      {itemNotes ? (
        <div className="@container/item">
          <div className="grid gap-6 @3xl/item:grid-cols-[minmax(0,1fr)_24rem]">
            <div className="flex min-w-0 flex-col gap-4">{conversation}</div>
            <div
              data-slot="feedback-item-notes-column"
              className={cn(
                "hidden min-w-0 @3xl/item:sticky @3xl/item:top-4 @3xl/item:block @3xl/item:self-start @3xl/item:overflow-y-auto",
                NOTES_COLUMN_HEIGHT[variant]
              )}
            >
              {itemNotes}
            </div>
          </div>
        </div>
      ) : (
        conversation
      )}
    </article>
  );
}

/**
 * The delete of the item. Once it worked, `guard` makes every other callback do
 * nothing until the item leaves the screen, and focus then goes to `focusId`.
 */
function useItemDeletion(noAnswer: string, focusId: string | undefined) {
  const { busy, run } = useFeedbackAction(noAnswer);
  const deleted = React.useRef(false);
  const onScreen = React.useRef(true);
  const focusTarget = React.useRef(focusId);
  React.useEffect(() => {
    focusTarget.current = focusId;
  });

  function moveFocus() {
    const active = document.activeElement;
    if (!focusTarget.current || (active && active !== document.body)) return;
    document.getElementById(focusTarget.current)?.focus();
  }

  React.useEffect(() => {
    onScreen.current = true;
    return () => {
      onScreen.current = false;
      if (deleted.current) moveFocus();
    };
  }, []);

  return {
    busy,
    isDeleted: () => deleted.current,
    isShown: () => onScreen.current,
    run: async (call: () => Promise<FeedbackActionResult>) => {
      const done = await run(call);
      if (done) {
        deleted.current = true;
        // The callback itself has left the item.
        if (!onScreen.current) moveFocus();
      }
      return done;
    },
    guard:
      <A extends unknown[], R>(call: (...args: A) => Promise<R>) =>
      (...args: A): Promise<R | { ok: false }> =>
        deleted.current ? Promise.resolve({ ok: false }) : call(...args),
  };
}

function IssueLink({
  link,
  text,
}: {
  link: string;
  text: FeedbackItemLabels["issue"];
}) {
  if (!isSafeIssueLink(link)) {
    return (
      <Badge variant="outline" className="max-w-full">
        <span title={link} className="truncate">
          {link}
        </span>
      </Badge>
    );
  }
  // As the browser reads it, so that what is shown is what opens.
  const { href, host } = new URL(link);
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title={href}
      aria-label={`${text.label}: ${href} (${text.open})`}
      className="focus-visible:ring-ring/50 max-w-full rounded-md focus-visible:ring-[3px] focus-visible:outline-none"
    >
      <Badge variant="outline" className="hover:bg-accent max-w-full">
        <ExternalLinkIcon aria-hidden="true" />
        <span className="truncate">
          {text.label} · {host}
        </span>
      </Badge>
    </a>
  );
}
