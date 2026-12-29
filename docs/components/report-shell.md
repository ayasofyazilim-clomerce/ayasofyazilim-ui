# ReportShell

`ReportShell` and `ReportPart` from `@ayasofyazilim-clomerce/ui/custom/report-shell` are the frame of a report page: a title, the filters of the whole report, one or more tables, the downloads, and the error states, on a desktop and on a phone.

## When to use

- A page that shows one or more tables of the same filtered data, with downloads.
- Not for one list with its own filters: `MasterDataGrid` has `serverFilters` for that.

The page keeps the data, the calls, the filter values and the URL. The frame fetches nothing, pages nothing and prints nothing.

## A summary

Not paged by the server, two tables, the first with a total row. The grids keep their own toolbar and export off, and the total comes from a column's `footer`.

```tsx
"use client";

import {
  ReportPart,
  ReportShell,
} from "@ayasofyazilim-clomerce/ui/custom/report-shell";
import { MasterDataGrid } from "@ayasofyazilim-clomerce/ui/custom/master-data-grid";
import type { MasterDataGridConfig } from "@ayasofyazilim-clomerce/ui/custom/master-data-grid/types";

// The page's own, not part of the library: `baseConfig` is what all its grids
// share (`localization`, `schema`, texts), `startDownload` calls its server.
declare const baseConfig: MasterDataGridConfig<Row>;
declare function startDownload(key: string): Promise<void>;

type Row = { name: string; amount: number };

// No search, filters, column menu or export of the grid's own: the frame has them.
const plain = {
  enableSearch: false,
  enableFiltering: false,
  enableColumnVisibility: false,
  enableExport: false,
  enableRowCount: false, // the part shows a count
  enablePagination: false,
  urlState: "none",
} as const;

export function Summary({
  overdue,
  months,
  total,
  filters,
  filterCount,
}: {
  overdue: Row[];
  months: Row[];
  total: number;
  filters: React.ReactNode;
  filterCount: number;
}) {
  return (
    <ReportShell
      title="Finished work"
      subtitle="Site 4"
      filters={filters}
      filterCount={filterCount}
      downloads={[
        { key: "xlsx", label: "Excel" },
        { key: "csv", label: "CSV" },
      ]}
      onDownload={(key) => startDownload(key)}
      downloadErrorText={() => "Too many rows, shorten the period"}
    >
      <ReportPart title="Overdue" count={overdue.length}>
        <MasterDataGrid
          data={overdue}
          config={{
            ...baseConfig,
            ...plain,
            columns: [
              { id: "name", accessorKey: "name", footer: () => "Total" },
              { id: "amount", accessorKey: "amount", footer: () => total },
            ],
          }}
        />
      </ReportPart>
      <ReportPart title="By month">
        <MasterDataGrid data={months} config={{ ...baseConfig, ...plain }} />
      </ReportPart>
    </ReportShell>
  );
}
```

The page works the total out. The footer also shows on every client page and under "no results", and it is not dimmed while the grid is `loading`.

## A history

One table, paged and sorted by the server, with the report's filters outside the grid.

```tsx
<ReportShell title="History" filters={<MyFilterChips />} filterCount={2}>
  <ReportPart
    aria-label="History"
    error={failed ? "Could not load" : undefined}
    onRetry={reload}
  >
    <MasterDataGrid
      data={rows}
      config={{
        ...baseConfig,
        rowCount, // turns paging by the server on
        serverSorting: { defaultSort: { id: "finishedAt", desc: true } },
        loading, // keep passing the old rows while the new ones load
        enableSearch: false,
        enableFiltering: false,
        enableColumnVisibility: false,
        enableExport: false,
      }}
    />
  </ReportPart>
</ReportShell>
```

- **Drop `skipCount` when a filter changes.** The filters are outside the grid, so the grid can't go back to page 1 by itself.
- For a page size other than 10, give `urlState: { omitPageSize: true }` and `pageSize`. The server page passes the same `pageSize` to `getGridUrlParams`, and with `serverSorting` the same `defaultSort` too.
- `enableSorting: false` on the columns the server can't sort.

## Several tables

