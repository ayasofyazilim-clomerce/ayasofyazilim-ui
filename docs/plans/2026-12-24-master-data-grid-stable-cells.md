# MasterDataGrid: keep cells mounted when the app writes its config inline

Status: approved by the owner, with its own code and all five points of section 10. Base `703d6a07`, installed `@tanstack/react-table` 8.21.3 and React 19.3.1.

## 1. The rule

> **With `getRowId`, the same config in new objects replaces no element of the grid. Without it, everything in a data row behaves exactly as today. Headers and footers belong to no record and are kept in both cases.**

| After a refresh | With `getRowId` | Without |
|---|---|---|
| Rows: focus, open menu, open dialog and what was typed in it, own cells, editors | Kept, and they follow their record | As today |
| Headers and footers: focus, open column menu, filter text | Kept | Kept |

**One exception, in both cases:** state from hooks that a row action's `render` calls directly is lost when the row menu closes. Today it survives, because the hooks belong to the cell; now they belong to the menu item.

Why the rows need `getRowId`: without it a row is only a position, and a refresh can put another record there. A focused button or an open dialog that stays would then act on that record.

`getRowId` must return the record's own id. **An id built from the index is taken at its word**: the grid then takes the position for the record, and for such an app this change is a new way to act on another record.

Also:

1. A real change (renderer, action, text, locale) still shows at once, also with `memoizeRows`.
2. An app function swapped for one that calls other hooks does not throw, except in the case named under Risks.
3. No new prop, type, export or dependency.

## 2. What happens today

`useColumns` rebuilds the columns when one of 14 inputs changes identity. TanStack's `flexRender` renders a function `cell`, `header` or `footer` as a component. A rebuilt column has a new function, so React sees another component type at that place and mounts it again.

Measured: a grid with every part, given the same content again with **one** input as a new object.

| New object | Grid's own parts¹ | Custom column's cell and footer |
|---|---|---|
| `rowActions`, `customRenderers`, `localization`, `t`, `schema`, `dateOptions`, `cellClassName`, `selection.rowLabel`, `expansion`, `columnOrder`, `columnVisibility`, `schemaColumns`, `grouping.groupBy` (each alone) | **All replaced** | Kept: the app's own function, unchanged |
| `columns` | **All replaced** | **Replaced** |

¹ Schema cell, `customRenderers` cell, expander cell, row checkbox, inline `onClick`, `render` and dialog actions, Edit, header menu button, select-all box.

So the focus is lost, an open row menu, row dialog (with its text) or column menu is gone, and a drawer opened from a row's link does not give the focus back. It is the same with `memoizeRows`, `windowedRows`, `virtualization`, `responsive` actions, and in tree and grouped rows. Only a tree row's toggle stays: the grid draws it around the cell.

## 3. Options

TanStack Table has only `flexRender`, with no option for this. React keeps a component while its type and `key` stay the same at its place. So what is missing is a component that stays, and a `key` that changes when it must.

| Option | Verdict |
|---|---|
| A. One stable component per cell draws the newest function | Throws "Rendered more hooks" when an app function is swapped for one with other hooks (measured) |
| A1. The same, with one key per cell from all app functions in it | Throws when a `render` action with a hook is hidden or shown, or `inline` becomes `responsive` (measured) |
| **A2. One such component per app function, with its own key** | **Chosen, for grids with `getRowId`** |
| B. Read the functions through `configRef`, compare plain data | Memoized rows would not see a change; the app's own `columns[].cell` still remounts |
| C. Tell apps to memoize | What we have. After `router.refresh()` the objects are always new |

### Without `getRowId`: why no exceptions

Earlier versions also kept parts of the rows without `getRowId`, with a rule for each part that could reach another record. Every review found one more: the open dialog, a confirm in an own cell, an editor's open list, the focused action, Save, and last the dialog and menu buttons, where Enter twice deleted another record under a title that names nobody ("Delete this item?"). Each rule was small, but nobody could say that the list was complete. "As today" can be tested against today.

