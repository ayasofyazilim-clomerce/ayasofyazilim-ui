# FeedbackNotesView

`FeedbackNotesView` from `@ayasofyazilim-clomerce/ui/custom/feedback-notes-view` shows the notes that were sent with a
feedback item by Select on page (`custom/feedback-select-tool`, written by `lib/page-notes`; see [Page notes](page-notes.md)): a card for each note, and a to-scale sketch of the sender's
window with each note's box, numbered like the cards. `parsePageNotesText` from
`@ayasofyazilim-clomerce/ui/lib/page-notes-text` is the reader under it. Together they are the reading side of an item: the
block of notes in the item's text is hard to read as it is, and this turns it into "where was the feedback given, and what
is it about".

Both take the item's text (or the notes already read) and their labels as props. They fetch nothing, know no backend and
make no link, selector or HTML out of what they read.

## When to use

- The detail of a feedback item, in a drawer or on a page, beside the conversation: the sender's words in the thread, the
  notes in a column of their own.
- Not for making notes (that is Select on page, `custom/feedback-select-tool`) and not for opening the page a note was made on
  (the app does that; the view only offers the link).

## Example

```tsx
import { FeedbackNotesView } from "@ayasofyazilim-clomerce/ui/custom/feedback-notes-view";
import { parsePageNotesText } from "@ayasofyazilim-clomerce/ui/lib/page-notes-text";

const notes = parsePageNotesText(item.text); // once: the app also needs `notes.before` and to know that there are notes

<FeedbackThread message={{ ...message, text: notes ? notes.before : item.text }} entries={entries} />;
{notes ? (
  <aside>
    <FeedbackNotesView
      notes={notes}
      labels={t.notes}
      selected={selected}
      onSelect={setSelected}
      onShow={canOpenPages ? (note) => openOnPage(note.n) : undefined}
      canShow={(note) => (note.path ?? notes.path) === item.sentFrom}
    />
    {/* "Text as sent", folded, with Copy: the app's, it shows `item.text` */}
  </aside>
) : null}
```

## `FeedbackNotesView` props

| Prop | Type | Default | Notes |
| --- | --- | --- | --- |
| `text` | `string` | none | The item's text as sent. The view reads its last block of notes. Ignored when `notes` is given. |
| `notes` | `ParsedPageNotes \| null` | none | Notes already read. Give them when the app has parsed the text, so it is parsed once. |
| `labels` | `Partial<FeedbackNotesViewLabels>` | English | See below. `kinds` can be given in part. |
| `selected` | `number \| null` | the view's own | The number of the selected note. Give it to control the selection. |
| `onSelect` | `(n: number \| null) => void` | none | A card or a box was pressed: the note's number, or `null` when the selected one was pressed again. |
| `onShow` | `(note: ParsedPageNote) => void` | none | The "Show on page ›" link shows on a card only when this is given. The view opens nothing. |
| `canShow` | `(note: ParsedPageNote) => boolean` | notes with no `path` | Which cards get the link. The app knows the address the item was sent from; the view does not: `(note) => (note.path ?? notes.path) === sentFrom`. |
| `pictures` | `{ name, src, alt, href? }[]` | none | The images of the item. A card shows a small thumbnail when its note names one of them; see **Pictures**. |
| `className` | `string` | | |

