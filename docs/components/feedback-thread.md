# FeedbackThread

`FeedbackThread` from `@ayasofyazilim-clomerce/ui/custom/feedback-thread` shows the conversation of one feedback item:
the message that was sent, with its pictures, then the replies and the events (a new status, a changed link) in the
order they happened, and a slot for the app's reply box. It is the read side of [FeedbackLauncher](feedback-launcher.md).

It takes everything as props and fetches nothing: the app words the names, the times and the events, and decides what
each picture's address is.

## When to use

- The detail of a feedback or support item, in a drawer or on a page: one thread, oldest first.
- For a whole feedback item with its status, files, notes and reply box, use [FeedbackItemView](feedback-item-view.md),
  which has this thread in it.
- Not for a list of items (use `MasterDataGrid`) and not for the history of a record's fields (use `ChangeList`).

## Example

```tsx
import { FeedbackThread } from "@ayasofyazilim-clomerce/ui/custom/feedback-thread";

<FeedbackThread
  message={{
    who: "Sam",
    time: "16 Dec 2026, 14:12",
    dateTime: "2026-12-16T14:12:00Z",
    text: "The grid freezes when I sort.",
    images: [{ id: "i1", src: "/images/i1", alt: "Screenshot of the grid" }],
  }}
  entries={[
    {
      kind: "event",
      id: "e1",
      who: "Alex",
      action: "changed the status from New to Under review",
      time: "16 Dec 2026, 15:00",
      tone: "info",
    },
    {
      kind: "reply",
      id: "e2",
      who: "Alex",
      time: "16 Dec 2026, 15:02",
      text: "Thanks. Which browser?",
    },
  ]}
  composer={<ReplyBox />}
  onRemoveImage={canRemove ? (image) => remove(image.id) : undefined}
/>;
```

## Props

| Prop | Type | Default | Notes |
| --- | --- | --- | --- |
| `message` | `{ who, time, dateTime?, text, images? }` | required | What was sent. `text` keeps its line breaks. |
| `entries` | `(FeedbackThreadReply \| FeedbackThreadEvent)[]` | required | Oldest first; shown in the order given. |
| `texts` | `Partial<FeedbackThreadTexts>` | English | `conversation`, `images`, `openImage`, `removeImage`, `empty`. |
| `onRemoveImage` | `(image) => void` | none | The remove button shows on each picture only when this is given. The app asks the person to confirm. |
| `removingImageId` | `string \| null` | none | The picture that is being removed: its button shows a spinner. |
| `afterMessage` | `ReactNode` | none | Between the message (its words and pictures) and the replies, for what the app has to say about the message, such as the notes the sender made on a page. Nothing is drawn without it. |
| `composer` | `ReactNode` | none | Under the thread. Leave it out when the person may not reply. |
| `className` | `string` | | |

An image is `{ id, src, alt, href? }`. The thumbnail is `src`; the link opens `href ?? src` in a new tab
(`rel="noopener noreferrer"`). A reply is `{ kind: "reply", id, who, time, dateTime?, text }`. An event is
`{ kind: "event", id, who, action, time, dateTime?, tone? }`: it reads as "who action" in one line, so word `action`
after the name ("changed the status from New to Under review") and say in it what the `tone` colour means.

## What it does

- The message is an `article` with the sender and the time in a header. The pictures are a labelled list of links.
- Replies and events share one `Timeline` (a labelled list), a reply as a block under its header and an event as a
  sentence. Nothing is grouped by day: the app puts the date in `time`.
- Each name, the message and each reply has `dir="auto"`, so a text in another language is written in its own direction.
- With no entries it says "No replies yet." (`texts.empty`).
- `afterMessage` is drawn in a block of its own (`data-slot="feedback-thread-after-message"`) after the message and before the
  replies, also when there are none. Use it to show a second view of the message in a narrow place, for example the notes
  of Select on page under the sender's words, while a wide layout shows them in a column beside the thread; the app
  decides which to show (a container query on its own wrapper, not the thread).
- A picture's `src` is used as given. If it is a short-lived address, give it a route that issues the address when the
  browser asks, so the page never stores it.

## Look

Theme tokens only (`bg-muted`, `text-muted-foreground`, the `Timeline` tones), so light and dark both work. It adds no
stylesheet; the app's Tailwind must scan the library like for any other component.

## Common mistakes

- Putting a person's name or an address in the library's defaults. Everything comes in as props.
- Passing `entries` newest first. The thread does not sort.
- Leaving `alt` empty. The picture's link is named by `alt`.
