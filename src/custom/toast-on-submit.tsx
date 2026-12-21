"use client";

import { toast } from "@ayasofyazilim-clomerce/ui/components/sonner";
import { CodeBlock } from "@ayasofyazilim-clomerce/ui/custom/code-block";

export type ToastOnSubmitLabels = {
  /** The toast title. Default: "You submitted these values" */
  title?: string;
  /** A line under the values; an empty string hides it. Default: "This form is not connected to an API." */
  note?: string;
  /** The copy button. Default: "Copy" */
  copy?: string;
  /** The copy button after copying. Default: "Copied" */
  copied?: string;
};

export const DEFAULT_TOAST_ON_SUBMIT_LABELS: Required<ToastOnSubmitLabels> = {
  title: "You submitted these values",
  note: "This form is not connected to an API.",
  copy: "Copy",
  copied: "Copied",
};

export type ToastOnSubmitOptions = {
  labels?: ToastOnSubmitLabels;
  /** How long the toast stays, in milliseconds. Default: until it is closed. */
  duration?: number;
};

function toJson(data: unknown): string {
  try {
    return JSON.stringify(data, null, 2) ?? String(data);
  } catch {
    return String(data);
  }
}

/**
 * Shows submitted values as formatted JSON in a toast, with a copy button: a
 * stand-in `onSubmit` while a form has no API yet. Needs the `Toaster` from
 * `components/sonner` on the page. Returns the toast's id.
 */
export function toastOnSubmit(
  data: unknown,
  { labels, duration = Infinity }: ToastOnSubmitOptions = {}
): string | number {
  const d = DEFAULT_TOAST_ON_SUBMIT_LABELS;
  const note = labels?.note ?? d.note;
  return toast.message(labels?.title ?? d.title, {
    description: (
      <div className="flex w-full flex-col gap-2">
        <CodeBlock
          code={toJson(data)}
          language="json"
          maxHeight="50dvh"
          labels={{
            copy: labels?.copy ?? d.copy,
            copied: labels?.copied ?? d.copied,
          }}
        />
        {note ? <p className="text-xs text-muted-foreground">{note}</p> : null}
      </div>
    ),
    classNames: { content: "w-full", description: "w-full" },
    duration,
  });
}
