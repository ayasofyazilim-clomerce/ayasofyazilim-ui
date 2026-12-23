# Show on page (replay of an item's notes)

`showPageNotes(data, options)` puts the notes that were sent with a feedback item back on the live page, where they were
made: a bar at the top says which note it is on ("Note 3 of 5") and shows the sender's words, and a numbered mark sits on
the thing the note was about. The person steps through the notes one at a time with the bar's arrows, and leaves with
Close or Escape. It is read only: the page stays as it is and keeps its clicks.

It is the third half of Select on page. [Select on page](feedback-select-tool.md) makes the notes,
[`FeedbackNotesView`](feedback-notes-view.md) reads them back as cards and a page map, and this puts them on the page.

| Import | What it is |
| --- | --- |
| `@ayasofyazilim-clomerce/ui/custom/show-page-notes` | `showPageNotes(data, options)`: starts the replay. Small; loads the rest when it is called. |
| `@ayasofyazilim-clomerce/ui/custom/page-notes-replay` | `PageNotesReplay`, the bar and the marks, for an app that mounts it itself; `replayableNotes(data)`. |
| `@ayasofyazilim-clomerce/ui/custom/page-notes-marks` | What the replay and the select tool share: where a stored note is on the page now, and the numbered mark. |

## When to use

An app that already lets people send notes with the feedback launcher and wants whoever reads the item to see the notes on
the page they were made on. The library fetches nothing and knows no backend, so the app does three things first (see
[What the app does](#what-the-app-does)).

## Example

```tsx
import { showPageNotes } from "@ayasofyazilim-clomerce/ui/custom/show-page-notes";

// On the page the item was sent from, once the item's notes file has been fetched and read:
const shown = await showPageNotes(notesFile /* the parsed json */, {
  start: noteNumber, // the number a card shows; the first note when left out
  labels: t.replay, // any text left out stays English
});
// `true` once it was shown and closed; `false` when there was nothing to show.
```

`showPageNotes(data, options)` resolves `true` when the replay was shown and has been closed, and `false` when there was
nothing to show: `data` is not notes (`isPageNotesData`), it has none or more than 50, **none of them was made on this
page**, `signal` was already aborted, or a replay is already open. It rejects only if the replay itself throws while it
renders.

| Option | Default | |
| --- | --- | --- |
| `start` | the first note | The number of the note to start at, as a card shows it (the note's `n`). The notes' own numbers are used only when they are exactly 1 to the number of notes, each once (what the cards show); otherwise the notes are numbered 1, 2, 3 … in the order they are in. A number that is not one of them starts at the first note. |
| `labels` | English | Every text of the bar. |
| `testIdAttribute` | `data-testid` | The attribute your app puts test ids in, used to find a note's element again. |
| `searchFor` | `10000` | How long to keep looking for a note that is not on the page yet, in milliseconds. |
| `signal` | none | Ends the replay when it is aborted (it then resolves `true`). |

`PageNotesReplay` takes `notes` (what `replayableNotes(data)` answers; at most `MAX_REPLAY_NOTES`, 50), `start`,
`testIdAttribute`, `labels`, `searchFor`, `signal` and `onClose`. Mount it with `mountOverlay(…, { shield: true })` from
`lib/mount-overlay`, as `showPageNotes` does.

## What the app does

The library does not decide whether a replay may happen. The app:

1. **Reads the item's id from its own address** (the link carries only the id, for example `?feedback=<id>`, and nothing from
   the notes), and fetches the item's notes file with **the reader's own permission**. The file is `page-notes.json`, a body
   that passes `isPageNotesData`; find it among the item's files by that name.
2. **Checks that the page that is open is the one the item was sent from.** The library does not read the item's address, and
   it never takes an address from the notes.
3. **Opens the sent-from address as it is, with its language segment** (`/en/orders`, not `/tr/orders`). A note is matched to
   the page by its path, and its element names and quoted text are in the sender's language: a page in another language
   would show every note as "made on another page" or "can't be shown on the page right now". The app must not redirect the
   reader to their own language for this page.
4. Calls `showPageNotes`, and removes `?feedback=<id>` from the address afterwards if it wants to (the replay closes only
   when the **path** changes, not the query).

Which items offer "Show on page ›" is the app's decision too: a card made on another page than the item's address, an item
without the notes file, and a host reader on another tenant's item have no link (see `canShow` and `onShow` of
[`FeedbackNotesView`](feedback-notes-view.md)).

## What the person sees

- **The bar** is at the top of the window: previous, "Note 3 of 5", next, Close; under it, the sender's words for the
  note (as text, scrolling when long), and a line when the note is not shown. **It moves to the bottom** while the shown
  note's mark would sit under it, and back when it does not.
- **A mark for every note that is on the page now**: a frame (or a tint on each line of a piece of text) and a numbered dot.
  The shown note's mark is strong and the others are dim. A mark is cut to what the page shows: a target in a collapsed
  section, in a list that has scrolled past it, or hidden by a style (`visibility: hidden`, `content-visibility: hidden`),
  has no mark. An area in a `visibility: hidden` pane is the exception: it keeps its mark while something in the pane is
  visible. A target at `opacity: 0` keeps its mark: it is there, and may be fading in. The page scrolls to the note that is
  shown once for each time the bar steps to it, when it is found (instantly for a person who asked for reduced motion); a
  page that draws the target again every moment does not pull the reader back after they have scrolled away.
- **A note that cannot be shown** (what it is about is gone, hidden or scrolled out of its list, or cannot be found with
  certainty) says so and has no mark; the stored box is never drawn in its place. While the page may still be loading,
  "Looking for it on the page…" stands first (for `searchFor`), then "This can't be shown on the page right now. The page
  map in the item may show where it was." A note **made on another page** says "Made on another page (/reports), so it is
  not shown here." The bar still steps to it, so "Note 3 of 5" counts every note of the item and the numbers are the cards'.
- **A note that appears later is found:** the replay looks again when the page changes (a node added or removed, text,
  or a class, style or `hidden` attribute; about twice a second at most, and less often on a page where a look is slow) and
  when something that was found leaves the page, as a single-page app replaces it. A piece of text whose words change under
  the mark is treated the same way: its mark goes, and the replay looks for the quoted words again. When `searchFor` is
  over, only the shown note is looked for again (a note that was not looked at yet waits until the bar steps to it), after a pause that doubles (1, 2, 4, 8 seconds) and only when the page
  changes; stepping to a note starts over.
- **It ends** with Close, with Escape (the page does not hear that key), when `signal` is aborted, when the page changes its
  path (at once where the browser says so with `popstate` or the Navigation API, else within half a second), or when the page
  takes the replay out of the document.

### Keyboard and screen readers

Focus goes to the bar when it opens and back to where it was when it closes. Left and Right arrows step while focus is in the
bar (the arrow keys of the page are never taken). The previous and next buttons stay focusable at the ends and say they are
unavailable (`aria-disabled`). The sender's words take focus too, so the keyboard can scroll long ones in every browser; they
are a group named by the note's position. A live region says the note's number, whether it is on the page, and its words each
time the bar steps ("Note 2 of 5. Why two of these?"), and says so when a note is not there. Each part of it that does not
end as a sentence gets `labels.sentenceEnd` (default `.`; pass `。`, or an empty text for none). The marks are hidden from
assistive technology: the bar has the same words.

## How a note is found again

Each note is looked for with `findAnchor` ([page notes](page-notes.md)), which answers only when exactly one place on the
page is the thing the note was about, and nothing otherwise. The shown note goes first and the others follow one for each
animation frame, so a page with many notes is not stopped; each look is followed by a pause of twice what it cost, so the
search takes about a third of the time at most, and the notes looked for longest ago go first when it starts again. The replay's own parts are never candidates (`data-page-notes-overlay`
is skipped), and its own changes do not start a new search.

