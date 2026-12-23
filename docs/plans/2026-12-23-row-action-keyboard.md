# Row actions from the keyboard

Goal: every item of a row-action menu can be reached and run with the keyboard, whatever `render` returns; a dialog opened from such a menu gives focus back; a locked `Selectable` chip does not look removable. Mouse behaviour stays, except where listed under "What consumers see".

Status: plan, for review. No library code is changed yet.

## Bugs

Reproduced on f339839d with `radix-ui` 1.8.1 in headless Edge, key events only (mouse only where it says so). The Jest cases for 1, 1b, 1c, 2 and 4 fail there too; a plain `<button>` from `render` is the control and passes.

| # | Bug | Cause | Ours |
|---|---|---|---|
| 1 | Grid menu, `render` action: opening it with Enter already throws `Cannot read properties of null (reading 'focus')`; the arrow keys throw again and Enter does nothing. **The whole menu is dead**, the other actions too | `DropdownMenuItem asChild` needs a child that takes its props and ref (`use-columns.tsx`, `renderDropdown`). `ConfirmDialog` takes neither, so Radix holds an item with no element, sorts it first and focuses `null` | Yes |
| 1a | The same for a component that forwards nothing, a fragment and `null`. A string throws while rendering and takes the page down | `render` is typed `(row) => React.ReactNode`, which allows all of these; no doc asks for more | Yes |
| 1b | `type: "dialog"` action: Enter opens it, but Escape leaves focus on `body` with the menu still open, and the arrow keys are dead | Radix's dialog cancels the default focus return and focuses its `DialogTrigger`; this dialog has none | Yes |
| 1c | Column header menu of a filterable column: the same error as 1, all arrow keys dead | `header-cell.tsx`: `DropdownMenuItem asChild` around `InlineColumnFilter`, which takes no props or ref | Yes |
| 2 | `TanstackTable` row actions: Enter closes the menu and runs nothing | A `Button` with the `onClick` sits inside `DropdownMenuItem`. Enter clicks the item, not the button in it. A click on the item's padding has the same result | Yes |
| 2a | The same in the toolbar's "More actions" menu | Same markup in `tanstack-table-view-options.tsx` | Yes |
| 2b | `TanstackTable` dialogs leave focus on `body` when closed (seen with the mouse; the keyboard could not open them) | No `DialogTrigger`, as in 1b | Yes |
| 4 | `Selectable`: a chip locked by `getDisabled` shows the cross at full opacity and is named "Remove Alpha" | The chip is always a remove button, only `disabled` | Yes |

Looked at and fine: the app shell's action links (`next/link` takes props and ref), the grid's inline actions (real buttons, no menu item), and every other menu item, which has only text and icons.

### What `render` gives today

| Returned | Keyboard | Mouse |
|---|---|---|
| `<button>`, `<a>`, our `Button` | works; the element itself is the menu item | works, menu stays open |
| `ConfirmDialog`, with or without its own trigger | menu dead | works; focus returns to the inner button, where the arrow keys do nothing |
| component that forwards nothing, fragment | menu dead | works |
| `null` | menu dead | nothing shown |
| string | page crashes | page crashes |

### Radix

- `asChild`: the child must spread the props and take the ref ("If your component doesn't accept a `ref`, then it will break", composition guide).
- The current docs say nothing about a dialog opened from a menu item. They give the parts: `preventDefault()` in `onSelect` keeps the menu open, and `onCloseAutoFocus` decides where focus goes. The grid already keeps the menu open, which also keeps a dialog rendered inside it mounted.
- **1.9.1 changes nothing here.** Bugs 1, 1a (`null`), 1b, 1c and 2 are the same on it, and the prototype below gave the same output on 1.8.1 and 1.9.1.
- PR 1339 (one Radix copy) does not fix any of these: they happen with one copy. Of the files below it touches only one import line in `tanstack-table-view-options.tsx`.

## Options for 1

| | Option | For | Against |
|---|---|---|---|
| A | `ConfirmDialog` forwards props and ref; document the rule for `render` | Smallest | Any other component, a fragment or a `null` still kills the menu; `ConfirmDialog`'s button changes look in menus |
| B | Always a real menu item around what `render` returns | One path, works for all | Changes the markup and look of the buttons and links that work today |
| **C** | **Keep `asChild` where the child takes it; otherwise put a real menu item around it** | Works for all; what works today keeps its markup | About 45 lines of our own code |

**Recommendation: C.** Radix has no fallback for a child that forwards nothing, so this is custom code to approve.

How C works, in one component beside `DropdownDialogMenuItem`:

1. `null`, `undefined` and booleans: no item.
2. A single element: `asChild`, as today. A layout effect, before paint and before Radix moves focus, checks that the ref holds the menu item. If not, it renders the wrapper instead.
3. Fragments, strings, arrays: the wrapper at once.
4. The wrapper is a `DropdownMenuItem` without padding. Activating it clicks the first button or link inside. When that control gets focus (its dialog closes), the wrapper takes it, so the arrow keys go on. An empty wrapper is hidden and skipped.
5. A dialog inside the wrapper sends its pointer events through React to the menu item, which would take focus on every mouse move. The wrapper ignores pointer events from outside its own element. This is needed: without it, moving the mouse in a dialog selected the text in its input, and the next key replaced it.

