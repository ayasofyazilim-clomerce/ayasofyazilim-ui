# RiskMatrix: items on a grid of two scales

## 1. Goal

A grid of severity by likelihood for a risk assessment page. The app gives the scales, the level of each cell and the
items. The component draws them, fetches nothing and knows no backend.

```
Severity
Major      | M      | H [7]  | H (4)   |      [7]  one item, a link or a button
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
| Items | At most 200 per matrix, in theory all in one cell. The label is a number of at most 3 digits |
| Selecting | Opens a drawer on the same page with its own address, so an item should be a real link |
| Place | Two matrices, before and after, one above the other in a 270 px column |
| Print or PDF | Not needed |

### Left out

Selectable cells, moving items by drag, a highlighted item, filters, zoom, sorting, a loading state, colours per level
(§3.5), print styles, arrow keys (§3.2). Each can be added later without breaking the API.

## 2. Context

Read at `703d6a07`. Installed: `radix-ui` 1.8.1, `react-aria-components` 1.22.1, `recharts` 2.15.4. The repository has no
ADRs.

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
| Own code | ~320 lines | more: two header places and its focus rules to work around | most of it | ~350 lines |

`src/components/table.tsx` is not used: its rows have a hover fill, and its cells have padding and `whitespace-nowrap`.
Nearly every class would have to be undone.

### 3.2 Keyboard: links in a table, or a grid with one tab stop

| | **A. Table; each item or count is a tab stop (recommended)** | B. ARIA grid with one tab stop |
| --- | --- | --- |
| Tab stops, 100 cells, all crowded | 100 | 1 |
| Tab stops, 200 items spread out, wide | at most 200 (3 per cell, then a count) | 1 |
| Tab stops, empty cells | 0 | 0, but the arrows visit them |
| Keys | Tab, Enter, Space: the browser's | [arrows, Home, End, and a way into a cell with several links](https://www.w3.org/WAI/ARIA/apg/patterns/grid/), all ours |
| Screen reader | its own table commands; empty cells can be read | grid mode; behaviour to test for each reader |
| Touch | the same | the same |
| Own code | none | ~120 lines and ~10 tests more |

The APG says it plainly: in a table, every focusable element is in the tab sequence, and a grid needs focus code from the
author. **A** is enough for the usual page, where a few dozen items sit in a few cells. In a narrow column, where the app
will use it, a cell never has more than one tab stop.

The price is many tab stops in a full wide matrix. An app can lower it with `maxItemsPerCell={1}`. If that is not enough,
B can come later: the props would stay the same (D2).

### 3.3 Structure

```
div  @container/risk-matrix                  root
  div role="group" tabindex="0" if > 7 columns     the sideways scroller
    table aria-label | aria-labelledby
      colgroup                               one label column, n equal columns
      thead  tr > td                         vertical axis title
      tbody  tr > th scope="row", td × n     highest value first
      tfoot  tr > td, th scope="col" × n     horizontal value labels
             tr > td, td                     horizontal axis title
  ul   the legend
  div  "Not in the matrix" and its items     only when there are any
```

**Headers at the bottom need `headers`.** The browser looks for a cell's headers
[up and to the left only](https://html.spec.whatwg.org/multipage/tables.html), so a `th` below is never found. Each `td`
therefore gets `headers="<row label id> <column label id>"`. The DOM order stays the visual order.

| Element | What a screen reader gets |
| --- | --- |
| Cell | the level's word, then its items. The two value labels come from `headers` |
| Empty cell | the level's word only |
| Item | name "12 Slippery floor" (label, then description, with a real space). Description, through `aria-describedby`: "Severity Major Likelihood Likely High" |
| Count | name "4 items", the same description |
| Short level mark, legend mark | hidden from screen readers; the word is read instead |

The description points at the ids of the titles, the two value labels and the level's word. It needs no text of its own
and no word order to translate. It is there because Tab jumps between cells, and not every reader reads table headers then.

**Two matrices on a page**

- Names: the caller must pass `aria-label` or `aria-labelledby` (the type demands one). The docs show two headings,
  "Before" and "After", each naming its matrix. The scroller has the same name.
- Ids: every id is `useId()` plus a position (`…-y3`), never a value or item id. The same values and items in both
  matrices can't clash.

### 3.4 Props

```ts
export type RiskMatrixValue = { id: string; label: string };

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
  /** Short, such as "12". Up to 3 characters fit in a narrow cell. */
  label: string;
  /** What it is, for the list, the tooltip and screen readers. */
  description?: string;
  x?: string;
  y?: string;
  /** Makes the item a link. */
  href?: string;
};

