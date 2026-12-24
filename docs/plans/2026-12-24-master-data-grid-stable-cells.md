# MasterDataGrid: keep cells mounted when the app writes its config inline

Status: second version, after a review rejected the first (one key for a whole cell). Waiting for review. Base `703d6a07`, installed `@tanstack/react-table` 8.21.3 and React 19.3.1.

## 1. Goal

The same config in new objects replaces no element of the grid. The focus stays where it is, an open row menu or column menu stays open, and a row's dialog keeps what was typed in it.

1. This holds for inline `rowActions`, `customRenderers` and `columns`, for the new `localization` and texts that a `router.refresh()` brings, and for the new row objects of a reload.
2. A real change (renderer, action, text, locale) still shows at once, also with `memoizeRows`.
3. An app function swapped for one that calls other hooks does not throw, except in the case named under Risks.
4. **A menu or dialog that stays open never acts on another record.**
5. No new prop, type, export or dependency.

## 2. What happens today

`useColumns` rebuilds the columns when one of 14 inputs changes identity. TanStack's `flexRender` renders a function `cell`, `header` or `footer` as a component (`<Comp {...props} />`). A rebuilt column has a new function, so React sees another component type at that place and mounts it again.

Measured with `src/test/master-data-grid-stable-cells.test.tsx`: a grid with every part below, given the same content again with **one** input as a new object. "Replaced" means the DOM element is another one.

| New object | Grid's own parts¹ | Custom column's cell and footer |
|---|---|---|
| `rowActions`, `customRenderers`, `localization`, `t`, `schema`, `dateOptions`, `cellClassName`, `selection.rowLabel`, `expansion`, `columnOrder`, `columnVisibility`, `schemaColumns`, `grouping.groupBy` (each alone) | **All replaced** | Kept: the app's own function, unchanged |
| `columns` | **All replaced** | **Replaced** |

¹ Schema cell, `customRenderers` cell, expander cell, row checkbox, inline action, inline `render` action, inline dialog action, Edit, header menu button, select-all box.

| Case, everything in it given as new objects unless noted | Today |
|---|---|
| Focused inline action; new `rowActions`, `customRenderers`, `localization` or `t` | Element replaced, focus lost |
| Drawer (`Sheet`) opened from a row's link; the list refreshes; the drawer closes | Link replaced, focus not on it |
| Row menu open, focus on an item; new `rowActions` and rows | Menu gone |
| Row dialog open with text typed, from the button and from the menu; new `rowActions` and rows | Dialog gone, text lost |
| Column menu open with filter text typed; new `t` | Menu gone, text lost |
| `memoizeRows`, `windowedRows`, `virtualization`, `responsive` actions | All parts replaced, as in the plain grid |
| Row under a group header | Cell replaced |
| Tree row | Cell replaced. The expand toggle stays: the grid draws it around the cell |

Not a cause, and pinned by other tests: a new `config` object with the same fields, a new `data` array, `getRowId`, `onDataChange` and the `editing` callbacks.

## 3. What the libraries offer

- **TanStack Table**: only `flexRender`. It renders every function as a component and has no option for this. Its column guide says nothing about remounting.
- **React**: a component keeps its state while its type and `key` stay the same at its place; another type resets it, and a `key` resets it on purpose ("Preserving and Resetting State"). `useEffectEvent` gives the newest function, but must not be called while rendering.

So React's own rule is enough. What is missing is a component that stays, and a `key` that changes when it must.

## 4. Options

| | A. One stable component per cell draws the newest function | A1. A, with one key per cell from all app functions in it | **A2. One such component per app function, each with its own key** | B. Read the functions through `configRef`, compare plain data by value | C. Tell apps to memoize |
|---|---|---|---|---|---|
| Parts covered | All | All | All | Only what gets a getter. The app's own `columns[].cell` still remounts | None |
| Memoized rows see a change | Yes: the columns are still rebuilt, so every row's column objects are new | Yes | Yes | **No**: the column objects stay the same. Needs a second signal | Yes |
| Function swapped for one with other hooks | **Throws** "Rendered more hooks" (measured) | Remounts the whole cell | Remounts that function's content only | Would throw, as A (not built) | Remounts |
| A `render` action with a hook goes from hidden to shown, or `inline` becomes `responsive` | **Throws** | **Throws** (measured): the functions are the same, but the cell calls more or fewer of them | Works (measured) | Would throw (not built) | Remounts |
| After `router.refresh()` | Kept | Kept | Kept | Kept if the values are equal; a changed text remounts | Lost: new objects each time |

**Decision: A2.** A and A1 let several app functions share the hooks of one component. A2 gives each its own, so a cell can call any number of them.

### How A2 works

A small internal file has two functions:

- `renderContent(fn, context)` returns `<Content key={sourceKey(fn)} draw={fn} context={context} />`, and `Content` calls `draw(context)`. `Content` is one component for the whole grid, so its type never changes, and the function always comes from the current column. No ref and no write while rendering. Text, `memo`, `forwardRef` and classes still go to `flexRender`.
- `sourceKey(fn)`: an inline renderer is a new function on every render, but has the same source text; a different renderer has another one. The key is a number per source text (`Function.prototype.toString`), from a module-level map with one entry per renderer in the code. A bound function hides its source, so it is told apart by identity and remounts, as today.

