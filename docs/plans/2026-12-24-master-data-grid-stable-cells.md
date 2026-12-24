# MasterDataGrid: keep cells mounted when the app writes its config inline

Status: draft, waiting for review. Base `190dd3a9`, installed `@tanstack/react-table` 8.21.3 and React 19.3.1.

## 1. Goal

The same config in new objects replaces no element of the grid. The focus stays where it is, an open row menu or column menu stays open, and a row's dialog keeps what was typed in it.

1. This holds for inline `rowActions`, `customRenderers` and `columns`, and for the new `localization` and texts that a `router.refresh()` brings.
2. A real change (renderer, action, text, locale) still shows at once, also with `memoizeRows`.
3. A renderer swapped for one that calls other hooks does not throw, except in the case named under Risks.
4. No new prop, type, export or dependency.

## 2. What happens today

`useColumns` rebuilds the columns when one of 14 inputs changes identity. TanStack's `flexRender` renders a function `cell`, `header` or `footer` as a component (`<Comp {...props} />`). A rebuilt column has a new function, so React sees another component type at that place and mounts it again.

Measured with `src/test/master-data-grid-stable-cells.test.tsx`: a grid with every part below, given the same content again with **one** input as a new object. "Replaced" means the DOM element is another one.

| New object | Grid's own parts¹ | Custom column's cell and footer |
|---|---|---|
| `rowActions`, `customRenderers`, `localization`, `t`, `schema`, `dateOptions`, `cellClassName`, `selection.rowLabel`, `expansion`, `columnOrder`, `columnVisibility`, `schemaColumns`, `grouping.groupBy` (each alone) | **All replaced** | Kept: the app's own function, unchanged |
| `columns` | **All replaced** | **Replaced** |

¹ Schema cell, `customRenderers` cell, expander cell, row checkbox, inline action, inline dialog action, Edit, header menu button, select-all box.

| Case, everything in it given as new objects unless noted | Today |
|---|---|
| Focused inline action; new `rowActions`, `customRenderers`, `localization` or `t` | Element replaced, focus lost |
| Row menu open, focus on an item; new `rowActions` | Menu gone |
| Row dialog open with text typed, from the button and from the menu; new `rowActions` | Dialog gone, text lost |
| Column menu open with filter text typed; new `t` | Menu gone, text lost |
| `memoizeRows`, `windowedRows`, `virtualization` | All parts replaced, as in the plain grid |
| Row under a group header | Cell replaced |
| Tree row | Cell replaced. The expand toggle stays: the grid draws it around the cell |

Not a cause, and pinned by other tests: a new `config` object with the same fields, a new `data` array, `getRowId`, `onDataChange` and the `editing` callbacks.

## 3. What the libraries offer

- **TanStack Table**: only `flexRender`. It renders every function as a component and has no option for this. Its column guide says nothing about remounting.
- **React**: a component keeps its state while its type and `key` stay the same at its place; another type resets it, and a `key` resets it on purpose ("Preserving and Resetting State"). `useEffectEvent` gives the newest function, but must not be called while rendering.

So React's own rule is enough. What is missing is a component that stays, and a `key` that changes when it must.

## 4. Options

| | A. One stable component draws the newest function | A+. A, with a key from the renderer's source | B. Read the functions through `configRef`, compare plain data by value | C. Tell apps to memoize |
|---|---|---|---|---|
| Parts covered | All, for all 14 inputs | All, for all 14 inputs | Only what gets a getter. The app's own `columns[].cell` still remounts | None |
| Memoized rows see a change | Yes: the columns are still rebuilt, so every row's column objects are new | Yes, same | **No**: the columns stay the same objects, so a new action is not shown until something else changes. Needs a second signal | Yes |
| Renderer swapped for one with other hooks | **Throws** "Rendered more hooks" (measured, 3 tests) | Remounts, as today, with one exception (Risks) | Would throw for `customRenderers` and actions, for the same reason (not built) | Remounts |
| After `router.refresh()` | Kept | Kept | Kept if the values are equal; a changed text remounts | Lost: new objects each time, the app would have to compare them |
| Own code | About 25 lines | About 105 lines (prototype: 73 new with comments, 50 without; 31 changed) | Not built or counted: a getter per function, and a comparison per plain input | None; docs already say it |

**Recommendation: A+.** B has to be repeated for every new option, and works against `memoizeRows`. C is what we have, and it fails for server pages.

### How A+ works

1. `renderColumnContent(def, context)` replaces `flexRender` in the grid's four files. It returns `<Content key={…} draw={def} context={context} />`, and `Content` calls `draw(context)`. `Content` is one component for the whole grid, so its type never changes, and the function always comes from the current column. No ref and no write while rendering.
2. Anything that is not a plain function (text, `memo`, `forwardRef`, a class) still goes to `flexRender`.
3. **The key.** An inline renderer is a new function on every render but has the same source text; a different renderer has another one. The key is a number per source text (`Function.prototype.toString`), from a module-level map with one entry per renderer in the code. A bound function hides its source, so each one counts as different and remounts, as today.
4. Some app functions are called inside the grid's own cell: `customRenderers[x]`, the custom cell of a column that is also in the schema, a row action's `render` and a dialog action's `children`. `drawsWith(cell, [functions])` records them, so their sources are in the key too.
5. The file needs `"use no memo"`. TanStack's cell context is the same object across renders, so the React Compiler would cache the cell's output.

