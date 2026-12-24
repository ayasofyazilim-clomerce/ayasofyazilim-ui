"use client";

import * as React from "react";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@ayasofyazilim-clomerce/ui/components/select";
import { toast } from "@ayasofyazilim-clomerce/ui/components/sonner";
import type { FeedbackActionResult } from "@ayasofyazilim-clomerce/ui/lib/feedback-item";
import {
  DEFAULT_FEEDBACK_ITEM_LABELS,
  type FeedbackItemLabels,
  type FeedbackLabelsInput,
} from "@ayasofyazilim-clomerce/ui/lib/feedback-labels";
import {
  FEEDBACK_STATUSES,
  type FeedbackStatus,
} from "@ayasofyazilim-clomerce/ui/lib/feedback-list-query";
import { fillTemplate } from "@ayasofyazilim-clomerce/ui/lib/fill-template";
import { useFeedbackAction } from "../lib/feedback-action.internal";
import { labelOf, mergeFeedbackLabels } from "../lib/feedback-labels.internal";

export interface FeedbackStatusSelectProps {
  /** A `FeedbackStatus`; one that is not known shows its raw name. */
  status: string;
  onSetStatus: (status: FeedbackStatus) => Promise<FeedbackActionResult>;
  /**
   * Anything that is another value each time `status` was loaded again, such as
   * the item object. A saved choice then gives way to `status`, also when that
   * is still the old one. Without it, or when a data cache keeps the same object
   * because nothing changed, the choice shows until `status` changes.
   */
  loadKey?: unknown;
  labels?: FeedbackLabelsInput<FeedbackItemLabels>;
}

/**
 * A feedback item's status as a select that saves at once. The chosen status
 * shows while it saves; when that fails, the old one comes back.
 */
export function FeedbackStatusSelect({
  status,
  onSetStatus,
  loadKey,
  labels,
}: FeedbackStatusSelectProps) {
  const text = mergeFeedbackLabels(DEFAULT_FEEDBACK_ITEM_LABELS, labels);
  const { busy, run } = useFeedbackAction(text.noAnswer);
  const [open, setOpen] = React.useState(false);
  // What was chosen, until the status is loaded again.
  const [chosen, setChosen] = React.useState<FeedbackStatus | null>(null);
  const [seen, setSeen] = React.useState(status);
  if (seen !== status) {
    setSeen(status);
    setChosen(null);
  }
  const [seenLoad, setSeenLoad] = React.useState(() => loadKey);
  if (!Object.is(seenLoad, loadKey)) {
    setSeenLoad(() => loadKey);
    // What arrives while it saves may be from before.
    if (!busy) setChosen(null);
  }
  const value = chosen ?? status;
  const nameOf = (name: string) => labelOf(text.statuses, name);

  async function change(next: FeedbackStatus) {
    if (next === value) return;
    const saved = await run(() => {
      setChosen(next);
      return onSetStatus(next);
    });
    if (saved) {
      toast.success(fillTemplate(text.status.saved, nameOf(next)));
    } else if (saved === false) {
      setChosen(null);
    }
  }

  return (
    <Select
      value={value}
      onValueChange={(next) => void change(next as FeedbackStatus)}
      open={open}
      onOpenChange={(next) => setOpen(next && !busy)}
    >
      {/* Not `disabled` while it saves: that would take the focus away. */}
      <SelectTrigger
        size="sm"
        className="w-auto min-w-36 aria-disabled:opacity-50"
        aria-label={text.status.label}
        aria-busy={busy}
        aria-disabled={busy}
        data-testid="feedback-status-select"
      >
        <SelectValue>{nameOf(value)}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {FEEDBACK_STATUSES.map((option) => (
          <SelectItem key={option} value={option}>
            {text.statuses[option]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
