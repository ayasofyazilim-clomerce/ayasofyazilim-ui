# FeedbackNotesView

`FeedbackNotesView` from `@ayasofyazilim-clomerce/ui/custom/feedback-notes-view` shows the notes that were sent with a
feedback item by Select on page (`custom/feedback-select-tool`, written by `lib/page-notes`; see [Page notes](page-notes.md)): a card for each note, and a to-scale sketch of the sender's
window with each note's box, numbered like the cards. `parsePageNotesText` from
`@ayasofyazilim-clomerce/ui/lib/page-notes-text` is the reader under it. Together they are the reading side of an item: the
block of notes in the item's text is hard to read as it is, and this turns it into "where was the feedback given, and what
is it about".

Both take the item's text (or the notes already read) and their labels as props. They fetch nothing, know no backend and
make no link, selector or HTML out of what they read. A note's picture is shown only when the app passes a picture of that
name in `pictures`: the name is the sender's, the addresses are the app's.

## When to use

- The detail of a feedback item, in a drawer or on a page, beside the conversation: the sender's words in the thread, the
  notes in a column of their own.
- Not for making notes (that is Select on page, `custom/feedback-select-tool`) and not for opening the page a note was made on
  (the app does that, with [`showPageNotes`](page-notes-replay.md); the view only offers the link).

## Example

