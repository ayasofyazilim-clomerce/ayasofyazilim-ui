"use client";

import * as React from "react";
import { SendIcon } from "lucide-react";

import { Button } from "@ayasofyazilim-clomerce/ui/components/button";
import { toast } from "@ayasofyazilim-clomerce/ui/components/sonner";
import { Textarea } from "@ayasofyazilim-clomerce/ui/components/textarea";
import type { FeedbackActionResult } from "@ayasofyazilim-clomerce/ui/lib/feedback-item";
import {
  DEFAULT_FEEDBACK_ITEM_LABELS,
  type FeedbackItemLabels,
  type FeedbackLabelsInput,
} from "@ayasofyazilim-clomerce/ui/lib/feedback-labels";
import { useFeedbackAction } from "../lib/feedback-action.internal";
import { mergeFeedbackLabels } from "../lib/feedback-labels.internal";

export interface FeedbackReplyBoxProps {
  /** Sends the reply. The text stays in the box when it fails. */
  onReply: (text: string) => Promise<FeedbackActionResult>;
  /** The user sent the item, so this is not a reply "to the sender". */
  isAuthor?: boolean;
  labels?: FeedbackLabelsInput<FeedbackItemLabels>;
}

/** The reply box under a feedback item. Ctrl+Enter or Cmd+Enter sends. */
export function FeedbackReplyBox({
  onReply,
  isAuthor = false,
  labels,
}: FeedbackReplyBoxProps) {
  const text = mergeFeedbackLabels(DEFAULT_FEEDBACK_ITEM_LABELS, labels);
  const [value, setValue] = React.useState("");
  const hintId = React.useId();
  const { busy, run } = useFeedbackAction(text.noAnswer);
  const body = value.trim();

  async function send() {
    if (!body) return;
    if (await run(() => onReply(body))) {
      setValue("");
      toast.success(text.reply.sent);
    }
  }

  return (
    <form
      aria-busy={busy}
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
    >
      {/* Nothing here is ever `disabled`: that would take the focus away. */}
      <Textarea
        dir="auto"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          if (
            event.key === "Enter" &&
            (event.ctrlKey || event.metaKey) &&
            !event.nativeEvent.isComposing
          ) {
            event.preventDefault();
            void send();
          }
        }}
        readOnly={busy}
        rows={3}
        placeholder={text.reply.placeholder}
        aria-label={isAuthor ? text.reply.labelOwn : text.reply.label}
        aria-describedby={hintId}
        className="read-only:opacity-50"
        data-testid="feedback-reply-text"
      />
      <div className="flex items-center justify-between gap-3">
        <span id={hintId} className="text-muted-foreground text-xs">
          {text.reply.hint}
        </span>
        <Button
          type="submit"
          size="sm"
          aria-disabled={!body || busy}
          className="aria-disabled:opacity-50"
          data-testid="feedback-reply-send"
        >
          <SendIcon className="rtl:-scale-x-100" aria-hidden="true" />
          {text.reply.send}
        </Button>
      </div>
    </form>
  );
}
