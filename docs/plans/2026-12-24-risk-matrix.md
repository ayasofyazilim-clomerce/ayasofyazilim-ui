# RiskMatrix: items on a grid of two scales

## 1. Goal

A grid of severity by likelihood for a risk assessment page. The app gives the scales, the level of each cell and the
items. The component draws them, fetches nothing and knows no backend.

```
Severity
Major      | M      | H [7]  | H (4)   |      [7]  an item, a link or a button
Moderate   | L [12] | M      | H       |      (4)  a count: opens the cell's list
Minor      | L      | L      | M [3]   |
             Rare     Possible  Likely
                    Likelihood
L Low   M Medium   H High   (n) Number of items
```

Acceptance criteria:

- 1 to 10 values per axis, set by the caller. The two axes can have different lengths.
- The high end is at the top and at the right. Values go up on the left and right along the bottom.
- Which axis is severity is the caller's choice. The component only knows a vertical and a horizontal axis.
- A cell's level shows as a colour and as visible text, and a screen reader gets the whole word.
- Up to 3 item numbers show wherever the cell is wide enough. A count shows only when they don't fit or there are more.
  The exception: 2 or 3 items of which one has a long label (over 3 characters) always show the count (§3.6).
- Every item can be opened by mouse, keyboard and touch, also with 200 items in one cell. No item disappears silently.
- An item is a link (`href`), a button (`onSelect`) or plain text. Cells can't be selected.
- Works in a column of 270 px, also with ten values per axis, and with two matrices on one page.
- Light and dark, right-to-left. Every text is a prop; the component's own texts have English defaults.
- No existing component changes. No new dependency.

### What the consuming app confirmed

| Point | Answer |
| --- | --- |
| Axes | High end top and right, both titles shown. Severity up is a proposal, not agreed |
| Levels | Three (low, medium, high), no stored colour; green, amber and red from the theme are fine. The app works out each cell's level |
| Level marks | The app passes a short mark per level in each language |
| Items | At most 200 per matrix, in theory all in one cell. The label is a number of at most 3 digits |
| Numbers or a count | Item numbers wherever they fit; a count only when they don't |
| The count's name | Gives the cell and the number of items |
| Selecting | Opens a drawer on the same page with its own address, so an item should be a real link |
| Place | Two matrices, before and after, one above the other in a 270 px column |
| More than 7 values in 270 px | Scrolling sideways is fine |
| Items without a place | Listed under the matrix |
| Right-to-left | The matrix mirrors; the high end is then at the left |
| Print or PDF | Not needed |

### Left out

Selectable cells, moving items by drag, a highlighted item, filters, zoom, sorting, a loading state, colours per level
(§3.5), more than 3 numbers in a cell (§3.6), print styles, arrow keys (§3.2). Each can be added later without breaking
the API.

## 2. Context

Read at `703d6a07`. Installed: `radix-ui` 1.8.1, `react-aria-components` 1.22.1, `recharts` 2.15.4, `tailwindcss` 4.3.5.
The repository has no ADRs.

- `src/custom/month-calendar.tsx` is the closest neighbour: a native table, a container query, a count button that opens
  a `Popover` in a narrow calendar (`:279-294`), and items that are a `next/link`, a button or text (`:163-177`).
- `src/custom/status-board.tsx` also imports `next/link` itself. No component in `src/custom` takes a link component as a
  prop, so `RiskMatrix` doesn't either.
- `src/custom/day-strip.tsx` is an ARIA grid with one tab stop. It holds one value per cell and nothing inside it.
- `src/lib/focus-return.internal.tsx` returns focus after a dialog or sheet. For an opener inside a popover it also
  remembers the popover's button (`:55-73`).

## 3. Approach

### 3.1 What to build on

| | **A. Native `table`, our `Popover` (recommended)** | B. React Aria `Table` | C. `recharts` | D. A plain CSS grid of `div`s |
| --- | --- | --- | --- | --- |
| Rows, columns, headers | the browser's | the library's | none; it exports no heat map | ours, with ARIA roles |
| Value labels at the bottom | `headers` on each cell (§3.3) | not documented; headers come first | an axis | possible |
| Links in cells | normal links | the grid manages focus | drawn shapes, not links | normal links |
| Renders on the server | yes | not checked | not checked | yes |
| Own code | ~420 lines | more: two header places and its focus rules to work around | most of it | a little more than A, for the roles |

