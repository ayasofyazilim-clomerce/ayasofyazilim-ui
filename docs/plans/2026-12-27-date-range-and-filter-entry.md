# Plan: unfinished dates in the range picker, the filters and the old table

Status: reviewed, passed with conditions; "Order after the review" replaces "Split". Only its step 1 may be coded: the rest is
reworked and reviewed again first. Step 3 of `2026-12-26-date-picker-entry-state.md` ("Order of work"). Base: 0.24.0.

## Goal

A filter or an old-table cell never uses a date that its box does not show. Done when:

- a filter is applied only with whole dates; an unfinished one is not applied, and a grid filter says why;
- a date can be typed into a filter chip to its last digit, and a date filter can be emptied with the keyboard;
- `DateRangePicker` tells the app what its two boxes hold, as `DatePicker` does;
- no required prop or resource key is added, and code that passes nothing new keeps its range picker as it is.

A filter is not a save: nothing is lost, and the user sees the result. So it **does not ask** about a corrected day (31/02
to 28/02). It uses what the box shows.

## What happens today

The table is **read in the code**; what was run is under it. **M** = measure before coding (jsdom first, then Chromium).
"Passed through" is the main fault: React Aria reports every value that is a date for a moment. Typing 2026 gives the
years 2, 20, 202 and 2026; deleting the day 31 gives the 3rd.

| Path | Half typed | 31/02 | Emptied |
|---|---|---|---|
| `DateRangePicker` (`date-picker/index.tsx:368-414`) | silent; the app keeps a passed-through day. Years 0 to 99 become 19xx (`:379`, `:386`) M | silent, then 28/02 on blur M | null is ignored (`:410`), so the last whole date comes back M |
| Chip, `date` (`filter-value-editor.tsx:80-85`, `server-filter-bar.tsx:163-181`) | **`onCommit` runs for each passed-through date: the first digit of the year applies year 2 and closes the popover** M | applied after blur, which closes the popover M | no `onClear` is passed: the last date comes back M |
| Chip, `date-range` (`filter-value-editor.tsx:127-135`, `server-filter-bar.tsx:224`) | closing applies the last passed-through range, or nothing, silently M | closing at once keeps the old range; after a blur 28/02 M | as `DateRangePicker` |
| Side panel (`server-filter.tsx:143-169`, `175-226`) | Apply sends the last passed-through value M | the click on Apply blurs first: 28/02 is sent if the state is there in time M | the last date comes back; Clear works |
| Old table's filter (`tanstack-table-filter-date.tsx:95-164`) | each passed-through date goes to the URL at once; for a single date year 2 is even 1902 (`:33`) M | 28/02 after blur M | the last date comes back; "Clean Filter" clears the URL but not the box (`:217`) M |
| Old table's cell (`editable-columns-by-row-data.tsx:233-251`) | each passed-through date goes to `updateData` M | 28/02 after blur M | the last date comes back |

| Path | One end only | End before start | Date with time |
|---|---|---|---|
| `DateRangePicker` | the box shows it, the app hears nothing (`useDateRangePickerState.mjs:41-50`). Given only one end, it shows none (`index.tsx:403-409`) M | reported as it is; the box turns red after a blur, without a text M | not supported |
| Chip, `date-range` | not applied, silently. A URL with one end shows in the chip, but the reopened box is blank M | applied M | days only: browser's midnight |
| Side panel | the same M | applied M | the same |
| Old table's filter | the same, so `canFilteredBySingleDate` never takes effect (`:142`) M | goes to the URL M | days only |
| Old table's cell | - | - | `format: "date-time"` shows only the day. A change sends midnight, so the time is lost. The picker also reports on mount (no `emitOnMount={false}`), so drawing the table can rewrite a row M |

### Measured in Chromium (0.24.0, production bundle, real keys, browser in Istanbul time, `serverFilters` in the bar)

| Step | Result |
|---|---|
| empty `date` chip, type 31122026 | at the first digit of the year: `due=0002-12-31` is applied and the popover closes; the chip shows 31/12/1902; the rest of the typing goes nowhere |
| 15 December applied, type 31 over the day | at the 3: 3 December is applied, the popover closes |
| 31 December applied, one Backspace in the day | the same: 3 December |
| empty `date-range` chip, both dates typed whole, click outside | applied as typed |
| only the start typed, click outside | nothing applied, nothing said |
| start whole, end stopped at year 20, click outside | an end of 5 January 1920 is applied |

