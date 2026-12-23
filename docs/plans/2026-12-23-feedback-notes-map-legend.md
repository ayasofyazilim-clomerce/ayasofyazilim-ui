# Feedback notes view: colour by kind, a legend and a hint

## 1. Goal

The page map of `FeedbackNotesView` tells the three kinds of note apart as the agreed design of the item screen does,
and says what its boxes are:

- Each kind has its own colour, on the map's box and number and on the card's number: an element is blue, a text is
  green, an area is amber and dashed. Today every box and number is the theme's primary colour, and the kind is told only
  by the card's badge and by dashed against solid.
- Under the map, a legend names the colours.
- Under the map, one line says how to read it: "Point at a card or a box: both light up. Boxes only, never a picture of
  the page."

Acceptance criteria:

- A note's box, its number on the map and its number on the card use the colour of its kind; a note with no kind keeps the
  primary colour. Light and dark both read: a box outline reaches 3:1 against the frame and a number 4.5:1 against its
  disc, in both themes, and a test says so.
- Colour is never the only cue for the kind: it is still a word on the card, and an area is still dashed. Element and text
  differ by colour alone on the map; the legend and the card tell them apart (said in the docs).
- The legend names the kinds that have a box on the map, with the app's own words for kinds (`labels.kinds`). It is drawn
  only with the map.
- The hint is a label (`labels.hint`, English default), drawn only with the map. An empty string draws nothing.
- No new dependency, no hard-coded colour (theme tokens only, mixed with each other), no product names.
- Docs: `docs/components/feedback-notes-view.md` describes the colours, the legend and the hint, and says what an app
  puts in its own heading row.

No issue.

## 2. Context

Read on `main` at `0dbc606e`.

- The view is `src/custom/feedback-notes-view.tsx`. A box is a `<button>` in the frame
  (`border-primary/70 bg-primary/5`, `border-dashed` for an area, lit: `border-primary bg-primary/20 ring-2`). Its
  number is `NumberBadge` (`bg-primary text-primary-foreground`), on the card and on the box.
- The card's kind badge is already coloured: `KIND_BADGE` maps element to `info`, text to `success`, area to `warning`.
  So the vocabulary exists; the map and the numbers don't use it yet.
- The tokens exist, with the same values in both themes: `--info` (62.3 % lightness), `--success` (62.7 %), `--warning`
  (76.9 %) and their `-foreground` (`src/styles/globals.css` lines 64-69 and 118-123).
- **The raw tokens are too weak for outlines and small numbers in light** (the reviewer's figures, sRGB, the frame being
  `bg-muted/40` over `--background`): outline against the frame 3.63 (info), 3.11 (success), 2.07 (warning); a number
  in `-foreground` on its disc 3.60, 3.08 and 6.99. A 10 px number needs 4.5:1 and an outline 3:1. The timeline pairs the
  same tokens for an icon, where 3:1 is enough, so it is no precedent for text.
- The design that was agreed for the item screen (a wireframe held outside this repository) shows, around the map: a
  heading row with a count ("5 on this page · 1 on another page") at the right of the heading, the caption (window size
  and page), the map with kind-coloured boxes and round numbers on the box's corner, a legend of three outlines stacked
  ("an element", "a text", "an area"), a tinted line for the notes made on another page, a hint line, then the cards with
  kind-coloured numbers and a tinted lit card.
- Built today, against that design: no kind colours, no legend, no hint, no count; the "made on other pages" line is plain
  muted text, not tinted.

## 3. Where each part belongs

| Part | Belongs in | Why |
| --- | --- | --- |
| Kind colours on boxes and numbers | ui, `FeedbackNotesView` | The view draws the map and the cards; the tokens are the library's. No text. |
| Legend | ui, `FeedbackNotesView` | It names what the view's own boxes mean. It reuses `labels.kinds`, so an app that translated the kinds has translated the legend. |
| Hint | ui, `FeedbackNotesView`; the text is a label | It is about the view's own interaction (card and box light each other up). Its words are the app's to translate (new label `hint`). |
| Count ("5 on this page · 1 on another page") | the app, in its heading row | The heading ("Notes on the page · 6") is the app's, and the count sits at its right. The view cannot draw into a row it does not own, and the numbers are two filters of `notes.notes` (`path === null` and not). The docs say so. Its two texts are the app's. |

Consequences:

- **ui PR (this plan):** the colours, the legend, the hint, the docs, the tests. The maintainers review, merge and release it. No release or changelog entry is written here: the changelog is written in the release PR. The PR body
  says what the release PR must list under Changed (section 6).
- **core-web PR (not this plan):** the bump to the release, `hint` in the notes labels (en and tr), and the count in the
  heading row with its two texts, by the maintainers of the consuming app. The bump and the texts are one PR: the app's test over
  `DEFAULT_FEEDBACK_NOTES_VIEW_LABELS` fails until every label has its texts. For that PR: put the count beside the
  heading, not inside it (the heading names the `aside`), leave "on another page" out when it is 0, and let the row wrap at
  375 px.

## 4. Design

### Colours

Raw tokens as fills, tokens mixed toward the page's own foreground for what must be seen: outlines, numbers, the lit ring.
`color-mix(in oklab, var(--<kind>) N%, var(--foreground))` is written out as a complete class string (Tailwind finds
classes only when they are written out, and it scans comments, so no example class names go in comments). A mix of
tokens is no new colour: it follows the theme, light and dark. N is chosen by the contrast test, not by eye: 80 % for
info and success and 65 % for warning, each with a margin over 3:1 for an outline and 4.5:1 for a number (the mixes
are computed in the same way in `src/test/feedback-notes-view-contrast.test.tsx`).

