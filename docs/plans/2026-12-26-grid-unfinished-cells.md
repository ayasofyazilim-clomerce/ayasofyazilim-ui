# MasterDataGrid: no save with an unfinished cell

Status: plan, not reviewed yet. Step 2 of `2026-12-26-date-picker-entry-state.md` ("Order of work").

## Goal

A row is never saved with a value that its cells do not show. While a cell is unfinished or wrong, Save says so on the
cell and sends nothing.

## What happens today (`c57f38fd`)

Measured in jsdom with the whole grid and real key events, in cell and row mode alike. The row starts at 31 December
2026, 10:30 UTC, and 12; the name is changed too, so that there is something to save.

| The user | The cells show | Save sends |
|---|---|---|
| clears the day, four Backspaces (they run on into the month) | `01/dd/2026` | `due: 2026-12-03` (the first Backspace made 31 a 3) |
| retypes the month as 10, then the same | `01/dd/2026` | `due: 2026-10-03` |
| types month 1, then clears the year | `01/31/yyyy` | `due: 0002-01-31` |
| types month 2 | `02/28/2026` after leaving | no date at all: the correction comes 150 ms after the save |
| clears the minutes | `––:––` | `at` with 3 minutes |
| clears a number | an empty, red cell | `n: 1`, also without a word |
| empties the whole date | the last whole date again, `12/03/2026` | that date: what the cell shows |

So it is not only dates: every editor that validates keeps its last valid value in the row and the row saves it.

## Approach

### 1. An open problem blocks the row's save

`useEditing` holds a set of **cell editors** in a ref: `{ rowId, columnId, problem }`, one per mounted `CellRenderer`
whose cell can be edited. A problem is a validation error the cell shows, or a `DateEntry` that is not finished.

- `saveEditingRow` asks the row's editors first. With a problem it returns `false`: no `onRowSave`, no `onDataChange`, the
  changes stay, the row stays open. The first cell with a problem gets the focus.
- Save is not disabled: pressing it is how the user learns why.
- Only editors on screen count. One that unmounts (paging, a filter, a hidden column, virtual rows) leaves the set.
- Values that were loaded invalid and not touched do not block: a cell validates only what the user changes, as today.
- Editors of `customRenderers` are the app's own and are not covered; the docs say so.

### 2. A problem takes back the change the cell already sent

While a cell has a problem its key is dropped from the row's changes, as if the value were the loaded one, and a waiting
debounce is cancelled. Otherwise an editor that unmounts would leave `2026-12-03` behind for the next save. When the
problem ends the cell sends its value again, also when it is the one from before (the picker reports no change then).

The cell must not take its own taking back for a value from outside, which would mount a new picker and lose the typing:
it goes by `sentValueRef`, so that is set to the loaded value first (`onUpdate` already knows it as `original`).

### 3. Cell mode: a row with only a problem is a changed row

Today such a row looks clean and has no Save or Cancel. It gets an entry (`{}`) in the editing rows while a problem is
open, so both buttons and the tint appear and `onDirtyChange` reports it: the user has typing that is not saved. The
entry goes when the problem ends with no change left. Saving a row without any change (a corrected day that is the
loaded one) closes it without `onRowSave` in cell mode; row mode keeps calling it with `{}`, as today.

Cancel, and any other end of the editing, must reset a cell that has a problem although its value never changed: when
`isEditing` ends and there is a problem, the cell takes the loaded value, drops the error and mounts a new picker.

### 4. Dates ask like the form

| Entry | Save |
|---|---|
| `incomplete`, `impossible` | blocked every time |
| `adjusted` | blocked once; the next Save, more than 500 ms later, sends what the cell shows |

The rule and the choice of text are in `DateEntryStore`, tied to RJSF's error schema. The part without RJSF moves to
`src/custom/date-picker/entry-check.internal.ts` (what is unfinished, asked or answered, the 500 ms, the first text that
is not blank), and both use it. No behaviour of `SchemaForm` changes; its 73 tests stay as they are.