## 4. How it works

**A small internal file** with two functions:

- `renderContent(fn, context)` returns `<Content key={sourceKey(fn)} draw={fn} context={context} />`, and `Content` calls `draw(context)`. `Content` is one component for the whole grid, so its type never changes, and the function always comes from the current column. Text, `memo`, `forwardRef` and classes still go to `flexRender`.
- `sourceKey(fn)`: an inline renderer is a new function on every render, but has the same source text; a different renderer has another one. The key is a number per source text (`Function.prototype.toString`), kept per function in one `WeakMap`. A bound function hides its source, so it is told apart by identity.

The file needs `"use no memo"`: TanStack's cell context is the same object across renders, so the React Compiler would cache the cell's output.

**Every app function gets its own component:** `cell`, `header` and `footer`, the cell inside an expander cell, both branches of a merged cell and an inline `render` action through `renderContent`; a `render` action in the menu through `RenderedMenuItem`, which now calls it; `customRenderers[x]` and a dialog action's `children` by a key on the grid's component that calls them.

**Without `getRowId`** one step at the end of `useColumns` wraps the cell of every column, the grid's own ones too, in a function that calls TanStack's `flexRender`. A column without a `cell` stays as it is: with the key left out, TanStack's own default cell would show a value that is hidden today. `flexRender` tells functions apart by identity, so each cell mounts again for the same causes as today. Nothing inside the cells asks for `getRowId`.

**`preventClose`:** a dialog action copies it into state when it mounts, so a new value reached it only because the cell was mounted again. It is now part of the dialog's key (`action.preventClose ?? false`, so leaving it out and `false` are the same), so it behaves as today: a new value mounts the dialog again, which closes an open one, and `setPreventClose` from the content lasts until then. Reading it when the dialog opens was tried and dropped: a dialog whose content allowed closing would be locked again the next time, which it is not today.

**With `getRowId` nothing else is needed** (tested): a dialog and a menu follow their record to its new position and show its new data, they close when it leaves the page, and a second click during a dialog's closing animation reaches the same record.

### A development warning for an id from the index

16 lines in `master-data-grid.tsx`, in the prototype: `getRowId` is asked twice for the same row, with index 0 and index 1. If it answers `"0"` and `"1"` for every row, it returns the index, and the grid warns once. A record's own id stays the same whatever the index, so real ids 0, 1, 2 give no warning (tested), and the check ends at the first such row. A lookup in a list of ids beside the data (`(_, i) => ids[i]`) would be warned about only if its ids are those same numbers. Below two rows it does not ask, because index 1 may not exist in such a list and the app's function would throw. It does not see an index with a prefix, or one that the app wrote into the rows.

`FeedbackList` falls back to the index only for an item without an id. That is fine: such a row has no link, and none of its cells opens or keeps anything.

## 5. Changes

Measured on the prototype:

| | Lines |
|---|---|
| Own code, new | **69** (54 without comments): the internal file 54, the step for grids without `getRowId` 15 |
| The development warning | 16 |
| Other changed lines in the six existing files | 45 added, 38 removed |

| File | Change |
|---|---|
| `components/table/column-content.internal.tsx` (new) | `renderContent`, `sourceKey`, `Content`. `.internal`, so it is no subpath export |
| `components/table/grid-row.tsx`, `table-body-renderer.tsx`, `grid-header.tsx`, `grid-footer.tsx` | `renderContent` for `flexRender` |
| `utils/column-generator.tsx` | The key on `CellRenderer`, both branches of the merged cell |
| `hooks/use-columns.tsx` | The expander and action cells, `RenderedMenuItem` calls `render` itself, the step without `getRowId` |
| `components/master-data-grid.tsx` | The development warning |
| `src/test/master-data-grid-no-memo.test.ts` | Also requires the directive in the new file |

Texts that say something else today:

