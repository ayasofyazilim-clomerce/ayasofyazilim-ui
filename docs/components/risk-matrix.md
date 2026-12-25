# RiskMatrix

`RiskMatrix` from `@ayasofyazilim-clomerce/ui/custom/risk-matrix` shows items on a grid of two scales, such as severity
by likelihood. Your app gives the scales, the level of each cell and the items. The component draws them; it fetches
nothing.

```
Severity
Major      | M      | H [7]  | H (4)   |      [7]  an item, a link or a button
Moderate   | L [12] | M      | H       |      (4)  a count: opens the cell's list
Minor      | L      | L      | M [3]   |
             Rare     Possible  Likely
                    Likelihood
```

## When to use

- A risk assessment, or anything else that is placed on two scales of 1 to 10 values each.
- Not for picking a cell: cells can't be selected.
- Not for numbers on two axes: use a chart.

## Minimal example

An item is best a real link. Here it opens a drawer on the same page that has its own address, so "back" closes it and
the link can be shared.

```tsx
"use client";

import { useRouter, useSearchParams } from "next/navigation";
import {
  Sheet,
  SheetContent,
  SheetTitle,
} from "@ayasofyazilim-clomerce/ui/components/sheet";
import { RiskMatrix } from "@ayasofyazilim-clomerce/ui/custom/risk-matrix";

const severity = {
  title: "Severity",
  // From low to high.
  values: [
    { id: "minor", label: "Minor" },
    { id: "moderate", label: "Moderate" },
    { id: "major", label: "Major" },
  ],
};
const likelihood = {
  title: "Likelihood",
  values: [
    { id: "rare", label: "Rare" },
    { id: "possible", label: "Possible" },
    { id: "likely", label: "Likely" },
  ],
};
const levels = [
  { id: "low", label: "Low", mark: "L" },
  { id: "medium", label: "Medium", mark: "M" },
  { id: "high", label: "High", mark: "H" },
];

type Risk = { id: string; number: number; title: string; severity: string; likelihood: string };
type CellLevel = { x: string; y: string; level: string };

export function Risks({ risks, cells }: { risks: Risk[]; cells: CellLevel[] }) {
  const router = useRouter();
  const selected = useSearchParams().get("risk");
  const risk = risks.find(({ id }) => id === selected);

  return (
    <>
      <RiskMatrix
        aria-label="Risks"
        yAxis={severity}
        xAxis={likelihood}
        levels={levels}
        cells={cells} // [{ y: "major", x: "likely", level: "high" }, …]
        items={risks.map((risk) => ({
          id: risk.id,
          label: String(risk.number),
          description: risk.title,
          y: risk.severity,
          x: risk.likelihood,
          href: `?risk=${risk.id}`,
        }))}
      />
      <Sheet open={risk !== undefined} onOpenChange={(open) => !open && router.push("?")}>
        <SheetContent>
          <SheetTitle>{risk?.title}</SheetTitle>
        </SheetContent>
      </Sheet>
    </>
  );
}
```

When the drawer closes, the focus goes back to the item, or to the count whose list held it. That works for `Sheet` and
`Dialog` of this library while the matrix stays on the page; another drawer has to return the focus itself. Safari doesn't
focus a link or button on a mouse click, so there the focus goes to the matrix instead of the item.

## Two matrices on a page

Each one needs a name of its own. Let its heading name it:

```tsx
<h2 id="before">Before</h2>
<RiskMatrix aria-labelledby="before" {...scales} cells={cells} items={before} />

<h2 id="after">After</h2>
<RiskMatrix aria-labelledby="after" {...scales} cells={cells} items={after} />
```

## Your own texts

The titles, values and levels are yours already. These are the component's own:

```tsx
<RiskMatrix
  {...props}
  labels={{
    items: (count) => `${count} kayıt`,
    count: "Kayıt sayısı",
    countMark: "n",
    noLevel: "Düzey yok",
    outside: "Matriste olmayanlar",
  }}
/>
```

## Props

| Prop | Type | Default | Notes |
| --- | --- | --- | --- |
| `yAxis` | `RiskMatrixAxis` | (required) | The vertical axis: `title` and `values`, from low to high. The last value is at the top. |
| `xAxis` | `RiskMatrixAxis` | (required) | The horizontal axis. The last value is at the right, and at the left in a right-to-left page. |
| `levels` | `RiskMatrixLevel[]` | (required) | From low to high: `id`, `label` and a `mark` of one or two letters for narrow cells. |
| `cells` | `RiskMatrixCell[]` | (required) | The level of each cell: `x`, `y` and `level` are ids. |
| `items` | `RiskMatrixItem[]` | (required) | In a cell they keep this order. |
| `onSelect` | `(item) => void` | | Called on a click on an item. A link still opens; an item without `href` becomes a button. |
| `labels` | `RiskMatrixLabels` | English | See the next table. |
| `aria-label` or `aria-labelledby` | `string` | (one is required) | The matrix's name. |
| `className` | `string` | | On the root. |

