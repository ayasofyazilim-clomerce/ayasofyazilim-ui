"use client";

import * as React from "react";
import { LinkIcon } from "lucide-react";

import { Button } from "@ayasofyazilim-clomerce/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@ayasofyazilim-clomerce/ui/components/dialog";
import { Input } from "@ayasofyazilim-clomerce/ui/components/input";
import { Label } from "@ayasofyazilim-clomerce/ui/components/label";
import { toast } from "@ayasofyazilim-clomerce/ui/components/sonner";
import {
  parseFeedbackIssueLink,
  type FeedbackActionResult,
} from "@ayasofyazilim-clomerce/ui/lib/feedback-item";
import {
  DEFAULT_FEEDBACK_ITEM_LABELS,
  type FeedbackItemLabels,
  type FeedbackLabelsInput,
} from "@ayasofyazilim-clomerce/ui/lib/feedback-labels";
import { useFeedbackAction } from "../lib/feedback-action.internal";
import { mergeFeedbackLabels } from "../lib/feedback-labels.internal";

export interface FeedbackIssueLinkDialogProps {
  issueLink?: string | null;
  /** `null` removes the link. The dialog stays open with its input when it fails. */
  onSetIssueLink: (link: string | null) => Promise<FeedbackActionResult>;
  labels?: FeedbackLabelsInput<FeedbackItemLabels>;
}

/** A button and its dialog that link a feedback item to the issue that tracks it. */
export function FeedbackIssueLinkDialog({
  issueLink,
  onSetIssueLink,
  labels,
}: FeedbackIssueLinkDialogProps) {
  const text = mergeFeedbackLabels(DEFAULT_FEEDBACK_ITEM_LABELS, labels);
  const [open, setOpen] = React.useState(false);
  const [value, setValue] = React.useState("");
  const [invalid, setInvalid] = React.useState(false);
  const { busy, run } = useFeedbackAction(text.noAnswer);
  const fieldId = React.useId();
  const errorId = React.useId();

  function changeOpen(next: boolean) {
    if (busy) return;
    setOpen(next);
    if (next) {
      // Start from what is stored, not from an earlier try.
      setValue(issueLink ?? "");
      setInvalid(false);
    }
  }

  async function save(input: string) {
    const parsed = parseFeedbackIssueLink(input);
    if (!parsed.ok) {
      setInvalid(true);
      return;
    }
    if (await run(() => onSetIssueLink(parsed.value))) {
      setOpen(false);
      toast.success(parsed.value ? text.issue.saved : text.issue.removed);
    }
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" data-testid="feedback-issue-link">
          <LinkIcon aria-hidden="true" />
          {issueLink ? text.issue.change : text.issue.add}
        </Button>
      </DialogTrigger>
      <DialogContent closeLabel={text.issue.close}>
        {/* Nothing here is `disabled` while it saves: that would take the focus away. */}
        <form
          noValidate
          aria-busy={busy}
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void save(value);
          }}
        >
          <DialogHeader>
            <DialogTitle>{text.issue.title}</DialogTitle>
            <DialogDescription>{text.issue.description}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Label htmlFor={fieldId}>{text.issue.field}</Label>
            <Input
              id={fieldId}
              dir="ltr"
              value={value}
              onChange={(event) => {
                setValue(event.target.value);
                setInvalid(false);
              }}
              readOnly={busy}
              inputMode="url"
              autoComplete="off"
              placeholder={text.issue.placeholder}
              aria-invalid={invalid}
              aria-describedby={invalid ? errorId : undefined}
              className="read-only:opacity-50"
            />
            {invalid ? (
              <p id={errorId} role="alert" className="text-destructive text-sm">
                {text.issue.invalid}
              </p>
            ) : null}
          </div>
          <DialogFooter className="*:aria-disabled:opacity-50">
            {issueLink ? (
              <Button
                type="button"
                variant="ghost"
                className="text-destructive hover:text-destructive sm:me-auto"
                aria-disabled={busy}
                onClick={() => void save("")}
              >
                {text.issue.remove}
              </Button>
            ) : null}
            <Button
              type="button"
              variant="outline"
              aria-disabled={busy}
              onClick={() => changeOpen(false)}
            >
              {text.cancel}
            </Button>
            <Button type="submit" aria-disabled={busy}>
              {text.issue.save}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