```tsx
import { FeedbackNotesView } from "@ayasofyazilim-clomerce/ui/custom/feedback-notes-view";
import { parsePageNotesText } from "@ayasofyazilim-clomerce/ui/lib/page-notes-text";

const notes = parsePageNotesText(item.text); // once: the app also needs `notes.before` and to know that there are notes

// Raster pictures only: an SVG can hold scripts, and it would run them if its link opened it as a document of the app.
const PICTURE_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);

// The item's own picture files. The addresses are the app's (a route of its API, or blob URLs it made once and revokes
// when the item closes). Plain data, so a Server Component can build it and pass it down.
const pictures = item.files
  .filter((file) => PICTURE_TYPES.has(file.type))
  .map((file) => ({ name: file.name, src: file.thumbnailUrl ?? file.url, href: file.url }));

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
      pictures={pictures}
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
| `pictures` | `readonly FeedbackNotesViewPicture[]` | none | The pictures sent with the item, by name (`{ name, src, href?, alt? }`). A note whose `picture:` line names one shows it; otherwise the line stays text. See [A note's picture](#a-notes-picture). |
| `className` | `string` | | |

Labels (`DEFAULT_FEEDBACK_NOTES_VIEW_LABELS`), the ones with a `{0}` are templates: `notes` (names the list), `mapCaption`
(`{0}` × `{1}`: the window), `page` (`{0}`: the address of the first note's page, beside the caption), `noMap`,
`otherPages` and `notOnMap` (`{0}`: the numbers), `note` (`{0}`: the number, for screen readers, before the words and on the
"Show on page" link), `otherPage` (`{0}`: the address, on the card of a note made elsewhere), `howToFind` (`{0}`: how many
lines are folded), `showOnPage`, `picture` (`{0}`: the number; the `alt` of a picture that has none of its own, and the
start of its link's name), `openPicture` (said after it in the link's name: "Opens larger in a new tab"), `kinds`
(`element`, `text`, `area`; also the words of the map's legend) and `hint` (under the map: "Point at a card or a box: both
light up. Boxes only, never a picture of the page."; an empty string draws nothing). The kind of a note is the only word of
a card that is not the sender's: everything else under a note is the block's own lines, word for word, in the sender's
language. A label passed as `undefined` (`labels={{ note: t.note }}` before its translation has loaded) keeps its English
default.

**The heading is the app's, and so is the count beside it.** The view draws no heading ("Notes on the page · 6"):
`notes.notes.length` is the count. If the app also says how many notes were made on the page the map shows and how many on
another ("5 on this page · 1 on another page"), those are two filters of `notes.notes`: `note.path === null` and
`note.path !== null`. Put that line beside the heading, not inside it (the heading names the list's region), leave
"on another page" out when it is 0, and let the row wrap on a narrow screen.

## What it draws

- **Nothing** for a text that holds no block of notes: show that text as it is. (No notes, no section, and the item looks as
  it did before.)
- **Cards.** One per note, in an ordered list: its number (in the colour of its kind) and the sender's words (a button:
  pressing it selects the note), then a line with its kind (a coloured badge) and the line that says what it points at, and the other lines (where it is
  and how to find it) folded under "How to find it (n)". A note of the shortest level has one line and nothing to fold. A note
  made on another page shows its address as text ("Made on another page: …"), never as a link. "Show on page ›" is at the
  top right of the card, when the app gives `onShow`.
- **A note's picture**, when `pictures` has the name the note gives: a thumbnail on the card, under the line that says
  what the note points at, that links to the full picture in a new tab. The `picture:` line is then taken out of the fold
  (at the shortest level, off the end of the note's only line). When no picture has the name, or there are no `pictures`,
  the line stays text, and the view draws exactly what it drew before.
- **The map.** Above it, a caption with the size of the window and, at the right, the page the notes were made on. Then a
  frame with the shape of the sender's window, at most 240 px tall, and a numbered box for each note, solid for an element
  or a text and dashed for an area, each in the colour of its kind: blue for an element, green for a text, amber for an
  area (the colours of the kind badge on the cards). A note with no kind, which only a hand-built `notes` can have on the
  map, is drawn in the primary colour. A window that is not one (a side over 100,000 px, or one more than 20 times the other)
  is not drawn: the cards are all there is, and the notes are said to be "not on the map". A box that is partly outside the
  frame is cut at its edge, and larger boxes are drawn under smaller ones. It is drawn from the stored boxes only: no picture of the page, nothing of its
  content. Notes made after scrolling share the frame, so two boxes may overlap although their things were far apart.
- **The legend**, under the map: a swatch and a word for each kind that has a box on the map, in the order element, text,
  area, with the words of `labels.kinds`. A kind with no box (its note was made on another page, or has no place) is not
  listed. No map, no legend. Blue and green are both solid, so the colour is what tells an element from a text on the map;
  the legend names the colours, and the card of each note says its kind in a word.
- **The hint**, under the legend and the lines about notes that are not on the map: `labels.hint`. No map, no hint.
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
by what is in it: the picture's text, then where it goes ("The picture sent with note 2 Opens larger in a new tab"; the
second part is screen-reader-only text, so no separator is put between them). The map is a sketch of what the cards already say,
so it is `aria-hidden` and its boxes are pointer-only (`tabIndex={-1}`): they light up their card, and moving focus to a
card lights up its box. It is not a second list of notes to tab through. The legend and the hint explain the sketch, so they
are `aria-hidden` too: the kinds are words on the cards. A test that reads the kind words with a text query finds them twice
while a map is on screen (once on a card, once in the legend): ask for them inside the card.

## A note's picture

Select on page can make a picture of what a note is about; the picture is sent with the item as a file, and the note's
last line names it: `picture: screenshot-20261219-101540.png` under the note, or ` · picture: …` at the end of its only
line at the shortest level. The word "picture" is the sender's translation (`PageNotesWords.picture`, which must not hold
` · ` or `: `), so the view does not read it: it takes what follows `<word>: ` at the end of the note's last line (after
its last ` · `, then from the line's start; two lookups at most) and shows the picture in `pictures` that has that name.
The lines above the last are not looked at.

```ts
interface FeedbackNotesViewPicture {
  name: string; // the file's name, as the note's line has it; an empty name matches nothing
  src: string; // the thumbnail
  href?: string; // the full picture, opened in a new tab; default: src
  alt?: string; // default: labels.picture with the note's number
}
```

- **The view fetches nothing.** `src` goes into the `src` of an `<img loading="lazy">` (96 px tall, as wide as the
  picture's shape allows, never wider than the card) and `href` into the `href` of the link around it; they are used
  nowhere else.
- **Matching.** A name matches the picture whose `name` is exactly it. The first picture with a name wins, even when its
  address is not used (the line then stays text); an empty name matches nothing. The view reads each picture's values
  once, when the array changes, so the address it checked is the one it uses.
- **It opens in a new tab** (`target="_blank"`, `rel="noopener noreferrer"`), like the pictures of `FeedbackThread`: the
  item stays open beside it. The link's name says so (`openPicture`).
- **The addresses are the app's.** Give addresses the app made or trusts: a route of its own API, a same-origin address,
  or a `blob:` URL it made from the file. The view takes only `http:`, `https:`, `blob:` and relative addresses, and
  `data:` for the thumbnail too (an `<img>` runs nothing). It reads the scheme with `URL`, as the browser does, so
  ` JavaScript:` or `java\tscript:` is no way round it. Anything else (`javascript:`, `data:` for the link, an empty
  address, one that does not parse) is not used: the line stays text, as if there were no such picture. Browsers refuse
  to open most `data:` URLs from a link, so the link cannot be one, and a `data:` `src` needs an `href` of its own.
- **"Relative" includes `//host/…`**, which is another host: the browser reads it with the page's scheme. The view lets it
  through like any relative address, so do not give one the app did not make.