The other rows marked M are not measured yet. They come before the code of their PR.

**`onCommit`** exists in `FilterValueEditor` only. For `date` it carries the same value as `onChange`, right after it, for
every whole date: also a passed-through one, also the corrected one after a blur; `undefined` only from the clear button;
nothing while the box is unfinished or emptied. The bar passes it for `date` but not for `date-range`
(`server-filter-bar.tsx:277-281`); the panel passes it for text and number only (`server-filter.tsx:286-290`).

**Not affected:**

- the client filter and the inline column filter: they have no date box, only a text input, also for date columns
  (`filter-input.tsx:67`);
- `page-notes-overlay.tsx`: its `onCommit` saves a comment, no date;
- `date-picker-old.tsx`: does not use this picker.

## Approach

### 1. `DateRangePicker`: tell what the boxes hold (PR 1)

```ts
export type DateRangeEntry = { start: DateEntry; end: DateEntry };
onEntryChange?: (entry: DateRangeEntry) => void; // when one of the boxes changes, never on mount
onClear?: () => void; // the user emptied one end, so there is no range any more
```

- Two of the existing trackers, one per box: each `DateInput` gets its own `ReadInputContext` and its own blur mark. The tracker
  gets a public `getEntry()`, so a report carries both ends. A pick in the calendar calls `pickDay()` on both.
- Pass `value={null}` instead of `undefined` while there is no whole range. React Aria then keeps one mode, and an emptied end
  stays empty while the other keeps its date (`useDateRangePickerState.mjs:33-50`). M
- Without `onClear` an emptied end comes back, as now.
- Build the days with the existing `toLocalDate`: year 20 is no longer 1920.
- No message in the picker, for the reason in the first plan (it moves the button under the pointer).

### 2. The grid's date filters: not applied, and say so (PR 2)

`FilterValueEditor` gets an optional `onEntryChange`, passes `onClear`, and reports an empty entry from its clear button (which
mounts a new picker). `onChange` stays live. **`onCommit` for a date now fires only for a deliberate step:** a pick in the
calendar, Enter in the box, or the clear button. A pick is told from typing by the focus: it is not on a part of the date
(`[data-type]`), and the entry is `complete`, not `adjusted`.

**The bar** keeps the entry per filter in a ref, next to `draftsRef`.

- `date` is applied when its popover closes, as `date-range` is now, and also on a pick or Enter.
- With an unfinished date the popover **stays open and shows the text** under the box. It already does so for a range that
  its validator refuses. Escape leaves without applying; emptying the box and closing removes the filter.
- One click outside can make Radix report two closes (pointer, then focus). While the text is shown, `onFocusOutside` is
  prevented, or the second one would close it. M

**The panel**: Apply stops at an unfinished date, as it does for a validator, shows the text and moves the focus to the part
to go on with (`datePartToFocus`). Clear, and new values from the URL, drop the entries.

**Texts**, through the existing `error` line and `FieldAriaContext`:

| Problem | Key |
|---|---|
| a part is missing, or the year is below 1000 | `validation.dateIncomplete` (exists) |
| no such day | `validation.dateImpossible` (exists) |
| only one end | `filter.dateRangeIncomplete`, new: "Enter both dates." |
| end before start | `filter.dateRangeReversed`, new: "The end is before the start." |

The new keys go into the defaults only, like `filter.invalidValue`, so `MasterDataGridResources` gets **no new required key**. A
blank text falls back to English, as in the cells. A text appears only on an attempt to apply. It goes when the box is whole or
empty, but not when the picker corrects a day, because that happens in the press on Apply and would move the button.

A filter that the user did not touch is never checked, so an old URL with one end keeps working.

### 3. The old table (PR 3)

- **Filter:** a typed date is held until Enter or until the popover closes; a pick applies at once, as now. An unfinished date is
  dropped on close; the button shows the filter that applies, and the reopened box shows the same. "Clean Filter" also drops the
  held date and mounts the picker anew.
- **Cell:** a typed date goes up when the focus leaves the date, as this table's text inputs do (`:266`); a pick or a correction at
  once. An unfinished one is not sent: the row keeps its date from before, and the cell gets a red border, `aria-invalid` and a
  text for screen readers (new optional label `unfinishedDate`, "Enter the whole date."). This table has no Save of its own, so it
  can't block one.
