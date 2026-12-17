# Plan: a Search box that searches on the server (`searchBox`)

Date: 2026-12-17. Branch: `feat/master-data-grid-search-box`. Base: `main` at `986f92bc` (0.12.1).
Source: the handover of the UI/UX Build Manager (decisions in it are closed and are not reopened here).

## Goal

A string server filter with `searchBox: true` is drawn as the grid's Search box and sets that filter in the address, so
it finds rows on every page. A grid that does not set the flag behaves as today (`master-data-grid-unchanged-markup`
stays green, not updated).

## What the code showed (checked against `986f92bc`)

| Trap | Where | Finding |
|---|---|---|
| 1. Page kept in default mode | `pagination.tsx` effect | It rebuilds the address from `useSearchParams()` (old until a navigation lands) and from table state (still page 3). The filter bar already drops `skipCount`; the pager writes it back. Prefix mode is right because its page *is* the address. |
| 2. Two writers | `server-filter-bar.tsx` `pendingPush` | The memory of the last push is private to the bar. A box that pushes on its own loses a chip, or the other way round. |
| 3. Box disappears | `master-data-grid.tsx` | The `loading && no rows` branch and the `emptyComponent` branch return before the toolbar. |
| 4. Reset keeps text | `toolbar.tsx` | `searchValue` is local state; `onReset` never clears it. |

A fifth thing the handover does not list: the pager's effect also reads the *old* address, so even with page one set in
table state it would navigate from stale params and could overwrite a just-pushed filter. It has to read the same
pending-aware query the bar uses. That is why one shared store is the core of this change, not a detail.

## Approach

### 1. One shared store of the grid's server-filter query (new)

`hooks/use-server-filter-store.ts` + `context/server-filter-store.tsx`, created once in `MasterDataGridView` and
provided to everything inside it.

```ts
interface ServerFilterStore {
  query: string;                       // the query as it will be once pending pushes land
  getQuery(): string;                  // same, read from refs (for timers and handlers)
  push(next: URLSearchParams, options?: { replace?: boolean }): void;
  isNavigating: boolean;
  resetSeq: number; notifyReset(): void; // tells the box to drop typed text and its timer
  prefix?: string; mode: "default" | "prefix" | "none";
}
```

- **URL modes:** `push` records the push, navigates through the grid's `navigate`, and (default mode only) moves the
  table to page one. Prefix mode needs no page move: its filter writes already drop `<prefix>.skipCount`.
- **`"none"` mode:** `push` is today's `commit` (local query, `onServerFiltersChange`, page one) and never navigates.
- **Pending memory** (moved out of the bar, and made a little stronger): it keeps `{ from, sent[] }`. It applies while
  the address is `from` or any query in `sent` that is not the last one; it ends when the address equals the last
  query, or moves to something that was not sent (Back, a link: what landed wins, as today). This fixes the case
  "chip, then search, before the first navigation lands": the first landing no longer drops the second push.
- `ServerFilterBar` is a public export that tests render alone, so it uses the context store when there is one and
  otherwise builds its own with the same hook (hooks stay unconditional).

### 2. Page one in the default mode (trap 1)

`store.push` sets the table to page one in the same batch as the navigation, and `Pagination` reads
`store.query` instead of `useSearchParams()` for its base params. Result: the pager sees skip 0 in table state and in
the pending query, so it has nothing to write: **one navigation** for a search, a chip, removing a chip and Reset
filters. The side panel's Apply and Clear go through `store.push` as well (they are also server-filter changes);
its spinner uses `store.isNavigating` instead of its own transition.

### 3. The box (`toolbar.tsx`, new small component beside it)

- Shown when `enableSearch` is on and a visible `string` filter has `searchBox: true` (first one; extra flagged filters
  are ignored and warned about once in development). It replaces the local input: `globalFilter` is never set and
  `enableGlobalFilter` is off for the table.
- Typing: 300 ms debounce, Enter sends at once, text is trimmed, empty removes the key. Sends use `replace`.
  A send that changes nothing (same value as the address) does not navigate.
- Writes go through `applyFilterToParams(store.getQuery(), filter, value, prefix)`, so `getGridUrlParams`, prefixes and
  `"none"` mode work with no new code, and `skipCount` is dropped.
- Validator: text that fails is not sent; the message shows under the box, `aria-invalid` and `aria-describedby` are set.
  Empty text is never validated.
- The box follows the address (first load, Back, Forward, links). It does not overwrite text while a debounce is
  pending, nor when the address equals the trimmed text. `store.notifyReset()` (Reset filters) clears the text and
  cancels a pending debounce.
- Label and placeholder come from the filter's own `label` and `placeholder` (both already required props).

### 4. Keep the box mounted (trap 3)

