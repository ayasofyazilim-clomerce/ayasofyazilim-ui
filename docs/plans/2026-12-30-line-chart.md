# LineChart with an optional range band

2026-12-30. Based on 0.26.0.

## Goal

`custom/charts/line-chart`: `LineChart`, for readings over time.

- Several lines and, optionally, one filled band from a lowest to a highest value with its own label.
- Points at their true distance in time. Lines may have different dates.
- A missing reading is never drawn as 0. By default the line joins over it (`connectGaps`, default true), and every real
  reading has a dot, so a single reading is visible.
- The y axis need not start at 0.
- A name at the end of each line, and a legend that switches lines on and off with mouse and keyboard.
- The same numbers as a table, for screen readers, keyboard and print.
- Optional: open the record behind a point.
- Good with about 10 lines, still usable with 20 lines of 400 points. Light and dark; lines can be told apart without
  colour.

## What was tried (recharts 2.15.4)

- Lines and a `[min, max]` area work in one `ComposedChart`.
- A time scale puts ticks on the data's own dates, not on month starts, so ticks are passed in.
- A recharts dot per reading is slow: 10 lines of 400 points took 1.5 s to draw, against 0.36 s without dots (server
  rendering).
- `Line data`, a point list per line, breaks tooltip, keys, axis and band when dates differ.
- Of the five theme chart colours, two are below 3:1 on the card in light and one in dark.

## Choices

| Question | Chosen | Instead of |
|---|---|---|
| First version | lines, band, end labels, legend, table | without end labels, or without the table |
| Line colours | theme colours mixed with 35% text colour in light, 25% in dark | theme colours unchanged |
| The table | a "Show as table" button in the card, built when opened | a hidden table for screen readers only |

## Approach

1. **Data.** All dates of lines and band go into one sorted list of rows, which gives recharts its scale, tooltip and
   arrow keys. A bad date is left out; of two points of one line at one moment the last wins.
2. **Drawing.** One layer inside the chart (recharts `Customized`) draws the band and every line from its own points
   with recharts' `Curve`, so another line's date never breaks a line. The dots of a line are one path. The `Line` and
   `Area` elements stay, invisible, for scale, tooltip and active dots.
3. **Band.** Fill `muted-foreground` at 15%, with a 1 px edge of the same colour that reaches 3:1. A date that stands
   alone is a vertical line.
4. **Telling lines apart.** Colour `i % 5`, dash `(i + floor(i / 5)) % 5` of five dash styles, the first solid: 25
   pairs.
5. **Time.** `timeZone` (default: the browser's) is used for ticks, tooltip and table. Calendar steps are counted with
   `Date.UTC` and moved into the zone with `Intl`. Where midnight does not exist, the day's first moment counts. Weeks
   start on Monday. Ticks stay inside the range of the data.
6. **End labels.** HTML in a `foreignObject`, cut by CSS, at most 30% of the width, the full name as its title. A label
   stands beside its line's own last reading when that is at the last date, otherwise in the right margin with a leader
   line; also with a leader line when it was moved apart from another. None below 480 px.
7. **Legend.** Real buttons with `aria-pressed`, outside the box that sets the chart's height. It also shows with
   `showLegend={false}` when lines could not otherwise be named or brought back.
8. **Keyboard and screen readers.** The `svg` has `role="img"`, is named by the title and is one tab stop. Description
   and caption describe it. After a blur no tooltip, cursor or active dot stays. The table is the way for a screen
   reader.
9. **Table.** The library's `Table`: one row per date, one column per line, the band as lowest and highest, "–" for a
   missing value; hidden lines too. Its scroll box takes the focus. In print it shows every row and repeats its head.
10. **Hidden lines** keep their share of the y axis, so the axis neither jumps nor vanishes.
11. **`onPointClick`.** A transparent area takes the click and finds the nearest reading within 12 px; in the table the
    reading is a button. It gives back the app's own point object.

## OSS used

recharts 2.15.4 (`ComposedChart`, `Area`, `Line`, `Curve`, `Customized`, `accessibilityLayer`) and `Intl`. No new
dependency.

## Custom code

| Piece | Why |
|---|---|
| Component, legend, table | the library had no line chart |
| Rows from separate point lists | recharts wants one list |
| Time ticks in a zone | recharts gives no calendar ticks |
| Lines, dots, end labels, click area | recharts draws an element per dot and lets labels overlap |

## Risks

- `Customized` receives recharts' inner state. It works in the pinned 2.15.4; a later major version has other means.
  Tests pin what is read.
- The chart draws only in the browser (`ResponsiveContainer`); the table also draws on the server.
- Roll back: nothing else uses the component, and the shared `chart.tsx` is not changed.
