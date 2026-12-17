# Plan: sorting on the server through the address (`serverSorting`)

Date: 2026-12-17. Branch: `feat/master-data-grid-url-sorting`, on top of `feat/master-data-grid-search-box` (PR 1269).
Status: approved 2026-12-17. Decisions: 1A (`sorting=name asc`), 2B (a `defaultSort` option), 3A (fix Reset for
`manualSorting` too).

## Goal

With `serverSorting: true`, picking a sort in a column's menu writes it to the address, so the server page can sort the
whole list. Today it reorders only the rows already loaded. A grid without the flag behaves as today.

Done when, with the flag on:

1. A sort change makes **one navigation**, and lands on page one.
2. Back, Forward and a shared link show the right sort, and the arrow in the header matches the address.
3. The grid does not sort the loaded rows a second time.
4. It works in all three `urlState` modes, and a quick sort next to a filter, a search or a page change loses neither.
5. `getGridUrlParams` gives the server page the sort.
6. The library knows no backend: the app turns the sort into its API's own text.

## What the code showed

Checked against `914014b1`; the first and third were also run as a throwaway test.

| Finding | Where | What it means here |
|---|---|---|
| On page 3, "Sort ascending" reorders the loaded rows. No navigation, no page move. | `master-data-grid.tsx` `onSortingChange` | The problem to fix. |
| With `manualSorting`, TanStack skips its own sort. | `table-core` 8.21.3, `RowSorting.ts`, `getSortedRowModel` | No code of ours for "do not sort twice". |
| The toolbar's Reset clears the arrow but never calls `onSortingChange`. | `use-table-state-reducer.ts` `resetToDefaults` | An app that sorts on the server keeps the old order with no arrow. A bug today for `manualSorting` grids (decision 3). |
| Reset is offered only when the sort differs from the one at mount. | `toolbar.tsx` `hasTableChanges` | A link that opens sorted would offer no Reset. Compare with the default sort, or none, in every grid. |
| In default mode the side panel's Clear removes every key but `maxResultCount`. | `server-filter.tsx` | It would drop the sort too, while the chip bar's "Reset filters" keeps it. With the flag, Clear keeps `sorting`. |
| The column menu sorts one column. `enableMultiSort` is declared but never used. | `header-cell.tsx`, `types.ts` | One sort is all a user can make today. |
| There is no default-sort option. | `use-table-state-reducer.ts` | See decision 2. |
| A default grid does not call `useSearchParams` itself. | `PrefixedMasterDataGrid` | Only a grid that opts in may start to: on a static page it needs a `<Suspense>` boundary. |

## Approach

```mermaid
flowchart LR
  M["Column menu<br/>Sort ascending"] --> G["Grid"]
  G -->|"none mode"| C["onSortingChange<br/>+ page one"]
  G -->|"URL modes"| W["Shared memory of<br/>writes in flight (PR 1269)"]
  F["Chips, Search box, pager"] --> W
  W -->|"one navigation"| A["?sorting=name+asc"]
  A -->|"read back"| H["Arrow in the header"]
  A --> P["Server page:<br/>getGridUrlParams"] --> API["App maps it<br/>to its API"]
```

### 1. The address owns the sort

The grid keeps no second copy in the URL modes. It reads the sort from the address on every render, through the shared
memory, so it shows the new sort at once and follows Back with no syncing effect. Prefix mode already does this for its
page.

- `PrefixedMasterDataGrid`, the wrapper that reads the address, is also used for a default grid with `serverSorting`.
  Other default grids still call no `useSearchParams`.
- In `"none"` mode the sort stays in table state.

### 2. Writing a sort

| Mode | Address key | Page one |
|---|---|---|
| default | `sorting` | drops `skipCount` and moves the table, as a filter does (`goToFirstPage`) |
| `{ prefix: "a" }` | `a.sorting` | drops `a.skipCount` |
| `"none"` | none | `goToPage`, reported through `onPaginationChange` |

- It is a **push**, like a chip, so Back returns to the sort before it.
- `onSortingChange` still runs for a change the user makes, not for Back, as the filter and page callbacks do.
- Picking the sort that is already applied does nothing.
- Filter changes and "Reset filters" keep the sort. They already leave foreign keys alone. The side panel's Clear in
  default mode is the one exception, and learns to keep it.
- The value is `<column id> asc` or `<column id> desc`. Reading takes the last word as the direction, so an id may hold
  spaces. With no direction it means `asc`.

### 3. Reset

With the flag, the toolbar's Reset removes the sort from the address and restores the first page and the page size in the
same query, so it is one navigation. It reports the default sort, or `[]`, through `onSortingChange`. It is offered
whenever the sort is not the default, also on a link that opened sorted.

### 4. The default sort

`serverSorting: { defaultSort: { id: "createdAt", desc: true } }` is what a list shows when its address names no sort.
It works like the grid's own `pageSize`: it stays out of the address, picking it removes the key, and the server page
passes the same value to `getGridUrlParams(searchParams, { defaultSort })`. With `serverSorting: true` no key means the
API's own order and no arrow.

### 5. The server page

