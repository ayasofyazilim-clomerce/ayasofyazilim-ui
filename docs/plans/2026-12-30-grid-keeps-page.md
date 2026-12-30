# MasterDataGrid: keep the page when its rows come again

2026-12-30. Based on 0.26.0.

## Goal

A grid that pages its own rows (no `rowCount`):

- The same rows in a new array keep the page.
- One row edited, added or removed keeps the page too, or goes to the last page when there are fewer.
- Another filter, search, sort or grouping goes to page 1, as before.

No change for grids paged by a server (`manualPagination`, or a `rowCount` that stays set), for the first rows, or for
the empty page past the end.

## Cause

TanStack table-core 8.21.3 calls `_autoResetPageIndex` whenever `data`, `columnFilters`, `globalFilter`, `sorting` or
`grouping` is a new value, and resets unless `manualPagination`. It can't tell the same rows from other rows. In a
server page that reads the address and sends all rows, "Next" writes `skipCount`, the page renders again, the same rows
come as a new array, and the grid goes back to page 1: page 2 can't be reached.

## Options

| | What the user sees | For apps | Risk |
|---|---|---|---|
| **A. Keep the page when the rows are the same but for one (chosen)** | Page stays after paging, refresh, or one edit. Quite other rows: page 1 | Nothing to do | low: fewer jumps than before. Several rows added or removed at once still go to page 1 |
| B. Always keep the page on new rows; page 1 only on the grid's own changes | Page also stays after a bulk delete | An app with its own filter outside the grid must ask for page 1 through a new prop | medium |
| C. A new prop that turns the jump off | Nothing until set | Every list must set it | low, but the fault stays the default |

A later prop to force "keep" or "page 1" can be added without a break.

## Approach

`autoResetPageIndex` is always off (switching it per render is not safe: row models are computed lazily). The grid
decides in an internal module, `keep-page.internal.tsx`, rendered next to the pager. What it remembers lives in the
grid, as the pager is not drawn during the skeleton. In order:

1. **The grid's own sorting, filters, search or grouping changed:** page 1. Each counts only when its row model runs in
   the grid: not sorting with `serverSorting` or `manualSorting`, not filters with `manualFiltering`. There the new
   rows decide.
2. **New rows together with a new page in the address:** the address's page, limited to the last page. "New" means the
   page or page size the address names differs from the one at the last commit in which the grid had rows, so a skeleton
   in between still counts, and an address that moved while rows were shown does not. A default grid's pager makes that
   move itself. `urlState: "none"` reads no address.
3. **New rows that are not nearly the same:** page 1. "Nearly the same": the two lists are equal, in order, after
   leaving out at most one row from each. Rows are compared by `getRowId`; without one, or with one that returns the
   index, by value, with React elements compared by reference.
4. **A page past the last one:** the last page.

The first rows are no change. A move is recorded before it is made, so StrictMode does not repeat it, and moves are
made before the browser paints. A default grid that follows the address may show the old page for one frame.

Rows cleared while the grid is not `loading` go to page 1 when a new array arrives, as before.

`onPaginationChange` is called when the page moves, no longer for page 1 to page 1. A default grid's Reset now reports
its move itself; before, TanStack's reset did.

## Cost

The comparison without ids, measured with 20 equal fields per row (the slowest case): 100 rows 1 to 5 ms, 1,000 rows
4 to 9 ms, 10,000 rows 36 to 107 ms. It runs only on new rows and not on page 1.

## Workarounds in older versions

A stable array (`useMemo`) in a client component, or paging on the server with `rowCount`.

## Risks

- A grid without `getRowId` whose rows hold functions or class instances made anew each time counts as other rows.
- An outside filter whose result differs by one row or less keeps the page.
- An outside link that changes a filter and also names another page is followed.
- Roll back: stay on the version before.
