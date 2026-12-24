"use client";

import * as React from "react";
import { CopyIcon } from "lucide-react";

import { Button } from "@ayasofyazilim-clomerce/ui/components/button";
import { toast } from "@ayasofyazilim-clomerce/ui/components/sonner";
import {
  FeedbackNotesView,
  type FeedbackNotesViewPicture,
} from "@ayasofyazilim-clomerce/ui/custom/feedback-notes-view";
import { useCopyToClipboard } from "@ayasofyazilim-clomerce/ui/hooks/use-copy-to-clipboard";
import {
  DEFAULT_FEEDBACK_ITEM_LABELS,
  type FeedbackItemLabels,
  type FeedbackLabelsInput,
} from "@ayasofyazilim-clomerce/ui/lib/feedback-labels";
import { fillTemplate } from "@ayasofyazilim-clomerce/ui/lib/fill-template";
import { pathOf } from "@ayasofyazilim-clomerce/ui/lib/page-notes";
import type {
  ParsedPageNote,
  ParsedPageNotes,
} from "@ayasofyazilim-clomerce/ui/lib/page-notes-text";
import { mergeFeedbackLabels } from "../lib/feedback-labels.internal";

/** "Show on page": `path` is the page the item was sent from, as it is in the address bar. */
export interface FeedbackShowOnPage {
  path: string;
  onShow: (note: ParsedPageNote) => void;
}

export interface FeedbackItemNotesProps {
  /** From `readFeedbackNotes`. */
  notes: ParsedPageNotes;
  /** The item's text as it was sent. */
  text: string;
  /** From `feedbackNotesPictures`. */
  pictures?: readonly FeedbackNotesViewPicture[];
  /** Adds a "Show on page" link to the notes made on that page. */
  showOnPage?: FeedbackShowOnPage | null;
  labels?: FeedbackLabelsInput<FeedbackItemLabels>;
}

/** The notes sent with a feedback item: a map and cards, then the text as it was sent. */
export function FeedbackItemNotes({
  notes,
  text,
  pictures,
  showOnPage,
  labels,
}: FeedbackItemNotesProps) {
  const { notes: words } = mergeFeedbackLabels(
    DEFAULT_FEEDBACK_ITEM_LABELS,
    labels
  );
  const headingId = React.useId();
  const { copy } = useCopyToClipboard();
  // The notes write a segment that looks like an id as `:id`, so the item's own
  // address is written that way too before they are compared.
  const shownPath = showOnPage ? pathOf(showOnPage.path) : null;

  async function copyText() {
    if (await copy(text)) toast.success(words.copied);
    else toast.error(words.copyFailed);
  }

  return (
    <aside
      aria-labelledby={headingId}
      className="flex min-w-0 flex-col gap-3"
      data-slot="feedback-item-notes"
    >
      <h3 id={headingId} className="text-sm font-semibold">
        {fillTemplate(words.heading, notes.notes.length)}
      </h3>
      <FeedbackNotesView
        notes={notes}
        pictures={pictures}
        labels={words.view}
        onShow={showOnPage?.onShow}
        canShow={(note) => (note.path ?? notes.path) === shownPath}
      />
      <details className="rounded-lg border">
        <summary className="focus-visible:ring-ring/50 cursor-pointer rounded-lg px-3 py-2 text-sm font-medium focus-visible:ring-[3px] focus-visible:outline-none">
          {words.asSent}
        </summary>
        <div className="flex flex-col gap-2 border-t p-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="self-end"
            onClick={() => void copyText()}
          >
            <CopyIcon aria-hidden="true" />
            {words.copy}
          </Button>
          <div
            role="region"
            tabIndex={0}
            aria-label={words.asSent}
            className="bg-muted focus-visible:ring-ring/50 max-h-80 overflow-auto rounded-md p-3 focus-visible:ring-[3px] focus-visible:outline-none"
          >
            <pre
              dir="auto"
              className="font-mono text-xs break-words whitespace-pre-wrap"
            >
              {text}
            </pre>
          </div>
        </div>
      </details>
    </aside>
  );
}