Labels (`DEFAULT_FEEDBACK_NOTES_VIEW_LABELS`), the ones with a `{0}` are templates: `notes` (names the list), `mapCaption`
(`{0}` × `{1}`: the window), `page` (`{0}`: the address of the first note's page, beside the caption), `noMap`,
`otherPages` and `notOnMap` (`{0}`: the numbers), `note` (`{0}`: the number, for screen readers, before the words and on the
"Show on page" link), `otherPage` (`{0}`: the address, on the card of a note made elsewhere), `howToFind` (`{0}`: how many
lines are folded), `showOnPage`, `openPicture` (said after a picture's description: where its link goes), and `kinds` (`element`, `text`, `area`). The kind of a note is the only word of a card that
is not the sender's: everything else under a note is the block's own lines, word for word, in the sender's language. The
heading of the column ("Notes on the page · 6") is the app's: `notes.notes.length` is the count.

## What it draws

- **Nothing** for a text that holds no block of notes: show that text as it is. (No notes, no section, and the item looks as
  it did before.)
- **Cards.** One per note, in an ordered list: its number and the sender's words (a button: pressing it selects the note),
  then a line with its kind (a coloured badge) and the line that says what it points at, and the other lines (where it is
  and how to find it) folded under "How to find it (n)". A note of the shortest level has one line and nothing to fold. A note
  made on another page shows its address as text ("Made on another page: …"), never as a link. "Show on page ›" is at the
  top right of the card, when the app gives `onShow`.
- **The map.** Above it, a caption with the size of the window and, at the right, the page the notes were made on. Then a
  frame with the shape of the sender's window, at most 240 px tall, and a numbered box for each note, solid for an element
  or a text and dashed for an area. A window that is not one (a side over 100,000 px, or one more than 20 times the other)
  is not drawn: the cards are all there is, and the notes are said to be "not on the map". A box that is partly outside the
  frame is cut at its edge, and larger boxes are drawn under smaller ones. It is drawn from the stored boxes only: no picture of the page, nothing of its
  content. Notes made after scrolling share the frame, so two boxes may overlap although their things were far apart.
- **Hover and focus follow each other.** Pointing at a card, or moving focus into it, lights up its box, and pointing at a
  box lights up its card. The selected note stays lit. The view's own selection belongs to the item's text: another text
  starts with none.
- **Notes that are not on the map**, each said in a line of its own: those with no place (the token had no numbers, or the
  box is outside the window) and those made on another page.
- **A picture.** A note made with a picture names its file; when the app gives that image in `pictures`, the card shows it
  as a small thumbnail (a link that opens it larger in a new tab), under the line that says what the note points at. See
  **Pictures**.
- **An item sent before notes kept their place** (no note has a kind): cards without a kind, no map, and one line that says
  so (`noMap`).

## Pictures

Select on page can make a picture of the part of the page a note is about. The picture is an image of the item, and the
note names its file, always as the **last line** of the note: a dash line `<word>: <name>` at the standard and detailed
levels, and the end of the one line, ` · <word>: <name>`, at the shortest. `<word>` is the sender's translation of
"picture", so the view does not read it: it matches the **name** only.

```tsx
<FeedbackNotesView
  notes={notes}
  pictures={item.images.map((image) => ({
    name: image.fileName, // exactly the name in the note: "screenshot-20261221-101530.png"
    src: `/feedback/${item.id}/images/${image.id}`, // the app's route: it issues the short-lived link when asked
    alt: "Picture made for a note",
  }))}
/>
```

- A card shows the picture of the first image whose `name` its note's last line ends with after a colon and a space
  (`: <name>`). The whole name is matched: a longer name that ends the same way does not match.
- The link opens `href ?? src` in a new tab (`rel="noopener noreferrer"`); its accessible name is `alt` followed by
  `labels.openPicture`. It sits beside the card's button, so pressing it does not select the note.
- The note's line stays where it was, as text, in the folded lines (or in the one line of the shortest level): nothing the
  sender wrote is hidden or changed. A note that names no image the app has shows no thumbnail; neither does an item whose
  images have no names.
- `src` and `href` come from the app. The view makes no address out of a name or of anything in the text, and only
  the last line is looked at, so a quoted line that names a file does not show it.
- Two images with the same name: the first one given is used. An empty name matches nothing.

## Keyboard and screen readers

The cards are the tab stops: one button each, named "Note 2 <words>" (`labels.note`, then the words), `aria-pressed` for the
selected one, and the "How to find it" summary and the "Show on page" link, whose name ends with the note's label ("Show on
page › Note 2") so a list of links says which is which. The map is a sketch of what the cards already say,
so it is `aria-hidden` and its boxes are pointer-only (`tabIndex={-1}`): they light up their card, and moving focus to a
card lights up its box. It is not a second list of notes to tab through.

## `parsePageNotesText(text)`

Reads the last block of notes out of an item's text and returns `ParsedPageNotes`, or `null`.

```ts
interface ParsedPageNotes {
  title: string; // the page title in the header
  path: string; // the address of the first note's page
  window: { w: number; h: number } | null; // the sender's window when the notes were sent
  scheme: "light" | "dark" | null; // only the most detailed level writes it
  notes: ParsedPageNote[];
  before: string; // the sender's own words above the block
  block: string; // the block as sent
}

interface ParsedPageNote {
  n: number; // the number on the mark
  words: string; // the sender's words
  kind: "element" | "text" | "area" | null; // from the token; null for an item sent before it
  path: string | null; // the address, when it is not the first note's page
  box: { x: number; y: number; w: number; h: number } | null; // where it was in the window
  lines: string[]; // the block's lines for this note, verbatim: what it points at, then how to find it
}
```

What it reads, and what it leaves alone:

- The **block** is the last header (`Notes (3) · Orders · /en/orders · 1440x900`) that starts the text or follows a blank
  line and is followed by a line that starts `1. "`. It ends at the first line that is neither a note's first line nor a
  line under one. The first word of the header is the sender's translation and is not read.
- The **header** is read from its right side: the theme (`light` or `dark`, the most detailed level only), the size of the
  window, the address, and what is left is the title (it may hold ` · `).
- Each **note's first line** is its number, its words in double quotes (a quote inside is `\"`), the address when it differs
  (` · /other`), and the token ` [element 612,340 118x19]` (`element`, `text` or `area`, then x,y and width x height in the
  sender's window; `[kind]` alone when the note had no place). The words come first because they can hold brackets, quotes
  and even something that looks like a token. At the shortest level ` — what it points at` follows the token on the same
  line and becomes the note's only line.
- The **lines under a note** (`   - …`) are kept word for word, in the sender's language. They are never parsed: they
  change with the translation and with the level.
- An item sent **before the token** still reads: its notes have `kind: null` and `box: null`.
- It **never throws** and returns `null` for text that holds no block and for a block it does not understand: a header that
  counts other notes than there are, numbers that do not rise, a first line that does not read, a line longer than 2000
  characters, a header word longer than 40, a note line with more than 100 quotes, a note with more than 30 lines under
  it, more than 50 notes (`MAX_PARSED_NOTES`; the tool makes 10), or text over 60,000 characters (`MAX_PARSED_TEXT_LENGTH`).
  Show such text as it is rather than fewer notes than the sender made.
- A **window** with a side over 100,000 px, or one more than 20 times the other, reads as `window: null`: the notes still
  read. A **box** with a number over 100,000 px reads as `box: null`.
- **Backslashes.** The words are written with a double quote as `\"` and a backslash as `\\`; a quote counts as escaped
  only after an odd number of backslashes, and `\\` reads back as one backslash (any other backslash stays as it is).
  An item sent before the writer escaped a backslash holds a raw one: it reads as before, with its closing quote found at
  the last quote that fits when words end in a backslash, and a `\\` in such an item reads as a single backslash. Words
  that end in a backslash and hold a quote followed by what looks like the rest of the line can still be misread in an old
  item; a new one cannot.

## Untrusted data

The text of an item was written by whoever could send feedback, and a block can be written by hand. So:

- every string is drawn as a React text child: no `dangerouslySetInnerHTML`, no link made of an address or a selector;
- the numbers of a box are read with a strict pattern, must be finite and at most 100,000, and a box that is not a place is
  left out; the numbers go into `style` only after that;
- every pattern is anchored, and the work is bounded by limits (text, line, quotes per line, notes, lines per note: the
  longest search is the closing quote of a note's first line, which tries at most 100 quotes over at most 2000
  characters); the reader does not run what it reads.

`selector` lines, addresses and test ids stay text. Whoever acts on them (the app's "Show on page") must check them
against the live page and the item's own address, not take them from the text.

## Look

Theme tokens only (`bg-card`, `border-primary`, `text-muted-foreground`, the `Badge` and `Button` of the library), so light
and dark both work. It adds no stylesheet; the app's Tailwind must scan the library like for any other component.

## Common mistakes

- Parsing the text in the view and again in the app. Parse once with `parsePageNotesText` and pass `notes`.
- Showing the whole text as the sender's message as well as the notes. The words above the block are `notes.before`.
- Making `onShow` always available. Give it only when the item's notes can be shown: the view cannot know.
- Turning a `path` or a line into a link. They are the sender's text.
- Building a picture's address from the name in the note. The name only picks which of the app's own images to show.
