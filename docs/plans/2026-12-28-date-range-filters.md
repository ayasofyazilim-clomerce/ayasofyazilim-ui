# Plan: date ranges, the filter bar and the side panel say when a date is unfinished

Status: draft, waiting for an independent review. Replaces steps 2 and 3 of "Order after the review" in
`2026-12-27-date-range-and-filter-entry.md`; its step 1 is merged (#1380), its step 4 (the old table) gets its own plan.
Base: `ddedf22c`, 0.24.0 plus #1380 to #1382.

## Goal

A grid filter never applies a date or range that its box does not show, and it says why it does not apply one. Done when:

- a range chip and the side panel apply whole dates only, with both ends, the start not after the end;
- an unfinished date, single or range, keeps the chip's editor open with a text, and stops the panel's Apply;
- a range can be emptied with the keyboard;
- no required prop or text is added, and a `DateRangePicker` that gets nothing new behaves as now, except for the years 0 to 99.

## What happens today (measured in Chromium for the earlier plan, or read in the code: R)

| Step | Result |
|---|---|
| Range chip: start whole, end stopped at year 20, click outside | an end of 5 January 1920 is applied |
| Range chip: only the start typed, click outside | nothing is applied, nothing is said |
| Range chip: end before start | applied (R) |
| Range: every part of one end deleted | the last whole date comes back |
| Range chip: whole range typed, Escape | applied; a `date` chip is not since #1380 |
| Range: 31/02/2026 typed into the start | the box shows 28/02/202: the year's 4th digit moves the focus on, and React Aria corrects the box as it was before that digit |
| `date` chip: half typed, click outside | not applied, closes without a word (#1380) |
| Panel: a half-typed date, Apply | the last whole value is sent (R) |

## Approach

### PR 1, `fix(date-picker)`: `DateRangePicker` tells what its boxes hold

```ts
export type DateRangeEntry = { start: DateEntry; end: DateEntry };
onEntryChange?: (entry: DateRangeEntry) => void; // a box changed; not on mount
onClear?: () => void; // the user emptied an end, so there is no range; without it, clearing is ignored as now
emitOnMount?: boolean; // default true, as DatePicker has
```

- One existing `DateEntryTracker` per box: its own `ReadInputContext` and its own mark for leaving that box. The tracker
  gets a public `getEntry()`, so each report carries both ends. A pick in the calendar calls `pickDay()` on both.
- The value given to React Aria is `null`, not `undefined`, while there is no whole range. It then stays controlled, and an emptied
  end stays empty while the other keeps its date (`useDateRangePickerState`, react-stately 3.51.0).
- Order, relied on as in `DatePicker`: the entry comes from a layout effect, `onChange` from an effect, so the entry is first.
- Days are built with the existing `toLocalDate`, so year 20 is not 1920.
- The picker passes `useFieldAria`'s `aria-describedby` on, as `DatePicker` does.

### PR 2, `fix(master-data-grid)`: the filters

**`FilterValueEditor`.** `onDateUnfinished` came with #1380 and was never released; it is replaced by

```ts
/** Why the box of a `date` or `date-range` can't be applied now, in words; undefined when it can (also when it is empty). */
onDateProblem?: (problem: string | undefined, isCorrection: boolean) => void;
```

The editor makes the text, since it knows the entry and has `t`. `isCorrection`: the picker just changed an impossible day itself.

| Problem | Text |
|---|---|
| a part is missing, or a year below 1000 | `validation.dateIncomplete` (exists) |
| no such day, while the box has the focus | `validation.dateImpossible` (exists), with the typed date |
| one end only | `filter.dateRangeIncomplete`, new and optional: "Enter both dates." |
| end before start | `filter.dateRangeReversed`, new and optional: "The end date is before the start date." |

- The range gets its own `RangeValueEditor`, built like `DateValueEditor`: it remembers the entry and the last whole range, and
  uses `emitOnMount={false}` instead of today's "did the user touch it" flag.
- `onChange` reports a range only when it can be applied, and `undefined` when both ends are empty.
- `onCommit` for a range: a pick, Enter in a box, or the clear button. Today it fires for every date passed through.
- An `error` is tied to the date's parts through `FieldAriaContext` (`aria-invalid`, `aria-describedby`), as in the cells.

**The bar.** One ref holds the problem per filter.

- Problem reported: remember it and drop the draft, as now. Problem gone: forget it, and its text goes.
- `leaveEditor` (closing, another chip, "+ filter"): with a problem it shows the text, puts the focus on the part to go on with
  (`datePartToFocus`) and returns false, the path a refused validator already takes. So the other chip does not open.
- Enter in a date part goes through `leaveEditor` when there is a problem, and always for a range.
- Escape leaves without applying, now for a range too. Escape, the chip's X, Reset filters and a commit forget the problem.
- A picked range stays open until the editor closes, as now.

**The panel.** The same ref. Apply stops at a visible filter with a problem, as at a refused validator, shows every such text and
puts the focus on the first one. The texts are kept apart from the validators' (`errors`), because a validator that passes clears its
own on each change. On a correction the text stays until Apply, Clear or the next edit: it happens in the press on Apply, and the button
must not move. Clear, and new values from the address, drop problems and texts. A filter hidden by `when: false` is not checked.

An untouched filter is never checked: an address with one end keeps working.

### Decisions taken (the owner can change them)

1. Leaving with an unfinished date: stay open and say why (option A of the earlier plan). #1380's silent closing was a first step.
2. One end only is not applied. An open range is a new feature: every app's API would have to accept it.
3. 31/02/2026 typed into a start box: the year 202 is React Aria's; it counts as unfinished, so the user is told and nothing is
   applied. Putting the year back would mean guessing what was typed.

### Alternatives

| Option | Why not |
|---|---|
| Close silently for ranges too | the user believes the filter is on |
| Take a reversed range the other way round | the box would show something else than was typed |
| One checker inside `DateRangePicker` that shows the text | the text moves the button under the pointer; other users of the picker have their own errors |

## Files

- PR 1: `date-picker/index.tsx`, `date-picker/entry.internal.tsx`, `docs/components/schema-form.md` if it describes the picker.
- PR 2: `components/filters/filter-value-editor.tsx`, `server-filter-bar.tsx`, `server-filter.tsx`, `default-resources.ts`,
  `docs/components/master-data-grid.md` (line 119, the optional keys at 192).

No module is added, so the exports maps stay.

## Reuse and custom code

Reused: React Aria's state, the tracker, `datePartToFocus`, `fillDateText`, the bar's drafts and its refusal path, `FieldAriaContext`.
React Aria has no prop for an unfinished date (read in the installed version). Own code, estimated: PR 1 40 lines, PR 2 110. No dependency.

## Changelog

- Added: `DateRangePicker`: `onEntryChange`, `onClear`, `emitOnMount`, the type `DateRangeEntry`. Optional grid texts
  `filter.dateRangeIncomplete`, `filter.dateRangeReversed`.
- Changed: `MasterDataGrid` filters: an unfinished date or range is not applied; the chip's editor stays open and says why, and Apply in the
  panel stops. The same for one end only and for an end before the start. Escape leaves a range chip without applying.
- Changed: `FilterValueEditor`: a range is reported only when it is whole, and `onCommit` fires on a pick, Enter or clear.
- Fixed: a range filter applied a date passed through while typing; a range can be emptied; year 20 in a range was 1920.

## Tests (each fails on the base, unless marked "stays")

- **`date-range-picker-entry.test.tsx`**: half-typed start; one end `complete`, one `empty`; an impossible end, then leaving it, is
  `adjusted` and only on that end; 31/02/2026 typed in order into the start is `incomplete` (pins the finding); emptied end: empty, other
  end kept, `onClear`; without `onClear` it comes back (stays); a pick after a correction; year 20; no report on mount, StrictMode too;
  `emitOnMount` both ways; no "uncontrolled to controlled" warning.
- **`server-filter-date-range-typing.test.tsx`, bar**: whole range typed, closed, applied once; Enter; passed-through year; one end;
  reversed; half typed: open, text, no push, focus on the missing part; both ends emptied removes the filter; one part retyped as it
  was; Escape with a whole range; X and Reset while unfinished; another chip and "+ filter" clicked; applied from outside meanwhile;
  one-ended address opened and closed (stays); app texts; a picked range (stays).
- **`server-filter-date-typing.test.tsx`**: the #1380 tests that expect silent closing now expect the text and the open editor.
- **`server-filter-panel-date.test.tsx`**: Apply blocked for a half-typed date and range while another filter changed; text and focus;
  31/02 corrected in the press on Apply is sent, also with a validator, and the text does not go before; Clear, a changed address and
  `when: false` release it; prefix and `urlState: "none"`.
- Zone and StrictMode tests stay green unchanged.

## Browser check (Chromium, production build, real keys)

Range chip and panel: all rows of the first table; `en` and `tr`; light and dark; 390 px; the calendar opened from a half-typed range;
right click outside (Radix reports it twice, and the second report comes after the correction, so 28/02 is applied: accepted); the top
edge of Apply after 31/02 does not move. Not planned: a screen reader, a real phone, Safari, Firefox.

## Risks

- Medium: an editor that stays open must always be possible to leave: Escape, X, Reset, emptying the box. Each has a test.
- React Aria's partial range is internal; the tests pin what is used.
- An app's test that types half a range and expects the editor to close has to press Escape.