- `emitOnMount={false}` in the cell: drawing a table changes nothing.

### Alternatives

| Option | Why not |
|---|---|
| Ask about a corrected day, as a save does | the user sees box, chip and rows; one more step for nothing |
| Only ignore years below 1000 in `onChange` | small, but the passed-through 3rd is still applied, and retyping the day 15 closes the chip at 1 |
| A delay before applying | a slow typist still gets a wrong filter, a fast one waits |
| Change `DatePicker.onChange` to fire on leaving the box | breaks forms and cells, which rely on live values |
| React Aria's own text for a reversed range | in the browser's language, not the app's |
| Mount a new picker in a cell left unfinished | closes the calendar the user is just opening |

## Files

- PR 1: `date-picker/index.tsx`, `date-picker/entry.internal.tsx`, `docs/components/schema-form.md` ("on its own").
- PR 2: `components/filters/filter-value-editor.tsx`, `server-filter-bar.tsx`, `server-filter.tsx`,
  `utils/filter-date.internal.ts` (new), `date-picker/entry-check.internal.ts`, `default-resources.ts`,
  `docs/components/master-data-grid.md`.
- PR 3: `tanstack-table/fields/tanstack-table-filter-date.tsx`, `utils/editable-columns-by-row-data.tsx`, `types/index.ts`,
  `labels.tsx`.

Internal files are not exported, so the exports maps do not change (`pnpm type-check` proves it).

## Reuse and custom code

- Reused: React Aria's state (react-aria-components 1.22.1, react-stately 3.51.0, react-aria 3.53.1), our tracker, `isDateDone`,
  `fillDateText`, `datePartToFocus`, the bar's drafts and its apply-on-close, the filters' error line, `FieldAriaContext`.
- React Aria has no prop to report an unfinished date or to report only on leaving; read in the installed files.
- **Custom, needs approval** (estimates): the range picker's two trackers, 35 lines; entry to filter text, 35; the bar and the panel,
  50; "is the focus on a date part", 5; the old table, 45. No new dependency.

## Consumer impact, for the changelog

- Added: `DateRangePicker`: `onEntryChange` and `onClear`; the type `DateRangeEntry`.
- Added: optional texts `filter.dateRangeIncomplete` and `filter.dateRangeReversed`; `TanstackTable` label `unfinishedDate`.
- Changed: `MasterDataGrid`: a typed date filter is applied on Enter, on closing its popover or with Apply, not while typing. An
  unfinished date, a single end or an end before the start is not applied, and the filter says so.
- Changed: `FilterValueEditor`: `onCommit` of a date or a range fires on a pick, Enter or clear, no longer for each typed date.
- Changed: `TanstackTable`: a typed date filter is applied on Enter or on closing; a typed date in an editable cell reaches
  `onTableDataChange` when the user leaves it, and not while it is unfinished.
- Fixed: a date could not be typed into a filter chip; a date filter can be emptied with the keyboard; year 20 in a range was 1920;
  an editable `TanstackTable` reported a change when it was drawn.
- Remove the Known limit of 0.24.0 about the range picker and the filters.

Nothing is removed and no required prop or key is added. An app that reads each typed date from `onCommit` sees fewer calls.

## Tests (each fails first on `main`, unless marked "stays")

- **`date-range-picker-entry.test.tsx`:** half-typed start; 31/02 in the start, then Tab to the end, is `adjusted`; only one end is
  `complete` and `empty`; emptied end stays empty and calls `onClear` once; without `onClear` it comes back (stays); a pick after a
  correction is `complete` on both; year 20; no report on mount, also in StrictMode; no "uncontrolled to controlled" warning.
- **`filter-value-editor.test.tsx`:** typing 31/12/2026 calls `onCommit` never, then once on Enter; a correction does not commit;
  emptying reports `undefined`; clear on a half-typed box resets the entry; a pick commits once (stays).
- **`server-filter-date-entry.test.tsx`, bar:** a typed date survives all four year digits and is applied once on close; retyping the
  day over an applied date; half typed: stays open, text, no push; Escape: no push, old chip; 31/02 then two tries applies 28/02;
  one end; reversed; emptied and closed removes the key; a URL with one end opened and closed pushes nothing (stays); own texts,
  blank texts.
