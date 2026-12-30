# MasterDataGrid

`MasterDataGrid` from `@ayasofyazilim-clomerce/ui/custom/master-data-grid` is the shared data grid: schema-driven columns, server or client paging, filters, selection, grouping, editing, export.

## When to use

- Any list screen that shows rows from an API with paging and filters. Core's pattern is server-paged: a server page reads `searchParams`, calls the API, and passes `data` plus `rowCount`.
- Small client-side lists work too (leave `manualPagination` off).
- Client-fetched grids (pickers in dialogs) use `urlState: "none"`.

## Minimal server-paged example

```tsx
// page.tsx (server component)
import { getGridUrlParams } from "@ayasofyazilim-clomerce/ui/custom/master-data-grid";

const serverFilters = [
  { type: "string", key: "filter", label: "Name", placeholder: "Search" },
  {
    type: "date-range",
    key: "creationTime",
    keyFrom: "minCreationTime",
    keyTo: "maxCreationTime",
    label: "Created",
    placeholder: "Any date",
  },
] as const;

export default async function Page({ searchParams }) {
  const { skipCount, maxResultCount, query } = getGridUrlParams(
    await searchParams,
    { prefix: "orders", filters: [...serverFilters], pageSize: 10 }
  );
  // query: { filter?, minCreationTime?, maxCreationTime? }, un-prefixed.
  const res = await api.list({ ...query, skipCount, maxResultCount });
  return <OrdersGrid data={res.items} rowCount={res.totalCount} />;
}

// orders-grid.tsx ("use client")
import { MasterDataGrid } from "@ayasofyazilim-clomerce/ui/custom/master-data-grid";

export function OrdersGrid({ data, rowCount }) {
  return (
    <MasterDataGrid
      data={data}
      config={{
        schema,
        localization,
        manualPagination: true,
        rowCount,
        pageSize: 10,
        serverFilters: [...serverFilters],
        urlState: { prefix: "orders" },
        getRowId: (row) => row.id,
      }}
    />
  );
}
```

## Options

Existing options, one line each (see `types.ts` for details):

| Option | Purpose |
| --- | --- |
| `schema`, `columns`, `schemaColumns`, `columnVisibility`, `columnOrder` | What columns exist and which show |
| `customRenderers`, `cellClassName`, `rowClassName` | Cell and row rendering |
| `locale`, `t`, `localization`, `dateOptions` | Text and date formatting. `t` is optional: see "Text and translations" below. |
| `serverFilters`, `serverFilterLocation` | Filters committed to the URL (or callback) |
| `enableSorting/Filtering/Pinning/Resizing/ColumnVisibility/Virtualization/Export/Search` | Feature switches |
| `selection`, `grouping`, `pinning`, `editing`, `expansion`, `virtualization` | Feature configs |
| `rowActions`, `rowActionsDisplay`, `tableActions` | Per-row and toolbar actions |
| `enablePagination`, `pageSize`, `pageSizeOptions`, `manualPagination`, `rowCount`, `unfilteredRowCount` | Paging |
| `manualSorting`, `manualFiltering`, `enableMultiSort`, `enableMultiFilter` | Server-side sorting/filtering that the app wires up itself; for a sort in the URL use `serverSorting` below |
| `onSortingChange`, `onFilteringChange`, `onPaginationChange`, `onRefresh` | Callbacks |
| `loading`, `loadingComponent`, `emptyComponent` | States |
| `getRowId(row, index)` | Stable row identity: return the record's own id, never its index. With it, a refresh or a config written inline keeps the row's cells mounted: the focus, an open row menu or row dialog and what was typed in it stay, and follow their record. Without it a row is only a position, and its cells mount again whenever the columns are rebuilt. Headers and footers stay mounted in both cases. Leave it out if the records have no id: an id made from the index is taken for the record, so an open menu, dialog or focused button can act on another record after a refresh. In development the grid warns about the plain index, but does not find one with a prefix, such as `row-0`. |

New:

| Option | Purpose |
| --- | --- |
| `urlState?: { prefix: string } \| { omitPageSize: boolean } \| "none"` | Where paging and server filters live. Absent: un-prefixed URL keys. `{ omitPageSize: true }`: un-prefixed keys too, but the URL leaves the grid's own `pageSize` out (see "Default mode" below). `{ prefix }`: keys become `<prefix>.<key>`; an empty or whitespace prefix counts as absent (default mode, with a development warning). `"none"`: component state only, the grid never navigates. |
| `onServerFiltersChange(values)` | With `"none"`: called with every applied server filter, keyed by `key`. |
| `serverFilters[].searchBox` | Opt-in, on one `string` filter: the Search box sets this server filter, so it searches every page and not only the loaded rows. See "Search on the server (`searchBox`)" below. |
| `serverSorting` | Opt-in, `true` or `{ defaultSort }`: a sort picked in a column's menu goes to the server through the URL, so it sorts every page and not only the loaded rows. See "Sort on the server (`serverSorting`)" below. |
| `export.formats` | `Array<"csv" \| "excel" \| "json">`. Unset: the toolbar shows today's single Export button, which exports CSV. Set: the Export button opens a menu of those formats. Excel loads `write-excel-file` lazily. CSV loads `papaparse` lazily and writes text that starts with `=`, `+`, `-`, `@`, a tab, a line break or their full-width forms with a leading `'`, so a spreadsheet shows it instead of running it as a formula. A spreadsheet that splits on `;` (such as Excel in Turkish) or on tabs starts a cell after those characters inside a value, so `=`, `+`, `-`, `@` or their full-width forms right after a `;`, `,`, tab or line break inside a value (with any quotes in between) get a `'` too (`x;=1` is written `x;'=1`). Finite numbers stay as they are, except a negative number in the first column, which is written as text with a `'` because a row split on another separator than the file's would start with it. The same rules hold for every `delimiter`. `customExport` still wins when set. |
| column `footer` | `ColumnConfig.footer: ({ column }) => ReactNode`, rendered in a table footer row. |
| `subRows` | Opt-in tree rows: child rows drawn under their parent, indented, with a toggle. See "Tree rows (`subRows`)" below. |
| `memoizeRows` | Opt-in: a body row re-renders only when something it draws changes. See "Memoized rows (`memoizeRows`)" below. |
| `windowedRows` | Opt-in: only the body rows on screen are in the DOM, in the normal markup, for a table scrolled by an ancestor. `{ estimateSize?, overscan?, scrollElement?, keepMountedIds? }`; the presence of the object turns it on. See "Windowed rows (`windowedRows`)" below. |
| `selection.rowLabel(row)` | Opt-in: each row checkbox's accessible name, such as `` (row) => `Select ${row.name}` ``, so a screen reader can tell the rows apart. Without it, every row's checkbox reads the `column.selectRow` resource (English default: "Select row"). Keep it stable (memoize it on its inputs): a new function rebuilds the columns, which draws every row again, also memoized ones. Without `getRowId` it also remounts every cell and drops keyboard focus. |
| `selection.onSelectionChange(rows, ids)` | Called with the whole selection on every change. See "Row selection (`selection`)" below. |
| `selection.selectAll` | `false` hides the header's select-all checkbox. |
| `selection.groupCheckbox` | Opt-in: a checkbox in every group header. See "Grouping (`grouping`)" below. |
| `grouping.onExpandedChange(expanded)` | Opt-in: called when a group is opened or folded. With `grouping.expanded` it makes that live, so a button outside the grid can open every group. See "Grouping (`grouping`)" below. |
| `enableRowCount` | `false` hides the total, in the footer and, without pagination, in the toolbar. |

