"use client";

import * as React from "react";
import { ArrowRightLeftIcon, MessageSquareIcon, XIcon } from "lucide-react";
import { Spinner } from "@ayasofyazilim-clomerce/ui/components/spinner";
import {
  Timeline,
  TimelineContent,
  TimelineDate,
  TimelineHeader,
  TimelineIndicator,
  TimelineItem,
  TimelineSeparator,
  TimelineTitle,
  type TimelineTone,
} from "@ayasofyazilim-clomerce/ui/custom/timeline";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";

/** A picture sent with the message. The app decides what `src` is; the thread never fetches. */
export interface FeedbackThreadImage {
  /** Unique in the message. */
  id: string;
  /** What the thumbnail shows. */
  src: string;
  /** Describes the picture for screen readers. */
  alt: string;
  /** Where "open larger" goes. Default: `src`. It opens in a new tab. */
  href?: string;
}

/** The first message of the thread: what the person sent. */
export interface FeedbackThreadMessage {
  /** The sender's name, or a word such as "You". */
  who: string;
  /** The time as the reader should see it ("16 Dec 2026, 14:12"). */
  time: string;
  /** A machine-readable time (`2026-12-16T14:12:00Z`) for the `time` element. */
  dateTime?: string;
  /** The text. Line breaks are kept. */
  text: string;
  images?: FeedbackThreadImage[];
}

/** A reply under the message. */
export interface FeedbackThreadReply {
  kind: "reply";
  /** Unique in the thread. */
  id: string;
  who: string;
  time: string;
  dateTime?: string;
  text: string;
}

/** An event in the item's life, such as a new status. It has no text of its own. */
export interface FeedbackThreadEvent {
  kind: "event";
  /** Unique in the thread. */
  id: string;
  who: string;
  /** What they did, after their name: "changed the status from New to Under review". */
  action: string;
  time: string;
  dateTime?: string;
  /** The indicator's colour. Say what the tone means in `action` too. */
  tone?: TimelineTone;
}

export type FeedbackThreadEntry = FeedbackThreadReply | FeedbackThreadEvent;

export interface FeedbackThreadTexts {
  /** Names the list of replies and events for screen readers. */
  conversation: string;
  /** Names the row of pictures for screen readers. */
  images: string;
  /** Said by screen readers after a picture's description: where the link goes. */
  openImage: string;
  /** Names the button that removes a picture, after the picture's description. */
  removeImage: string;
  /** Shown when there are no replies or events. */
  empty: string;
}

const DEFAULT_TEXTS: FeedbackThreadTexts = {
  conversation: "Replies and changes",
  images: "Images",
  openImage: "Opens larger in a new tab",
  removeImage: "Remove image",
  empty: "No replies yet.",
};

export interface FeedbackThreadProps {
  message: FeedbackThreadMessage;
  /** Oldest first. The thread shows them in the order given. */
  entries: FeedbackThreadEntry[];
  /** Replaces any of the English texts. */
  texts?: Partial<FeedbackThreadTexts>;
  /**
   * Called to remove a picture. The remove button shows on each picture only when this is given, so an app that may
   * not remove pictures leaves it out.
   */
  onRemoveImage?: (image: FeedbackThreadImage) => void;
  /** The picture that is being removed: its button shows a spinner. */
  removingImageId?: string | null;
  /**
   * Between what the person sent (their words and pictures) and the replies: whatever the app has to say about the
   * message, such as the notes the sender made on a page. Left out, nothing is drawn.
   */
  afterMessage?: React.ReactNode;
  /** Under the thread: the app's reply box. Left out when the person may not reply. */
  composer?: React.ReactNode;
  className?: string;
}

/** A text that wraps and keeps the line breaks of what was typed. */
const BODY = "min-w-0 break-words whitespace-pre-wrap";

