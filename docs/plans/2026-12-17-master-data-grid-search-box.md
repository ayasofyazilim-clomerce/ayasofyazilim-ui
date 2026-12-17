# Plan: a Search box that searches on the server (`searchBox`)

Date: 2026-12-17. Branch: `feat/master-data-grid-search-box`. Base: `main` at `986f92bc` (0.12.1).
Status: approved 2026-12-17 and built. Sections 1, 2 and 4 describe what was built; the note under section 1 says what
changed from the first version.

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

A fifth thing: the pager's effect also reads the *old* address, so even with page one set in
table state it would navigate from stale params and could overwrite a just-pushed filter. It has to read the same
pending-aware query the bar uses. That is why one shared memory of the pushes is the core of this change, not a detail.

## Approach

### 1. One shared memory of the writes in flight (new)

The grid holds which queries it wrote, for its filters and its page, and has not seen in the address yet
(`hooks/use-address-writes.ts`, given to its parts through `context/address-writes.tsx`; the rules are pure functions in
`utils/pending-writes.ts`). Each filter part (bar, box, panel) reads and writes through one hook, `useServerFilterQuery(urlState)`: `query`, `getQuery()` and
`push(next, { replace?, navigate? })`.

- **URL modes:** `push` records the query, navigates, and in default mode moves the table to page one. Prefix mode needs
  no page move: its filter writes already drop `<prefix>.skipCount`.
- **`"none"` mode:** `push` is the grid's local commit (`onServerFiltersChange`, page one) and never navigates.
- **What counts as pending:** the last query written, while the address has not moved since. It ends when the address
  moves, to that query or to another (Back, a link: what landed wins, as before), and at once for a write back to where
  the address already is. Earlier writes need no memory: Next's router discards a navigation that a newer one overtakes
  (`app-router-instance.js`, `dispatchAction`), and the last query was built on theirs.
- **History:** the router drops a navigation that a newer one overtakes. A `replace` that overtakes a push in flight is
  sent as a push, so Back still returns to where the user was.
- `ServerFilterBar` is a public export that is also rendered alone; outside a grid the hook keeps its own memory.

Changed from the first version: the grid itself does not call `useSearchParams`. A grid without filters and pager calls
none today, and Next.js fails the build of a static page that calls it without a `<Suspense>` boundary. So the grid keeps
only the memory, and the parts read the address as they did. `SettleAddressWrites` is rendered while a write is in flight
and ends it as it lands, also when the skeleton or `emptyComponent` hides the filters.

### 2. Page one in the default mode (trap 1)

`push` sets the table to page one in the same batch as the navigation, and `Pagination` builds on the query with the
writes in flight. The two agree, so the pager has nothing to write: **one navigation** for a search, a chip, removing a
chip, Reset filters, and the side panel's Apply and Clear. `onPaginationChange` reports the move. A prefix grid's pager
builds on the same query, so paging right after a search keeps the search.

Page one alone would break Back: it returns to an address with `skipCount=20` while the table is on page one, and the
pager would remove it. So after mount, when only the address moved, the table follows it. When the table moved, the
address follows, as before. A deep-linked `skipCount` is still removed on mount.

### 3. The box (`toolbar.tsx`, new small component beside it)

- Shown when `enableSearch` is on and a visible `string` filter has `searchBox: true` (first one; extra flagged filters
  are ignored and warned about once in development). It replaces the local input: `globalFilter` is never set and
  `enableGlobalFilter` is off for the table.
- Typing: 300 ms debounce, Enter sends at once, text is trimmed, empty removes the key. Sends use `replace`.
  A send that changes nothing (same value as the address) does not navigate.
- Writes go through `applyFilterToParams(getQuery(), filter, value, prefix)`, so `getGridUrlParams`, prefixes and
  `"none"` mode work with no new code, and `skipCount` is dropped.
- Validator: text that fails is not sent; the message shows under the box, `aria-invalid` and `aria-describedby` are set.
  Empty text is never validated.
- The box follows the address (first load, Back, Forward, links). It does not overwrite text while a debounce is
  pending, nor when the address equals the trimmed text. `notifyReset()` (Reset filters) clears the text and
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
the search key; it shows only when a chip is applied. `isServerFiltered` still counts the flagged filter,
so the client Filters button does not appear when the box is the only server filter.

### 6. Reset (trap 4)

- Filter bar Reset filters: chips and search text, one navigation.
- Toolbar Reset: leaves server filters and the search text alone. For the local search it now clears `searchValue`
  and its timer (same PR, as decided).

## Added decisions (approved with the plan)

1. **`enableSearch: false` with the flag:** the flag is ignored and the filter stays a chip. The other reading (no box
   *and* no chip) would leave an applied filter, from a link, that the user cannot see or clear.
2. **Enter also uses `replace`.** Back then returns to the page before the search, never to a half-typed word.
3. **`serverFilterLocation` other than `"toolbar"`:** the box still shows in the toolbar and the panel leaves the
   flagged filter out. No search *inside* the panel (out of scope).

## Files

| File (under `src/custom/master-data-grid/`) | Change |
|---|---|
| `types.ts` | `searchBox?: boolean` on `StringServerFilterConfig` |
| `utils/pending-writes.ts`, `hooks/use-address-writes.ts`, `context/address-writes.tsx`, `components/settle-address-writes.tsx` | new: the shared memory of address writes |
| `hooks/use-server-filter-query.ts` | new: reads and writes the filter query for every mode |
| `components/toolbar/server-search-box.tsx` | new: the box |
| `utils/server-filter-utils.ts` | `searchBoxFilter`, `chipFilters` |
| `components/master-data-grid.tsx` | hold and provide the writes; flag turns off local search; skeleton and empty branches keep the toolbar; dev warning |
| `components/toolbar/toolbar.tsx` | draws the box, `searchOnly`, local-search clear on Reset |
| `components/filters/server-filter-bar.tsx` | use the shared query; leave the flagged filter out; Reset clears the search key |
| `components/filters/server-filter.tsx` | leave the flagged filter out; push through the shared query |
| `components/pagination/pagination.tsx` | build on the query with the writes in flight; follow the address after mount |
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

## Risks

- The change in default mode moves every default grid's filter commits to page one (a documented behaviour changes):
  minor version, **Changed** entry. Prefix and `"none"` are untouched.
- Tree position of the toolbar in the skeleton/empty branches must match the main branch; a test pins focus survival.

- Text typed before a server-rendered page is interactive is not sent, as for the local search today.

## Verification

`pnpm lint`, `pnpm type-check`, `pnpm test`, `pnpm build`, `gitleaks`, and the real flow in a Next.js app with a slow
server-paged list: page 3 then a search, overlapping writes, typing while a navigation lands, an empty result, Back,
Reset filters, invalid text, prefix mode, light and dark.
