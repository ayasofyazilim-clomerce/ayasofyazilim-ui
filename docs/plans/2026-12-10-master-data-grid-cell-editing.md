# MasterDataGrid: cell editing with checkboxes

- **Status:** approved on 2026-12-10, with G1 = a (`mode: "cell"`) and G2 = a (`editing.booleanEditor`).
- **Branch:** `feat/master-data-grid-inline-edit`, from `main` `11f13c6f` (0.7.0).

## 1. Goal

Let a consumer edit a matrix of booleans in `MasterDataGrid`, for example roles × permissions:

- rows are roles, and there is one boolean column per permission;
- every box can be ticked at once, with no Edit click per row;
- each changed row saves on its own;
- unsaved rows are marked;
- some columns can only be unticked: a retired permission that a role still holds.

Acceptance criteria:

1. With `editing.mode: "cell"`, every editable cell shows its editor at once. There is no Edit button.
2. The first change starts the row's edit, without remounting the cell. The focused checkbox keeps focus, with `memoizeRows` on and off.
3. A changed row shows Save and Cancel, carries `data-dirty`, and is tinted with a theme token. An unchanged row shows neither.
4. Changing a value back to the original clears it. When no change is left, the row is clean again.
5. `editing.isColumnEditable(columnId, row)` is honoured in both modes, with the row as loaded, not as edited.
6. `editing.booleanEditor: "checkbox"` edits booleans with a checkbox instead of a switch. A boolean cell that can't be edited then shows a disabled checkbox rather than "Yes" or "No".
7. Save is disabled while `onRowSave` runs. A rejection or a `false` result keeps the row's changes.
8. `editing.onDirtyChange(rowIds)` reports the changed rows, so the app can block navigation.
9. `editing.cellLabel(columnLabel, row)` names each editor, so screen readers and tests can tell the rows apart.
10. Without `mode: "cell"`, the markup is unchanged: `master-data-grid-unchanged-markup.test.tsx` passes untouched.

## 2. Context

- `CellEditConfig` (`src/custom/master-data-grid/types.ts:83`) already types `mode?: "cell" | "row"` and `isColumnEditable`, but no code reads either.
  - The edit-actions column is added only for `mode === "row"` (`hooks/use-columns.tsx:646`).
  - A grid with `mode: "cell"` today therefore edits nothing.
- A cell is editable when its row has an entry in `editingRows` (`utils/column-generator.tsx:143`, `:161`). `updateCellValue` (`hooks/use-editing.ts:96`) already creates the entry on the first change.
- `mergeColumns` (`utils/column-generator.tsx:222`) shows the schema cell while a row is being edited, and the custom `cell` otherwise.
- Booleans are edited with `Switch` (`components/table/cell-renderer.tsx:215`) and shown as Yes or No (`:391`).
- `saveEditingRow` clears the row's changes once `onRowSave` resolves (`hooks/use-editing.ts:68`). A rejected save leaves an unhandled rejection in the button's click handler.
- Memoized rows re-render when the row's entry in `editingRows` changes (`docs/components/master-data-grid.md`, "Memoized rows").
- A spike proved the matrix with custom columns: a checkbox `cell`, a pinned first column, `rowClassName` from a ref, and a `header` function with `extendHeader: false`. 6 of 6 tests passed with `memoizeRows` on and off. This plan puts the same behaviour into the grid's own edit path, so apps don't each rebuild it.

## 3. Approach

1. **`mode: "cell"` gets its meaning.**
   - A cell is editable when the row is editable (`isRowEditable`) and the column is too (`isColumnEditable` with `row.original`). In this mode the flag never depends on `editingRows`, so nothing remounts on the first change.
   - `mergeColumns` keeps the schema cell for editable columns in this mode.
2. **Changes that cancel out.** `updateCellValue` gets the cell's original value. A value equal to it (`Object.is`) drops the key, and a row with no keys left drops its entry. This applies in both modes. In row mode an emptied entry is kept while the row is open, so Save and Cancel stay.
3. **The edit-actions column in cell mode.**
   - A dirty row shows Save and Cancel. A clean row shows nothing.
   - Save is a small component with its own `saving` state: it is disabled while the promise runs, catches a rejection, and keeps the changes on a rejection or `false`.
   - `onRowSave` widens to `void | boolean | Promise<void | boolean>`, which is additive.
4. **Dirty rows.**
   - In cell mode only, `GridRow` adds `data-dirty` and `bg-warning/10` to a row with an entry. The windowed and virtual bodies pass it through.
   - `onDirtyChange` runs from an effect on `tableState.editingRows`, through a ref, with the sorted ids. It runs only when the set changes.
5. **The checkbox editor.**
   - `editing.booleanEditor?: "switch" | "checkbox"`, default `"switch"`, applies to every boolean cell of the grid.
   - It uses `components/checkbox`, the one the selection column uses.
   - A checkbox cell that can't be edited renders `<Checkbox disabled checked={value} />`.
