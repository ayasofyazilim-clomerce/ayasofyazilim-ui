import { X } from "lucide-react";
import Link from "next/link";

import { Badge } from "@ayasofyazilim-clomerce/ui/components/badge";

export interface FeedbackSenderChipProps {
  /** Such as "Sent by Sam". */
  text: string;
  /** The accessible name of the link that removes the sender. */
  clearLabel: string;
  /** The address of the same list without the sender. */
  clearHref: string;
}

/** The sender a feedback list is narrowed to, with a link that removes it. */
export function FeedbackSenderChip({
  text,
  clearLabel,
  clearHref,
}: FeedbackSenderChipProps) {
  return (
    <div>
      <Badge
        variant="secondary"
        className="max-w-full gap-1.5 py-0.5 pe-0.5 text-sm"
      >
        <span dir="auto" title={text} className="truncate">
          {text}
        </span>
        <Link
          href={clearHref}
          aria-label={clearLabel}
          title={clearLabel}
          data-testid="feedback-clear-sender"
          className="hover:bg-background/60 focus-visible:ring-ring shrink-0 rounded-full p-1 outline-none focus-visible:ring-2"
        >
          <X className="size-4" aria-hidden="true" />
        </Link>
      </Badge>
    </div>
  );
}
