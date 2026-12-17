# Plan: grouping with row selection and search

Date: 2026-12-17. Branch: `feat/master-data-grid-group-selection`, from `main` at `9e4a7682`.
Status: approved 2026-12-17. Decisions: 1A (`rows` and `ids`), 2A (the three options), 3B (a group checkbox, off by
default). Release: the same one as the search box (1269) and server sorting (1271).

## Goal

On a grid with `grouping` and `selection`, an app can save the selection without losing a row, a search shows its
matches, and the counts count rows.

Done when:

1. Tick a row in an open group, fold the group, tick a row in another group: the callback reports both. The same holds
   for a row on another page and a row hidden by a search.
2. A search opens the groups that hold a match. Clearing it brings back the folding the person had.
3. Every count the grid shows counts rows, never group headers.
4. Grids without `grouping` look and behave as today, except that `onSelectionChange` stops losing rows.

## What the code does today

Each line was run as a throwaway test on `9e4a7682`. The list is six rows in three groups: A holds 1, 2, 3; B holds 4, 5;
C holds 6.

| Done in the grid | Today | Should be | Why |
|---|---|---|---|
| 1, 4, 6 selected, only A open, tick 2 | reports `1, 2` | `1, 2, 4, 6` | `onSelectionChange` is filled from `getRowModel()`, the rows on screen |
| Tick 1 in A, fold A, tick 4 in B | reports `4` | `1, 4` | the same |
| No grouping, two rows a page: 1 selected, tick 3 on page two | reports `3` | `1, 3` | the same, so paging loses rows too |
| No grouping, 1, 4, 6 selected, search "echo", tick 5 | reports `5` | `1, 4, 5, 6` | the same, so a search does too |
| Everything folded, "Select all" | reports `1, 4, 6`, though all six are selected | all six | a group header's `original` is its first row, and headers count as selected rows |
| Everything open, "Select all" | reports `1, 1, 2, 3, 4, 4, 5, 6, 6` | all six, once | the same |
| "Select all", then untick 6 | the footer's "5 of 6 selected" disappears | it stays | the header ids are in the selection: 8 ids against 6 rows |
| Search "echo", everything folded | draws `B (1)` and not the row | B open, with the row | nothing opens a group |
| Everything open, search, fold B, clear the search | A and C are folded too | only what the person folded | TanStack turns "all open" into a list of the rows it can see |
| The total, all folded / A open / all open | `3 of 6` / `6` / `9 of 6` | `6` | `getRowCount()` counts drawn lines, headers included |
| No grouping, row 1 ticked and locked (`rowSelectable`), "Select all" on, then off | reports nothing | `1` | TanStack clears rows it would not let anyone tick |

A group without a match already disappears during a search: the rows are filtered before they are grouped.

## Approach

```mermaid
flowchart LR
  T["A tick"] --> S["Selection<br/>a set of row ids"]
  S --> I["ids<br/>every selected id"]
  S --> R["rows<br/>every selected row<br/>the grid holds"]
  I --> C["onSelectionChange(rows, ids)"]
  R --> C
```

1. **Report everything selected.** `rows` comes from the core row model, as tree grids already do, so folding, paging
   and a search no longer cut it. A new second argument, `ids`, holds every selected id, including those whose row the
   grid does not have: on a server-paged list, the rows of other pages (decision 1).
2. **Keep group headers out of the selection.** With grouping on, `enableRowSelection` refuses a header. TanStack then
   skips headers in "Select all" and still takes the rows of a folded group. The "Select all" box stays usable while
   everything is folded.
3. **Keep a locked tick.** "Select all" off does not clear a row that `rowSelectable` locks.
4. **Open groups during a search.** While the search has text, every group left has a match, so each is drawn open. The
   person can fold one, and that lasts until the text changes. The folding from before the search is never written to,
   so it returns when the text is cleared. This holds for the local search and for a server one (`searchBox: true`).
5. **Count rows.** A nested group's header counts its rows, not its sub-groups. The total uses the filtered rows when the grid groups them, and `rowCount` still wins. The footer's
   "n of m selected" shows whenever a row is selected.
6. **The options a checklist screen needs** (decision 2).
7. **A checkbox in the group header** (decision 3).

Settled without a question:

- **Groups without a match stay hidden** during a search, as today. "0 of n" would need a second pass over the rows and
  a new text. An app that wants "5 of 7" in the header draws it from its own data, through `groupFallbackRenderer`.
- **"Select all" during a search** changes only the rows that match. The others keep their state.
- **`rows` comes in data order**, not in the order on screen. Tree grids already do this.

## OSS used