`src/components/table.tsx` is not used: its rows have a hover fill, and its cells have padding and `whitespace-nowrap`.
Nearly every class would have to be undone.

### 3.2 Keyboard: links in a table, or a grid with one tab stop

| | **A. Table; each item or count is a tab stop (recommended)** | B. ARIA grid with one tab stop |
| --- | --- | --- |
| Tab stops, 100 cells, all crowded | 100, and 1 for the scroller | 1 |
| Tab stops, 200 items spread out | at most 200, and 1 for the scroller | 1 |
| Tab stops, empty cells | 0 | 0, but the arrows visit them |
| Keys | Tab, Enter, Space: the browser's | [arrows, Home, End, and a way into a cell with several links](https://www.w3.org/WAI/ARIA/apg/patterns/grid/), all ours |
| Screen reader | its own table commands; empty cells can be read | grid mode; behaviour to test for each reader |
| Touch | the same | the same |
| Own code | none | ~120 lines and ~10 tests more |

The APG says it plainly: in a table, every focusable element is in the tab sequence, and a grid needs focus code from the
author. **A** is enough for the usual page, where a few dozen items sit in a few cells. The price is many tab stops in a
full matrix. If that becomes a problem, B can come later with the same props (D2).

### 3.3 Structure

```
div                                          root; its width sets the label column
  div role="group" tabindex="0"              the sideways scroller, in the opposite direction (§3.7)
    div                                      min-width; the page's own direction again
      table aria-label | aria-labelledby
        colgroup                             one label column, n equal columns
        thead  tr > td                       vertical axis title, sticky
        tbody  tr > th scope="row", td × n   highest value first
                 td > div @container/cell    level, items, count
        tfoot  tr > td, th scope="col" × n   horizontal value labels
               tr > td, td                   horizontal axis title
  ul   the legend
  div  "Not in the matrix" and its items     only when there are any
```

