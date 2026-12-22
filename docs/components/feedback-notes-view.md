# FeedbackNotesView

`FeedbackNotesView` from `@ayasofyazilim-clomerce/ui/custom/feedback-notes-view` shows the notes that were sent with a
feedback item by Select on page (`custom/feedback-select-tool`, written by `lib/page-notes`; see [Page notes](page-notes.md)): a card for each note, and a to-scale sketch of the sender's
window with each note's box, numbered like the cards. `parsePageNotesText` from
`@ayasofyazilim-clomerce/ui/lib/page-notes-text` is the reader under it. Together they are the reading side of an item: the
block of notes in the item's text is hard to read as it is, and this turns it into "where was the feedback given, and what
is it about".

Both take the item's text (or the notes already read) and their labels as props. They fetch nothing, know no backend and
make no link, selector or HTML out of what they read. A note's picture is shown only when the app finds it among the item's
files with `resolvePicture`: the name is the sender's, the addresses are the app's.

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

// Raster pictures only: an SVG can hold scripts, and it would run them if its link opened it as a document of the app.
const PICTURE_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);

// The files sent with the item, by name. The addresses are the app's own (a route of its API, or blob URLs it made once
// and revokes when the item closes); a Map, so a name such as "__proto__" finds nothing.
const pictures = React.useMemo(
  () =>
    new Map(
      item.files
        .filter((file) => PICTURE_TYPES.has(file.type))
        .map((file) => [file.name, { thumbnailUrl: file.thumbnailUrl ?? file.url, href: file.url }] as const),
    ),
  [item.files],
);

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
      resolvePicture={(name) => pictures.get(name) ?? null}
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
| `resolvePicture` | `(name: string) => { thumbnailUrl: string; href: string } \| null` | none | Finds the picture a note names among the item's files. Given the name from the note's `picture:` line; returns the thumbnail's address and the full picture's, or `null` (the line stays text). See [A note's picture](#a-notes-picture). |
| `className` | `string` | | |

Labels (`DEFAULT_FEEDBACK_NOTES_VIEW_LABELS`), the ones with a `{0}` are templates: `notes` (names the list), `mapCaption`
(`{0}` × `{1}`: the window), `page` (`{0}`: the address of the first note's page, beside the caption), `noMap`,
`otherPages` and `notOnMap` (`{0}`: the numbers), `note` (`{0}`: the number, for screen readers, before the words and on the
"Show on page" link), `otherPage` (`{0}`: the address, on the card of a note made elsewhere), `howToFind` (`{0}`: how many
lines are folded), `showOnPage`, `picture` (`{0}`: the number; the picture's `alt` and the start of its link's name),
`openPicture` (said after it in the link's name: "Opens larger in a new tab"), and `kinds` (`element`, `text`, `area`). The kind of a note is the only word of a card that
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
- **A note's picture**, when the app's `resolvePicture` finds it: a thumbnail on the card, under the line that says what
  the note points at, that links to the full picture in a new tab. The `picture:` line is then taken out of the fold (at
  the shortest level, off the end of the note's only line). When the app finds nothing, or gives no `resolvePicture`, the
  line stays text, as it was.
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
- **An item sent before notes kept their place** (no note has a kind): cards without a kind, no map, and one line that says
  so (`noMap`).

## Keyboard and screen readers

The cards are the tab stops: one button each, named "Note 2 <words>" (`labels.note`, then the words), `aria-pressed` for the
selected one, and the "How to find it" summary and the "Show on page" link, whose name ends with the note's label ("Show on
page › Note 2") so a list of links says which is which. A note's picture is a link too, with a visible focus ring, named
by its text and where it goes ("The picture sent with note 2. Opens larger in a new tab"). The map is a sketch of what the cards already say,
so it is `aria-hidden` and its boxes are pointer-only (`tabIndex={-1}`): they light up their card, and moving focus to a
card lights up its box. It is not a second list of notes to tab through.

## A note's picture

Select on page can make a picture of what a note is about; the picture is sent with the item as a file, and the note's
last line names it: `picture: screenshot-20261219-101540.png` under the note, or ` · picture: …` at the end of its only
line at the shortest level. The word "picture" is the sender's translation (`PageNotesWords.picture`, which must not hold
` · ` or `: `), so the view does not read it: it gives the app what follows `<word>: ` at the end of the note's last line
(after its last ` · `, then from the line's start; two lookups at most), and the app says whether the item has a file of
that name. The lines above the last are not looked at.

- **The view fetches nothing.** `thumbnailUrl` goes into the `src` of an `<img loading="lazy">` (96 px tall, as wide as
  the picture's shape allows, never wider than the card) and `href` into the `href` of the link around it; they are used
  nowhere else.
- **It opens in a new tab** (`target="_blank"`, `rel="noopener noreferrer"`), like the pictures of `FeedbackThread`: the
  item stays open beside it. The link's name says so (`openPicture`).
- **The addresses are the app's.** Give addresses the app made or trusts: a route of its own API, a same-origin address,
  or a `blob:` URL it made from the file. The view takes only `http:`, `https:`, `blob:` and relative addresses, and
  `data:` for the thumbnail too (an `<img>` runs nothing). It reads the scheme with `URL`, as the browser does, so
  ` JavaScript:` or `java\tscript:` is no way round it. Anything else (`javascript:`, `data:` for the link, an empty
  address, one that does not parse) is not used: the line stays text, as if `resolvePicture` had returned `null`. Browsers
  refuse to open most `data:` URLs from a link, so the link cannot be one.
- **"Relative" includes `//host/…`**, which is another host: the browser reads it with the page's scheme. The view lets it
  through like any relative address, so do not give one the app did not make.
- **Never link an SVG or another active type as a document of the app's origin.** The link opens the full picture as a
  page. A sender's SVG (or HTML) opened from a same-origin address, or from a `blob:` URL the app made, runs its scripts in
  the app's origin. Give `resolvePicture` raster pictures only (PNG, JPEG, WebP, GIF, as the example does), and serve the
  files people send with `Content-Disposition: attachment` or a `Content-Security-Policy: sandbox` header. (In the
  thumbnail's `<img>` an SVG runs nothing; the link is what opens it.)
- **The name is the sender's text.** Look it up in the item's files; never make an address of it, or a note can point at
  a file that is not the item's (another item's, or a path the sender made up). A name the app does not find stays text,
  whatever it holds.
- **It is called while rendering**, for each note, again on every render: make it a lookup (a `Map`), not work. Make
  the item's blob URLs once, not in `resolvePicture`, and revoke them when the item closes. It should not throw; a throw
  counts as no picture (the line stays text), so a lookup that fails on a name the sender made up does not take the view
  down. What it returns is read once: the addresses checked are the ones used.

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
- a picture's addresses come from the app's `resolvePicture`, never from the text, and go only into a `src` and an
  `href`, after their scheme is checked ([A note's picture](#a-notes-picture)); the name the app is given stays text when
  it finds nothing;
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
- Making an address of a picture's name in `resolvePicture` (`/files/${name}`): the sender wrote the name. Look it up in
  the item's files.
- Calling `URL.createObjectURL` in `resolvePicture`: it runs on every render, so every render makes another URL that is
  never revoked.
