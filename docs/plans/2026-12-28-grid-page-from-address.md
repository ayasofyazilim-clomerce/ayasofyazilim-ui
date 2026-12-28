# Plan: a default grid opens on the page its address names

2026-12-28. Status: reviewed (pass with conditions, worked in below). Component: `MasterDataGrid` in default mode (no `urlState`).

## What is wrong

Measured on `main` (f37705eb) with a mocked router; "server" means the server page has already sent the rows of the address.

| Opened with | The grid shows | It navigates | Wanted |
|---|---|---|---|
| server, `?skipCount=10` | rows 10–19, "Page 1" | drops `skipCount`, so the server loads page 1 | page 2, no navigation |
| server, `pageSize` 25, `?maxResultCount=25&skipCount=25` | rows 25–49, "Page 1" | drops `skipCount` | page 2, no navigation |
| client rows, `?maxResultCount=20&skipCount=20` (a refresh after choosing 20 rows) | page 1 of 10 rows | drops both | page 2 of 20 rows |
| server, `pageSize` 25, no page in the address | page 1 | adds `maxResultCount=25`, so the server loads twice | see fault 2 |
| the first two with `urlState: { prefix }` | page 2 | nothing | already right |

So a refresh, a shared link and Back from a detail page lose the page. The docs state it ("A deep-linked `skipCount` is removed on mount") and
`master-data-grid-characterization-url.test.tsx` pins it as "today's behaviour".

Cause: `Pagination`'s effect takes the table as the owner of the page on its first run, because `syncedPage` is still empty and that counts as "the
table moved".

## Fault 1: the page (and the chosen page size) on mount

On the effect's first run, when the address names a page or a size, the table follows it, by the same path Back takes today.

- `syncedPage.current === null` no longer counts as a move of the table.
- On the first run the size is read too: `maxResultCount` when it is a whole number from 1 up, else the grid's own. Read with the parser
  `getGridUrlParams` uses, so the grid and the server page agree on odd values (`abc`, `-5`, `15.7`, a `skipCount` inside a page).
- The table moves with one `setPagination`, so `onPaginationChange` is called once with the page of the address, as on Back. An app that fetches from
  that callback needs it: it loaded page 1.
- After the first run nothing changes: the size keeps not following the address.
- `syncedPage` lives with the grid, so a pager that comes back after `loading` or `emptyComponent` does not count as a first run.

Alternatives:

| | A. In `Pagination`'s effect (recommended) | B. In the table's first state |
|---|---|---|
| Change | a few lines where the rule already is | the grid itself reads `useSearchParams` |
| Server-drawn HTML | says "Page 1" until the effect runs; client rows show page 1 for that moment | right at once |
| App that fetches in `onPaginationChange` | is told | is not told: shows page 1's rows as page 2 |
| Static pages | nothing new | grids without a pager must stay out, or they need a Suspense boundary |

## Fault 2: two loads with a `pageSize` other than 10

The key can't just be left out. A server page that calls `getGridUrlParams` without `pageSize`, as the docs tell default grids to, reads 10 and sends 10
rows to a grid of 25. Only the app knows whether its server page knows the size. So it is opt-in:

```tsx
urlState: { omitPageSize: true }                          // the grid
getGridUrlParams(searchParams, { filters, pageSize: 25 }) // the server page
```

The address then leaves `maxResultCount` out while it equals the grid's `pageSize`, as in prefix mode, and names it otherwise, 10 included. The keys stay
un-prefixed, so links keep working. Without the option nothing changes.

Not chosen: a prefix (it renames the keys in shared links); guessing from the number of rows (wrong on a short last page); writing the address with
`history.replaceState` (hides the second load also where it is needed).

## Files

- `components/pagination/pagination.tsx`: the first run; the size that stays out of the address.
- `utils/grid-url-params.ts`: a shared reader for page and size.
- `types`, `utils/url-scope.ts`: `GridUrlState` gains `{ omitPageSize: true }`; it is default mode everywhere else.
- `components/master-data-grid.tsx`: `setPageParams` uses the same size rule; passes it to `Pagination`.
- `docs/components/master-data-grid.md`: "Default mode".

No new dependency, no text, no style.

## Tests

1. The rows of the table above: page shown, navigations (0), `onPaginationChange` (once with the address's page). They fail on `main`.
2. StrictMode: the same, still 0 navigations.
3. Odd values: `skipCount=abc`, `-5`, `15`, `maxResultCount=0`; a page past the end is kept, as in prefix mode.
4. Client rows with `skipCount=20`: page 3's rows, and TanStack's own page reset does not take it back.
5. After mount: next page, page size, filter, Back and toolbar Reset as today (the existing characterization tests stay green, but for the one that pins
   the fault).
6. `omitPageSize`: first load with 25 navigates 0 times; choosing 10 writes 10; back to 25 drops the key. Without it `maxResultCount=25` is written.
7. A pager that is hidden by `loading` and shown again does not move the page.

In Chromium with a small Next.js app: refresh, link and Back; how many times the server page runs; hydration warnings.

## Consumers

- Changed: a default grid opens on the page and page size its address names, and calls `onPaginationChange` once for it. It used to go to page 1.
- Added: `urlState: { omitPageSize: true }`.

Two un-prefixed grids on one page share the keys already (documented as unsupported): both now open on that page.

## Decisions for the reviewer

1. A or B for fault 1.
2. Whether the size from the address should be capped or limited to `pageSizeOptions`. Proposed: no, as in prefix mode; the server page has to guard
   itself in any case.
3. The name and place of the opt-in.

## After the review

An independent review built both alternatives and passed the plan with conditions. A stays. What changed:

1. **StrictMode.** Its second effect run still sees the old table page and wrote it over the address. The pager remembers the page it left and waits
   until the table has moved.
2. **Rows that come later.** TanStack takes the first rows as a change and goes to page 1, in prefix mode too. The grid turns that reset off until it
   has had rows once, and a moment longer, because grouped rows queue a second reset. Fixes prefix grids as well (Fixed).
3. `{ omitPageSize }` must not trigger the warning for an empty prefix; `{ prefix: "" }` still does.
4. Four existing tests pinned the fault and change with it: characterization-url, empty-prefix, search-box, url-scope.
5. Rows the grid pages itself, with an address past the end: the last page on opening, not an empty table. A server's page is kept. This also covers
   tabs and `key` changes, where another default grid takes over the address.
6. Address and table are compared as `getGridUrlParams` reads them, so `skipCount=15` or `-5` causes no navigation.
7. One value, the size the address leaves out, is used by the pager, Reset and the sort.
8. Not done: a layout effect against the moment client rows show page 1. No cap on the size: the docs tell the server page to set one.

After the review of the code:

9. The pager keeps no record of the page it left, so Back during an app's first refetch (with the pager gone) is not undone.
10. A `skipCount` without a size is read in the size the address leaves out, which is what the grid meant when it wrote it. Before, a grid of 25 with 10
    rows chosen came back on another page.
11. The last page for a client grid whose first rows don't reach the address's page holds in prefix mode too. Two prefix grids that are both past
    the end can still overtake each other's correction; one of them then opens empty, as both did before.