function Thumbnails({
  images,
  texts,
  onRemoveImage,
  removingImageId,
}: {
  images: FeedbackThreadImage[];
  texts: FeedbackThreadTexts;
  removingImageId?: string | null;
  onRemoveImage?: (image: FeedbackThreadImage) => void;
}) {
  return (
    <ul
      aria-label={texts.images}
      className="m-0 flex list-none flex-wrap gap-2 p-0"
      data-slot="feedback-thread-images"
    >
      {images.map((image) => (
        <li key={image.id} className="relative">
          <a
            aria-label={`${image.alt}. ${texts.openImage}`}
            className="focus-visible:ring-ring/50 block overflow-hidden rounded-md border focus-visible:ring-[3px] focus-visible:outline-none"
            href={image.href ?? image.src}
            rel="noopener noreferrer"
            target="_blank"
          >
            {/* The address comes from the app, often a route that redirects, so a loader is no use. */}
            <img
              alt=""
              className="h-24 w-32 object-cover"
              loading="lazy"
              src={image.src}
            />
          </a>
          {onRemoveImage ? (
            <button
              aria-busy={image.id === removingImageId || undefined}
              aria-label={`${texts.removeImage}: ${image.alt}`}
              className="bg-background/90 text-foreground hover:bg-background focus-visible:ring-ring/50 absolute top-1 right-1 flex size-6 items-center justify-center rounded-full border focus-visible:ring-[3px] focus-visible:outline-none"
              onClick={() => onRemoveImage(image)}
              type="button"
            >
              {image.id === removingImageId ? (
                <Spinner
                  aria-hidden="true"
                  aria-label={undefined}
                  className="size-3.5"
                  role={undefined}
                />
              ) : (
                <XIcon aria-hidden="true" className="size-3.5" />
              )}
            </button>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

/**
 * A feedback item's conversation: the message that was sent, with its pictures, then the replies and the events
 * (a new status) in the order they happened, and a slot for the reply box. It takes everything as props and fetches
 * nothing; the app words the times, the names and the events.
 */
function FeedbackThread({
  message,
  entries,
  texts: textsProp,
  onRemoveImage,
  removingImageId,
  afterMessage,
  composer,
  className,
}: FeedbackThreadProps) {
  const texts = { ...DEFAULT_TEXTS, ...textsProp };
  return (
    <div
      className={cn("flex min-w-0 flex-col gap-4", className)}
      data-slot="feedback-thread"
    >
      <article
        className="flex min-w-0 flex-col gap-2"
        data-slot="feedback-thread-message"
      >
        <header className="flex flex-wrap items-baseline gap-x-2 text-sm">
          <span className="font-medium" dir="auto">
            {message.who}
          </span>
          <time className="text-muted-foreground" dateTime={message.dateTime}>
            {message.time}
          </time>
        </header>
        <p className={cn(BODY, "text-sm")} dir="auto">
          {message.text}
        </p>
        {message.images?.length ? (
          <Thumbnails
            images={message.images}
            onRemoveImage={onRemoveImage}
            removingImageId={removingImageId}
            texts={texts}
          />
        ) : null}
      </article>
      {afterMessage ? (
        <div data-slot="feedback-thread-after-message">{afterMessage}</div>
      ) : null}
      {entries.length ? (
        <Timeline
          aria-label={texts.conversation}
          indicatorSize="lg"
          role="list"
        >
          {entries.map((entry) => (
            <TimelineItem
              data-kind={entry.kind}
              key={entry.id}
              role="listitem"
            >
              <TimelineIndicator
                tone={entry.kind === "event" ? entry.tone : "muted"}
              >
                {entry.kind === "event" ? (
                  <ArrowRightLeftIcon />
                ) : (
                  <MessageSquareIcon />
                )}
              </TimelineIndicator>
              <TimelineSeparator />
              <TimelineHeader>
                <TimelineTitle className="text-sm">
                  <span className="font-medium" dir="auto">
                    {entry.who}
                  </span>
                  {entry.kind === "event" ? (
                    <span className="text-muted-foreground font-normal">
                      {" "}
                      {entry.action}
                    </span>
                  ) : null}
                </TimelineTitle>
                <TimelineDate asChild>
                  <time dateTime={entry.dateTime}>{entry.time}</time>
                </TimelineDate>
              </TimelineHeader>
              {entry.kind === "reply" ? (
                <TimelineContent
                  className="bg-muted text-foreground mt-1 rounded-lg px-3 py-2 text-sm"
                  dir="auto"
                >
                  <span className={BODY}>{entry.text}</span>
                </TimelineContent>
              ) : null}
            </TimelineItem>
          ))}
        </Timeline>
      ) : (
        <p className="text-muted-foreground m-0 text-sm">{texts.empty}</p>
      )}
      {composer ? (
        <div data-slot="feedback-thread-composer">{composer}</div>
      ) : null}
    </div>
  );
}

export { FeedbackThread, DEFAULT_TEXTS as DEFAULT_FEEDBACK_THREAD_TEXTS };
