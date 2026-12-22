# Select on page: notes on the live page for the feedback panel

Status: plan approved (advisor, 2026-12-19). PR 1 (the launcher contract, `accessible-name`, the describe functions of `page-anchors` and `page-notes`) is merged (e4af972e). PR 2 (the overlay, the tool, `windowBox`, `findAnchor` and the picture of an area) is being built; its overlay and tool run end to end in a local trial. A reading side was added on 2026-12-21 as later PRs: see "Reading the notes back" and "Delivery". The owner decided on 2026-12-21 that the picture of an area stays in PR 2.

## Intent

Someone who sends feedback often means "this, here". The panel takes text and images, so the "this" is lost or has to be
described by hand. The panel gets a way to **select something on the live page, write a note on it, and send the notes
along with the item**.

Three kinds of people read what is sent, and the design serves all three:

- **AI agents** read it as pasted text. They need what each note is about in a form they can find again.
- **Support people** read it in a list of items. They need to understand it at a glance, without technical words.
- **Developers** need the element, its test id, the page and the size of the window, to reproduce it.

The product owner asked for what such page-feedback tools can do, built from scratch: no code taken from any of them
and no library added. What is taken is the idea of each, written fresh:

| Idea | Used here |
|---|---|
| Click an element, get a name and a short selector for it | element note |
| Select text, keep the quote with the words around it, so it can be found again | text note |
| Draw a box around an area | area note |
| Output a person and an agent can both read, in more than one level of detail | a Markdown block in three levels |
| Versioned structured data | the same notes as JSON in the draft, kept for later |

Decided with the product owner (2026-12-18 and 2026-12-19), after seven mock-ups:

- built from scratch, in this library; the audience is agents, support people and developers alike;
- the notes travel **inside the item's text** now, as a readable Markdown block, within the existing 4000-character
  limit. The data shape is fixed so that a text file attachment can carry the same block once the feedback service
  accepts one; the switch must stay small (see "The switch to a file");
- **version 1 has three modes: Element, Text and Area**. Not multi-select, not animation pause;
- **an optional picture of the selected area** (desktop only, one share prompt each time, through the same screen
  capture the Snip tool uses). It is a step the person chooses per note, never the default;
- limits as drawn in the mock-ups: **10 notes per item, 500 characters per note**;
- **form-field values are never read**; a region an app marks private shows as "[hidden]";
- the person can **read the exact text that will be sent** before sending it.

The word on the button is "Select on page".

## Goals

1. A person can select an element, a piece of text or an area of the live page, write a note on each, and send. The
   item carries, in Markdown below their own words, what each note is about.
2. Pasted whole into an AI agent, that block is enough: for each note, what it points at, how to find it again, on
   which page and window size.
3. A support person can read the block without technical knowledge: each note starts with the words the person
   wrote and a plain description ("the button 'Save'", "the text 'Expires 12.03.2026'").
4. The same data exists as versioned JSON in the draft. A file or a backend field can take it later without redoing
   the tools.
5. A note can carry an optional picture of its area, taken with the browser's screen capture, cropped to that area.
6. With the feedback module off, no code of this ships. With it on, the overlay loads only when the button is pressed.
7. The person sees exactly what will be sent before sending.

## Non-goals

- A review tool: no threads, replies, statuses or assignment.
- Recording: no replay, no clicks, no console or network capture.
- **No React component names and no source file or line.** They exist only in development builds and are of no use to
  a real user's report. A note is identified by `data-testid`, role and accessible name, nearby text and the page.
- No dump of computed styles: it is large and the limit is small.
- No animation pause, no multi-select, no layout rearranging.
- No backend change and no new endpoint. If the service lacks something, the exact issue text goes to the people who
  own it; nothing is sent from here.
- No other site: it works on the page of the app it runs in.
- No screenshot of the whole page and no page-to-image library.

## Anti-goals

These would make it a failure even if it technically works.

- A send that drops notes in silence to fit the text limit.
- Capturing personal data nobody chose to send. Pages show names, photos and documents; what the tool reads must be
  small, visible to the person, and refusable (see "Personal data").
- Making the app heavier when the module is off or the tool is not used.
- Leaving the page broken: a stuck handler, a stuck selection, a stuck overlay, locked scrolling, lost focus.
- A picture that shows something other than the chosen area, or one taken without the person pressing for it.

## Constraints found in the code

- **The launcher.** `FeedbackAttachmentTool.run(context)` resolves `File | File[] | null`; the context is
  `{ files, hidePanel, showPanel }`; `FeedbackDraft` is `{ title, text, visibility }`. A tool can hand back images but
  nothing structured: the contract has to grow, additively.
- **Text.** `textMaxLength` is 4000 and the first line of the text becomes the title. The limit counts only what the
  person types today.
- **Images.** Up to 5, 10 MiB each, PNG, JPEG or WebP. A picture of an area is one of them.
- **Test ids.** Host apps require `data-testid` on interactive elements and use it widely; rows, cards, headings and
  plain text usually have none. A selector built from utility classes would break with every style change, so it is
  not used.
- **Screen capture.** `getDisplayMedia` asks for permission every time and needs a click just before it; the page
  cannot restrict the choice. `lib/screen-capture` already handles this (the call before the first `await`, a still
  frame, every track stopped) and is reused.
