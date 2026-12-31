# Changelog

## 0.27.0 (2026-12-31)

A minor release. New: `LineChart`, readings over time as lines, with an optional range band and the numbers as a table. A `MasterDataGrid` that pages its own rows now keeps its page when the same rows come again; **read Changed if you pass `onPaginationChange` or `rowCount`, or filter the rows outside the grid.** No import path, required prop, dependency or peer range is removed or changed.

### Added

- `custom/charts/line-chart`: `LineChart` (also from `custom/charts`), readings over time as lines with their own dates, an optional band from a lowest to a highest value, names at the line ends, a legend that switches lines, and the same numbers as a table. Its texts are English by default and can be replaced through props. (#1397)

### Changed

- `MasterDataGrid`: a grid that pages its own rows keeps its page when nearly the same rows come as a new array: equal, in order, after leaving out at most one row from each. Before, every new array went to page 1, so page 2 could not be reached in a server page that reads the address and sends all rows again. Other rows still go to page 1, unless the address names a new page at the same time (Back, Forward, a link): then the grid goes to that page. The grid's own sorting, filters, search and grouping still go to page 1, and so do rows that were cleared without `loading` in between. An outside filter whose result differs by one row or less now keeps the page. (#1396)
- `MasterDataGrid`: when a grid that pages its own rows is on a page past the last one, it goes to the last page, also without new rows, such as after Back to a page that is gone. (#1396)
- `MasterDataGrid`: `onPaginationChange` is called when the page moves, no longer for page 1 to page 1. (#1396)
- `MasterDataGrid`: a `rowCount` that goes missing while the rows stay can now move the grid to page 1. Keep it set. (#1396)

### Known limits

- `MasterDataGrid`: without `getRowId` (or with one that returns the index), rows that hold functions, React elements or some built-in objects such as `URL`, made anew each time, still go to page 1. Pass a `getRowId` that returns the record's own id. (#1396)
- `LineChart`: a text beside the y axis that is wider than half the chart is cut off on the left, and a printed table with more than about 8 lines does not fit an upright page. (#1397)
- `LineChart`: a Hebrew or Arabic line name that is too long for the line end loses its beginning there; the legend shows it whole. (#1397)

## 0.26.0 (2026-12-30)

A minor release. **Read Changed before you update: coloured badges look different in every app, and a `MasterDataGrid` that clears its rows while it fetches a page must pass `loading`, or set `rowCount` to 0 with them.** New: `ReportShell`, a frame for report pages, and your own content in a `Combobox` or `MultiSelect` that finds nothing. The command menu of `AppShell` stays quick with thousands of entries. No import path, required prop, dependency or peer range is removed or changed.

### Added

- `custom/report-shell`: `ReportShell` and `ReportPart`, a frame for report pages: title, filters, downloads with busy and error states, parts with their own error and Retry. On a phone the filters open in a sheet and the downloads in one menu. (#1388)
- `ReportShell`: `downloadsNote`, a short text at the downloads. (#1390)
- `Combobox`, `MultiSelect` and `CustomComboboxWidget`: `emptyContent`, your own content when nothing is found. (#1391)
- `AppShellLabels.commandMore?: (shown, total) => string`, the line under the command menu's list. Apps that translate the labels should pass it; code that builds a `Required<AppShellLabels>` must add it. (#1392)
- `CommandDialog`: `shouldFilter`. (#1392)

### Changed

- `Badge`: the text of the coloured variants (`destructive`, `warning`, `success`, `info`, `purple`, `emerald`, `cyan`, `orange`, `lime`, `teal`, `blue`, `indigo`, `pink`, `rose`; not `gray`) is darker in light mode and lighter in dark mode so that it can be read, and a linked palette badge hovers to a light fill in light mode. **Visible in every app; picture tests may need new pictures.** A palette badge with its own text class now also needs a `dark:text-…` class, and a linked one the hover classes too (`[a&]:hover:text-…`, `dark:[a&]:hover:text-…`). (#1393)
- `AppShell`: the command menu draws at most 50 of the nav's links and actions, so it stays quick with thousands. Every entry is still found by typing. The whole nav can no longer be scrolled there, End goes to the last drawn row, a test that expects every entry fails above 50, and the first highlighted row can differ. (#1392)
- `Combobox`, `MultiSelect`: the "nothing found" state sits below the list in a `role="status"` element and is announced. A selector on `[cmdk-empty]`, or a test that looks inside the listbox, no longer finds it; `data-slot="command-empty"` stays. (#1391)
- `MultiSelect`: `emptyText` also shows without options, and when a search matches only "Select all", "Clear" or "Close". (#1391)
- `Combobox`: on a narrow screen, opening moves the focus into the drawer: to the search box, or on a touch screen to the panel, so that the keyboard does not cover the list. (#1391)
- `MasterDataGrid`: a server-paged grid on an empty page past the end goes to the last page: it replaces the address (if the grid uses it) and calls `onPaginationChange`, so there is one more load. **A grid that clears its rows while it fetches must pass `loading`, or set `rowCount` to 0 with them** (without `manualPagination`, an `undefined` `rowCount` makes the grid page its own rows and go to page 1): `data={[]}` next to an earlier `rowCount` counts as an empty page and can move the user. (#1389)
- Theme `linkColor`: in dark mode, a link colour below 4.5:1 on the dark `muted` is now lighter, so it reads on hovered, selected and muted rows (neutral base, `#155dfc`: `#3478ff` becomes `#4a88ff`). An inverted menu in light mode takes the same link. No key and no other colour changes. (#1394)

### Fixed

- `Combobox`, `MultiSelect`: Enter on a link or button in the popup works as usual instead of picking the item. (#1391)
- `AppShell`: the shortcut bar shows for an entry whose label ends with a space. (#1392)

### Known limits

- `Badge`: the `gray` variant is still a little below 4.5:1 in light mode (4.34), and a coloured badge on a filled header can be too. (#1393)
- `AppShell`: two entries of the command menu with the same value share a highlight. (#1392)

## 0.25.0 (2026-12-29)

A minor release. **If you use `MasterDataGrid`, read Changed before you update: a grid without `urlState` now opens on the page its address names and calls `onPaginationChange` with it, and its date filters apply only a whole date or range and have new accessible names, which can break tests.** New: `DateRangePicker` tells what its boxes hold and lets an end be emptied, and `urlState: { omitPageSize: true }` saves a second load of a server page. `RelationCanvas` keeps its group chips off the drawing. No import path, required prop, dependency or required peer range is removed or changed; the range of the optional peer `jsdom` is wider.

### Added

- `DateRangePicker`: `onEntryChange` tells what its two boxes hold, `onClear` lets an end be emptied, and `emitOnMount={false}` keeps it silent on mount. New type `DateRangeEntry`. (#1383)
- `MasterDataGrid`: `urlState: { omitPageSize: true }` leaves the grid's own `pageSize` out of the address, so a server page with another size than 10 is not loaded twice. Pass the same `pageSize` to `getGridUrlParams`. (#1386)
- `MasterDataGrid`: optional texts `filter.dateRangeIncomplete` ("Enter both dates.") and `filter.dateRangeReversed` ("The end date is before the start date."). Apps with their own translations should add them. (#1384)
- `FilterValueEditor`: `onDateProblem` tells why a date or range can't be applied. If you use the editor on its own, pass it and drop your value on a problem: `onChange` is not called for an unfinished or reversed date or range, so the value from before would stay. New type `FilterDateProblem`. (#1384)

### Changed

- `MasterDataGrid`: a grid without `urlState` opens on the page and page size its address names, so a refresh, a shared link and Back keep the page. It calls `onPaginationChange` with them on opening, except for page 1 in its own size; before, it went to page 1 and dropped `skipCount`. Another such grid that takes over the same address (tabs, a new `key`) opens on that page too. (#1386)
- `MasterDataGrid` without `urlState`: a `skipCount` without a `maxResultCount` opens in pages of 10. An address with neither opens page 1 in the grid's own size, so a grid with another `pageSize` does not keep a chosen 10 on page 1. With `omitPageSize`, a missing `maxResultCount` always means the grid's own `pageSize`, also in old links, and a chosen 10 is kept. (#1386)
- `MasterDataGrid`: when the first rows of a grid that pages its own rows don't reach the address's page, it goes to its last page, corrects the address and calls `onPaginationChange` with that page (for a grid without `urlState` whose rows came later, that is a second call). This holds for `urlState: { prefix }` too. (#1386)
- `GridUrlState` has a new member, `{ omitPageSize: boolean }`: code that reads `urlState.prefix` from that type can now get `undefined`. (#1386)
- `MasterDataGrid`: date filters are named after the filter instead of "Date" and "Date range", for example "day, End Date, Span" and "Calendar Span". **Tests that look for the old names need the new ones.** (#1384)
- `MasterDataGrid`: in the filter bar, a typed date or range is applied on Enter or when its editor closes, and Escape leaves without applying. An unfinished date or range, a range with one end, or an end before the start is not applied: the editor stays open and says why. In the filter panel, Apply stops at such a field and says why. A test that types a date in the bar and expects the filter at once has to press Enter or close the editor. (#1380, #1384)
- `FilterValueEditor`: `onCommit` of a date or range runs on a calendar pick, Enter and clear only. A range is reported only when it is whole, and as `undefined` when it is emptied. Resetting a date to another value no longer calls `onChange` or `onCommit`. (#1380, #1384)
- `RelationCanvas`: a narrow canvas shows the group chips in one row that scrolls sideways. On a wide one the rows take at most 40 % of the height and scroll, and Fit, the opening view, a move to a card and "show frame" leave room for them, so Fit can pick a smaller zoom. A chip's `title` holds its whole name, before the text about what needs attention. (#1381)
- The optional peer `jsdom` is `^26.1.0 || ^27.4.0 || ^28.0.0 || ^29.0.0` (was `^26.1.0`). 27.4 and later need Node 20.19+, 22.12+ (29: 22.13+) or 24+; on an older Node 20 stay on 26. (#1385)

### Fixed

- `MasterDataGrid`: a date could not be typed into a filter of the filter bar: the first digit of the year applied the year 2 and closed the editor, and typing over the day applied another day. A range filter applied dates the typing only passed through. (#1380, #1384)
- `MasterDataGrid`: a date or range filter can be emptied with the keyboard, which removes the filter. (#1380, #1384)
- `MasterDataGrid`: a tag or a choice added in a list filter was lost when the user clicked another filter, and the clicked filter often did not open. If a validator refuses the value, its editor stays open with the message, and Escape leaves it. (#1380)
- `MasterDataGrid`: the text about a filter's date is tied to the date's parts for a screen reader. (#1384)
- `MasterDataGrid`: a grid that pages its own rows, with `urlState: { prefix }` too, keeps the page from the address when its rows arrive after the first render. (#1386)
- `MasterDataGrid` with `urlState: { prefix }`: a grid that pages its own rows no longer shows an empty table when the address names a page past the last one. (#1386)
- `DateRangePicker`: 29 February of a leap year can be typed into the start. The years 0 to 99 are reported as they are (20 was 1920). (#1383)
- `RelationCanvas`: the group chips no longer cover the drawing. (#1381)
- `RelationCanvas`: the details panel no longer keeps rows of the previous card when a card has two facts with one label. (#1382)

### Known limits

- `MasterDataGrid`: a grid that pages its own rows still goes to page 1 when it gets a new array of rows. A server page that reads the address and sends all rows again on each page change can't be paged past page 1. (#1386)
- `MasterDataGrid`: after a range filter with its end before its start is corrected, the text goes at once but the parts stay marked until the user leaves the box. The X of a new chip that is not applied yet can apply its whole date instead of removing it. After a click on a date part, the first press outside can be missed. The filter panel's Apply does not run a `date-range` filter's own validator. (#1384)
- `TanstackTable`: the date range filter writes a year below 100 to the address as it is, and reads it back as 19xx. (#1383)

## 0.24.0 (2026-12-27)

A minor release. **If you use `MasterDataGrid` with editable cells, update: a number cell could save another number than the user typed (`1.05` as 15), and clearing a day or a number could save a value the cell did not show.** A form or a grid row with a half-typed date, or with a day that does not exist, is no longer saved without a word: Save now stops and says what is wrong, so read Changed before you update. New: `ChangeList` entries can carry a badge, buttons and their earlier text, and `chrome="filled"` fills the tree layout of `AppShell` too. No import path, required prop, dependency or peer range is removed or changed, but two types of texts have new required keys.

### Added

- `ChangeList`: an entry can have a `badge`, `actions` (its own buttons) and `earlierText` (its wording before, in a fold). The texts `showEarlierText` and `hideEarlierText` name the fold. (#1372)
- `AppShell`: status badges are solid in the filled tree sidebar, where the pale tint does not read. New tokens `--destructive-solid-text`, `--warning-solid-text`, `--success-solid-text` and `--info-solid-text`, and optional `--badge-<status>` and `--badge-<status>-text`. (#1373)
- `SchemaForm`: `dateEntryLabels`, and the same keys in a date field's `ui:options.labels`, word the errors for unfinished dates. `DEFAULT_DATE_ENTRY_LABELS` and the type `SchemaFormDateEntryLabels` are exported from `custom/schema-form`. (#1375)
- `DatePicker`: `onEntryChange` tells what the box holds when it is no date: empty, half typed, a day that does not exist, or one the picker changed. (#1375)

### Changed

- `SchemaForm`: a submit with a half-typed date, or a day that does not exist, is blocked with an error on the field; before, the form sent the date from before, or a changed one, without a word. A date the picker changed (31/02 to 28/02) is asked about once, and the next Save sends what the box shows. Pass your translations in `dateEntryLabels`, and don't disable Save while there are errors: after that question there may be nothing to edit. (#1375)
- `MasterDataGrid`: a row with an unfinished date or an invalid value is not saved: Save shows the problem on the cell and calls neither `onRowSave` nor `onDataChange`. A date the picker changed is asked about once, and the next Save sends what the cell shows. In cell mode, with `getRowId`, such a row counts as changed, also for `onDirtyChange`. Editors from `customRenderers` are not checked. (#1376)
- `MasterDataGrid`: with `errorDisplayMode` `inline` or `both`, an editor always sits in one more `div`; before, only while it had an error. A snapshot of the markup changes. (#1376)
- `MasterDataGrid`: a fraction in an `integer` cell is an error instead of being cut off. (#1377)
- `MasterDataGridResources` has four new required keys: `validation.dateAdjusted`, `validation.dateImpossible`, `validation.dateIncomplete` and `validation.dateTimeIncomplete`. Code that builds the whole object must add them; without a text the English default shows. (#1376)
- `ChangeListTexts` has two new required keys, `showEarlierText` and `hideEarlierText`. Code that builds the full type must add them; the `texts` prop is partial and unaffected. (#1372)
- `AppShell`: `chrome="filled"` with `navLayout="tree"` now fills the header, the sidebar and the phone sheet; before, it did nothing there. To keep the old look, don't pass it with the tree layout. (#1373)
- `Badge`: the `destructive`, `warning`, `success` and `info` variants have new class names (`bg-badge-warning` for `bg-warning/10` and so on) and look the same outside a filled sidebar. A snapshot of the markup changes. (#1373)
- `ChangeList`: the time in an entry's header sits at the end of the line in right-to-left too. (#1372)
- `SchemaForm`: a date field that gets disabled or read-only while its date is half typed shows the form's date again. (#1375)
- Tests: one that saves a changed date by submitting a form, or saving a grid row, twice has to wait half a second or mock `performance.now()`, and one that expects a refused date or choice in a `SchemaForm` to disappear at once has to wait a tick. (#1374, #1375, #1376)

### Fixed

- `MasterDataGrid`: a decimal typed in a number cell could be saved as another number (`1.05` as 15, `-0.5` as 0.5). (#1377)
- `MasterDataGrid`: a cleared day saved another day, and a cleared number its first digits. Cancel after a corrected day kept that day for the next save. A choice of numbers (`enum: [1, 2]`) could not be changed. A text cell loaded as `null`, typed in and cleared, stayed changed. An editor lost the focus when its error appeared. (#1376)
- `SchemaForm`: typing in a date field that shows a server error no longer moves the focus out of the box. (#1374)
- `SchemaForm`, `MasterDataGrid`: a screen reader gets a date's error on every part, not only on the first. (#1376)
- `DatePicker` with `useTime`: a year from 0 to 99 is no longer moved to 19xx. (#1375)

### Known limits

- `DateRangePicker` and the date filters do not have the check for unfinished dates yet. (#1375)
- `MasterDataGrid`: a date cell can't be emptied: the last whole date comes back, which can be one the user only passed through while deleting, and Save sends it. An optional number, email, URL, UUID or text with `minLength` that was loaded with a value can't be emptied either: the empty cell holds its row back until it is filled or cancelled. (#1376)
- `MasterDataGrid`, in cell mode without `getRowId`: if the app renders again on `onDirtyChange` with an inline `rowActions`, slow typing in a number cell can still save a part of the number. Pass a `getRowId` that returns the record's own id. (#1377)
- `MasterDataGrid`: leaving a number cell halfway through a decimal (`1.0`) and typing on later (`5`) still gives 15. With the browser in English, Chromium drops a comma: `1,05` is 105. (#1377)

## 0.23.0 (2026-12-26)

A minor release. **If you use `MasterDataGrid`, pass a `getRowId` that returns the record's own id: rows then keep the focus, an open menu and an open dialog when the list refreshes. Never return the index from it, and read Changed before you update.** New: `RiskMatrix`, and `keepParams` on `TabLayout`, which carries parameters of the address from tab to tab. `TabLayout` also picks the active tab by path first, so another tab can light up when tabs have a query. A `RelationCanvas` on a phone opens at a size that can be read. No import path, required prop, dependency or peer range is removed or changed.

### Added

- `RiskMatrix` (`custom/risk-matrix`): items on a grid of two scales, such as severity by likelihood, with 1 to 10 values each and a level per cell. A cell with more than three items, or without room for them, shows their count, which opens a list. Items are links, call `onSelect` or are plain text. See `docs/components/risk-matrix.md`. (#1368)
- `TabLayout`: `keepParams`, the names of parameters that every tab's link takes over from the address. With it, the active tab links to the whole address on its own page, so clicking it keeps every filter and no longer resets the page or the sorting. Only links that start with a single `/` get parameters, and a name that another tab with the same path uses is not added. (#1369)

### Changed

- `MasterDataGrid`: cells and headers stay mounted when `rowActions`, `customRenderers`, `columns`, `localization`, `t` or another column option is a new object with the same content. **For the rows this needs a `getRowId` that returns the record's own id.** Without it the rows behave as before. (#1367)
- `MasterDataGrid`: with `getRowId`, an open row menu or row dialog stays open when the list refreshes, and follows its record. Call `close()` in a dialog action's `children` when its work is done. (#1367)
- `MasterDataGrid`: do not return the index from `getRowId`: an open menu, dialog or focused button can then act on another record after a refresh. Leave `getRowId` out if the records have no id. In development a warning finds the plain index, but not one with a prefix such as `row-0`. (#1367)
- `MasterDataGrid`: a renderer (`cell`, `header`, `footer`, `customRenderers`, a row action's `render`) should return a component instead of calling hooks itself. With `getRowId`, and always in headers and footers, one that calls hooks is mounted again only when its source differs; swapping it for one with the same source but other hooks throws. One that copies `value` into state must update it when `value` changes. (#1367)
- `MasterDataGrid`, with and without `getRowId`: state from hooks called directly in a row action's `render` is lost when the row menu closes. (#1367)
- `TabLayout`: the active tab is picked by the deepest path, then by the parameters that fit. Tabs whose `href` has a query, a `#` part or a slash at the end can light up where another tab did before: on `/a?filter=2`, a tab `/a?filter=1` is now found. A list with only plain paths behaves as before. (#1369)
- `RelationCanvas`: a canvas narrower than 640 px opens at a readable zoom on the selected card, what needs attention or the root, instead of fitting everything; "Fit everything on the screen" still does. It opens again for a new width, such as a turned phone, until the person moves the view. "Show more" and "Show fewer" keep their place, and the details panel is along the bottom. (#1371)

### Fixed

- `MasterDataGrid`: the focus, an open menu and typed text in a row's dialog or a column's filter are no longer lost when the app writes its config inline or refreshes a server page. In the rows this needs `getRowId`. (#1367)
- `TabLayout`: an absolutely positioned child of a tab, such as a badge's `sr-only` words, no longer widens the page. The lists are now `relative`: an offset such as `top-2` in your own list classes takes effect, and a child meant to stick out is clipped. (#1369)
- `RelationCanvas`: a canvas that is hidden when it mounts, in a tab or a dialog, now fits its content once shown. (#1371)
- `RelationCanvas`: frame titles and "Show more" move into view on keyboard focus, on every width. (#1371)

## 0.22.0 (2026-12-25)

A minor release. **If you use `DocumentViewer`, read Changed before you update. The viewer is now our own, and Office files no longer go to Microsoft's online viewer: `.docx` is shown in the browser, and one at another origin needs that server's permission (CORS); `.xlsx`, `.pptx` and the old formats show a download link.** New: the screens for sent feedback (`FeedbackList`, `FeedbackItemView`) with their rules, and a guide to connect them. Three security fixes: a Word file can no longer change the page around its preview or make the browser contact an address, a `SchemaForm` submitted before the page's JavaScript runs no longer puts its fields in the address, and old packages with known faults are gone. The dependency `react-doc-viewer` is removed. No import path is removed and no peer range changes, but the names that `custom/document-viewer` re-exported from `react-doc-viewer` are gone.

### Added

- `FeedbackList` (`custom/feedback-list`): the screen that lists sent feedback, with its views (Mine, Shared with everyone, Whole organisation, All organisations), server filters, paging and a chip for a chosen sender. It takes no functions, so a server page can render it. `FeedbackViewSwitch`, `feedbackListGridConfig` and `FeedbackSenderChip` (`custom/feedback-sender-chip`) are the parts alone. See `docs/components/feedback-list.md`. (#1362)
- `FeedbackItemView` (`custom/feedback-item-view`): the screen of one feedback item, as a page or, in `FeedbackItemSheet`, a drawer. Its parts are exported too: `FeedbackItemFiles`, `FeedbackItemNotes`, `FeedbackStatusSelect`, `FeedbackIssueLinkDialog`, `FeedbackReplyBox`. `onDeleted({ stillShown })` says whether the item is still on screen. See `docs/components/feedback-item-view.md`. (#1364)
- `lib/feedback-access`, `lib/feedback-list-query`, `lib/feedback-labels` and `lib/feedback-item` (server-safe): what a user may see and do from the app's capabilities, whether to offer the feedback button, the checked query from the address, the English texts, how a status looks, and the rules of one item. `isFeedbackAvailable` counts no answer within `timeoutMs` (3000 by default) as off. (#1362, #1364)
- `docs/components/feedback-wiring.md`: what an app provides for the feedback screens, with a tested example and steps for a coding agent. (#1362, #1364)
- `FeedbackThread`: `removingImageId` shows a spinner on the button of the picture that is being removed; names, message and replies choose their own text direction. (#1364)
- `DocumentViewer`: `renderFallback`, the labels `loading`, `unsupported`, `loadError` and `document`, `fileData` as a `Blob`, and `OfficeOnlineRenderer` (`custom/document-viewer/renderers/office-online`). Types are in `custom/document-viewer/types`. It also shows `webp`, `svg` and `csv` files, and `gif` by its extension. (#1360)
- `formatBytes` takes a `locale`. (#1364)

### Changed

- `DocumentViewer` no longer sends Office files to Microsoft's online viewer. `.docx` is shown in the browser; `.doc`, `.xls`, `.xlsx`, `.ppt` and `.pptx` show a message with a download link. Pass `renderers={[OfficeOnlineRenderer]}` for the old behaviour, which sends the address of `.docx` files to Microsoft too; `renderers={[DocxRenderer, OfficeOnlineRenderer]}` keeps those in the browser. It works for an address that Microsoft can open, and never sends the file itself. (#1360)
- `DocumentViewer`: **a `.docx` at another origin is now downloaded by the browser, so its server must allow that (CORS).** Under a strict CSP, a `.docx` needs `style-src 'unsafe-inline'`, `img-src data:` and `font-src data:`, and a picture passed as a `Blob` or `ArrayBuffer` needs `img-src blob:`. (#1360)
- `DocumentViewer`: `document.fileData` is now the source, and `uri` is not downloaded when it is set; before, it was ignored. An app that passes both can see another file. Keep the object the same between renders: a new one starts the viewer again. (#1360)
- `DocumentViewer`: `react-doc-viewer` is gone, with everything that was re-exported from it and the previews of `.msg` and TIFF files. If your app imports `react-doc-viewer` itself, list it in its own `package.json`. Code that builds a `Required<DocumentViewerLabels>` must add `loading`, `unsupported`, `loadError` and `document`. (#1360)
- `DocumentViewer`: an app's own renderer is `{ fileTypes, component, load? }` and gets `{ document, file }`. `renderers={[DocxRenderer]}` keeps working. The default exports of `renderers/pdf` and `renderers/image` take `{ document, file }` instead of `mainState` and have no `fileTypes` or `weight`; `DocxRenderer` is an object without `weight`. (#1360)
- `DocumentViewer`: `onLoadError` fires for every type whose file cannot be loaded, not only for PDFs. A document whose type is unknown is asked for with `GET`, not `HEAD`. (#1360)
- `DocumentViewer`: images fit the width of the viewer; zooming with the wheel and dragging are gone. An HTML file no longer loads its own pictures and styles from the web, and its links are plain text. (#1360, #1365)
- `DocxPreview`: bookmarks have new ids, new ones in each render, so an in-document link puts another `#…` in the address than before, and that address is no use later. Links in an embedded web page are plain text. (#1365)
- Tests that mock `docx-preview` must mock `parseAsync` and `renderDocument`, not `renderAsync`. A test that shows a real `.docx` in jsdom gets the error label, because jsdom has no `CSSStyleSheet.replaceSync`; `docs/components/docx-preview.md` has a small stand-in. (#1365)
- `SchemaForm`: the `<form>` has `method="post"`, so a snapshot of its markup changes. A server that takes no POST at the page's address, such as a purely static host, answers a submit before the page's JavaScript runs with an error. (#1363)

### Fixed

- `DocumentViewer`: a window resize no longer loads a PDF again, the start of a PDF page wider than the viewer can be reached, and Word pages show in right-to-left apps. (#1360)
- `DocumentViewer`: a download no longer gets the extension of a server page (`/download.php`), and the toolbar over a tiny file is not cut off. (#1365)
- `DocxPreview`: two Word previews on one page no longer share styles, and drawn lines no longer go missing now and then. (#1365)
- `MasterDataGrid`: the list under "Add filter" is named with `filter.addFilter` for screen readers, not always "Suggestions". (#1364)

### Security

- `SchemaForm`: a form submitted before the page's JavaScript runs no longer puts its fields, passwords included, in the address, the browser's history and the server's log. The form's `method` is `"post"` unless you pass your own. (#1363)
- `DocxPreview`, `DocxRenderer`: the styles, fonts, class names and bookmark names of a Word file no longer affect the app's page, and showing a file asks nothing from an address in it. An embedded web page, and an HTML file in `DocumentViewer`, can no longer make the browser connect to an address. (#1365)
- `pdfjs-dist` 4, `canvas` 2, `styled-components` and `wl-msg-reader` no longer reach apps through this package. (#1360)

## 0.21.0 (2026-12-24)

A minor release. **If you preview Word files from other people with `DocxPreview` or `DocxRenderer`, update: a Word file could run its own scripts in your app (see Security). If a control opens a dialog in `onFocus`, read the first entry under Changed before you update: the dialog could no longer be closed.** New: `section` groups the pages of a module under headings in `AppShell`. Focus returns to where it was when a dialog without a trigger closes, and `SchemaForm` tells screen readers which fields have an error and keeps saved keys that have no option. No exports, required props, dependencies or peer ranges change.

### Added

- `AppShell`: `section` on a nav item puts it under that heading among the items of its module or folder, in the page list, the tree and the phone sheet. Items without one come first, and the items of one section are listed together even when they are apart in `nav`, so an entry without an `href` can open another page than before once its items use sections. The sidebar filter and ⌘K find items by the heading, and ⌘K shows it in the item's path. Nothing changes without it. See `docs/components/app-shell.md`. (#1356)

### Changed

- `Dialog`, `AlertDialog`, `Sheet`, `Drawer` and what is built on them: when one that was opened without a trigger closes, focus returns to what had it before, not to the page's body. **An opener with `onFocus` now runs it when the dialog closes: if it opens the dialog there, the dialog opens again each time. Open it on click, or call `event.preventDefault()` in `onCloseAutoFocus`, which keeps the old behaviour.** From a dropdown item, focus goes to the menu's button. If the opener is gone or disabled, focus stays on the body, or on the panel of the sheet or dialog it was in. Dialogs with a trigger do not change, as long as the trigger can take focus. A test that expects focus on the body after closing needs an update. See `docs/components/dialog-focus.md`. (#1358)
- `SchemaForm`: a key that is not in a multiple `select`'s `enum` stays in the value after an edit, and blocks the submit until the user removes its chip. It used to vanish with the first edit. (#1357)
- `SchemaForm`: a multiple `select` shows and sends its keys in the order of the form value, not of the options. (#1357)
- `AsyncComboboxWidget` with `multiple` sends saved ids in their own type (a saved `"1"` stays `"1"` for an item with id `1`). Its `onChange` option gets no entry for an id without an item, so that list can be shorter than the form value. (#1357)
- `CheckboxesWidget` has one more `div`, a group named by the field's label, around the checkboxes. (#1357)
- `SchemaForm`: while a field has an error, a border colour that an app sets with a plain class (`className: "border-primary"`) gives way to the library's. Add `aria-invalid:border-primary` to keep it. For a `dark:` border class on `CustomSelectableWidget`, add `dark:aria-invalid:border-primary` too. (#1357)
- `AppShell`: a ⌘K entry that doesn't fit its line cuts its path first and keeps its name, also for pages in folders and in the shortcut bar. Before, the end of the line was cut, so a long path hid the name. The labels of an entry now follow the page's direction, as in the breadcrumb, whatever script they are in: from the right on a right-to-left page, also for left-to-right labels, and from the left on a left-to-right page, also for right-to-left labels. (#1356)
- `DocxPreview` and `DocxRenderer`: a link that is not a web, mail, phone or in-document link is shown as text, and the other links that leave the document get `rel="noopener noreferrer"`. An embedded web page is shown in a locked frame: its scripts and forms do not work, pictures, styles and fonts that it loads from the web are not shown, and its links open inside that frame. (#1359)

### Fixed

- The phone sidebar, `CommandDialog`, `useConfirm`, `DrawPad`'s clear confirmation and the `TanstackTable` dialogs no longer lose the keyboard position when they close. (#1358)
- `SchemaForm`: every field widget of this library marks a field with an error with `aria-invalid` and describes the error, on the control that takes the focus. In a date field every segment is marked, and the first one describes the error. RJSF's own `radio` and `range` widgets are still not marked, nor is an app's own control in a `renderTrigger` of `CustomSelectableWidget`. (#1357)
- `SchemaForm`: a multiple `select` and a multiple `AsyncComboboxWidget` keep keys that have no option, and show them as a chip with the key itself. A multiple `select` no longer throws on `null`. (#1357)

### Security

- `DocxPreview` and `DocxRenderer`: a Word file can no longer run its own scripts in the app, through a link or an embedded web page. The file's own styles are still not isolated from the page: they run nothing, but can change how the page looks, or load a picture from the web and so tell the sender that the file was opened. Limit `img-src` and `font-src` in your app's CSP if that matters. See "Files from other people" in `docs/components/docx-preview.md`. (#1359)

If you come from 0.19.0 or older, read the entries of the versions between too, first of all the Radix steps at the end of 0.20.0.

## 0.20.0 (2026-12-23)

A minor release. **If you use `CustomSelectableWidget`, read the first entry under Changed before you update: a field that is missing from `formData` can lose saved items. If you come from 0.18.0 or older, also do the Radix steps: see "Radix steps" at the end.** New: `TreeSelect`, and a legend and hint on the page map of `FeedbackNotesView`. `MasterDataGrid` keeps rows that you reload while a row is being saved. `RichTextEditor` no longer uses Tiptap. Some existing things change (see Changed): what a `MasterDataGrid` save writes and when it calls `onDataChange`, some details of `RichTextEditor`, the colours of the page map, and one new required key in `FeedbackNotesViewLabels`. Dependencies: the three `@tiptap/*` packages are gone and eight `prosemirror-*` packages, which Tiptap already brought in, are now direct. No peer dependency changes.

### Added

- `TreeSelect` (`@ayasofyazilim-clomerce/ui/custom/tree-select`): tick several leaves in a category tree that is always visible in a form. Groups open and close, the search keeps the parents of its matches, and one search box can filter several fields (`search`, `showSearch={false}`, `countTreeSelectMatches`). See `docs/components/tree-select.md`. (#1351)
- `FeedbackNotesView`: a legend under the page map names the kinds that have a box, and a hint line says how to read the map. New label `hint`; an empty string hides the line. (#1350)

### Changed

- `CustomSelectableWidget`: the chips come from the form value, in its order, not from `defaultValue`. A key with no matching item shows as a chip with the key itself. `defaultValue` still supplies items, before `options`, so an item that is only there keeps its label and lock. New `options` and `defaultValue` are still ignored while the form is mounted, unless a `formContext` value changes with them. **An array field that is empty, `null` or missing from `formData` shows nothing: `defaultValue` no longer selects anything there. If the field is missing from `formData`, the next edit sends only the new picks, so saved items can be lost. Before you update, fill the field from the record.** (#1353)
- `MasterDataGrid`: after `onRowSave`, an edited field keeps your value instead of the typed one if you replaced the row with a new object during the save and the value differs there; an array or object rebuilt on every render counts as changed. Without `getRowId`, a change in any other field, for example a busy flag, keeps your whole row: pass `getRowId`. If you change an edited field in the same row object in place, the typed value is still written. When nothing is left to write, or the row left the data, `onDataChange` is not called (after a sub-row's save it still is); do work that must follow every save in `onRowSave`. A save with `onDataChange` now renders once synchronously, together with your other waiting updates. (#1354)
- `MasterDataGrid`: in the row menu, `disabled` on a row action whose `render` returns a group of menu items, or a component that brings its own menu item, now disables it for the mouse and the keyboard. Screen readers skip it; to keep the items readable as disabled ones, set `disabled` on them. The action's `className` does not reach such content: set it on the items. There is one more `<div>` around it, and a group mounts twice each time the menu opens. (#1349)
- `RichTextEditor` runs on ProseMirror directly; the `@tiptap/*` packages are gone. Import path, props, labels, toolbar and the saved HTML stay, except for this: (#1352)
  - CSS that uses the class `tiptap` on the text area needs `ProseMirror` instead.
  - If your app uses `prosemirror-*` itself, dedupe after the update. If it imports `@tiptap/*` without listing it in its own `package.json`, list it.
  - A click into a text that ends in a heading, list, quote, code block or rule no longer calls `onChange` or adds an empty paragraph to the posted HTML; the paragraph comes with the first change. Switching `disabled` no longer calls `onChange`.
  - A line break between two marks in the HTML stays a space (`<b>a</b>`, new line, `<i>b</i>` is "a b", not "ab").
  - Text copied from a list as plain text has one line per item.
  - Plain text with Markdown signs is pasted as text, and a paste from VS Code is no longer turned into a code block.
  - No line shows where dragged text will land, and there is no blinking bar beside a rule or code block.
  - When a typing rule applies (`**bold**`, `- `), `onChange` is called with the typed text and then with the result.
- `FeedbackNotesView`: the boxes and numbers of the page map and the numbers on the cards are coloured by the kind of the note (blue element, green text, amber dashed area) where they were all the primary colour; a note with no kind keeps the primary colour. With a map, the view is a little taller. (#1350)
- `FeedbackNotesViewLabels` has the new required key `hint` (code that builds the full type must add it; the `labels` prop is partial and unaffected). A test that loops over `DEFAULT_FEEDBACK_NOTES_VIEW_LABELS` will ask for it. The legend repeats the words of `labels.kinds`, so a test that reads a kind word with an unscoped text query finds it twice while a map is shown: ask inside the card. (#1350)

### Fixed

- `MasterDataGrid`: rows that an app reloads and awaits inside `onRowSave`, and keeps in state, are no longer replaced by the old rows when `onDataChange` is set too. Typed values no longer go over the server's or, without `getRowId`, into another record. If you reload in `onRowSave`, leave out `onDataChange`: some reloads are not covered, such as rows set in a transition or a cache that notifies later (see `docs/components/master-data-grid.md`). (#1354)
- `MasterDataGrid`: a row action whose `render` switches between a button and a `DropdownMenuItem`, checkbox item or radio item keeps the focus in the open menu, and the item's own `ref` still works. (#1349)
- `MasterDataGrid`: a group that a row action's `render` returns directly (`DropdownMenuRadioGroup`, or a `<div>` around menu items) is no longer an extra, empty arrow-key stop. (#1349)
- `CustomSelectableWidget`: with `defaultValue`, an item that was added and saved could disappear from the chips after a refresh, and the next edit dropped it from the form. An edit also dropped keys with no matching item. (#1353)
- `AppShell`: closing a rail peek (`contentMin`) gives focus back to the page without scrolling it, and Escape closes a peek that opened while an entry's tooltip was closing. (#1348)
- `RichTextEditor`: `ftp://` addresses pasted over a selection no longer make a link with an empty address. (#1352)

### Radix steps

- **If you come from 0.18.0 or older:** the Radix steps under **Changed** in [0.19.0](https://github.com/ayasofyazilim-clomerce/ayasofyazilim-ui/releases/tag/ui-v0.19.0) still apply, with one addition before step 2: if your app has an override (or a resolution) for a `@radix-ui/*` package, remove it **before** you update `radix-ui` and dedupe. Left in, it can keep an old or a second version of Radix's shared parts. The commands also move many unrelated lockfile entries, so expect a large lockfile diff.
- **If you are on 0.19.0 and still have such an override:** remove it, install, and dedupe again.

## 0.19.0 (2026-12-23)

A minor release. **Many apps have to update `radix-ui` and dedupe their lockfile with it: see the first entry under Changed.** New: a day strip with a typed-times dialog, `contentMin` for `AppShell` with a rail that peeks and pins, server errors on `SchemaForm` fields, a reference line on `ErrorComponent`, a test id per tab and a link colour in the theme. `MasterDataGrid` no longer loses the last character typed before Save, and row menus work with the keyboard. Some existing things change (see Changed): Radix comes from one package, links look different, wide `headerContent` in `AppShell` takes room from the breadcrumb, some row menu markup, what the select tool selects, how `Selectable` calls `renderTrigger`, and one new required key in `PageNotesReplayLabels`. No new dependencies; 26 direct `@radix-ui/react-*` dependencies are gone and `radix-ui` needs a newer minimum.

### Added

- `DayStrip`, `DayStripLegend` and `DayStripHours` (`@ayasofyazilim-clomerce/ui/custom/day-strip`): one day as equal 15, 30 or 60 minute blocks, painted by dragging with the kind picked in the legend (mouse, touch, pen) or from the keyboard (arrows, Home, End, Page keys, Shift for a range, Space or Enter to paint, Delete to clear). Read only, disabled, a changed marker, a `summary` slot, a note, `hourLabel`, and `labels` with English defaults. Colours are theme tokens; the default tones leave out red, so give explicit tones for five or more kinds that must be told apart. See `docs/components/day-strip.md`. (#1329, #1334, #1336)
- `DayPeriodsDialog` (`custom/day-periods-dialog`): the typed way, rows of start, end and kind with checks for format, block size, order and overlap, `24:00` as an end, and a `children` slot for extra content. `returnFocusTo` names where focus goes when it closes. (#1329, #1334, #1336)
- `lib/day-periods` (server-safe): `parseTime`, `formatTime`, `periodsToBlocks`, `blocksToPeriods`, `mergePeriods`, `paintPeriods`, `minutesPerKind`, `isOnGrid`, `validatePeriodRows`, `periodsToRows` and the `DayPeriod` type. (#1329, #1334)
- `AppShell`: `contentMin` (px), the width the page keeps in the rail layout. The rail folds to icons and the page list folds into its button early enough that `<main>` stays at least that wide while the window has room for it next to the icon rail. Replaces `railBelow` and `pageListFrom` where it applies. With the icon rail, it opens below its threshold as a peek over the page (the edge strip, ⌘B / Ctrl+B). With `contentMin`, `<main>` is `isolate`, so any `fixed` element rendered inside the page without a portal is under the header and the rail where it overlaps them. `FeedbackLauncher` is one: rendered inside the page, its `bottom-left`, `top-left` and `top-right` placements are covered, so render it outside the shell or keep `bottom-right`. (#1341, #1346)
- `AppShell`: with `contentMin` and the icon rail, the rail's bottom button pins it open below its threshold, saved in the `sidebar_pin_app-shell` cookie. New props `defaultRailPinned` and `onRailPinChange`; new labels `pinRail` and `unpinRail`. `custom/app-shell/rail-pin` has `parseRailPin`, `railPinCookie` and the cookie's name `RAIL_PIN_COOKIE`, usable from a server component. (#1346)
- `AppShell`: `nonce`, for the one `<style>` element `contentMin` renders under a Content Security Policy. (#1341)
- `SidebarProvider`: `collapseBelow` also takes a CSS length (string), decided by a media query; `narrowOpen` (`"push"`, `"peek"` or `"pinned"`) and `onNarrowToggle`. `useSidebar` also returns `peek` and `narrowPending`. (#1341, #1346)
- `SchemaForm`: `serverErrors` shows what the backend rejected under each field, with a line above the form that counts the marked fields and lists the rest, among them the errors of rows that changed since the submit; `serverErrorLabels` passes its texts. New exports `DEFAULT_SERVER_ERROR_LABELS`, `SchemaFormServerError` and `SchemaFormServerErrorLabels`. A custom `FieldTemplate` that renders `errors` only while there are some, or a field with a `ui:FieldErrorTemplate`, gets its server errors in the list above the form. (#1332)
- `ErrorComponent`: `reference={{ code, requestId }}` shows the error's code and the request id under the buttons, with a copy button. New labels: `requestId`, `copyRequestId`, `copyCode`, `copied`. (#1332)
- `TabLayout`: an optional `testId` on each tab, written as `data-testid` on its `role="tab"` element, so a test, or a page note on the tab itself, can find a tab whose label or badge changes. A note on the text, icon or badge inside the tab can still be lost. Keep it stable and unique on the page. A tab without it renders as before. (#1337)
- `RowLink` without `href` and with `onClick` renders a button with the link look; it accepts `aria-haspopup`, `aria-expanded` and `aria-controls`. (#1335)
- `linkColor` (`"#rrggbb"`) on the theme config: the colour of links in both modes, for any theme, shaded to 4.5:1. `ThemeConfigurator` has no control for it: edits and Shuffle keep it, Reset drops it. (#1335)
- `PageNotesReplay` and `showPageNotes`: the label `sentenceEnd`, what a screen reader's announcement puts after a part that does not end as a sentence does (default `.`). (#1331)

### Changed

- **Update `radix-ui` and dedupe your lockfile after this update.** Radix now comes only from `radix-ui` (`^1.6.7`, was `^1.4.3`), through its subpaths; the 26 direct `@radix-ui/react-*` dependencies are gone. Props, exports and markup are unchanged. (#1339)
  1. If your app lists `radix-ui` or `@radix-ui/*` itself, use a caret range, not an exact version, and at least `^1.6.7` for `radix-ui`. With an exact version, deduping does not help.
  2. Move `radix-ui` to the newest release everywhere, then dedupe. In a workspace, run this in its root:
     - pnpm: `pnpm -r update --depth Infinity radix-ui`, then `pnpm dedupe` (the first also raises the range in your `package.json`)
     - Yarn 4: `yarn up -R radix-ui`, then `yarn dedupe`
     - Yarn 1: if your app lists `radix-ui`, delete the `radix-ui@…` entry from `yarn.lock` and run `yarn install`; then `npx yarn-deduplicate` and `yarn install`
     - npm: `npm update radix-ui`
  3. Check with `pnpm -r why @radix-ui/react-dismissable-layer` (or `yarn why …`, `npm ls …`): `radix-ui`, `vaul` and the Radix packages your own dialogs use must share one version. Another version that only an unrelated package uses does no harm.
  - **Who needs it:** almost every Yarn app, also one whose only Radix comes from this library; pnpm apps with a Radix of their own; and any app, npm included, that pins a Radix package to an exact version. The steps work in any app, but they move it to the newest Radix, today 1.9.1: see the known issue below.
  - **What you see otherwise:** a menu, select or popover inside a `Drawer`, or inside a dialog your app builds on its own Radix, opens, but the arrow keys do nothing, one Escape closes both layers, and the page may stop reacting to the mouse. It can start with this update in an app where it worked before.
  - An app that imports `@radix-ui/*` without listing it in its own `package.json` should list it, or import from `radix-ui`.
  - Known issue on Radix 1.9.1, also with 0.18.0: of two nested dialogs or sheets that are both open at the first render, the inner one is behind the outer one, hidden but holding focus.
- `RowLink`, and the linked and expand-row names in columns built with `tanstackTableCreateColumnsByRowData`, are underlined on hover and keyboard focus; `RowLink` is also medium weight. `className="font-normal"` overrides the weight; removing the underline takes `hover:no-underline focus-visible:no-underline`. In a cell without a badge, the underline replaces a `line-through` from `classNames` while the cell is hovered or focused. In a linked or expand-row cell that shows a badge, only the name is underlined; the name sits in a `<span>`, and a caller's `classNames` do not restyle its underline. (#1335)
- The default `--link` colour changes in both modes, for every use of `text-link`, unless the app sets `--link` itself. It is chosen for its own mode: on a surface of the other mode (the filled header or rail, an inverted menu) a `text-link` element reads worse than before. (#1335)
- `AppShell`: wide content in `headerContent` now takes its room from the breadcrumb, on a desktop too, and below 1024px from the rail layout's `brand`. If you put a message, a row of tabs or a field there, see the `headerContent` line under Fixed for the classes to add. Next to `headerContent`, a crumb's separator is now inside the crumb's list item. (#1330)
- `MasterDataGrid`: a `rowActions` entry with `render` whose content does not take the menu item's props and ref (`ConfirmDialog`, a fragment, a component that passes nothing on) now gets a menu item around it in the row menu. The action's `disabled` and `className` apply to it; before, they were dropped, so a disabled `ConfirmDialog` action could still be clicked. Enter or Space clicks the first button or link inside. Such a component mounts twice each time the menu opens. (#1343)
- `TanstackTable`: the items of the row menu and of "More actions" are menu items without a button inside. A test that looks for `role="button"` there needs `role="menuitem"`. The rows keep their height; the text is in normal weight and starts further left, as in other menus. (#1343)
- `Selectable`: `renderTrigger` is now called as a function instead of mounted as a component of its own (a `memo` or `lazy` component is still mounted). Switching a mounted `Selectable` between two functions keeps the first one's state, and crashes when their hooks differ. To switch, pass one function that returns `<A {...props} />` or `<B {...props} />`. A `key` per function also works, but it resets the selection to `defaultValue`. (#1345)
- Select on page selects the whole tab, button, option, switch, checkbox, radio or menu item when a person points at its text, icon or badge and it has a test id of its own that is on no other element. Before, the note was about the inner part, and Show on page often could not find it again. The keyboard picker counts a control and the link inside it as one. **Child** in the note box now goes toward the part that was clicked; before, it always went to the first child. `childPick` in `lib/page-picker` takes the clicked part as an optional `part`. Stored notes do not change. (#1338, #1342)
- `PageNotesReplay`: the default `missing` text is "This can't be shown on the page right now. The page map in the item may show where it was.", since it also shows for a note whose target is hidden or cannot be found with certainty. Apps that translate it should check their text. (#1342)
- `PageNotesReplayLabels` has a new key, `sentenceEnd`; code that types a complete object adds it. The `labels` props are partial and unaffected. (#1331)
- `findAnchor` runs a stored selector only when it has the shape the library writes (tags, ids and quoted attributes, at most four hops and 4,096 characters; ids and test ids of at most 128). An anchor with any other is not found. (#1331)
- `SchemaForm`: a component that reads `registry.fields.SchemaField` or `registry.templates.FieldErrorTemplate` gets SchemaForm's wrapper, which renders the caller's own component or RJSF's. (#1332)
- `globals.css` leaves the library's tests out of the class scan, so an app that compiles the library from source gets about 3 kB less CSS. Such an app that relied on a class named only in our tests names that class itself. (#1331)

### Fixed

- `MasterDataGrid`: a save takes every change the cells have handed over before it. Save clicked just as a text cell handed its last keystroke over could send the value without it. When the saves of two rows finish together, `onDataChange` gets both rows' new values. Cancel at that same moment no longer leaves the dropped text in the editor, and a cleared cell shows its loaded value again after Cancel. (#1344)
- `MasterDataGrid`: the row menu works with the keyboard when a `render` action returns `ConfirmDialog`, a component that passes no props or ref on, a fragment or `null`. Before, these made the whole menu throw and ignore the arrow keys and Enter; a string crashed the page. A `DropdownMenuCheckboxItem` or `DropdownMenuRadioItem` no longer holds the arrow keys, and gets the action's `disabled` and `className`. A component that passes its props on to a menu item still holds them: return the item from `render` itself. (#1343)
- `MasterDataGrid`: when the dialog of a row action closes, focus goes back to its menu item, or to its button with inline actions, instead of the page's `body`. (#1343)
- `MasterDataGrid`: the arrow keys work in the column menu of a filterable column. (#1343)
- `TanstackTable`: Enter and Space run the chosen row action and the chosen "More actions" item. Before, they closed the menu and ran nothing. (#1343)
- A menu, select or popover inside a `Sheet` or `Dialog` gets keyboard focus again in an app whose lockfile resolved the library's Radix packages to different releases. (#1339)
- `Selectable`: with `renderTrigger`, focus returns to the control that opened the list after Escape or a pick, instead of the page's `body`, and an inline `renderTrigger` no longer remounts its control on every render. (#1345)
- `Selectable`: a selected option locked by `getDisabled` no longer shows a cross, and on the default trigger it is no longer a disabled "Remove …" button. A test that looks for that button needs to look for the chip's text. (#1345)
- `SchemaForm`: a date field with an error has a red border, like the other fields. (#1332)
- `TabLayout`: a horizontal tab row wider than its container now keeps the active tab in view, on mount, when the tab changes and when the row is resized or shown. A tab reached with the Tab key is now brought into view. (#1333)
- `AppShell`: `headerContent` keeps the room its content needs when the header is crowded; the breadcrumb is cut first, and below 1024px the rail layout's `brand` too. With a long breadcrumb the slot was 0px wide and its content lay over the next header button. From 640px the crumbs before the page go first, the farthest one first, and the page's name keeps 56px, or all of a shorter name, for as long as that fits. This applies at every screen width: to keep the trail, give content there that truncates or scrolls (a one-line message, a row of tabs) `w-0 grow lg:min-w-40`, and a field a fixed width such as `w-40`; let a link shrink (`min-w-0 shrink`, `truncate` on its text). Below 1024px a message or a row of tabs there can take all the room of the rail layout's `brand`: a logo that cannot shrink is then covered, and one that can shrink disappears; `w-0 grow` avoids most of it. (#1330)
- The published JavaScript names the file in every relative import (`./x.js`, `./x/index.js`), so 105 more subpaths load in plain Node, `lib/theme`, `lib/theme-custom-color` and `custom/feedback-launcher` among them. Before, they failed with `ERR_MODULE_NOT_FOUND` wherever the package is loaded from `node_modules` instead of bundled: a Next.js Pages Router page, a route handler with `serverExternalPackages`, or a script. The type declarations do the same, so an app with `moduleResolution: "nodenext"` gets the real types where some silently were `any`, and may see type errors that this was hiding. Modules that import `next/link`, `next/navigation`, CSS or JSON still need a bundler; in a Pages Router app, list the package in `transpilePackages` for them. (#1340)
- `PageNotesReplay`: stepping back to a note brings it into view again, also when the note between had no place on the page; a target hidden by `visibility` or `content-visibility` has no mark (an area keeps it while something in its scroller is visible, and has none in a scroller that is itself `content-visibility: hidden`), and the bar says so; the keyboard can scroll long words in every browser. (#1331, #1342)
- Select on page: the frame of a note being written is cut to what the page shows, and is not drawn once its target has scrolled out of view. (#1331)
- `FeedbackLauncher` with `modalLayers`, in an app that has two copies of Radix: a list or menu that the page keeps hidden on `body` no longer takes `Esc` from the panel. (#1331)
- `Combobox`: removed a class whose selector never matched. (#1331)

## 0.18.0 (2026-12-22)

A minor release: new modules for apps (`ErrorComponent`, `NotFoundComponent`, `FormReadyComponent`, `WhatsNew`, **Show on page** for the notes `FeedbackLauncher` sends), a few additions to `FeedbackLauncher`, `FeedbackNotesView`, `FeedbackThread` and `ChangeList`, and three spacing tokens in `globals.css`. Some existing things change (see Changed): two dependency ranges rise, `FeedbackLauncherLabels` and `FeedbackNotesViewLabels` gain required keys, `FeedbackSubmitResult["failed"]` widens, `ChangeListProps.days` is optional, the select tool's marks are cut to what the page shows, `AppShell`'s right-hand header group can shrink on a narrow screen, `FeedbackLauncher` with `modalLayers` handles `Esc` and focus differently above a layer, and stepped `Timeline` items carry a new attribute. `FeedbackLauncher`'s `modalLayers` panel now works above a dialog from another copy of Radix. `Timeline` no longer puts a costly `:has()` rule in every app's stylesheet. Nine client modules no longer break a Next.js build: seven under webpack, and two that no bundler could build from the published package (see Fixed). The Publish workflow now also creates a GitHub Release for each `ui-v` tag, with that version's notes from this file (#1321). No new dependencies; `react-hook-form` and `@headless-tree/core` need newer minimums.

### Added

- `ErrorComponent` (`@ayasofyazilim-clomerce/ui/custom/error-component`): a page-area error view with the message, "Try again" (`router.refresh()`, or `onRetry`) and "Go home", and optional missing-permission badges and a sign-out link. With `signOut` (a server action fits) it is the session-expired view: it calls `signOut({ redirectTo: loginHref })` once on mount and then goes to `loginHref`. Routes are props (`homeHref`, `loginHref`, `signOutHref`; the sign-out link shows only when `signOutHref` is given) and texts are `labels` with English defaults. (#1319)
- `NotFoundComponent` (`custom/not-found-component`): "not found" for a record inside the app's frame, with a link home (`homeHref`). It is not a client module, so a server component can return it in the first HTML. `AwesomeNotFound` stays the full-screen 404. (#1319)
- `FormReadyComponent` (`custom/form-ready`): shows a form dimmed behind an icon, a title, a message and an action while something it needs is missing. The covered form is `inert` and `aria-hidden`. It is not a client module, so a server component can render it. (#1319)
- `WhatsNew` (`custom/whats-new`): what changed for an app's users, under each version, newest first. Entries in no release yet (`version: "next"`) come first; each release shows its day in the app's `locale`. Each entry shows its line (text or React nodes, never parsed HTML), an optional body and, when given, its kind (new, improved, fixed) with a colour, an icon and a chip, and the part of the app it is about; each version shows its counts by kind. Read state is optional and the app keeps it: `readIds` marks the unread entries and `onRead` adds "Mark all as read". Labels are props with English defaults. (#1320)
- `lib/whats-new`, a server-safe module with the helpers an app's entries file, tests and server pages call: `groupWhatsNew`, `countWhatsNewKinds`, `latestWhatsNewVersion` (the newest release with an entry, to check against the package version) and `unreadWhatsNew` (the entries not in `readIds`; pass it the list's `releases` and it leaves out entries the list does not show), plus `WHATS_NEW_NEXT`, `WHATS_NEW_KINDS` and the types. (#1320)
- `showPageNotes(data, options)` (`custom/show-page-notes`) and `PageNotesReplay` (`custom/page-notes-replay`): Show on page. They put the notes sent with a feedback item back on the page they were made on, with a bar ("Note 3 of 5", previous, next, Close) and a numbered mark on each note that `findAnchor` finds again, one note at a time and read only. A note that is not on the page now, or was made on another page, says so; the stored box is never drawn in its place. `replayableNotes(data)` answers the notes to show, or `null`. Texts are props with English defaults. The app fetches the notes, checks the address and opens the sent-from address as it is; see `docs/components/page-notes-replay.md`. (#1326)
- `custom/page-notes-marks` (`liveOfNote`, `isMadeHere`, `windowRectOf`, `visibleRectOf`, `textRectsOf`, `PageNotesMark`, `PageNotesMarkTone`, `LiveTarget`, `LiveRect`): where a stored note is on the page now, and its numbered mark. The select tool's overlay and the replay share it. (#1326)
- `FeedbackNotesView`: `pictures` (`{ name, src, href?, alt? }[]`, plain data, so a Server Component can pass it) shows the picture a note names as a thumbnail that links to the full picture in a new tab. The first picture of a name wins, and addresses other than `http(s):`, `blob:` and relative ones (and `data:` for `src`) are not used. Without `pictures`, or when no picture has the name, the view renders as before. New labels `picture` and `openPicture`. Exports the `FeedbackNotesViewPicture` type. (#1318)
- `FeedbackLauncher`: `failed` in what `onSubmit` and `onRetry` resolve also takes `{ file, reason: "failed" | "refused" }`, mixed with plain `File`s, which still mean "failed". A refused image or file is shown under its own text (`labels.refused`, "Refused, so trying again will not help.") and Retry never offers it again; Retry stays while one thing has failed, and with only refused things left there is none. New types `FeedbackFailedUpload` and `FeedbackFailureReason`. (#1315)
- `FeedbackThread`: `afterMessage`, a slot between the message and the replies (also when there are none), for what an app has to say about the message, such as the notes the sender made on a page. Nothing is drawn without it. (#1324)
- `ChangeList`: `entries`, each with the moment it happened in `dateTime`, and `timeZone` and `locale`, put them under a heading per calendar day in that zone, newest first; `days` works as before and wins when both are given. `groupChangesByDay` (`lib/change-list-days`, server-safe, also re-exported from `custom/change-list`) does the grouping on a server page (import it from `lib/change-list-days` there; the copy `custom/change-list` re-exports is for client code), where it is the recommended way, or with other heading and time formats. A moment is a valid `Date` or an ISO 8601 date-time with `Z` or an offset, best with a full time; anything else throws a `RangeError` that names the entry. The `time` element gets the moment's `toISOString()`. New types `ChangeListDatedEntry` and `GroupChangesByDayOptions`. (#1316)
- `globals.css`: layout spacing tokens in Tailwind's spacing namespace: `--spacing-gutter` (0.5rem, the space between blocks: `gap-gutter`, `space-y-gutter`), `--spacing-card` (1.5rem, a `Card`'s inset: `p-card`) and `--spacing-card-sm` (1rem, a compact card's inset: `p-card-sm`). `cn()` merges them like any other spacing value, so `cn("px-6", "p-card-sm")` gives `p-card-sm` and a `className` override replaces a component's own spacing. Opt-in: no component uses them, so nothing changes until an app uses the classes. An app's own `twMerge` needs the same one-line extension; see the README's Layout spacing. (#1325)
- `lib/modal-layer`: `shieldPortaledContent(covers, host, events)` and `claimEscape(close, { covers, view })` (type `ClaimEscapeOptions`), and an `events` option for `shieldFromModalLayer` with `FOCUS_EVENTS` and `ShieldedEvent`, for a popover or menu put above a modal layer of another copy of Radix. (#1328)

### Changed

- `react-hook-form` is now `^7.88.0` (was `^7.68.0`) and `@headless-tree/core` `^1.7.0` (was `^1.5.1`). Both are runtime `dependencies` of this package, not peers; the lockfile already resolved 7.92.0 and 1.8.0. The named re-exports (see Fixed) need names that those versions added. An app whose own `react-hook-form` is older than 7.88.0, or `@headless-tree/core` older than 1.7.0, should update it so the app and this library share one copy: with two copies, hooks from the app's copy, such as `useFormContext`, do not see a `Form` from this library. (#1312)
- `FeedbackLauncherLabels` has a new key, `refused`, so an app that types a full labels object (not `Partial`) adds it. `FeedbackSubmitResult["failed"]` is now `(File | FeedbackFailedUpload)[]`, so code that reads it back (a test helper, say) narrows each entry; code that only returns `File[]` is unchanged. (#1315)
- `FeedbackNotesViewLabels` has two new keys, `picture` and `openPicture`; code that builds a full labels object adds them. `Partial` labels are unaffected. (#1318)
- `ChangeListProps.days` is optional; code that reads it from the props type needs `?? []`. (#1316)
- The select tool's overlay (`custom/page-notes-overlay`): its marks are cut to what the page shows, for notes of an earlier visit and of this one, and so is the tint on the lines of a text being noted. A target in a collapsed section, or in a list that has scrolled past it, gets no mark. An area whose scroller has no box is not drawn at the window's corner, and the list says it is no longer on the page. A mark's number now has `data-slot="page-notes-mark-number"` and `data-tone`. (#1326)
- `AppShell`: below desktop widths, the header's right-hand group (`headerActions`, the search button and, in the rail layout, `userMenu`) can now shrink once the brand and the breadcrumb are cut to nothing. Content there that can wrap or shrink by default now gives way too: a plain button's label wraps, an `Input` narrows. `shrink-0` on such content, or `whitespace-nowrap` on text, keeps the old behaviour. Desktop widths and headers that already fit render as before. The header's class strings change: the breadcrumb's `<nav>` and, in the rail layout, the brand slot (`data-slot="app-shell-brand"`) and the breadcrumb's wrapper gain `shrink-100000`, and the right-hand group has `min-w-0` instead of `shrink-0`, so a test that pins the header's markup needs them. (#1323)
- `FeedbackLauncher` with `modalLayers` on and a layer open, also with one copy of Radix: the panel's menus open above the panel instead of under it. The `Esc` that closes the panel or one of its menus is taken at the window, so the app's own `Esc` listeners (on the document, an element or a React `onKeyDown`) do not hear it. Focus events inside the panel's menus and inside the narrow sheet, and wheel and touch events inside the menus, stop at `body`, so listeners on the document or window do not hear them. A `focus()` call that moves focus behind the narrow sheet is no longer pulled back into it (Tab and Shift+Tab still wrap). Without `modalLayers` nothing changes. (#1328)
- `Timeline`: an item whose next element is completed now carries `data-next-completed`, so a DOM snapshot of a stepped Timeline changes, and `Timeline`'s `ref` is in its props type. On a server-rendered page the completed separator's colour appears when the page hydrates instead of at first paint. An app that recoloured that separator through the old `:has()` variant now uses the `data-next-completed` variant on the item; see `docs/components/timeline.md`. (#1293)

### Fixed

- Nine client modules re-exported with `export *`, which Next.js does not support in a `"use client"` module. Before, the webpack build (`next build --webpack`) stopped with "It's currently unsupported to use "export *" in a client boundary" when a Server Component imported `components/form`, `components/sonner`, `custom/annotated-document-viewer`, `custom/document-viewer`, `custom/schema-form`, `custom/tanstack-table/utils` or `custom/tree` (Turbopack built them). `custom/draw-pad` and `custom/credit-card-scanner` had the same `export *` and also needed the `demo` fix below. They now list their re-exports by name, and each subpath exports the same names as before. A name that `react-hook-form`, `sonner`, `react-doc-viewer` or `@headless-tree/*` adds in a later version is not passed through until this library lists it; import it from the package directly. (#1312)
- `AppShell`: on a narrow screen the header's right-hand group no longer pushes the row past the edge of a 375px phone when an app's control there can cut its own label (`shrink`, a minimum width that fits its padding and avatar such as `min-w-12`, `justify-start`, and `truncate` on the label). The shell's buttons and `headerStart` keep their size. See "A narrow header" in `docs/components/app-shell.md`. (#1323)
- `FeedbackNotesView`: a label passed as `undefined` keeps its English default; `labels={{ note: undefined }}` threw. (#1318)
- `FeedbackLauncher`: a `File` listed twice in `failed` now shows once in the partial view, without React's duplicate-key error, and Retry gives it to `onRetry` once. Before, it showed twice and `onRetry` got it twice. (#1315)
- `custom/document-viewer` exports the `ReportLoadError` type, the callback type `useLoadError()` returns, so an app's own renderer can name it. (#1322)
- `custom/draw-pad` and `custom/credit-card-scanner` can be imported from the published package: dist now has the `demo` files they re-export (`DrawPadDemo`, `CreditCardScannerDemo`), so a bundler no longer stops with `Module not found: Can't resolve './demo'`. The exports map does not change. (#1322)
- `FeedbackLauncher` with `modalLayers`: above a `Dialog`, `Sheet` or `Drawer` from another copy of Radix than the library's, the panel could not be clicked or typed into at desktop width, and `Esc`, the panel's menus and the narrow sheet above an alert dialog misbehaved. The panel and its menus now take pointer events and focus on open, and `Esc` closes the menu, then the panel, then the layer. (#1328)
- `Timeline`: the separator colour no longer uses a `:has()` selector. That rule, compiled into every app's stylesheet whether or not it shows a Timeline, made Chrome restyle large subtrees (a big editor's whole DOM) on each DOM change. The `Timeline` now marks its items itself and keeps the marks up to date as items move, come, go or complete; the look is unchanged. (#1293)

## 0.17.1 (2026-12-22)

A patch release. `FeedbackLauncher` can stay usable above a dialog or a drawer when an app turns it on, a backslash in the quoted text of notes is escaped, so a note's words read back safely, and `MasterDataGrid` can write a CSV file for a spreadsheet that uses a decimal comma. With the defaults and the launcher mounted once in the layout, nothing an app sees changes except the two fixes under Fixed. No new dependencies.

### Added

- `FeedbackLauncher`: `modalLayers` (default `false`). When it is on and a dialog or a drawer is open, the launcher's button moves inside that layer, its panel opens one step above it, and Esc closes the panel before the layer. A custom `trigger`, or an `inline` button, is replaced by the round button while a layer is open. With `modalLayers`, `createSelectOnPageTool` can be started from inside a library dialog or drawer; without it, the tool stays unavailable while a modal layer is open, as in 0.17.0. In the layer, the button is the layer's last row, not `fixed`, on the right or the left by `placement`, so it covers nothing: the layer grows by that row (about 50 to 65 px), a layer that scrolls has it at the end of the scroll, and `className` is not applied there. (#1306, #1308, #1310, #1311)
- `lib/modal-layer` (`findModalLayers`, `findTopModalLayer`, `layerZIndex`, `shieldFromModalLayer`, `MODAL_LAYER_SELECTOR`) and `hooks/use-top-modal-layer` (`useTopModalLayer`). `mountOverlay` (`lib/mount-overlay`) takes an optional second argument, `{ shield: true }`: while a dialog or a drawer is open, it keeps that layer from treating the overlay as outside of itself (the page's own `onBlur` does not run when focus moves from the layer into the overlay), and with none open it changes nothing. The select tool always asks for it, so where an app puts its own `trigger` inside a dialog, a press in the tool's overlay no longer closes that dialog. (#1306, #1308)
- `MasterDataGrid`: `export.delimiter` (`","` or `";"`) and `export.decimalSeparator` (`"."` or `","`) for the CSV export, so a spreadsheet in a decimal-comma region, such as Excel in Turkish, opens the file as columns and reads its numbers. Only number cells get the decimal comma; text and dates stay as they are, and the formula rule holds for both delimiters. The defaults keep today's file. `exportToCSV` takes the same two options. (#1307)

### Fixed

- `lib/page-notes` and `lib/page-notes-text`: a backslash in the text the notes put in double quotes themselves (a note's words, a quoted piece of text, an element's text, a column, a heading, a test id, and the names an area covers) is now written as `\\`; an element's own role and name (`button "…"`) is written as before. The reader reads `\\` in a note's words back as one backslash and `\"` as a quote. Before, words that ended in a backslash, such as a folder path `C:\data\`, could be read wrongly at the short level: when the text after the token held quotes, the words ran on to the end of the line and the note lost its kind and place. Items sent before this read as they did, except that two backslashes in a row in a note's words (a network path `\\server\share`) now read as one. The lines under a note are kept as written, so `FeedbackNotesView` shows a backslash in their quoted text as `\\`. A 0.17.0 reader shows the backslashes in a note's words in 0.17.1 text doubled and, at the short level, still misreads words that end in a backslash, as before. The data (`PageNotesData`) does not change. (#1305)
- `focusablesOf` (`lib/page-picker`) no longer steps into parts of the page hidden with `aria-hidden`. This holds with the defaults too, so the select tool's keyboard walk skips them. (#1306)

## 0.17.0 (2026-12-21)

A minor release: **Select on page** for `FeedbackLauncher`, and a view that reads its notes back. A person points at an element, a piece of text or an area of the live page and writes a note on each. The notes travel in the item's text, and `FeedbackNotesView` shows them later as cards beside a to-scale map of the page. Everything is new modules, except that the text `lib/page-notes` writes now has a token on each note's first line, and what `lib/page-anchors` returns has new fields and names a scroller differently (see Changed). No new dependencies.

### Added

- `createSelectOnPageTool` (`@ayasofyazilim-clomerce/ui/custom/feedback-select-tool`): a launcher tool for `attachmentTools`. It opens `PageNotesOverlay` (`custom/page-notes-overlay`), a bar with Element, Text and Area modes, a keyboard picker, a note box and numbered marks, while the page stays live. A person adds up to 10 notes of up to 500 characters. The tool returns them as a detail (a chip with View, Edit and Remove). Where the browser can crop a screen capture (Chromium) and the image strip has room, a note can also add a picture of the selected part to the strip, as an ordinary image. Editing the chip brings back the marks that `findAnchor` is sure of; the others say there is no mark on the page yet. The tool loads the rest of its code the first time it is pressed. It is not available while a modal layer is open. Texts are props with English defaults (`labels`, and `words` for the fixed words of the sent text). (#1303)
  - **To wire it:** add the tool to `attachmentTools`, and send `composeFeedbackText(draft)` instead of `draft.text`, or the notes are left out. Pass the launcher's image limits to the tool (`types: acceptedImageTypes`, `maxBytes: maxImageBytes`), so a picture made by the tool is never refused by the launcher. The pictures reach `onSubmit` with the other images, so no new upload code is needed. To read the notes back, put `FeedbackNotesView` on the item screen with the item's text. See `docs/components/feedback-select-tool.md` and `docs/components/feedback-notes-view.md`.
- `FeedbackNotesView` (`custom/feedback-notes-view`) and `parsePageNotesText` (`lib/page-notes-text`). `parsePageNotesText(text)` reads the block of notes out of an item's text, along with the sender's own words above it. It never throws, and returns `null` for text it doesn't understand. `FeedbackNotesView` shows a card per note and a to-scale map of the sender's window, with a numbered box per note. Pointing at or focusing a card lights up its box, and the other way round. It takes props only: the text or the parsed notes, labels with English defaults, `selected` and `onSelect`, and an optional `onShow(note)` and `canShow(note)`. It fetches nothing and draws every string as text, and limits bound the work on untrusted text. (#1299)
- `findAnchor` (`lib/page-anchors`) finds a described element, piece of text or area again. It returns `null` when it is not sure, and never picks between two candidates. Anchors get the optional fields `nameUnique`, `unique`, `uniqueInBlock` and `windowBox`; anchors made before read as before. (#1303)
- `isPageNotesData` (`lib/page-notes`), plus `lib/page-picker` and `lib/region-capture`, the parts under the overlay. (#1303)

### Changed

- `lib/page-notes`: in the text it writes, each note's words (and its address, when it has one) are followed by a token that no translation changes. It holds the note's kind and, where known, its place in the window: `[element 300,76 120x24]`, or `[element]` alone for a note made before 0.17.0. At the short level, ` — ` and what the note points at still follow on the same line. A reader can then draw the note on a map. Code that compares the written text exactly needs the token added. Each note's first line is longer by the token (about 25 characters), so `fitNotes` may pick a shorter level, or return `null`, for a budget that fitted before. (#1303)
- `lib/page-anchors`: `describeElement` now returns `nameUnique` and `windowBox`, and `describeRange` returns `unique`, `uniqueInBlock` and `windowBox`, where they apply. A snapshot or a `toEqual` on what they return needs the new fields. The `scroller` field of every anchor is written as `role "name"` only when no other element has that name; otherwise it is the role or the tag alone. (#1303)

## 0.16.1 (2026-12-21)

A patch release: `DocumentViewer` tells an app when a PDF cannot be shown. Nothing existing changes, and there are no new dependencies.

### Added

- `DocumentViewer`: `onLoadError(document)` is called once for each `uri` when a PDF cannot be shown, because it fails to load, its source cannot be read, or a page fails to draw. An app that waits for `onReachEnd` can then tell that the end will not come, and offer to open the file instead. What the viewer shows does not change. It is for PDFs only, like `onReachEnd` and `onReadProgress`. `LoadErrorProvider` and `useLoadError` are exported for people who render the PDF renderer themselves, and there is a new subpath `custom/document-viewer/load-error`. (#1300)

## 0.16.0 (2026-12-21)

A minor release. `DocumentViewer` tells an app how far a PDF has been read and when its end was reached. `FeedbackLauncher` gets an "Attach a file" button, and its tools can add text to an item, the groundwork for a "select on page" tool; `onSubmit` and `onRetry` get a third argument, and the draft, the tool context and the labels gain required members (see Changed). `MasterDataGrid`'s CSV export no longer writes cells that a spreadsheet would run as formulas. One new dependency: `papaparse`, loaded only when a CSV is exported.

### Added

- `DocumentViewer` takes `onReachEnd(document)`, called once per PDF when the end of its last page has been in view after every page is drawn. It is for PDFs only and never fires for a failed load; where there is no `IntersectionObserver` it fires once the PDF is drawn. `ReachEndProvider` and `useReachEnd` are exported for people who render the PDF renderer themselves; the new subpath `custom/document-viewer/reach-end` also exposes `ReachEndMarker`. (#1292)
- `DocumentViewer` takes `onReadProgress({ document, furthestPage, pageCount })`, called as a PDF is read with the furthest page that has been on screen (at least half of the page, or half of what the viewer shows). It fires when the first page is on screen and then only when the furthest page moves on. It is for PDFs only, and the last page is reported before `onReachEnd`. `ReadProgressProvider` and `useReadProgress` are exported for people who render the PDF renderer themselves; the new subpath `custom/document-viewer/read-progress` also exposes `ReadProgressObserver` and `showsPage`. (#1295)
- `FeedbackLauncher` tool results `{ details }`: a tool can add text to an item, shown as chips with View, Edit and Remove; the text counts toward `textMaxLength`. Also new: `FeedbackDetail`, `FeedbackToolResult`, `needsFileRoom` on a tool, and `composeFeedbackText`, `detailsLength` and `DETAIL_SEPARATOR` in `lib/feedback-compose`. (#1290)
- `FeedbackLauncher`: an "Attach a file" button next to "Add image". It is off until the app passes `acceptedFileTypes` (extensions such as `.pdf` and/or MIME types). `maxFiles` (default 10) and `maxFileBytes` (default 10 MiB) limit the files, counted apart from the images. The files reach `onSubmit(draft, images, files)` and `onRetry(ref, images, files)` as a third argument; `failed` may hold images and files in one list, told apart by the `File` object, and Retry still never calls `onSubmit`. Ten new optional texts, and a new `matchesAcceptedFile`. (#1296)
- `lib/accessible-name`, `lib/page-anchors` and `lib/page-notes` describe an element, a piece of text or an area of a page in words, and format notes as a block that fits a character budget. They never read private regions (`data-feedback-private`), form fields or what is not drawn. An id that is repeated, looks generated or looks like personal data is not written down. (#1290)

### Changed

- `FeedbackLauncher`: `FeedbackDraft` has a required `details` array, and the context a tool's `run` gets has required `filesLeft`, `details` and `textBudget`. An app that builds a draft or a context by hand (a test, a story) adds them. To send the details with the text, an app sends `composeFeedbackText(draft)` instead of `draft.text`. An app that only passes `onSubmit` and tools changes nothing. (#1290)
- `FeedbackLauncher`: `onSubmit` and `onRetry` are called with a third argument, the files (`[]` when the app turns files off). A test that asserts the exact arguments (`toHaveBeenCalledWith(draft, [file])`) adds `, []`. `FeedbackLauncherLabels` has ten new keys, so an app that types a full labels object (not `Partial`) adds them. An app that turns files on uploads `files` in `onSubmit` and `onRetry`; files it doesn't upload are lost. (#1296)
- `validateAttachments` reads an `accept` entry that starts with a dot as a file extension and matches it against the end of the file name. Before, such an entry matched nothing. (#1296)
- `MasterDataGrid`: `exportToCSV` (`custom/master-data-grid/utils/export-utils`) now returns `Promise<void>`, because it loads `papaparse` on demand. A caller that needs the file to be saved when the call returns awaits it. (#1291)
- `MasterDataGrid`: the CSV export puts a `'` in front of some text that used to be written as it was. Cases include `x;'=1` for `x;=1`, `'- item` for a line in a value that starts with `-`, and `100,'- TL`. A negative number in the first column is now written as text (`'-12`), so a spreadsheet's `SUM` skips it. `-Infinity` is written as text too (`'-Infinity`). (#1294)

### Fixed

- `MasterDataGrid`'s CSV export keeps a formula from running, whether a spreadsheet splits the file on commas, on semicolons (such as Excel in Turkish) or on tabs. A value that starts with `=`, `+`, `-`, `@`, a tab, a line break or the full-width `＝` `＋` `－` `＠` gets a leading `'` and is quoted. Inside a value, `=`, `+`, `-`, `@` or their full-width forms right after a `;`, `,`, tab or line break (with any quotes in between) get a `'` too: `x;=1+2` is written `x;'=1+2`. Cells with a line break are quoted. Finite numbers stay as they are, except a negative number in the first column. (#1291, #1294)
- `DocumentViewer` reloaded the PDF, and went back to page 1, each time the app re-rendered it. (#1292)
- The README's monorepo example lists `@ayasofyazilim-clomerce/schema-form-core` in `transpilePackages` too. `@ayasofyazilim-clomerce/ui-native` is marked not yet published. (#1281)

## 0.15.0 (2026-12-20)

A minor release: two image tools for `FeedbackLauncher`, a screen snip and a drawing editor, with the parts they are made of. Everything is new modules; nothing existing changes, and there are no new dependencies.

### Added

- `createSnipTool` and `createDrawAction` (`@ayasofyazilim-clomerce/ui/custom/feedback-image-tools`): two plain objects for `FeedbackLauncher`'s existing `attachmentTools` and `attachmentActions` props, so the form, the send flow and the upload do not change. **Snip** lets the person pick a tab, window or screen in the browser's own picker, drag over the part to keep, and use it as it is or draw on it first; the result is a PNG file. **Draw** is a pencil on each thumbnail that opens the picture in the drawing editor and puts the edited picture in its place (same type, `-edited` added to the name). The overlays and the editor load on first use, so an app that does not use the tools pays nothing. The tools take the app's `types` and `maxBytes`, and every label is a prop with an English default (`label`, `snipLabels`, `editorLabels`). Snip needs `getDisplayMedia`, which phones mostly lack: `useScreenCaptureSupported()` lets an app hide it there, and Draw works everywhere. (#1287)
- `ImageMarkupEditor` (`custom/image-markup-editor`) and `ScreenSnip` (`custom/screen-snip`), usable on their own: a drawing editor with a pen, arrow, rectangle, ellipse, text and a solid **Hide** box, four colours, undo and a keyboard crosshair; and a full-screen view over a frozen picture with a draggable, resizable selection. (#1287)
- The libraries they are made of: `lib/image-markup` (pure drawing), `lib/encode-image` (PNG first, then lossy, then smaller, until the picture is under the byte limit), `lib/load-image`, `lib/screen-capture`, `lib/snip-selection`, `lib/mount-overlay` and `lib/fill-template`, and the hook `hooks/use-screen-capture-supported`. (#1287)

## 0.14.0 (2026-12-19)

A minor release: a new module, `FeedbackThread`, that shows one feedback item's conversation, with a matching slot on `FeedbackLauncher`; keyboard support for the group headers of `MasterDataGrid` (their markup changes, see Changed); and a clearer reason in `FileUploader` when a file type is not accepted. No new dependencies.

### Added

- `FeedbackThread` (`@ayasofyazilim-clomerce/ui/custom/feedback-thread`): the read side of `FeedbackLauncher`. It shows one feedback item as a thread on the `Timeline` parts: the message that was sent with its pictures, then the replies and the events (a new status) in the order they happened, and a slot for the app's reply box. A picture is a link that opens larger in a new tab (`rel="noopener noreferrer"`); its `src` is used as given. The remove button on a picture shows only when `onRemoveImage` is given: the library neither decides permissions nor asks for confirmation. Props only (texts with English defaults): it fetches nothing and has no date or language logic. (#1282)
- `FeedbackLauncher`: `renderSentExtra({ close })`, content under the thank-you text once an item is sent, for example a link to the person's own feedback; `close()` closes the panel. Nothing is shown by default, so no app changes. It is not shown after a partial failure, where Retry stays the one action. (#1282)
- `MasterDataGrid`: `grouping.renderGroupLabel`, so an app gives a group header's text and the grid draws the button and the arrow around it, which keeps keyboard support. It gets `groupValue`, `subRows`, `subRowCount`, `isExpanded`, `depth`, plus `label` (the group's name as the grid gives it) and `hasValue`, so an app never prints the `"null"` of the group without a value. The `TableBodyRenderer` subpath takes the matching prop. New optional resource `table.noGroupValue` (English default "No value"), the hidden name of a header that has no group value. (#1284)

### Changed

- `MasterDataGrid`: the default group header is now a real `<button>` with `aria-expanded`. Tab reaches it, Enter and Space open and fold it, and a screen reader hears whether it is open. A click anywhere on the row still toggles the group, once. The look is the same apart from a focus ring. What an app's tests may notice (#1284):
  - one more Tab stop and one more button for each header, which matters to a test that counts buttons or matches a loose name;
  - a click on the header's button stops there, so ancestor and `document` click listeners no longer see it (a click elsewhere in the row still reaches them);
  - the `hideGroupParentRows` toggle is named after its group (its `groupLabelField` label, else the group's value) and not "Expand" or "Collapse", and it now has `type="button"` and `aria-expanded`;
  - the checkbox of the no-value group is "Select group No value", not "Select group";
  - header text has a space between the label and the count ("A (3)", was "A(3)"), which shows in `textContent`; the no-value header's `textContent` holds its hidden name ("No value (1)").

### Deprecated

- `MasterDataGrid` `grouping.groupFallbackRenderer`: it still works as before, with no button of the grid's own. Use `renderGroupLabel`, or add a button to the fallback. (#1284)

### Fixed

- `MasterDataGrid`: a group header could not be reached with the keyboard, and a screen reader did not hear whether it was open. (#1284)
- `FileUploader`: the reason for a rejected file type lists the accepted extensions, each once (`File type must be one of .pdf, .docx`), instead of every MIME type next to its extensions. An `accept` entry without extensions, or with a wildcard type such as `image/*`, also shows its MIME type, because a wildcard accepts every file of that family. An app test that asserts the old MIME listing needs its expected text updated. (#1283)

## 0.13.1 (2026-12-18)

A patch release: `FileUploader` says why a file was rejected in the app's language. No new dependencies.

### Added

- `FileUploader` texts `FileUploader.Error.FileInvalidType{0}` and `FileUploader.Error.FileTooLarge{0}`; the reason in a rejected file's toast now follows the uploader's `t`, so an app that passes `t` gets the whole toast in its language. A reason for too many files reuses `FileUploader.CannotUploadMoreThanOne` and `FileUploader.CannotUploadMoreThan{0}`. New exports `getRejectionReason` and the type `FileRejectionContext` from `custom/file-uploader`. (#1279)

### Changed

- `FileUploader` (default text only, no type change): `FileUploader.RejectedFile{0}` now reads "File {0} was rejected: {1}" (was "… was rejected because of {1}"), and the English reasons are the uploader's own ("File is larger than 2 MB", "File type must be one of …", "Cannot upload more than 1 file at a time") instead of react-dropzone's. An app that asserts on the old English toast text needs to update it. An app that passes `FileUploader.RejectedFile{0}` keeps its own wording, with the reasons in the right language once it adds the two `Error` keys. (#1279)

## 0.13.0 (2026-12-18)

A minor release: a new module, `ChangeList`, for a record's change history; a new module, `FeedbackLauncher`, a button and panel for sending feedback; a new module, `RelationCanvas`, a canvas of records and how they relate; for `MasterDataGrid`, a Search box and sorting that run on the server (which also changes how a grid in default mode keeps its page, see Changed) and a selection that holds every selected row of a grouped or server-paged grid; and a `MultiSelect` fix for disabled options. One new dependency: `@xyflow/react` 13.1.0, pinned exactly (MIT), which only `custom/relation-canvas` loads.

### Added

- `ChangeList` (`@ayasofyazilim-clomerce/ui/custom/change-list`): a change history list on the `Timeline` parts. One entry per save sits under a heading per day, with the old value of each field struck through next to the new one. It takes entries that are already written for the reader (`who`, `action`, `time`, `fields`, an optional `detail` line, and a `summary` with `firstValues` that fold behind a toggle) and its texts as props, with English defaults. `footer` renders under the list, and under the empty text, for a count and a pager. It knows nothing about where the entries come from and renders from a server page. (#1270)
- `FeedbackLauncher` (`custom/feedback-launcher`): a round button that opens a one-card panel for sending feedback, a popover on a wide screen and a bottom sheet on a narrow one, with the button in a corner or inline. One text box (the title is made from its first line, `titleMaxLength` default 80), an icon toolbar with an "Add image" button, a "who can see this" menu (`visibilityOptions`, each with an optional `icon`), the page it was sent from, and Ctrl/Cmd+Enter to send. Optional `suggestions` are starter chips shown while the box is empty. Closing keeps the draft; there is no Cancel button. Props only (`onSubmit`, `onRetry`, `labels`), with `attachmentTools` and `attachmentActions` for ways to make or edit an image. `validateAttachments` (`lib/validate-attachments`) is the type, size and count check every image goes through. (#1274)
- `MasterDataGrid`: `serverFilters[].searchBox`, a Search box that searches on the server. A static page that uses it needs a `<Suspense>` boundary around the grid. No app has to change anything. (#1269)
- `MasterDataGrid`: `serverSorting` (`true` or `{ defaultSort }`), a sort picked in a column's menu goes to the server through the URL (`sorting=<column id> asc|desc`, with a `prefix` `<prefix>.sorting`), so it sorts every page of a server-paged list. New type `ServerSortingConfig`. `getGridUrlParams` takes `defaultSort` and returns `sorting`, so an app that spreads the whole result into an API call would now send it too (the documented use spreads only `query`). With the flag, the server page must map the column id to a field it allows, and a static page needs a `<Suspense>` boundary around the grid. No app has to change anything. (#1271)
- `MasterDataGrid`: `selection.onSelectionChange` gets the ids of every selected row as a second argument, also of rows on another server page. (#1276)
- `MasterDataGrid`: `grouping.onExpandedChange`; together with `grouping.expanded` the app owns which groups are open, for an "Open all" button. `selection.groupCheckbox` ticks a whole group, `selection.selectAll: false` hides select-all, `enableRowCount: false` hides the total. All optional. New optional resource `column.selectGroup`. (#1276)
- `RelationCanvas` (`custom/relation-canvas`): a read-only canvas of records in frames around one record, joined by lines, with pan, zoom and fit, "Needs attention" and group filters, a details panel with connections, and a controlled or uncontrolled view. `RelationCanvasLoading` (`custom/relation-canvas/loading`) is its server-safe loading shape. Built on `@xyflow/react` 13.1.0 (new dependency, MIT); only apps that import the canvas load it. An app whose Jest tests import it must let `@xyflow/*` and `d3-*` through `transformIgnorePatterns`, because they ship ES modules only. An app with its own `@xyflow/react` at another version installs two copies. (#1277)

### Changed

- `MasterDataGrid` in default mode (no `prefix`): a server filter change returns the grid to page 1, and calls `onPaginationChange` when that moves the page (it used to keep the page). After mount the page follows the URL: Back, Forward and links move the grid to the page they name, or to page 1 when they name none, and call `onPaginationChange` (the grid used to write its own page over them; only the page follows, the grid still keeps its own page size and writes it over a link's `maxResultCount`). A page past the last one is kept, as in prefix mode (the grid used to go back to page 1; it can happen on Back after rows were deleted). The side panel's Clear keeps `maxResultCount`. (#1269)
- `MasterDataGrid` with a `prefix`: the pager shows page 1 as soon as a filter changes, before the rows arrive, and a page size that is still loading survives a filter change. (#1269)
- `MasterDataGrid` `selection.onSelectionChange`: its rows come in data order and are every selected row in `data`, also those folded, filtered out or on another page. A test that asserts `toHaveBeenCalledWith([row])` needs the ids too. (#1276)
- `MasterDataGrid` `groupFallbackRenderer` gets a nested group's rows in `subRows` and `subRowCount`, not one row for each sub-group. (#1276)
- `MasterDataGrid`: the footer's "n of m selected" also shows when the selected rows are all on other server pages or hidden by a search ("0 of 6"). With `enableVirtualization` and `grouping` together, which never drew group headers, the checkbox on a group's blank line is now disabled (it ticked the whole group). (#1276)
- `withRowsSelected` moved from `custom/master-data-grid/utils/tree-rows` to `utils/row-selection`, and `selectablePageRows` there replaces `selectablePageTreeRows`. (#1276)

### Fixed

- `MasterDataGrid`: the toolbar's Reset also clears the text of the local search. (#1269)
- `MasterDataGrid` with `manualSorting`: the toolbar's Reset calls `onSortingChange([])`. It used to clear the arrow only, so the rows stayed sorted. An app that navigates from `onSortingChange` in default or prefix mode still keeps the sort when Reset also changes the page or the page size: use `serverSorting` there. (#1271)
- `MasterDataGrid`: Reset is offered whenever the sort is not the default one. It used to go missing when a sorted list came back from its loading skeleton. (#1271)
- `MasterDataGrid`: `onSelectionChange` lost the selected rows that were folded, filtered out or on another page. (#1276)
- `MasterDataGrid` with `grouping`: a search, local or `searchBox`, opens the groups that hold a match; the total and the group counts count rows, not headers; select-all covers folded groups and reports no row twice; a ticked row that `rowSelectable` locks keeps its tick. (#1276)
- `MultiSelect`: Select all selects only the enabled options and a second click clears them; Select all, Clear and Backspace leave a disabled option's value as it is, so Clear now reports the disabled values it keeps instead of `[]`. (#1275)

## 0.12.1 (2026-12-15)

A patch release: a breadcrumb no longer loses a record's step on a full page load. No new dependencies.

### Added

- `AppShellBreadcrumb.pending` (optional) and the `pendingIds` option of `breadcrumbTrail`: a crumb that holds the place of an id segment no title names yet, with an empty `label`. `AppShell` draws it as a placeholder. (#1267)

### Fixed

- `AppShell` breadcrumbs: on a hard page load a record's step was missing from the server HTML and the first client render, and appeared only after hydration. An id segment that no `BreadcrumbTitle` names yet now keeps a placeholder crumb on the server and while hydrating (the same output on both, so no mismatch), and the title replaces it when it arrives. The title itself is not in the first HTML for a page under a route-level loading boundary, because its record is not fetched yet when the header is sent. An id segment that no page names is left out again once the document has loaded. An app that renders its own trail from `useBreadcrumbs()` should draw or skip a crumb with `pending: true`. (#1267)

## 0.12.0 (2026-12-15)

A minor release: an item menu of `PageSidebar` gets a visible collapse button by default (see Changed). No new dependencies.

### Added

- `AppShell`: `currentEntryBadge` (default `true`). With `navLayout="rail"`, `false` leaves the current entry's badge out of the header, for an app whose rail already marks the current entry; the page list sheet still names it. An app that wraps `AppShell` in its own frame forwards the prop to use it. (#1263)
- `--field` token (transparent in `globals.css`): the fill of a form field, a table and an outline badge or toggle. On the filled page canvas it is the card colour. `Input`, `Textarea`, `Select`, `InputGroup`, `Table`, `Checkbox`, `RadioGroup`, `InputOTP`, the date picker, `TagInput` and SchemaForm's boolean widget draw it, and an app's own `bg-*` class still wins. (#1262)
- SchemaForm: `TextareaWidget` and `CheckboxesWidget` (`custom/schema-form/widgets/textarea` and `custom/schema-form/widgets/checkboxes`), thin wrappers around the stock widgets of the default `textarea` and `checkboxes` form fields that add the `--field` fill. An app's own widgets still win. (#1262)

### Changed

- `PageSidebar`: with `collapsible="icon"` the sidebar has a visible collapse button at the bottom, from the `md` breakpoint up, that stays in the icon rail. By default it shows when the sidebar is an item menu and every item has an `icon`, since an icon rail of `content` or of items without icons would be empty. `toggle` (`true` or `false`) decides it either way, and `labels.toggleSidebar` names the button and the rail. A page's own `SidebarTrigger` that shows from `md` up now sits beside the new button: hide it from `md` up, or pass `toggle={false}`. A phone-only trigger (`md:hidden`) stays. (#1264)

### Fixed

- `AppShell` with `chrome="filled"`: the page canvas no longer hides tab tracks, selected toggles, hovers and secondary badges, and form fields, tables and outline badges are filled, for any base colour, in light mode (dark mode and the default chrome are unchanged). (#1262)
- `MultiSelect` and `AsyncSelect` triggers and the rich text editor's loading placeholder take the `--field` fill. (#1262)
- The command palette (`CommandDialog`, the `AppShell` search) follows the theme's Menu colour, Menu appearance and Menu accent options, like the menus and the combobox (new `COMMAND_DIALOG_SURFACE` export). (#1265)

## 0.11.0 (2026-12-15)

A minor release: `ThemeConfiguratorLabels` gains required keys and `ThemeConfig.baseColor` is wider (see Changed). No new dependencies.

### Added

- Theme: a custom base colour. `baseColor: "custom"` with `customBaseColor: "#rrggbb"` draws the grays (page, cards, popovers, muted, borders, inputs, rings, sidebar and their text) from any colour, in light and dark, with every text token at 4.5:1 on its surfaces (`customBaseVars` in `lib/theme-custom-color`). A custom base offers the accents and a custom theme; any other theme becomes a custom one in the base colour. `ThemeConfigurator` lists Custom in Base colour with a colour picker. See [Custom base colour](docs/components/theme-configurator.md#custom-base-colour). (#1254)
- Theme: `chromeColor: "primary"` fills `AppShell`'s filled-chrome tokens from the theme's light primary: the header and rail fill and its text, a rail 25% darker, the page area on the base's `muted`, and without a highlight a soft line under the header (`--chrome-line`). An optional `chromeHighlight` hex sets the highlight, with its text picked by contrast (`chromeVars` in `lib/theme-custom-color`). The app still passes `chrome="filled"` when it is set. `ThemeConfigurator` has a Header and rail toggle, a Highlight toggle and a highlight colour picker. See [Header and rail colour](docs/components/theme-configurator.md#header-and-rail-colour). (#1255)
- `AppShell`: the filled header's line reads an optional `--chrome-line` token, else `--chrome-highlight` as before. (#1255)
- Theme: `cardShadow` (`none`, `small`, `medium`, `large`) and `cardBorder` (`on`, `off`), with `CARD_SHADOWS` and `CARD_BORDERS`. The theme CSS sets `--card-shadow` and `--card-border-width`. `ThemeConfigurator` has Card shadow and Card border controls (`card-shadow`, `card-border`). (#1257)
- `AppShell`: `sidebarCollapse` (`icon`, `offcanvas`, `none`), `sidebarVariant` (`sidebar`, `floating`, `inset`; tree layout) and `sidebarSide` (`left`, `right`). A right sidebar never collapses to icons. See [Sidebar options](docs/components/app-shell.md#sidebar-options). (#1258)
- Theme: `sidebarCollapse`, `sidebarVariant` and `sidebarSide`, with `SIDEBAR_COLLAPSES`, `SIDEBAR_VARIANTS` and `SIDEBAR_SIDES`, and the matching `ThemeConfigurator` controls (`sidebar-collapse`, `sidebar-variant`, `sidebar-side`). They are layout, so the theme CSS writes nothing for them; the app passes them to `AppShell`. (#1258)
- `ChartContainer`: `resizeDelay`, milliseconds to wait before the chart redraws while its container resizes (recharts' `debounce`). `AreaChart`, `BarChart`, `PieChart` and `RadarChart` forward it. With `300`, a chart beside `AppShell`'s sidebar redraws once after its slide instead of on every frame. Until then it shows its previous drawing, which looks small when the chart grows a lot (for example when its grid changes its column count). (#1259)

### Changed

- `ThemeConfig.baseColor` is now `BaseName` (`BaseColorName | "custom"`), and `themeColorsFor` takes a `BaseName`. Code that passes `config.baseColor` where a `BaseColorName` is expected must handle `"custom"`. (#1254)
- `ThemeConfiguratorLabels` has 27 new required keys. Code that builds the whole object (not a `Partial` for `labels`) must add them:
  - `customBaseColor` (#1254);
  - `chromeColor`, `chromeColorDefault`, `chromeColorPrimary`, `chromeHighlight`, `chromeHighlightDefault`, `chromeHighlightCustom` and `chromeHighlightColor` (#1255);
  - `cardShadow`, `cardShadowNone`, `cardShadowSmall`, `cardShadowMedium`, `cardShadowLarge`, `cardBorder`, `cardBorderOn` and `cardBorderOff` (#1257);
  - `sidebarCollapse`, `sidebarCollapseIcon`, `sidebarCollapseOffcanvas`, `sidebarCollapseNone`, `sidebarVariant`, `sidebarVariantSidebar`, `sidebarVariantFloating`, `sidebarVariantInset`, `sidebarSide`, `sidebarSideLeft` and `sidebarSideRight` (#1258).
- `Card` draws its shadow and border width from `--card-shadow` and `--card-border-width`, which `globals.css` defaults to the previous `shadow-sm` and `1px`. (#1257)

### Fixed

- `AppShell`: the sidebar no longer jumps while it collapses or expands. In the rail layout the entries and the toggle keep one spot, the labels are clipped instead of ellipsized and fade, and the buttons resize at the rail's pace. In both layouts the current page is scrolled into view up or down only, never sideways. (#1256)
- `Sidebar`: ⌘B / Ctrl+B leaves a sidebar with `collapsible="none"` alone instead of flipping and saving a state nobody sees. (#1258)
- `Combobox`: with `freeText`, a search that matches nothing lists only the free-text option instead of every item. The narrow-screen drawer has a visually hidden title (the `label`, then `searchPlaceholder`, then "Search..."), which stops Radix's warning about a missing `DialogTitle`. (#1260)

## 0.10.0 (2026-12-14)

New runtime dependencies: `dompurify` (for `HtmlContent`) and `@tiptap/react`, `@tiptap/starter-kit` and `@tiptap/pm` (for `RichTextEditor`). Each is used only by its own subpath export.

### Added

- `StatusBoard` (`custom/status-board`): records in columns by status, each column with a title, a count and a tone. Cards link to their record. A column has an empty state, "Show more" as a link or a button with a loading state, and a loading form for a `Suspense` fallback. It has no drag and drop. Texts are props with English defaults; `countLabel` is a string, so a server page can pass it. See `docs/components/status-board.md`. (#1248, #1249)
- `HtmlContent` (`custom/html-content`): shows HTML from an outside source, sanitized with DOMPurify, in prose styles from the theme's tokens. It removes scripts, handlers, `javascript:` links, forms, styles, classes, ids and SVG. It sanitizes in the browser and shows a `fallback` on the server render. It also exports `sanitizeHtml` and `htmlContentClassName` for client components. See `docs/components/html-content.md`. (#1250)
- `RichTextEditor` (`custom/rich-text-editor`): a rich text editor on TipTap that reads and writes HTML: headings, bold, italic, underline, strikethrough, lists, quotes and links, with undo and redo, and no images. Its toolbar is built from the library's controls, with texts in `labels`. A hidden input carries the HTML for forms. Links are web or email only. It shares `HtmlContent`'s prose styles. See `docs/components/rich-text-editor.md`. (#1252)
- `AppShell`: `chrome="filled"` fills the rail layout's header and rail from new theme tokens (`--chrome`, `--chrome-foreground`, `--chrome-highlight`, `--chrome-highlight-foreground`, `--chrome-canvas`, optional `--chrome-rail`), with a 2px highlight line under the header, the current entry's chip in the highlight and the pages on the canvas colour. The `chrome-surface` and `chrome-rail` utilities make the header's and the rail's contents, the app's own included, read on the fill. An ancestor with `data-app-shell-chrome="filled"` turns it on too. The page list, the phone sheet and the tree layout are unchanged. See [Filled chrome](docs/components/app-shell.md#filled-chrome). (#1251)

## 0.9.4 (2026-12-14)

### Added

- `Timeline`: `tone` on `TimelineIndicator` fills it with a theme colour (`primary`, `success`, `info`, `warning`, `destructive`, `muted`) and draws its icon in the token's `-foreground` colour; `indicatorSize="lg"` on `Timeline` makes room for the icon, with the items and separators moving along; `step` on `TimelineItem` is optional, for lists with no steps; `TimelineGroup` and `TimelineGroupTitle` put items under a heading, with `dateTime` for a `<time>`. Without the new props the timeline renders as before. See `docs/components/timeline.md`. (#1246)

## 0.9.3 (2026-12-14)

### Fixed

- `MasterDataGrid`: a cell whose renderer returns a button (a name that opens a side panel, say) keeps the cell's padding; only the row actions cell, whose menu fills it, drops it. A sortable header's label starts at 8 px, where its cells' text starts, instead of 12 px. A custom cell that relied on losing its padding around a bare button gets it now; wrap the button in a `div` to fill the cell. (#1244)

## 0.9.2 (2026-12-14)

### Fixed

- `NavigationGuardProvider`: after Stay, focus goes back to the link or button that asked, or to the menu's button when a menu item asked. It used to fall to the page body. (#1242)

## 0.9.1 (2026-12-14)

Depends on `@ayasofyazilim-clomerce/schema-form-core` 0.2.0.

### Added

- `SchemaForm`: `errorMessages`, texts for the validation messages by keyword (`required`, `minimum` …), with `{limit}`-style placeholders, so an app can show them in its own language. (#1238)
- `SchemaForm`: `createSchemaSections` (from `custom/schema-form`) puts a flat API schema's fields in titled sections and moves the data between the flat and sectioned shapes. See the Sections part of the SchemaForm docs. (#1240)

### Fixed

- `SchemaForm`: `fieldDependencies` works for a field inside a nested object (a form section), with dotted keys and targets in the same object. A target in another object is ignored, with a console warning. (#1237)
- `SchemaForm`: a `fieldDependencies` rule that is not met shows only the missing field's error, without "must be equal to one of the allowed values" and "must match exactly one schema in oneOf". (#1238)

## 0.9.0 (2026-12-14)

### Changed

- `AppShell` (`navLayout="rail"`): the header names the current page at every width, cut with an ellipsis in the room left after `headerStart`. Below 768px it used to hide the breadcrumb. The crumbs before the page still show from 1024px (`lg`). (#1236)
- `AppShell` (`navLayout="rail"`): with `headerStart`, the brand leaves the header below 640px (`sm`), where it could only shrink to a sliver, and heads the phone sheet instead, as in the tree layout. Without `headerStart` it stays in the header. An app that wants its brand in a phone header with `headerStart` finds it in the sheet. (#1236)

### Fixed

- `AppShell` (default `tree` layout): a crumb before the page cuts its text with an ellipsis when the header is narrow, instead of running over the separator and the next crumb, as the rail layout already did. (#1235)

## 0.8.0 (2026-12-14)

### Added

- `AppShell`: `navLayout="rail"`, a module rail and a page list under a full-width header. The rail lists the nav's top-level entries, links each to its first page and shows each entry's badge, actions (while expanded) and shortcut. It collapses to icons from a toggle at its bottom, saved as before, and keeps `railBelow`. The page list shows the current entry's pages with the tree's folders, badges, actions, filter and shortcuts. Below `pageListFrom` (`"md"` by default), a header button opens it in a sheet. Phones get one sheet with the whole tree. New `labels`: `collapseRail`, `expandRail`, `pages`. New `classNames.pageList`. New `firstHref` and `currentEntry` in `custom/app-shell/nav-tree`. See [Rail layout](docs/components/app-shell.md#rail-layout). (#1233)
- `MonthCalendar` (`custom/month-calendar`): a month grid with dated items in the day cells, as chips with a tone and an optional link. A crowded day shows "+N more", which opens the day's full list, and a narrow calendar shows counts. Texts are props, a date-fns locale names the months and weekdays, and a `yyyy-MM-dd` date lands on its day in every time zone. See [MonthCalendar](docs/components/month-calendar.md). (#1232)

### Changed

- `AppShellLabels` has three new keys: `collapseRail`, `expandRail` and `pages`. Code that builds a `Required<AppShellLabels>` must add them. (#1233)

### Fixed

- `TabLayout`: a horizontal tab row wider than its container now scrolls, starting from the first tab, instead of being clipped. The list is capped at its container and starts at the left. The exported `defaultClassNames.horizontal.tabList` constant matches. (#1231)

## 0.7.3 (2026-12-11)

### Added

- `useListTransition` (`hooks/use-list-transition`): one transition for a list's actions, with two flags. `pending` is true while any action runs, for the buttons. `reloading` is true only while an action started with `startRows` runs (a read or write that replaces the rows); pass it to `MasterDataGrid`'s `config.loading` so the rows dim. `startSide` starts an action that leaves the rows as they are (a connection test, an export, a poll) and sets only `pending`. Unlike a second `useTransition`, whose flag React holds until every overlapping action ends, a side action no longer keeps rows that have landed dimmed. (#1229)

## 0.7.2 (2026-12-11)

### Added

- `AppShell`: `railBelow` (px). From 768px up to just below it, the sidebar shows as the icon rail whatever the saved state is. The toggle, ⌘B / Ctrl+B and a folder in the rail expand it there without saving: the cookie and `onOpenChange` keep the wide-screen choice. Choosing a link collapses it again, and growing past `railBelow` brings back the saved state. The server still renders the saved state; hydration then switches a narrow screen to the rail without the width animation. See [Narrow screens](docs/components/app-shell.md#narrow-screens). (#1226)
- `SidebarProvider`: `collapseBelow`, the primitive behind `railBelow`, for every sidebar in the provider. `useSidebar` returns `isNarrow`, and its `open` and `state` are the ones shown on a narrow screen. Without `collapseBelow` nothing changes and `matchMedia` is not called. (#1226)
- `AppShell`: `headerStart`, a slot in the header after the sidebar toggle and before the breadcrumb (`data-slot="app-shell-header-start"`), followed by a separator when there are breadcrumbs. (#1226)
- `AppShell`: the current page stays in view. After each navigation, and when the sidebar collapses or expands, the active link is scrolled into view (`block: "nearest"`); in the icon rail, the top-level row above it, since a page inside a folder is hidden there. (#1226)
- `MasterDataGrid` cell editing: `editing.mode: "cell"`, typed before but never read, now edits every editable cell at once, with no Edit button. Changes collect per row. A changed row shows Save and Cancel, and carries `data-dirty` and a `bg-warning/10` tint, pinned cells included. Changing a value back clears it. See [Cell editing](docs/components/master-data-grid.md#cell-editing-editingmode-cell). (#1227)
- `editing.booleanEditor: "checkbox"` edits boolean cells with a checkbox, and shows a boolean cell that can't be edited as a disabled checkbox. (#1227)
- `editing.cellLabel(columnLabel, row)` names each editor. (#1227)
- `editing.onDirtyChange(rowIds)` reports the rows with changes in cell mode. (#1227)
- `CustomCellRendererProps.disabled`: set while the row's save runs. A custom editor should honour it. (#1227)

### Changed

- `SidebarContent`: a collapsed icon rail now scrolls (wheel, touch, keyboard) with its scrollbar hidden, instead of clipping the items below the fold. Its icon-mode `overflow-hidden` became `overflow-x-hidden` plus `[scrollbar-width:none]` and a hidden WebKit scrollbar. This applies to every `collapsible="icon"` sidebar, `AppShell`'s included. An app that relied on the rail clipping, or that passes its own `overflow-*` class for icon mode, should check its rail. (#1226)
- `MasterDataGrid` `editing.isColumnEditable`, typed before but never read, now applies in both modes: an open row in row mode shows a column it rejects as read-only. (#1227)
- `editing.onRowSave` may return `false` or reject to keep the row's changes, and a rejection no longer escapes the click handler. Its type widens to `void | boolean | Promise<void | boolean>`. (#1227)
- While `onRowSave` runs, in both modes, the row's editors, Save and Cancel are disabled, so no change can be made during the save. Other rows stay editable. A text, number, choice or date editor sends a change still waiting in its 150 ms delay when it loses focus, so a Save clicked right after typing takes it. (#1227)
- In row mode an open row's editors follow a value that changes from outside (new data for a key not edited), date pickers included. Before, they kept the value they opened with until the row closed. A keystroke still waiting to be sent is dropped when such a value arrives, as on Cancel. (#1227)
- The editing callbacks (`isRowEditable`, `isColumnEditable`, `cellLabel`, `onRowSave`, `onRowCancel`), `getRowId` and the `onDataChange` prop are read when they run. A new function on every render no longer rebuilds the columns, which remounted every cell and dropped keyboard focus. Of `editing`, only `enabled`, `mode` and `booleanEditor` rebuild them; a new `editing` object still re-renders every row, `memoizeRows` included, so new rules show at once. (#1227)
- In both modes, changing a cell back to its loaded value drops that key from the changes `onRowSave` gets. (#1227)
- A row with changes that `isRowEditable` then rejects keeps Cancel (not Save), in both modes, so its changes can be dropped. Before, it showed neither. (#1227)
- A boolean editor (switch or checkbox) sends its change at once instead of after the 150 ms text delay, so a Save clicked right after a toggle can't miss it. (#1227)

### Fixed

- `MasterDataGrid`: a date cell no longer drops its first pick. The picker is told not to report its loaded value (`emitOnMount={false}`) instead of the cell skipping the first report it hears, which in an empty cell was the user's pick. (#1227)
- `DatePicker` with `emitOnMount={false}` no longer reports its loaded value under React's StrictMode (development), which runs the mount effect twice. It now skips a report only while its date and time are still the ones it mounted with, so toggling `useTime` no longer reports the loaded value either. The grid's date cells and SchemaForm's date widget pass it; in a cell-mode grid the echo marked every row with a date-time, or a date not stored as `yyyy-MM-dd`, as changed as it loaded. (#1227)

## 0.7.1 (2026-12-11)

### Added

- `custom/app-shell/page-sidebar`: `PageSidebar`, a page's own section menu (a record's tabs, a settings page's groups) nested in AppShell's content area. It renders no second `main`, scrolls only its content area (the inset clips and stays the frame for floating triggers), marks the best-matching item by whole path segments (`isActive` overrides it) keeps a collapsed sidebar collapsed when the page re-renders and, on phones, becomes a sheet that closes when an item is chosen (unless `collapsible="none"`). Items are links (`href`) or buttons (`onSelect`) with icons as elements; the app filters them. Texts are `labels` with English defaults. See [PageSidebar](docs/components/page-sidebar.md). (#1223)
- `custom/app-shell/item-icon`: `ItemIcon` and `hasContent`, moved out of AppShell so PageSidebar shares them; AppShell renders the same markup. See [PageSidebar › The icon helper](docs/components/page-sidebar.md#the-icon-helper). (#1223)
- `custom/responsive-sheet`: `ResponsiveSheetContent` opens a `Sheet` from the right (or `wideSide="left"`) on wide screens and from the bottom on narrow ones, so a details drawer keeps the list visible on a desktop and becomes a bottom sheet on a phone. It takes `SheetContent`'s props except `side`, plus `breakpoint` (default `768`, as `useIsMobile`). The bottom sheet is capped at `85dvh` and scrolls, and the content carries `data-side`. `useResponsiveSheetSide` returns the side for children that follow it. The server render and the first client render use the wide side, so there is no hydration mismatch. See [ResponsiveSheet](docs/components/responsive-sheet.md). (#1219)
- `TabLayout`: an optional `badge` per tab, a `ReactNode` shown after the label, such as a count or a "needs attention" mark (`badge: <Badge variant="destructive">2</Badge>`). The app picks the component, colour and number. On a tab with a badge the label truncates and the badge stays visible. `false`, `null` and `undefined` show nothing, so `badge: count > 0 && <Badge>…</Badge>` works. Tabs without a badge render exactly as before, and the active tab is picked as before. (#1220)
- `custom/navigation-guard`: `NavigationGuardProvider`, `useNavigationGuard({ when, message })` and `useGuardedNavigation()` ask "Leave this page?" before a client navigation leaves a page with unsaved changes, and register `beforeunload` while a guard is on. Links use `onNavigate={onNavigate(href)}` (Next's `Link onNavigate`); code uses `push(href)`. `router.refresh()` and server actions are not affected; Back and Forward are not intercepted. Texts come as `labels` with English defaults; the buttons carry `data-testid="navigation-guard-leave"` and `"navigation-guard-stay"`. (#1224)
- `AppShell` asks through those guards when it is inside a `NavigationGuardProvider`: sidebar links and actions, breadcrumb links, ⌘K and shortcuts (`useAppShellNavigate` now goes through `useGuardedNavigation`), and so do `PageSidebar` item links. Without a provider nothing changes. (#1224)
- `custom/master-data-grid/default-resources`: `DEFAULT_MASTER_DATA_GRID_RESOURCES`, the grid's English texts, also exported from `custom/master-data-grid`. `getTranslations` falls back to it key by key, so an app's resources still win. (#1208)
- `custom/tanstack-table/labels`: `DEFAULT_TANSTACK_TABLE_LABELS`, `TanstackTableLabelsProvider` and `useTanstackTableLabels`, behind the new optional `labels` prop (`TanstackTableLabels`) of `TanstackTable` and its exported parts. (#1207)
- `custom/document-viewer`: `DocumentViewerLabels`, `DEFAULT_DOCUMENT_VIEWER_LABELS`, `DocumentViewerLabelsProvider` and `useDocumentViewerLabels`; `stepZoom` and the zoom limits from `custom/document-viewer/controllers`; `highlightSearchText` from `custom/document-viewer/renderers/pdf`. (#1195)
- `custom/master-data-grid/utils/server-filter-utils`: `dateFilterDay`, `datePickerTimeZone` and the type `FilterCalendarDay`; `formatFilterValue` takes an optional fourth argument, `dateTimeZone`. (#1190)
- SchemaForm: `tableArrayLabels` and `TableArrayLabels` from `custom/schema-form/fields/table-array/array-field-template`, and `ui:options.labels` on table-mode arrays. (#1206)

### Changed

No export or prop is removed or renamed, and every new prop or translation key is optional. These change what a screen reader announces or what the page shows, so app tests that find elements by name or id may need updating:

- `DatePicker` and `DateRangePicker` are named "Date" and "Date range" by default instead of "x"; with a visible `label` the name is the label alone. (#1211)
- `MasterDataGrid`: a filter chip's remove button is named "Remove filter: {filter}" (was the filter's name), and the rows-per-page select "Rows per page" (was the number). (#1216)
- `FileUploader`: remove buttons are named "Remove {file name}" (was "Remove file"), one upload reads "1 file", and `formatBytes(0)` returns "0 Bytes". (#1203)
- `PasswordInput`'s buttons take generated ids instead of `toggle-password-visibility-button` and `generate-password-button`; find them by role and name. (#1200)
- `MultiSelect`, `AsyncSelect` and `Selectable`: with values selected, the chips sit beside the trigger button in a wrapping grid instead of inside it, so `getByRole("button")` finds several buttons. In `AsyncSelect` a click on a chip or the clear icon no longer also opens the list. (#1209)
- `MultiSelect` puts its `id` prop on the trigger button. (#1204)
- `Combobox`'s trigger is named by its label instead of its value text. (#1202)
- `EmailInput`: a consumer `onChange` or `onKeyDown` runs alongside the built-in handlers instead of replacing them; call `preventDefault()` in `onKeyDown` to skip the built-in keys. Without `id` the input gets a generated one. (#1199)
- `AnimatedCounter`: each digit row is `fontSize * 1.25` tall, so at the default size the counter is 37.5px tall instead of 50px. (#1198)
- `DocumentViewer`: zoom stays between 0.5 and 3 (2 for images), and search matches the typed text literally. (#1195)
- `DateTooltip`'s trigger takes a Tab stop and shows a focus ring. (#1210)
- `TanstackTable`'s date filter sends each picked day as midnight in `localStorage.tenantTimeZone` (UTC when unset), the zone `DatePicker` writes in, instead of the browser's midnight. (#1205)
- `formatToLocalizedDate` shows a `yyyy-MM-dd` string as that calendar day in every zone; with the default options its time reads `00:00`. (#1212)
- A label passed as `undefined` to the camera scanners, `Webcam` or `DocxPreview` falls back to its English default instead of showing nothing. (#1194, #1197)
- `PaginationPrevious` and `PaginationNext` with a `label` are announced by that label; `MapDrawUndo` reads "Undo" while idle (was "Undo null"). (#1193)
- `ImageCanvas` shows a load error as a `role="alert"` element in the destructive colours instead of red text painted on the canvas; the document scanner's corner handles read "Drag the top-left corner" and so on. (#1196)

### Fixed

- `InlineColorPicker` (and so the theme configurator's custom colour): pressing Enter in the hex field applies the colour, not only leaving the field. The package now requires `react-aria-components` `^1.22.1`, the version its tests run on, instead of `^1.6.0`; an app whose lockfile held an older 1.x (for example 1.13.0 with `react-aria` 3.44.0) got a ColorField that applied the hex only on blur. Installing this version moves such an app's React Aria to 1.22.1 or later for every `aria/*` component, so check its date pickers, comboboxes and other React Aria screens in light and dark when bumping. (#1163)
- SchemaForm `useTableForArrayFields`: the remove, copy and move buttons of a table row now carry RJSF's ids (`root_rows_0__remove`, `__copy`, `__moveUp`, `__moveDown`), as the add button and the card buttons do, so they can be found by id. (#1159)
- `DocumentViewer`: the PDF search highlight escapes the PDF's text before it marks matches, so markup in a PDF is shown as text instead of being read as HTML. (#1222)
- `DocumentViewer`: the toolbar buttons and the search field have names (new `labels` prop), and searching for `(`, `[` or `*` no longer throws. (#1195)
- `MasterDataGrid`:
  - The filter tag, chip and clear buttons, the toolbar search and the inline edit fields have accessible names, from the new optional resource keys `filter.removeValue`, `filter.removeAppliedFilter` and `toolbar.searchLabel`. (#1216)
  - A client filter row's remove button and the mobile actions button have names (new optional key `filter.removeFilter`). (#1213)
  - Without `t`, or with keys missing, the grid shows English instead of raw resource keys, and the checkboxes, row menu and row-edit buttons have names. (#1208)
  - Icon-only inline row action buttons are named by the action's label. (#1160)
  - An edited `format: "date"` cell saves and reopens on the picked day in every zone. (#1215)
  - A `date` filter reopens on, and its chip shows, the picked day whatever the browser's and the tenant's zones. (#1190)
  - A `date-range` filter's chip shows the picked days. (#1162)
  - `export: { enabled: false }` hides the export menu. (#1214)
- `TanstackTable`: every text can be translated through the new `labels` prop (the English defaults are unchanged), and the extra-actions button is named "More actions". (#1207) The date filter's range chip shows, and chips use the filter's `locale`. (#1205)
- SchemaForm: the table-mode array buttons (add, remove, row menu, copy, move up, move down) have names, and `CustomStringArrayWidget`'s errors are tied to the input and announced. (#1206)
- `FilterComponent`: field labels point at their controls, the collapsible trigger is named by `filtersText`, and the date field's Clear button takes the new `clearText`. (#1204)
- `Combobox` link icons have a name (new optional `label` on `ComboboxLinkOptions`, default "Open"). (#1202)
- `ActionButton` is named once ("Save", not "Save Save"); `SelectTabs` options are `type="button"`, carry `aria-pressed` and follow a changed `value`; `TabLayout` tabs carry `aria-selected`; `PasswordInput`'s button ids are unique per input. (#1200)
- `CountrySelector`: the trigger is named by the new `triggerLabel` (default "Country") and the selected country; the selection is kept and marked; `tooltipText` shows; the new `noFlagText` replaces "N/A". (#1201)
- `EmailInput` is named by its `label`, its suggestions no longer submit a surrounding form, and the list is named by the new `dropdownAriaLabel`. (#1199)
- `AnimatedCounter` sizes its digit rows from `fontSize`, and screen readers read the value once instead of every reel digit. (#1198)
- `CameraSurface`'s camera switcher has a name, from `selectCamera` and the new debug keys on the scanners' labels. (#1197)
- `DrawPad`, `DocumentScanner` and `CornerAdjustment` (new `labels` prop) and `ImageCanvas` name their controls, and their fixed colours now use theme tokens. (#1196)
- `Webcam`'s recording and pause buttons have names; new `capturedImageAlt` and `recordingFailed` labels; `cameraReady` and `cameraError` are deprecated. (#1194)
- `Pagination`, `Breadcrumb`, `Spinner`, `ResizableHandle`, `PlaceAutocomplete` and the map controls take their aria text as props with English defaults; see [Primitive labels](docs/components/primitive-labels.md). (#1193)
- `CardBrandIcon`: the new `unknownBrandLabel` (default "Card") and `aria-label` name the glyph, and the fallback glyph has `role="img"`. `custom/card-brand-icon` now re-exports `components/card-brand-icon`; both paths keep working. (#1191)
- `DateTooltip`: the row labels come from the new `labels` prop (`DateTooltipLabels`), and the trigger can be focused by keyboard. (#1210)
- `DatePicker` and `DateRangePicker` describe the allowed date range to screen readers. (#1211)

## 0.7.0 (2026-12-10)

### Added

- `ThemeConfigurator`: a custom primary colour. Theme lists Custom last; it shows a colour picker and the box "Use the exact colour everywhere" (`exactColor`), and Chart colour gains Custom. The config stores one hex, `customColor`; `themeConfigToCss` derives the primary, sidebar primary, link and chart colours from it for light and dark, keeping the primary and the link readable unless `exactColor` is on (in dark mode on cards, popovers and the sidebar too; button text is near-white or near-black either way). Ten places that colour text with `text-primary` instead of `link` keep the exact colour (see the docs). (#1155)
- `lib/theme-custom-color`: `cssColorToHex`, `normalizeHexColor`, `contrastRatio`, `customColorVars` and `customChartVars`. (#1155)
- `aria/inline-color-picker`: `InlineColorPicker`, a colour area, hue slider and hex field built on React Aria Components. (#1155)
- `culori` dependency: converts the palettes' `oklch()` colours and works out lightness and contrast for the custom colour. It is pinned exactly (`4.0.2`) so the computed hex does not shift between installs. `culori/fn` is ESM-only: a consumer that runs Jest over `lib/theme` or the configurator must add `culori` to `transformIgnorePatterns` (Vitest and Node ESM need nothing). (#1155)

### Changed

- `ThemeConfiguratorLabels` has seven new keys: `custom`, `customColor`, `customColorArea`, `customColorHue`, `customColorHex`, `exactColor` and `exactColorHint`. They are required members of the interface, so code that builds a full labels object must add them; apps that pass `Partial<ThemeConfiguratorLabels>` are unaffected (the English defaults fill in). `DEFAULT_THEME_CONFIGURATOR_LABELS` has them. (#1155)
- `lib/theme`: `ThemeConfig.theme` widens to `ThemeName` (`ThemeColorName | "custom"`) and `ChartColorName` gains `"custom"`, so code that passes `config.theme` where a `ThemeColorName` is expected must handle `"custom"`. (#1155)

## 0.6.2 (2026-12-10)

### Added

- `custom/app-shell/breadcrumb-trail`: `breadcrumbTrail` builds AppShell's `breadcrumbs` from the nav and the path, and `isGuidSegment` skips ids. It is pure, so a Server Component can call it. The trail is the nav's folders and entry that best match the path, then one crumb per remaining segment; outside the nav it is Home and the segments. `pathOf` (from `match-active-href`) is exported too. See [Breadcrumbs](docs/components/breadcrumbs.md).
- `custom/app-shell/breadcrumbs`: `BreadcrumbsProvider`, `useBreadcrumbs` and `BreadcrumbTitle`. A page or layout names one path segment with `<BreadcrumbTitle segment title href? />`, e.g. a record's name for its id; the name is kept while the provider is mounted.
- `custom/app-shell`: `APP_SHELL_SIDEBAR_NAME`, the name of the shell's sidebar, so a `userMenu` can read its state with `useSidebar`.

## 0.6.1 (2026-12-10)

### Added

- `lib/theme`: the menu options (Menu colour, Menu appearance and Menu accent) now also restyle the comboboxes built from Popover + Command: `Combobox` (and SchemaForm's combobox widgets), `AsyncSelect`, `MultiSelect`, `Selectable`, `CountrySelector`, the master-data-grid filter picker and the faceted table filter. `themeConfigToCss` adds rules for `COMBOBOX_SURFACE`, a new export: a popover that holds a Command list (`[data-slot="popover-content"]:has([data-slot="command-list"])`). Translucent also clears the Command's own background. These rules are kept apart from the menu rules, so a browser that can't parse `:has()` drops only them. Plain popovers (date pickers, info popovers, a Command with no list such as the table text filter) keep the stylesheet's look. `Combobox` on a narrow screen opens a drawer, not a popover, and is unchanged. An app that renders `themeConfigToCss` gets this with the library update; CSS pasted from Copy CSS has to be copied again. (#1145)
- `SidebarInset`: an `asChild` prop. The inset is a `<main>` landmark, and a page has one; a sidebar nested in another sidebar's inset (a page's section menu inside `AppShell`) used to add a second `main`. With `asChild` the inset renders its child, such as a `<div>`, with the same `data-slot` and classes. Without the prop nothing changes. (#1147)

### Changed

- `MultiSelect` and the faceted table filter: on the highlighted row, an option's check box takes the row's colours (border and fill `accent-foreground`, the check `accent`) instead of `primary`. With the bold menu accent the row itself is `primary`, and the box vanished into it. With the default neutral theme nothing visibly changes; with a coloured Theme and the subtle accent, the box on the hovered row is now the text colour instead of the theme colour. (#1145)

### Fixed

- `MasterDataGrid` with `loading` and no rows shows its frame and real header over five placeholder rows in the table's columns, each cell with its column's width and pinning, instead of two bare grey blocks; nothing jumps when the rows arrive. `Skeleton` and `Spinner` stop animating under `prefers-reduced-motion`, so call sites no longer add `motion-reduce:animate-none` themselves. (#1143)
- `SchemaForm` with `useTableForArrayFields`: a table row holds only its cells. Since `ObjectFieldTemplate` draws a title and description (#1122), every row started with a `<div>` holding the item title (`rows-1`, `rows-2`) inside the `<tr>`: invalid table markup and a stray heading. Objects outside a table and stacked rows keep their title and description. (#1144)

## 0.6.0 (2026-12-09)

### Added

- `custom/theme-configurator`: `ThemeConfigurator`, a panel like shadcn's `/create` for picking an app's look: base colour, theme (the accent), chart colour, radius, menu colour, menu appearance, menu accent and body font, with Shuffle, Reset and Copy CSS. It is controlled and stores nothing: it calls `onChange` with the next `ThemeConfig`. Every label is a prop with an English default (`DEFAULT_THEME_CONFIGURATOR_LABELS`). The font select shows only when the app passes `fonts`; the library ships no font files. (#1140)
- `lib/theme`: `ThemeConfig` and `DEFAULT_THEME_CONFIG`, the option lists (`BASE_COLORS`, `ACCENTS`, `RADII`, `THEME_FONTS`), `parseThemeConfig` (keeps only allowed values, falls back to the default for the rest), `randomThemeConfig`, and `themeConfigToCss`, which turns a config into one CSS string (`:root:root{…}`, `:root.dark{…}`, menu and font rules) for one unlayered `<style>`; the default config gives `""`. An app renders that tag itself, on the server too, so the theme is in the first paint; `applyThemeCss` writes it from the browser instead, with `THEME_STYLE_ID` as the tag's id. See `docs/components/theme-configurator.md`. (#1140)
- `lib/theme-palettes`: shadcn's theme palettes as data (`THEME_PALETTES`, MIT, from the commit in `THEME_PALETTES_SOURCE`). (#1140)
- Theme tokens `--success`, `--warning`, `--info` and `--link`, each with a `-foreground`, and their Tailwind colours (`bg-success`, `text-link` …). `--warning-foreground` is dark (amber-950) so text on `bg-warning` stays readable. (#1137)
- `lib/chart-series-color`: `chartSeriesColor`, the colour a chart series uses when it has none of its own. (#1137)

### Changed

- Components follow the theme tokens instead of fixed Tailwind colours, so a theme (or dark mode) reaches them. Nothing changes in an app's code, but the default theme shows a few small shifts: success text green-500 → green-600; status badges (`success`, `warning`, `info`, `destructive`) use a 10 % tint of their token, with 30–40 % tint borders; table links in `columns-by-row-data` blue-700 → blue-500 (`--link`); the gray badge, select tabs and the table toolbar title use the neutral `--muted` colours instead of cool grays; the not-found page's decorations use `--primary` tints. Badge category hues, overlay scrims, colours over camera images and card art, card brand marks and the PDF page stay fixed on purpose. (#1137)
- Chart series without a colour cycle `--chart-1` … `--chart-5`. Bar charts used `--chart-1` for every series, and radar and area series had no fallback. (#1137)
- `rounded-xs` and `rounded-2xl` follow `--radius` (still 2px and 16px at the default radius), and the duplicate `--radius: 0.65rem` line in `globals.css` is gone (`0.625rem` was already in effect). (#1137)

### Fixed

- Dark mode: the date tooltip, slider thumb, file tile fallback, chart empty overlay, skeleton bars, plain-table borders, the invalid calendar day and the multi-select placeholder follow it instead of staying white or black. (#1137)
- `Sidebar` with `collapsible="offcanvas"`: when it is collapsed on desktop, its content is `inert`. Before, it was only moved off-screen, so Tab still reached its hidden controls. A `SidebarRail` passed directly to the `Sidebar` is now rendered next to the inert content inside the same container, so clicking the rail at the screen edge still reopens it. `collapsible="icon"`, `"none"` and the mobile sheet are unchanged. `SidebarTrigger` now sets `aria-expanded` from its named sidebar's state: `open` on desktop, `openMobile` on mobile. Screen readers announce whether the sidebar is open. (#1139)


## 0.5.1 (2026-12-08)

### Added

- `lib/format-date`: `formatToLocalizedDate` and its `Localization` type, in a module without `"use client"`, so a server component can call it. Through `custom/date-tooltip` it reaches a server component as a client reference, and calling it there throws ("Attempted to call formatToLocalizedDate() from the server"). `custom/date-tooltip` still exports both, so existing imports keep working; server code should import from `@ayasofyazilim-clomerce/ui/lib/format-date`. (#1134)

### Changed

- The SchemaForm conformance cases moved to `packages/schema-form-core/conformance/cases.ts` and run on the web and the React Native SchemaForm. The repository gains a third workspace package, `@ayasofyazilim-clomerce/ui-native` (its own changelog); nothing in this package changes. (#1133)

### Fixed

- SchemaForm selects built with `createUiSchemaWithResource` show the right label for each value. Its `ui:enumNames` came out as an object, which RJSF reads as keyed by value, so in an integer enum `1..n` every option showed the label of the next value and picking a label saved a different value. The fix is in `@ayasofyazilim-clomerce/schema-form-core` 0.1.1, which this release requires; apps on 0.5.0 get it by refreshing their lockfile (0.5.0 accepts `^0.1.0`). (#1136)
- `Combobox` and SchemaForm's `CustomComboboxWidget` work with a `selectIdentifier` that holds numbers, such as an integer enum (0, 1, 2). Opening the list threw `toLocaleLowerCase is not a function`. The search filter, the item values passed to cmdk, `disabledItems`, the check mark and the trigger label now compare ids as strings, so a `value` whose id is `"1"` also matches an item whose id is `1`. `onValueChange` still gets the item itself, and the widget stores the id with its own type: a number for a number list, so an `integer` field validates. (#1135)

## 0.5.0 (2026-12-03)

### Added

- `PasswordInput` `labels` (`show`, `hide`, `generate`), `PhoneInput` `labels` (`selectCountry`), `DatePicker` `translations` keys `DatePicker.label` and `DatePicker.time`, and `DateRangePicker` `translations` (`DatePicker.label`): the aria text these had hard-coded, with the old text as the default. SchemaForm's password, phone and date widgets take them from `ui:options.labels`; the date widget names the picker after the field's label by default. (#1124)
- `DatePicker` `onCalendarDateChange`: the picked day as `"YYYY-MM-DD"`, with no time-zone conversion. (#1124)
- `AsyncComboboxWidget` `resolveAction(ids)`: looks up the items behind saved ids. Without it the widget searches the first page of `fetchAction("")`, as before. (#1124)
- SchemaForm: an optional single select with a value has a clear button that reports the field's `emptyValue` (aria-label from `ui:options.labels.clear`, "Clear selection" by default). (#1124)
- MasterDataGrid `windowedRows` (`WindowedRowsConfig`: `estimateSize`, `overscan`, `scrollElement`, `keepMountedIds`): opt-in, draws only the body rows on screen inside the normal table markup, for a large table scrolled by an ancestor. Rows are measured, the focused row and `keepMountedIds` stay drawn, and the table carries `aria-rowcount` and `aria-rowindex`. Without it, normal and virtual grids render exactly as before. New subpath `custom/master-data-grid/components/table/windowed-body`. (#1118)
- SchemaForm `stripSchemaKeys` and `LEGACY_STRIP_SCHEMA_KEYS`: keys removed from the schema at any depth before it is rendered; `LEGACY_STRIP_SCHEMA_KEYS` restores the stripping from before this release. (#1122)
- SchemaForm `additionalProperties` objects: key input, rename on blur, add and remove buttons (`WrapIfAdditionalTemplate`). (#1122)
- SchemaForm nested objects render their title (`ui:label: false` hides it), description and optional-data control. The properties stay direct children, so a `ui:classNames` grid on the object still lays them out. (#1122)
- SchemaForm text inputs show a clear button with RJSF's `allowClearTextInputs`. (#1122)
- SchemaForm helpers `getActiveRuntimeRequirements` and `applyRuntimeRequirements`. (#1121)
- `custom/schema-form/widgets/use-external-value-key`: remounts a component seeded once from `defaultValue` only when the value changes from outside. (#1123)
- `DatePicker` `onClear` and `emitOnMount` (default `true`). (#1123)
- SchemaForm's platform-free core: `useSchemaForm`, `SchemaFormCoreProps`, `SchemaFormCoreFormProps`, `DEFAULT_FORM_STATE_BEHAVIOR` and `defaultValidator`, exported from `custom/schema-form` and the new subpaths `custom/schema-form/core` and `custom/schema-form/core/use-schema-form`, and published on their own as `@ayasofyazilim-clomerce/schema-form-core` 0.1.0, which the React Native SchemaForm will share. (#1130, #1131)

### Changed

- **SchemaForm no longer strips `additionalProperties` and `extraProperties` from the schema.** The schema reaches RJSF as given, so `additionalProperties: false` rejects extra keys in `formData`, `extraProperties` renders as a field, and a `ui:order` without `"*"` throws when it meets one. Pass `stripSchemaKeys={LEGACY_STRIP_SCHEMA_KEYS}` to keep the old behaviour. The validator is RJSF's ajv8 validator; the old `removeAdditional: true` never acted, because the keyword it acts on was always stripped first. (#1122)
- SchemaForm: nested objects with a `title` or `ui:title` (including those `createUiSchemaWithResource` adds) now show it as a heading. (#1122)
- `@rjsf/core`, `@rjsf/shadcn`, `@rjsf/utils` and `@rjsf/validator-ajv8` 6.1.1 → 6.11.1. In comma-decimal locales such as `tr-TR` number fields are text inputs that accept a comma, and `customValidate` / `transformErrors` must be pure: RJSF may call them more than once per change. SchemaForm keeps a required boolean unset (`requiredBooleanDefault: "skip"`); pass `"populateFalse"` for RJSF's new default. (#1121)
- SchemaForm's platform-free behaviour (`useSchemaForm`, `SchemaFormCoreProps`, `LEGACY_STRIP_SCHEMA_KEYS`, the schema helpers) now lives in a second package in this repository, `@ayasofyazilim-clomerce/schema-form-core` (`packages/schema-form-core`), which `@ayasofyazilim-clomerce/ui` depends on; every existing import path keeps working. It is the base the React Native SchemaForm will share. Consumers of the published package get it as a normal dependency. Apps that use this repository as source (a submodule in a pnpm workspace) must add `<submodule>/packages/*` to their workspace, and `@ayasofyazilim-clomerce/schema-form-core` to Next's `transpilePackages`. The default validator is now built with `customizeValidator()` from `@rjsf/validator-ajv8` (the same configuration as its default export). (#1130, #1131)

### Fixed

- SchemaForm `phone-with-parse` stores the number as a string. It stored `{ value, parsed }`, which failed `type: "string"`; the parsed number now goes to an optional `ui:options.onParsedChange`. `CustomPhoneFieldWithParse` used on its own keeps its `{ value, parsed }` onChange. (#1124)
- `PhoneInput` follows its `value` prop when it changes from outside (a new record, a reset); it was read once. (#1124)
- `PhoneInput`: the country select's aria-label was on the Radix root, which renders nothing; it is on the trigger now. (#1124)
- SchemaForm `format: "date"` fields store the calendar day that was picked. A saved day showed as the day before in zones behind UTC, and a picked day was stored as the day before for tenant zones ahead of UTC. (#1124)
- `DatePicker` places each date with its own zone offset instead of today's, so across a daylight-saving change a date no longer shows as the day before (or a time an hour off). (#1124)
- The repository's own install resolves one `canvas` (3.1.2) for `pdfjs-dist` through a scoped pnpm override. `pdfjs-dist` listed `canvas` 2.11.2 as an optional dependency, which pulled in `@mapbox/node-pre-gyp` and `tar` 6.2.1 (CVE-2026-59873, fixed in `tar` 7.5.19). The lockfile no longer contains either. The published package and its dependency ranges are unchanged; overrides apply to this repository's install only, so this affects the repo's own security scan and nothing a consumer installs. (#1120)
- `AnnotatedDocumentViewer`: a page with hundreds of boxes is much cheaper to repaint on each hover. Boxes are faded with `stroke-opacity` instead of `opacity`: an element's `opacity` on a shape with both a fill and a stroke is drawn as an offscreen group, one per box. On a page of 668 boxes a hover went from about 97 ms to the 33 ms frame floor. The look is the same to within a percent. (#1119)
- `AnnotatedDocumentViewer`: choosing a field with hundreds of boxes (a table named in `activeIds`) no longer freezes the page. A glow on every lit box and a fade on every box made one hover take seconds to draw. The glow is now drawn only while 24 or fewer boxes are active, and the fade only on a page of 150 boxes or fewer; past that, boxes keep the heavier outline and fill. A smaller page looks exactly as before. (#1117)
- SchemaForm: one form's `widgets`, `templates` and table-array templates no longer leak into every form rendered after it. (#1121)
- SchemaForm passes `transformErrors` the uiSchema and `customValidate` its `uiSchema` and `errorSchema`. (#1121)
- SchemaForm `runtimeDependencyConfig` follows the live value: an unseeded form relaxes the schema, the required markers appear as triggers are filled, and validation honours `minFilledCount`. (#1121)
- SchemaForm table-mode arrays work with a custom `idPrefix`, and the header follows `ui:order`, skips hidden fields, resolves `$ref` items and uses the schema `title`. (#1121, #1122)
- SchemaForm widgets follow RJSF's widget contract: `readonly` locks email, password, url, switch, checkbox, date, select, selectable, combobox, string array and phone; they follow the form value (a new seed, `reset()`, `setFieldValue`); a cleared field reports its `emptyValue`; a multi-select shows its saved values; dates no longer call `onChange` on load and carry the field id; booleans show their description and honour `ui:label: false`; select honours `ui:placeholder`, `enumDisabled` and `optionValueFormat` (default `"realValue"`). No existing DOM id or `data-testid` changed. (#1123)

## 0.4.0 (2026-11-24)

### Added

- `AppShell` folders: `AppShellNavItem.items` nests items in collapsible folders at any depth. The folders above the active page open on their own, in the server HTML too, and again on each navigation; `openFolders` and `onOpenFoldersChange` control them instead. ⌘K lists nested links with their folder path, and `AppShellNavItem.keywords` adds search terms. In the icon rail, choosing a folder expands the sidebar with it open. (#1112)
- `AppShell` `navFilter`: a filter box over the sidebar (from two characters, matching labels and `keywords` without regard to case or accents, keeping the folders above each match) and an expand/collapse all button. New labels `filterPlaceholder`, `expandAll` and `collapseAll`. (#1112)
- `AppShell` item actions: `AppShellNavItem.actions` (`AppShellNavAction`, a link or an `onSelect` callback). One action is a button on the row, several are a dropdown behind a "more" button (new label `moreActions`); ⌘K lists them under their item. They work in the mobile sheet; in the icon rail they are reached through ⌘K. (#1114)
- `AppShell` `shortcuts` (`AppShellShortcuts`: `value`, `onChange`, `reserved`, keyed `item:<id>` / `action:<id>`): assign, show and remove a shortcut from a bar under the ⌘K list, with ⌘K / Ctrl+K, ⌘B / Ctrl+B and the browser's own combos refused; a combo fires its link or action from anywhere except while recording. New labels `assignShortcut`, `removeShortcut`, `pressShortcut` and `shortcutReserved`. Nothing changes without the prop. (#1115)
- `useStoredShortcuts(storageKey?)`: shortcuts in localStorage, hydration-safe, synced across tabs, and in memory when storage throws. New subpaths `custom/app-shell/shortcuts` (pure helpers) and `custom/app-shell/use-stored-shortcuts`. (#1115)
- `custom/app-shell/nav-tree`: pure helpers over the nav, including `foldersAbove` and `filterNav`, which `custom/app-shell` also exports. (#1112)
- `custom/app-shell`: `navPrefetch` (`"viewport"` by default, or `"intent"`). With `"intent"`, a sidebar link (item, folder or action) no longer prefetches its page just by being in view: the page is prefetched when the person hovers, focuses or touches the link. A dynamic app then stops rendering every page in the sidebar on each load. (#1113)

### Changed

- `AppShellNavItem.href` is optional, so a folder can have no page of its own. Code that builds items is unaffected; code that reads `item.href` as a `string` must handle `undefined`. A flat nav renders exactly as before. (#1112)

## 0.3.0 (2026-11-24)

### Added

- `custom/app-shell`: `AppShell`, with a sidebar whose open or closed state is rendered on the server and persisted, a breadcrumb header, a Cmd-K command palette (`onNavigate`), a user-menu slot and a `headerContent` slot. New subpaths `custom/app-shell/match-active-href`, `custom/app-shell/types` and `custom/app-shell/use-app-shell-navigate`. (#1104)
- `custom/annotated-document-viewer`: a zoomable page viewer with an evidence-box overlay, a pager and opt-in page thumbnails, with subpaths `document-pager`, `geometry`, `thumbnail-strip` and `types`. (#1105)
- `custom/docx-preview` and `custom/document-viewer/renderers/docx`: a client-side Word preview, which `DocumentViewer` can use as an opt-in renderer. (#1105)
- MasterDataGrid:
  - opt-in tree rows, where select-all also covers collapsed rows (subpaths `components/table/tree-cell` and `utils/tree-rows`). (#1102)
  - opt-in row hover and click callbacks. Select-all is tri-state, and the select and action cells ignore row clicks. (#1102)
  - opt-in `memoizeRows`, so a row re-renders only when something it draws changes (`utils/row-memo`). (#1102)
  - `selection.rowLabel(row)`, an accessible name for each row's checkbox. (#1103)
- `Tree`: focus-only rows, an optional `TreeDragHandle` and helpers that limit drops to siblings. (#1106)
- `CopyableText`: a `renderButton` hook. `useConfirm`: an opt-in `initialFocus` per call. (#1101)

### Changed

- MasterDataGrid: the select column always comes first, and the actions columns last, whatever `columnOrder` or `columnVisibility` says. Before, a `columnOrder` without `"select"` moved the checkboxes to the far right. Listing `select` or `actions` in `columnOrder` still works, but no longer moves them. (#1109, fixes #1090)
- New dependencies: `docx-preview` 0.4.1 and `react-zoom-pan-pinch` 4.2.0. (#1105)
- The command dialog is labelled for assistive tech, and `Tree` keeps its own `aria-label` unless the caller passes one. (#1104, #1106)

### Fixed

- MasterDataGrid: `width`, `minWidth` and `maxWidth` on a column that also comes from the schema now set its size. (#1109, fixes #1089)
- `Stepper`: the active and inactive steps use theme tokens, so they can be read in dark mode. (#1108, fixes #1087)
- `TabLayout`: on `/a/b`, the `/a/b` tab is active instead of its parent `/a`. (#1108, fixes #1088)
- `CopyableText` honours a parent's `preventDefault`. (#1101)

## 0.2.0 (2026-11-23)

The first published version of `@ayasofyazilim-clomerce/ui`. It also ships everything listed under 0.1.0 below, including the breaking changes since `@ayasofyazilim/ui` 0.0.11.

### Added

Each new component takes optional label props whose defaults are English, like the primitives. Docs for each are under `docs/components/`.

- `custom/confirm-provider`: `ConfirmProvider` and `useConfirm()`, a promise-based confirmation dialog on `components/alert-dialog`.
- `custom/copy-button`: `CopyButton` and `CopyableText`, backed by the new `hooks/use-copy-to-clipboard` (`useCopyToClipboard`).
- `custom/code-block`: `CodeBlock`, read-only code or a secret with a copy button and an optional mask.
- `custom/theme-toggle`: `ThemeToggle`, a System / Light / Dark segmented control, controlled or wired to next-themes.
- `custom/language-switcher`: `LanguageSwitcher`, a select with a flag and label per language. The app passes the flags as React nodes; the library ships no flag images.
- `custom/countdown-notice`: `CountdownNotice`, an alert with a live countdown and an optional Retry button, plus `formatCountdown`.
- `custom/tag-input`: `TagInput`, free-text chips with paste splitting, validation and limits.
- `custom/key-value-editor`: `KeyValueEditor` and `createKeyValueRow`, repeatable key/value rows with optional secret values.
- `custom/star-rating`: `StarRating`, a read-only score with fractions, or a 1 to `max` input.
- `custom/combobox`: opt-in `freeText` prop, so a typed value that is not in the list can be selected.
- `custom/icons`: AI-provider marks (`IconOpenAI`, `IconAnthropic`, `IconGemini` and others) and `IconDocker`, inline SVG with no remote assets. Also importable as `custom/icons/ai-providers` and `custom/icons/docker`.

## 0.1.0

Never published: 0.1.0 was prepared but not released, and its contents first ship in 0.2.0.

The first version built from `main`, and the first under the name `@ayasofyazilim-clomerce/ui` on GitHub Packages. Version 0.0.11 was published to npmjs.com as `@ayasofyazilim/ui` from a separate branch; this release replaces it, so the changes below are measured against 0.0.11.

### Breaking changes

- **Name and registry.** The package is now `@ayasofyazilim-clomerce/ui`, published to GitHub Packages (`https://npm.pkg.github.com`). Replace `@ayasofyazilim/ui` with `@ayasofyazilim-clomerce/ui` in `package.json`, imports, CSS and PostCSS config. Installing needs the scope line `@ayasofyazilim-clomerce:registry=https://npm.pkg.github.com` in the app's `.npmrc` and a GitHub token with `read:packages` (see the README). `@ayasofyazilim/ui` on npmjs.com stays at 0.0.x.
- **Peer dependencies.** `next` (`^16.2.10`), `react` and `react-dom` (`^19.1.1`), `next-themes` (`^0.4.6`), `zod` (`^4.1.13`), `tailwindcss` and `@tailwindcss/postcss` (`^4.1.11`) are peers instead of bundled dependencies. Install them in the app. `canvas` and `jsdom` are optional peers.
- **CSS.** `@ayasofyazilim-clomerce/ui/globals.css` does not import Tailwind (0.0.11's stylesheet did). The app's stylesheet starts with `@import "tailwindcss";` and then imports `@ayasofyazilim-clomerce/ui/globals.css`. The library scans its own files, so remove any `@source "../node_modules/@ayasofyazilim/ui/..."` line.
- **Entry points.** Exports point at compiled `dist` JavaScript with `.d.ts` declarations (0.0.11 pointed types at `src`). Every module is an explicit subpath; paths that are not modules (for example `src/...` file paths) no longer resolve.
- **MasterDataGrid**
  - `MasterDataGridConfig.schema` is required.
  - `enableGrouping` and `enableRowSelection` are removed from the grid config. Use `grouping: { enabled }` and `selection: { enabled }`.
  - `TableAction` is a union discriminated by `type` (link, button, dialog actions).
  - `ExportConfig.formats` no longer accepts `"pdf"`. The formats are `"csv"`, `"excel"` and `"json"`.
  - Resource (translation) keys were reshaped. See `types.ts` and [the grid docs](docs/components/master-data-grid.md).
  - The column-settings dialog is removed.
- **AsyncSelect** is generic over its item type: `AsyncSelect<T extends SearchItem>`.
- **Webcam**: `webcamRef` is a ref to the underlying `<video>` element (it was a `react-webcam` ref).
- **EmailInput**: the default domain suggestions no longer include two product-specific domains. Pass them through `suggestions` if you need them.

### Added

- `DocumentViewer` `pdfWorkerSrc` prop (and `PdfWorkerSrcProvider`, `applyPdfWorkerSrc`) to serve the pdf.js worker yourself.
- Optional label props on primitives that hardcoded English text (`closeLabel`, `label`, ...), defaulting to the previous English.
- `--destructive-foreground` theme token.
- MasterDataGrid: scoped URL state (`urlState: { prefix }` or `"none"`), `getGridUrlParams` for server pages, column footers, Excel and JSON export.
- Subpaths that 0.0.11 did not export: the `custom/*` folders `barcode-camera-scanner`, `barcode-image-decoder`, `camera-stream`, `credit-card-scanner`, `draw-pad`, `icons` and `mrz-camera-scanner`, plus `custom/barcode-formats` and `hooks/use-scroll`.

### Fixed

- `zod` patched to 4.6.7 for development; the peer range allows any 4.x from 4.1.13.