With the flag on, the `loading` skeleton branch and the `emptyComponent` branch render the same
`Provider > div > Toolbar` prefix as the main return, with the toolbar in `searchOnly` mode (the box row only, same
first-child position). Same position and type means React keeps the instance, so focus and text survive. Without the
flag both branches are byte-for-byte what they are now.

### 5. One box, no chip (`server-filter-bar.tsx`, `server-filter.tsx`)

A helper `searchBoxFilter(filters, enableSearch)` and `chipFilters(...)` in `server-filter-utils.ts`. The bar and the
side panel draw only `chipFilters`; the panel's Apply leaves the flagged key alone. Reset filters clears the chips and
the search key; it shows only when a chip is applied (board PrfB). `isServerFiltered` still counts the flagged filter,
so the client Filters button does not appear when the box is the only server filter.

### 6. Reset (trap 4)

- Filter bar Reset filters: chips and search text, one navigation.
- Toolbar Reset: leaves server filters and the search text alone. For the local search it now clears `searchValue`
  and its timer (same PR, as decided).

## Decisions I am adding (not in the handover — say if you disagree)

1. **`enableSearch: false` with the flag:** the flag is ignored and the filter stays a chip. The other reading (no box
   *and* no chip) would leave an applied filter, from a link, that the user cannot see or clear.
2. **Enter also uses `replace`.** Back then returns to the page before the search, never to a half-typed word.
3. **`serverFilterLocation` other than `"toolbar"`:** the box still shows in the toolbar and the panel leaves the
   flagged filter out. No search *inside* the panel (out of scope in the handover).

## Files

| File (under `src/custom/master-data-grid/`) | Change |
|---|---|
| `types.ts` | `searchBox?: boolean` on `StringServerFilterConfig` |
| `hooks/use-server-filter-store.ts`, `context/server-filter-store.tsx` | new: the shared store |
| `utils/server-filter-utils.ts` | `searchBoxFilter`, `chipFilters` |
| `components/master-data-grid.tsx` | create and provide the store; flag turns off local search; skeleton and empty branches keep the toolbar; dev warning |
| `components/toolbar/toolbar.tsx` | the box, `searchOnly`, local-search clear on Reset |
| `components/filters/server-filter-bar.tsx` | use the store; leave the flagged filter out; Reset clears the search key |
| `components/filters/server-filter.tsx` | leave the flagged filter out; push through the store |
| `components/pagination/pagination.tsx` | read the store's query |
| `docs/components/master-data-grid.md` | the option; "Default mode is unchanged" now says a filter commit goes to page one |
| `CHANGELOG.md` | not in this PR (the release PR writes it) — the **Changed** line goes in the PR text |
| `package.json` | only if `pnpm exports` changes it for the new modules |

Components that read TanStack table props keep `"use no memo"`; `master-data-grid-no-memo.test.ts` checks it.

## Tests (written first; the first group fails today)

- Default mode from page 3: a search, a chip, removing a chip, Reset filters: one navigation each, page one.
- A chip then a search before the first navigation lands: both in the address (and the reverse order).
- Five letters: one navigation, `replace`. Enter: at once. Spaces trimmed. Empty: key removed.
- Address changes (Back): the box follows. While typing: it does not. An older navigation landing mid-typing: no overwrite.
- No rows + `loading`, no rows + `emptyComponent`: the box, its text and its focus stay.
- Prefix: only its own keys change. `"none"`: reports through `onServerFiltersChange`, never navigates.
- Invalid text: not sent, message shown, `aria-invalid`.
- Local search after toolbar Reset: box empty. Flag with `enableSearch: false`: chip returns.
- No flag: `master-data-grid-unchanged-markup` untouched and green.
- The existing characterization test that pins the wrong page (`?userName=john&skipCount=20`) is changed on purpose and
  said so in the PR.

## Risks

- The change in default mode moves every default grid's filter commits to page one (a documented behaviour changes):
  minor version, **Changed** entry. Prefix and `"none"` are untouched.
- `useSearchParams` is now called by every grid through the store, also one with no pager or filters. Cost: such a grid
  re-renders when the address changes. Almost all grids already do (the pager calls it).
- Tree position of the toolbar in the skeleton/empty branches must match the main branch; a test pins focus survival.

## Verification

`pnpm lint`, `pnpm type-check`, `pnpm test`, `pnpm build`, `gitleaks`, light/dark and default English labels in a
consuming app or test; the numbers from the handover's trap 1 reproduced before and after.
No product, customer or screen names anywhere: "a server-paged list".

## Process note

The handover asks for `advisor()` before the plan and before the PR. No `advisor` tool exists in this session, so that
review has not happened. I propose the `core:architect` agent for the plan and `core:verifier` before the PR, unless you
can make the advisor available.