`RiskMatrixLabels`, each optional; one that is `undefined` keeps its default:

| Field | Type | Default | Notes |
| --- | --- | --- | --- |
| `items` | `(count: number) => string` | `"1 item"`, `"4 items"` | The start of a count's name; the cell follows. |
| `count` | `string` | `"Number of items"` | The legend's text beside the sample count. |
| `countMark` | `string` | `"n"` | What stands in the sample count. Screen readers skip it. |
| `noLevel` | `string` | `"No level"` | A cell without a level. Its mark is always "–". |
| `outside` | `string` | `"Not in the matrix"` | Heading of the items that have no cell. |

`RiskMatrixItem`:

| Field | Type | Notes |
| --- | --- | --- |
| `id` | `string` | Unique in the list. |
| `label` | `string` | Short. A cell has room for numbers of up to 3 digits; see "Numbers or a count". |
| `description` | `string` | What it is, for the lists, the tooltip and screen readers. |
| `x`, `y` | `string` | Ids of values. Without both, the item is listed under the matrix. |
| `href` | `string` | Opens with `next/link`. Without it the item is plain text (or a button with `onSelect`). |

It is a client component that also renders on the server. A server page can pass it links and plain texts; `onSelect` and
`labels.items` are functions, so they need a client component around it.

## Unusual data

| Case | Result |
| --- | --- |
| A cell without a level, or with an unknown one | A neutral cell with "–", read as "No level"; the legend explains it |
| A cell listed twice | The last one wins |
| A value id twice on one axis | The first one counts |
| A level id twice | Both are in the legend and count for the colours; cells take the last one |
| An item without `x` or `y`, or with an unknown one | Listed under the matrix as "Not in the matrix", still a link or a button |
| An axis without values | No matrix; every item is in that list |
| More than 10 values on an axis | Drawn, but not a supported size |

## Colours

A level's colour comes from its place in `levels`: a scale from `--success` over `--warning` to `--destructive`. Three
levels are green, amber and red; any other number gets steps in between. The level is always there as text too.

The matrix is drawn for the page's colour. On another surface, tell it which one:
`className="[--background:var(--card)]"`.

## Numbers or a count

Each cell shows its item numbers when it is wide enough, and else a round count that opens the cell's list.

| Items in the cell | Shows the numbers when the cell is at least |
| --- | --- |
| 1 | always |
| 2 | 52 px |
| 3 | 78 px |
| 4 or more | never |
| 1 with a label over 3 characters | 88 px |
| 2 or 3, one of them with a label over 3 characters | never |

What that means for the width of the whole matrix:

| Columns | Width without scrolling | 2 numbers from | 3 numbers from |
| --- | --- | --- | --- |
| 3 | 156 px | 234 px | 312 px |
| 5 | 210 px | 340 px | 470 px |
| 7 | 264 px | 446 px | 628 px |
| 10 | 345 px | 605 px | 865 px |

In a narrower place the matrix scrolls sideways. It opens at the high end, and the vertical labels stay in view.

When a cell gets room for its items while its list is open, the list closes. The focus goes to the first item in the
cell, or to the matrix when the items are plain text.

## Limits

The focus goes to the page's body when the element that has it goes away:

- live data removes the focused item, or leaves a cell with one item while its count has the focus;
- the matrix gets narrower and the focused item gives way to a count;
- the matrix gets wider and a count that has the focus, with its list closed, gives way to its items.

## Common mistakes

- Giving the values from high to low. Both axes and the levels go from low to high; the matrix puts the high end at the
  top and at the right.
- Using the same mark for two levels, such as "M" for "Medium" and "Major". In a narrow cell the mark is all there is.
- Long labels, such as "RISK-0012". Use the number and put the rest in `description`.
- Long names for the horizontal values. In narrow cells they stand sideways, 8 rem tall, with room for
  two lines of about 20 characters. What is over is cut off; the tooltip has the whole name.
- Leaving the number out of `labels.items`. A screen reader then can't tell how many items a cell has.
- Opening an item on another page and expecting the focus to come back. It only does while the matrix stays mounted.
