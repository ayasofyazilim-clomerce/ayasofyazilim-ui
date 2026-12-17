# ChangeList: a change history on the Timeline

## Goal

A list of who changed what and when, for a record's change history, built on the `Timeline` parts:

- one entry per save, newest first, under a heading per day;
- each entry says who, what they did and at what time, and lists the changed fields with the old value struck through
  and the new one beside it;
- an entry that creates a record can fold its first values behind a "Show first values" toggle;
- an entry can carry one detail line, such as an added file's name and size;
- the list knows nothing about where its entries come from: it takes entries that are already formatted, and its texts,
  as props, with English defaults.

Acceptance:

- Light and dark through the theme tokens; readable at 375px.
- Works from a server page: the props are plain data, no function props. The fold toggle is the only client state.
- A removed or added value is told in words too (`del` and `ins` elements, plus visually hidden labels), not by the
  strike-through or the colour alone.
- Paging, the "N changes" count and any notice above the list stay with the app: the component takes a `footer` node.

## Context

- An app with four kinds of records needs the same history list in a record's tab and in three drawers. Nothing in the
  library lists changes: `Timeline` already documents a change log as a use, with groups, tones and a heading per day,
  but leaves the entry's body to the caller.
- The entries come from a backend as raw property changes. Turning them into words (field names, dates, ids to names) is
  the app's job and stays out of the library.

## Approach

One module, `src/custom/change-list.tsx`, exporting `ChangeList` and its types:

1. A day is a `TimelineGroup` with a `TimelineGroupTitle` (a `time` with `dateTime`, heading level a prop, default 3)
   and a `Timeline` of its entries. The `Timeline` is `role="list"` and each `TimelineItem` `role="listitem"`.
2. An entry is a `TimelineItem` with a `TimelineIndicator` (an optional `tone`), a header line (who and action, and the
   time as a `TimelineDate`, a `time` element with its `dateTime`) and the body: the fields, the detail line, the fold.
3. A field is a label with `del` (old) and `ins` (new) and a decorative arrow (`aria-hidden`). Each value comes with a
   visually hidden "Previous value" or "New value". A `null` value is the empty word, muted and not struck through.
   Values wrap (`min-w-0`, `break-words`) and keep their line breaks (`whitespace-pre-line`): a note comes from a
   multi-line field.
4. The fold: a button with `aria-expanded` and `aria-controls`. Its region is always rendered and `hidden` while
   closed, so `aria-controls` never points at a missing id. A first value is `label: value`; it has no old value, so
   it is a different type from a changed field.
5. No entries: the empty text. `footer` is rendered under the list.

```ts
type ChangeListField = { label: string; from: string | null; to: string | null };
type ChangeListFirstValue = { label: string; value: string | null };
type ChangeListEntry = {
  id: string;
  who: string; // the user's name, or a word such as "System"
  action: string; // "changed 2 fields", "added a file"
  time: string; // formatted for the reader
  dateTime?: string;
  tone?: TimelineTone;
  fields?: ChangeListField[];
  detail?: string; // one line, such as a file's name and size
  summary?: string; // "with 9 fields filled", next to the fold toggle
  firstValues?: ChangeListFirstValue[];
};
type ChangeListDay = { id: string; heading: string; dateTime?: string; entries: ChangeListEntry[] };

type ChangeListTexts = {
  empty: string; // "No changes yet."
  emptyValue: string; // "empty"
  showFirstValues: string; // "Show first values"
  hideFirstValues: string; // "Hide first values"
  previousValue: string; // "Previous value", read out before an old value
  newValue: string; // "New value", read out before a new value
};
```

The component takes `days`, `texts?: Partial<ChangeListTexts>`, `headingLevel?`, `footer?`, and the usual `section`
attributes, `aria-label` among them.

## OSS used

| Need | From |
| --- | --- |
| Line, groups, indicators, tones | `custom/timeline` |
| The fold toggle | `components/button` (`variant="link"`) |
| Ids for `aria-controls` | `React.useId` |

## Custom code

| Piece | Where | Size | Why custom |
| --- | --- | --- | --- |
| `ChangeList` | ayasofyazilim-ui, `src/custom/change-list.tsx` | ~150 lines | Nothing in the library lists field changes; it is composed of Timeline parts and the button |

## Files

- `src/custom/change-list.tsx`, the export maps in `package.json` (`pnpm exports`);
- `src/test/change-list.test.tsx`;
- `docs/components/change-list.md`, a link in `README.md`;
- the CHANGELOG line goes in the PR body, for the release PR to collect.

## Risks

- `TimelineItem` spaces its items for a feed with big bodies (`pb-12`). The list overrides it to a tighter gap with a
  class on the item; the test pins the class so a Timeline change shows up.
- Long values (a note, a URL) must wrap, not widen the drawer: `break-words` and `min-w-0` on the field.

## Verification

Jest with Testing Library: day headings and `dateTime`, strike-through and `ins`, empty and cleared values, first values
folded and opened, custom texts, an empty list, the footer, tones, list roles. Sample entries are invented and generic
(a document going from draft to approved). The checks in `AGENTS.md`. The in-app look (light and
dark, other languages, 375px) happens in the consuming app's PRs, after the release; the unreleased package is not
linked into an app.

## Decisions

- Props are data, not parts, because the list always has the same shape and the app that uses it must render it from a
  server page. Parts to compose can follow if a second shape appears.
- The paging control is not in the component: a record tab pages by link, a drawer by state, and both already have the
  library's `Button` and `Pagination`.
