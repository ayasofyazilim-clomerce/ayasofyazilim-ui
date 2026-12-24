# MasterDataGrid: keep cells mounted when the app writes its config inline

Status: fourth version. The review approved the design; the plan now limits it for grids without `getRowId`, so that no new way to reach another record appears, and lists every change in behaviour. Waiting for review. Base `703d6a07`, installed `@tanstack/react-table` 8.21.3 and React 19.3.1.

## 1. Goal

The same config in new objects should not replace the grid's elements, so the focus, open menus and typed text survive a refresh. How far that can go depends on `getRowId`. Without it a row is only a position, and a refresh can put another record there. Most apps we looked at do not pass it.

| After a refresh | With `getRowId` | Without |
|---|---|---|
| Headers, their open menu, footers, plain cells, row checkbox, menu button, inline dialog button | Kept | Kept |
| Buttons that act at once: inline `onClick` actions, and Edit, Save and Cancel of a row | Kept | **As today**: mounted again with every rebuild, so they lose the focus |
| An open dialog of `rowActions` | Kept, follows its record | Kept, stays with the row it was opened for |
| An open menu of `rowActions` | Kept, follows its record | Kept if only the config is new. **Closes on new row objects** |
| Inline `render` action | Kept | Kept if only the config is new. **Mounted again on new row objects** |
| The app's own `columns[].cell` and `customRenderers`, and editors: focus, open confirm, open list | Kept | **As today**: mounted again when their function is rebuilt |
| Drawer opened from a link in an own cell: the focus returns to the link | Yes | Only if the app keeps that function stable, as today |

Bold cells in the last column are where the goal is not reached, on purpose.

1. A real change (renderer, action, text, locale) still shows at once, also with `memoizeRows`.
2. An app function swapped for one that calls other hooks does not throw, except in the case named under Risks.
3. No new way to reach another record. What was opened or focused for one record does not act on another after a refresh. The exception is a config that stays the same, without `getRowId`: there own cells, editors and the buttons that act at once stay at their position, as today (risk 3).
4. No new prop, type, export or dependency.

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
- `sourceKey(fn)`: an inline renderer is a new function on every render, but has the same source text; a different renderer has another one. The key is a number per source text (`Function.prototype.toString`), from a module-level map with one entry per renderer in the code. A bound function hides its source, so it is told apart by identity and remounts, as today. The key is kept per function in a `WeakMap`: for 100 rows and 30 renderers of 1 KB that is 0.3 ms per render instead of 1.9 (Node, on its own).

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
| Dialog open, the row now at that position hides the action | Not possible, the row is the same record | Opened from an inline button: closes. Opened from the menu: stays |
| **Menu open**, rows are new objects | Stays, and acts on its record | **Closes**, and the focus goes to the menu's button |
| Menu open, record leaves the page | Closes | Closes |
| **Inline `render` action** (a confirm it opened) | Stays | Mounted again, so what it opened closes |
| Only the config is new, the rows are the same objects | Stays | Stays |

- **Why the dialog holds its row:** it covers the page and names its record, and it may hold typed text. The held row is also used while it closes: a second click during the closing animation must not reach another record.
- **Why the menu closes:** it hangs beside a row that may show another record now. If it held its row, a user who looks at the row beside it would delete the wrong one; if it followed, a user who looks at the item would. Nothing is lost by closing it. It closes in the same render, so an item for another record is never drawn. If a dialog was opened from the menu, both stay until the dialog closes.
- **Why the inline `render` action is included:** a confirm inside it has the same fault, and its state belongs to the app, so the grid can only mount it again.
- Without `getRowId` the grid cannot tell a reload of the same records from other records. So these rules apply to every new row object, and the docs recommend `getRowId`.
- After a dialog closes without `getRowId`, the focus returns to the button at that position, which can be another record's.

### The app's own cells

What an app opens inside its own `columns[].cell` or custom renderer is the app's state, so the grid cannot hold a row for it. The previous version kept these cells mounted everywhere: with an inline cell and no `getRowId`, an open "Sure about Alpha?" became "Sure about Zeta?" after a refresh. On the base it closes.

So without `getRowId` such a cell mounts again exactly when it does today. In `use-columns.tsx`, its function is wrapped in one that calls TanStack's `flexRender`, and that tells functions apart by identity:

- A plain `columns[].cell` mounts again when its function is a new one.
- A custom renderer, a merged cell in a grid with editing and an own cell in an expander column mount again with every rebuild, also for a new `t` alone, because the grid's function around them is new.
- **Editors count too.** An open list of an enum editor would otherwise write its choice into another record. In a grid with editing, all schema cells mount again as today.

This takes 14 lines and one new dependency (whether there is a `getRowId`). 35 tests compare five kinds of cells: inline or the same function, new texts or rows only, with and without `getRowId`. **All 15 cases without `getRowId` pass on the base too, so nothing changes there.**