A prototype outside the repository did all of this in Edge: Enter opens `ConfirmDialog`, Tab stays inside, Confirm runs, Escape returns to the item, and the arrow keys go on.

## Changes

| File | Change |
|---|---|
| `src/custom/master-data-grid/hooks/use-columns.tsx` | 1, 1a: option C. 1b: `onCloseAutoFocus` returns focus to the menu item, and to the button for inline actions |
| `src/custom/master-data-grid/components/table/header-cell.tsx` | 1c: `InlineColumnFilter` without the menu item around it. That item renders nothing today, so markup and mouse are identical, and the arrow keys work |
| `src/custom/tanstack-table/fields/tanstack-table-row-actions.tsx`, `tanstack-table-view-options.tsx` | 2, 2a: the action runs from the item's `onSelect`; icon and text directly in the item, no `Button` |
| `src/custom/tanstack-table/index.tsx`, `fields/tanstack-table-action-dialogs.tsx` and its four dialogs | 2b: remember what opened the dialog (for a menu item, the menu's button, found by the menu's `aria-labelledby`) and focus it on close |
| `src/custom/selectable.tsx` | 4: a locked chip is a plain chip, no button and no cross, as `MultiSelect` does. A wholly disabled field keeps its disabled buttons |
| `src/custom/master-data-grid/types.ts`, `docs/components/master-data-grid.md` | What `render` may return, and what each gets |

`ConfirmDialog` does not change. No export, prop or dependency is added for consumers.

## What consumers see

- `render` accepts any node. Best is one element that spreads its props and ref: it becomes the menu item. Anything else gets a menu item around it, and Enter runs its **first** button or link.
- A wrapped action highlights under the mouse, and `className` and `disabled` now apply to it. Until now they were dropped, so a "disabled" `ConfirmDialog` action could still be clicked.
- After a dialog closes, focus is on the menu item or button instead of the inner button or `body`.
- `TanstackTable` menu rows are menu items with no button inside: a test that looks for `role="button"` there needs `role="menuitem"`. The rows get the normal menu height, lower than now.
- A locked `Selectable` chip is no longer a (disabled) button.

These go in the changelog of the next release, under Changed and Fixed.

## Tests

`src/test/row-action-keyboard.test.tsx`, with user-event and key presses:

- `render` with `ConfirmDialog`, a component that forwards nothing, a fragment, `null`, a string, and a plain button as control: the arrow keys reach the last action and Enter runs it.
- Enter runs a component that forwards nothing, once. Enter opens `ConfirmDialog`; Escape returns to the item.
- Mouse: a click runs the action once and the menu stays open; pointer moves in the dialog do not move focus; `disabled` blocks a wrapped action.
- `type: "dialog"` in the menu and inline, and `TanstackTable` dialogs: focus after Escape.
- The header menu, both `TanstackTable` menus, and the locked chip next to an open one and in a disabled field.

## Verification

1. The checks in `AGENTS.md`.
2. The Edge probes again on the built branch, on Radix 1.8.1 and 1.9.1, keyboard and mouse, light and dark.
3. Screenshots of both `TanstackTable` menus and of the chip, before and after.

## Left out, each for its own PR

| Report | Reproduced | Cause | Ours | Proposal |
|---|---|---|---|---|
| Combobox's phone drawer takes no focus | Yes. Focus stays on the trigger and the arrow keys do nothing. In a plain `Drawer`, Tab goes to the page behind it | vaul's `autoFocus` defaults to `false`, and it then cancels Radix's focus. Not the two copies | vaul's default, our `Drawer` can set it | `fix(drawer)`. To decide: focus the drawer itself or its first field, which opens the phone's keyboard |
| Toast button over a modal | Yes, over a `Sheet` and a `Drawer`. The click lands on what is under the toast | A modal Radix layer sets `pointer-events: none` on `body`, and the toaster inherits it | Two libraries together; our `Toaster` can handle it | `fix(sonner)`, probably with `lib/modal-layer`, so that the click does not close the layer either |
| Escape on Add Filter leaves focus on `body` | Yes | `server-filter-bar.tsx` cancels the focus return always, though only a picked filter needs that | Yes | `fix(master-data-grid)`, a few lines |
| Escape on a dropdown | Not for a plain one: focus returns, also with two Radix copies (made in the test bundle). It does go to `body` when the menu's button is replaced meanwhile: a grid whose `config` is rebuilt on every render remounts its cells | New `rowActions` (or another column option) identity rebuilds the columns | The app can memoize; the grid could remount less | Ask the reporter which dropdown. In a sheet with two Radix copies the menu gets no focus and Escape closes the sheet; PR 1339 fixes that |
| Escape on a `Sheet` | Only when it is opened from state, without `SheetTrigger`; `Dialog` too. One copy or two, 1.8.1 or 1.9.1 | As 1b | Radix's design; our `Dialog` and `Sheet` can handle it | `fix(dialog)`: remember the opener, as `DayPeriodsDialog` does. It touches every dialog, so it needs its own review |

Also found, not reported:

- The column header's filter cannot be reached with the keyboard, before or after 1c. With the mouse, typing "p" in it moves focus to "Pin to left", because the menu's type-ahead takes the key. A text field does not belong in a menu; it needs its own fix.
- The "Selected" header in `Selectable`'s list is a `div` that opens on click only.
