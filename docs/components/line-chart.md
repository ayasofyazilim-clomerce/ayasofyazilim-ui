# LineChart

`LineChart` from `@ayasofyazilim-clomerce/ui/custom/charts/line-chart` shows readings over time: several lines and,
optionally, a filled band from a lowest to a highest value. Your app gives the points. The component draws them and
offers the same numbers as a table; it fetches nothing.

```
                                          [Show as table]
 30 |        .--.                  ____  North hall
    |  ░░░░.'░░░░'.░░░░░░░░░░░___.'
 20 |  ░░░'░░░░░░░░'--.___.--'░░░░░----  South hall
    |  ░░░░░░░░░░░░░░░░░░░░░░░░░░░░
 10 |
     Jan          Apr          Jul
     [▭ Expected range] [── North hall] [-- South hall]
```

## When to use

- Values measured at moments in time. Points stand at their true distance, and each line may have its own dates.
- Not for categories (months as names, products): use `AreaChart` or `BarChart`.

## Minimal example

```tsx
import { LineChart } from "@ayasofyazilim-clomerce/ui/custom/charts/line-chart";

<LineChart
  title="Temperature"
  lines={[
    {
      key: "north",
      label: "North hall",
      points: [
        { x: "2026-07-03", y: 21.5 },
        { x: "2026-07-10", y: null },
        { x: "2026-07-17", y: 23 },
      ],
    },
  ]}
  band={{
    label: "Expected range",
    points: [
      { x: "2026-07-03", min: 18, max: 25 },
      { x: "2026-07-17", min: 19, max: 26 },
    ],
  }}
  valueSuffix=" °C"
  emptyState={{ icon: null, title: "No readings", description: "" }}
/>;
```

## Data

- `x` is a `Date`, milliseconds or an ISO string. A string without a time (`2026-07-03`) is that calendar day in
  `timeZone`, and a time without an offset (`2026-07-03T14:00:00`) is read on the clock of `timeZone`. A string with
  `Z` or an offset is that moment. A date that can't be read is left out, also an impossible one such as 30 February.
  Of two points of one line at the same moment the last one wins.
- `y: null` is a missing reading. It is never drawn as 0. With `connectGaps` (the default) the line joins over it; with
  `connectGaps={false}` it leaves a gap. A date that only another line has never breaks a line. The band follows the
  same rule.
- A real reading always has a dot, so a single reading is visible.
- The y axis covers the values and need not start at 0. `yDomain` changes that; recharts widens it to include the data.
  It grows as wide as its longest text, up to half the chart. Each text stays on one line; one that is wider than half
  the chart is cut off on the left.
- Numbers have up to three decimals, and more where values are so small or close that they would read alike.
- A line's place in `lines` sets its colour and dash, 25 different pairs. Hiding a line changes no other.

## Props

| Prop | Default | |
|---|---|---|
| `lines` | required | `{ key, label, points, color? }[]`; `key` is unique |
| `band` | | `{ label, points: { x, min, max }[] }` |
| `emptyState` | required | shown when there is no value at all |
| `title`, `description`, `period`, `footer`, `caption` | | the card's texts; `title` names the chart |
| `aria-label` | | names a chart without a `title` |
| `connectGaps` | `true` | |
| `yDomain`, `yLabel` | around the values | |
| `yAxisTickFormatter` | the number | the text of a number beside the y axis, as on `BarChart`; no prefix or suffix is added |
| `valuePrefix`, `valueSuffix`, `formatValue` | | for the tooltip and the table; `formatValue` replaces the number's text, prefix and suffix go around it |
| `locale`, `timeZone` | the browser's | |
| `formatX`, `xAxisTickFormatter` | `Intl` | get a `Date`; format it in the same `timeZone` |
| `lineLabels` | `true` | each line's name at its end, from 480 px of width |
| `showLegend` | `true` | when `false` the legend still shows if lines can't be named or brought back otherwise |
| `defaultHiddenKeys` | | lines hidden at the start |
| `onPointClick` | | `({ lineKey, point })`; `point` is your own object |
| `renderTableCell` | | `({ lineKey, point, text })`, for example a link |
| `defaultView` | `"chart"` | or `"table"` |
| `showViewSwitch` | `true` | the "Show as table" button |
| `labels` | English | every fixed text: `showTable`, `showChart`, `date`, `lowest`, `highest`, `legend`, `missing` |
| `classNames` | | `card`, and `chart.{container, legend, table}` |
| `resizeDelay` | | as on the other charts, e.g. `300` beside `AppShell`'s sidebar |

With `lineLabels={false}` and `showLegend={false}` the chart shows no names; that is your choice.

In a flex row, or a parent that aligns its items to the start, the chart is only as wide as its content: add
`w-full` with `classNames.card.container`. In a right-to-left page the plot still runs from left to right.

## Keyboard and screen readers

- The chart is one tab stop. The arrow keys move through the dates and show their values; they are for sighted keyboard
  users. The legend's buttons switch lines and the band on and off.
- The table is the way for a screen reader. `showViewSwitch={false}` takes away the only accessible form of the numbers
  unless your app offers its own.
- With `onPointClick`, a click or tap within 12 px of a reading opens it. In the table each reading is a button named by
  line, date and value.

## Time zones and server rendering

Ticks, tooltip and table are in `timeZone`, by default the browser's. The table can be drawn on the server with
`defaultView="table"`: pass `timeZone` and `locale` then, or server and browser can write different texts.

## Colour

The default line colours are the theme's chart colours mixed with some of the text colour, so that with the default
theme each line reaches 3:1 on the card and on the band. That is not checked for your own theme or a `color`, which is
used as it is.

## Print

The chart prints as it is drawn. The table prints every row, repeats its head on each page and uses smaller text. About
8 lines with a band fit an upright A4 page; with more columns, print sideways or hide the table in print.

## Large data

Measured in a production build in Edge on a desktop PC, 1280 px wide, with `onPointClick` set, median times to the next
frame:

| Lines x dates | First draw | Hover | Legend click | Opening the table |
|---|---|---|---|---|
| 10 x 400 | 0.3 s | under 25 ms | 30 ms | 0.4 s |
| 20 x 400 | 0.3 s | under 25 ms | 45 ms | 0.8 s |
| 20 x 1,000 | 0.6 s | under 25 ms | 80 ms | 2 s |
| 20 x 400, no date in common (8,000 dates) | 0.9 s | under 25 ms | 320 ms | 10 s |

Hover and legend click stay under 100 ms up to 20 lines of 1,000 shared dates; the table then takes 2 s to open. Lines
whose dates differ add up to the number of dates: round the dates to a day or an hour before passing them, or show a
shorter range.
