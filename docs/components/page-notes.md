# Page notes

Three small libraries that let a person point at things on a live page and send what they pointed at as data and as plain text:

| Import | What it is for |
| --- | --- |
| `@ayasofyazilim-clomerce/ui/lib/accessible-name` | The role and the accessible name of an element, and the one safe way to read text from a page. |
| `@ayasofyazilim-clomerce/ui/lib/page-anchors` | What a note points at (an element, a piece of text, an area) as plain data. |
| `@ayasofyazilim-clomerce/ui/lib/page-notes` | The notes of one item as versioned data, and the plain text made from them at three levels of detail. |

They have no interface and no dependency. They take a document (or an element) and return data; the app draws the marks, the overlay and the composer. They never fetch anything and know nothing about a backend.

## When to use

- A "report a problem" or "feedback" feature where the person points at a button, selects a sentence or draws a box, and writes what is wrong.
- Any place where something on a page must be written down so that an agent or a developer can tell what was meant: the role and name of an element, the words of a quote, the place and the size of an area.

## Minimal example

```ts
import { describeElement, describeRange, describeArea } from "@ayasofyazilim-clomerce/ui/lib/page-anchors";
import { describePage, fitNotes, type PageNote, type PageNotesData } from "@ayasofyazilim-clomerce/ui/lib/page-notes";

// The person clicked an element of the orders table.
const anchor = describeElement(clickedElement, { skip: (element) => overlay.contains(element) });
const note: PageNote = {
  v: 1,
  n: 1,
  note: "Date looks wrong",
  kind: "element",
  url: location.pathname,
  anchor,
  at: new Date().toISOString(),
};
const data: PageNotesData = { v: 1, page: describePage(), notes: [note] };

// The text that goes with the message: the richest level that fits the room left.
const fitted = fitNotes(data, 2000);
if (fitted === null) {
  // Not even the short level fits: tell the person to shorten something. No note is ever dropped.
}
```

## The data

`PageNotesData` is versioned (`v: 1`) and goes into the draft as it is:

```ts
interface PageNotesData {
  v: 1;
  page: { title: string; lang: string; scheme: "light" | "dark"; viewport: { w: number; h: number; dpr: number } };
  notes: PageNote[];
}

interface PageNote {
  v: 1;
  n: number; // the number on its mark
  note: string; // the person's words (at most NOTE_MAX_LENGTH = 500; the interface enforces it)
  kind: "element" | "text" | "area";
  url: string; // the path only: no query, no hash; set it to `pathOf(location.href)` (see below)
  anchor: ElementAnchor | TextAnchor | AreaAnchor;
  picture?: string; // the name of the image file made for this note
  at: string; // ISO time
}
```

At most `MAX_NOTES = 10` notes belong to one item; the interface enforces it, the module only states it.

The three anchors are plain data too:

- `ElementAnchor`: `name` (`button "Save"`, the tag standing in for a missing role), `testId` (`{ id, inside, unique }`: `unique` says the test id was on one element only when it was described), `id` (only when it was on one element: an id that is on two elements says nothing about which one), `selector`, `text` (at most 120 characters), `box`, `scroller` and `context` (`heading`, `landmark`, `within`, `column`).
- `TextAnchor`: `quote` (at most 300 characters, white space collapsed, `truncated: true` when cut), `prefix` and `suffix` (up to 32 characters of the same block around it), `block` (the selector of the quote's own block when it has an identifier in it, else `null`: a selector like `p` or `main > p` says where, not which, and is not stored), `box`, `scroller`.
- `AreaAnchor`: `scroller`, `box` (relative to the scroller's content), `windowBox` (as drawn) and `covers` (up to five named elements that are mostly inside the area, largest first).

**Positions are relative to the scroller's content, not the window.** In many apps the window does not scroll and one inner element does, so a window position is wrong as soon as the content moves. A box is stored with the `scroller` it is relative to (a selector, `role "name"`, or `"window"`), and `toWindowBox` works the window position out from where the scroller is now.

## The text, at three levels

`formatNotes(data, level)` turns the data into plain text (not Markdown: it is shown unrendered). The same three notes at the three levels:

```text
Notes (3) · Orders · /en/orders · 1440x900                       <- short
1. "Date looks wrong" — cell "29 Dec 2026"
2. "Typo in the name?" — the text "Delivery address" · picture: screenshot-20261219-101540.png
3. "Too much space here" — area 490x82 at 434,108
```

```text
Notes (3) · Orders · /en/orders · 1440x900                       <- standard
1. "Date looks wrong"
   - cell "29 Dec 2026", column "Due date", in the table "Orders"
   - [data-testid="order-due-date"]
2. "Typo in the name?"
   - the text "Delivery address"
   - picture: screenshot-20261219-101540.png
3. "Too much space here"
   - area 490x82 at 434,108, covering the articles "Open", "Late", "Done"
```

```text
Notes (3) · Orders · /en/orders · 1440x900 · light               <- detailed
1. "Date looks wrong"
   - cell "29 Dec 2026", column "Due date", in the table "Orders"
   - [data-testid="order-due-date"]
   - box 120x24 at 300,200 in [data-testid="content"]
   - under the heading "Open orders"
   - in the main
2. "Typo in the name?"
   - the text "Delivery address"
   - between “…Valid” and “can be changed…”
   - in #note
   - box 140x20 at 20,460
   - picture: screenshot-20261219-101540.png
3. "Too much space here"
   - area 490x82 at 434,108, covering the articles "Open", "Late", "Done"
   - box 490x82 at 434,348 in [data-testid="content"]
```

`pathOf(url)` gives the path of an address: no host, no query, no hash, and a segment that looks personal or made up written `:id`. **Set a note's `url` to `pathOf(location.href)`**: the text applies it again, but `PageNote.url` is stored data and goes into the draft as it was given, so a raw `/customers/1000123` would leave with it. A note made on another path than the first note adds its path to its line, at every level. An inner double quote in a quoted text is written `\"`, and every quoted text stays on one line.

`fitNotes(data, budget)` returns the richest level whose text is at most `budget` characters, with that text: `{ text, level }`. It returns `null` when not even the short level fits, so the caller can refuse to send; it never drops a note to make it fit. With no notes it returns `{ text: "", level: "detailed" }`.

## Describing

| Function | Gives |
| --- | --- |
| `describeElement(element, options?)` | An `ElementAnchor`. |
| `describeRange(range, options?)` | A `TextAnchor`, or `null` when the selection cannot be described (see "What is never read"). |
| `describeArea(box, root?, options?)` | An `AreaAnchor`. `box` is in window coordinates, as it was drawn; the scroller is the nearest scrolling ancestor of the element under the middle of the area. |
| `rangeRefusal(range)` | Why a selection is refused: `"empty"`, `"shadow"`, `"private"` or `"field"`, or `null`. |
| `describePage()` | The title, the language, the colour scheme and the size of the window. |

`options`: `root` (where selectors and ids are checked for being unique; the document by default), `testIdAttribute` (`data-testid` by default), and `skip(element)` to ignore the tool's own elements, such as an overlay.

The selector is made of the tag, the test id, a stable id, the role, `name`, `type` and `aria-label`, in at most four hops, and is checked to match only that element. It is never made of utility classes and never of positions (`:nth-child`). It is `null` when no such selector exists.

## What is never read

These rules are in `accessible-name` and apply to every name, text, quote, selector and cover in the anchors:

- **The value of a field.** A text input, a text area, a select, a content-editable region and the custom roles `textbox`, `searchbox`, `combobox` and `spinbutton` are named by their label and nothing else; their text is left out of every other name and text. What is strictly inside a field (an image or a span in an editable region) has no name at all, no id, no test id and no selector: its anchor holds the role and nothing else. It also names no container and no heading for anything else.
- **A private region.** Put `data-feedback-private` on a region whose text must not leave the page. Everything in it is `[hidden]` (the data always holds exactly `[hidden]`; the text puts the app's word in its place, see below), the anchors of what is in it hold no test id, id or selector, and a selection that touches it is refused (`rangeRefusal` gives `"private"`).
- **Text that is not shown.** Hidden elements, the content of a closed `details` (its `summary` is read; an open `details` is read whole), the fallback content of a `canvas`, the `desc` of an SVG, what is under `content-visibility: hidden`, a light child that a host with an open shadow tree has no slot for, the fallback of a slot that has nodes assigned to it, and a light child that a shadow tree slots into something that is not drawn (a `hidden` or `display: none` wrapper, a closed `details`, whatever sits above it in the composed tree). An SVG's `title` is its name. This holds for names, text, quotes, the headings above an element and the names of the columns: a heading that is not drawn is not the heading of what comes after it, a column header that is not drawn names no column (`context.column` is `null`, and the header at the next position does not stand in for it), and a label, a legend, a caption or a figcaption that is not drawn names nothing (the element has the name it has without it, the role alone when there is nothing else, as in the browser's own accessibility tree). For names, headings and column headers "not drawn" includes hidden from assistive technology: a heading, a header, a label, a legend, a caption or a figcaption that is `aria-hidden="true"`, or inside something that is, names nothing although it is drawn. A selection's block and a scroller that are only `aria-hidden` are drawn and are described as usual. A selection whose block is not drawn gives no anchor (`describeRange` gives `null`), whatever is drawn again inside the block (`visibility: visible` inside `visibility: hidden`); a scroller that is not drawn is written as its role or its tag, with no name and no selector, and the box stays relative to it. (A closed shadow root cannot be looked into: its host counts as drawing its light children.) What an element that is drawn again with `visibility: visible` inside something `visibility: hidden` is described with does not come from the parts that are not drawn: no test id, no selector hop and no container name is taken from them. The exceptions are the ones listed under "Known limits": a name taken through `aria-labelledby`, an element that is passed to `describeElement` although it is not drawn, and the fallback content of `video`, `object`, `iframe`, `progress`, `meter` and an `optgroup`.
- **Ids that look like personal data.** An id, a test id or an attribute used in a selector is not written down when it:
  - holds an `@`, written as it is, as `%40`, `&#64;`, `&#x40;`, `&commat;` or `\u0040`, or fullwidth (`＠`, `﹫`);
  - holds a run of seven or more digits of any script once the white space, every punctuation mark and symbol (dashes of any kind, dots, underscores, slashes, commas, brackets, quotes, `; : | * + ~ = & # \ ' $ % ^ ! ? < >`, the bullets and dots of other scripts), every other separator, every combining mark and every character that is not drawn (the zero-width ones, the joiners, the direction marks, the soft hyphen) between the digits are taken out (`555-123-4567`, `555;123;4567`, `555_123_4567`, `1,234,567,890`, `4111 1111 1111 1111`, `DE89 3704 0044 0532 0130 00`; a date such as `2026-12-20` has eight digits and counts). A letter between the digits is not taken out: they are two numbers;
  - holds a JSON web token (`eyJ…` followed by two more parts), read in one pass over the value, not by a pattern that can backtrack.

  A value is looked at as written and with one layer of writing taken off up to three times (`%40`, `%2540`, `&#37;40`, `%252540`); a part that does not decode (`%35%35%`) is looked at as it is. A value of more than 128 characters is not looked into and not written down: an id or a test id that long is left out, and a path segment that long is `:id`.

  A test id is also left out when it looks generated (a UUID, a long hex string, digits only), like an id. The nearest test id above it that is usable is taken instead, when there is one within three levels. **Names in words** (`user-john-smith`, `john.smith`) cannot be told by a pattern: put `data-feedback-private` on what carries them, or keep them out of ids and test ids.
- **The page title and the path.** The title is cut to 120 characters, on one line, without direction controls, both when the page is described and when the text is made. A path segment that looks personal or like a made-up identifier is written `:id` in the text (`/customers/1000123` is `/customers/:id`); a plain number such as `12` stays, and so does a word.
- **Direction controls.** The embeddings, overrides and isolates of the bidirectional algorithm (U+202A to U+202E and U+2066 to U+2069) are removed from all page text. The two marks (U+200E, U+200F) and right-to-left text itself stay.
- **`textContent` and `innerText` are never used.** A text area's default value is a text node and a select's text is all of its options.

A selection is refused when it is empty (`"empty"`), inside a shadow tree (`"shadow"`), or touches a private region or a field (either end inside one, or one between the two ends). `describeRange` also gives `null` for a selection whose block is not drawn, or that holds no text a person saw; `rangeRefusal` has no reason for those, since nothing in them is private.

## Shadow trees

Privacy follows the composed tree, where things are drawn:

- An element in an open shadow tree whose host is inside a private region or a field counts as inside it.
- A light child that a shadow tree slots into a private element or a field counts as inside it, wherever it is written. This holds for the names, the text a parent reads, a selection that spans it, and a quote.
- A light child that a shadow tree slots into something that is not drawn is not read: not as text, not as a heading above anything, not as a name, not in a quote. The same walk through the composed tree (slot, shadow host) answers for text nodes and elements.
- An element in a shadow tree has no id and no selector (a page query cannot reach it), and a selection inside a shadow tree is refused.
- A closed shadow root cannot be looked into; what is slotted into it is judged by where it is written, and its host counts as drawing all its light children. To keep something inside one private, put `data-feedback-private` on the host in the light tree: privacy walks through the host, so everything it holds is private.

## Words and translation

Every fixed word of the text ("Notes", "area", "covering", "column" and the rest) is in `DEFAULT_PAGE_NOTES_WORDS`, in English. Pass your own `PageNotesWords` as the last argument of `formatNotes` and `fitNotes`, with `plural(role)` making the plural of a role:

```ts
const words: PageNotesWords = { ...DEFAULT_PAGE_NOTES_WORDS, notes: "Notlar", hidden: "[gizli]" };
formatNotes(data, "standard", words);
```

`words.hidden` is what stands for `[hidden]`. The data holds `[hidden]` always; `formatNotes` puts `words.hidden` in its place in every string that comes from an anchor (name, text, quote, covers, context, scroller, block), and leaves the person's own words alone.

## Limits

| What | Limit |
| --- | --- |
| Notes in one item | 10 (`MAX_NOTES`, enforced by the interface) |
| The person's words in a note | 500 characters (`NOTE_MAX_LENGTH`, enforced by the interface) |
| An element's text | 120 characters |
| A name | 80 characters (40 for a cover or a column) |
| A quote | 300 characters; the words around it 32 characters on each side, in the same block |
| What an area covers | 5 elements, each at least 60% inside the area |
| A selector | 4 hops |
| Text read from one text node | 10,000 characters; a selection that reaches past them is refused |
| Where the heading above an element is looked for | up to 3,000 nodes back from the element |
| The page title | 120 characters |
| An id, a test id or a path segment | 128 characters: a longer one is not looked into (it counts as personal and as generated) and is not written |

The answers about ancestors, roles and computed styles that one `describeElement`, `describeRange` or `describeArea` call works out are remembered until it returns (`reading` in `@ayasofyazilim-clomerce/ui/lib/accessible-name`; calls nest), so an element's style is asked for once. The tests pin this by counting `getComputedStyle` calls, queries below an element and tree walks, not by time. Describing a quote reads the text of its own block, once.

## Known limits

Recorded, not fixed:

- **The page title is not checked for personal data.** It is cut to 120 characters, on one line, and has the direction controls removed, but an app that puts a name or a number in its title writes it into the data. Keep them out of the title, or do not describe the page.
- **A path segment is masked by what it looks like.** `/orders/a:b` is written `/orders/:id` because `:` is how frameworks write generated ids: a segment that is a name with a colon in it is masked too. Masking more than needed is the safe direction.
- **`describeElement` writes the text of what is not drawn if it is asked to describe it.** An element that is not drawn can still be described if the caller passes it (`p` in a closed `details`, `noscript`, an SVG `desc`): a caller that lets a person pick should not offer one.
- **A name taken through `aria-labelledby` or `aria-describedby` is read from its target even when the target is hidden**: that is how the accessible name is defined, and it is read by the same rules as any other text (the value of a field and a private region are never read). A label, a legend, a caption or a figcaption that is not drawn is not read for a name: only `aria-labelledby` reads one hidden.
- **The fallback content of `video`, `object`, `iframe`, `progress`, `meter`, and an `option` of an `optgroup` outside a select, is read** by `describeRange` (as text of the page) although the browser does not draw it: it is not in the drawn rules. A page that puts text there should keep it out of selections.
- **`looksPersonal` does not catch every way to write an address or a number.** It does not see an address written as `a%u0040b`, `a\x40b`, `a\100b`, `a&#64b` (no semicolon), `a&amp;#64;b`, `name [at] host` or `name at host` (words look like a sentence, and a pattern cannot tell them apart), nor a run of digits with a letter in between, a CJK `一` or a subscript letter. Put `data-feedback-private` on what holds one.
- **`looksPersonal` also masks ordinary ids that contain seven digits**: `item-1234567`, `v1.2.3.4567`, `v1[2]3!4567` and a date such as `2026-12-19` are not written down, whatever the punctuation between the digits. Masking more than needed is the safe direction.