- **The same file, panel:** Apply is blocked for a half-typed date while another filter is changed too; focus on the missing part;
  31/02 and Apply sends 28/02 with the first click; Clear and a changed URL reset it; `urlState: "none"` and a prefix.
- **`tanstack-table-date-entry.test.tsx`:** no filter call while typing, one on Enter or close; unfinished and closed: none; Clean
  Filter empties the box, and closing does not bring the date back; cell: no `updateData` on mount, none while typing, one on
  leaving; unfinished: none, `aria-invalid`, the label replaceable; a pick is sent at once (stays).
- The existing filter, zone and StrictMode tests stay green unchanged.

## Verification in the browser (Chromium, production build)

Before coding: the rows marked M, above all the chip that closes at the first digit of the year. After it:

- real typing into the chip and the panel, `en` and `tr`, light and dark, 390 px (the panel in its drawer);
- an outside click on plain space, on a button and on another chip, with a half-typed date and with 31/02;
- a press on the top edge of Apply right after 31/02: the button must not move;
- the calendar opened from a half-typed box, in the chip and in the old table's cell;
- Tab out of the popover while its text is shown: the focus must not get lost.

Then the checks in `AGENTS.md` and an independent review. Not planned: a screen reader, a real phone, Safari, Firefox.

## Risks

- **Medium, PR 2:** the closing order of Radix, blur and React Aria. If the browser shows that staying open can't be made reliable,
  fall back to option B of decision 1.
- React Aria's partial range is internal state; the tests pin what we use. PR 1 can be reverted only before PR 2 and PR 3.
- An app's own test that types a date and expects a filter at once has to press Enter or close the popover.

## Decisions for a person

1. **Leaving a chip's popover with an unfinished date.** **A (recommended):** it stays open and says why; Escape leaves. **B:** it
   closes, nothing is applied and the chip shows the old filter; about 15 lines less, but without a word.
2. **A range with one end.** **A (recommended):** not applied, "Enter both dates." **B:** an open range ("from 1 September"). URL and
   chip can already hold one, but it is a new feature, and every app's API must accept it.

## Split

Three PRs in this order, each with its tests: `fix(date-picker)`, `fix(master-data-grid)`, `fix(tanstack-table)`. PR 2 and PR 3 need
PR 1, not each other. One release for all three.

## Found, not in these PRs

- The old table's date-time cell drops the time on a change, and its picker does not show one.
- The client filter's "between" on a date column compares only the leading number, the year (`filter-fns.ts:135-146`).
- A URL with only one end shows in the chip but not in the reopened box. The library's typed value needs both ends.

## Order after the review

The fault of the single-date chip is in released versions and needs nothing from `DateRangePicker`, so it goes first and alone.

1. **The `date` chip in the filter bar** (`fix(master-data-grid)`), as built:
   - The chip's draft is always what closing would apply. An unfinished date drops it (`FilterValueEditor`'s new optional
     `onDateUnfinished`), so closing applies nothing, also when the filter was changed from outside in the meantime.
   - A new chip stays in the bar while its editor is open, without a draft, so closing it never removes a filter that was applied
     from outside.
   - What the editor remembers about its box lives in `DateValueEditor`, inside the keyed field, so a reset forgets it.
   - Applied on a pick, Enter in the box, the clear button or closing. Escape leaves without applying, and so it does for
     any value that a validator refuses. Emptying the box and closing removes the filter.
   - Decision 1 B for now: an unfinished date closes without a word. The text comes with step 3.
   - A year below 1000 is not reported by `onChange` either, which the side panel gets too, and the panel's box can be emptied.
   - The bar settles the open chip before another one, or the list of filters, opens. The popover's own report can come late or
     not at all. A chip that its validator refuses stays open; one that closes no longer closes the other, nor takes the
     focus back from it (that closed the other one too).
2. `DateRangePicker`: `onEntryChange`, `onClear`, years 0 to 99.
3. The range chip, the side panel and the texts.
4. The old table.

To work in before step 2: the review's findings on typing 31/02/2026 into a range's start (the year becomes 202), what an old
cell does with an unfinished or emptied date (a third decision), the panel's text next to a validator's, and the corrected
closing order: a primary click outside corrects first and closes once; only a right click reports twice; Tab stays inside.
