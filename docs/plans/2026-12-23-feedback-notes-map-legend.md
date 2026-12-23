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

- A note's box, its number on the map and its number on the card use the colour of its kind; a note with no kind (an item
  sent before notes kept their place) keeps the primary colour. Light and dark both read.
- Colour is never the only cue: the kind is still a word on the card, and an area is still dashed.
- The legend names the kinds that have a box on the map, with the app's own words for kinds (`labels.kinds`). It is drawn
  only with the map.
- The hint is a label (`labels.hint`, English default), drawn only with the map. An empty string draws nothing.
- No new dependency, no hard-coded colour (theme tokens only), no product names.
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
- The tokens exist in both themes: `--info`, `--success`, `--warning` and their `-foreground` (`src/styles/globals.css`
  lines 62-67 and 116-121). `custom/timeline.tsx:262-264` already pairs `bg-info text-info-foreground`, and the same for
  the other two.
- The design that was agreed for the item screen (a wireframe held outside this repository) shows, around the map: a
  heading row with a count ("5 on this page · 1 on another page") at the right of the heading, the caption (window size
  and page), the map with kind-coloured boxes and numbers, a legend of three outlines ("an element", "a text",
  "an area"), a tinted line for the notes made on another page, a hint line, then the cards with kind-coloured numbers.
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

- **ui PR (this plan):** the colours, the legend, the hint, the docs, the tests. The UI Manager reviews and merges it and
  releases it. No release or changelog entry is written here: the changelog is written in the release PR.
- **core-web PR (not this plan):** bump to the release, `hint` in the notes labels (en and tr), the count in the heading
  row with its two texts, through the Core Web Manager.
- **Mixed language until then:** a new label has an English default, so an app on the new version that has not yet
  translated `hint` shows one English line under a Turkish map. The core-web PR comes with the bump, as the picture
  texts did.

## 4. Design

### Colours

One map of complete class strings (Tailwind finds classes only when they are written out):

| Kind | Box | Number | Legend swatch |
| --- | --- | --- | --- |
| element | `border-info bg-info/10`, solid | `bg-info text-info-foreground` | `border-info bg-info/10`, solid |
| text | `border-success bg-success/10`, solid | `bg-success text-success-foreground` | `border-success bg-success/10`, solid |
| area | `border-warning bg-warning/15`, dashed | `bg-warning text-warning-foreground` | `border-warning bg-warning/15`, dashed |
| none | `border-primary/70 bg-primary/5` (as now) | `bg-primary text-primary-foreground` (as now) | none |

- The box keeps its 1 px border; lit (hover, focus in the card, selected) it becomes the same colour at full strength,
  `bg-<kind>/25`, `ring-2 ring-<kind>/40`, as now but in the kind's colour.
- The card's own lit state (`border-primary ring-primary/30`) stays primary: it is the selection, not the kind.
- `NumberBadge` takes the kind.

### Legend

A list under the map, `aria-hidden` like the map (the same facts are the card's kind badge, in words): one item per kind
that has a box on the map, in the order element, text, area. Each is a swatch (a small outline in the kind's box
style) and `labels.kinds[kind]`. Drawn only with the map; none for an item with no map.

### Hint

A paragraph, `aria-hidden` like the map, after the lines about notes that are not on the map, drawn only with the map.
New label `hint`, English default: "Point at a card or a box: both light up. Boxes only, never a picture of the page."
`labels.hint === ""` draws nothing.

### Order inside the figure

caption, map, legend, "made on other pages", "not on the map", hint. (Cards follow, as now.)

## 5. Not doing

- The count: it is the app's (section 3).
- The tint of the "made on other pages" line: the agreed design shows it as a tinted callout, the view draws plain muted
  text. A difference that stays, to be reported.
- The replay bar and anything else in `page-notes-replay`.
- A release, a version bump or a changelog entry.

## 6. Verification

- Tests in `src/test/feedback-notes-view.test.tsx`: each kind's box and number carry its colour classes and a note with
  no kind keeps the primary ones; the legend lists exactly the kinds that have a box, in order, with `labels.kinds`
  (also in part and translated); no legend and no hint without a map (no window, or no note with a box, or an item with no
  kinds); the hint is the label, `""` hides it, `undefined` keeps the default; legend and hint are `aria-hidden`; the
  existing selection, hover and picture tests unchanged.
- `pnpm lint`, `pnpm type-check`, `pnpm test`, `pnpm build`, `gitleaks`.
- The real thing: the view rendered with the library's own CSS in a throwaway app (not committed), light and dark, at
  375 and 1280 px, with three kinds, with one kind, with a note on another page, and with an item with no kinds. A
  screenshot of each goes in the PR. Contrast of the numbers and of the box outlines against the frame is measured, not
  guessed.

## 7. Questions for the review

1. Is the legend right to reuse `labels.kinds` ("Element", "Text", "Area") and not new words ("an element")?
2. Only the kinds present, or always all three?
3. Is the count right in the app, or should the view draw it?
4. Should the card's lit state follow the kind too?
5. Is `aria-hidden` right for the legend and the hint?
6. Does amber (`warning`) read as an outline on the frame in light, and the other two in dark?