- **The page while the panel is hidden.** Checked live: with the panel hidden the launcher leaves nothing on the page.
  There is no pointer-events lock, no scroll lock, no `aria-hidden` or `inert`, and no dialog (the panel is unmounted).
  So no launcher change is needed for the page to be live, and the overlay must itself be non-modal (see "Keyboard and
  focus").
- **Where the text is read.** The thread screen shows an item's text as plain text with its line breaks
  (`whitespace-pre-wrap`); it does not render Markdown. So the block has to read cleanly as plain text: no bold
  markers, no heavy punctuation. It is still valid Markdown for an agent.
- **What scrolls.** In the consuming app's shell the window does not scroll: `body` is `overflow: hidden` and the page
  scrolls inside `main` (`overflow: auto`). Checked live, with the panel never opened. So `window.scrollX/Y` is always
  0, a "page coordinate" is meaningless, and a box measured against the window is wrong after the content scrolls. A
  note's box is therefore stored **relative to its scroll container** (see the anchors), and marks follow with a
  `scroll` listener in the capture phase on `document` (scroll events do not bubble) and a `ResizeObserver`.
- **The address.** The consuming app sends a stable page key and an address without the query. A note's `url` follows
  the same rule: the path only, no query and no hash.
- **Selections** inside a shadow tree are unreliable through `Selection.getRangeAt`. Text inside a shadow tree is not
  noted by text; the element is.
- **Library rules.** Text comes in as props with English defaults, theme tokens only, every module is a subpath
  export, a test for every behaviour, a new dependency needs a reason, the repository is public (no names, hosts or
  real data), and a release needs an owner.

## Approaches

### Where the structured part goes

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | Inside the item's text: a Markdown block under the person's words | No backend change. Readable by people and agents as it is. Costs characters from the 4000. |
| B | A structured field on the item | Cleanest for tools. Needs backend work first. Kept open: the JSON is built now, so B is only wiring later. |
| C | The block as an attached `.md` or `.json` file | The right place once the service accepts one; today the image route takes only PNG, JPEG and WebP. See "The switch to a file". |

### How a tool gives the launcher the structured part

| | Approach | Trade-off |
|---|---|---|
| **1 (chosen)** | A tool may return `{ files?, details? }`; the draft carries `details` | Small and generic: the launcher stays ignorant of notes. Any later tool can use it. |
| 2 | Keep the data beside the `File` objects, keyed by file | Rejected: a tool that makes no file has nowhere to put it, and it is fragile. |
| 3 | The tool writes the block into the text box | Rejected: it eats typing room, the person can break it by editing, and it cannot be edited as a whole. |

### How the picture of an area is taken

| | Approach | Trade-off |
|---|---|---|
| **P1 (chosen)** | When the person ticks "Add a picture of this area" on a note, saving the note opens the browser's share prompt, crops the stream to the area with Region Capture (`cropTo`), takes one frame with the overlay out of the way, and stops the share | One prompt per picture, stream open for about a second. Exact, and `cropTo` existing proves the surface is this tab. Chromium-based browsers only; elsewhere the tick is not offered. |
| P2 | One share held open for the whole session | Fewer prompts, but the browser shows "sharing" for minutes and the person forgets it. Rejected. |
| P4 | Crop the shared frame by scaling the note's box (no Region Capture) | Works only if the shared surface is this tab and the window is not emulated or resized, and nothing proves the first. Rejected. |
| P3 | Capture the page in code (draw the DOM to a canvas) | Needs a new dependency and does not match what the person sees. Rejected. |

## Design

### Pieces

All in this library, as separate modules, each a subpath export.

1. **`lib/page-notes`**: pure functions, no UI.
   - the types (below);
   - `describeElement(element)`, `describeRange(range)` and `describeArea(box, root)` make an anchor;
   - `findAnchor(anchor, root)` finds it again: **moved to PR 2** (see "PR 2 starts with"); PR 1 only describes;
   - `formatNotes(notes, page, level)` writes the Markdown;
   - `fitNotes(notes, page, budget)` picks the richest level that fits and says so when none does;
   - `accessibleName(element)` and `roleOf(element)`, small and without a dependency.
2. **`lib/feedback-compose`**: `composeFeedbackText(draft)` and `detailsLength(details)`, so every app builds the final
   text, and the launcher counts it, in one place.
3. **The launcher change** (`custom/feedback-launcher`): `details` (next section).
4. **`custom/page-notes-overlay`**: the overlay. A toolbar, a note box, numbered marks, the three modes. It draws into a
   container on `document.body` through `lib/mount-overlay`.
5. **`custom/feedback-select-tool`**: `createSelectOnPageTool(options)`: adapts the overlay to the launcher's tool
   contract, loads the overlay's code lazily on the first press, and does the optional picture.

### The launcher contract

Additive. Apps that pass no tools see no change.

```ts
interface FeedbackDetail {
  /** Unique within the draft; a tool uses its own id. */
  id: string;
  /** What it is, for the chip: "3 notes on the page". */
  label: string;
  /** The Markdown block that is added below the person's words. */
  text: string;
  /** The same thing as versioned data. The launcher keeps it and hands it to onSubmit; it never reads it. */
  data?: unknown;
}

interface FeedbackToolResult {
  files?: File[];
  details?: FeedbackDetail[];
}

// FeedbackAttachmentTool.run  →  Promise<File | File[] | FeedbackToolResult | null>
// FeedbackAttachmentContext gains:
//   details: FeedbackDetail[]   the draft's details now, so a tool can edit its own
//   textBudget: number          room left for details, in characters
// FeedbackDraft gains:
//   details: FeedbackDetail[]   always an array; [] when none
```

- A tool's `details` **replace all of that tool's earlier details** (matched by id). An empty array removes them.
  That is how "edit" works: the chip's Edit button runs the tool again, with the current details in the context.
- The launcher shows one chip per detail under the text box: its label, **View** (the exact block that will be sent,
  read-only), **Edit** (runs the tool again) and **Remove**.
- The character counter counts the person's text plus every detail's text against `textMaxLength`. When it is over,
  sending is blocked with a clear message ("N characters too long: shorten the text or remove notes"). Nothing is
  dropped.
- `draft.text` stays the person's own words and `draft.title` still comes from their first line only. The app builds
  what it sends with `composeFeedbackText(draft)`: the text, a blank line, then each detail's text.
- Text stays required. Notes alone do not make a sendable item.
- An app that adds this tool must send `composeFeedbackText(draft)` and not `draft.text`, or the notes are left out.
  The tool's docs say so first, and the consuming app's wiring has a test that the sent text contains the notes.

### The switch to a file

Everything that depends on "the block goes in the text" lives in two places: `composeFeedbackText` and
`detailsLength`. When the feedback service accepts a text file, the change is: the app builds a `.md` file from
`draft.details` with the same `text`, passes it with the images, and the launcher stops counting it against
`textMaxLength`. The notes, the block and the tools do not change. This is why the block is plain Markdown that stands
on its own, with the page and window in its first line.

### The note (version 1)

```ts
interface PageNote {
  v: 1;
  n: number;                    // the number on its mark
  note: string;                 // the person's words, at most 500 characters
  kind: "element" | "text" | "area";
  url: string;                  // the path only, no query and no hash; the same rule as the item's address
  anchor: ElementAnchor | TextAnchor | AreaAnchor;
  picture?: string;             // the name of the image file made for this note, when there is one
  at: string;                   // ISO time
}
interface PageInfo {
  title: string; lang: string; scheme: "light" | "dark";
  viewport: { w: number; h: number; dpr: number };
}
// FeedbackDetail.data = { v: 1, page: PageInfo, notes: PageNote[] }
```

What each anchor holds:

| | Holds | Notes |
|---|---|---|
| `ElementAnchor` | `name` (role and accessible name: `button "Save"`), `testId` (its own, or the nearest ancestor within 3 levels, marked "inside"), `id` (unless it looks generated), `selector` (at most 4 hops from tag, `data-testid`, stable id, role, `name`, `type`, `aria-label`; never utility classes; checked to match exactly this one element, `null` if it cannot be made unique), `text` (visible, at most 120 characters), `box` (relative to its scroll container, with `scroller` as for an area), `context` (the nearest heading above and the nearest landmark's name) | A name and a test id are enough for a person and an agent. The selector is for a developer. |
| `TextAnchor` | `quote` (at most 300 characters), `prefix` and `suffix` (up to 32 characters each, from the same block), `block` (the nearest block element's selector or test id), `box` (as for an element) | The quote with its neighbours says which of several repeats of the words was meant. |
| `AreaAnchor` | `scroller` (the nearest scrolling ancestor of where the area was drawn: its name or test id, or `"window"`), `box` relative to that scroller's content, `windowBox` as drawn, and `covers`: up to five elements whose boxes are mostly inside, by name | Gives an agent words for a drawn shape. The scroller keeps the area right when the content has scrolled since. |

### The block that is sent

Shown at the level the tool picks when there is room. Three levels exist (compact, standard, detailed); the tool picks
the richest that fits the room left, and the person never has to choose.

```text
Notes (3) · Orders · /en/orders · 1440x900

1. "Date looks wrong"
   - cell "29 Dec 2026", column "Due date", in the table "Orders"
   - [data-testid="order-due-date"]
2. "Typo in the name?"
   - the text "Delivery address"
   - picture: screenshot-20261219-101530.png
3. "Too much space here"
   - area 490x82 at 434,108, covering the cards "Open", "Late", "Done"
```

Plain text with a numbered list and dashes: it reads the same where Markdown is not rendered (the thread screen) and
where it is. The person never chooses the level (board 6: "the tool picks the richest of three levels that fits"). At the detailed level each note adds the box, the quote's
neighbours and the heading it sits under. A rough count is 150 to 250 characters a note at the standard level, so about
15 fit beside a 400-character message; the cap is 10 notes.

### What the person does

```
 ┌ Send feedback ────────────────── ✕ ┐
 │ [Problem] [Idea] [Question]         │
 │ ┌─────────────────────────────────┐ │
 │ │ The dates look wrong            │ │
 │ └─────────────────────────────────┘ │
 │ ⌖ 3 notes · Home   [View] [Edit] [✕]   ← new chip
 │ [▣] [✂] [⌖]            [Only me ▾] (↑)│   ⌖ = Select on page (new)
 │ ⌖ Home                  612/4000    │
 └─────────────────────────────────────┘
```

1. Press **Select on page**. The panel and button leave the screen (`hidePanel`) and a small bar appears at the top:
   **Element · Text · Area**, the note count, **Cancel**, **Done**.
2. **Element:** the page under the pointer is outlined with its name (`button "Expiring 1"`). A click selects it;
   **Parent** and **Child** (and the arrow keys) move to the parent or child, because the deepest element under a
   pointer is often an icon inside the button the person means. A note box opens next to it with the name, a text
   area, the count (54/500), the picture tick (desktop only), **Cancel** and **Add note**.
3. **Text:** select text as usual; a small "Note on this text" button appears by the selection and opens the same note
   box.
4. **Area:** drag a rectangle; the same note box opens.
5. Each saved note gets a numbered mark on the page; the bar lists them and lets the person edit or delete one. Marks
   follow the page when it scrolls or resizes. If an element is gone, its mark is hidden and the bar says so.
6. **Done** brings the panel back with the chip, and focus goes to the text box, as after every tool. **Cancel**
   leaves the draft as it was.
7. Clicks do not act on the page in Element and Area mode (they select). In Text mode the page stays live, so the
   selection works, but a link click is held back. If the address changes while the overlay is open, the overlay ends
   and keeps what was saved; every note keeps the address it was made on.

On a touch screen a tap selects in Element mode, a drag draws in Area mode, and the note box is a sheet at the bottom;
the share-based picture is not offered where the browser cannot capture the screen (most phones).

**Keyboard and focus.** The overlay is **non-modal**: no focus trap, no scroll lock, no `aria-hidden` on the page. (The
Snip view is a modal dialog because it covers the whole screen; this one must leave the page live for Text mode and for
scrolling.) The bar is a `role="toolbar"` and the three modes are a radio group (only one is on). The note box is a non-modal
`role="dialog"` with a label; when it opens, focus goes into its text box, and after Add note, Cancel or Esc focus goes
back to the picker. Element mode must move the outline
through the page without moving real focus into it, where it could open a menu or scroll something. So it is one
composite widget, the **page picker**, one element with `role="application"` (scoped to it alone, so a screen reader
passes the arrow keys through), an `aria-roledescription`, a label, and `aria-describedby` pointing at its
instructions. It is a single focus stop after the bar's buttons: while it has focus, Left
and Right move the outline to the previous and next focusable element of the page (in document order, visible, not in
the overlay), Up and Down move to the parent and the child, Enter selects, and Esc leaves. Real focus stays on the
picker the whole time (`aria-activedescendant` cannot point at the page's elements, so it is not used); the outline
and a polite live region say what is outlined (`button "Expiring 1"`, 3 of 41). Tab
leaves the widget, as it does for any composite widget. Text mode uses the browser's own keyboard selection
(Shift+arrows) with the note button reachable by Tab; Area is pointer-only (keyboard users use Element). **Esc** closes
an open note box first; with none open it leaves the picking mode and keeps the saved notes (the same as Done). The
overlay announces the mode and the count through the live region. This is a custom keyboard-driven widget, so the
advisor has ruled on the roles above; it is asked again on the finished focus handling before the pull request, as
repository policy says.

### The picture of an area

What a spike on 2026-12-19 showed, in a real Chromium with the real `getDisplayMedia` (flag-selected, as for Snip):

- **Region Capture works and is exact.** The track a person gets when they share *this tab* has `cropTo`. With a
  temporary `<div>` over the area and `CropTarget.fromElement(div)`, `track.cropTo(target)` made the frames exactly the
  box times the pixel ratio (a 300×200 box gave 600×400 at ratio 2), with the right pixels in it (the box's colour in
  the middle, its border at the corner). No coordinate maths is needed.
- **It also proves the surface.** When a *window* was shared instead, the track had no `cropTo` at all. So "it is this
  tab" is decided by `cropTo` existing and resolving, not by guessing from proportions. (A shared *other tab* is a
  tab capture too: `cropTo` is expected to reject there, which is handled as "no picture"; that case was not tried.)
- **The sizes agree when the window is real.** In a normal window the frame is the window times the pixel ratio and a
  box lands exactly where the maths says (a box at 410,260 showed at 821,521 at ratio 2). A 132 px difference seen
  earlier came from the test driver's emulated viewport (800 high against a real content area of 669), not from a
  sharing bar; it is a reason not to trust size maths, and the plan does not use it.
- Where `CropTarget` or `cropTo` is missing (other browsers), the tick is not offered, as for a missing
  `getDisplayMedia`. The note works without a picture there.

The flow:

- The tick **Add a picture of this area** is on the note box only where Region Capture exists (and so
  `getDisplayMedia`), and only when the area is at least partly in the window. It is off by default and never
  remembered.
- On **Add note**, in that click and before the first `await`: open the browser's picker with the current tab
  preferred (`openScreenStream` gets an options parameter for this; its default behaviour and test do not change).
  Then hide the overlay and marks, crop to the target, wait two frames, grab one frame (`frameFromStream`), stop every
  track, remove what was added and bring the overlay back.
- **The target.** An element note crops to **the element itself**: a spike showed `CropTarget.fromElement` accepts a
  button, span, paragraph, table cell, link, image, input, heading, list item, svg, section and div, and Region Capture
  follows the target on every frame, so a layout shift after the note was made cannot move the crop. A text or area
  note crops to a transparent `<div>` placed **absolutely inside the area's scroll container** (not `position: fixed`),
  over the part of the area that is visible. The crop is clipped to what is visible: an area scrolled fully out of view
  gives a degenerate frame (seen: 400×14 for a 200×120 box), so the tick is off for an area with no visible part, and
  the note says the picture covers only the visible part when it is clipped.
- The tick is also off when the strip already holds `maxImages`.
- If `cropTo` is missing or rejects (the person shared a window or screen), no picture is made, the note is kept, and
  one plain line says why. A cancelled picker keeps the note without a picture and says nothing is wrong; any other
  failure keeps the note and shows one line.
- The frame goes through `encodeImage` under the app's `types` and `maxBytes` and is named like a snip. It joins the
  strip as an ordinary image (the person can remove it or draw on it) and counts toward `maxImages`. The note's block
  names the file. An area that overlaps a `data-feedback-private` region is refused with a message.

### Open for PR 2, and known limits left on purpose

- **Repeated elements.** The rows of a table, the cards of a list and the Edit button in each of them share a role and a
  name. A describe-time anchor holds an identifier only when one is on one element; PR 2's `findAnchor` must treat the
  others as not told apart (see "PR 2 starts with"), and decides how a row is named (below).
- **Fallback content of `video`, `object`, `iframe`, `progress`, `meter` and an `option` of an `optgroup` outside a
  select** is read by `describeRange` although it is not drawn; the drawn rules were not widened. Recorded in the docs.
- **`looksPersonal` does not catch** an address or a number written as `a%u0040b`, `a\x40b`, `a\100b`, `a&#64b` (no
  semicolon), `a&amp;#64;b`, `name [at] host` or `name at host` (a pattern cannot tell words from a sentence), nor digit
  runs separated by `^ ! ? % $ < > [ ] { } " § ¶ ¡ ¿`, a CJK `一` or a subscript letter. It masks ordinary ids that
  contain seven digits (`item-1234567`, `v1.2.3.4567`, a date), the safe direction. Recorded in the docs.
- **Row identity.** For a cell in a table of repeated rows, the note holds `cell "Pending"`, the column and the table,
  and nothing that names the row, so a reader (a person or an agent) cannot tell row 1 from row 2. PR 2 decides how a
  note names its row (the row's first cell, a row test id when there is one) before the overlay marks cells.
- **Closed shadow roots** cannot be looked into: `assignedSlot` is `null` for them, so a light child slotted into a
  private wrapper inside a closed root is read. An app puts `data-feedback-private` on the host in the light tree
  (`isPrivate` walks through the host), and the docs say so.
- **Launcher nits left:** a `Blob` result (size and type, no name) is dropped with no message; Edit on a chip runs a
  tool that needs file room while the toolbar button is disabled for a full strip; the disabled Send points
  `aria-describedby` at the over-limit message although a disabled button takes no focus; the polite status message is
  rewritten in place on each keystroke, so a screen reader may re-announce it. None loses data or sends the wrong
  thing; they are for a later pass, with a screen-reader check.
- **`PageNote.url`.** The tool must set it with `pathOf(location.href)` when it makes a note. The text masks a personal or
  made-up segment again, but the stored data does not change, so a raw `/customers/1000123` would stay in the draft.
- **The picker must not offer what is not drawn.** `describeElement` writes the text of an element it is handed, even one
  that is not drawn (a `p` in a closed `details`, `noscript`, an SVG `desc`). The
  overlay picks from what `elementsFromPoint` returns, which is drawn, and PR 2 keeps it so: no keyboard path that walks
  the tree may land on an element that `isHiddenElement` refuses.

### PR 2 starts with

**Why `findAnchor` moved.** Five independent reviews were made of `findAnchor`, and the fifth still found wrong answers
in the text, selector, area and label-wrapped-input paths, so the agreed hard stop applied and it was cut from PR 1. The rule "the place may veto a match and never chooses between matches" is right, but it needs a design pass
of its own, not one more round of fixes.

**The principle to keep.** An answer is an element, a range or a box only when what was described is still there; the place
(heading, container, column, words around a quote) may *veto* a candidate, never *pick one* of several. With two
candidates, or with the described thing gone, the answer is `null`.

**The starting point.** The last head that had `findAnchor` kept that code (`findAnchor`, `nameUnique`,
`TextAnchor.unique`, `MAX_SAME_ROLE`), its property test (`src/test/page-anchors-property.test.ts`) and the page
generators in that test. PR 2 starts from that version. PR 2 must also decide row
identity (see the open point above) before the overlay marks cells.

**What the fifth review found, to be settled first** (all about `findAnchor`; none about the describe functions, `page-notes` or the launcher):

1. **Text anchors agree on one side only.** A place fitted when the words before it *or* the words after it agreed (8
   characters, or all of a shorter side), and a lone surviving hit, or the best-scored of several, was returned. After the
   described text was removed, edited, hidden or made private, another copy in the same block was returned: two sentences
   in one paragraph that differ only in their last word (`Click Save to continue.` and `Click Save to finish.`), a
   one-character suffix that "agrees", three near-identical sentences, a phrase repeated in the same text node, and a
   quote found on the page as a whole (`unique`) when its own span was removed.
2. **The selector path had no veto.** A selector with one match and an agreeing name was enough, with no check that the
   described element, or another that agrees, still exists: wrapping the target in a new `div` returned the wrapper while the
   target was still drawn (also a nested `li` under `ul[aria-label] > li`).
3. **Area anchors named a scroller by `role "name"` without checking it is unique.** With two scrolling regions of one name,
   removing the first measured the box against the survivor. `describeScroller` (describe side, kept) falls back to
   `labelOf(scroller)` without checking that it is unique.
4. **A label that wraps an input names only its first labelable descendant.** A clone inserted before the target took the
   name, the original lost it, and the clone was returned as the unique `textbox`.
5. **The own-test-id path** returns the one element that holds the test id when its role and containers agree, without
   checking the name ("whatever it now says"). A test id moved to another element of the same role is returned. Decide
   whether that is wanted.
6. **Documented limits, confirmed:** the content-derived name of an outer list item can shrink to the target's name once an
   inner element is gone; a unique quote can be found at the one place that now fits.
7. **`looksPersonal` evasions and over-masking** are recorded as known limits (describe side, in PR 1; see above).
8. **Test holes:** the in-block tie rule ("a tie gives `null`") is not pinned by a test; no test has a block selector that
   matches several elements (`[data-testid="card"] > p` in two cards); a `composeFeedbackText` that trims the person's own
   text survived the tests (PR 1 now has a test for it).

### `findAnchor`: the rules (settled 2026-12-21, before the code, after the advisor's review of the plan)

**The measure is wrong answers, and the target is zero.** `null` costs nothing: Edit then shows a note with "no mark on
the page yet" and the replay falls back to the map. So no path chases recall. Round 5 failed five reviews because it
scored hits and took the best one, which is the place choosing between candidates. Nothing here scores, sorts or breaks a
tie.

**One rule for every path.** Take the candidates that the stored evidence allows, remove those that a veto refuses, and
answer only if exactly one is left. Two or none is `null`. The place (container, landmark, column, heading, the words
around a quote) may veto; it never picks.

**Element.** The evidence is tried in this order; each needs exactly one candidate, then the same gate.

1. The element's own test id, when it was on this one element: the one holder now, if its role and its container and
   landmark are the stored ones. The name is **not** checked (what a status cell or a counter says changes; documented).
2. A stable `id` that was on one element: the one element with it now, passing the gate below.
3. A selector, **only when its last hop names the target** (a test id, an id, `name` or `aria-label`, in the target's own
   compound). `section[aria-label="Filters"] > div` and `ul[aria-label] > li` name where, not which: they go to 4, where a
   wrapper that gets the same content-derived name makes two candidates and so `null`.
4. `nameUnique`, the role and name that nothing else had in the place the anchor says to look: the one element with that role and
   name now (and its text, for a name with no name part), passing the gate. A control whose name comes from a **wrapping
   `label`** is never `nameUnique`: the label names its first control, so a clone put before it takes the name. That is
   the settled answer to the clone case: the path is off, not repaired.

The gate for 2 to 4: the stored role and name (the name part, or the text when there is none), the stored container and
landmark (a stored `null` means none), the stored column and heading when it had one, and no test id of its own that is
another one. Then it must be drawn now and not private.

**Text.** Both sides of the quote must agree, never one. A side that was stored empty means the quote was at the block's
edge, so the candidate must be at that edge too; a side that was shorter than the limit means the block ended there, so the
candidate's side must be the same text; a side that was cut at the limit needs its first or last 8 characters to agree.
In the quote's block (found by its selector, which must match exactly one element, and which is then the only place looked in):
only when `uniqueInBlock` was stored, and then exactly one place there agrees on a side, and it agrees on both; else `null`.
On the page as a whole, when the block is gone or there is none: only when `unique` was stored and the same holds for the
page. *Settled after the independent round:* a place that agrees on one side only counts as a candidate too. It is a
lookalike, or the described place with the words on its other side changed, and it must not leave another place as the only
one. "Alone" is decided when the anchor is described, by the same function that finds it again.

**Area.** The scroller is resolved only when exactly one element matches it. The describe side writes `role "name"` only
when no other element at all has it, scrolling or not; otherwise it writes the role or the tag, which cannot be resolved (so the
box has no home and `null` is the answer). The change is safe to make now: no data made with the earlier rule exists
outside tests.

**Not in PR 2.** Rows: a cell in a table of repeated rows is not unique, so it is `null`; no note names its row. The block
format is agreed on the item page boards and a row line would reopen it. Also not here: a way to tell a clone that sits
before an identical original at the same place, which words alone cannot do.

**Stop rule.** One independent verifier round, on the Chromium harness of the fifth review, counting only wrong non-null
answers. A path that still returns a wrong element is made to return `null`, documented, and shipped; there is no sixth round
of fixes.

### Modal layers (decided)

Checked live with an app dialog open (the command search; a record drawer is the same kind of modal layer): `body`
gets `pointer-events: none` and a scroll lock, every sibling of the app root gets `aria-hidden`, focus is trapped (a
test button appended to `body` and focused lost focus back to the dialog), and the feedback button itself cannot be
clicked (its computed `pointer-events` is `none`). Esc and a pointer press on the appended button did not close the
dialog.

So while a modal layer is open, the feedback button, the panel and an overlay mounted on `body` are all unreachable.
Many record screens open in drawers, which is where people will most want to point.

**Decision (the product owner's delegate, 2026-12-19):** it should work there, but not in version 1.

- **Version 1 (PR 1 and PR 2) leaves modal layers out.** The PR bodies and the docs say so in one line: the tool is
  not available while a modal layer is open.
- **PR 3** makes the feedback button usable while a modal layer is open and lets the panel, the notes and the overlay
  render inside the topmost modal layer. It is a container prop, not a shell rewrite.
- **Before PR 3's code,** the focus and `aria-hidden` design goes to the advisor, since it is an accessibility flow.
  If PR 3 turns out to need a change in the consuming app's shell, the owners of that app hear first, before work starts.

### Personal data

- The block shows the page's text, so the person must see it: **View** on the chip shows the exact block that will be
  sent, read-only.
- Reads are small: element text at most 120 characters, a quote at most 300.
- **Never read the value of a form field** (`input`, `textarea`, `select`, content-editable). A field is named by its
  label only.
- **`data-feedback-private`**: an attribute an app puts on a region. Inside it, text is replaced by "[hidden]", a text
  selection is refused with a message, an area's `covers` skip it, and the element is still named by its role. A
  picture of an area that overlaps such a region is refused with a message. The library supports the attribute;
  **which screens carry it is the host apps' list to make** and is not part of this work.
- Visibility stays "Only me" by default, as now.

## Changed while building PR 1

Written after the plan was approved, so a reader of the plan meets what the code does:

- **`needsFileRoom` and `filesLeft`.** The launcher turned every tool off while the image strip was full. A tool that
  makes text, or a picture only when asked, must stay on, so a tool may set `needsFileRoom: false`, and
  `context.filesLeft` says how many pictures it may still make (the picture tick is off at 0).
- **The context fields are required.** `FeedbackDraft.details` and `FeedbackAttachmentContext.filesLeft/details/
  textBudget` are required, so a consumer that builds a draft or fakes a context in a test must add them. That is a
  changed contract, not only a new export: it goes under **Changed** in the changelog, with a minor bump.
- **A tool result.** A tool may resolve a `File`, a `File[]`, `{ files?, details? }` or `null`. A result that has
  `files` or `details` is a result, whatever else is on it; anything else is a file when it has the shape of one (a
  `File` made in another window is not an instance of this one); `{}` is nothing. A detail with only white space for
  text is dropped. Chips are keyed by tool and id together (`JSON.stringify([toolId, id])`), since a plain join of
  the two collides for ids that contain the separator.
- **Over the limit.** Send is off, the counter turns to the destructive colour and a message says by how many
  characters (linked to Send, in the status region), while the text and the details together are
  over `textMaxLength`; `submit` checks it again, because a paste can pass the box's own limit. The count uses the
  trimmed text, which is what is sent.
- **The budget.** `context.textBudget` has the 2-character separator already taken off, so `fitNotes(data, budget)`
  always gives a block the launcher takes.
- **Details belong to their tool.** Two tools may use the same detail `id`; focus moves to the next chip after Remove.
- **Element context.** `ElementAnchor.context` also holds `within` (the nearest named container, such as
  `table "Orders"`) and `column` (the column header of a cell): the block's second line needs both. `testId` is
  `{ id, inside }`.
- **No test id and no selector inside a private region.** A test id can carry data (a row named after a person), so an
  element in a private region has `testId: null`, `selector: null` and `id: null`, and a private scroller is not named
  by its test id.
- **Words.** `testIdAttribute` is one of the fixed words of the block, since an app may use another attribute.
- **More exports.** `rangeRefusal` (so the overlay can say why a selection was refused), `toScrollerBox`/`toWindowBox`,
  `isHiddenSelf`, `looksGenerated` and the type guards.
- **Not offered by `covers`:** `row`, `rowgroup`, `paragraph`, `presentation`, `none` and `separator`.
- **`testId.unique`.** `ElementAnchor.testId` is `{ id, inside, unique }`: whether the test id matched one element in
  the scope when the note was made. It stays in PR 1: it is a fact about the page when the note was made.
- **`findAnchor` and its flags moved to PR 2.** `findAnchor`, `ElementAnchor.nameUnique`, `TextAnchor.unique` and
  `MAX_SAME_ROLE` are not in PR 1: five independent reviews were made, and the fifth still found wrong answers. What PR 1 keeps
  of that work is on the describe side: an id that is on several elements is not written (and is no hop of a selector), a
  block selector that only says where is not stored, and `testId.unique`. "PR 2 starts with" holds what is left to settle.
- **Describing a quote** reads the text of its own block, once.
- **`PageNote.url` is stored data.** `pathOf` masks a personal or made-up path segment in the text, but the stored
  `url` goes into the draft as it was given, so the tool sets it with `pathOf(location.href)` (open for PR 2 below).
- **The page title** is cut to 120 characters, on one line, without direction controls.
- **Reading cost.** `reading(fn)` (from `lib/accessible-name`) is exported with the others: it keeps what the page
  walks answered until `fn` returns, so the describe functions are fast on a page of tens of thousands of
  elements. It is internal in intent; the
  functions that need it call it themselves.
- **More exports.** `computedStyleOf` and `readableLength` (from `lib/accessible-name`), `idSelector`, `looksPersonal` and `PageNotesWords.hidden` (so the marker that stands for private
  text can be translated).
- **Ids that look like personal data.** An id, a test id or a selector hop is never written down, like a generated
  id, when it holds an `@` (as it is, as `%40`, `&#64;`, `&#x40;`, `&commat;`, `\u0040` or fullwidth), a run of seven or
  more digits of any script once what numbers are written with between the digits is taken out (white space, dashes of
  any kind, dots, underscores, slashes, commas, `; : | * + ~ ( ) # \ ' = &`, a middle dot, a bullet, and every character
  that is not drawn), or a JSON web token (read in one pass, not by a pattern that can backtrack). The value is looked at
  as written and with one layer of writing taken off up to three times, and a
  value of more than 128 characters is not read and not written. A date such as `2026-12-20` has eight digits and
  counts: that is the safe direction. A test id that looks generated is left out too. Names in words (`user-john-smith`)
  cannot be told by a pattern: an app puts `data-feedback-private` on what carries them.
- **Nothing is read from what is not shown or what is typed.** Closed `<details>` (the summary stays), canvas fallback
  content, SVG `<desc>`, content under `content-visibility: hidden`, a light child that a shadow host has no slot for and
  the fallback of a slot that has nodes assigned are skipped, and so is a light child that a shadow tree slots into
  something that is not drawn (one walk through the composed tree answers for text and elements); a heading that is not drawn is not the heading above anything. Inside a field or a content-editable region an element is named by its role
  alone, with no test id, id or selector. Private and field checks follow the composed tree (slots and shadow hosts).
  A text node is read to 10,000 characters, and a selection reaching past that is refused. Direction-override controls
  are stripped; right-to-left text stays. A cut in a prefix, suffix or neighbour never splits a surrogate pair; a programmatic range that starts or ends inside
  a pair is moved to the pair's edge, and a selection that ends inside a pair at the 10,000 limit is refused.
- **`quoted()`** escapes an inner double quote as `\"` and, since PR 2 merged, an inner backslash as `\\` (found by the reader's author: words that end in a backslash wrote a closing quote that looked escaped). A reader unescapes `\\` and `\"` only.
- **Dark or light.** `describePage` reads a `dark`/`light` class or `data-theme`/`data-mode` on the root or body, then
  the declared `color-scheme`; a page themed only by a `prefers-color-scheme` rule is reported as light.

## Changed while building PR 2 (so far)

- **The picture is made by `lib/region-capture`, not by an options parameter on `openScreenStream`.** The default capture options already ask for the current tab first, so `openScreenStream` did not change. The new module holds the feature test (`CropTarget.fromElement` and `BrowserCaptureMediaStreamTrack.prototype.cropTo`, both seen in the Chromium of the desktop app), `placeCropTarget` (a transparent block placed over the visible part, measured and corrected by where it lands, so it does not matter which ancestor is its containing block), `frameOfElement` (crop, then one frame, stopping the stream whatever happens), `visiblePart`, `overlapsPrivateRegion` and `pictureFile`.
- **The tool returns the pictures as `files` next to the details** and takes the launcher's `types` and `maxBytes` as options, as the snip tool does. The overlay takes `picture: { room, types, maxBytes, fileNamePrefix, frame }` and `onDone(data, pictures)`.
- **The note is checked for fit before the picker opens**, with the longest file name a picture can get, so the person is never asked to share a tab for a note that would then be refused.
- **Escape is ignored while the picture is being taken**, and the overlay is hidden with `visibility: hidden` (not removed), so the note box and the marks come back as they were.
- **A picture made in an earlier visit stays in the strip when its note is removed in a later one**: the tool can add files, not take them out of the strip.
- **Element and text anchors now keep `windowBox`, and each note's first line carries `[kind x,y wxh]` after its words** (see "Reading the notes back").
- **`findAnchor` was built to the rules above, by hand, not from the last head that had it.** An area anchor gives `{ box, scroller }` (the scroller is what the overlay needs to keep the mark with its scrolling region); the describe side writes `role "name"` for a scroller only when it is the one scrolling element with that label. The edit view looks up each earlier note made on the same path when it opens; the others stay "no mark on the page yet".
- **The property test is part of the repository.** `src/test/page-anchors-property.test.ts` makes pages from a seed (the shapes real apps have, shadow hosts, repeated ids and cards) and checks every answer against what the page says, written apart from the library. The default run (240 element seeds, 120 text seeds) takes about two minutes and needs every shape met five times; `PROPERTY_DEEP=1` runs 640 and 300 seeds (about five minutes) and needs twenty. Run the deep one after a change to a rule of `findAnchor`.
- **Not verified in a real browser:** the share prompt itself, which needs a person to choose "this tab". The crop, the frame and the file are unit-tested with the browser parts stubbed; the Region Capture behaviour is the one the spike of 2026-12-19 measured.

## Reading the notes back (added 2026-12-21)

**Why.** Opened in the feedback panel, an item shows the block as plain text. A reader (support, a developer, the sender
later) has to decode selectors and boxes to see where the feedback was given and what it was about. The decision (the
product owner, after trying the tool): build all three of the following. The first two are the reading side of an item,
the third is the action.

- **A. Note cards.** One card per note: its number, the sender's words, the kind (area, text, element), what it points at
  in plain words, and where (heading and landmark). From the block that is in the item text today.
- **B. Page map.** A to-scale sketch of the sender's window with each note's box, numbered like the cards, hover and
  focus linked both ways. It draws from stored boxes only: no screenshot, nothing of the page's content leaves it.
- **C. Show on page.** Opens the page the item was sent from, finds each note again with `findAnchor`, draws the marks
  and steps through the notes, read only. A note that is not found says so and points at the map.

**Pieces (all in this library, each a subpath export, texts as props):**

1. `windowBox` on `ElementAnchor` and `TextAnchor` (`AreaAnchor` has it): where the thing was in the window when the note
   was made. The boxes kept today are relative to the scrolling region, which a map cannot place. It is optional in the types
   and in `isPageNotesData`, so data made without it still reads.
2. **The block's first line carries a token that no translation changes**, after the words and the address when it differs (at the short level ` — what it points at` follows it): `1. "words" [kind x,y wxh]`, where
   kind is `element`, `text` or `area` and the numbers are the note's `windowBox`; `[kind]` alone when a note has
   none. It is on every level, so the short level still has it. Everything else in the block is in the sender's words
   (`PageNotesWords`, which an app may translate) and is never parsed.
3. `parsePageNotesText(text)`: reads a block back for a viewer that knows nothing of the sender's language. It reads
   only the last block of the text (one that starts with a line like `<word> (N) · …` and is followed by a line that
   starts `1. "`), the header from its right side (scheme, window size, address; the title is what is left, and may
   hold " · "), and per note the number, the quoted words, the optional address and the token. The dashes under a note
   are kept as lines, verbatim, in the sender's language: the first is *what*, the others are *where and how to find
   it*. It never throws; text it does not understand gives `null`. Items sent before the token existed give cards without
   a map.
4. `custom/feedback-notes-view`: A and B in one component. Props: the text of the item (or notes already parsed), labels,
   the selected note, `onSelect`, and `onShow(note)` for C when the app offers it. It fetches nothing and knows no backend.
5. `findAnchor` (the PR 2 work) and the replay: `showPageNotes(data, options)`, a component of its own
   (`custom/page-notes-replay`, not a mode of the overlay, which swallows page clicks and runs a picker), mounted like the
   tool, read only, one note at a time, `Esc` leaves (built in PR 4, see "Changed while building PR 4"). Notes found again
   also give the tool's Edit its marks back.
6. The consuming apps: the item page uses 4, and "Show on page" carries the item
   to its page. How it carries is open (see below).

**Untrusted data.** A note read back from an item was written by anyone who can send feedback. The viewer and the replay
treat every string as text (never HTML), run a stored selector inside `try`/`catch` and against the live document only,
draw nothing but boxes, and start the replay only on the address the item was sent from (same origin, path checked by
the app, not taken from the notes).

**Decided (the product owner, 2026-12-21).**

- **The hand-off is in the address.** The link carries only the item's id (for example `?feedback=<id>`) and nothing
  from the notes. The opened page fetches the notes itself, with the reader's own permission, so the link survives a
  reload and a colleague who holds the same right can open it. The library exports the replay; the app reads the id,
  fetches the notes, checks the item's sent-from address (same origin; the path is checked by the app and never taken
  from the notes) and starts the replay. Session storage was the other choice and is not used.
- **Two details of the replay's bar that the board leaves open** (for the wireframe owner, when the replay is built;
  it is parked until feedback collection is live): the bar also shows the sender's words for the current note, as plain
  text, because the person is on the target page and the item's cards are not on screen; and when the current mark
  would sit under the bar, the bar moves to the bottom of the window. Marks follow the agreed board: the numbered marks
  of the notes found, one note at a time, read only.
- **A reader from another tenant gets the map only.** On another tenant's items a host reader sees the cards and the
  page map but no "Show on page" link (the app does not pass `onShow`, or `canShow` gives `false`). Their own
  tenant's items work as for anyone.

**Dependencies.** A and B read the text, so they work for every item sent from this change on. C needs the exact data
(`.json`). The backend routes for it (add, link, text, delete, and `attachments` in the item) merged on 2026-12-21 and are not on the dev gateway until it is deployed; the permissions to send and to read the file are granted by default to tenant users and the office roles. Until the routes are live in an app's backend, C is not offered, because a block read back cannot
be turned into an anchor reliably (it is in the sender's words and at a level the sender's room allowed). The item
page layout is an agreed screen: a wireframe decision, and an owner for the wiring, are needed before any app change.

## Changed while building PR 3 (by the reader's author, #1299)

Facts about the reader a later piece (the replay, the app) relies on:

- `parsePageNotesText` also returns `before` (the sender's words above the block) and `block`. Note numbers must rise,
  so two cards never share a number. The caps are 50 notes (`MAX_PARSED_NOTES`) and 60,000 characters of text
  (`MAX_PARSED_TEXT_LENGTH`); a line over 2,000 characters makes the block unreadable and the answer is `null`.
- `FeedbackNotesView` has `canShow(note)`, so the app, not the view, decides which cards get "Show on page ›": only the
  app knows the address the item was sent from. "Text as sent" belongs to the app, not the view.
- The token `[kind x,y wxh]` may hold negative and decimal numbers; a non-finite or absurd number gives no box and the
  card stays.
- **Backslash.** `quoted()` escaped a double quote but not a backslash, so words that ended in one wrote a closing quote
  that looked escaped; the reader coped at the standard and detailed levels and could end the words early at the short
  one. The writer now escapes a backslash as `\\` and the reader unescapes `\\` and `\"`, counting a quote as escaped only
  after an odd number of backslashes (the same change). Items sent before keep the old behaviour.

## Changed while building PR 4 (the replay, 2026-12-22)

- **Pieces.** `custom/show-page-notes` (`showPageNotes(data, options)`: small, loads the rest when it is called, like the
  select tool), `custom/page-notes-replay` (`PageNotesReplay`, `replayableNotes`, the labels) and `custom/page-notes-marks`
  (what the replay and the overlay share: `liveOfNote`, `windowRectOf`, `textRectsOf`, `isMadeHere`, `LiveTarget`, and
  `PageNotesMark`). The overlay now imports its marks from the shared module; its marks for the notes of an earlier visit are cut to what the page shows, like the replay's (below); nothing else of it changed. Every module is a
  public subpath, so the shared one keeps few exports.
- **The contract of `showPageNotes`.** `Promise<boolean>`: `true` once it was shown and closed, `false` when there was
  nothing to show (not notes, none, more than 50, none made on this page, aborted already, or a replay is open). It fetches
  nothing and reads no address: the app reads the id from its own address, fetches the notes file with the reader's own
  permission and checks that the page that is open is the item's sent-from page.
- **The sent-from address must be opened as it is, with its language segment.** `pathOf` keeps the segment (`/en/orders`),
  the match of a note to the page is exact, and element names and quotes are in the sender's language. A reader whose app is
  in another language gets every note as "made on another page" or "not on the page now" unless the app opens the address in
  the sender's language, with no redirect. It is in the doc the wiring reads.
- **`start` is the note number a card shows** (the note's `n`). `n` is untrusted: it is used only when every note has a
  different whole number from 1 to N (exactly the numbers of the cards of N notes); otherwise the notes are numbered by their place.
- **Three states for a note, kept apart:** found (a mark), not on the page now (searching for `searchFor`, 10 s by default,
  then it says so and points at the map; the stored box is never drawn in its place), and made on another page (it says
  so and has no mark). Stepping reaches all of them, and "Note 3 of 5" counts every note of the item, so the numbers are the
  cards' (these details are decided, below).
- **Looking again.** The shown note is looked for first, the others one for each animation frame; again when the page changes
  (at most twice a second; the replay's own changes do not count) and when a found target leaves the page. A note is never
  called missing before it has been looked for once.
- **Own parts are never candidates:** `findAnchor` gets `skip: isInOverlay`, because the bar shows the sender's words.
- **Modal layers.** Mounted with `{ shield: true }`, so a dialog or a drawer of the page that is open does not take the bar
  for something outside of it, and Escape ends the replay before it reaches the layer.
- **It closes when the path changes**, not when the query does: the app can remove `?feedback=<id>` with `router.replace`.
- **Four details of the bar are not drawn on the board; decided 2026-12-22 as the generic option (by the owner's side).**
  1. The sender's words show in the bar as plain text, never as markup (cut at 500 characters).
  2. The bar moves to the bottom of the window while the current mark would sit under it.
  3. A note made on another page is not skipped: stepping reaches it, it reads "Made on another page" and has no mark.
  4. "Note n of N" counts every note of the item, so the numbers are the cards'.
- **Held up by the replay itself (found while building and in the review):**
  - A piece of text whose words change under its mark loses the mark and is looked for again; two calls of `showPageNotes`
    in the same tick show one replay; focus goes back to what had it before, also when React runs the effect twice.
  - **A mark is cut to what the page shows** (`visibleRectOf`): every ancestor that hides its overflow cuts it (not the
    window's own scroll; a fixed box is cut by none, an absolute one only by what it is placed against). A target the page
    hides has no mark and says "not on the page now" after `searchFor`. An area whose scroller has no box is not drawn, so
    the stored box never lands at the window's corner. The select tool's marks are cut the same way.
  - **The page is brought to the shown note once for each time the bar steps to it**, not every time the page draws the
    target again.
  - **The search has a budget:** a pause of twice what a look cost after each look; the watch timer never looks; the notes
    looked for longest ago go first (no starving of the last ones); after `searchFor` only the shown note, after a pause that
    doubles to 8 s, and only when the page changes. Attribute changes (`class`, `style`, `hidden`, …) start a pass, so a
    target shown by a class change is found.
  - The replay ends when the page takes its container out, and at once on `popstate` or the Navigation API.

## Delivery

Each is its own pull request, one after the other (never stacked). PR 1 is not merged until it is settled which
release it joins, so a contract change does not ship alone in a release.

**Where it stands (2026-12-21, after the owner's "all of feedback finishes today").** PR 1 (#1290), PR 2 (#1303) and
the reading side, PR 3 (#1299, built by another session against the documented token), are merged. "Attach a file" in the
launcher (#1296, another session) is merged and goes into 0.16.0. Left in this library (updated 2026-12-22): the small PR that escapes a
backslash in the notes' words (#1305) and PR 5, the modal layers (#1306 and its follow-ups), are merged; PR 4 (replay;
parked on 2026-12-21, resumed on 2026-12-22 when sending went live on dev) was built from a fresh `main`, never stacked, since it builds on PR 2's
`findAnchor`. The wiring in the app (client, file list, upload, item
page with the notes view, the select tool, later Show on page) is a different session's, in the app's repository. One
writer per file: the overlay, the tool, `page-anchors`, `page-picker`, `region-capture` and `page-notes` are this
plan's; `feedback-notes-view` and `page-notes-text` are the reading side's. A release is a separate PR and waits for
the owner's yes. The list below is the order as designed:

1. **Notes library and launcher contract.** `lib/page-notes` (types, describe, format, fit, accessible name),
   `lib/feedback-compose`, and the launcher's `details`, `textBudget`, chips, View and the counter, with tests and
   docs. No overlay yet, so nothing visible changes for an app that passes no such tool.
2. **`findAnchor`, the overlay and the tool.** `findAnchor` (see "PR 2 starts with"), `custom/page-notes-overlay`, `custom/feedback-select-tool`
   (with the picture of an area), with tests, docs and the mock-ups' look. The launcher gets one small addition: tools may carry an `Edit` entry point
   through the chip (already in PR 1).
3. **Reading the notes back (re-sliced 2026-12-21).** Each its own pull request, none stacked:
   - PR 2 stays the capture tool: overlay, tool, `windowBox`, the block token, `findAnchor` (Edit gets its marks back) and
     the picture of an area (Chromium only, optional; kept in PR 2 by the owner's decision of 2026-12-21).
   - PR 3 is the reading side: `parsePageNotesText` and `custom/feedback-notes-view` (cards and page map).
   - PR 4 is the replay (C), on `findAnchor`: `custom/show-page-notes`, `custom/page-notes-replay` and the pieces it shares
     with the overlay in `custom/page-notes-marks`. It was parked on 2026-12-21 so that sending feedback ships first, and
     resumed on 2026-12-22.
   - PR 5 is the modal layers (the feedback button usable above a dialog or drawer; advisor on focus and `aria-hidden`
     first).
   Then the consuming app's wiring: the item page, "Show on page", texts, the `.json` file once the attachment routes are live on the app's backend.
   - **Files on feedback (added 2026-12-21):** see "Files on feedback" below. It was to follow the replay; the owner's
     "everything today" of the same day overtook that, and its library part ("Attach a file") is already merged (#1296),
     built by another session in parallel with the replay.
4. A release is a separate `chore(release)` PR with the owner's yes. Then the consuming app's wiring (a library bump is
   its own change), its texts in English and Turkish, and its docs page, each as that repository's rules say.

**Verification.** Unit tests for the pure functions (an anchor ladder over fixture pages; the three levels; fitting;
refusing form values and `data-feedback-private`); component tests for the overlay (each mode,
keyboard, Esc order, focus back, passed and default labels); launcher tests for `details` (chip, edit, remove,
counting against the limit, compose, the draft `onSubmit` receives); the picture (crop maths with a stubbed frame, the
refused cases, the cancelled and failed picker); then a real run in a consuming app against its dev backend:
select, send, read the item back; and, for the picture, one run with the browser's real capture the way the Snip tool
was checked, with what was and was not seen said in the PR. An independent verifier reviews each pull request.

Not verified before building, and said so in the pull requests: the real "sharing this tab" bar (the test driver's flag
answers the picker and may hide it; a real bar can shrink the window and reflow full-height layouts, which Region
Capture follows but the note's own box would not), a share of another tab (`cropTo` is expected to reject), Firefox and
Safari, and touch devices.

## Files on feedback (added 2026-12-21)

Decided by the owner on 2026-12-21 to follow the replay, then overtaken the same day by "all of feedback finishes
today": it runs in parallel, in other sessions. The backend is ready: the feedback service on the dev
gateway has the attachment routes (add, link, text, delete, under the item's own path) and lists `attachments` in the
item; `.pdf .md .json .txt .log .csv`, at most 10 MB each and 10 files per item; four permissions (add, view link, view
text, delete). The same routes carry the replay's `.json`, so the replay wiring and this piece share one client
regeneration and one upload step.

**Missing on the web today:** the generated client of the feedback service in the two apps has only the image routes;
the launcher accepts `image/*` only; the item page lists only images.

**To build, each as its own change:**

1. **In the library:** an "Attach a file" control in the panel next to the image controls: the accepted types and the
   limits as props (the app passes the backend's), files held in the draft beside the images, counted against their own
   limit, removable before sending, and handed to `onSubmit` so the app uploads them after the item exists (the same
   retry rule as images: Retry never saves the item twice). The control's place in the panel is the builder's call (the
   panel was too); text, labels and the refusal messages are props with English defaults.
2. **In the apps (core first, then the merge-down):** regenerate the client (`gen -f FeedbackService`), upload after the
   item is created, send the notes' `.json` through the same call when a note tool made one, and the permissions: the
   control shows only for a person who holds the add-attachment permission.
3. **On the item page:** a list of the files: open or download one (the link route) and, for text files, read them in
   place (the text route, which returns the first 256 KB); delete where the person holds the permission. Its layout
   follows the board that is being drawn for the item page; nothing is built there before that board is agreed.

**File names (found 2026-12-21, from the service's own Swagger; changed the same day).** The backend first kept no file
name: for images and attachments only the extension was read at upload, and the records held an id, a type (`mimeType`), a
size and a time. Since backend#569 (on dev since 2026-12-21) it keeps the name. So a file list can show names, a download
has a name to offer, a note's `picture: <name>` can be matched to an item image by name (for items sent from then on), and
the replay's notes file is found by its name, `page-notes.json` (see "The notes file" below), and checked with
`isPageNotesData` once it is read, because a person may attach other `.json` files. Files sent before that have no name and
show their type, size and time.

## The notes file (the contract with the app's wiring, 2026-12-22, from core-web#1624)

The replay needs the exact data, which the item's text cannot give back reliably. The wiring in the app sends it as a file:

- **Name and content:** `page-notes.json`, `application/json`. The body is `PageNotesData` as JSON (it passes
  `isPageNotesData`). Find it among the item's files **by that name**.
- **When it is sent:** as the last attachment, through the attachments route, only for senders who hold
  `Feedback.Items.AddAttachment`, and once per item.
- **If it does not arrive:** it is never retried and never shown as failed. When it is refused or fails, the notes live only
  in the item's text: the cards and the page map still work, and Show on page has no link for that item.
- **The item's text also carries the notes** (`composeFeedbackText`, in English words on purpose), so the reading side
  never depends on the file.

**Not decided here:** the item page's layout; whether the library or the app owns the file list on the item page (the
notes view of PR 3 will show which pieces are shared).

## What the builder decides

The look of the bar, note box and marks (theme tokens, composer-like); the accessible-name algorithm (start from the
platform's rules, keep it small); the exact selector limits; how marks follow layout changes; z-index against other
overlays; the wording of every default label.

## Calls made (mine, to be checked)

- 10 notes at most; a note at most 500 characters.
- Text stays required for sending.
- Esc with no note open leaves picking and keeps the notes (like Done); Cancel is the way to discard.
- Picture per note, one share prompt each (P1), not one share held open (P2).
- No new flag: the tool ships with the module.
- `findAnchor` was meant for the first step, as the proof the data is enough; it moved to PR 2 (see "PR 2 starts with").
- Cross-page notes are allowed; each keeps its own address.
- Two pull requests (library and contract first, overlay second), so the shared launcher files change once, early.