6. **Names.** `editing.cellLabel?: (columnLabel, row) => string` sets each editor's `aria-label`; the default is the column label, as today. Like `rowLabel`, it must be stable.
7. **`isColumnEditable` in row mode.** An open row shows the display renderer for a column that returns `false`. It is typed but was ignored, so this is a behaviour change: a **Changed** entry in the changelog. No app in the two consuming repositories passes it today.
8. **Docs.** `docs/components/master-data-grid.md` gets a "Cell editing" section, with the roles × permissions example: a schema with one boolean per permission, a `columns` header function that greys a retired permission, and `pinning.left` for the role column.

Header styling (a greyed column) and the pinned first column use what the grid already ships, so nothing is added for them.

## 4. OSS used

| What | From |
| --- | --- |
| Table model, cells, row ids, pinning | `@tanstack/react-table`, already the grid's engine |
| Checkbox | `components/checkbox` (Radix Checkbox), already used by the selection column |
| Dirty tint | the theme token `--color-warning` (`src/styles/globals.css:133`) |

No new dependency.

## 5. Custom code

| Piece | Size | Why no existing option fits |
| --- | --- | --- |
| Cell mode: editable flag, merge rule, edit-actions | ~90 lines | The grid has row editing only. TanStack Table has no editing. |
| Changes that cancel out, the save signal, saving state | ~40 lines | `use-editing.ts` keeps every change and drops changes on any resolve. |
| Dirty marker and `onDirtyChange` | ~30 lines | Apps can't see the grid's edit state today. |
| Checkbox editor, disabled display, `cellLabel` | ~40 lines | The cell renderer offers only `Switch` for booleans. |
| Tests | ~350 lines | One test file, `master-data-grid-cell-editing.test.tsx`, run with `memoizeRows` on and off. |

The custom-column route from the spike stays possible for apps. This plan doesn't remove it.

## 6. Files

- Change:
  - `src/custom/master-data-grid/types.ts`
  - `hooks/use-editing.ts`, `hooks/use-columns.tsx`
  - `utils/column-generator.tsx`
  - `components/table/cell-renderer.tsx`, `grid-row.tsx`, `windowed-body.tsx`, `virtual-body.tsx`, `table-body-renderer.tsx`
  - `components/master-data-grid.tsx`
  - `docs/components/master-data-grid.md`
  - `CHANGELOG.md` (Unreleased)
- Add: `src/test/master-data-grid-cell-editing.test.tsx`.
- No new module, so `pnpm exports` doesn't change.

## 7. Risks

| Risk | Likelihood | Handling |
| --- | --- | --- |
| A cell remounts on the first change and focus jumps. | Medium | The editable flag doesn't read `editingRows` in cell mode. A focus test covers both memo modes. |
| Memoized rows miss the dirty tint. | Low | The row's entry is already in the memo comparison. A test ticks a box and checks `data-dirty` with `memoizeRows: true`. |
| An app that passes `isColumnEditable` sees cells turn read-only in row mode. | Low | None in the two consuming repositories. Changelog **Changed** entry. |
| Changes that cancel out alter row mode. | Low | The open row stays open, and only the key is dropped. A row-mode test checks that Save and Cancel stay. |
| After Save, the box flips back until the app's data refreshes. | Medium | With `onDataChange` the grid writes the change into the data. A test covers it, and the docs tell apps to keep rows in state. |

Rollback: revert the PR. The options are opt-in, apart from `isColumnEditable` in row mode.

## 8. Verification

- `pnpm lint`, `pnpm type-check`, `pnpm test`, `pnpm build`, gitleaks.
- The new tests:
  - no Edit button in cell mode;
  - ticking keeps focus and the same node;
  - `data-dirty` and Save appear only on that row;
  - ticking twice clears the row;
  - Save sends only the changed keys;
  - `false` and a rejection keep the changes;
  - Save is disabled while it runs;
  - Cancel restores the values;
  - `isColumnEditable` for a box ticked at first (untick, tick again) and unticked at first (disabled);
  - `isRowEditable: false` shows disabled boxes;
  - `onDirtyChange` gets the ids;
  - `cellLabel` names the boxes, and the default name is the column label;
  - a text cell in cell mode;
  - row mode with `isColumnEditable`.

  Each runs with `memoizeRows` false and true.
- The unchanged-markup test passes as it is.
- Light and dark: a consuming app's matrix page, checked when the release is bumped there. This repository has no visual test runner.
- Not covered: a windowed body with more rows than fit on screen. The tint is passed through, and a test renders the windowed body with ten rows.

## 9. Decisions

| # | Question | Options (recommended first) | Cost |
| --- | --- | --- | --- |
| G1 | The mode's name | a. Give the typed but unused `"cell"` this meaning. b. Add `"inline"` and remove `"cell"`, a **Changed** type. | a: nothing breaks. b: apps passing `"cell"` get a type error. |
| G2 | How the checkbox is chosen | a. One grid option, `editing.booleanEditor`. b. Per column, through `columns[].meta`. | a: ~5 lines. b: ~25 lines, plus passing the column config into the schema cell. |
