# TabLayout: match by path, keep parameters, hold the row's children

Goal: the right tab lights up when the address has a query, a tab can keep chosen parameters of the address, and a
child of the row can't widen the page. All in `src/custom/tab-layout.tsx`; no new module or dependency.

## 1. Which tab is active
Today a tab whose `href` has a query is found only when path and query are exactly the page's. So `/a?filter=1` is not
found on `/a?filter=2`, nor on `/a?filter=1&page=2` or `/a/b`; the first tab lights up instead.

`findActiveTab` compares paths and parameters apart (a `#` part is ignored):
1. Among the tabs whose path is the page's path or a parent of it, the deepest path wins. `/` still matches only `/`.
2. Among tabs with that path, those whose own parameters are all in the address; the one with most of them wins, then
   the first in the list.
3. If none of those fits, the first tab with that path.

Paths are compared by whole segment and without a trailing slash (`/a/` and `/a` are the same, `/a` is no parent of
`/ab`). An `href` of only a query (`?view=map`) matches nothing, as today.

| Tabs | Address | Today | New |
| --- | --- | --- | --- |
| `/x`, `/a?filter=1` | `/a?filter=2` | `/x` (first) | `/a?filter=1` |
| `/a`, `/a?view=map` | `/a?view=map&page=2` | `/a` | `/a?view=map` |
| `/a?view=list`, `/a?view=map` | `/a` | first | first |
| `/x`, `/a?view=map` | `/a/b` | `/x` (first) | `/a?view=map` |
| `/a`, `/a/b` | `/a/b`, `/a/c` | `/a/b`, `/a` | same |

Parameters no tab names never decide which tab is active. With no matching path the first tab stays the fallback, as today.

## 2. `keepParams?: string[]`
Names of parameters that every tab's link takes over from the current address, for example `keepParams={["filter"]}`.
A parameter the tab's own `href` has wins. All values of a repeated parameter are kept; a `#` part stays last. Without
the prop, links are exactly `tab.href`, as today. The active tab, React keys and `testId` keep using `tab.href`.
A kept name is not added to a tab when another tab with the same path names it: with `/list` and `/list?status=open`,
keeping `status` would make `/list` unreachable.

With the prop, also an empty list, the active tab on its own page links to the whole address, so clicking the tab one is
already on keeps every filter, and no longer resets the page or the sorting. "On its own page" means: the same path, and
none of the tab's own parameters has another value in the address; a missing one is added. From a page below the tab its link leads back to
the tab, with the kept parameters only. The address's `#` part is not known to the component and is not kept. A named parameter that is not in the address is left out.

Names and not a ready query string: the component already reads the address, so the links follow a client navigation
and the app has nothing to build.

## 3. The row is a positioned box
The horizontal row scrolls inside itself but has no `position`, so an absolutely positioned child (the `sr-only` words
in a count badge) is not clipped by it and widens the page's scroll container (reported: 473 px on a 390 px screen).
The vertical list clips its height and has the same fault downwards. Add `relative` to both `tabList`s, in the variants and
in the exported `defaultClassNames`. The content area has it too, but stays: `relative` there would change what an
app's own page content is placed against. An app's `sticky` or `static` still wins, as its classes are merged last.

## Tests first
- `tab-layout-active-tab.test.tsx`: each table row, repeated parameters, encoded values, a `#`, three depths, `/`, trailing
  slashes, `/a` against `/ab`.
- `keepParams`: kept, own parameter wins, absent in the address, repeated, a `#`, disabled tab, no prop;
  the active tab on its own page keeps the whole address, from a page below it does not, nor when its own parameter differs;
  a missing own parameter is added; a name another tab uses is not kept; an empty list; a changed kept parameter does not
  move a row scrolled by hand.
- Both lists have `relative` (jsdom has no layout). In a browser at 390 px: a row of badges with `sr-only` words inside a
  positioned scroll container (one without a position does not show the fault); its `scrollWidth` equals its `clientWidth` after, and not before. Left-to-right and right-to-left.

## Also
`docs/components/tab-layout.md`; changelog lines in the PR body: **Added** `keepParams`; **Changed** which tab is active
when tabs or the address have a query; **Fixed** the row.

## Risk
An app whose tabs have queries may see another tab lit than before; the table is in the PR body and docs. Size: about 110 lines of source
and 190 of tests. The path rule is `matchActiveHref` and `pathOf` of the app shell, not a second one.