Rejected for the hooks problem, by reasoning and not by a trial: an error boundary that mounts again after the throw. It logs an error, and it misses two renderers with the same number of hooks in another order, where React hands one hook's state to the other.

### One behaviour that depended on the remount

A dialog action copies `preventClose` into state when it mounts, so a new value reached it only because the cell was mounted again. It has to be read when the dialog opens (two places in `use-columns.tsx`). A test covers it.

## 5. Changes

| File | Change |
|---|---|
| `components/table/column-content.internal.tsx` (new) | `renderColumnContent`, `drawsWith`, `Content`. `.internal`, so it is no subpath export |
| `components/table/grid-row.tsx`, `table-body-renderer.tsx`, `grid-header.tsx`, `grid-footer.tsx` | `renderColumnContent` for `flexRender`. `windowed-body` and `virtual-body` draw through `grid-row` |
| `utils/column-generator.tsx` | `drawsWith` for the custom renderer and the merged cell |
| `hooks/use-columns.tsx` | `drawsWith` for the expander and action cells; `preventClose` when the dialog opens |
| `src/test/master-data-grid-stable-cells.test.tsx` | In this commit, see below |
| `src/test/master-data-grid-no-memo.test.ts` | Also requires the directive in the new file, which takes no `Table` or `Row` prop |
| `src/test/feedback-list.test.tsx` | A row's link stays the same element after the list gets new rows, texts and locale |
| `docs/components/master-data-grid.md` | "Memoized rows", `selection.rowLabel` and the last point of the `render` notes say that a new object remounts the cells. They should say that it only re-renders them, and how a swapped renderer is recognised |

`useColumns` and its dependencies stay as they are.

## 6. Tests

`master-data-grid-stable-cells.test.tsx` has 33 cases. **27 fail on the base**: one per input (14), three row modes, group and tree rows, focus (4), the open menu, dialogs (2) and column menu.

Six pass on the base and guard the fix. Each was seen to fail on a wrong version of the prototype:

| Guard | Fails when |
|---|---|
| A `cell`, a custom renderer, and an action's `render` and dialog content swapped for ones with other hooks (3) | The key is left out (option A) |
| A new `preventClose` holds when the dialog opens next | The dialog still reads it on mount |
| **A new renderer, action, text and locale show at once, with and without `memoizeRows`** (2) | The component keeps the first function it got |

All 33 pass on the prototype, which also passes `tsc`. The other grid, row-action and feedback-list suites passed on it too; two files needed a second run, one after a locked file and one after a failed date-cell test on a loaded machine.

Before the PR: the checks in `AGENTS.md`, and the reported case in a browser. That is: open a drawer from a row's link, let the list refresh, close the drawer; the focus returns to the link. Light and dark.

## 7. Risks

1. **Same source, other hooks.** `const makeCell = (useText) => () => <b>{useText()}</b>`: swapping `makeCell(useOne)` for `makeCell(useTwo)` in the same column throws "Rendered more hooks" (measured). Today it remounts. After minifying, two short wrappers such as `(e) => n(e)` can also have the same text; this matters only if what they call uses hooks directly. Returning a component (`() => <Status />`) is always safe, and the docs will say so.
2. **State now survives.** A renderer that copies `value` into `useState` was reset by accident and now keeps the old value. It must follow `value`, as it already must in an app that memoizes.
3. **A dialog or menu that closed only because of the refresh stays open.** An action's content must call `close()`. This is the change an app is most likely to notice.
4. An error shown in an open editor keeps its old language until the next keystroke.
5. Rows render as often as before. The added cost is one lookup per cell, and one `toString` per new function.

## 8. What a consumer notices

For the changelog:

- **Changed**: `MasterDataGrid` keeps its cells and headers mounted when `rowActions`, `customRenderers`, `columns`, `localization`, `t` or another column option is a new object. An open row menu or dialog no longer closes by itself when the list refreshes: call `close()` in a dialog action's `children` when it is done. A renderer that keeps its own copy of `value` in state must update it when `value` changes.
- **Changed**: a cell renderer that calls hooks is mounted again only when its source differs. If you make renderers with a factory that takes a hook, return a component instead.
- **Fixed**: the focus, an open menu and typed text in a row's dialog or a column's filter are no longer lost when the app writes its config inline or refreshes a server page.

## 9. Out of scope

- `TanstackTable` (`tanstack-table-plain-table.tsx`) also uses `flexRender`. Not measured.
- `expansion.renderContent`, `renderGroupLabel` and `groupFallbackRenderer`: called as plain functions already, so a new identity does not remount them.
- Turning `memoizeRows` on or off at runtime still mounts every row again.

These go in their own PRs. Each has another cause and needs its own decision, and none needs this fix first:

| Item | Cause |
|---|---|
| Focus lost when a paging button becomes disabled | `pagination.tsx` sets `disabled` on the button that has the focus. It stays mounted |
| Escape in the Add filter list leaves the focus on `body` | `server-filter-bar.tsx` always cancels the focus return |
| A keyboard way to expand a row | A new behaviour: the expander is a `div` with only `onClick`. It touches the same lines in `use-columns.tsx`, so do it after this PR |

## 10. To decide

1. Is risk 1 acceptable, or should a renderer that is a different function always remount unless the app opts in? The second is fully safe, but then an inline `columns[].cell` or `customRenderers` keeps losing the focus.
2. Is the first changelog line (dialogs stay open) fine for a minor release?