Every place where the grid calls an app function gets its own component:

| App function | Where |
|---|---|
| `cell`, `header`, `footer` | `renderContent` for `flexRender`, in four files |
| The cell inside an expander cell | `renderContent` in `use-columns.tsx` |
| Schema cell or custom cell of a merged column | `renderContent` for both branches |
| Inline `render` action | `renderContent` |
| `render` action in the menu | `RenderedAction`, a component around `RenderedMenuItem`, which must see what `render` returned and so cannot take a `Content` |
| `customRenderers[x]` | `key={sourceKey(…)}` on `CellRenderer`, which calls it |
| A dialog action's `children` | The same key, with the action's id, on the two dialog items, which call it |

The internal file needs `"use no memo"`: TanStack's cell context is the same object across renders, so the React Compiler would cache the cell's output.

## 5. A menu or dialog stays with its record

Without `getRowId` a row is known only by its position. Now that a dialog stays open, a refresh with a new row on top would turn an open "Delete Alpha?" into "Delete Zeta?". Today the remount closes it, unless the app keeps its config stable.

**An app with a stable config and no `getRowId` has this fault today** (measured on the base): the open dialog changes from "About Alpha" to "About Zeta", and "Ping" in the menu opened on Alpha runs for Zeta. On the prototype the dialog stays with Alpha, and the menu closes.

| | With `getRowId` | Without `getRowId` |
|---|---|---|
| **Dialog open**, a row arrives above | Stays with its record, which moved | Stays with the row it was opened for, until it is closed |
| Dialog open, its record changes | Shows the new data | Shows the data it was opened with |
| Dialog open, its record leaves the page | Closes | Stays and still names the old record; the app's action gets that record. If the position is gone too (a shorter list), it closes |
| **Menu open**, rows are new objects | Stays, and acts on its record | **Closes**, and the focus goes to the menu's button |
| Menu open, record leaves the page | Closes | Closes |
| **Inline `render` action** (a confirm it opened) | Stays | Mounted again, so what it opened closes |
| Only the config is new, the rows are the same objects | Stays | Stays |

- **Why the dialog holds its row:** it covers the page and names its record, and it may hold typed text. The held row is also used while it closes: a second click during the closing animation must not reach another record.
- **Why the menu closes:** it hangs beside a row that may show another record now. If it held its row, a user who looks at the row beside it would delete the wrong one; if it followed, a user who looks at the item would. Nothing is lost by closing it. It closes in the same render, so an item for another record is never drawn. If a dialog was opened from the menu, both stay until the dialog closes.
- **Why the inline `render` action is included:** a confirm inside it has the same fault, and its state belongs to the app, so the grid can only mount it again.
- Without `getRowId` the grid cannot tell a reload of the same records from other records. So these rules apply to every new row object, and the docs recommend `getRowId`.
- After a dialog closes without `getRowId`, the focus returns to the button at that position, which can be another record's.

### `preventClose`

A dialog action copies `preventClose` into state when it mounts, so a new value reached it only because the cell was mounted again. It is now read when the dialog opens. A new value during an open dialog is ignored: there only its content decides, with `setPreventClose`.

## 6. Changes

Measured on the prototype:

| | Lines |
|---|---|
| Own code, new | **130** (101 without comments): the internal file 57; `RenderedAction`, `useOpenForRow` and `RowActionsMenu` 73 |
| Changed lines in the six existing files, besides those | **92 added, 66 removed**, many of them the row menu's markup, which moves and is indented again |

About 60 of the 130 lines are for section 5.

| File | Change |
|---|---|
| `components/table/column-content.internal.tsx` (new) | `renderContent`, `sourceKey`, `identityKey`, `Content`. `.internal`, so it is no subpath export |
| `components/table/grid-row.tsx`, `table-body-renderer.tsx`, `grid-header.tsx`, `grid-footer.tsx` | `renderContent` for `flexRender`. `windowed-body` and `virtual-body` draw through `grid-row` |
| `utils/column-generator.tsx` | The key on `CellRenderer`, both branches of the merged cell |
| `hooks/use-columns.tsx` | The expander and action cells; `RenderedAction`; `useOpenForRow` and `RowActionsMenu` for section 5; `preventClose`. `useColumns` keeps its dependencies |
| `src/test/master-data-grid-no-memo.test.ts` | Also requires the directive in the new file, which takes no `Table` or `Row` prop |

Texts that say something else today:

| Where | Now says | Has to say |
|---|---|---|
| `types.ts:364` (`selection.rowLabel`) | A new function remounts every cell | It only draws the rows again; keep it stable for `memoizeRows` |
| `use-columns.tsx:605`, `use-editing.ts:58` and `:64` | A rebuild remounts every cell under the focus | A rebuild draws every row again, also memoized ones |
| `docs/components/master-data-grid.md`, `selection.rowLabel` and "Memoized rows" | As in `types.ts` | The same |
| The same file, `render` notes | "A new `rowActions` array rebuilds the columns and closes an open menu, with any dialog in it" | It stays open. Section 5 in short, with `getRowId`; return a component instead of calling hooks in a renderer or `render`; call `close()` |