export type RiskMatrixLabels = {
  /** Name of a count button. Default: "1 item", `${count} items`. Keep the number in it. */
  items?: (count: number) => string;
  /** The legend's text beside the sample count. Default: "Number of items" */
  count?: string;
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
  /** Items shown in a wide cell; with more, the count replaces them all. Default: 3, at least 1 */
  maxItemsPerCell?: number;
  labels?: RiskMatrixLabels;
  className?: string;
} & (
  | { "aria-label": string; "aria-labelledby"?: never }
  | { "aria-labelledby": string; "aria-label"?: never }
);
```

- **`yAxis` and `xAxis`** say where an axis is, not what it means. The app can swap severity and likelihood at any time.
- **`cells` is a list**, not a function or a nested array: it can come from a server page, and it can't be read in the
  wrong row order. When a cell is listed twice, the last one wins.
- **It is a client component** (`"use client"`), because of the popover and `onSelect`. It renders on the server. A server
  page can use it with links and plain texts; passing `onSelect` or `labels.items` needs a client component around it.

| Case | Result |
| --- | --- |
| A cell without a level, or with an unknown level id | Neutral fill, the mark "–", and "No level" for screen readers |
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

Calculated by hand from the tokens in `globals.css`; a test repeats it with `culori`:

| Pair | Light: green, amber, red | Dark: green, amber, red | Needs |
| --- | --- | --- | --- |
| Text (`--foreground`) on the fill | 14.0, 15.7, 11.4 | 12.5, 10.7, 12.1 | 4.5 |
| Focus outline (`--foreground`) on the fill | the same | the same | 3 |
| The library's usual `--ring`, at full strength | 1.8, 2.1, 1.5 | 2.8, 2.4, 2.7 | 3: **fails** |
| Text in an item (`--foreground` on `--background`), and in a count (reversed) | 19.8 | 19.0 | 4.5 |

So the focus sign is a 2 px `outline` in `--foreground`, 1 px away from the item, and not the usual ring. An outline also
stays in forced colours, where a ring made of a shadow disappears.

**Not by colour alone**

- Each cell shows its level in text: the word in a wide matrix, the short mark ("H") in a narrow one.
- The legend under the matrix shows colour, mark and word together, always.
- `mark` is required. Making one from the first letter would give "M" twice for "Medium" and "Major", and a colour-only
  cell must not be possible by accident.
- In forced colours the fills go, and the text, borders and legend stay.

### 3.6 Crowded cells

| Items in the cell | Narrow matrix | Wide matrix |
| --- | --- | --- |
| 0 | nothing | nothing |
| 1, label up to 3 characters | the item | the item |
| 1, longer label | the count | the item, cut off if it must be; the whole label is in its name and tooltip |
| 2 up to `maxItemsPerCell` | the count | the items |
| more | the count | the count |

The count replaces all items, as asked. "2 shown and +5" would mix item numbers and a count in one small cell.

**A count must not look like item number 4.** An item is a square with a border on the page colour. A count is a round,
dark pill. The legend explains the pill whenever one can be on screen.

**Three small numbers in a 40 × 32 px cell** (the consuming app's sketch) don't work once each number is a link: three
targets of 24 px don't fit. As in the table, such a cell shows the count.

**The count's list** is a `Popover`, named by its heading: both axis titles with their values, and the level. Each row is
an item with its description. It scrolls from 18 rem, so 200 items are fine.

Where the focus goes:

| Event | Focus | From |
| --- | --- | --- |
| Open | the first item in the list | Radix |
| Tab past the end | loops in the list | Radix (`FocusScope`, `loop`) |
| Escape, or the count again | the count | Radix (`dist/index.mjs:204-212`) |
| Click elsewhere | where the click puts it | Radix |
| An item opens a drawer on the page | the drawer; the list closes because the focus left it | Radix |
| That drawer closes | the count, because the item in the list is gone | `useFocusReturn` in our `Sheet` and `Dialog` |
| A drawer opened from an item in a cell closes | that item | the same |

**The list doesn't close itself when an item is clicked.** `docs/components/dialog-focus.md` lists "the opener is in a
popover that closes in the same click" as a case where focus is lost.

The drawer must open on the same page, with the matrix still mounted. Then the focus return works for a link as for a
button. A drawer that isn't ours has to return focus itself.

### 3.7 Sizes

Both layouts are in the HTML and a container query shows one, as in `MonthCalendar`. So there is no measuring and no jump
after the server render. Hidden ones are `display: none`: not focusable and not read.

| | Narrow | Wide |
| --- | --- | --- |
| From | | 36 rem with up to 5 columns, 64 rem with more |
| Vertical value labels | 4.5 rem column, wrapping | 8 rem column |
| Horizontal value labels | turned sideways, wrapping, at most 8 rem tall | upright |
| Cell | at least 26 px wide; the mark above one 24 px target | about 88 px or more; the word, then the items |

**Ten values in 270 px.** The width needed is 74 + 27 × n px (labels 72, cells 26, gaps 1):

| Columns | Width needed | In 270 px | In 358 px (390 px with 16 px page padding) |
| --- | --- | --- | --- |
| 5 | 209 px | fits, cells of 38 px | fits |
| 7 | 263 px | fits | fits |
| 10 | 344 px | scrolls by 74 px | fits |

| For 10 columns in 270 px | **A. Scroll sideways (recommended)** | B. Smaller cells |
| --- | --- | --- |
| Cell width | 26 px | 18 px |
| Target size ([WCAG 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html), 24 px) | met | **not met.** The spacing exception fails too: 24 px circles 19 px apart overlap |
| Three digits | fit | don't fit at 11 px |
| All columns in view | no, about seven | yes |
| [Reflow, WCAG 1.4.10](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html) | allowed for data tables | met |

With A:

- The vertical value labels stay in view (`sticky`, opaque). `scroll-padding` keeps a focused item from hiding under them.
- **It opens scrolled to the high end.** Otherwise the most serious columns would be the hidden ones. A small layout
  effect does it once, in both directions of writing (D3).
- With more than 7 columns the scroller is focusable, so the arrow keys scroll it. Up to 7 columns it isn't, to save a
  tab stop.
- An app that can give the column 344 px has no scrolling at all. Worth telling the consuming app.

**Right-to-left:** the table mirrors itself; the high end is then at the left. Only logical classes are used (`start`,
`ps`, `text-start`).

**Zoom:** sizes are in rem and the queries look at the matrix, so 200 % zoom acts like a column of half the width: the
narrow layout, and scrolling below the widths above. Rows grow with their text; nothing has a fixed height.

## 4. OSS used

| Need | From |
| --- | --- |
| Rows, columns, headers | HTML `table`, `headers` ([spec](https://html.spec.whatwg.org/multipage/tables.html)) |
| The count's list, Escape, focus back to the count | `Popover` (`src/components/popover.tsx`); Radix `@radix-ui/react-popover` 1.3 `dist/index.mjs:191-231`, `:256-303` |
| Focus after a drawer | `useFocusReturn`, already in `Sheet` and `Dialog`; nothing to call |
| Links | `next/link`, a peer dependency, as in `MonthCalendar` |
| Mixed colours | CSS `color-mix`, already used in `globals.css` |
| Narrow and wide | Tailwind container queries, as in `MonthCalendar` |
| Contrast test | `culori`, installed, as in `feedback-notes-view-contrast.test.tsx` |

`PopoverTitle` of our library is a plain `div` that doesn't name the popover, so the content gets `aria-labelledby`.

## 5. Custom code (needs approval)

Estimates: **about 320 lines of source and 350 lines of tests.** No keyboard code.

| Piece | Lines | Options checked |
| --- | --- | --- |
| Types, defaults, comments | ~90 | |
| Rules: items per cell, items outside, level per cell, colour per level | ~45 | nothing installed does this |
| Item, item list | ~45 | `MonthCalendar`'s chip is private and tied to dates and tones |
| Count and its popover | ~35 | `Popover` does the behaviour |
| Table, scroller, scroll to the high end | ~75 | §3.1 |
| Legend, items outside | ~30 | |

## 6. Files and steps

| File | Change |
| --- | --- |
| `src/custom/risk-matrix.tsx` | new: the component and its types |
| `src/custom/risk-matrix.internal.ts` | new: the rules. `*.internal.ts` gets no export (`scripts/exports.mjs:38`) |
| `package.json` | the export maps, from `pnpm exports` |
| `src/test/risk-matrix-rules.test.ts`, `src/test/risk-matrix.test.tsx` | new |
| `docs/components/risk-matrix.md` | new: when to use it, an example with links and a drawer, two matrices with headings, Turkish texts, props, the rules of §3.4 and §3.6, narrow columns, common mistakes |
| `README.md` | a link under "Component docs" |

Steps, one commit each:

1. The rules and their tests.
2. The table, items and legend, with their tests.
3. The count, its list and the focus tests.
4. `pnpm exports`, docs and the README link.
5. The browser checks of §8, and fixes.

Changelog line for the PR body (`CHANGELOG.md` is written in the release PR):

> **Added** `RiskMatrix` (`custom/risk-matrix`): items on a grid of two scales, 1 to 10 values each, with a level per
> cell, a list for crowded cells, and links or `onSelect`.

## 7. Risks

| Risk | Handling |
| --- | --- |
| A reader misses that the matrix scrolls | It opens at the high end; the docs give the width that avoids scrolling |
| Many tab stops in a full wide matrix | §3.2, D2 |
| Sideways labels are harder to read | Only in a narrow matrix; the list's heading has them upright. Browser check, also in Safari |
| A count is read as an item number | Shape, fill, legend and accessible name differ |
| The matrix changes between narrow and wide while an item has the focus | The focused element may be hidden and the focus lost. Accepted; it needs a resize in that moment |
| An app theme changes the status tokens | The test covers `globals.css` only; the 30 % fill leaves a wide margin |
| `sticky` cells in a table draw wrongly | Separate borders (`border-separate`), an opaque fill, browser check |

Rollback: remove the module and its export. Nothing else uses it.

## 8. Verification

### Tests

`risk-matrix-rules.test.ts`:

1. puts items in their cells, in the order given
2. an item without a value, or with an unknown one, is outside
3. an unknown level and a missing cell give no level; the last duplicate wins
4. colours for 1, 2, 3 and 5 levels; three give exactly the three tokens
5. text on the fill reaches 4.5:1 for 1 to 7 levels, in light and dark

`risk-matrix.test.tsx`:

1. renders on the server
2. draws the highest vertical value first and the horizontal values from low to high, for 1 × 1, 3 × 5 and 10 × 10
3. every cell's `headers` point at its two labels
4. a cell has its level's word, also when it is empty; without a level it says "No level"
5. an item's name is "12 Slippery floor", and its description has both titles, both values and the level
6. an item is a link with `href`, a button with `onSelect`, and text without either
7. a click, Enter and Space call `onSelect` once with the caller's own item; a link with `onSelect` does both
8. the items, the count or both layouts per row of the table in §3.6
9. the count's name has the number; its list is named and holds all 200 items
10. Escape returns the focus to the count
11. an item in the list opens a `Sheet`; when that closes, the focus is on the count
12. an item in a cell opens a `Sheet`; when that closes, the focus is on the item
13. items outside are listed and can be selected; the heading is absent without them
14. an axis without values draws no table and lists every item
15. two matrices with the same data: no id appears twice, and each has its own name
16. the legend has every level; it explains the count only when there can be one
17. the scroller is focusable with 8 columns and not with 7
18. every default text is English, and every one can be replaced

jsdom applies no container queries, so there both layouts are present at once. The tests tell them apart by `data-slot`.

### In a real browser

In a small Next.js app with the packed library:

- 270 px, 390 px and wide; 3 × 3, 5 × 5, 10 × 10 and 4 × 7; long value labels; one item, 3 items, 200 items in a cell.
- 10 × 10 in 270 px: opens at the high end, the labels stay, a focused item is never under them, targets are 24 px.
- Two matrices in one column, English and Turkish texts, right-to-left.
- Light, dark and forced colours; the focus outline on every level.
- 200 % zoom at 1280 px and at 390 px.
- Keyboard only: into the list, to an item, a drawer with its own address, and back. Browser back also closes it.
- Chrome, Firefox and Safari (WebKit): sideways labels, sticky labels, no hydration warnings.
- **By a person:** NVDA, and VoiceOver or TalkBack. Listen to a cell, an empty cell, an item and a count.

Then the checks in `AGENTS.md`, and an independent review of the plan and of the final head.

## 9. Decisions

**D1. The custom code in §5** (about 320 lines).

| Option | What it means |
| --- | --- |
| **A. Native table and `Popover` (recommended)** | The smallest; no keyboard code |
| B. React Aria `Table` | Arrow keys included; headers at the bottom and links in cells work against it |

**D2. Tab stops.**

| Option | What it means |
| --- | --- |
| **A. One per item or count (recommended)** | Normal links; up to 100 stops in a full narrow matrix |
| B. One for the whole matrix | About 120 more lines of our own; more to test with screen readers |

**D3. Ten columns in 270 px.**

| Option | What it means |
| --- | --- |
| **A. Scroll, opened at the high end (recommended)** | 24 px targets; the lowest columns are out of view at first |
| B. Scroll, opened at the low end | About 8 lines less; the most serious columns are out of view |
| C. Smaller cells | Everything in view; fails WCAG 2.5.8 |

### Open questions for the consuming app

Work goes on with the default.

| Question | Default |
| --- | --- |
| Is a sideways scroll fine for more than 7 values in the 270 px column, or can the column be 344 px wide? | Scroll |
| In a narrow matrix, is a count fine from 2 items on? | Yes; separate numbers don't fit at 24 px each |
| Is a short letter per level available in each language? | The app passes it with its other texts |
| Should items without a place be listed under the matrix? | Yes |
| Does the matrix mirror in right-to-left languages? | Yes, the high end is then at the left |

Not blocking: severity up or likelihood up. The app decides it by what it passes as `yAxis`.

### Not verified yet

- How each screen reader reads `headers` that point to a row below, and a long `aria-describedby`.
- Sideways, wrapping labels in table headers in Safari.
- The role and server render of React Aria's `Table`: its documentation page was read in part, not its source.
- That the list closes when a drawer opens, and that the focus then returns to the count: read from the source, not run.
  Step 3 starts with these tests.
- The size of Tailwind's `@5xl` container (64 rem), from memory. Check it in step 2.