| Where | Has to say |
|---|---|
| `types.ts:364` (`selection.rowLabel`), `use-columns.tsx:605`, `use-editing.ts:58` and `:64`: a rebuild remounts every cell | Only without `getRowId`. With it, a rebuild draws every row again, also memoized ones |
| `docs/components/master-data-grid.md`: `getRowId`, `selection.rowLabel`, "Memoized rows", "Common mistakes" | The rule, the record's own id and not its index, and risk 3 |
| The same file, `render` notes: "A new `rowActions` array rebuilds the columns and closes an open menu, with any dialog in it" | Only without `getRowId`. With it they stay open: call `close()`. Return a component instead of calling hooks in a renderer or `render`; state from hooks in a menu `render` lasts as long as the menu is open |

## 6. Tests

`master-data-grid-stable-cells.test.tsx` has 86 cases. **47 fail on the base, all 86 pass on the prototype.** It takes about 90 seconds on a loaded machine. A case added with the code makes it 87: a dialog stays open when its `preventClose` goes from left out to `false`.

**The proof that nothing changes without `getRowId`** is in the cases that pass on both:

- **16 controls in a plain grid**, once with an inline config and once with one that stays the same. Each control is prepared for Alpha, a refresh puts Zeta on top, and the user goes on with the keyboard. Inline: no control does anything. Same config: each acts on Zeta (risk 3). Controls: an own cell's button and open confirm, a renderer's open confirm, link, checkbox, `onClick`, `render` and dialog actions, open dialog, menu button, open menu, switch, an editor's open list, Edit, Save, Cancel.
- **Three of them in seven other kinds of grid**, with an inline config: a focused action, an open dialog and an own cell's confirm, with `memoizeRows`, `windowedRows`, both, `virtualization`, tree, grouped and expander columns. An earlier run had all 16 in all of these, with both configs, and gave the same results.
- **For each of the 14 inputs alone**: the same row parts are replaced as on the base.
- A column with an accessor and no `cell` stays empty, and `setPreventClose` lasts as today, both with and without `getRowId`.

Without the step in `useColumns`, the inline cases and the 14 inputs fail.

With `getRowId` and an inline config the same controls act on Alpha, in the same grids.

The others that pass on both guard the fix: functions swapped for ones with other hooks and a hidden or `responsive` `render` action with a hook, which failed on trials without the keys or with one key per cell; **a new renderer, action, text and locale show at once, with and without `memoizeRows`**; a new `preventClose` holds; a dialog closes when its record leaves; and the cases where the development warning must stay silent.

Two cases state the exception in section 1, so they fail on the base on purpose.

The prototype also passes `tsc`, `eslint` and the grid, row-action and feedback-list suites: 40 files, 945 tests.

Before the PR: the checks in `AGENTS.md`, and in a browser, light and dark: open a drawer from a row's link in `FeedbackList`, let the list refresh, close the drawer; the focus returns to the link. Also a refresh under an open menu and dialog, with and without `getRowId`.

## 7. Risks

1. **Same source, other hooks.** `const makeCell = (useText) => () => <b>{useText()}</b>`: swapping `makeCell(useOne)` for `makeCell(useTwo)` in the same column throws "Rendered more hooks" (measured). It applies to rows with `getRowId` and to headers and footers; today they remount. After minifying, two short wrappers such as `(e) => n(e)` can also have the same text; this matters only if what they call uses hooks directly. Returning a component (`() => <Status />`) is always safe.
2. **An id from the index** (section 1). Today such an app is protected by the remount if it writes its config inline. After this change an open menu, dialog or focused button can act on another record. The warning above finds the plain form.
3. **Unchanged, without `getRowId`: an app whose config stays the same.** Nothing is rebuilt there, so after a refresh every control acts on the record that took the position. An open "About Alpha" dialog becomes "About Zeta". This is so today; see section 9.
4. With `getRowId`, state now survives. A renderer that copies `value` into `useState` was reset by accident and now keeps the old value.
5. With `getRowId`, a custom renderer sees the new `row` with the old `value` for one commit, because `CellRenderer` hands on `value` from its own state (`localValue`), which follows in an effect. An error shown in an open editor keeps its old language until the next keystroke. Both are so today for an app whose config stays the same.
6. **Changed, with and without `getRowId`:** state from hooks called directly in a menu `render` action is lost when the menu closes (section 1).
7. Headers and footers are kept without `getRowId` too. So an app's own header button that acts on the ticked rows keeps the focus after a refresh, and without ids the ticks are by position, so it can act on other records than the ones the user ticked.