## Untrusted data

An item's notes were written by whoever could send feedback. The replay writes every string as text (never HTML), cuts the
words to the length a note may have and a path to 200 characters, takes at most 50 notes, draws nothing but frames and numbers,
runs a stored selector only through `findAnchor` against the live page (and only one of the shape that the library writes), and reads no form value and no private region.

## Modal layers

The replay is mounted with `{ shield: true }`: when the page has a dialog or a drawer open, the layer does not take the bar for
something outside of itself (pressing it does not close the layer, the layer's focus trap does not pull focus away), and
Escape ends the replay before it reaches the layer. With none open, the page is as without the shield.

## Known limits

- **A path that stands for several records** (`/customers/:id` is the same for two customers) matches the notes of either; the
  marks are found by what the page shows, so a note made on one record can be found on another record with the same words
  and shape. Open the item's address with the record it was made on.
- **A page that draws the target again every moment** (replacing the element every 200 ms, say) has no mark for part of the time, and the status line says "Looking for it on the page…" in between; nothing wrong is drawn.
- **A big page makes a look slow.** One look at a note costs time with the number of nodes on the page: on a page of 20,000
  elements, about 0.27 s each on a slow, busy machine, and the replay cannot split it. The pauses above keep the search to
  about a third of the time, but the page is stopped for a moment at each look and the other notes' marks appear one by one.
- **Visible content in a shadow root of a hidden pane is not seen.** An area in a `visibility: hidden` pane has no mark when
  the only visible content of the pane is inside a shadow root.
- **`PageNotesReplay` reads `notes` and `start` once**, when it mounts. `showPageNotes` mounts a new one each time; give
  the component a `key` to show other notes.
- **Not checked:** touch devices, a page inside a frame, and a language other than the sender's (see above).
- **No picture** of the page is made or shown: a replay is the live page with frames on it.
