# FeedbackThread and the launcher's sent extra

## Goal

Apps that collect feedback with `FeedbackLauncher` also need to read it: the detail of one item, as a conversation.
This adds the read side as a library component, and a slot so the launcher's "Thank you" state can point to it.

## What is added

1. `custom/feedback-thread`: `FeedbackThread`. Props only: a `message` (who, time, text, images), `entries` (replies and
   events, oldest first), `texts`, `onRemoveImage`, a `composer` slot. It fetches nothing and has no date or language
   logic; the app words names, times and events.
2. `FeedbackLauncher` gets `renderSentExtra({ close })`: content under the thank-you text once an item is sent, for a
   link to the person's own feedback. Nothing is shown by default, so no existing app changes.

## Decisions

- Built on `Timeline` (the replies and events are a feed with tones), not on `ChangeList`: a reply has text and a
  sender, and an event has no field values.
- One thread, no tabs: replies and status changes read in the order they happened.
- Pictures are links that open larger in a new tab. The thumbnail address is the app's: it may be a route that issues a
  short-lived address on request, so the library never stores or re-encodes one.
- The remove button is shown only when `onRemoveImage` is given, so an app whose users may not remove pictures leaves
  it out; the library does not decide permissions and does not ask for confirmation (the app does).
- `renderSentExtra` is a function with `close`, so a link can close the panel as it is followed.

## Out of scope

- A reply box (the app passes its own as `composer`), a list of items, attachment tools.

## Verification

- Jest: `src/test/feedback-thread.test.tsx` (message, pictures, remove button only with a handler, order, empty state,
  composer slot, replaced texts, no fetch/storage and theme tokens only) and two tests in `feedback-launcher.test.tsx`
  (nothing by default; the extra appears only once sent, and its `close` shuts the panel).
- `pnpm lint`, `pnpm type-check` (checks the exports maps), `pnpm test`, `pnpm build`, gitleaks.
