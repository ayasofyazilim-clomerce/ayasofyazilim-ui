# Focus returns when a dialog without a trigger closes

Status: approved by an independent review (second version, corrections included). An independent review rejected the first one and ran the designs in headless Chromium (Radix 1.8.1, React 19.3.1, a 150 ms stand-in animation). On Radix 1.6.7 with React 19.1.1 and on 1.9.1 only design A was run, not the recommended C. Results marked "probed" come from there.

## 1. Goal and acceptance criteria

When a `Dialog`, `AlertDialog` or `Sheet` that was opened from state closes, focus goes back to what had it, not to `<body>`.

1. It works for the three primitives and everything built on them, with no change at the call sites.
2. The app's own `onCloseAutoFocus` wins, and a Radix trigger keeps working.
3. If the opener is gone, disabled or hidden, focus goes to the nearest sensible place or stays on the body as today. It never goes behind an open modal.
4. A dialog opened in an open `Sheet` returns focus inside the sheet. One opened from a menu item returns it to the menu's button.
5. The existing `onCloseAutoFocus` uses in `src` behave as before.
6. Closing does not scroll the page.
7. It also works for a sheet that a route opens and unmounts, also after a Suspense delay.

## 2. Context

### Cause

`radix-ui` is 1.8.1 in the lockfile (`react-dialog` 1.3.1, `react-focus-scope` 1.3.1); our minimum is 1.6.7. Paths below are in the `dist/index.mjs` of the installed package.

- `react-focus-scope:92` stores the focused element on mount, and `:113-115` focuses it on unmount **unless the event was prevented**.
- `react-dialog:174-177` (modal) always prevents that event and focuses the trigger. No trigger: nothing is focused.
- `react-dialog:205-213` (`modal={false}`) does the same, except after an interaction outside.