`getGridUrlParams` also returns `sorting?: { id: string; desc: boolean }` (TanStack's `ColumnSort`). The docs show the app's side, with a list of
allowed columns because anyone can type an address:

```ts
const { query, skipCount, maxResultCount, sorting } = getGridUrlParams(await searchParams, { filters, defaultSort });
const SORT_FIELDS: Record<string, string> = { name: "Name", createdAt: "CreationTime" };
const field = sorting && SORT_FIELDS[sorting.id];
const rows = await api.list({
  ...query,
  skipCount,
  maxResultCount,
  sorting: field && `${field} ${sorting.desc ? "desc" : "asc"}`,
});
```

## OSS used

- **TanStack Table 8.21.3:** `manualSorting` (skips the client sort), `state.sorting` with `onSortingChange`
  (controlled sort), `column.toggleSorting`. All in `table-core/src/features/RowSorting.ts`.
- **Next.js 16.4.6:** `useSearchParams`, `usePathname` and the router, through the grid's existing hooks.
- No new dependency.

## Custom code (needs approval)

| Piece | Size | Why not a library |
|---|---|---|
| `utils/server-sorting.ts`: read and write the sort in a query | about 40 lines | TanStack leaves the address to the app. `nuqs` does this, but it is a new dependency that would write next to our shared memory, and two writers is the bug PR 1269 removed. |
| Grid wiring: the wrapper, the write, Reset | about 60 lines | Our own `urlState` modes. |
| Toolbar, side panel, types, `getGridUrlParams` | about 30 lines | Same. |

## Files

- **Add:** `src/custom/master-data-grid/utils/server-sorting.ts`, `src/test/master-data-grid-server-sorting.test.tsx`.
- **Change:** `components/master-data-grid.tsx`, `components/toolbar/toolbar.tsx`,
  `components/filters/server-filter.tsx`, `utils/grid-url-params.ts`, `types.ts`,
  `docs/components/master-data-grid.md`, and `package.json` (`pnpm exports`).
- **Delete:** none. `CHANGELOG.md` waits for the release PR.

## Decisions

### 1. The key and its value

| Option | Address | For and against |
|---|---|---|
| **A. `sorting`, `name asc` (recommended, chosen)** | `?sorting=name+asc` | Matches the grid's `skipCount` and `maxResultCount`, and a link a page already wrote as `sorting=name asc` keeps working. |
| B. `sort`, `name.asc` | `?sort=name.asc` | Shorter. A third naming style, and column ids can hold dots. |
| C. `sort`, `-name` | `?sort=-name` | Shortest. Hard to read for people. |

### 2. The default sort

| Option | What the user sees | Cost |
|---|---|---|
| A. No option (recommended) | No sort in the address means the API's own order, and no arrow. Reset goes back to it. | 0 lines. Can be added later without a break. |
| **B. `serverSorting: { defaultSort }` (chosen)** | The arrow also shows on first load. | About 20 lines, and the same default has to be given to the grid and to the server page. |

### 3. Reset on grids that already use `manualSorting`

| Option | Effect |
|---|---|
| **A. Fix it here (recommended, chosen)** | Reset reports `[]` through `onSortingChange` for `manualSorting` grids too. About 1 line and a test. It changes grids without the new flag: they get a call they were missing. |
| B. Leave it | Only `serverSorting` grids report it. The bug stays and gets its own issue. |

### Settled, unless you object

- **Name:** `serverSorting`, beside `serverFilters`.
- **One column.** The request asks for one sort key and the menu can make only one. `name asc,createdAt desc` can be
  added later without breaking links.
- **`serverSorting` wins over `manualSorting: false`,** and does nothing when `enableSorting` is `false`.

## Risks

| Risk | Likelihood | Handling |
|---|---|---|
| A page already uses `sorting` for something else | low | Opt-in only, and the docs list the key as the grid's. A prefix avoids it. |
| Someone edits the address to sort by a hidden field | certain on a public page | The library passes on the id only. The docs' example maps it through an allow-list. |
| The grid and its server page are given different default sorts | medium | The arrow would lie. The docs say to share one constant, as for `pageSize`. |
| A static page with the flag and no `<Suspense>` fails `next build` | low | The docs say so. A grid with filters or a pager has the same rule today. |
| PR 1269 changes in review | medium | This branch is stacked on it and is rebased after it merges. |
| Rollback | | Remove the flag from the list. Nothing is stored. |

## Verification

- **Tests, like those for the search:** one navigation; page one from page 3; Back and Forward move the arrow; a link
  opens sorted and offers Reset; Reset in each mode; the side panel's Clear keeps the sort; a sort undone before it
  lands; a sort and then a chip, a search or a page before the first lands; the default sort;
  each `urlState` mode, with two prefix grids side by side; rows keep the server's order; an unknown column id is
  harmless; `getGridUrlParams`; a grid without the flag stays as it is (`master-data-grid-unchanged-markup` not edited).
  Each must fail without the change.
- **Checks:** `pnpm lint`, `type-check`, `test`, `build`, `gitleaks`.
- **Real flow:** a temporary Next.js production build with a server-sorted list, in default and prefix mode, light and
  dark, and one static page.
- **Review:** an independent verifier on the final head, before the PR is marked ready.
- **Cannot be checked here:** screen readers, and browsers other than Chromium.

## Order and release

1. PR 1269 merges first.
2. This becomes a second PR. Until then its base is PR 1269's branch, so its diff shows only the sorting.
3. One release holds both. The tag and publish wait for the owner's OK.

## Not part of this

- A "Clear sort" item in the column menu. Reset and Back do it today.
- `aria-sort` on the headers. No grid has it, and adding it changes the markup of every grid.