**Headers at the bottom need `headers`.** The browser looks for a cell's headers
[up and to the left only](https://html.spec.whatwg.org/multipage/tables.html), so a `th` below is never found. Each `td`
therefore gets `headers="<row label id> <column label id>"`. The DOM order stays the visual order.

| Element | What a screen reader gets |
| --- | --- |
| Cell | the level's word, then its items or its count. The two value labels come from `headers` |
| Empty cell | the level's word only |
| Item in a cell | name "12 Slippery floor" (label, then description, with a real space). Description: "Severity Major Likelihood Likely High" |
| Count | name "4 items Severity Major Likelihood Likely". Description: the level, "High" |
| Item in the count's list | its name only. The list's own name already says which cell it is |
| Item under the matrix | its name only. The list is named by its heading, "Not in the matrix"; there is no cell to tell |
| Short level mark, legend mark | hidden from screen readers; the word is read instead |

- **An item's description** is `aria-describedby` with the ids of the titles, the two value labels and the level's word.
- **The count's name** is `aria-label={labels.items(n)}` with
  `aria-labelledby="<own id> <y title> <y value> <x title> <x value>"`. The first id is the button itself, so its
  `aria-label` is the first part of the name.

Neither needs a text of its own or a word order to translate. They are there because Tab jumps between cells, and not
every reader reads table headers then.

**Two matrices on a page**

- Names: the caller must pass `aria-label` or `aria-labelledby` (the type demands one). The docs show two headings,
  "Before" and "After", each naming its matrix. The scroller has the same name.
- Ids: every id is `useId()` plus a position (`…-y3`), never a value or item id. The same values and items in both
  matrices can't clash.

### 3.4 Props

```ts
export type RiskMatrixValue = {
  /** Unique on its axis. */
  id: string;
  label: string;
};

export type RiskMatrixAxis = {
  title: string;
  /** From low to high. */
  values: RiskMatrixValue[];
};

export type RiskMatrixLevel = {
  id: string;
  /** The word, such as "High". */
  label: string;
  /** One or two letters for a narrow cell, such as "H". Unlike the other levels' marks. */
  mark: string;
};

/** The level of one cell. `x` and `y` are ids of values. */
export type RiskMatrixCell = { x: string; y: string; level: string };

export type RiskMatrixItem = {
  /** Unique in the list. */
  id: string;
  /** Short, such as "12". A cell has room for numbers of up to 3 digits. */
  label: string;
  /** What it is, for the list, the tooltip and screen readers. */
  description?: string;
  x?: string;
  y?: string;
  /** Makes the item a link. */
  href?: string;
};

export type RiskMatrixLabels = {
  /** The start of a count's name; the cell follows. Default: "1 item", `${count} items`. Keep the number in it. */
  items?: (count: number) => string;
  /** The legend's text beside the sample count. Default: "Number of items" */
  count?: string;
  /** The sample count in the legend; screen readers skip it. Default: "n" */
  countMark?: string;
  /** A cell without a level. Default: "No level" */
  noLevel?: string;
  /** Heading of the items that have no cell. Default: "Not in the matrix" */
  outside?: string;
};

export type RiskMatrixProps<T extends RiskMatrixItem = RiskMatrixItem> = {
  /** The vertical axis; its last value is at the top. */
  yAxis: RiskMatrixAxis;
  /** The horizontal axis; its last value is at the right (at the left in right-to-left pages). */
  xAxis: RiskMatrixAxis;
  /** From low to high: the order sets the colours. */
  levels: RiskMatrixLevel[];
  cells: RiskMatrixCell[];
  items: T[];
  /** Called when an item is clicked; a link still opens. */
  onSelect?: (item: T) => void;
  labels?: RiskMatrixLabels;
  className?: string;
} & (
  | { "aria-label": string; "aria-labelledby"?: never }
  | { "aria-labelledby": string; "aria-label"?: never }
);
```

- **`yAxis` and `xAxis`** say where an axis is, not what it means. The app can swap severity and likelihood at any time.
- **`cells` is a list**, not a function or a nested array: it can come from a server page, and it can't be read in the
  wrong row order.
- **It is a client component** (`"use client"`), because of the popover and `onSelect`. It renders on the server. A server
  page can use it with links and plain texts; passing `onSelect` or `labels.items` needs a client component around it.

| Case | Result |
| --- | --- |
| A cell without a level, or with an unknown level id | Neutral fill, the mark "–", and "No level" for screen readers. The legend then explains the "–" |
| `levels` is empty | Every cell is such a cell. Items work as usual |
| A cell listed twice | The last one wins |
| A level id twice | Both are in the legend and count for the colours; cells take the last one |
| A value id twice on one axis | The first one counts; later ones are not drawn. Otherwise the same items would show in two places |
| An item without `x` or `y`, or with an unknown id | Listed under the matrix as "Not in the matrix", still selectable |
| An axis without values | No table; all items are in that list |
| More than 10 values | Drawn, and scrolls sideways. Not a supported size |
| Items in a cell | In the order given |

The list under the matrix is worth its few lines: a risk that vanishes because a scale has changed is the worst failure
this component could have.

### 3.5 Colours

**Each level's colour comes from its place in `levels`**: a scale from `--success` over `--warning` to `--destructive`,
mixed in oklab. Three levels get exactly green, amber and red. Any other number gets steps in between.

| | **A. A scale over the tokens (recommended)** | B. A tone per level | C. Any CSS colour per level |
| --- | --- | --- | --- |
| Number of levels | any | as many as there are tokens; there is no orange that holds in light and dark (`--chart-1` is orange in light, blue in dark) | any |
| Follows the theme | yes | yes | no |
| Caller's work | none | choose | store colours |
| Needed now | yes | no | no: no colours are stored |

One level alone gets the first colour. A `color` or `tone` per level can be added later as an optional field.

**The fill** is 30 % of the level's colour on `--background`, as one opaque mix:
`color-mix(in srgb, var(--risk-level) 30%, var(--background))`. Text on it is always `--foreground`.

Calculated with `culori` from the tokens in `globals.css`:

| Pair | Light: green, amber, red | Dark: green, amber, red | Needs |
| --- | --- | --- | --- |
| Text (`--foreground`) on the fill | 13.7, 15.6, 10.8 | 12.6, 10.7, 12.1 | 4.5 |
| Focus outline (`--foreground`) on the fill | the same | the same | 3 |
| The library's usual `--ring`, at full strength | 1.8, 2.0, 1.4 | 2.8, 2.4, 2.7 | 3: **fails** |
| Text in an item (`--foreground` on `--background`), and in a count (reversed) | 19.8 | 19.0 | 4.5 |

With 2 to 7 levels, no step in between is below 10.7.

So the focus sign is a 2 px `outline` in `--foreground`, 1 px away from the item, and not the usual ring. An outline also
stays in forced colours, where a ring made of a shadow disappears.

**Not by colour alone**

- Each cell shows its level in text: the word in a wide cell, the short mark ("H") in a narrow one (§3.7).
- The legend under the matrix shows colour, mark and word together, always.
- `mark` is required. Making one from the first letter would give "M" twice for "Medium" and "Major", and a colour-only
  cell must not be possible by accident.
- In forced colours the fills go, and the text, borders and legend stay.

### 3.6 Numbers or a count

**Each cell decides by its own width.** The `div` in a `td` is a container (`@container/cell`). Items are at least
24 × 24 px with 11 px digits and a 2 px gap.

| Items in the cell | Shows the numbers when the cell is at least | Otherwise |
| --- | --- | --- |
| 0 | nothing | nothing |
| 1 | always; the smallest cell is 26 px | |
| 2 | 52 px (3.25 rem) | the count |
| 3 | 78 px (4.875 rem) | the count |
| 4 or more | never | the count |
| 1 with a label over 3 characters | 88 px (5.5 rem), cut off if it must be; its name and tooltip have the whole label | the count |
| 2 or 3, one of them with a label over 3 characters | never | the count |

An item in a cell clips its text, so three wide letters can't run over the next item. The docs say "numbers of up to 3
digits".

That gives one fixed class set for each of "1", "2", "3", "one long label" and "always the count". Nothing is calculated
at run time.

What fits by the width of the whole matrix, when every column is equally wide:

| Columns | 270 px | 358 px (390 px with 16 px page padding) | 2 numbers from | 3 numbers from |
| --- | --- | --- | --- | --- |
| 2 | 3 numbers | 3 | 181 px | 233 px |
| 3 | 2 | 3 | 234 px | 312 px |
| 4 | 1 | 2 | 287 px | 391 px |
| 5 | 1 | 2 | 340 px | 470 px |
| 10 | 1, and scrolls | 1 | 605 px | 865 px |

**In a 270 px column, two numbers show only with up to 3 columns.** With 4 or more, a cell with two items shows a count.
A 40 px cell, as in the consuming app's sketch, has room for one link of 24 px, not for three.

- **Why 24 px each:** it is the smallest target that meets
  [WCAG 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) for targets side by side.
- **Why at most 3 numbers:** the consuming app's design draws up to 3 (it names no limit), and more would need a second line and rows of very
  different heights. It is fixed, not a prop: another limit would only be useful above 3, and needs new classes anyway.
- **The count replaces all items.** "2 shown and +5" would mix item numbers and a count in one small cell.

**A count must not look like item number 4.** An item is a square with a border on the page colour. A count is a round,
dark pill. It also has a border, so its round shape stays in forced colours, where the fill goes.

**The legend explains the pill** whenever some cell could show it at some width: a cell with 2 or more items, or with a
long label. The legend can't know how wide the cells are, so in a wide matrix it can explain a pill that isn't on screen.
That is harmless; a pill without an explanation is not.

**The count's list** is a `Popover`, named by its heading: both axis titles with their values, and the level. Each row is
an item with its description. It scrolls from 18 rem, so 200 items are fine, and it is never wider than the screen.

Where the focus goes:

| Event | Focus | From |
| --- | --- | --- |
| Open, items are links or buttons | the first item | our `onOpenAutoFocus` |
| Open, items are plain text | the list itself, so the arrow keys scroll it | our `onOpenAutoFocus` |
| Tab past the end | loops in the list | Radix (`FocusScope`, `loop`) |
| Escape, or the count again | the count | Radix (`react-popover` `dist/index.mjs:204-212`) |
| Click elsewhere | where the click puts it | Radix |
| The cell gets room for its items | the first item in the cell, or the matrix for plain texts; the list closes because the focus left it | our `ResizeObserver` on the count, while the list is open |
| An item opens a drawer on the page | the drawer; the list closes because the focus left it | Radix |
| That drawer closes | the count, because the item in the list is gone | `useFocusReturn` in our `Sheet` and `Dialog` |
| A drawer opened from an item in a cell closes | that item | the same |

- **Opening needs our own line.** Radix skips links when it looks for the first element
  (`react-focus-scope` `dist/index.mjs:99`, `:274-276`). With links the focus would land on the popover itself, which has
  no visible focus sign. The handler focuses the first link or button, else the list, without scrolling the page, and
  calls `preventDefault()`.
- **A list without any link or button gets `tabindex="0"`** and a focus outline. With at least one it needs none: the
  arrow keys scroll the list from the focused item. A focusable list needs a name, so its heading names it.
- **The list under the matrix is never a tab stop.** It doesn't scroll by itself: it is as tall as its items.
- **The list doesn't close itself when an item is clicked.** `docs/components/dialog-focus.md` lists "the opener is in a
  popover that closes in the same click" as a case where focus is lost.

The drawer must open on the same page, with the matrix still mounted. Then the focus return works for a link as for a
button. A drawer that isn't ours has to return focus itself.

### 3.7 Sizes

Items and count are both in the HTML and a container query shows one, as in `MonthCalendar`. So there is no measuring and
no jump after the server render. The hidden one is `display: none`: not focusable and not read.

| Part | Decided by | Small | Large |
| --- | --- | --- | --- |
| Items or count | the cell's width | §3.6 | §3.6 |
| Level | the cell's width | the mark | the word, from 88 px |
| Horizontal value label | its own cell's width | turned sideways, wrapping, at most 8 rem tall | upright, from 88 px |
| Vertical value labels | the matrix's width | 4.5 rem column, wrapping | 8 rem, from 36 rem (`@xl`) with up to 5 columns, 64 rem (`@5xl`) with more |

The label column is the only part that looks at the whole matrix. At both switch points the cells are still 88 px wide,
so no number disappears when the labels get more room.

**Ten values in 270 px.** The width needed is 75 + 27 × n px (labels 72, cells 26, gaps 1, and 1 px at the
outer end so that the focus outline of an item in the last column isn't cut):

| Columns | Width needed | In 270 px | In 358 px |
| --- | --- | --- | --- |
| 5 | 210 px | fits, cells of 38 px | fits |
| 7 | 264 px | fits | fits |
| 10 | 345 px | scrolls by 75 px | fits |

| For 10 columns in 270 px | **A. Scroll sideways (recommended)** | B. Smaller cells |
| --- | --- | --- |
| Cell width | 26 px | 18 px |
| Target size (24 px) | met | **not met.** The spacing exception fails too: 24 px circles 19 px apart overlap |
| Three digits | fit | don't fit at 11 px |
| All columns in view | no, about seven | yes |

With A:

- **The vertical labels stay in view.** They are `sticky` and opaque, and so are the empty corner cells at the bottom
  left, or value labels would slide through them.
- **Both axis titles stay in view.** Each is a sticky `span` inside its cell: the vertical one from the start edge, the
  horizontal one from the end of the label column, or it could open hidden under the corner cell.
- **It opens at the high end, with CSS alone.** Otherwise the most serious columns would be the hidden ones. The scroller
  has the opposite `direction`, so it starts at its other end. An inner `div` sets the page's direction again and has the
  `min-width`. This was measured in Edge in both writing directions; with the `min-width` on the table itself it opened at
  the wrong end. There is no effect and no jump after the server render.
- The scroller's own logical properties are reversed too: the room for the sticky labels is its `scroll-padding-inline-end`.
  Alone it isn't enough: browsers leave a partly covered item where it is (17 of 24 px were hidden in Edge). So one
  `onFocus` on the scroller also calls `scrollIntoView({ block: "nearest", inline: "nearest" })`. Only for a focus by
  keyboard (`:focus-visible`), as an item that moves between press and release would lose the click, and not for the
  count's list, whose focus events reach the scroller through React.
- **Accepted:** in cells of the smallest size, 1 of the 2 px of an outline in the first column is under the label column.
- **The fallback** is a layout effect of about 8 lines, if Firefox or Safari opens at the wrong end (step 2). It does not
  work for a matrix that is hidden at first (a closed tab, say): it has no width yet when the effect runs, so it would
  still open at the low end there.

**The direction classes look for the nearest `dir` attribute**, with
`[&:is([dir=rtl]_*):not([dir=rtl]_[dir=ltr]_*)]:`. Tailwind's `rtl:` also matches everything inside a `[dir="rtl"]`
ancestor, so a left-to-right block in a right-to-left page would come out mirrored. `:dir()` was planned and failed in
step 2: Next.js's CSS build (Lightning CSS, for its default browsers) turns `:dir(rtl)` into a list of languages, so the
block came out mirrored as well, and so would a right-to-left page without a listed `lang`. A third nested direction, and
`dir="auto"`, are not followed. Otherwise only logical classes are used (`start`, `ps`, `text-start`), and the table
mirrors itself.

**The scroller is always focusable** (`tabindex="0"`), with its own focus outline. Whether it scrolls depends on its
width, not only on the number of columns: 5 columns scroll below 210 px and 7 below 264 px, which 200 % zoom reaches
easily.

| Rule | Why (not) |
| --- | --- |
| **Always (chosen)** | Right at every width, also with plain-text items or empty cells, where nothing else could take the focus. Costs one tab stop per matrix |
| By number of columns | Wrong at narrow widths |
| Only when it overflows | Needs measuring in the browser, and a tab stop that comes and goes |
| Leave it to the browser | Not every browser makes a scroller focusable by itself |

**Zoom and reflow:** sizes are in rem and the queries look at the component, so 200 % zoom acts like a column of half the
width. [WCAG 1.4.10](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html) lets a data table scroll sideways, but not
the content of a single cell, nor anything around the table. So:

- a cell's content never needs more width than the cell has;
- at 195 px (390 px at 200 %), 123 px are left beside the labels, enough for any cell in the narrow layout;
- the legend wraps, and the list under the matrix and the count's list wrap their texts and only scroll down;
- no text has a fixed height; rows grow. The exception is a sideways value label: over 8 rem it wraps, and what is wider
  than its cell is cut off. Its tooltip and the list's heading have the whole text.

## 4. OSS used

| Need | From |
| --- | --- |
| Rows, columns, headers | HTML `table`, `headers` ([spec](https://html.spec.whatwg.org/multipage/tables.html)) |
| The count's list, Escape, focus back to the count | `Popover` (`src/components/popover.tsx`); Radix `@radix-ui/react-popover` 1.3 `dist/index.mjs:191-231`, `:256-303` |
| Focus after a drawer | `useFocusReturn`, already in `Sheet` and `Dialog`; nothing to call |
| Links | `next/link`, a peer dependency, as in `MonthCalendar` |
| Mixed colours | CSS `color-mix`, already used in `globals.css` |
| Fit by width | Tailwind container queries, as in `MonthCalendar`; sizes in `tailwindcss/theme.css:339`, `:343` |
| Contrast test | `culori`, installed, as in `feedback-notes-view-contrast.test.tsx` |

`PopoverTitle` of our library is a plain `div` that doesn't name the popover, so the content gets `aria-labelledby`.

## 5. Custom code (needs approval)

Estimates: **about 420 lines of source (380 to 450) and 450 lines of tests (400 to 500).** No keyboard code; the only
focus code is the opening of the count's list, closing it when its count goes, and bringing a focused item into view.

**As built, over the estimate:** 700 lines of source (`risk-matrix.tsx` 620, `risk-matrix.internal.ts` 80) and 719 of
tests. The pieces are the same and nothing was added to the features. Why it is longer:

- The estimate was too low for the markup. The repository's line width of about 80 columns puts most props and arguments
  on lines of their own. Without the 39 blank and 59 comment lines the source is still about 600 lines.
- The reviews added code (undefined labels, closing a list whose count goes) and about 135 lines of tests.

| Piece | Lines | Options checked |
| --- | --- | --- |
| Types, defaults, comments | ~90 | |
| Rules: items per cell, items outside, duplicates, level per cell, colour per level | ~60 | nothing installed does this |
| Item, item list | ~60 | `MonthCalendar`'s chip is private and tied to dates and tones |
| Count, its popover and opening focus | ~50 | `Popover` does the rest; Radix skips links |
| Cell and the classes per number of items | ~40 | measuring in the browser: more code, and a jump after the server render |
| Table, scroller, labels | ~80 | §3.1 |
| Legend, items outside | ~40 | |

## 6. Files and steps

| File | Change |
| --- | --- |
| `src/custom/risk-matrix.tsx` | new: the component and its types |
| `src/custom/risk-matrix.internal.ts` | new: the rules. `*.internal.ts` gets no export (`scripts/exports.mjs:38`) |
| `package.json` | the export maps, from `pnpm exports` |
| `src/test/risk-matrix-rules.test.ts`, `src/test/risk-matrix.test.tsx` | new |
| `docs/components/risk-matrix.md` | new: when to use it, an example with links and a drawer, two matrices with headings, Turkish texts, props, the rules of §3.4, the widths of §3.6, common mistakes |
| `README.md` | a link under "Component docs" |

Steps, one commit each:

1. The rules and their tests.
2. The table, items and legend, with their tests. Then look at the opening position, sticky cells and sideways labels in
   Edge or Chrome, Firefox and WebKit, before building on them.
3. The count, its list and the focus tests.
4. `pnpm exports`, docs and the README link.
5. The rest of the browser checks in §8, and fixes.

Changelog line for the PR body (`CHANGELOG.md` is written in the release PR):

> **Added** `RiskMatrix` (`custom/risk-matrix`): items on a grid of two scales, 1 to 10 values each, with a level per
> cell, a list for crowded cells, and links or `onSelect`.

## 7. Risks

| Risk | Handling |
| --- | --- |
| A reader misses that the matrix scrolls | It opens at the high end; the docs give the width that avoids scrolling |
| Firefox or Safari opens at the low end | Checked in step 2; the layout effect is the fallback, except for a matrix that is hidden at first |
| Many tab stops in a full matrix | §3.2, D2 |
| Sideways labels are harder to read | Only in narrow cells; the list's heading has them upright. Browser check, also in Safari |
| A count is read as an item number | Shape, fill, legend and accessible name differ |
| Numbers in one cell and a count in the next look uneven | Follows from "numbers wherever they fit"; the legend explains it |
| A cell switches to the count while one of its items has the focus | The focus is lost. Accepted; it needs a resize in that moment |
| Live data removes the focused item, or leaves one item in a cell whose count has the focus | The focus is lost. Accepted and in the docs |
| An app theme changes the status tokens | The test covers `globals.css` only; the 30 % fill leaves a wide margin |
| `sticky` cells in a table draw wrongly | Separate borders (`border-separate`), an opaque fill, browser check |

Rollback: remove the module and its export. Nothing else uses it.

## 8. Verification

### Tests

`risk-matrix-rules.test.ts`:

1. puts items in their cells, in the order given
2. an item without a value, or with an unknown one, is outside
3. an unknown level, a missing cell and empty `levels` give no level; the last duplicate cell wins
4. a value id twice on one axis: the first counts, and its items appear once
5. colours for 1, 2, 3 and 5 levels; three give exactly the three tokens

`risk-matrix.test.tsx`:

1. renders on the server
2. draws the highest vertical value first and the horizontal values from low to high, for 1 × 1, 3 × 5 and 10 × 10
3. every cell's `headers` point at its two labels
4. a cell has its level's word, also when it is empty; without a level it says "No level", and the legend explains "–"
5. an item's name is "12 Slippery floor", and its description has both titles, both values and the level
6. an item is a link with `href`, a button with `onSelect`, and text without either
7. a click, Enter and Space call `onSelect` once with the caller's own item; a link with `onSelect` does both
8. each row of the first table in §3.6: which of items and count are in the HTML, and the class that shows them
9. the count's name is "4 items Severity Major Likelihood Likely", and its description is the level only
10. the count's list is named, holds all 200 items, and its items have no description
11. with links and with buttons: opening focuses the first item, Tab loops, Escape returns to the count
12. with links and with buttons: an item in the list opens a `Sheet`; when that closes, the focus is on the count
13. with links and with buttons: an item in a cell opens a `Sheet`; when that closes, the focus is on the item
14. with plain items, the count's list takes the focus, is a tab stop and has a name; with a link or button in it, it
    is no tab stop. The list under the matrix never is
15. items outside are listed and can be selected; the heading is absent without them
16. an axis without values draws no table and lists every item
17. two matrices with the same data: no id appears twice, and each has its own name
18. the legend has every level; it explains the count with 2 items in a cell or a long label, and not otherwise
19. the scroller is focusable and has the matrix's name, also with one column; it brings an item that gets the focus by
    keyboard into view, but not an item of the count's list
20. text on the fill reaches 4.5:1 for 1 to 7 levels, in light and dark. The mix is read from what the component draws,
    and the tokens from `globals.css`, as in `feedback-notes-view-contrast.test.tsx`
21. every default text is English, and every one can be replaced

### What only a browser can show

jsdom has no layout and applies no container queries: there, items and count are both present, and the tests tell them
apart by `data-slot`. In a small Next.js app with the packed library:

- **Fit:** 270 px, 358 px and wide; 3 × 3, 5 × 5, 10 × 10 and 4 × 7; one, 2, 3 and 200 items in a cell; the widths of
  §3.6 just below and above each switch; long value labels; labels over 3 characters.
- **Opening position:** 10 × 10 in 270 px opens at the high end, also when it was hidden at first; left-to-right,
  right-to-left, and a left-to-right block in a right-to-left page.
- **Sticky:** row labels, corner cells and the axis title stay and hide what slides under them; a focused item is never
  under them; targets are 24 px.
- **Focus outline** on every level, on the count, the scroller and a plain-text list.
- Light, dark and forced colours: the count still looks round.
- 200 % zoom at 1280 px and at 390 px, and 320 px wide: cells, legend and lists reflow.
- Two matrices in one column, English and Turkish texts.
- Keyboard only: into the list, to an item, a drawer with its own address, and back. Browser back also closes it.
- Edge or Chrome, Firefox and Safari (WebKit): opening position, sideways labels, no hydration warnings.
- **By a person:** NVDA, and VoiceOver or TalkBack. Listen to a cell, an empty cell, an item and a count.

Then the checks in `AGENTS.md`, and an independent review of the plan and of the final head.

### Already tried

In the review of this plan, in throwaway files outside the repository:

- jsdom, 8 cases (button, link, a drawer that opens 80 ms late, a non-modal drawer; each by mouse and keyboard): the list
  closes when the drawer opens, and the focus returns to the count when it closes.
- jsdom: Escape, the count again, the Tab loop, a click elsewhere, and the count's name from its own `aria-label`.
- Edge: the widths of §3.6 at 270, 358, 500 and 900 px, the sticky row labels, and the opening position in both
  directions, also when hidden at first.
- `culori`: the ratios in §3.5.

## 9. Decisions

**D1. The custom code in §5** (about 420 lines of source, 450 of tests).

| Option | What it means |
| --- | --- |
| **A. Native table and `Popover` (recommended)** | The smallest; no keyboard code |
| B. React Aria `Table` | Arrow keys included; headers at the bottom and links in cells work against it |

**D2. Tab stops.**

| Option | What it means |
| --- | --- |
| **A. One per item or count (recommended)** | Normal links; about 100 stops in a full 10 × 10 matrix |
| B. One for the whole matrix | About 120 more lines of our own; more to test with screen readers |

**D3. Ten columns in 270 px.** Settled: A, accepted by the consuming app.

| Option | What it means |
| --- | --- |
| **A. Scroll, opened at the high end (chosen)** | 24 px targets; the lowest columns are out of view at first |
| B. Scroll, opened at the low end | One wrapper and a few classes less; the most serious columns are out of view |
| C. Smaller cells | Everything in view; fails WCAG 2.5.8 |

### Open questions

None that block. Severity up or likelihood up is still open in the consuming app; it decides that by what it passes as
`yAxis`.

### Not verified yet

- How each screen reader reads `headers` that point to a row below, and a long `aria-describedby`.
- Safari itself: the checks ran in Playwright's WebKit on Windows, where Tab passes over links as in Safari's default
  setting.
- The role and server render of React Aria's `Table`: its documentation page was read in part, not its source.
