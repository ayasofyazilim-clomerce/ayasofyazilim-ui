# Plan: a frame for report pages

2026-12-29. Status: the owner chose option A (Decisions); an independent review passed it with conditions, worked in below. The owner approved the new size. Approved to build.

## Goal

A report page gets the same frame in every app: title, filters, one or more tables, downloads, and its empty and error states, on a desktop and on a
phone. The app keeps its data, its calls, its filter values and its URL.

Done when an app can build both of these without layout code of its own:

1. A summary: not paged by the server, two tables, the first with a total row.
2. A history: one table paged by the server, sorted by the server, with filters.

## Context

What `MasterDataGrid` already does, so the frame does not:

| Need | Already there | Mind |
|---|---|---|
| Total row | a column's `footer` | the page works the total out; it also shows on every client page and under "no results", and is not dimmed while `loading` |
| Paging by the server | `manualPagination`, `rowCount` | `rowCount` alone turns it on: leave it out for a table paged in the browser |
| Paging in the browser, or none | `urlState: "none"`; `enablePagination: false` | see Risks for a replaced array |
| Sorting by the server | `serverSorting: { defaultSort }` | `enableSorting: false` on columns the server cannot sort |
| Several tables, one of them in the URL | `urlState: "none"` on the others | |
| Loading that keeps the old rows | `loading` | the page keeps passing the old rows |
| "Nothing in this period" with the filters kept | `t["table.noResults"]` | `t` replaces all texts: spread `useMasterDataGridResources()` first |
| Sticky first column | `pinning.left` | `pinning` replaces the default `right: ["actions"]` |

The grid's own `serverFilters` chips sit inside one grid. A report's filters belong to all its tables, so they need a place outside the grids.

`AppShell` may already draw a hidden `h1` (`src/custom/app-shell/index.tsx:2764`). The report title is therefore an `h2` by default.

## Approach

A new module, `src/custom/report-shell.tsx`, with two components (option A below):

```tsx
<ReportShell
  title="Finished work"
  subtitle="Site 4"
  filters={<MyFilterChips />}
  filterCount={2}
  downloads={[{ key: "xlsx", label: "Excel" }, { key: "csv", label: "CSV" }]}
  onDownload={(key) => startDownload(key)}
  downloadErrorText={() => "Too many rows, shorten the period"}
>
  <ReportPart title="Overdue" count={11}>
    <MasterDataGrid ... />
  </ReportPart>
  <ReportPart title="By month" error={failed ? "Could not load" : undefined} onRetry={reload}>
    <MasterDataGrid ... />
  </ReportPart>
</ReportShell>
```

### Props

```ts
type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;

interface ReportShellProps {
  title: ReactNode;
  subtitle?: ReactNode;
  headingLevel?: HeadingLevel; // default 2; the parts get the next one
  filters?: ReactNode;
  filterCount?: number; // default 0: "Filters" without a number
  downloads?: { key: string; label: string }[];
  onDownload?: (key: string) => void | Promise<unknown>;
  downloadErrorText?: (error: unknown, key: string) => string;
  labels?: ReportShellLabels;
  className?: string;
  children: ReactNode;
}

interface ReportShellLabels {
  filters?: string; // "Filters"
  filtersWithCount?: string; // "Filters ({0})", through fillTemplate: {0} is filterCount
  closeFilters?: string; // "Close"
  download?: string; // "Download"
  downloading?: string; // "Downloading {0}": {0} is the download's label
  downloadFailed?: string; // "The download failed. Try again."
  dismissError?: string; // "Dismiss"
  retry?: string; // "Try again", for the parts
}

interface ReportPartProps {
  title?: ReactNode; // without it the page names the part with aria-label
  "aria-label"?: string;
  count?: number | string;
  headingLevel?: HeadingLevel; // default: the shell's + 1; 3 outside a shell
  error?: ReactNode;
  onRetry?: () => void; // without it no Retry button
  retryLabel?: string;
  className?: string;
  children: ReactNode;
}
```

### Filters

- The page passes its own controls, their values and the count.
- Wide: one wrapping row. Below 768 px: a button that opens the same controls in a sheet from the bottom.
- CSS decides what is visible (`max-md:hidden`, `md:hidden`), so the server's HTML is right on a phone too. `useIsMobile` only takes the wide copy away
  after mount. On a phone the controls therefore mount once before that; a control that fetches on mount does so then. The docs say this.
- An open sheet stays a sheet when the phone is turned, so nothing in it is lost.

