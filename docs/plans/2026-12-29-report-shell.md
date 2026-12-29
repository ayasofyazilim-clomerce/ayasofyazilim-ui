# Plan: a frame for report pages

2026-12-29. Status: the owner chose option A (Decisions) and its own code; waits for an independent review. No code yet.

## Goal

A report page gets the same frame in every app: title, filters, one or more tables, downloads, and its empty and error states, on a desktop and on a
phone. The app keeps its data, its calls, its filter values and its URL.

Done when an app can build both of these without layout code of its own:

1. A summary: not paged by the server, two tables, the first with a total row.
2. A history: one table paged by the server, sorted by the server, with filters.

## Context

What `MasterDataGrid` already does, so the frame does not:

| Need | Already there |
|---|---|
| Total row | a column's `footer` (`components/table/grid-footer.tsx`) |
| Paging by the server, in the browser, or none | `manualPagination` with `rowCount`; `urlState: "none"`; `enablePagination: false` |
| Several tables, one of them in the URL | `urlState: "none"` on the others |
| Loading that keeps the old rows | `loading` (rows stay, dimmed) |
| "Nothing in this period" with the filters kept | `t["table.noResults"]` |
| Sticky first column | `pinning.left` |

The grid's own `serverFilters` chips sit inside one grid. A report's filters belong to all its tables, so they need a place outside the grids.

`AppShell` may already draw a hidden `h1` (`src/custom/app-shell/index.tsx:2764`). The report title must therefore be able to be an `h2`.

## Approach

A new module, `src/custom/report-shell.tsx`, with two components (option A below):

```tsx
<ReportShell
  title="Finished work"
  subtitle="Site 4"
  titleLevel={2}
  filters={<MyFilterChips />}
  filterCount={2}
  downloads={[{ key: "xlsx", label: "Excel" }, { key: "csv", label: "CSV" }]}
  onDownload={(key) => startDownload(key)}
  downloadErrorText={(error, key) => "Too many rows, shorten the period"}
>
  <ReportPart title="Overdue" count={11}>
    <MasterDataGrid ... />
  </ReportPart>
  <ReportPart title="By month" error={failed ? "Could not load" : undefined} onRetry={reload}>
    <MasterDataGrid ... />
  </ReportPart>
</ReportShell>
```

- **Filters.** The page passes its own controls, their values and the count. Wide: one wrapping row. Below 768 px: a "Filters (2)" button that opens
  the same controls in a sheet from the bottom. They are drawn in one place at a time, never twice.
- **Downloads.** Wide: one button for each entry. Below 768 px: one "Download" menu. `onDownload` returns a promise. While it runs, its button is busy
  and the others wait. When it fails, the text shows under the title row and is read out; the raw error is never shown.
- **Parts.** A heading, a count and the content. With `error`, the message and a Retry button take the content's place; the filters and the other
  parts stay.
- **Not in the frame:** filter values, URL, paging, fetching, the download call, Print. An app adds PDF as one more `downloads` entry.
- Every text is a prop with an English default (`labels`). Theme tokens only.

## OSS and own parts used

`Button`, `DropdownMenu`, `Sheet` with `ResponsiveSheetContent`, `Spinner`, `useIsMobile`, lucide icons: all in this library. No new dependency.

## Custom code

About 300 lines (an estimate): the two components, the download states and the switch to the phone layout. It is layout for our own parts; no installed
library offers it. **Approved by the owner on 2026-12-29** with option A.

Shared parts checked: none. The map's `files` entry covers storing and downloading files; the frame only calls the app's own `onDownload`.

## Files

- Add `src/custom/report-shell.tsx`, `src/test/report-shell.test.tsx`, `docs/components/report-shell.md`
- Change `package.json` (`pnpm exports`), `README.md` (docs list)

## Risks

| Risk | Answer |
|---|---|
| A half-typed filter is lost when the window crosses 768 px, because the controls move | The page owns the values, so only an open editor closes; written in the docs |
| A popover of a filter inside the sheet closes the sheet or loses focus | Tested in Chromium with the date range and multi select |
| The grid's own toolbar and export repeat what the frame has | The docs example turns them off |
| Two grids fight over the page in the URL | The docs example gives `urlState: "none"` to all but one |
| A download promise ends after the page is gone | No state change after unmount; tested |

New module only: rolling back is leaving it unused.

## Verification

- Jest: both pages of the goal; busy, failure and retry; phone menu and sheet; heading levels; every label replaced.
- Chromium at 375, 768 and 1280 px, light and dark, keyboard only.
- Not covered: a real screen reader, Safari, and a consuming app; a person or the first consumer checks those.

## Decisions

The owner chose **A** on 2026-12-29.

| | A. Frame and parts (recommended) | B. One `parts` list | C. A documented example only |
|---|---|---|---|
| The page writes | `<ReportPart>` around each grid | one array with columns and rows for each table | its own layout, copied from the docs |
| Own code here | about 300 lines | about 400 lines | none; about 150 lines in each app |
| Row types checked by TypeScript | yes, each grid has its own | weaker: one list holds different row types | yes |
| Something other than a table, such as a chart | fits as it is | needs a new kind of part | fits |
| Cost | the page turns off each grid's toolbar itself | every new grid option has to be passed through | each app's phone layout and download states differ |

The consumers suggested B's shape. A gives them the same screen.
