# ChangeList: a badge, actions and an earlier text for an entry

Version 2: the plan as approved with changes by the library's maintainer after an independent review.

## Goal

Let an app mark an entry of a `ChangeList`, put its own buttons on it, and fold away the earlier wording of that entry
itself, without a second list or a second fold. Three optional fields on `ChangeListEntry`, one list-wide pair of texts
for the new fold; an entry without the new fields renders exactly as it does today.

Acceptance:

- `badge`: a short label after the action text ("Superseded", "Correction"), not a colour alone. Rendered as given.
- `actions`: a node for the entry's own buttons, **on a row of their own under the entry's text and folds**. (First
  planned on the line with the fold toggles; changed because a row that switched between `p` and `div` when actions
  came or went lost the keyboard focus of a toggle that had it.)
- `earlierText`: a node (`ReactNode`) with its own fold (its own open state and region id). A plain string looks like
  `detail`: same classes, line breaks kept. A node may hold block elements (a `dl` of labelled values, say), so its
  container is a `div`, not a `p`. The toggle words are two list-wide texts, `showEarlierText` ("Show earlier text")
  and `hideEarlierText` ("Hide earlier text"), replaceable through `texts` like all others.
- `""`, `null`, `undefined` and `false` count as empty for `badge`, `actions` and `earlierText`: no fold, no slot.
- `groupChangesByDay` carries all three through for `entries`, not only `days`.
- The header only gains the badge. Order, top to bottom: who and action, badge, time, text, buttons.
- Readable at 320 and 390 px and wide, light and dark. The header's time `ml-auto` becomes the logical `ms-auto`.
- Docs say how entries with the same button each get their own accessible name, and where focus goes when the action
  opens a dialog and the entry changes afterwards.

## Context

An app lists the history of a record. Some entries were replaced later by a correction: the old entry stays in its
place, folded to one line, with a toggle that shows what it said, and a corrected entry carries a badge and a button to
correct it again. Nothing in the list today lets one entry differ from the others, and the existing fold
(`firstValues`, `texts.showFirstValues`, `texts.hideFirstValues`) shows labelled values only.

## Approach

Types (`src/lib/change-list-days.ts`, which stays free of React at run time: the new fields are typed with
`import type { ReactNode } from "react"`):

```ts
interface ChangeListEntry {
  // …existing
  /** A short label after the action text. Empty values show nothing. Keep it short. */
  badge?: ReactNode;
  /** The entry's own buttons, under its text. Empty values show nothing. */
  actions?: ReactNode;
  /**
   * The wording this entry had before. A plain string keeps its line breaks; a node may hold block elements.
   * Has its own fold. Empty values show no fold.
   */
  earlierText?: ReactNode;
}
interface ChangeListTexts {
  // …existing
  showEarlierText: string;
  hideEarlierText: string;
}
```

- **Earlier text is its own fold.** It does not reuse `firstValues`: an entry can have both, and `firstValues` is a
  definition list of labelled values, so free text there would need an invented label. The fold has its own `open`
  state and its own region id (`useId`), a button with `aria-expanded` and `aria-controls`, and renders a string like
  `detail` (same classes, `whitespace-pre-line`) inside a `div`. An entry with only `firstValues` folds exactly as
  today.
- **Header**: `[who action] [badge] … [time]`. The badge sits inside the who/action span (it wraps with the words).
  The time keeps its place, `ml-auto` becomes `ms-auto`. Nothing else in the header changes.
- **Actions** go on a row of their own, the last row of the entry, under its text, its fold toggles and their content
  (one flex row that wraps). The row of the toggles keeps one element (a `p`) whether or not actions are there: it first
  shared that row and changed between `p` and `div`, which dropped the focus from a focused toggle. The node is
  rendered as given: no wrapper role, no `group`.