The error appears on Save only, so nothing moves under the pointer, and goes when the date is finished. Validation errors
appear while typing, as today.

### 5. Showing an error must not mount the editor anew

`ErrorWrapper` returns another tree with and without an error. That mounts the editor again: a number cell loses the
focus (a known limit in the docs), and a date cell would lose its half-typed date. The wrapper of an editor that can show
an error gets one tree for both, with the tooltip closed while there is no error. The markup of a grid that is not edited does
not change (`master-data-grid-unchanged-markup.test.tsx`). The tooltip is hover and focus only, so the message is also linked
with `aria-describedby`, with `aria-invalid` on the control: through `FieldAriaContext` for the picker, as in `SchemaForm`.

### 6. Texts

Four new keys in `MasterDataGridResources`, with English defaults: `validation.dateIncomplete`,
`validation.dateTimeIncomplete`, `validation.dateImpossible`, `validation.dateAdjusted`, with `{typed}` and `{date}` as in
`SchemaForm`. The grid's text for `incomplete` does not offer "or clear it": a date cell can't be emptied (see "Not in this
PR"). All keys of that type are required on purpose, so code that builds the whole object has to add them.

### 7. A leftover of #1375

`DateEntryForm.handleSubmit` asks the store before anything has called `preventDefault()`. If an app's label function throws, the
browser posts the form itself. Call `preventDefault()` first, for the form's own submit; RJSF does it anyway.

## Trade-offs for the reviewer

1. **All validation errors, or dates only?** Proposed: all. The fault and the block are the same, and a red cell that saves
   its old value is no better than a half-typed date. Cost: rows that saved with a red cell stop saving.
2. **Taking the change back (2)** or only blocking? Blocking alone covers editors on screen. Taking back is for those that
   leave the screen, and it costs the re-send and the `sentValueRef` care.
3. **Marking a row with only a problem as changed (3)**, which `onDirtyChange` then reports, or leaving it clean and without buttons.
4. **One tree in `ErrorWrapper` (5)**: a closed Radix tooltip per editable text, number, choice, switch and date cell. In cell mode
   on a large grid that is many. Alternative: the stable tree for date cells only, and the known limit stays for the others.

## Not in this PR

- Emptying a date cell to save "no date". Today the last whole date comes back; it still will.
- `DateRangePicker`, the grid's date filters, the tanstack-table editor.
- `customRenderers` editors telling the grid about a problem.

## Files

`master-data-grid/hooks/use-editing.ts`, `components/table/cell-renderer.tsx`, `utils/column-generator.tsx`, `hooks/use-columns.tsx`,
`types.ts`, `default-resources.ts`; `date-picker/entry-check.internal.ts` (new); `schema-form/date-entries.internal.tsx`;
`docs/components/master-data-grid.md` ("Cell editing": Saving, Known limits). No new dependency, no new public module.

## Tests

`src/test/master-data-grid-unfinished-cells.test.tsx`, in cell and row mode, each failing without the change:

- every row of the table above: nothing is sent, the text shows, the first problem has the focus; once finished, the save sends
  what the cell shows, also when the same month is typed again;
- `adjusted`: asked once, sent on the second Save, a quick second click blocked;
- Cancel with only a problem; Cancel after a change and a problem; the same cell edited again after either;
- an editor that unmounts with a problem (a hidden column, another page): the row is not blocked and sends no leftover;
- another row still saves; a row loaded with an invalid value still saves;
- `onDirtyChange`; `memoizeRows`; StrictMode; no `getRowId`; a sub-row; without `onRowSave`;
- the editor stays the same node, with the focus, when its error comes and goes;
- blank and missing texts; `aria-invalid` and the description;
- a label function that throws does not post the form (7).

Then Chromium with the production bundle: the table, light and dark, 390 px, the tooltip, and the time to draw an editable
grid of 50 rows by 20 columns before and after (5).

## Risk

Medium: it sits in front of every row save. An app sees more blocked saves only where a cell is red or unfinished. To roll
back, revert the PR; no data or format changes.