- One grid without a prefix at most: give the others `urlState: "none"` or their own `{ prefix }`, or they fight over the page.
- Leave `rowCount` out for a table that is paged in the browser.
- Keep each table's array stable (`useMemo`, or the state it came in). A replaced array takes a table that is paged in the browser back to page 1.
- `t` replaces all of a grid's texts, so spread `useMasterDataGridResources()` first to change `"table.noResults"` to "Nothing in this period".
- `pinning.left` keeps a first column in view; `pinning` replaces the default `right: ["actions"]`.

## Filters

Pass your own controls, keep their values, and give the number that are set as `filterCount`.

- 768 px and wider: the controls are in one wrapping row, lined up at the bottom. A control that is full width by itself, such as `MultiSelect` or `Combobox`, takes a row of its own: wrap it, for example in `<div className="w-full md:w-56">`, which keeps it full width in the sheet.
- Narrower: a "Filters (2)" button opens the same controls in a sheet from the bottom. While the sheet is open, the row does not draw them. When the sheet closes after a phone was turned, both hold them for about 300 ms, until the sheet has slid away.
- CSS decides what is visible, so the server's HTML is right on a phone too. The wide copy leaves the page only after mount: **on a phone the controls mount once before that**, and a control that fetches on mount does so then.
- When a wide window becomes narrow, an open editor in the row closes. Its value is safe, because the page owns it; a half-typed value is lost.
- An open sheet stays a sheet when a phone is turned.

## Downloads

- 768 px and wider: one button for each entry. Narrower: one "Download" menu, or a plain button when there is one entry.
- One download runs at a time. Return a promise from `onDownload` to keep the button busy until it settles; return nothing when it is done at once. "Downloading {0}" is read out only for a download that returns a promise.
- A thrown error or a rejected promise shows a text under the title. The raw error goes only to `downloadErrorText`.
- An app adds PDF as one more `downloads` entry.
- Use `downloadsNote` for what a person should know before downloading, such as "Files are in English only."

## Props

`ReportShell`

| Prop | Type | Default | Notes |
| --- | --- | --- | --- |
| `title` | `ReactNode` | required | |
| `subtitle` | `ReactNode` | | |
| `headingLevel` | `1`–`6` | `2` | An `h2`, as `AppShell` may already draw the `h1`. The parts get the next level. |
| `filters` | `ReactNode` | | Without it there is no button and no row. |
| `filterCount` | `number` | `0` | `0` shows "Filters" without a number. |
| `downloads` | `{ key, label }[]` | `[]` | |
| `downloadsNote` | `ReactNode` | | A short text under the downloads, which also describes their buttons. Without downloads it is not shown. |
| `onDownload` | `(key) => void \| Promise` | | |
| `downloadErrorText` | `(error, key) => string` | `labels.downloadFailed` | |
| `labels` | `ReportShellLabels` | English | See below. |
| `className` | `string` | | |

`ReportPart`

| Prop | Type | Default | Notes |
| --- | --- | --- | --- |
| `title` | `ReactNode` | | Without it, give `aria-label`. |
| `count` | `number \| string` | | Shown next to the title. |
| `headingLevel` | `1`–`6` | the shell's + 1 | `3` outside a shell. |
| `error` | `ReactNode` | | Takes the content's place; the filters and the other parts stay. |
| `onRetry` | `() => void` | | Without it there is no Retry button. |
| `retryLabel` | `string` | `labels.retry` | |
| `className` | `string` | | |

`labels` (every one is optional; in `filtersWithCount`, `{0}` is `filterCount`, and in `downloading` it is the download's `label`):

| Key | Default |
| --- | --- |
| `filters` | `"Filters"` |
| `filtersWithCount` | `"Filters ({0})"` |
| `closeFilters` | `"Close"` |
| `download` | `"Download"` |
| `downloading` | `"Downloading {0}"` |
| `downloadFailed` | `"The download failed. Try again."` |
| `dismissError` | `"Dismiss"` |
| `retry` | `"Try again"` |

## Accessibility

- Each part is a `section` named by its heading.
- A busy button keeps the focus (`aria-disabled`, not `disabled`), and a status line says that the download started.
- When Retry or a pager button goes away because a part's error appears or clears, the part's heading takes the focus.
