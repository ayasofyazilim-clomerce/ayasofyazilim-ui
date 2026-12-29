# Plan: a server-paged grid does not stay on an empty page past the end

2026-12-29. Status: option A approved and built. Component: `MasterDataGrid`.

## What is wrong

A grid that the server pages shows "Page 6 of 2" (or "Page 2 of 1") and no rows, and stays there.

Measured on `main` (0.25.0) and with the grid's sources of 0.24.0, with a mocked router and a pretend server,
with and without StrictMode (no difference). 10 rows a page; `omitPageSize` with 25.

**Opening an address past the end** (`skipCount=50`, `rowCount` 12):

| Mode | 0.25.0 shows | 0.25.0 navigates / `onPaginationChange` | 0.24.0 |
|---|---|---|---|
| default, `omitPageSize` | 6/2, no rows, also after a refresh | none / `5` | went to page 1 (one replace, no callback) |
| prefix | 6/2, no rows | none / none | same as 0.25.0 |
| `"none"` | no address: page 1 | none / none | same |
| any of the address modes, `emptyComponent` | the empty component and **no pager** | none | same |
| default, `omitPageSize`, no `rowCount` | 0/0 | none / `5` | went to page 1 |

From 6/2, Previous goes to 5/2, still empty; First page works.

**The last row of the last page is deleted** (page 2, `rowCount` 11 → 10):

| Rows | Mode | Shows | Navigates / `onPaginationChange` | 0.24.0 |
|---|---|---|---|---|
| server | all four | 2/1, no rows | none / none | same |
| server, `emptyComponent` | all | the empty component, no pager | none / none | same |
| the grid pages them | all four | 1/1, rows (TanStack's own reset) | replace (address modes) / `0`, twice | same page |

So only the first table's default modes changed in 0.25.0. Deleting the last row was never handled.

In Chromium (the built grid, a router on the browser's history, a server that answers after 300 ms) the default
grid showed 6/2 and, after a delete, 2/1; the prefix grid 2/1 after a delete; with `emptyComponent`, no pager.

## Cause

Nothing compares the page with `rowCount`. On mount `Pagination` takes a server grid's page from the address as
it is (on purpose in 0.25.0), and TanStack resets no page under `manualPagination`.

## Options

**A. Go to the last page when the page is empty and past the end (recommended).** One effect in the grid, when all
of these hold: the server pages; `enablePagination`; not `loading`; `data` is empty; `rowCount` is above 0; and
`pageIndex >= ceil(rowCount / pageSize)`.

- It goes to `ceil(rowCount / pageSize) - 1`, replaces the address (all address modes) and calls
  `onPaginationChange` once. It writes the address itself: with `emptyComponent` or the skeleton there is no pager.
- Empty rows are required so that a stale `rowCount` can't move a page that has rows. Example: Back from a narrow
  filter to page 6 of a wide one, while the old `rowCount` is still passed.
- No loop: the page only ever goes down. A server whose `rowCount` counts rows it doesn't send gets one move to
  the last page, which stays empty.
- StrictMode: remember the move already made (address, page, `rowCount`), so it is reported once. The grid keeps
  that memory until rows show, so the part that moves can't repeat a move by coming back.

**B. Move whenever the page is past the end, rows or not.** Simpler, but a stale `rowCount` moves the user to a
wrong page, and a page that the server does fill is lost. Changes the existing "51/10" test.

**C. Keep the page, repair the way back.** Previous goes to the last page and the pager stays over
`emptyComponent`. The user still lands on an empty table. (Restoring 0.24.0 on open would not cover the delete,
and would lose the last page.)

Recommended: **A**, to the last page rather than page 1: after a delete it is the page before, and it matches what
client rows do on opening.

## Risks of A

| Case | What happens |
|---|---|
| `rowCount` 0 or undefined, or `loading` | nothing moves; so deleting every row on page 2 leaves "Page 2 of 0" |
| `data` `[]` with an old, smaller `rowCount` and no `loading` | could move too early; `loading` is the guard |
| Back | replace, so the empty entry is rewritten, not added again |
| A server that always answers with no rows, with a `rowCount` above 0 | left once, for the last page; no loop |
| An app's server page that clamps a page past the end itself | it sends rows, so the grid stays; the URL and pager keep the asked page |
| Two prefix grids, both past the end | one replace can overtake the other; the effect has to run again when the address changes |
| Default grid opening past the end | `onPaginationChange` is called with the address's page, then with the last page |
| No `rowCount` | unchanged (0/0): the grid can't know the last page |

## Files

- `components/master-data-grid.tsx` and `components/leave-empty-page.internal.tsx`: the effect. A default grid reads the page
  from the address there, as with `emptyComponent` no pager has given it to the table.
- `docs/components/master-data-grid.md`, "Default mode": "A page past the last one is kept" becomes "kept while it
  has rows, or `rowCount` is unknown or 0". Prefix mode says the same.
- `src/test/master-data-grid-page-past-end.test.tsx`: the reproduction, and the same page emptied twice, two prefix
  grids, and a stale `rowCount` with rows.

No new dependency, export, prop, text or style.

## For consumers (Fixed)

A server-paged grid on an empty page past the end now goes to the last page: it replaces the address and calls
`onPaginationChange`, so there is one more load. This includes prefix grids, which always stayed. Apps need
`loading` set while they fetch with a `rowCount` from before.

## Not in this change

Rows that the grid pages itself go to page 1, not the last page, when a row is deleted (TanStack's reset).