### Controls that act at once

A kept button also keeps the focus, and without `getRowId` the next key press then acts on the record that took its place. Measured on the previous prototype with inline `rowActions`: focus "Ping" of Alpha, a refresh puts Zeta on top, press Enter, and "Ping" ran for Zeta. On the base nothing happens, because the focus was lost. So without `getRowId`, a control that changes something at once mounts again with every rebuild, as today:

| Control, without `getRowId` | Result | How |
|---|---|---|
| Inline `onClick` action | As today | A `key` that is new with every build |
| Save and Cancel of a row being edited (and Edit, the same component) | As today. Kept, Save would write Alpha's changes to Zeta | The same `key` |
| Boolean switch or checkbox of a cell, and every other editor | As today | The rule for own cells and editors, above |
| `onClick` action in the row menu | Safe | New row objects close the menu before the item can be used |
| Inline `render` action | Safe | New row objects mount it again |
| Inline dialog button, menu button | Kept | They only open something, which then names or belongs to the row the user sees |
| Row checkbox | Kept | Nothing is changed or sent: the tick is visible and one key takes it back. Without `getRowId` the selection is by position anyway, also today |
| Link in a plain cell (a `uri` column) | Kept | It opens a page and changes nothing. A link in an own cell follows the rule for own cells |

With a config that stays the same nothing is rebuilt, so all of these keep the focus and can act on the other record, today and after this change.

### What apps with stable `rowActions` lose

Without `getRowId`, these work today when `rowActions` keeps its identity and the row objects are new, and stop working:

- A focused inline `render` button loses the focus.
- An open row menu closes, with any confirm that a `render` action opened in it.

This also happens on every render of the parent if the app builds its rows inline (`rows.map(…)`). In return the menu and the confirm cannot reach another record, which they can today. `getRowId` gives both back.

### An id from the index

`getRowId: (row, index) => String(index)` is the same as no id, but the grid takes it as a promise: menus, dialogs and own cells then follow the position. The docs say so. Our `FeedbackList` falls back to the index only for an item without an id. That is fine: such a row has no link, and no cell of the list opens or keeps anything.

### `preventClose`

A dialog action copies `preventClose` into state when it mounts, so a new value reached it only because the cell was mounted again. It is now read when the dialog opens. A new value during an open dialog is ignored: there only its content decides, with `setPreventClose`.

## 6. Changes

Measured on the prototype:

| | Lines |
|---|---|
| Own code, new | **153** (116 without comments): the internal file 62; `RenderedAction`, `useOpenForRow` and `RowActionsMenu` 73; the rule for own cells 14; the key for buttons that act at once 4 |
| Changed lines in the six existing files, besides those | **99 added, 70 removed**, many of them the row menu's markup, which moves and is indented again |

About 80 of the 153 lines are for section 5.

| File | Change |
|---|---|
| `components/table/column-content.internal.tsx` (new) | `renderContent`, `sourceKey`, `identityKey`, `Content`. `.internal`, so it is no subpath export |
| `components/table/grid-row.tsx`, `table-body-renderer.tsx`, `grid-header.tsx`, `grid-footer.tsx` | `renderContent` for `flexRender`. `windowed-body` and `virtual-body` draw through `grid-row` |
| `utils/column-generator.tsx` | The key on `CellRenderer`, both branches of the merged cell |
| `hooks/use-columns.tsx` | The expander and action cells; `RenderedAction`; `useOpenForRow`, `RowActionsMenu` and the rule for own cells for section 5; `preventClose` |
| `src/test/master-data-grid-no-memo.test.ts` | Also requires the directive in the new file, which takes no `Table` or `Row` prop |

Texts that say something else today:

| Where | Now says | Has to say |
|---|---|---|
| `types.ts:364` (`selection.rowLabel`) | A new function remounts every cell | It only draws the rows again; keep it stable for `memoizeRows` |
| `use-columns.tsx:605`, `use-editing.ts:58` and `:64` | A rebuild remounts every cell under the focus | A rebuild draws every row again, also memoized ones |
| `docs/components/master-data-grid.md`, `selection.rowLabel` and "Memoized rows" | As in `types.ts` | The same |
| The same file, `render` notes | "A new `rowActions` array rebuilds the columns and closes an open menu, with any dialog in it" | It stays open. Section 5 in short: what `getRowId` changes, that an id from the index is the same as no id, and that with a stable config and no id an own cell, an editor or a focused button can meet another record; return a component instead of calling hooks in a renderer or `render`; call `close()` |

## 7. Tests

`master-data-grid-stable-cells.test.tsx` has 109 cases. **68 fail on the base, all 109 pass on the prototype.** New in this version: a key press on an inline action, Save, Cancel and a cell's switch after a row arrived on top, with and without `getRowId`. The second click while a dialog closes is tested by giving the closing animation a name, so that Radix keeps the content.

