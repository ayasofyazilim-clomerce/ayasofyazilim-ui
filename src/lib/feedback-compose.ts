/**
 * What a feedback item's text is made of when tools add details to it (see `FeedbackDetail` in the feedback
 * launcher): the person's words, then each detail's text, a blank line apart. Apps and the launcher both build it
 * here, so the text that is sent and the text that is counted are the same text.
 */

/** What sits between the person's words and a detail, and between two details. */
export const DETAIL_SEPARATOR = "\n\n";

interface DetailText {
  text: string;
}

function parts(details: readonly DetailText[] | undefined): string[] {
  return (details ?? []).map((detail) => detail.text.trim()).filter(Boolean);
}

/** How many characters the details add to the text, separators included. `0` for none. */
export function detailsLength(details: readonly DetailText[] | undefined): number {
  return parts(details).reduce(
    (total, text) => total + DETAIL_SEPARATOR.length + text.length,
    0
  );
}

/**
 * The text to send: the person's words, then each detail's text. A draft without details gives its text as it is.
 * An app that adds a tool which makes details must send this and not `draft.text`, or the details are left out.
 */
export function composeFeedbackText(draft: {
  text: string;
  details?: readonly DetailText[];
}): string {
  return [draft.text, ...parts(draft.details)].join(DETAIL_SEPARATOR);
}