Export options (`config.export`):

| Option | Purpose |
| --- | --- |
| `enabled` | `false` hides export. It and `enableExport` are both on by default, and export shows only when neither is `false`: `enableExport: false` is the shorthand for `export: { enabled: false }`. |
| `formats` | `Array<"csv" \| "excel" \| "json">`, see above. |
| `filename` | The downloaded file's name without its extension. Default `"export"`. |
| `delimiter` | CSV only. `","` or `";"`: the character between cells. Pass `";"` for a spreadsheet whose region uses a decimal comma, such as Excel in Turkish: it splits a `;` file into columns, and a comma file not. Cells that hold the delimiter are quoted. Other values, a tab among them, fall back to `","`: a reader that splits on another separator would keep the tab at a cell's start, before a negative number. Default `","`. |
| `decimalSeparator` | CSV only. `"."` or `","`: the decimal mark of number cells, with no thousands separator (`1234567,25`, `1,5e-7`). Pass `","` with `delimiter: ";"` so such a spreadsheet reads them as numbers. Only number values change: text such as `"3.5"` and dates stay as they are. A negative number keeps no `'` (`x;-1,5`), since a cell that holds only a number is read as one, except in the first column (`"'-1,5"`). Other values fall back to `"."`. Default `"."`. |
| `customExport(data, format)` | `(data: TData[], format: string) => void \| Promise<void>`. Replaces the built-in export: called with the grid's `data` prop and the picked format (`"csv"`, `"excel"` or `"json"`; `"csv"` from the single Export button). |

Export headers: Excel and JSON use the `column.<id>` resource, else a string `header`, else the schema property's `title`, else the column id, so a schema column's header matches the screen. CSV keeps its legacy headers (a string `header`, else the column id).

`getGridUrlParams(searchParams, { prefix?, filters?, pageSize?, defaultSort? })` returns `{ skipCount, maxResultCount, filters, query, sorting }` for the server page. It accepts `URLSearchParams` or a Next.js `searchParams` record.

- `query` is what to send to the API. It holds the given filters' URL params, un-prefixed and raw, as a default grid's URL would have them: a date range as its `keyFrom` / `keyTo` strings, an `array` or `string-array` filter as `string[]`, anything else as a string. It holds nothing else (no `skipCount`, no other grid's keys), so spread it: `api.list({ ...query, skipCount, maxResultCount })`.
- `filters` holds the parsed values, keyed by each filter's `key`: a date range as `{ from, to }` (under `key`, not `keyFrom` / `keyTo`), an array as `string[]`, a `number` filter as a number, a `boolean` filter as a boolean, anything else as a string. Use it to read or show values; spreading it into an API call sends the date range as one object.
- A `date-range` filter's `keyFrom` / `keyTo` values are ISO moments: the start of each picked day in the user's browser zone, so 1 Jan picked on UTC+3 is `2026-12-31T21:00:00.000Z`. The filter chip shows them in the browser's zone too, whatever `localization.timeZone` is, so it shows the days that were picked.
- A `date` filter's value is an ISO moment too: midnight of the picked day in `localStorage.tenantTimeZone`, or in UTC when that is unset, as `DatePicker` writes it, so 15 Sep with no tenant zone is `2026-09-15T00:00:00.000Z`. The chip and the reopened picker read the day back in that zone, whatever the browser's zone and `localization.timeZone` are. A `yyyy-MM-dd` value in the URL is taken as that day.
- In the filter bar, a `date` filter is applied when the user picks a day, presses Enter in the box or closes the editor, a `date-range` filter on Enter or on closing; neither while they type or press an arrow key. Escape leaves without applying, and emptying the box and closing the editor removes the filter.
- A date that is unfinished or does not exist, a range with one end only and a range that ends before it starts are not applied. The chip's editor then stays open and says why. In the filter panel, Apply stops, says why and puts the focus on the first such field. The texts are `validation.dateIncomplete`, `validation.dateImpossible`, `filter.dateRangeIncomplete` ("Enter both dates.") and `filter.dateRangeReversed` ("The end date is before the start date."). An address with one end only stays as it is until the user edits the filter.

Inline editing of a `format: "date"` cell saves the picked day as `yyyy-MM-dd`, and a stored `yyyy-MM-dd` value opens on that day, whatever the browser's zone and `localStorage.tenantTimeZone` are. A `format: "date-time"` cell saves an ISO moment.

## Record names (`RowLink`)

`RowLink` from `@ayasofyazilim-clomerce/ui/custom/master-data-grid` draws a record's name so that it reads as a link:
the `link` colour, medium weight, and an underline on hover and on keyboard focus. Return it from a column's
`customRenderers` entry.

As a link, to a record's own page. An arrow shows on hover (`icon` replaces it):

```tsx
customRenderers: {
  name: ({ row }) => <RowLink href={`/orders/${row.original.id}`} label={row.original.name} />,
}
```

As a button, for a row that opens a side panel: leave `href` out and pass `onClick`. It renders
`<button type="button">` with the same look and no arrow, because nothing goes elsewhere (pass `icon` to draw one).
`aria-haspopup`, `aria-expanded` and `aria-controls` go to the button.

```tsx
customRenderers: {
  name: ({ row }) => (
    <RowLink
      label={row.original.name}
      onClick={() => setOpenId(row.original.id)}
      aria-haspopup="dialog"
      aria-expanded={openId === row.original.id}
    />
  ),
}
```

- `href` or `onClick` must be there; the types require one of them.
- `linkCondition={false}` renders the name as plain text, in both forms.
- `className` overrides the look: `font-normal` for the weight, `hover:no-underline focus-visible:no-underline` for the
  underline. A plain `no-underline` does not remove the hover and focus underline.
- A row click (`rowEvents.onRowClick`) is not reported for a click on the link or the button.
- Return the button form as it is: inside your own `<div>` it loses the cell's padding (the grid drops the padding of a
  cell with a `div > button`).