| What | From |
|---|---|
| The selection as a set of ids, kept across folding, paging and filtering | `RowSelectionState`, `@tanstack/table-core` 8.21.3, `src/features/RowSelection.ts` |
| Keeping headers out: `enableRowSelection` as a function | the same file, line 512. Checked with nested groups too. |
| Every loaded row, whatever is drawn | `getCoreRowModel().flatRows` |
| Setting the open groups for a render: `table.setOptions` | `@tanstack/react-table` 8.21.3, `src/index.tsx` line 78, the call `useReactTable` itself makes |

Looked at and not used:

- `getIsRowExpanded`: `getExpandedRowModel` returns early when nothing is open, before it asks (checked in the source).
- `expanded: true` during a search: it would also open every detail row of `expansion.renderContent`, and a folded group
  could not be opened again.
- `getGroupedSelectedRowModel`: filtered rows only, so a search would still lose ids.

## Custom code

Sizes are estimates.

| Piece | Size | Why TanStack does not do it |
|---|---|---|
| `ids`, and rows from the core model | 10 lines | The callback is ours |
| Keep a locked tick | 8 lines | TanStack deletes without asking `getCanSelect` |
| `utils/group-expansion.ts`: open groups during a search, remember folds until the text changes | 40 lines | It has no link between a filter and the open groups |
| The counts | 8 lines | `getRowCount` counts lines, which is right for paging |
| The three options (decision 2) | 25 lines | Options of our grid |
| The group checkbox (decision 3) | 45 lines | We draw the header; TanStack gives its state and its toggle |

## Files

- Change: `utils/tree-rows.ts` (its two selection helpers move), `utils/translation-utils.ts`,
  `components/master-data-grid.tsx`, `components/row-count-summary.tsx`, `components/pagination/pagination.tsx`,
  `components/toolbar/toolbar.tsx`, `hooks/use-columns.tsx`, `types.ts`, `docs/components/master-data-grid.md`.
- Add: `utils/group-expansion.ts`, `utils/row-selection.ts`, `components/table/select-rows-checkbox.tsx`,
  `src/test/master-data-grid-group-selection.test.tsx`.
- For the group checkbox: `components/table/table-body-renderer.tsx`, `default-resources.ts`.

## Risks

| Risk | Likelihood | Handling |
|---|---|---|
| An app relies on getting only the rows on screen | Low | It is the bug. Changelog entry under Fixed, with the old and the new behaviour. |
| `ids` holds the id of a row that was deleted since | Medium | Documented: `ids` is what was ticked, `rows` is what the grid holds. |
| Without `getRowId` an id is a position | Medium on server-paged lists | Already documented for sorting; repeated at `ids`. |
| The total changes on grouped grids in use | Certain | `9 of 6` becomes `6`. Changelog. |
| A client-paged grid with groups still counts headers as lines of a page | Certain, as today | Not changed: opening a group can add a page. |

Rollback: the PR is one merge commit, and no option is removed.

## Verification

- A test for each line of the table above, each failing on `main`, plus nested groups, the controlled selection, a server
  search, and groups next to detail rows.
- The existing grid tests. Two kinds of line change: an assertion on `onSelectionChange` gets the ids too, and the pinned
  markup's total goes from `7 of 4` to `4`.
- lint, type-check, test, build, gitleaks.
- A real Next.js page in Chromium, light and dark, with the default texts and with texts passed in.
- An independent verifier on the final head.
- Not checked: screen readers, other browsers, the apps' own screens.

## Decisions

### 1. How does the app get the full selection?

| | Option | Cost |
|---|---|---|
| **A (recommended, chosen)** | `onSelectionChange(rows, ids)`: `ids` is a second argument | 10 lines. Existing callbacks keep working. |
| B | A separate `onSelectedIdsChange(ids)` | 15 lines, and two callbacks for one event |
| C | Only complete `rows`, no ids | 3 lines. A server-paged list still loses the rows of other pages. |

### 2. Include the options a checklist screen needs?

A screen that filters and opens groups with its own buttons needs three things the grid cannot do yet:

- `grouping.onExpandedChange`: together with it, `grouping.expanded` is live instead of read once, for an "Open all" button. Alone it only listens, like `onSelectionChange`.
- `selection.selectAll: false` hides the "Select all" box.
- `enableRowCount: false` hides the total.

| | Option | Cost |
|---|---|---|
| **A (recommended, chosen)** | Include them | 25 lines, all off by default |
| B | Only the three faults | The checklist screen needs another release, or is built without the grid |

### 3. Add a checkbox to the group header?

There is none today, so nothing in the grid ticks a whole group except "Select all".

| | Option | Cost |
|---|---|---|
| A (recommended) | Leave it out | Nothing. No screen asks for it yet, and it can be added later without breaking anything. |
| **B (chosen)** | Add it, off by default (`selection.groupCheckbox`) | 45 lines, a new text to translate. It ticks only the rows of its group that are in the list at that moment. |
