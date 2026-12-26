# ChangeList

`ChangeList` from `@ayasofyazilim-clomerce/ui/custom/change-list` lists who changed what and when: one entry per save,
under a heading per day, with the old value of each field struck through next to the new one. It is built on the
[Timeline](timeline.md) parts and knows nothing about where its entries come from: pass them already written for the
reader, with the texts. Pass them grouped by day (`days`), or as a flat list with the moment of each (`entries`) and the
list puts them under a heading per calendar day in the reader's time zone.

## When to use

- The change history of a record, in a tab or in a drawer.
- Any short feed of "who changed which fields". For a feed of dated events with no fields, use `Timeline` itself.
- Not for an audit log with filters and thousands of rows; that is a table.

## Example

### Entries with their moments

In a client-only view (a drawer or tab the server does not render), pass the entries as they come, each with the moment
it happened in `dateTime`, and the reader's time zone and locale. The list groups them by calendar day in that zone,
newest day first and the newest entry first in a day, writes each heading with
`Intl.DateTimeFormat(locale, { dateStyle: "medium" })` and each time of day with `{ timeStyle: "short" }`. On a page
the server renders, group on the server instead and pass `days` (see
[Grouping on the server](#grouping-on-the-server-or-with-other-formats)).

```tsx
import { ChangeList } from "@ayasofyazilim-clomerce/ui/custom/change-list";

<ChangeList
  aria-label="Changes"
  entries={[
    {
      id: "a",
      who: "sam",
      action: "changed 2 fields",
      dateTime: "2026-12-16T22:30:00Z",
      fields: [{ label: "Status", from: "Draft", to: "Approved" }],
    },
    {
      id: "b",
      who: "sam",
      action: "added a file",
      dateTime: "2026-12-16T09:31:00Z",
      detail: "plan.pdf · PDF · 1.2 MB",
    },
  ]}
  locale="tr-TR"
  timeZone="Europe/Istanbul"
/>;
```

In `Europe/Istanbul` entry `a` is at 01:30 on 17 December, so the list has two days, "17 Ara 2026" with `a` and
"16 Ara 2026" with `b` at 12:31. In `America/New_York` both are on 16 December.

### Days already grouped

When the app groups the entries itself, or wants headings of its own ("Today"), it passes `days`, in the order to show
them. `days` works as it always has: the list shows what it gets.

```tsx
import { ChangeList } from "@ayasofyazilim-clomerce/ui/custom/change-list";

<ChangeList
  aria-label="Changes"
  days={[
    {
      id: "2026-12-16",
      heading: "16 Dec 2026",
      dateTime: "2026-12-16",
      entries: [
        {
          id: "a",
          who: "sam",
          action: "changed 2 fields",
          time: "14:12",
          dateTime: "2026-12-16T14:12:00Z",
          fields: [
            { label: "Status", from: "Draft", to: "Approved" },
            { label: "Reviewer note", from: null, to: "Checked twice" },
          ],
        },
        {
          id: "b",
          who: "sam",
          action: "added a file",
          time: "09:31",
          detail: "plan.pdf · PDF · 1.2 MB",
        },
      ],
    },
    {
      id: "2026-11-14",
      heading: "14 Nov 2026",
      dateTime: "2026-11-14",
      entries: [
        {
          id: "c",
          who: "System",
          action: "created the record",
          time: "10:57",
          summary: "with 2 fields filled",
          firstValues: [
            { label: "Title", value: "Quarterly plan" },
            { label: "Owner", value: null },
          ],
        },
      ],
    },
  ]}
  footer={<p>3 changes · newest first</p>}
/>;
```

The props are plain data, except an entry's `badge`, `actions` and `earlierText` when they are nodes, and the only client
state is the fold toggles. The list can be rendered from a server page; a node on an entry must then be something a
server page may pass on: `actions` that open a dialog are a client component element, not a function or a handler.

### Badge, actions and earlier text

An entry can carry a label, its own buttons, and the wording it had before, without a second list or another component.
All three are optional, and an entry that has none of them renders exactly as it did without them.

```tsx
import { Badge } from "@ayasofyazilim-clomerce/ui/components/badge";
import { ChangeList } from "@ayasofyazilim-clomerce/ui/custom/change-list";

<ChangeList
  aria-label="Changes"
  texts={{ showEarlierText: "Show what it said" }}
  entries={[
    {
      id: "a",
      who: "sam",
      action: "added a note",
      dateTime: "2026-12-16T14:12:00Z",
      badge: <Badge variant="outline">Superseded</Badge>,
      earlierText: "Checked once\nlooks fine",
      actions: (
        <EditNoteButton noteId="a">
          Edit…<span className="sr-only"> sam, added a note, 14:12</span>
        </EditNoteButton>
      ),
    },
  ]}
  timeZone="UTC"
/>;
```

The entry reads, top to bottom: who and action, the badge, the time; then the text; then the row with the summary and the
fold toggles; then the buttons, on a row of their own.

- **`badge`** sits after the action text, in the header, and wraps with it. It is rendered as given: use `<Badge
  variant="outline">` and keep the words short (a badge of 46 characters ran 8 px over its line at 320 px). Say what it
  means in `action` too, or in the badge's own text, not by colour alone.
- **`actions`** go under the entry's text and its fold toggles, on a row of their own. They are rendered as given, with
  no wrapper role. The row of the toggles is the same element whether or not the entry has actions, so a toggle that
  has the focus keeps it when the actions appear or go. **Give each button a name of its own.** The same "Edit…" repeats on
  every entry, and a reader that lists the page's buttons hears it again and again. Put who and when into the name with
  a screen-reader-only part: `Edit…<span className="sr-only"> sam, added a note, 14:12</span>`. A date alone is not
  enough, because one day has several entries.
- **`earlierText`** is the wording the entry had before, with a fold of its own: a toggle that reads `showEarlierText`
  ("Show earlier text") closed and `hideEarlierText` ("Hide earlier text") open, and a region the toggle controls. It
  opens and closes independently of the entry's `firstValues` fold. A string keeps its line breaks and wraps like
  `detail`. A node is rendered as given, in a `div`, so it may hold block elements such as a `dl` of labelled values.
  Set the toggle words once in `texts`, for the whole list ("Show what it said").
- **Empty values.** `false`, `null`, `undefined` and `""` count as empty for all three: no badge, no buttons, no fold.
  That lets an app write `badge: entry.superseded && <Badge>…</Badge>`.

#### Focus after a dialog

The list does not own the dialog your button opens. `Dialog`, `AlertDialog` and `Sheet` return focus to the button that
opened them, also when they are opened from state with no trigger; see [Dialog focus](dialog-focus.md). What that means
for an entry:

- **The button stays** after the dialog closes (the entry is not replaced): do nothing. Focus is back on it.
- **The button goes** (a save that replaces the entry, also a few seconds later after a refetch): focus would fall to
  the page. After the list has updated, move it to something your app owns: the new entry's button if there is one, a
  heading, the list's container.
- **Cancel** returns focus to the button. Do not move it.

The list adds no `tabIndex` and no id to an entry to make that easy: entries that use none of the new fields stay exactly
as they were, and an attribute would disappear in the same update that removes the button.

#### Keeping an open fold and a focused button

An entry's open folds and the focus on its button live in the DOM that `id` keys. They stay while the entry's `id` stays,
also when the app builds new entry objects on every render: a rebuilt entry does not close a fold. A badge or the
buttons that appear or go on an entry after a save keep its open folds and the focus on its toggles and on a button that
stays. If a dialog's state lives in the component that builds the entries, memoise them (`useMemo`, keyed by the data
they come from) to save the work of building them again on every keystroke; that is all the memo is for.

#### Narrow screens and right-to-left

The header wraps at 320 px: who and action, the badge, and the time, which sits at the end of its line. The time's
margin is logical (`ms-auto`), so it sits at the end in right-to-left too. Only the header is claimed to follow the
writing direction: the indicators of the underlying `Timeline` are a separate matter.

### Grouping on the server, or with other formats

**On a page the server renders, call `groupChangesByDay` on the server and pass `days`.** Each heading and time is then
written once, on the server, and the browser shows those strings. With `entries` the list writes them twice, on the
server and again in the browser, and two runtimes can disagree: another ICU version or another default zone and locale,
and the text no longer matches at hydration.

`groupChangesByDay` is what `entries` uses. It is pure, with no React, and lives in a module without `"use client"`.
Import it from the `lib` path on the server: the copy that `custom/change-list` exports by name reaches a server
component as a client reference, which cannot be called.

```tsx
import { ChangeList } from "@ayasofyazilim-clomerce/ui/custom/change-list";
import { groupChangesByDay } from "@ayasofyazilim-clomerce/ui/lib/change-list-days";

const days = groupChangesByDay(entries, {
  timeZone: reader.timeZone, // "Europe/Istanbul"
  locale: reader.locale, // "tr-TR"
  headingFormat: { weekday: "long", day: "numeric", month: "long" }, // "16 Aralık Çarşamba"
  timeFormat: { hour: "2-digit", minute: "2-digit" },
});

<ChangeList aria-label="Changes" days={days} />;
```

| Option | Type | Default | Notes |
| --- | --- | --- | --- |
| `timeZone` | `string` | the runtime's | The IANA zone whose calendar days the entries go under. An unknown zone throws a `RangeError`, as `Intl` does. |
| `locale` | `string` | the runtime's | The BCP 47 locale the headings and times are written for. |
| `headingFormat` | `Intl.DateTimeFormatOptions` | `{ dateStyle: "medium" }` | Replaces the default as a whole. Its `timeZone` is ignored. |
| `timeFormat` | `Intl.DateTimeFormatOptions` | `{ timeStyle: "short" }` | For an entry without `time`. Replaces the default as a whole. Its `timeZone` is ignored. |

A day it makes has the date as `id` and `dateTime` (`2026-12-16`, the same in every locale) and the heading written for
the locale. An entry keeps its fields. Its `time` is written from the moment when it is left out, and its `dateTime`
becomes the moment's `toISOString()` (`2026-12-16T14:12:00.000Z`), whatever form it came in: always a valid value for
the `time` element, and the same on a server and in the browser.

**Pass `timeZone` and `locale` whenever the grouping runs on a server.** Without them the runtime's own are used, and a
server's zone is not the reader's: the days would be the server's.

**What a moment may be.** A valid `Date`, or a string that `parseAbsolute` from `@internationalized/date` reads: an ISO
8601 date-time that ends in `Z` or an offset (`+03:00`, `+0300`, `+03`), where the time and its parts may be left out.

| Accepted | Refused, with a `RangeError` |
| --- | --- |
| `2026-12-16T14:12:00Z`, `2026-12-16T14:12:00.250Z` | `2026-12-16T14:12:00`, `2026-12-16T10:00`: no `Z` or offset, so a server and the browser would read it in different zones |
| `2026-12-16T17:12:00+03:00`, `+0300`, `+03` | `2026-12-16`, `2026-12`: no `Z` or offset |
| `2026-12-16T14:12Z`, `2026-12-16T14Z`: a shorter time | `2026-02-30T10:00:00Z`: a day past the month's end |
| `2026-12-16Z`, `2026-12-16+03:00`: no time, so midnight (see below) | `12/16/2026`, `Dec 16 2026`, `2026/12/16`, `0` |
| `+002026-12-16T14:12:00Z` (a six-digit year) | An invalid `Date`; a number, `null` or no value (untyped JSON) |

**Send a full time.** A date with `Z` and no time is midnight UTC: `2026-12-16Z` is 19:00 on 15 December in New York,
so a reader behind UTC sees it under the day before. The parser also takes odd shortenings (`2026-12-16:30Z` is 00:30,
`2026-12-16.5Z` half a second past midnight) and reads day `00` as the last day of the month before
(`2026-12-00T10:00Z` is 30 November). The list does not check for these. A full time avoids the shortenings; day `00`
is a bad value that only the data's source can prevent.

`new Date(string)` takes every string in the right-hand column and puts it on some day; this list refuses them, so a
bad value is found instead of being shown on the wrong day.

**A bad moment throws.** The `RangeError` names the entry's `id` and, for a string, carries the parser's error as its
`cause`. An entry that cannot be placed on a day is a bug in the data, and leaving it out would hide a change from the
history. With `entries` the list throws while rendering, so the error reaches the nearest error boundary, as does an
unknown `timeZone`.

## Props

| Prop | Type | Default | Notes |
| --- | --- | --- | --- |
| `entries` | `readonly ChangeListDatedEntry[]` | none | Grouped by day with `groupChangesByDay`. Ignored when `days` is given. A moment that is not an ISO date-time with `Z` or an offset, or a valid `Date`, makes the list throw while rendering, to the nearest error boundary. For a page the server renders, prefer `days` grouped on the server. |
| `timeZone` | `string` | the runtime's | For `entries`: the IANA zone whose days they go under. An unknown zone makes the list throw while rendering, to the nearest error boundary. |
| `locale` | `string` | the runtime's | For `entries`: the locale the headings and times are written for. |
| `days` | `ChangeListDay[]` | none | In the order to show them. A day has `id`, `heading`, optional `dateTime` (`2026-12-16`) and `entries`. When given, even empty, it wins over `entries`: the days an app wrote are never replaced. |
| `texts` | `Partial<ChangeListTexts>` | English | See below. Pass only what you translate. |
| `headingLevel` | `2 \| 3 \| 4 \| 5` | `3` | The level of a day's heading. Pick the one that fits the page. |
| `footer` | `ReactNode` | none | Under the list, and under the empty text. A count and a pager go here. |
| other | `div` attributes | | `className`, `aria-label` and the rest land on the root. |

An entry (`ChangeListEntry`):

| Field | Type | Notes |
| --- | --- | --- |
| `id` | `string` | Unique in the list. |
| `who`, `action` | `string` | Shown as "sam changed 2 fields". `who` is a name, or a word such as "System" when there is none. |
| `time`, `dateTime` | `string` | The time of day as the reader should see it, and a machine-readable time for the `time` element. |
| `tone` | `TimelineTone` | The indicator's colour. Say what it means in `action` too: the indicator is hidden from screen readers. |
| `fields` | `{ label, from, to }[]` | What changed. `from: null` is "was empty", `to: null` is "was cleared". |
| `detail` | `string` | One line under the fields, such as a file's name and size. |
| `summary` | `string` | Next to the fold toggle, such as "with 9 fields filled". |
| `firstValues` | `{ label, value }[]` | The values a new record started with. They are folded behind a toggle, with no old value. |
| `badge` | `ReactNode` | A short label after the action text, in the header. Rendered as given. See [Badge, actions and earlier text](#badge-actions-and-earlier-text). |
| `actions` | `ReactNode` | The entry's own buttons, on a row of their own under its text and folds. Give each button a name of its own. From a server page, a client component element. |
| `earlierText` | `ReactNode` | The wording the entry had before, with its own fold. A string keeps its line breaks; a node may hold block elements. |

An entry in `entries` (`ChangeListDatedEntry`) has the same fields, with two differences:

| Field | Type | Notes |
| --- | --- | --- |
| `dateTime` | `string \| Date` | Required: when it happened, an ISO 8601 date-time that ends in `Z` or an offset, best with a full time (`2026-12-16T14:12:00Z`), or a valid `Date`; see [what a moment may be](#grouping-on-the-server-or-with-other-formats). The field the entry already had for the `time` element, so entries an app builds today group as they are. The list gives the `time` element the moment's `toISOString()`. |
| `time` | `string` | Optional: left out, it is the moment's time of day in `timeZone`. |

## Texts

Every text is optional; the defaults are English.

| Text | Default |
| --- | --- |
| `empty` | `No changes yet.` |
| `emptyValue` | `empty` |
| `showFirstValues` | `Show first values` |
| `hideFirstValues` | `Hide first values` |
| `showEarlierText` | `Show earlier text` |
| `hideEarlierText` | `Hide earlier text` |
| `previousValue` | `Previous value` (read out before an old value) |
| `newValue` | `New value` (read out before a new value) |

## Accessibility

- Each day is a heading with a `time` element; the days' entries are a `role="list"`.
- The old value is a `del` and the new one an `ins`, each preceded by a visually hidden label, so the change is told in
  words and not by the strike-through alone. The arrow between them is decorative.
- The folds (the first values and the earlier text) are buttons with `aria-expanded` and `aria-controls`; each region is
  always in the DOM and `hidden` while closed.
- An entry's buttons are not grouped or named by the list. Each one needs a name of its own that says whose entry it is;
  see [Badge, actions and earlier text](#badge-actions-and-earlier-text).
- Tab reaches an entry's fold toggles and then its buttons, in reading order. The header has nothing to focus.

## Common mistakes

- Passing raw backend values (ids, enum names, `True`). Write them for the reader first; the list shows what it gets.
- Putting a pager inside the component's props. Page in the app and pass the pager as `footer`.
- Reusing an entry or day `id`. They are React keys.
- Grouping by day in the app with `new Date(…).toDateString()` or the like. That is the runtime's zone, a server's on a
  server page; call `groupChangesByDay` with `timeZone`, or pass `entries` with `timeZone` in a client-only view.
- Passing `entries` on a page the server renders. The headings and times are written on the server and again in the
  browser, and can differ at hydration; group on the server and pass `days`.
- Passing moments without an offset (`2026-12-16T14:12:00`) or in a local format. They throw: with `entries`, while
  rendering, to the nearest error boundary. So does an unknown `timeZone`. Send ISO date-times with `Z` from the API,
  or convert them before passing them.
- Passing a date with `Z` and no time (`2026-12-16Z`). It is accepted, as midnight UTC, so a reader behind UTC sees it
  under the day before. Send a full time.
- Passing both `days` and `entries`. `days` wins, so the entries are not shown.
- The same "Edit…" on every entry, with no name of its own. Add a screen-reader-only part with who and when.
- A long badge. Keep it to a word or two; a long one runs past the end of the line at 320 px.
- Building the entries again on every render while a dialog's state lives in the same component. Memoise them.
- Passing a function or an event handler in `actions` from a server page. Pass a client component element instead.