- **Never link an SVG or another active type as a document of the app's origin.** The link opens the full picture as a
  page. A sender's SVG (or HTML) opened from a same-origin address, or from a `blob:` URL the app made, runs its scripts in
  the app's origin. The thumbnail can be opened too: an `<img>` runs nothing, but "Open image in new tab" on an SVG
  thumbnail served from a same-origin or `blob:` address opens it as a document of the app's origin as well (a `data:`
  thumbnail gets an opaque origin, so it stays safe). So both `src` and `href` must be raster: put raster pictures only in
  `pictures` (PNG, JPEG, WebP, GIF, as the example does), and serve the files people send with
  `Content-Disposition: attachment` or a `Content-Security-Policy: sandbox` header.
- **The names in the notes are the sender's text.** Build `pictures` from the item's own files, never from the names the
  notes give (`/files/${name}` for each), or a note can point at a file that is not the item's (another item's, or a path
  the sender made up). A name no picture has stays text, whatever it holds.
- **Blob URLs**: make them once per item, not while rendering, and revoke them when the item closes. Pass the same array
  while the item is open: a new one is read again.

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
- a picture's addresses come from the app's `pictures`, never from the text, and go only into a `src` and an `href`,
  after their scheme is checked ([A note's picture](#a-notes-picture)); a name no picture has stays text;
- the numbers of a box are read with a strict pattern, must be finite and at most 100,000, and a box that is not a place is
  left out; the numbers go into `style` only after that;
- every pattern is anchored, and the work is bounded by limits (text, line, quotes per line, notes, lines per note: the
  longest search is the closing quote of a note's first line, which tries at most 100 quotes over at most 2000
  characters); the reader does not run what it reads.

`selector` lines, addresses and test ids stay text. Whoever acts on them (the app's "Show on page") must check them
against the live page and the item's own address, not take them from the text.

## Look

Theme tokens only (`bg-card`, `border-primary`, `text-muted-foreground`, the `Badge` and `Button` of the library), so light
and dark both work. The colour of a kind is its status token (`info`, `success`, `warning`) as a tint for the fill, and the
token mixed with the theme's foreground for what has to be seen: an outline, a number, the ring of a lit box. A token on
its own is too pale for them on a light page. The mix reaches 3:1 for an outline against the frame and 4.5:1 for a number,
in light and in dark, and `src/test/feedback-notes-view-contrast.test.tsx` checks it against `globals.css`. It adds no stylesheet; the app's Tailwind must scan the library like for any other component.

## Common mistakes

- Parsing the text in the view and again in the app. Parse once with `parsePageNotesText` and pass `notes`.
- Showing the whole text as the sender's message as well as the notes. The words above the block are `notes.before`.
- Making `onShow` always available. Give it only when the item's notes can be shown: the view cannot know.
- Turning a `path` or a line into a link. They are the sender's text.
- Building `pictures` from the names in the notes (`/files/${name}`): the sender wrote them. Build it from the item's
  own files.
- Calling `URL.createObjectURL` while rendering: every render makes another URL that is never revoked. Make them once
  per item.