## 7. Tests

`master-data-grid-stable-cells.test.tsx` has 56 cases. **46 fail on the base, all 56 pass on the prototype.** New in this version: the drawer from a row's link with the real `Sheet`, new row objects, `responsive`, a `render` action, and section 5 with and without `getRowId`.

Ten pass on the base, because everything is mounted again there. They guard the fix:

| Guard | Fails on the prototype when |
|---|---|
| A `cell`, a custom renderer, an action's `render` and dialog content swapped for ones with other hooks (3) | The keys are left out |
| A `render` action with a hook is hidden, shown, hidden; `inline` becomes `responsive` (2) | One key per cell (A1) |
| **A new renderer, action, text and locale show at once, with and without `memoizeRows`** (2) | `Content` keeps the first function it got |
| An inline `render` action's confirm closes for another record, without `getRowId` (1) | The rules of section 5 are left out |
| A dialog closes when its record leaves, with `getRowId` (2) | Not tried: React unmounts the row |

The prototype also passes `tsc`, `eslint` and the grid, row-action and feedback-list suites: 40 files, 915 tests.

Before the PR: the checks in `AGENTS.md`, and the reported case in a browser: open a drawer from a row's link in `FeedbackList`, let the list refresh, close the drawer; the focus returns to the link. Also the menu and the dialog of section 5, light and dark.

## 8. Risks

1. **Same source, other hooks.** `const makeCell = (useText) => () => <b>{useText()}</b>`: swapping `makeCell(useOne)` for `makeCell(useTwo)` in the same column throws "Rendered more hooks" (measured on the prototype). Today it remounts. After minifying, two short wrappers such as `(e) => n(e)` can also have the same text; this matters only if what they call uses hooks directly. Returning a component (`() => <Status />`) is always safe. **Accepted for this plan; the owner has to confirm it.**
2. **State now survives.** A renderer that copies `value` into `useState` was reset by accident and now keeps the old value.
3. **State an app's own cell keeps without `getRowId`** (a dialog opened inside `columns[].cell` or a custom renderer) stays at the position and can meet another record. An app with a stable config has this today. The grid cannot hold a row for it without dropping the focus on every reload, so the docs say: pass `getRowId`.
4. State from hooks in a `render` action in the menu lasts only while the menu is open, as today.
5. A custom renderer gets `value` from `CellRenderer`'s own state (`localValue`), which follows in an effect. So after new data it sees the new `row` with the old `value` for one commit. An app with a stable config has this today; an inline one was spared by the remount.
6. An error shown in an open editor keeps its old language until the next keystroke.
7. Rows render as often as before. The added cost is one `toString` and one lookup per app function per cell. For 30 inline renderers of about 1 KB each that is 0.03 ms (Node, on its own; not measured in a grid).

## 9. What a consumer notices

For the changelog:

- **Changed**: `MasterDataGrid` keeps its cells and headers mounted when `rowActions`, `customRenderers`, `columns`, `localization`, `t` or another column option is a new object. **An open row menu or row dialog now stays open when the list refreshes. Call `close()` in a dialog action's `children` when its work is done.** Pass `getRowId`: without it a refresh closes an open row menu, and a dialog keeps the row it was opened for and does not show its new data.
- **Changed**: a renderer (`cell`, `header`, `footer`, `customRenderers`, a row action's `render`) should return a component instead of calling hooks itself. One that calls hooks is mounted again only when its source differs, and one that copies `value` into state must update it when `value` changes.
- **Changed**: a dialog action's `preventClose` is read when the dialog opens.
- **Fixed**: the focus, an open menu and typed text in a row's dialog or a column's filter are no longer lost when the app writes its config inline or refreshes a server page.
- **Fixed**: without `getRowId`, an open row menu or dialog no longer moves to another record when a refresh changes the rows.

## 10. Out of scope

- `TanstackTable` (`tanstack-table-plain-table.tsx`) also uses `flexRender`. Not measured.
- `expansion.renderContent`, `renderGroupLabel` and `groupFallbackRenderer`: called as plain functions already, so a new identity does not remount them.
- Turning `memoizeRows` on or off at runtime still mounts every row again.

These go in their own PRs. Each has another cause and needs its own decision, and none needs this fix first:

| Item | Cause |
|---|---|
| Focus lost when a paging button becomes disabled | `pagination.tsx` sets `disabled` on the button that has the focus. It stays mounted |
| Escape in the Add filter list leaves the focus on `body` | `server-filter-bar.tsx` always cancels the focus return |
| A keyboard way to expand a row | A new behaviour: the expander is a `div` with only `onClick`. It touches the same lines in `use-columns.tsx`, so do it after this PR |

## 11. To confirm by the owner

1. Risk 1.
2. The first changelog line (menus and dialogs stay open) in a minor release.
