# MonthCalendar: a month grid with items in the day cells

## Goal

A month view that shows dated items (deadlines, due dates, all-day markers) inside the day cells of a month grid:

- each item is a small chip, with a tone, that can link to its record;
- a crowded day shows the first few items and a "+N more" button, which opens that day's full list;
- previous month, next month and Today, with the month controlled by the app or kept inside;
- texts as props with English defaults, the app's locale for the month and weekday names.

Acceptance:

- Light and dark through the theme tokens; usable at phone width.
- A `yyyy-MM-dd` item lands on that day in every time zone.

## Context

- The app that needs it shows certificate due dates in a month view next to an agenda list. Its UX decision says the
  month grid is built on this library's `components/calendar` (react-day-picker), with no calendar library, because the
  items are all-day markers. The custom code (one module, about 250 lines) was approved there on 2026-12-10.
- `components/calendar` is a date picker: square day buttons for selecting a day. It has no room for content in a cell.

## Approach

One module, `src/custom/month-calendar.tsx`, exporting `MonthCalendar`:

1. react-day-picker's `DayPicker` draws the grid: weeks, weekdays, outside days, today, the locale and the week start.
   Its navigation is hidden and its caption is kept for screen readers; the component draws its own header (month
   name, Today, previous, next).
2. The `Day` cell is replaced to show the day number and the day's items. Items are grouped by their local day, kept in
   the order given.
3. Up to `maxItemsPerDay` chips (default 3); the rest go behind "+N more", a `Popover` with the day's full list.
4. In a narrow container (container query) a day shows only its count, as a button that opens the same list.

## OSS used

| Need | From |
| --- | --- |
| Month grid, weeks, locale, week start, today | `react-day-picker` 9 (already a dependency), `DayPicker` with a replaced `Day` component |
| Day keys and parsing | `date-fns` 4 (`format`, `parseISO`, `isValid`), already a dependency |
| Day list | `components/popover` |
| Links | `next/link`, as `app-shell` and `tab-layout` use it |

## Custom code

| Piece | Size | Why not OSS |
| --- | --- | --- |
| Day cell with chips and "+N more" | ~250 lines with the header | react-day-picker draws the grid but has no item layout; full calendar libraries (FullCalendar, react-big-calendar) bring their own styling, time grids and a large bundle for what are all-day markers |

## Files

- Add `src/custom/month-calendar.tsx`, `src/test/month-calendar.test.tsx`, `docs/components/month-calendar.md`.
- Change `package.json` (the exports maps, from `pnpm exports`) and `README.md` (the docs link).

## Risks

| Risk | Likelihood | Handling |
| --- | --- | --- |
| A `yyyy-MM-dd` value shifts a day behind UTC | medium | parsed as a local day; a test runs in America/New_York |
| Seven columns are too narrow on a phone | high | the count-only cell below the container breakpoint |
| react-day-picker changes its `Day` props | low | the `Day` override uses only the documented props; covered by the tests |

## Verification

`pnpm lint`, `pnpm type-check`, `pnpm test`, `pnpm build`; tests for grouping, the cap and "+N more", links, labels,
locale, week start, month navigation and the time zone. Checked in a consuming app in light and dark, at desktop and
phone width.

## Decisions

| Decision | Options | Cost |
| --- | --- | --- |
| Where the grid lives | **A. this library** (approved) · B. the app first, moved later | A: one PR here and a release |