### Downloads

- Wide: one button for each entry. Phone: one "Download" menu, or a plain button when there is one entry. No entries: nothing.
- One at a time: a ref guards against a second click before the next render. A return without a promise means done; a throw at once counts as failed.
- The state lives in `ReportShell`, so it survives a change of layout.
- A busy button keeps its focus: `aria-disabled` and a guard, never `disabled`. On a phone the menu's trigger shows it.
- One polite status line says that a download started. A failure shows in an `Alert` with a dismiss button; a new download clears it first, so the same
  text is read again. The raw error goes only to `downloadErrorText`.

### Parts

- A `<section>` named by its heading, with a count and the content.
- With `error`, an `Alert` with the text and Retry takes the content's place; the filters and the other parts stay.
- When the focused element goes away with that change (Retry, a pager button), the part's heading takes the focus. Otherwise focus is left alone.

### Not in the frame

Filter values, URL, paging, fetching, the download call, Print. An app adds PDF as one more `downloads` entry. Theme tokens only.

### What the docs example shows

The grids' own toolbar and export off; `urlState: "none"` on all but one; `enableRowCount: false` where the part shows a `count`; dropping `skipCount` when
a filter changes, because the filters are outside the grid; `omitPageSize` for a page size other than 10; a stable array for each part.

## OSS and own parts used

`Button`, `DropdownMenu`, `Sheet` with `ResponsiveSheetContent`, `Alert`, `Badge`, `Spinner`, `fillTemplate`, `useIsMobile`, lucide icons: all in this library. No
new dependency. `ErrorComponent` is a whole page with home and sign-out links, and `FilterComponent` a card with an Apply button, so neither fits.

## Custom code

350 to 450 lines after the review (first estimate: about 300; similar modules here have 376 to 403). The two components, their typed texts, focus handling, the download states and the switch to the phone layout. It is layout for our own parts; no installed
library offers it. **Approved by the owner on 2026-12-29**, option A at 350 to 450 lines.

Shared parts checked: none needed; the frame only calls the app's `onDownload`.

## Files

- Add `src/custom/report-shell.tsx`, `src/test/report-shell.test.tsx`, `docs/components/report-shell.md`
- Change `package.json` (`pnpm exports`), `README.md` (docs list)

## Risks

| Risk | Answer |
|---|---|
| A half-typed filter is lost when a wide window becomes narrow | The page owns the values, so only an open editor closes; in the docs |
| A filter's own popover, or `Combobox`'s drawer, inside the sheet closes the sheet, loses focus or does not scroll by touch | Tested in Chromium with the date range, multi select and `Combobox`; Escape closes only the inner layer |
| A table paged in the browser goes to page 1 when its array is replaced, for example when the main table is paged and the page loads everything again | The docs say to keep each array stable. If a page can't, the grid needs an option of its own: a separate plan |
| The empty text is off-screen in a wide table on a phone | Tried with 8 columns at 375 px; if so, fixed in the grid by its own PR |
| The grid's own toolbar and export repeat what the frame has | The docs example turns them off |
| Two grids fight over the page in the URL | The docs example gives `urlState: "none"` to all but one |

New module only: rolling back is leaving it unused.

## Verification

- Jest: both pages of the goal, the second with a real default grid (a filter change goes to page 1, a sort reaches the URL); `onDownload` that returns
  nothing, throws at once or rejects; a double click; the same error twice; a change of layout during a download and with the sheet open; focus after
  Retry, the sheet and the menu; heading levels; every label replaced; server render and hydration without a warning.
- Chromium at 375, 768 and 1280 px, light and dark, keyboard only.
- Not covered: a real screen reader, Safari, and a consuming app; a person or the first consumer checks those.

## Decisions

The owner chose **A** on 2026-12-29.

| | A. Frame and parts (recommended) | B. One `parts` list | C. A documented example only |
|---|---|---|---|
| The page writes | `<ReportPart>` around each grid | one array with columns and rows for each table | its own layout, copied from the docs |
| Own code here (first estimate) | about 300 lines | about 400 lines | none; about 150 lines in each app |
| Row types checked by TypeScript | yes, each grid has its own | weaker: one list holds different row types | yes |
| Something other than a table, such as a chart | fits as it is | needs a new kind of part | fits |
| Cost | the page turns off each grid's toolbar itself | every new grid option has to be passed through | each app's phone layout and download states differ |

The consumers suggested B's shape. A gives them the same screen.