**No built-in way.** The code is the same in `react-dialog` 1.1.23 (`radix-ui` 1.6.7) and 1.3.6 (`radix-ui` 1.9.1, the newest). The [Dialog docs](https://www.radix-ui.com/primitives/docs/components/dialog) only say that Escape moves focus to `Dialog.Trigger`, and I found nothing about it in the [release notes](https://www.radix-ui.com/primitives/docs/overview/releases).

### Where it happens

| Place | Opened by | Today |
|---|---|---|
| `components/sidebar.tsx:554`, phone sidebar (also in `AppShell`) | `SidebarTrigger`, a plain button | body |
| `components/command.tsx:51`, `CommandDialog`; `AppShell`'s ⌘K (`app-shell/index.tsx:1466`) | shortcut or button | body |
| `custom/confirm-provider.tsx:79`, `useConfirm` | code | body |
| `custom/tanstack-table/fields/`: row confirmation, row custom, table custom, table SchemaForm dialogs | menu item or button; mounted already open | body |
| `custom/draw-pad/index.tsx:720`, clear confirmation | button | body |
| `custom/image-markup-editor.tsx:720`, `custom/screen-snip.tsx:335` | code | body, unless the caller moves focus |
| `custom/day-periods-dialog.tsx`, `custom/navigation-guard.tsx`, `master-data-grid/hooks/use-columns.tsx:378,468` | code | own handler, works |
| `ConfirmDialog`, grid toolbar, `FeedbackLauncher`, AppShell's page list, `Combobox` and grid drawers | Radix trigger | works |

`tour`, `app-shell` (line 405), `server-filter-bar`, `rich-text-editor` and `selectable` use `onCloseAutoFocus` on a **popover or menu**. This plan does not touch those primitives.

### Questions settled from the source

| Question | Answer |
|---|---|
| Can we use FocusScope's own record? | No. It is a local variable, used only if the event is not prevented, and Radix's dialog always prevents it. |
| When do we record? | In Radix's open event (`onOpenAutoFocus`), when the opener still has focus. |
| A field with `autoFocus` | React has already moved focus inside, so there is no open event (`react-focus-scope:93-97`). The first `focus` event that reaches the content has the opener as its `relatedTarget`. Probed, StrictMode included. |
| Open at first render, StrictMode, route sheets | The same path. Probed: closed by `open`, by unmount and by unmount in a transition, also after 250 ms behind a Suspense fallback. Server-rendered open with nothing focused: stays on the body. |
| Keyboard shortcut | Returns to what had focus, for example a search field. If that was `<body>`, it stays there. |
| Safari, mouse click | Safari does not focus a clicked button, so there is nothing to return to: as today (probed in WebKit; from the keyboard it works). |
| Closing by navigation | An opener in a lasting layout gets focus; one on the old page is gone, so nothing happens. Focus that the router or page already moved is left alone. |
| `modal={false}` | Same problem. We return focus, except after an interaction outside, as Radix does. No dialog in `src` uses it. |
| Scrolling | We focus with `preventScroll: true`, as FocusScope does (`react-focus-scope:240`). |
| Drawer (vaul 1.1.2) | Same problem: it renders Radix's dialog content and passes `onCloseAutoFocus` on (`vaul:1454-1462`). Included. |

## 3. Approach

### Designs compared

| | Design | For | Against |
|---|---|---|---|
| A | Record while the root renders (first version of this plan) | Covers the three gaps below | Reads the DOM during render; state and context in every root; returns to an old opener when Next's `<Activity>` shows a sheet again |
| B | A `returnFocusTo` prop at each call site | Explicit | About 9 places here and every dialog in every app; new ones will be forgotten |
| **C** | **Record in Radix's open event, with `onFocus` for `autoFocus` fields** | Smallest; meets every need in section 1; handles `<Activity>` | Three gaps, all as today (below) |

**Recommended: C.** The first version rejected it because of `autoFocus` fields and menu items; both work with the fallback (probed).

**The three gaps.** Focus stays on `<body>`, as today, when:

- one dialog replaces another in the same moment **without an exit animation**. With a 150 ms stand-in animation it works, so with ours it is expected to;
- the opener is in a popover that closes in the same click;
- a route's loading state is itself a `Sheet`.

### How it works

One internal hook, `useFocusReturn`, called by each content component.

**On open:** keep an ordered list of places for this panel, in a `WeakMap` keyed by the panel:

1. the element that had focus, unless it is `<body>` or in the panel;
2. if that is in a menu or popover: the button whose `aria-controls` names the layer, or else, for `role="menu"` only, the one its `aria-labelledby` names (the menu may already be closing; on a popover that attribute names its title). Repeated for submenus;
3. if that is in a dialog or sheet: its panel, then that dialog's own list.

The open event always records again, so a sheet shown again gets its new opener. `onFocus` records only when the panel has no list yet. When the open event finds focus in a layer that belongs to this panel (a portalled popover, open at mount), the panel's old list is appended; that step is needed to reach the opener.

**On close** (`onCloseAutoFocus`):

1. Call the app's handler. If it prevented the event, stop.
2. Let Radix run, so a trigger gets focus first.
3. In a microtask: stop unless focus is lost. Lost means it is on `<body>`, or inside this panel while `panel.checkVisibility?.()` is false (`<Activity>` hides the sheet with its button still focused).
4. Go through the list. Skip a place that has left the page, is in a closing layer, or is under `aria-hidden="true"` (behind an open modal). Focus the next one and stop when it took focus.

**Modal or not.** The interaction-outside rule is only for `modal={false}`: clicking a modal's overlay must return focus. The content cannot see `modal`, so the `Dialog` and `Sheet` roots pass `modal ?? true` in a small context (a provider that passes `undefined` would hide the default). `AlertDialog` and `Drawer` content is **fixed as modal and never reads the context**, or one inside a `Dialog modal={false}` would inherit `false`. vaul does not pass `modal` to Radix (`vaul:1342-1354`) and prevents outside interactions itself.

**The outside flag** is set by an interaction outside that the app did not prevent. It is set back to false on close, in `onFocus` and in `onEscapeKeyDown`, so a dialog that stayed open after an outside click still returns focus later (probed).

### What happens in the awkward cases

| Case | Result |
|---|---|
| Opener removed, disabled or hidden, on the page | `<body>`, as today. We do not guess a neighbour; the app chooses in `onCloseAutoFocus`. |
| The same, inside an open sheet | The sheet's panel, so Tab continues in the sheet |
| Opened from a dropdown or submenu item | The menu's button |
| Opened a moment after the menu closed (`await` in `onSelect`) | The menu's button through `aria-labelledby`; `<body>` if the app gave the trigger its own `id` |
| Opened from a context menu item | `<body>`, as today: its area cannot take focus |
| The click disables the opener and the dialog opens later | `<body>`, as today: focus was already lost |
| The menu stays open (`MasterDataGrid` row actions) | Its own handler focuses the item, unchanged |
| Row deleted by a request that ends after closing | Focus returns to the button, then is lost with the row. The app moves focus after removing the row. |
| Inner dialog and sheet close together | The inner one finds everything hidden and does nothing; the sheet returns focus to its own opener |
| Reopened from another button during the exit animation | The first button once focus has been in the dialog, because Radix sends no new open event; the second one if focus never entered it, or without an animation (probed) |
| `forceMount` on the portal | Radix sends no close event: as today |
| **The opener opens the dialog in its own `onFocus`** | **It would open again on every close.** See Risks. |

### Existing handlers

- `use-columns.tsx`: unchanged.
- `day-periods-dialog.tsx`: code unchanged. One case improves: opened from a menu item without `returnFocusTo`, focus now reaches the menu's button. Its comment, prop text and docs need an update.
- `navigation-guard.tsx`: its own close handler goes. Probed in a copy: all its tests pass unedited, submenu included.

## 4. OSS used

- `radix-ui/dialog`, `radix-ui/alert-dialog`: `onOpenAutoFocus`, `onCloseAutoFocus`, `onInteractOutside`.
- `aria-controls` and `aria-labelledby` as Radix's menus and popovers set them (`react-dropdown-menu:71`, `react-popover:106`).

No new dependency.

## 5. Custom code

| Piece | Size | Options checked |
|---|---|---|
| `src/lib/focus-return.internal.tsx`: the hook, the list of places, the `modal` context | about 90 lines with comments | Radix 1.6.7, 1.8.1 and 1.9.1 have no option for it. FocusScope's record is out of reach. A Radix trigger cannot stand in for an element the app owns. |

It is internal, so there is no new export.

## 6. Files

| File | Change | Lines, about |
|---|---|---|
| `src/lib/focus-return.internal.tsx` | new | +90 |
| `src/components/dialog.tsx`, `sheet.tsx` | content uses the hook, root passes `modal` | +8 each |
| `src/components/alert-dialog.tsx`, `drawer.tsx` | content uses the hook, always modal | +4 each |
| `src/custom/navigation-guard.tsx` | remove its own copy | -45 |
| `src/custom/day-periods-dialog.tsx` | comment and prop text | ±6 |
| `src/test/dialog-focus-return.test.tsx` | new | +350 |
| `docs/components/dialog-focus.md`, `README.md` link | new: the rule, choosing a target, the way out for `onFocus` openers, deleted rows, limits | +70 |
| `docs/components/confirm-provider.md` | where to move focus after `await confirm()` | +8 |
| `docs/components/day-strip.md` | one sentence | ±2 |

`CHANGELOG.md` is written in the release PR.

**Text for `confirm-provider.md`:** moving focus directly after `await confirm()` does not work, today or with this change, because the dialog still holds focus. Do it in an effect, after the request, or in `setTimeout(0)`.

## 7. Risks

| Risk for apps | Handling |
|---|---|
| **A dialog opened by its opener's `onFocus` can no longer be closed** (probed: Escape twice, still open; today it closes). Example: a read-only field that opens a picker dialog. | Way out: `onCloseAutoFocus` with `preventDefault()`, or open on click. In the docs and under **Changed** in the changelog, with a test for the way out. Search `src` for such openers before building. |
| The opener's `onFocus` runs on close: a tooltip shows, also after a mouse click, or a field opens its list again | Changelog; the same way out |
| App moves focus itself after closing | It still wins (probed at 0 and 300 ms) |
| Tests that expect `<body>` after closing, or check focus without waiting | Changelog; wait for the focus |
| Return to a text field may open a phone's keyboard | Check on a phone; not probed |
| A dialog that mixes Radix's own root with our content | Works as modal, unless it is inside one of our non-modal dialogs |

Known limits: the three gaps in section 3; reopening from another button during the exit animation; an opener inside a shadow root; `<Activity>` showing a sheet with an `autoFocus` field again keeps its earlier list; `Popover` without a trigger is left for its own change.

## 8. Verification

### Tests that must fail today

1. Cancel and Escape return to the opener, for `Dialog`, `AlertDialog`, `Sheet` and `Drawer`.
2. Cancel returns to the opener; then Confirm removes it and the app's `onCloseAutoFocus` target gets focus.
3. Opened inside a `Sheet`: back to the button, or to the panel when the button was removed or disabled.
4. From a dropdown item and a submenu item: the menu's button. The same when the dialog opens a moment after the menu closed.
5. A dialog with an `autoFocus` field.
6. Mounted already open, also in StrictMode; closed by `open` and by unmount, each also after a Suspense delay.
7. `modal={false}` closed with Escape. A modal closed by a click on its overlay, also with `modal={undefined}`.
   A `modal={false}` dialog that stays open after an outside click, then Escape, and then the X.
8. The opener is focused with `preventScroll: true`.
9. The phone sidebar, `useConfirm`, `CommandDialog` opened by shortcut from a field, a TanstackTable row dialog and a table dialog.
10. A `Drawer` and an `AlertDialog` inside a `Dialog modal={false}`.
11. Two dialogs both open at first render: the inner one, then the outer one.
12. A portalled popover open at mount, in a dialog with an `autoFocus` field: the opener.

### Guards

- With a trigger, opened by a shortcut from another field: the trigger gets focus, the field gets no extra focus event.
- `preventDefault()` alone leaves focus on `<body>`. Focus moved without it stays.
- An opener that opens the dialog in `onFocus`, with the way out: it closes and stays closed.
- Opener removed on the page, also the link of a route sheet: `<body>`. `modal={false}` closed by a click on empty page: `<body>`.
- A hydrated open sheet: `<body>`, no error.
- The tests of `navigation-guard`, `day-periods-dialog`, `row-action-keyboard`, `selectable`, `rich-text-editor`, `feedback-*`, `screen-snip` and `modal-layer`, unedited.

### In a browser

jsdom has no layout and no exit animations, so these need a real one:

- Two dialogs in a row with **our** animations, and with reduced motion on.
- `<Activity>`: hide and show a sheet, with a new opener.
- A dialog that opens a moment after its menu closed (in jsdom the menu has already returned focus, so test 4 does not reach `aria-labelledby`).
- An opener hidden with CSS, reopening during the exit animation with focus moved inside first, scroll position before and after.
- The rows of "Where it happens", with the keyboard.
- **Required, not a repeat:** the core cases on Radix 1.6.7 (React 19.1.1) and 1.9.1, `Drawer` included.

For a person: Safari with a mouse click, and a phone with the sidebar and a text field as opener.

Then the checks in `AGENTS.md`, and an independent review of the final head.

## 9. Decisions

Settled as the review recommended:

1. **Drawer:** included.
2. **NavigationGuard's own copy:** removed; its tests stay as proof.
3. **Safari mouse clicks:** as today, documented.
4. **A target for `useConfirm`:** no new option; the docs say where to move focus.

## Proposed changelog lines

**Changed**

- `Dialog`, `AlertDialog`, `Sheet`, `Drawer` and what is built on them: when one that was opened without a trigger closes, focus returns to what had it before, not to the page's body. From a dropdown item it goes to the menu's button. If the opener is gone or disabled, focus stays on the body, or on the panel of the sheet or dialog it was in. Dialogs with a trigger do not change.
- **Check openers with `onFocus`:** it now runs when the dialog closes. If it opens the dialog, the dialog opens again each time. Open it on click, or call `event.preventDefault()` in `onCloseAutoFocus`, which keeps the old behaviour.

**Fixed**

- The phone sidebar, `CommandDialog`, `useConfirm`, `DrawPad`'s clear confirmation and the `TanstackTable` dialogs no longer lose the keyboard position when they close.
