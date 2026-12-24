# FeedbackItemView

`FeedbackItemView` from `@ayasofyazilim-clomerce/ui/custom/feedback-item-view` is the screen of one feedback item: its
title, status and issue link, the files, the notes made on a page, and the conversation with a reply box. The same
component is a page and, inside `FeedbackItemSheet`, a drawer over the list.

It fetches nothing. The app loads the item, says what the user may do and gives a callback for each action. The whole
setup, step by step, is in [Feedback wiring](feedback-wiring.md#4-the-item-page).

## When to use

- The page or drawer that a row of [FeedbackList](feedback-list.md) opens.
- Only the conversation, in a screen of your own: use [FeedbackThread](feedback-thread.md).

## Example

Its props are functions, so it is rendered by a client component of the app:

```tsx
"use client";

import { FeedbackItemView } from "@ayasofyazilim-clomerce/ui/custom/feedback-item-view";

<FeedbackItemView
  item={item}
  actions={actions} // from feedbackItemActions
  currentUserRef={user.id}
  notes={notes} // from readFeedbackNotes(item.text)
  locale="en-GB"
  formatTime={(iso) => formatDate(iso)}
  imageHref={(id) => `/api/feedback/${item.id}/images/${id}`}
  fileHref={(id) => `/api/feedback/${item.id}/files/${id}`}
  onReply={async (text) => {
    const answer = await sendReply(item.id, text);
    if (!answer.ok) return { ok: false, message: answer.message };
    router.refresh();
    return { ok: true };
  }}
/>;
```

## Props

| Prop | Type | Default | Notes |
| --- | --- | --- | --- |
| `item` | `FeedbackItemDetail` | required | The item with its replies, status changes, images and files. Another object only when it was loaded again. Its type is in `lib/feedback-item`. |
| `actions` | `FeedbackItemActions` | required | From `feedbackItemActions` (`lib/feedback-access`). |
| `currentUserRef` | `string \| null` | none | The user's id. Their own entries say "You". |
| `notes` | `ParsedPageNotes \| null` | none | From `readFeedbackNotes(item.text)`. Without it the notes stay plain text in the message. |
| `moduleLabel` | `string \| null` | none | The name of the item's module. |
| `showOrganisation` | `boolean` | `false` | Shows `item.tenantName`. |
| `sentFromHref` | `string \| null` | none | Makes "Sent from" a link. **It must be a path of the app that the app has checked.** |
| `variant` | `"page" \| "drawer"` | `"page"` | `drawer` inside a `FeedbackItemSheet`. |
| `locale` | `string` | required | The language file sizes are written in. |
| `formatTime` | `(iso) => string` | required | Words a moment in the user's language and time zone. |
| `imageHref`, `fileHref` | `(id) => string` | required | The app's address of a picture and of a file. |
| `onReply`, `onSetStatus`, `onSetIssueLink`, `onRemoveImage`, `onRemoveFile`, `onDelete` | a function that gives a `Promise<FeedbackActionResult>` | none | See [Actions](#actions). |
| `onReadFile` | `(id) => Promise<FeedbackReadResult>` | none | See [Reading a file](#reading-a-file). |
| `onDeleted` | `({ stillShown }) => void` | none | The item is deleted: load the list again and, only when `stillShown`, go to it. It is `false` when the user has left the item while the delete ran. |
| `focusAfterDeleteId` | `string` | none | The id of an element that outlives the item. It gets focus when a deleted item leaves the screen. |
| `showOnPage` | `{ path, onShow } \| null` | none | A "Show on page" link on the notes made on `path`, the page the item was sent from. |
| `labels` | part of `FeedbackItemLabels` | English | See [Texts](#texts). |

When `item` becomes another one (another `id`) in the same place, the screen starts fresh: a draft reply or an open dialog
does not move to the next item. A part used alone does not know the item, so give it `key={item.id}`.

## Actions

An action shows only when `actions` allows it **and** its callback is given. Removing a picture also needs
`viewImages`. **The service must still check every call.**

A callback answers with a `FeedbackActionResult`, after it has loaded the item again (for a delete, in `onDeleted`):

| Answer | What the user sees |
| --- | --- |
| `{ ok: true }` | A toast that says it is done. |
| `{ ok: false, message }` | A toast with `message`. |
| `{ ok: false }` | **Nothing.** The app has shown its own error. |
| It rejects | A toast with `labels.noAnswer`. |

- **After every failure** the control is ready again, what was typed stays, and so does the focus.
- While a request runs, its control ignores input and says that it is busy (`aria-busy`). It is not disabled, because
  that would take the focus away.
- Deleting and removing ask first. The dialog closes, then the request runs, with a spinner on the button that started it.
- After a delete that worked, every action of the item does nothing until the item leaves the screen.
- **A saved status** shows until the next load, then what was loaded shows, also when someone has set it back. So pass the
  same `item` object until the item is loaded again, not a copy made on each render. A data cache that keeps the same
  object when nothing changed does not count as a new load: the select then keeps the saved choice.
- **A lost answer to a status change.** If the service saved the new status but its answer got lost, the select shows
  the old status until the page loads the item again. The library cannot know that it was saved.

## Reading a file

Only text files can be read (Markdown, JSON, plain text, log and CSV). `onReadFile` answers
`{ ok: true, text, truncated? }`. A failure shows in the file's own row, never as a toast, and the file can be read
again after it:

| Answer | What the row says |
| --- | --- |
| `{ ok: false, noText: true }` | `labels.files.noText` |
| `{ ok: false, message }` | `message` |
| `{ ok: false }` | Nothing: the row closes. |
| It rejects | `labels.noAnswer` |

What is read is shown as plain text only.

## Focus

- After a removed picture or file is gone, focus goes to the next remove button, else to the one before, else to the
  item's title. Focus that the user has moved elsewhere stays there.
- After a delete, focus goes to `focusAfterDeleteId` once the item has left the screen.
- See [Dialog focus](dialog-focus.md) for everything else.

## Notes

With `notes`, a wide item has them in a column beside the conversation, and a narrow one under the message. The column
sticks while the page scrolls. If the bar above the scrolling page is not `4rem` high, set its height, so that the
column's end stays in reach:

```css
:root {
  --feedback-top: 3rem;
}
```

## Texts

`labels` takes any part of `FeedbackItemLabels`, at every level. A missing or `undefined` text keeps its English
default. `DEFAULT_FEEDBACK_ITEM_LABELS` in `lib/feedback-labels` has them all. `labels.notes.view` takes the labels of
[FeedbackNotesView](feedback-notes-view.md).

```tsx
<FeedbackItemView
  {...props}
  labels={{
    you: "Siz",
    reply: { send: "Yanıtla" },
    files: { heading: "Dosyalar ({0})", sizeUnits: ["bayt", "KB", "MB"] },
  }}
/>
```

## The drawer

`FeedbackItemSheet` from `custom/feedback-item-sheet` takes `title` (its name for screen readers, default "Feedback"),
`wide` (more room, for an item with notes), `onClose`, `closeLabel` and `children`. It is open as long as it is
rendered, and fills a phone's screen.

## The parts alone

Each takes the matching part of the props above, and `labels`.

| Part | Props |
| --- | --- |
| `FeedbackItemFiles` (`custom/feedback-item-files`) | `files`, `actions`, `locale`, `formatTime`, `fileHref`, `onReadFile`, `onRemoveFile`, and `fallbackFocus`: a ref to what gets focus after the last file |
| `FeedbackItemNotes` (`custom/feedback-item-notes`) | `notes`, `text` (as it was sent), `pictures` (from `feedbackNotesPictures`), `showOnPage` |
| `FeedbackStatusSelect` (`custom/feedback-status-select`) | `status`, `onSetStatus`, and `loadKey`: anything that is another value each time the status was loaded, such as the item object. Without it a saved choice shows until `status` changes |
| `FeedbackIssueLinkDialog` (`custom/feedback-issue-link-dialog`) | `issueLink`, `onSetIssueLink` |
| `FeedbackReplyBox` (`custom/feedback-reply-box`) | `onReply`, `isAuthor` |