| Kind | Box | Number | Legend swatch |
| --- | --- | --- | --- |
| element | mixed outline, solid, raw fill at 10 % | mixed disc, `text-background` | same outline and fill as the box |
| text | mixed outline, solid, raw fill at 10 % | mixed disc, `text-background` | same |
| area | mixed outline, dashed, raw fill at 15 % | mixed disc, `text-background` | same |
| none | `border-primary/70 bg-primary/5` (as now) | `bg-primary text-primary-foreground` (as now) | none |

- **Lit** (hover, focus in the card, selected): the fill goes to 25 %, and a 2 px ring in the mixed colour at full
  strength, not at 40 %: the review measured the old recipe's ring at 1.35 to 1.63 against the frame, below today's 2.53.
  The area keeps its dashes. The lit classes are written out per kind in the same table (no `dark:` fills, so a plain fill
  cannot be overridden by a `dark:` one).
- **The card's own lit state** (`border-primary ring-primary/30`) stays primary: it means "selected", not the kind.
- `NumberBadge` takes the kind. A note with no kind can only come from an item sent before notes kept their place (no box
  then), or from a hand-built `notes` prop with a box and no kind.

### Legend

A wrapping row under the map (shorter than the stacked list in the design, and it fits 375 px), `aria-hidden` like the
map (the same facts are the card's kind badge, in words): one item per kind that has a box on the map, taken from
`placed`, in the order element, text, area. Each is a swatch with the box's border width and dash and the box's fill, then
`labels.kinds[kind]`. `gap` classes, no physical margins. Drawn only with the map.

### Hint

A paragraph, `aria-hidden` like the map, after the lines about notes that are not on the map, drawn only with the map.
New label `hint`, English default: "Point at a card or a box: both light up. Boxes only, never a picture of the page."
`labels.hint === ""` draws nothing (`defined()` keeps `""` and drops `undefined`).

### Order inside the figure

caption, map, legend, "made on other pages", "not on the map", hint. (Cards follow, as now.)

## 5. Not doing, reported as differences from the agreed design

- The count: it is the app's (section 3).
- The tint of the "made on other pages" line.
- The number as a round disc on the box's corner: the frame clips what leaves it, so a note at the window's edge would lose
  half its number. The number stays a small square inside the box's corner.
- A 2 px outline at rest: a thin element's box is a few pixels tall; the outline stays 1 px and the lit ring is 2 px.
- The tint of the lit card.
- The stacked legend (a wrapping row instead).
- The replay bar and anything else in `page-notes-replay`.
- A release, a version bump or a changelog entry.

## 6. Verification

- **Tests** in `src/test/feedback-notes-view.test.tsx`:
  - each kind's box, number and lit state carry the kind's classes; an area is dashed at rest and lit; a card's number
    carries its kind's colour; an old item's card number and a hand-built `notes` box with no kind keep the primary ones;
  - the legend lists exactly the kinds that have a box, in order, with `labels.kinds` (in part, and translated); one kind
    gives one item; a kind present only on another page or only on a note with no place is not listed;
  - no legend and no hint without a map: no window, a window that is not drawn, every box outside the frame, no note with
    a kind;
  - the hint is the label, `""` hides it, `undefined` keeps the default; legend and hint are `aria-hidden`;
  - the two existing assertions that read the kind words with a map on screen (`getByText("Text")` and the like) are
    scoped to their card, because the legend repeats the words;
  - the selection, hover and picture tests as they were.
- **A contrast test** (`src/test/feedback-notes-view-contrast.test.tsx`, like `link-contrast.test.ts`, with
  `culori`, as `chrome-canvas-tokens.test.tsx` does): it reads the mix recipes out of the classes the view
  really draws and the tokens out of `globals.css`, and requires, in light and dark, 3:1 for each kind's outline against
  the frame and 4.5:1 for its number against its disc. A later token change then fails a test.
- `pnpm lint`, `pnpm type-check`, `pnpm test`, `pnpm build`, `gitleaks`.
- **The real thing** in a throwaway app (not committed): the view rendered with the library's own CSS, light and dark, at
  375 and 1400 px, with three kinds, one kind, a note on another page, an item with no kinds, and translated labels. The CLI
  cannot upload pictures to the PR, so the PR says what was looked at.
- **PR body, for the release PR:** `FeedbackNotesViewLabels` gains the required key `hint` (code that builds the full type
  stops compiling, as with `picture` and `openPicture`); the legend repeats the kind words, so tests of an app that read
  them with an unscoped text query find them twice with a map on screen.

## 7. Answers of the review (head `4c6b975`)

1. The legend reuses `labels.kinds`: yes. 2. Only the kinds present, taken from `placed`: yes. 3. The count in the app: yes.
4. The card's lit state follows the kind: no, it stays primary. 5. `aria-hidden` for the legend and the hint: yes.
6. Amber in light: no at the raw token (2.07 against the frame), hence the mix. Changes asked and taken: the mix recipe,
a stronger lit ring and per-kind lit classes, the existing test to scope, the compatibility note, the list of differences,
the legend's layout, a contrast test, more legend cases, and the docs lines (labels, the count, the map paragraph, the
screen-reader section, the "Look" section, the JSDoc of `kinds`).
