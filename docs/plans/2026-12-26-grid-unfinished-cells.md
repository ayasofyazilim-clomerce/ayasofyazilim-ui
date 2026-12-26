# MasterDataGrid: no save with an unfinished cell

Status: version 2, approved with changes. Step 2 of `2026-12-26-date-picker-entry-state.md` ("Order of work").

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

Version 2, after the review of version 1 (approved with changes; its points are worked in below).

Two more wrong saves the review measured: type 31/02 and press **Cancel**: 150 ms later the row is changed again, with
28 February, because the picker's correction starts a new debounce after the blur; and a Save that does not move the focus
within 150 ms of a keystroke sends the text without it.

### 1. Every editor registers with its row

`useEditing` keeps the mounted editors per row in a ref. An editor can:

| Call | By | What it does |
|---|---|---|
| `check()` | Save | sends what waits; or shows its problem and says that the save must stop |
| `reset()` | Cancel, a value from outside | back to the loaded value: the timer, the error, the entry and the question go, and a date gets a new picker |
| `focus()` | a blocked Save | focuses the control; in a date the first missing part, else the first part |
| `isOpen()` | the row's clean or changed rule | has a problem, or has solved one and not sent the value yet |

- A **problem** is a validation error, or a `DateEntry` that is not finished. Nothing is sent, and no timer runs, while there
  is one. When it ends, the value goes up through the usual debounce, so the picker's own change, which can come a moment later,
  replaces the older value.
- `saveEditingRow` checks all editors of the row. With a problem it returns `false`: no `onRowSave`, no `onDataChange`, the row
  stays as it is, and the first problem **on the page** (not in the registry) gets the focus. Save is not disabled:
  pressing it is how the user learns why.
- The change an editor sent before its problem stays in the row while the editor is on screen; the block is enough. An editor
  that leaves with a problem (paging, a filter, a hidden column, virtual rows) takes its change with it.
- Editors of `customRenderers` are the app's own and are not covered. The docs say so.

### 2. What counts as a validation error

- A cell that shows what was loaded has none, and no change: compared as text, with `null` and `""` equal. Otherwise a cell
  that was loaded empty, typed in and cleared would hold its row.
- A choice of numbers (`enum: [1, 2]`) is compared as text today, so every pick is an error and never sent. The pick is mapped back to
  the schema's option.

### 3. Cell mode: a row with only a problem is a changed row

It gets an entry (`{}`) in the editing rows, so Save, Cancel and the tint appear and `onDirtyChange` reports it. The entry goes
when the row has no change and no open editor, in the same update that sends or drops a value, so the buttons don't flicker. Saving a
row without any change (a corrected day that is the loaded one) closes it without `onRowSave` in cell mode; row mode keeps
calling it with `{}`.

### 4. Dates ask like the form

`incomplete` and `impossible` block every time. `adjusted` blocks once per cell; the next Save, more than 500 ms later, sends what
the cell shows. That rule, the filling of the text and the part to focus move from `DateEntryStore` to
`src/custom/date-picker/entry-check.internal.ts`, which imports only types from the picker, so the grid still loads the picker lazily.
`SchemaForm` does not change.

The error of a date appears on Save only and goes when the date is finished. Validation errors appear while typing, as today.

### 5. Showing an error does not mount the editor anew

Today it does, and the editor loses the focus. The error becomes the last child of the editor's own box, and exists only while there is
one: a tooltip over the box, opened by the box's hover and focus, and the text for screen readers. (A closed tooltip around every editor
took 12 times as long to mount in the review's measurement.) The control gets `aria-invalid` and `aria-describedby`.

### 6. Texts

Four new keys in `MasterDataGridResources`, with English defaults and `{typed}` and `{date}`: `validation.dateIncomplete`,
`validation.dateTimeIncomplete`, `validation.dateImpossible`, `validation.dateAdjusted`. All keys of that type are required on
purpose, so code that builds the whole object has to add them.

### As built