## 8. What a consumer notices

For the changelog:

- **Changed**: `MasterDataGrid` keeps its cells and headers mounted when `rowActions`, `customRenderers`, `columns`, `localization`, `t` or another column option is a new object with the same content. **For the rows this needs a `getRowId` that returns the record's own id. Without `getRowId` the rows behave as before; only headers and footers are kept.**
- **Changed**: with `getRowId`, an open row menu or row dialog stays open when the list refreshes, and follows its record. Call `close()` in a dialog action's `children` when its work is done.
- **Warning**: do not return the index from `getRowId`: the grid then takes the position for the record, and an open menu, dialog or focused button can act on another one after a refresh. Leave `getRowId` out if the records have no id. In development the grid warns about the plain index, but does not find one with a prefix, such as `row-0`.
- **Changed**: a renderer (`cell`, `header`, `footer`, `customRenderers`, a row action's `render`) should return a component instead of calling hooks itself. One that calls hooks is mounted again only when its source differs, and one that copies `value` into state must update it when `value` changes.
- **Changed**, with and without `getRowId`: state from hooks called directly in a row action's `render` is lost when the row menu closes. Return a component that keeps its state elsewhere if it must last.
- **Fixed**: the focus, an open menu and typed text in a row's dialog or a column's filter are no longer lost when the app writes its config inline or refreshes a server page. In the rows this needs `getRowId`.

## 9. Out of scope

**Follow-up PR: an open menu or dialog moves to another record, without `getRowId` and with a config that stays the same** (risk 3). It exists today and this change neither fixes nor worsens it. A prototype exists. What it showed:

- **A dialog can hold its row**: it keeps the row it was opened for until it is closed, also during the closing animation, where a second click would otherwise reach the new record. It covers the page, so it stays clear what it is about.
- **A menu should close** when its position gets a new row object. It hangs beside a row that may show another record, so both holding and following can mislead. It must stay while a dialog opened from it is open.
- An inline `render` action has to mount again for a new row object, because a confirm in it is the app's own state.
- The price: apps that work today lose an open menu, and the focus of a `render` button, on every new row object, also when only the parent renders and builds the rows inline. The grid cannot tell a reload of the same records from other records.
- An own cell and a focused button stay a gap. About 90 lines.

Separate PRs, each with another cause; none needs this fix first:

| Item | Cause |
|---|---|
| Focus lost when a paging button becomes disabled | `pagination.tsx` sets `disabled` on the button that has the focus |
| Escape in the Add filter list leaves the focus on `body` | `server-filter-bar.tsx` always cancels the focus return |
| A keyboard way to expand a row | A new behaviour: the expander is a `div` with only `onClick`. Same lines in `use-columns.tsx`, so after this PR |

Not touched: `TanstackTable`, which also uses `flexRender` (not measured); `expansion.renderContent`, `renderGroupLabel` and `groupFallbackRenderer`, which are called as plain functions; turning `memoizeRows` on or off at runtime.

## 10. Confirmed by the owner

1. The rule: apps get the effect in rows only with `getRowId`.
2. An id from the index becomes dangerous for an app with an inline config (risk 2). The changelog and a development warning say so.
3. Same source with other hooks throws (risk 1).
4. With `getRowId`, menus and dialogs stay open, in a minor release.
5. State from hooks in a menu `render` action is lost when the menu closes, in every grid (risk 6).