- **Accessible names:** the docs tell the app to give each repeated button its own name, with a date and a who:
  `Edit…<span className="sr-only"> sam, added a note, 14:12</span>`. A date alone is not unique when a day has several
  entries.
- **Focus after a dialog:** documentation only. No `tabIndex`, no `data-entry-id`: entries without the new fields stay
  as today, and an entry would lose such an attribute in the same update that removes its button. `Dialog` and `Sheet`
  already return focus to the element that opened them, and need no trigger to do it. The docs link
  `docs/components/dialog-focus.md` and say: the button stays, do nothing; the button goes (also seconds later, after a
  refetch), the app focuses something it owns after the list has updated; Cancel returns to the button.
- **Documented limits:** from a server page, `actions` must be a client component element; "the props are plain data" is
  no longer fully true. Memoise entries when a dialog's state lives in the same component, so an open fold and the
  focused button survive a rerender. Right-to-left: only the header's `ms-auto` is claimed; the `Timeline` indicators
  are a separate fix.
- **`groupChangesByDay`** already spreads `...entry`; the types now carry the fields, and a test proves the three
  survive grouping with the same node identity.
- **No new dependency, no new module.** Exports maps are unchanged (`pnpm exports` run to be sure).

## Files

- `src/lib/change-list-days.ts`: the three fields, with their doc comments.
- `src/custom/change-list.tsx`: header badge, actions row, earlier-text fold, default texts, `ms-auto`.
- `src/test/change-list.test.tsx`, `src/test/change-list-days.test.ts`: tests first (below).
- `docs/components/change-list.md`: a section "Badge, actions and earlier text", the accessible-name and focus notes,
  the server-page and memoising notes.

## Tests (first)

- **Baseline:** markup captured from today's code, before any change, for a list without the new fields (with and
  without `firstValues` and `detail`); after the change it is identical except `ml-auto` becomes `ms-auto`.
- `badge`: shown after the action text; `false`, `null`, `undefined` and `""` show nothing; a node with a
  screen-reader-only part keeps it.
- `actions`: shown on a row of their own under the text and folds; adding or removing them keeps a toggle's focus and
  open fold; two entries with the same button each keep their own; `false`,
  `null`, `undefined` and `""` show nothing; no `role="group"` around them.
- `earlierText`: toggle reads `showEarlierText` closed and `hideEarlierText` open; line breaks kept; `""` and
  `undefined`, `null` and `false` show no toggle; a node (a `dl` of labelled values) renders inside the fold as given;
  the two texts are replaceable through `texts`; both folds (`firstValues` and `earlierText`) of one entry open and
  close independently; one entry's fold does not open another's.
- Tab order: header, then the entry's toggles and actions in reading order.
- A focused action button keeps the focus, and an open fold stays open, when a badge appears on a rerender with the
  same entry id.
- `groupChangesByDay` keeps `badge`, `actions` and `earlierText` (same node), for `entries` and `days`.
- Classes: the header's time uses `ms-auto` and no `ml-auto` is left in the header.

## Verification

`pnpm lint`, `pnpm type-check`, `pnpm test`, `pnpm build`, `gitleaks git --redact --no-banner .`. In a browser (a
scratch page): 320 and 390 px and wide, light and dark, left-to-right (right-to-left for the header only), keyboard
(Tab reaches each toggle and button in order; Enter opens a dialog; Cancel returns to the button), with a long badge,
two buttons and a 12-hour time at 320 px.

## Public repository

Names, texts and examples are generic ("Superseded", "Edit…", an invented list). No product, customer or host name, no
real data, in code, tests, docs, commit texts, PR or screenshots.

## Release

Changelog lines go in the PR body (Added: `badge`, `actions` and `earlierText` on `ChangeListEntry`, and the texts
`showEarlierText` and `hideEarlierText`. Changed: the header time's left margin is logical. Note: `ChangeListTexts`
gains two required keys, which matters only to code that builds the full type). No `CHANGELOG.md` edit, no tag, no
merge from me.