41 pass on the base. They guard the fix:

| Guard | Fails on the prototype when |
|---|---|
| A `cell`, a custom renderer, an action's `render` and dialog content swapped for ones with other hooks (3) | The keys are left out |
| A `render` action with a hook is hidden, shown, hidden; `inline` becomes `responsive` (2) | One key per cell (A1) |
| **A new renderer, action, text and locale show at once, with and without `memoizeRows`** (2) | `Content` keeps the first function it got |
| Own cells and an editor's list without `getRowId` do as on the base (16) | The rule for own cells is left out; 14 of them fail |
| An inline `render` action's confirm closes for another record, without `getRowId` (1) | The rules for `rowActions` are left out |
| A key press on an inline action, Save, Cancel or a switch, without `getRowId` (4) | The key, or for the switch the rule for own cells, is left out (tried for the first three) |
| The same inline action when the config stays the same (2): acts on its record with `getRowId`, on the position without | Not tried |
| Cases that already work today and must go on: own cells with `getRowId` (7), stable `rowActions` with `getRowId` (1), a dialog closes when its record leaves, with `getRowId` (2), or when the new row hides its inline action (1) | Not tried |

The second click also fails when the closing dialog does not hold its row (inline). From the menu, the content is gone at once.

The prototype also passes `tsc`, `eslint` and the grid, row-action and feedback-list suites: 40 files, 968 tests.

Before the PR: the checks in `AGENTS.md`, and the reported case in a browser: open a drawer from a row's link in `FeedbackList`, let the list refresh, close the drawer; the focus returns to the link. Also the menu and the dialog of section 5, and a double click on a dialog's button, light and dark.

## 8. Risks

1. **Same source, other hooks.** `const makeCell = (useText) => () => <b>{useText()}</b>`: swapping `makeCell(useOne)` for `makeCell(useTwo)` in the same column throws "Rendered more hooks" (measured on the prototype). Today it remounts. After minifying, two short wrappers such as `(e) => n(e)` can also have the same text; this matters only if what they call uses hooks directly. Returning a component (`() => <Status />`) is always safe. **Accepted for this plan; the owner has to confirm it.**
2. **State now survives.** A renderer that copies `value` into `useState` was reset by accident and now keeps the old value.
3. **A config that stays the same, without `getRowId`.** An own cell keeps what it opened, and "Sure about Alpha?" becomes "Sure about Zeta?" when a row arrives on top. A focused inline action, Save or editor keeps the focus, and the next key press acts on Zeta. This is so today and does not change. The docs say: pass `getRowId`.
4. State from hooks in a `render` action in the menu lasts only while the menu is open, as today.
5. A custom renderer gets `value` from `CellRenderer`'s own state (`localValue`), which follows in an effect. So after new data it sees the new `row` with the old `value` for one commit. An app with a stable config has this today; an inline one was spared by the remount.
6. An error shown in an open editor keeps its old language until the next keystroke.
7. Rows render as often as before. The added cost is one lookup per app function per cell (section 4).

## 9. What a consumer notices

For the changelog:

- **Changed**: `MasterDataGrid` keeps its cells and headers mounted when `rowActions`, `customRenderers`, `columns`, `localization`, `t` or another column option is a new object with the same content. **An open row menu or row dialog now stays open when the list refreshes: call `close()` in a dialog action's `children` when its work is done.** For the full effect pass a `getRowId` that returns the record's own id, not its index. Without it, `columns[].cell`, `customRenderers`, editors, inline `onClick` actions and a row's Edit, Save and Cancel mount again as before.
- **Changed**: without `getRowId`, new row objects close an open row menu, with any confirm that a `render` action opened in it, and mount an inline `render` action again, so it loses the focus. **This also applies if your `rowActions` are stable, and happens on every render if you build the rows inline.** A dialog of `rowActions` stays with the row it was opened for and does not show its new data.
- **Changed**: a renderer (`cell`, `header`, `footer`, `customRenderers`, a row action's `render`) should return a component instead of calling hooks itself. One that calls hooks is mounted again only when its source differs, and one that copies `value` into state must update it when `value` changes.
- **Changed**: a dialog action's `preventClose` is read when the dialog opens.
- **Fixed**: the focus, an open menu and typed text in a row's dialog or a column's filter are no longer lost when the app writes its config inline or refreshes a server page. For the focus on an inline action, and in your own cells and editors, this needs `getRowId`.
- **Fixed**: without `getRowId`, an open menu or dialog of `rowActions` no longer moves to another record when a refresh changes the rows.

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

1. Without `getRowId`, apps with stable `rowActions` lose the focus of an inline `render` button and their open row menu on new row objects (section 5).
2. Same source with other hooks throws (risk 1).
3. Menus and dialogs stay open, in a minor release (first changelog line).
