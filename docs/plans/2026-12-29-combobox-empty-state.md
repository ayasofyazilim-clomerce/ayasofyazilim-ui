# Combobox: content for "nothing found", and focus on a phone

Status: options 1A and 2A are chosen (2026-12-29). Reviewed the same day: pass with conditions, worked in under "After the review", which wins over the text above it.

## Goal

1. An app can show its own content when a search finds nothing: a text, or a link such as "Manage list" in a new tab.
   It can use the typed text.
2. The link works with the keyboard and a screen reader. Using it picks no value and does not change the form.
3. On a narrow screen the opened list takes the focus. Today typing after opening it goes nowhere.
4. Nothing changes for apps that pass no new prop, apart from point 3 and the spoken "nothing found" text.

## Context

- `src/custom/combobox.tsx`: `searchResultLabel?: string` fills cmdk's `CommandEmpty`. The typed text is kept only with `freeText`.
- cmdk 1.1.1, `Command`'s own key handler: `Enter` always calls `preventDefault()` and picks the marked item. A focused link
  inside the list therefore does not open. The same is true today for the link icons of the `link` prop.
- `CommandEmpty` is `role="presentation"` and sits in the `role="listbox"`: a link is not allowed there, and the text is not announced.
- vaul 1.1.2, `Drawer`: `autoFocus = false` by default, so it prevents Radix's focus on open.

Measured in jsdom on e0eed152 with a throwaway test: `Tab` reaches a link in the empty state, but
`Enter` on it is prevented; `Enter` on an item's link icon picks the item; the empty state is inside the listbox and in no
live region; on a narrow screen the focus stays on the trigger after opening.

## Approach

1. `emptyContent?: React.ReactNode | ((search: string) => React.ReactNode)` on `Combobox`. It replaces the text; without it,
   `searchResultLabel` works as before. The function gets the trimmed text, `""` when the list itself is empty.
2. The empty state moves out of the listbox, directly below it, into an element with `role="status"` that is always
   mounted, so the text is announced when it appears. Looks the same.
3. Keys pressed on a link or button inside the popup, other than the search box, do not reach cmdk: `Enter` follows the link,
   and picks nothing. This also repairs the `link` icons in the items. `Escape` and `Tab` still work.
4. The typed text is always kept, not only with `freeText`.
5. Narrow screen, on opening: with a coarse pointer (`(pointer: coarse)`) the focus goes to the drawer panel, else to the search box. Closing
   gives it back to the trigger, as today.
6. `MultiSelect` gets the same `emptyContent`, status element and key guard; its `emptyText` stays. The guard is one shared internal
   helper.
7. The form's `CustomComboboxWidget` passes `emptyContent` through.

## OSS used

- cmdk `Command.Empty` and its count (installed 1.1.1, `dist/index.mjs`); it works anywhere inside `Command`.
- vaul `autoFocus` and Radix `onOpenAutoFocus` (vaul 1.1.2, `dist/index.mjs:879`, `:1476`).

## Custom code

- The key guard, about 8 lines. cmdk has no option for it: its handler checks only `defaultPrevented`, and preventing the
  default would also stop the link.
- The slot, the status element and the wiring, about 25 lines. With MultiSelect and the widget about 60 lines.

Shared parts checked: this changes existing components; there is no second implementation.

## Files

`src/custom/combobox.tsx`, `src/custom/schema-form/widgets/combobox.tsx`, `src/custom/multi-select.tsx`, a small internal helper in `src/lib/`,
`docs/components/combobox.md`, new tests in `src/test/`. `*.internal` modules are not exported.

## Risks

- Moving the empty state out of the listbox: apps' tests that look for the text inside the listbox. Low; goes in the changelog.
- `role="status"` with a link in it is announced once per change; the content must stay short (docs).
- Clicks in a portal reach the form through React: the link is an `<a>`, so it submits nothing. A `<button>` needs `type="button"` (docs).
- A device with touch and a mouse: `(pointer: coarse)` describes the main one, so a tablet with a mouse may get the panel; `Tab` reaches the box.

## Verification

- Tests that fail first: `Enter` on the link is not prevented and picks nothing; the same for an item's link icon; the function gets the
  typed text; `searchResultLabel` alone unchanged; the link is not in the listbox; the status element exists before the search; focus
  after opening the drawer; the widget.
- Lint, type-check, build, gitleaks; the full tests in CI.
- Chromium at 375 and 1280, light and dark: search, `Tab`, `Enter`, new tab opens, value and form unchanged; inside a dialog too.
- Not possible here: a real screen reader, Safari, a real phone's keyboard.

## Decisions

| | Option | What it means |
|---|---|---|
| 1. Which pickers | **A. Combobox, its form widget and MultiSelect (recommended)** | both are built on the same list, so the same guard fits; about 60 lines |
| | B. Combobox and its form widget only | about 45 lines; MultiSelect when somebody asks |
| 2. Phone, on opening | **A. Mouse or keyboard: the search box. Touch: the panel (recommended)** | on a phone the list stays fully visible; one tap on the search box opens the keyboard |
| | B. Always the search box | typing works at once, but the phone's keyboard covers about half of the list each time |

Left out: country selector (fixed list), TreeSelect (its empty text is already announced; nobody asked), AsyncSelect (has its own
open faults with empty and failed reads; the slot goes there then).

## After the review

1. **The guard stops only `Enter`**, when `target.closest("a[href],button")` lies inside `currentTarget`. Stopping every key breaks Radix's focus
   loop: `Tab` sticks on the link, or leaves a non-modal popup. Test `Tab` and `Shift+Tab` wrapping, modal and non-modal.
2. **The guard sits on `CommandList` and on the status element.** `Command`'s own `onKeyDown` cannot do it.
3. **MultiSelect: "empty" counts the options only.** "Select all", "Clear" and "Close" are cmdk items too, and the filter is fuzzy, so today `options=[]` never
   shows the empty text, and a search such as "sec" does not either. Empty is: no options, or no option that cmdk's exported
   `defaultFilter` matches. `emptyText` then also shows more often: name it in the PR text for the changelog. No `forceMount` on "Select all".
4. **Instead of approach 4:** the search box stays as it is; a small component inside `Command` reads the search and the count with cmdk's
   `useCommandState`. It calls the function only when the list is empty, or the search is not empty and nothing matches: the count is 0
   on the first render.
5. **Opened with an empty list:** the search box's `aria-describedby` points at the status element while the list itself is empty.
6. **Drawer focus:** `autoFocus` on `Drawer`, so Radix focuses the search box. `DrawerContent` gets `onOpenAutoFocus`: with a coarse pointer, `preventDefault()`
   and `event.currentTarget.focus()`. Focus the drawer panel, not the `Command` root. Read `window.matchMedia("(pointer: coarse)")` inside the
   handler, not with `useMediaQuery` (it starts as `false`, and tests mock it to one value). Check in Chromium that the panel shows no
   stray outline.
7. **Docs:** with `freeText` the empty content practically never shows; `""` can also be a search of only spaces; use a fixed text, since
   text that repeats the search is announced on every key; a link inside `customItemRenderer` must stop its own click, else the item is picked.
   MultiSelect has no docs page: put its prop in the prop's comment and a short section in `combobox.md`.
8. **More tests:** `Escape` from the link; focus back on the trigger after `Escape` and after a pick, coarse and fine; status element empty after
   opening a full list; opened with an empty list; `freeText`; MultiSelect as in 3. jsdom: a click in the drawer needs a transform stub for vaul.