The linked and expand-row names of columns built from row data (`tanstack-table`'s `tanstackTableCreateColumnsByRowData`) have the
same underline. In a cell that also shows a badge, only the name has it, so the badges are not underlined. The name's
underline is then its own, and the cell's `classNames` do not restyle it:

- `hover:no-underline` does not remove it.
- With `underline`, the name shows two lines on hover and keyboard focus.
- A `hover:decoration-*` colour does not colour it.

## Text and translations

Every text the grid shows or reads to a screen reader is a resource key. Without `t` (and without a
`MasterDataGridResourcesProvider`) the grid uses its English defaults, `DEFAULT_MASTER_DATA_GRID_RESOURCES` in
`src/custom/master-data-grid/default-resources.ts`, exported from `@ayasofyazilim-clomerce/ui/custom/master-data-grid`.
With `t`, each key it defines wins, key by key; a key it leaves out keeps the English default.

```tsx
import {
  DEFAULT_MASTER_DATA_GRID_RESOURCES,
  type MasterDataGridResources,
} from "@ayasofyazilim-clomerce/ui/custom/master-data-grid";

// Translate what you have; the rest stays English.
const t: MasterDataGridResources = {
  ...DEFAULT_MASTER_DATA_GRID_RESOURCES,
  "toolbar.search": "Ara...",
  "pagination.nextPage": "Sonraki sayfa",
};
```

Besides the `MasterDataGridResources` keys, the table holds keys the grid builds at run time: `filter.operator.<operator>`,
`toolbar.export.<csv|excel|json>`, `filter.invalidValue` (a server filter's validator error with no message),
`filter.dateRangeIncomplete` and `filter.dateRangeReversed` (a range that can't be applied). It also
holds optional accessible names: `filter.removeFilter` (each client filter row's remove button, "Remove filter"),
`filter.removeAppliedFilter` (a server filter chip's remove button, "Remove filter: {filter}"), `filter.removeValue` (a
tag's remove button, "Remove {value}"), `column.selectGroup` (a group's checkbox, "Select group {group}"),
`table.noGroupValue` (the name of the group without a value, "No value") and `toolbar.searchLabel` (the search box,
"Search"); the filter clear buttons read `filter.clearFilter`. Inline edit fields are named after their column, like the header. Two
lookups use only your resources: `column.<columnId>` labels, so a column whose id is `edit` keeps its own header, and the
row count's `pagination.totalItems` label, which stays off until you define it.

## Column order and widths

- **`columnOrder` orders the data columns only.** The selection column (`select`) always comes first. The row-action columns (`actions`, then `edit-actions` with row editing) always come last. Data columns that `columnOrder` doesn't list follow the listed ones, in their usual order. You don't need to list `select` or `actions`. If you do, they keep their usual places wherever you put them. A `columnVisibility` list with `mode: "show"` and no `columnOrder` orders the columns the same way.
- **Pinning still applies.** By default `actions` is pinned right (`pinning: { right: ["actions"] }`), so it renders after `edit-actions`.
- **`width`, `minWidth` and `maxWidth` in `columns`** set the column's TanStack `size`, `minSize` and `maxSize`. This works both for a column that also comes from the schema and for a custom-only column. A column without them keeps the default size.

## Search on the server (`searchBox`)

By default the Search box filters only the rows the grid has. On a server-paged list that says "No results" for a row on
another page. Put `searchBox: true` on one `string` server filter and the box sets that filter instead:

```tsx
serverFilters: [
  {
    key: "filter",
    type: "string",
    searchBox: true,
    label: "Search", // the box's accessible name
    placeholder: "Name or number…",
    validator: z.string().max(128, "Use 128 characters or fewer"),
  },
  // …the other filters stay chips
]
```

The server page reads it like any other filter, with `getGridUrlParams`. It works in all three `urlState` modes.

- **One box.** The filter is drawn only as the Search box: not as a chip, not under "Add filter", not in the side panel.
  It replaces the local search, so the server's rows are not filtered a second time. Only a visible filter counts, and
  only the first with the flag: a second one stays a chip, with a development warning. With `enableSearch: false` there
  is no box, and the filter is a chip.
- **Typing.** The text is sent 300 ms after the last key, or at once on Enter, trimmed, and starts on page one. It uses
  `replace`, so Back leaves the search instead of stepping through its letters. An empty box removes the key.
- **Validator.** Text that fails it is not sent, and its message shows under the box.
- **The address wins.** The box shows the filter on first load and follows Back, Forward and links, but never replaces
  text that is still being typed.
- **No rows.** The box stays, with its text and focus, over the `loading` skeleton and over `emptyComponent`.
- **Reset.** The filter bar's "Reset filters" clears the chips and the search; with only a search set it does not show.
  The toolbar's Reset (sorting, columns) leaves both alone.
- **Static pages.** The box reads the address, also while the grid loads, so a statically rendered page needs a
  `<Suspense>` boundary around the grid, as Next.js asks for every `useSearchParams`.

## Sort on the server (`serverSorting`)

By default a sort in a column's menu orders only the rows the grid has. On a server-paged list that is one page of them.
With `serverSorting` the grid writes the sort to the URL instead and shows the rows in the order the server sends:

```tsx
// Shared by the grid and its server page.
export const defaultSort = { id: "createdAt", desc: true };

// The grid
serverSorting: { defaultSort }, // or just `true`

// The server page
const { query, skipCount, maxResultCount, sorting } = getGridUrlParams(
  await searchParams,
  { filters: serverFilters, defaultSort },
);
// Column id to your API's field. Anyone can type a URL, so allow only these.
const SORT_FIELDS: Record<string, string> = { name: "Name", createdAt: "CreationTime" };
const field = sorting && Object.hasOwn(SORT_FIELDS, sorting.id) ? SORT_FIELDS[sorting.id] : undefined;
const rows = await api.list({
  ...query,
  skipCount,
  maxResultCount,
  sorting: field && `${field} ${sorting?.desc ? "desc" : "asc"}`,
});
```

- **The URL.** `sorting=<column id> asc` or `<column id> desc`, with a `prefix` `<prefix>.sorting`. So `sorting` is this
  grid's key: do not use it for something else on the page.
- **One navigation, on page one.** It is a push, so Back returns to the sort and the page before it. The arrow follows
  Back, Forward and links. `onSortingChange` still reports a sort the user picks, but not those.
- **`defaultSort`** is the order the rows come in when the URL names none. Its arrow shows on first load, and picking it
  removes the key. Give the grid and `getGridUrlParams` the same one, or the arrow is wrong. With `true`, no key means
  the API's own order and no arrow.
- **Filters and the sort are separate.** A filter change, "Reset filters" and the side panel's Clear keep the sort. The
  toolbar's Reset returns to the default sort and to page one, and reports it through `onSortingChange`.
- **`urlState: "none"`.** Nothing is written to the URL: the sort goes to `onSortingChange`, then page one to
  `onPaginationChange`.
- **One column at a time.** `manualSorting` is implied, and `enableSorting: false` turns it all off. A column that the
  API cannot sort by needs `enableSorting: false` of its own (in `columns`).
- **Selected rows.** Pass `getRowId`. Without it a selection is a position, so after a sort another record is selected.
- **Static pages.** The grid reads the URL, so a statically rendered page needs a `<Suspense>` boundary around it.
- **Set it once.** Turning `serverSorting` on or off at runtime remounts a default-mode grid.

With `manualSorting` instead, the sort stays in the grid and goes to `onSortingChange`; the toolbar's Reset calls it with
`[]`. In default and prefix mode, do not navigate from that callback: on a later page, or with a changed page size, Reset
also writes the page to the URL, which replaces the callback's navigation, and the rows stay sorted. Use `serverSorting`
for a sort in the URL.

## Two grids on one page

Prefix every grid on a shared page: `urlState: { prefix: "a" }`, `{ prefix: "b" }`. Never mix in a default (unprefixed) grid: its `skipCount` and filter keys are un-prefixed, and its right-side panel's Clear wipes every key in the URL but its own `maxResultCount` (and `sorting`, with `serverSorting`), the other grids' included. (Its filter bar's reset is narrower: it drops only that grid's filter keys and `skipCount`.)

Each grid remembers only its own writes to the URL. A change in one grid (a filter, the page or a server sort) while
another grid's is still loading replaces that one.

## Prefix mode is server-driven

- The server page reads that grid's params with `getGridUrlParams(searchParams, { prefix, filters, pageSize })`, passing the grid's `pageSize`, and fetches from them (spread `query`).
- `onServerFiltersChange` fires only in `"none"` mode. `onPaginationChange` may also fire in prefix mode (on paging, on the toolbar Reset, and on the table's own page resets in a client-paged grid), before any navigation lands. A prefix-mode server page must not fetch from it: it reads the URL through `getGridUrlParams`.
- Prefix mode starts on, and follows, the URL's page, including Back and Forward.
- A filter change returns that grid to page 1.

## A page past the end

In every `urlState` mode, a server-paged grid that has a pager and gets no rows for a page past the last one goes to the
last page: after the last row of the last page is deleted, or when an old link names a page that is gone. It replaces
the URL (no history entry) and calls `onPaginationChange` with that page, so there is one more load.

- It needs a `rowCount` above 0. Without one, or with 0, the grid can't know the last page and stays.
- A page with rows is never moved, whatever `rowCount` says.
- Set `loading` while you fetch: `data={[]}` next to a `rowCount` from before counts as an empty page. If that count is
  lower than the new result will be, the user is moved to the wrong page. So if you clear the rows, pass `loading` or
  set `rowCount` to 0 with them. Don't make it `undefined`: without `manualPagination` the grid then pages its own rows
  and can lose its page.

## Rows that come again

A grid that pages its own rows (no `rowCount`, no `manualPagination`) keeps its page when those rows arrive as a new
array, such as when a server page reads the address and sends them all again:

- **The same rows, or all but one**, keep the page: one row edited, added or removed. "All but one" means the two lists
  are equal, in order, after leaving out at most one row from each. Rows are compared by their `getRowId`, so with it
  edited values don't count, and without it (or with one that returns the index) by value. React elements inside a row
  are compared by reference.
- **Other rows** go to page 1: several added or removed at once, several edited without `getRowId`, or an order that
  changed outside the grid.
- **The grid's own** sorting, filters, search and grouping go to page 1. With `serverSorting`, `manualSorting` or
  `manualFiltering` the rows that come back decide.
- **A new page in the address together with new rows** (Back, Forward, a link, the server's answer to Next) wins,
  limited to the last page. A link that changes a filter and also names another page is followed.
- **A page past the last one** goes to the last page, whether or not the rows changed.
- Rows cleared while the grid is not `loading` go to page 1 when a new array of rows arrives.

`onPaginationChange` is called when the page moves, except in prefix mode when the grid follows the address.

## Changed defaults

Two default changes apply to every grid, with or without the new options:

- **Tri-state select-all.** The header checkbox shows an indeterminate state (a dash) when some, but not all, selectable rows on the page are selected.
- **Checkbox styling.** `Checkbox` gains a `group` class and `data-[state=indeterminate]` styles to draw that state. The checked look is unchanged.

`src/test/master-data-grid-unchanged-markup.test.tsx` pins the resulting markup.

## Default mode

Default mode (no `urlState`) differs from prefix mode in three known ways:

- The grid opens on the page and page size the URL names, and calls `onPaginationChange` for them (not when that is
  page 1 in its own size). A `skipCount` without a `maxResultCount` is read in pages of 10, the size the URL leaves out.
  A URL without either opens page 1 in the grid's own size, so a grid with another `pageSize` loses a chosen 10 when it
  is on page 1; `omitPageSize` below keeps it. From then on the page follows the URL too: Back, Forward and links move the grid to the page
  they name, or to page 1 when they name none, and call `onPaginationChange`. On a server-paged grid a page past the
  last one is kept, as in prefix mode, while it has rows, while the grid is `loading`, or while `rowCount` is unknown
  or 0 (see "A page past the end" above). A grid that pages its rows itself goes to its last page instead (see "Rows
  that come again" above).
- After opening, the page size does not follow the URL. The grid keeps its own and writes it back over a link's
  `maxResultCount`, and reads the link's `skipCount` in its own page size.
- The side panel (`serverFilterLocation` other than `"toolbar"`) keeps the values in its fields after Back, Forward and
  links. The rows, the chips and the Search box do follow.

A server filter change (a chip, removing one, Reset filters, the side panel, the Search box) returns the grid to page 1
with one navigation, and calls `onPaginationChange` when that moves the page. Up to 0.12 it kept the current page.

For default grids, call `getGridUrlParams` without `pageSize`: they leave `maxResultCount` out of the URL only when it is 10. New screens should prefer `urlState: { prefix }`.

So a default grid with another `pageSize` writes it to the URL right after the first load, and the server page loads
twice. To avoid that without a prefix, set both halves:

```tsx
urlState: { omitPageSize: true }, pageSize: 25            // the grid's config
getGridUrlParams(searchParams, { filters, pageSize: 25 }) // the server page
```

The URL then leaves `maxResultCount` out while it is 25, and names any other size, 10 included. An old link without
`maxResultCount` now means 25 rows. With only one half set, the grid and the server page disagree about the page.

Anyone can type a URL: the server page must put its own upper limit on `maxResultCount`.

## `emptyComponent` hides the filters

In every mode, after a filter that returns zero rows, `emptyComponent` replaces the whole grid, including the filter bar and panel (only a server Search box stays, see "Search on the server"), so the user has no in-grid way to clear the filter. In default and prefix mode the filter is in the URL, so the user can still recover with Back or by editing the URL. In `"none"` mode they cannot: do not combine `"none"` with `emptyComponent`, or render your own reset next to it.

To keep the toolbar and filters on an empty result, leave `emptyComponent` out and pass the empty text as `t["table.noResults"]`. The grid shows it inside the table body.

## `loading`: placeholder rows, then dimmed rows

`loading: true` has two looks, chosen by whether the grid has rows:

- **No rows yet:** the frame and the real header over five placeholder rows. Each placeholder cell takes its
  column's width and pinning, so nothing moves when the rows arrive. The frame carries `aria-busy="true"` and the
  placeholder rows are `aria-hidden`; the grid announces no text, so a page that wants "Loading…" read out keeps its
  own `role="status"` line. A string `cellClassName` applies to the placeholder cells too (a function needs a row,
  so it does not). The toolbar and pager wait for the rows, as before; only a server Search box (`searchBox`) stays.
- **Rows on screen:** they stay, dimmed and not clickable, with `aria-busy` on the frame, after 150 ms (a quick read
  shows no flash). `loadingComponent` replaces this treatment with an overlay of your own.

`Skeleton` and `Spinner` stop animating under `prefers-reduced-motion: reduce`.

## Row selection (`selection`)

```tsx
const [ids, setIds] = useState<string[]>(saved);

<MasterDataGrid
  data={rows}
  config={{
    schema,
    getRowId: (row) => row.id,
    selection: {
      enabled: true,
      selectedIds: ids,
      onSelectionChange: (_rows, selectedIds) => setIds(selectedIds),
    },
  }}
/>
```

The selection is a set of row ids. Folding a group, turning a page or searching never changes it.

- **`onSelectionChange(rows, ids)`** gets the whole selection on every change, not only what is on screen.
  - `ids` are all selected ids, in no set order. They include ids whose row is not in `data`: another page of a
    server-paged list, or a row that was deleted since. Save these.
  - `rows` are the selected rows in `data`, in that order.
- **Pass `getRowId`.** Without it an id is a position, so on a server-paged list a tick on one page also ticks the same
  line of the next.
- **`selectedIds`** makes the app own the selection: the grid shows exactly these, so update them in the callback.
  `defaultSelectedIds` only sets the start.
- **Select-all** sets or clears the selectable rows of the page, those in folded groups included, and leaves every other
  row as it is. During a search that is the rows that match. A row that `rowSelectable` locks keeps its tick.
- **"n of m selected"** in the footer counts the selected rows among those the grid holds and the search leaves.

## Grouping (`grouping`)

```tsx
grouping: { enabled: true, groupBy: ["category"] },
```

The rows of each value of `groupBy` get a header that folds and opens them. More than one column nests the groups.

- **What is open.** `expanded` is read once: `true` for every group, or a record of ids (`<column id>:<value>`, and
  `category:A>shelf:x` for a nested group). The default is all folded.
- **Open groups from outside.** With `expanded` and `onExpandedChange` together the app owns what is open: the grid always
  shows `expanded`, and calls the callback when a header is clicked. The record it gives may also hold row ids; pass it
  back as it is. `onExpandedChange` alone only listens.

  ```tsx
  const [expanded, setExpanded] = useState<Record<string, boolean> | true>({});

  <Button onClick={() => setExpanded(true)}>Open all</Button>
  // grouping: { enabled: true, groupBy: ["category"], expanded, onExpandedChange: setExpanded }
  ```

  `true` opens every group there is now. Folding one turns it into a record of the groups in the list at that moment, so
  groups that come back later, after a filter of your own or on another page, are folded. To keep them open, set the
  record yourself, with the ids of all your groups.
- **A search opens the groups.** While the Search box has text, the groups that hold a match are open, whatever
  `expanded` says, and the others are gone. A group folded meanwhile stays folded until the text or `expanded` changes.
  Clearing the box brings back what was open before. `onExpandedChange` hears nothing of this. A column filter opens no
  group, and neither does the local search of a grid with `manualFiltering`.
- **A server search (`searchBox`) opens them once its rows are in.** A grid that gets its rows with the URL needs nothing
  for that. An app that fetches them itself sets `loading` from the moment the search changes until the rows are there,
  but not while it refreshes rows that are already right. Without `loading` the groups open at once, over the old rows.
- **`hideNullGroups`** hides the header of the rows without a value to group by. No click and no search opens them then:
  they show only when `expanded` is `true` or names their group (`category:null`).
- **Counts count rows.** The total, "n of m selected" and the number in a header never count headers. With `rowCount`
  the total is yours. A page of a client-paged grid is still counted in lines, headers included, so opening a group can
  add a page.
- **Tick a whole group.** `selection.groupCheckbox: true` puts a checkbox in every header. It sets the group's rows that
  are in the list at that moment, so during a search only those that match. Its name is the `column.selectGroup`
  resource, `Select group {group}`, with the group's value or its `groupLabelField` label, also beside a header of your
  own. It is left out with `mode: "single"`, and on a group that `hideGroupParentRows` draws
  as its parent row, which has a checkbox of its own.
- **Keyboard.** Each header is a button. Tab reaches it, and Enter and Space open and fold it. A screen reader hears its
  label and count, and whether it is open. A click anywhere on the header row still works. With `groupCheckbox` the
  checkbox comes first. The group without a value shows an icon and is named by the `table.noGroupValue` resource,
  "No value", which is also its name in `Select group {group}`. A parent row that `hideGroupParentRows` draws gets a
  toggle named after its group, with `aria-expanded`.
- **Your own header.** `renderGroupLabel` returns what a header says, in place of the value and the count. The grid
  draws its button and arrow around it, so the header still works with the keyboard. Return text or icons, never a
  button or a link: it sits inside a button. It gets `label`, `hasValue`, `groupValue`, `subRows`, `subRowCount`,
  `isExpanded` and `depth`. `label` is the group's name as the grid gives it: its `groupLabelField` label or its value,
  or "No value" (`table.noGroupValue`) for the group without a value. There `hasValue` is `false` and `groupValue` is
  `"null"` or `""`, so show `label` rather than `groupValue`. `subRows` holds the group's rows that are in the list at
  that moment, so during a search only those that match. Count "5 of 7" from your own data.

  ```tsx
  import type { GroupingConfig } from "@ayasofyazilim-clomerce/ui/custom/master-data-grid";

  // grouping: { enabled: true, groupBy: ["category"], renderGroupLabel }
  const renderGroupLabel: GroupingConfig["renderGroupLabel"] = ({ label, subRowCount }) => (
    <span>{`${label} · ${subRowCount}`}</span>
  );
  ```

  `groupFallbackRenderer` is deprecated. It draws the whole header with no button of the grid's own, so it gets no
  keyboard support unless you draw your own button. Use a `button` with `aria-expanded={isExpanded}` whose click calls
  `toggle` and stops propagation, since a click on the row toggles too. `renderGroupLabel` wins when both are set.
- **Not with `enableVirtualization`**, which draws no group headers.

## Tree rows (`subRows`)

With `subRows`, a row may carry child rows of the same shape. They are drawn under it, indented, with a toggle in one column. A grid without `subRows` renders the same rows as before (apart from the checkbox change listed under "Changed defaults"): `src/test/master-data-grid-unchanged-markup.test.tsx` pins its markup.

```tsx
<MasterDataGrid
  data={fields}
  config={{
    schema,
    localization,
    subRows: {
      getSubRows: (field) => field.children,
      expanderColumn: "key",
      labels: { expand: t("Expand"), collapse: t("Collapse") },
    },
  }}
/>
```

| Option | Purpose |
| --- | --- |
| `getSubRows(row)` | A row's children: `undefined` or `[]` for a leaf. |
| `expanderColumn` | The id of the column that carries the toggle and the indentation. |
| `defaultExpanded` | The rows expanded on first render and after Reset: `true` for every row, or a record keyed by row id. The default is all collapsed. |
| `indent` | rem per depth level. The default is `1.25`. |
| `labels` | `{ expand, collapse }`, the toggle's accessible names. The defaults are "Expand row" and "Collapse row". |

How tree rows behave:

- **Row ids.** Without `getRowId`, ids follow the path: `0`, `0.1`, `0.1.0`. A `getRowId` you pass is used as it is, so it must be unique at every depth (its `index` counts within the parent). `defaultExpanded`, `selection.selectedIds` and `defaultSelectedIds`, and row editing are all keyed by these ids.
- **Toggle.** A row with children gets a button with `aria-expanded`. A leaf gets a spacer of the same width, so the column's values line up at every depth.
- **Selection.** Each row selects on its own: selecting a parent does not select its children. When `rowSelectable` returns false, the row gets no checkbox at all (a flat grid shows a disabled one). `onSelectionChange` and the table actions get every selected row at any depth, including the children of a collapsed parent.
- **Sorting** orders siblings within their parent. With `serverSorting` the server sends them in order.
- **Paging.** A page holds `pageSize` top-level rows together with their children.
- **Virtual mode** draws the children too.
- **These stay top-level, as today:**
  - **Export:** CSV, Excel and JSON export the top-level rows.
  - **Row counts:** the pager's total, its page count and its "N of M selected" count all count top-level rows.
  - **Filtering:** column filters and the search test top-level rows. A matching row keeps all its children; a row that does not match hides them.
- **Editing.** `editing.onRowSave` gets the edited row at any depth. `onDataChange` rewrites top-level rows only, because the grid cannot write into your `children`. Save a child's edits through `onRowSave`.
- **Not with grouping or expansion detail rows.** `grouping.enabled` and `expansion.renderContent` both draw rows of their own and share one expanded state, so neither combines with `subRows`. The types refuse both combinations. A config that gets past the types logs one warning in development and renders as if `subRows` were absent.

## Row events (`rowEvents`)

Opt-in callbacks that report the row under the pointer. The handlers attach to a row only when you pass them, in normal and virtual mode, so a grid without `rowEvents` gets no handlers and no `data-row-click-ignore` attributes. The select and actions cells carry `data-row-click-ignore` only when `onRowClick` is given.

```tsx
<MasterDataGrid
  data={rows}
  config={{
    schema,
    rowEvents: {
      onRowHover: (row) => setHovered(row), // row, or null when the pointer leaves
      onRowClick: (row) => setSelected(row),
    },
  }}
/>
```

| Option | Purpose |
| --- | --- |
| `onRowHover(row)` | Called with the row on mouse enter and with `null` on mouse leave. |
| `onRowClick(row)` | Called when a row is clicked. |

`onRowClick` is not called when the click starts inside `a`, `button`, `input`, `select`, `textarea`, `label`, `[role=checkbox]`, `[role=menuitem]` or `[data-row-click-ignore]`. Put `data-row-click-ignore` on any custom control that should keep its click to itself. With tree rows (`subRows`), a child row reports the child.

## Memoized rows (`memoizeRows`)

By default every body row, and every cell in it, re-renders whenever the grid does: one ticked checkbox re-renders the whole table. With `memoizeRows: true` a row re-renders only when something it tracks changes. Off (the default), the grid renders exactly as before; on, the markup is the same (`src/test/master-data-grid-memoize-rows.test.tsx` checks both).

```tsx
<MasterDataGrid data={rows} config={{ ...config, memoizeRows: true }} />
```

Set it once, when the grid is written. Turning it on or off at runtime swaps every row for a different component, so every row remounts and its cells lose their local state, such as an edit in progress or an open menu.

**What is tracked:** the row's data, selection, expansion and depth, and, per cell, the column's definition, visibility, pinning, size, filter value, sort and grouping. In full:

A TanStack row object is reused while its selection or expansion changes inside the table, so a row is not compared by its object alone. On every render the body resolves, per row, what the row draws from and compares that:

| Input | Why |
| --- | --- |
| The row object and its `original` | A data change makes new row objects. |
| Its id, index, depth and parent id, and whether it is a grouped child | Grouping rewrites depth and parent on the same row object; a grouped child's first cell is indented. |
| Selected, some sub-rows selected, all sub-rows selected, can select | The checkbox, `data-state="selected"`, and any cell that shows them. `rowSelectable` is called again every render, so it may read outside state. |
| Expanded, can expand | The tree toggle and the expansion detail row. |
| The resolved `rowClassName` and each cell's resolved `cellClassName` | Called again every render, so they may read outside state; the row re-renders only when a resolved string changes. |
| Per visible cell: its column, pinned side, sticky offset and size | The column set, order, visibility, pinning and sizes. A column object is new whenever the column definitions are rebuilt. |
| Per visible cell: its column's filter value, sort direction and grouped state | For a cell that shows them. A row that still passes a filter keeps its row object, and so does every row under a manual sort or a grouping state with no grouped row model. |
| Its entry in the editing rows | Starting, changing or ending an edit to that row. |
| `rowEvents.onRowHover` and `onRowClick`, by identity | The row's handlers. |
| `subRows`' expander column, indent and labels, by value | The tree cell. |
| `expansion.renderContent`, `editing.enabled`, `expansion.enabled` | The detail row and the cell borders. |

**What is not tracked:** anything a cell reads through `getContext().table` (another column's state, other rows, the global filter, `table.getState()`), column facets (`getFacetedUniqueValues` and the like), refs and module variables. A cell that renders from any of these is not re-rendered when it changes: do not use `memoizeRows` with such cells. React state or context a cell subscribes to is fine: a context change re-renders its readers whatever the memo says.

**Callbacks a skipped row does not call again.** These run while a row draws, so for a row the memo skips they are not called at all. Each must return the same thing for the same row, or its containing object must be a new one when what it returns changes: a new `rowActions` array, `expansion` object or `customRenderers` object rebuilds the columns and re-renders every row, and a new `editing` object re-renders every row without rebuilding the columns (cells stay mounted), whereas a new function inside an unchanged object does neither, and the memoized rows keep what they drew:

- `rowActions[].hidden`, `rowActions[].disabled`, `rowActions[].label` and `rowActions[].render`;
- `editing.isRowEditable`, `editing.isColumnEditable` and `editing.cellLabel`;
- `expansion.renderContent`;
- `customRenderers`.

`rowClassName`, `cellClassName` and `selection.rowSelectable` are the exception: they are called for every row on every render, so they may read outside state.

For the memo to help, keep these stable across the renders where they do not change, or every row re-renders (correct, but no faster):

- `columns`, `schema`, `t`, `localization`, `dateOptions`, `customRenderers`, `cellClassName`, `rowActions`, `rowActionsDisplay`, `expansion`, `columnOrder`, `columnVisibility`, `schemaColumns` and `grouping.groupBy`: the grid rebuilds its column definitions when any of them changes identity, and every column object with them. That draws every row again; with `getRowId` its cells stay mounted, without it they mount again. Of `editing` only `enabled`, `mode` and `booleanEditor` rebuild the columns. Its callbacks, `getRowId` and the `onDataChange` prop are read when they run, so they may be written inline; an `editing` object written inline then re-renders every row on each render (correct, cells stay mounted, but no faster).
- `rowEvents.onRowHover` and `rowEvents.onRowClick`: memoize the handlers (`useCallback`, or a `useMemo` for the whole `rowEvents` object) outside anything that changes with the selection. A `rowEvents` object rebuilt with the rest of the config on every tick re-renders every row.
- `expansion.renderContent`.

`selection.rowSelectable`, `selection.selectedIds`, `rowClassName` (as a function), `subRows` and the `config` object itself may be new every render: the row compares what they resolve to.

A new `data` array re-renders every row, even when one row changed: TanStack builds new row objects for it.

## Windowed rows (`windowedRows`)

For a large row set (thousands of rows) where every change repaints the whole table, such as a hover highlight. With
`windowedRows` set, only the body rows in the scroller's view, plus `overscan` rows each side, are in the DOM; hidden
spacer rows keep the table at its full height. The table, header and rows keep the normal markup, so cells look exactly
as without it. The grid sets no height of its own: it is scrolled by an ancestor.

```tsx
<div className="h-dvh overflow-y-auto">
  <Filters />
  <MasterDataGrid
    data={results}
    config={{
      ...config,
      enablePagination: false,
      getRowId: (row) => row.id,
      memoizeRows: true,
      windowedRows: { keepMountedIds: pinnedId ? [pinnedId] : undefined },
    }}
  />
</div>
```

| Option | Purpose |
| --- | --- |
| `estimateSize` | A row's height in px until it is measured. Default 36, a normal-mode row. |
| `overscan` | Rows drawn beyond the visible ones, each side. Default 12. |
| `scrollElement` | `() => HTMLElement \| null`: the element that scrolls the table. See the scroller rules below. |
| `keepMountedIds` | Row ids, as `getRowId` yields them, drawn wherever the window is (a pinned row, say). |

**The scroller.** Without `scrollElement` (or when it returns `null`), the grid walks up from its table body to the
nearest element whose computed `overflow-y` is `auto`, `scroll` or `overlay` and whose content is taller than it, and
uses the page when there is none. An `overflow: auto` element that grows with its content never scrolls, so it is passed
over: the grid's own table wrapper is one. The choice is made again when the table, the scroller or the content above
the grid changes size. Content above the grid inside the scroller (filters, banners) is allowed: the offset of the
table body is measured and kept current. Pass `scrollElement` when the scroller is known, such as a ref on your
scrolling `div`.

**Rows.** Heights are measured, so rows of different heights are fine; a row's expansion row counts as part of it.
Tree rows, `rowEvents`, `memoizeRows`, `rowClassName`, `cellClassName`, expansion rows, selection and select-all work
as without it; expanding or collapsing rows keeps the scroll position. The table carries `aria-rowcount` (the rows in
the model plus the header row) and each drawn row its `aria-rowindex` (the header row is 1); spacer rows are
`aria-hidden`.

**Keyboard.** The row that holds focus stays drawn when it is scrolled out of view, so focus is never dropped. Rows that
are not drawn cannot be reached with Tab, though: turn the mode on only for large row sets, where drawing every row is
the problem.

**Limits.**

- With pagination on (the default, 10 rows a page) the window holds one page and `aria-rowcount` counts it. Turn
  pagination off, or raise `pageSize`, for a large set.
- `enableVirtualization` wins when both are set, and `grouping.enabled` draws the normal body.
- The server renders the spacer only; rows draw once the client has found the scroller.
- The header sticks to the nearest scroll container, the table wrapper. When an ancestor scrolls, it does not stick,
  as without `windowedRows`.

## Cell editing (`editing.mode: "cell"`)

In cell mode every editable cell shows its editor at once, with no Edit button. Changes collect per row, and each changed row saves on its own. It fits a matrix, such as roles × permissions:

```tsx
// Outside the component: these must keep their identity (see "Memoized rows").
const schema = {
  type: "object",
  properties: {
    role: { type: "string", title: "Role" },
    read: { type: "boolean", title: "Read" },
    write: { type: "boolean", title: "Write" },
    export: { type: "boolean", title: "Export" }, // retired
  },
};
const columns = [
  // a greyed header for the retired column
  { id: "export", extendHeader: false, header: () => <span className="text-muted-foreground">Export</span> },
];

function Permissions({ initialRows }: { initialRows: RoleRow[] }) {
  const [rows, setRows] = useState(initialRows); // keep the rows in state
  const [unsaved, setUnsaved] = useState(false); // e.g. for a leave guard

  return (
    <MasterDataGrid
      data={rows}
      onDataChange={setRows}
      config={{
        schema,
        getRowId: (row) => row.id,
        columns,
        pinning: { left: ["role"] },
        // getRowId and the editing callbacks may be written inline.
        editing: {
          enabled: true,
          mode: "cell",
          booleanEditor: "checkbox",
          cellLabel: (column, row) => `${column}, ${row.role}`,
          // A role may drop the retired permission but not gain it.
          isColumnEditable: (columnId, row) => columnId !== "role" && (columnId !== "export" || row.export),
          onRowSave: async (row, changes) => (await save(row.id, changes)).ok, // false keeps the changes
          onDirtyChange: (rowIds) => setUnsaved(rowIds.length > 0),
        },
      }}
    />
  );
}
```

- **A changed row** shows Save and Cancel, and carries `data-dirty="true"` and the `bg-warning/10` tint, pinned cells included. An unchanged row shows neither. Changing a value back to the one the row was loaded with drops that change. A row with no change left is clean again, and `onDirtyChange` hears about it. A row with an unfinished date or an invalid value counts as changed too, so the user can cancel it and your navigation guard knows of it. This needs `getRowId`: without it, a row with only an unfinished or invalid cell is not marked, because an app that draws on `onDirtyChange` would then mount the cells anew while the user types.
- **Saving.** `onRowSave` gets only the changed keys. An editor sends its last keystroke when it loses focus, so a Save clicked right after typing takes it. While the save runs, the row's editors, Save and Cancel are disabled; other rows stay editable. Return `false`, or reject, to keep the changes (for example when the save failed), and show the error yourself. After a save the grid writes the changes into the current rows through `onDataChange`; with tree rows it reaches only top-level rows (see [Tree rows](#tree-rows-subrows)), so refresh your data after a sub-row's save. If you or your reload replace the row with a new object during the save, an edited field whose value differs there keeps that value. If you change that field in the same row object in place, the typed value is still written. When nothing is left to write, `onDataChange` is not called (after a sub-row's save it still is). Without `onDataChange`, a cell shows the old value until your data refreshes.
- **Unfinished and invalid cells.** A row is not saved while one of its cells holds an invalid value or a date that is half typed or does not exist, in both modes: Save shows the problem on the cell, moves the focus there, and calls neither `onRowSave` nor `onDataChange`. The picker turns 31 February into the 28th when the user leaves it; Save asks about that once, and the next Save sends what the cell shows. The texts are `validation.*` in your resources; in `validation.dateImpossible` and `validation.dateAdjusted`, `{typed}` is what the user typed and `{date}` what the cell shows now. A value that was loaded invalid blocks nothing until the user changes it. A cell that leaves the page with a problem (a filter, another page, a hidden column, a virtual row that scrolls away) takes its change with it; a day the picker changed is kept, as the cell showed it.
- **Reloading after a save.** If you reload the rows in `onRowSave`, await the reload and leave out `onDataChange`: the cells keep the typed values until the fresh rows are there. With both, the grid can still put old rows over the reload when it has not received the fresh ones yet:
  - rows set in `startTransition` or shown through `useDeferredValue`;
  - a cache that notifies later, as TanStack Query does by default (`setTimeout(callback, 0)`);
  - a grid that a skeleton replaces during the reload;
  - a sibling that suspends in the grid's `Suspense` boundary during the reload;
  - a grid inside a hidden `<Activity>`.
- **What can be edited.** `isRowEditable(row)` and `isColumnEditable(columnId, row)` decide it per cell. Both get the row as it was loaded, not as edited, so a box a row may only clear can be ticked again before saving. `isColumnEditable` applies in row mode too: an open row shows a column it rejects as read-only. To change the rules, pass a new `editing` object (with `memoizeRows`, a new function inside the same object isn't seen). A row with changes that `isRowEditable` then rejects keeps Cancel but not Save, so its changes can still be dropped.
- **Checkboxes.** `booleanEditor: "checkbox"` edits every boolean cell of the grid with a checkbox instead of a switch. A boolean cell that can't be edited shows a disabled checkbox rather than the yes and no badges. A toggle, checkbox or switch, reaches the row at once. Text, number, choice and date cells keep their short delay, and send it when they lose focus.
- **Names.** `cellLabel(columnLabel, row)` names each editor, so a screen reader, and a test, tells the rows apart. Without it an editor is named after its column.
- **Custom editors.** A `customRenderers` editor gets `disabled` while its row saves; honour it, or a change made then is dropped with the saved row. The grid does not know whether such an editor holds a wrong value: call `onUpdate` with valid values only, or check them in `onRowSave` and return `false`.
- **Leaving the page.** The grid doesn't block navigation. Use `onDirtyChange` to turn on your app's navigation guard while rows have changes.
- **Known limits.** A row that leaves the data (a reload, a filter) keeps its changes, and `onDirtyChange` keeps reporting it, until it is saved or cancelled. A date can't be emptied: the box shows the last whole date again, which can be one the user only passed through while deleting. A number that was loaded with a value can't be emptied either, nor can an optional email, URL, UUID or a text with `minLength`: the empty cell is invalid and holds its row back until the user enters a value or cancels. The edit-actions column's header reads `column.edit` in both modes. New data for a date cell remounts its editor, which loses focus and any partly typed date. Pass `getRowId` when rows can be edited: without it, a saved value is not shown until the next load if another field of its row changed during the save, and unsaved changes stay at their position when a reload moves the rows.

## Row actions (`rowActions`)

An action is a `label` with `onClick`, a `type: "dialog"` with its content, or a `render` function. `render` may return
any node. What the row menu does with it:

| `render` returns | In the menu |
| --- | --- |
| One element that passes its props and `ref` on to its DOM node: a `<button>`, a link, `Button` | The element is the menu item, with the item's look |
| Anything else: `ConfirmDialog`, a component that passes nothing on, a fragment, a string | A menu item goes around it. Enter or Space clicks the **first** button or link inside |
| `DropdownMenuItem`, `DropdownMenuCheckboxItem` or `DropdownMenuRadioItem` itself | It is the menu item; the action's `disabled` and `className` are added to it, and its own `ref` still works |
| A group around menu items: `DropdownMenuRadioGroup`, a `<div>` with items in it | It is used without an item around it, and the arrow keys stop on its items only. The action's `disabled` covers all of them; its `className` does not reach them: set it on the items |
| A component with a menu item or submenu inside that passes none of its own props on to it | It is used without an item around it. The action's `disabled` covers it; its `className` does not reach it: set it on the item |
| `null`, `undefined`, `false` | No item |

```tsx
rowActions: [
  {
    id: "delete",
    render: (row) => (
      <ConfirmDialog
        type="with-trigger"
        title={`Delete ${row.name}?`}
        description="This cannot be undone."
        triggerProps={{ children: "Delete", variant: "ghost" }}
        confirmProps={{ onConfirm: () => remove(row.id), closeAfterConfirm: true }}
      />
    ),
  },
];
```

- The menu stays open after a `render` action. When a dialog in it closes, focus is on the menu item again.
- What `render` returns may change while the menu is open, for example from a `Button` to a `DropdownMenuItem`. If it had
  focus, the new item gets it; for a group that is its first item. When nothing takes its place, focus stays in the menu.
- `disabled` on a group, or on a component that brings its own menu item, greys it out and makes it `inert`: the mouse
  and the keyboard skip it, and so do screen readers. To keep the items readable as disabled ones, set `disabled` on them.
- With two buttons in one action, the keyboard reaches only the first: make them two actions. A component whose `<label>`
  holds a hidden file input does nothing on Enter: use a button that opens the file dialog.
- A component that passes nothing on, or a group, mounts twice each time the menu opens, because the grid tries it as the
  menu item first. Don't start requests or timers when it mounts.
- A component that passes its props on must keep one root element. If it swaps its root for another while the menu is
  open, the grid does not notice until the row renders again, and the arrow keys can fail until then.
- A component that passes its props on to a menu item (`(props) => <DropdownMenuItem {...props} />`) holds the arrow keys
  on that item. Return the `DropdownMenuItem` from `render` itself, or don't pass the props on.
- With `getRowId`, an open row menu or row dialog stays open when the list refreshes or `rowActions` is a new array, and
  follows its record. It closes when the record leaves the page. Call `close()` in a dialog action's `children` when its
  work is done. Without `getRowId`, a new `rowActions` array rebuilds the columns and closes an open menu or dialog: keep
  it stable.
- To change `preventClose` while the dialog is open, use `setPreventClose` from the content: a new `preventClose` on the
  action mounts the dialog again, which closes it.
- Return a component instead of calling hooks in `render`, or in another renderer (`cell`, `header`, `footer`,
  `customRenderers`). With `getRowId`, and always in headers and footers, one that calls hooks itself is mounted again
  only when its source text differs, so swapping it for one with the same text but other hooks throws. State from hooks
  called directly in a menu `render` lasts as long as the menu is open: keep state that must last somewhere else.

## Common mistakes

- No `getRowId` when rows need stable identity (selection, expansion, editing across pages). Index-based ids shift when data changes.
- A `getRowId` that returns the index, also with a prefix. The grid takes the position for the record, so after a refresh an open menu, dialog or focused button can act on another record. Return the record's own id, or leave `getRowId` out.
- No `getRowId`, and a config that stays the same while the data refreshes: nothing mounts again, so an open menu, dialog or focused button acts on the record that took the position. Pass `getRowId`.
- With `getRowId`, a renderer that copies `value` into `useState`: its cell stays mounted, so it keeps the old value. Update the state when `value` changes, or draw `value` itself.
- Two unprefixed paginated grids on one page: they share `skipCount` and `maxResultCount`, so paging or resetting one moves the other, and a right-side panel Clear in either removes both grids' filters and page (only `maxResultCount` stays).
- Spreading `filters` from `getGridUrlParams` into an API call: a date range arrives as one `{ from, to }` object. Spread `query`.
- Prefix grid whose server page omits `pageSize` from `getGridUrlParams`: the server falls back to 10 and disagrees with the grid.
- Combining `urlState: "none"` with `emptyComponent` (see above).
- A tree grid (`subRows`) whose `getRowId` repeats across depths, such as one built from the `index` argument: a parent and a child can then share an id, and select, expand and edit together.
- React Compiler (library maintainers): components under `components/` that read TanStack table props must start with `"use no memo"`. `src/test/master-data-grid-no-memo.test.ts` enforces it.