- A number cell also stops the save when it shows a text the browser does not read as a number (a lone `-`, `1e`). The browser gives
  such a text as empty, so in a cell loaded empty nothing changes for React; `onInput` and `validity.badInput` tell.
- Each part of a date is described by the error, not only the first, which React Aria does: a blocked Save can focus another part.
  This holds in `SchemaForm` too.
- With `errorDisplayMode: "both"` the tooltip is below the line of text, as before.
- Drawing 50 rows by 20 editors in Chromium (production build, five runs each): 318 to 404 ms, `main` 358 to 405 ms. Drawing them
  again: 50 to 53 ms, `main` 44 to 51 ms.

After the review of the first build:

- Without `getRowId` a row with only a problem is not marked as changed. The mark makes an app that keeps `onDirtyChange` in state
  draw again, which can mount all cells anew, so nobody could type a date into an empty cell.
- A corrected day whose cell leaves the page before a save is kept: it is a whole date and the cell showed it.
- A `CellRenderer` used on its own, without the new `editing` prop, has no Save that could ask: it reports a corrected day as
  before, and nothing when it leaves with a problem.
- Cancel mounts a number input anew that shows an unreadable text, since setting an empty value leaves the text there.
- The mark goes when new data takes the place of the row's only problem.
- Cancel mounts the picker anew whenever the cell shows another value than the loaded one: a cell that had left the page and come back
  mounts with the changed date. A cell that leaves because the grid's Reset closed its row sends nothing.

## Changelog

- Changed: a row with a red or unfinished cell is not saved: Save shows the problem on the cell.
- Changed: in cell mode a row with only such a cell counts as changed, also for `onDirtyChange`.
- Changed: four new required keys in `MasterDataGridResources`.
- Fixed: a cleared day saved another day; Cancel after a corrected day kept that day for the next save; a choice of numbers could not be
  changed; a text cell loaded as `null`, typed in and cleared, stayed changed; an editor lost the focus when its error appeared.

## Not in this PR

- Emptying a date cell to save "no date". Today the last whole date comes back, which can be one the user only passed through. The
  cell shows it. In the docs under Known limits, with the optional numbers and checked texts that can't be emptied.
- `DateRangePicker`, the grid's date filters, the tanstack-table editor, `customRenderers`.
- `DateEntryForm.handleSubmit` calling `preventDefault()` late: its own small PR.

## Files

`master-data-grid/hooks/use-editing.ts`, `hooks/use-cell-editor.internal.ts` (new), `components/table/cell-renderer.tsx`,
`utils/column-generator.tsx`, `hooks/use-columns.tsx`, `types.ts`, `default-resources.ts`; `date-picker/entry-check.internal.ts`
(new); `schema-form/date-entries.internal.tsx`; `docs/components/master-data-grid.md`. No new dependency, no new public module.

## Tests

`src/test/master-data-grid-unfinished-cells.test.tsx`, in cell and row mode, plain and with memoized rows in StrictMode:

- every row of the table: nothing is sent, the text shows, the first problem has the focus; once finished, the save sends what the
  cell shows, also when the same day is typed again;
- `adjusted`: asked once, sent on the second Save, a quick second click blocked, sent again after a failed save;
- Cancel after a correction, with only a problem, and after a change and a problem;
- an editor that leaves with a problem; `Activity`; a value from outside while a cell is red;
- cell A with a problem while cell B is changed back; no moment without Save when a problem ends; two rows blocked at once;
- a number choice; a cell loaded empty, typed in and cleared; Save without a blur;
- the editor stays the same node, with the focus, in each `errorDisplayMode`; `aria-invalid` and the description;
- `onDirtyChange`; blank texts.

Then Chromium with a production bundle: the table, light and dark, 390 px, the tooltip, a lone `-` in a number cell, and that the grid's
chunk does not hold the picker.

## Risk

Medium: it sits in front of every row save. An app sees more blocked saves only where a cell is red or unfinished. To roll
back, revert the PR; no data or format changes.
