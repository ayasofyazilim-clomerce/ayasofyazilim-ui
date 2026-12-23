# AppShell: `contentMin`, folds that keep the page wide enough

**Status:** approved with changes after an independent review, 2026-12-23; the changes are folded in. Two PRs, the second from `main` after the first merges: (a) the folds, (b) the pin. (b) gets a second review of its part of this plan before its code. (a) is merged (`beb45f0e`); (b) is built from this plan with its required changes 1 to 5, in PR #1346.

## Goal

An app that wants its page to stay at least N px wide has to guess today. `railBelow` (a px number, measured in JS) and `pageListFrom` (a Tailwind breakpoint) know nothing of each other, nor of the widths the shell owns: the rail (13.5rem expanded, 4.25rem as icons) and the page list (13.125rem). `contentMin` takes the wanted width and folds the shell's parts in this order:

1. the expanded rail shows icons only,
2. the page list folds behind its header button.

Opt-in. **Without `contentMin`, markup, CSS, cookies and the numeric `matchMedia` query are exactly today's**, pinned by tests taken on unmodified code before any change.

**N is the width of `<main>`** (the border box, its own padding included), worked out from the window width with media queries. A window-width query includes a classic scrollbar, so `<main>` can be up to a scrollbar's width under N at a threshold.

## Thresholds

The shell's widths are rem, so the thresholds are `Npx + rem` sums. Media queries follow the browser's default font size, as Tailwind's breakpoints do. With N = 1000 at a 16px font:

| Fold | Below this window width | Sum | Window |
| --- | --- | --- | --- |
| Rail shows icons | `calc(Npx + 26.625rem)` | rail expanded + page list | 1426px |
| Page list folds, rail as icons | `calc(Npx + 17.375rem)` | rail icons + page list | 1278px |
| Page list folds, rail kept open | `calc(Npx + 26.625rem)` | rail expanded + page list | 1426px |

The rail's threshold counts the page list even when the current entry has none, so one window width gives one answer and the rail never flips between pages. "Rail kept open" is `sidebarCollapse="none"`, and in (b) a pinned rail.

Every threshold is also guarded by `48rem` (`md`): the page list shows only when `(width >= 48rem) and (width >= calc(…))`. Without the guard a small N (below about 490) puts the list's threshold under 48rem and the list shows on phones.

## Modes

**Rail layout only** (`navLayout="rail"`): the page list exists there. **The tree layout ignores `contentMin`** and keeps `railBelow`; the docs say so.

| `sidebarCollapse` | Rail | Page list |
| --- | --- | --- |
| `"icon"` (default, left side) | folds by `contentMin` | folds by `contentMin` |
| `"none"` | always open, no fold | folds at the rail-kept-open sum |
| `"offcanvas"`, or `"icon"` on the right (it renders as `"offcanvas"`) | `contentMin` does nothing: `railBelow` as today | `pageListFrom` as today |

Passing both `contentMin` and `railBelow`/`pageListFrom` is allowed: `contentMin` governs where it applies, the old props where it does not.

## Design (a)

**First step, before any change:** exact markup pins of the rail layout taken on the unmodified code, in their own commit: expanded, collapsed, `"none"`, offcanvas, right side, each `pageListFrom`, as server output and as the client's, with the root's `--sidebar-width: 13.5rem` and `--sidebar-width-icon: 4.25rem`. The same commit pins the numeric `matchMedia` query (`(min-width: 768px) and (max-width: 1279px)` for `collapseBelow={1280}`) and the cookie write (`sidebar_state_app-shell=<bool>; path=/; max-age=604800`). The code then changes without touching them.

**One place for the widths.** `app-shell/rail-widths.internal.ts` (`.internal` keeps it out of the exports map) holds the numbers (`13.5`, `4.25`, `13.125`); `RAIL_WIDTHS` is built from them, and a pure `contentMinFolds(contentMin)` returns the sums. A test pins the page list's `w-[13.125rem]` class to the constant (a Tailwind class cannot be interpolated). `contentMin` must be a finite number above 0; anything else counts as not passed. Custom widths through `classNames` make the sums wrong; the docs say so.

**The rail (JS).** `SidebarProvider.collapseBelow` becomes `number | string`. The number branch is unchanged and pinned by a test. A string is a CSS length: the provider listens to `matchMedia("(48rem <= width < <length>)")` and `matches` decides, not `window.innerWidth`, so a rem sum follows the font size. A unitless string (`"1280"`) is not a length and never matches; the docs say so. AppShell passes `calc(Npx + 26.625rem)` in `"icon"` mode. The change in `components/sidebar.tsx` stays small and generic (it is used outside the shell).

**The page list and its header button (CSS).** A pixel value from a prop cannot be a Tailwind class, and `var()` does not work in a media condition, so AppShell renders one generated `<style>`, a plain element (as `components/chart.tsx` does), the **first child inside the provider's wrapper**, with an optional `nonce` prop. The value sits as `data-app-shell-content-min="N"` on the root, on the page list and on the button themselves, so a shell nested in the page is not matched by an outer shell's rules:

```css
@media (width >= 48rem) and (width >= calc(1000px + 17.375rem)) {
  [data-app-shell-content-min="1000"][data-slot="app-shell-page-list"] { display: flex; }
  [data-app-shell-content-min="1000"][data-slot="app-shell-page-list-button"] { display: none; }
}
```

**Fail safe if a Content-Security-Policy blocks the `<style>`:** the page list keeps plain `hidden` and the button keeps `hidden md:inline-flex`, with its `lg:hidden`-style class dropped. Blocked, the list never shows and the button shows from `md` up, so the pages stay reachable. The one rule above the threshold shows the list and hides the button; the rule is unlayered, so it wins over Tailwind's layered classes. `PageListSheet` closes itself with the same query through `useMediaQuery`, but only when the query goes from false to true while the sheet is open. Closing whenever it is true would shut the sheet as it opens with the style blocked, since a Content-Security-Policy does not block `matchMedia`. The docs say the `<style>` needs inline styles allowed or the `nonce`.

**First paint.** The server cannot know the width, and the rail's fold is JS: from 48rem to the rail's threshold the server renders the saved state (open by default), and hydration then snaps the rail to icons. The wrapper already carries `data-sidebar-settling="true"` from the server whenever `collapseBelow` is set. In the same `<style>`, a media rule on it sets `--sidebar-width` to the icon width (`!important`: the variable is an inline style) and gives the rail's inside the collapsed look, **scoped to the shell's own rail**: `[data-app-shell-content-min="N"][data-sidebar-settling="true"] > [data-slot="app-shell-body"] > [data-slot="sidebar"]`, so the page list and a `PageSidebar` inside the page are not touched. Entry buttons are matched by `[data-sidebar="menu-button"]`, since the rail's toggle overrides its `data-slot`. No width cookie: it would be shared by every window and go stale. Acceptance, in a real browser with JavaScript off and on: the rail, page list and `<main>` boxes and the icons' positions agree to 1px at every width from 48rem up to the rail's threshold, in Chromium, Firefox and WebKit.

## Limits (said in the docs)

- Media queries ignore `html { font-size }`, and the shell's rem widths follow it. With a root size above the browser default the minimum is not met (at 20px, `<main>` is about 893px instead of 1000).
- With a 20px browser font the rail and the phone sheet both stay away from 768 to 959px. That is today's behaviour (the sheet follows 768px, the classes `md`), so the docs do not claim the sheet takes over at 48rem.
- With (a) alone, opening the rail between the two thresholds still pushes the page (852px at 1278px). (b) changes that.
- Custom widths through `classNames` make the sums wrong.

## Design (b): the pin

A narrow rail today opens as a push and is not saved. With `contentMin` two gestures separate. Below the rail's threshold (and from 48rem up), with `contentMin` and `"icon"` mode:

- **Peek**: the rail's edge strip and Ctrl/Cmd+B. Unsaved, it opens the rail **over** the page and a link folds it.
- **Pin**: the toggle at the rail's bottom. It pins the rail open, or back to icons, and is saved. A pinned rail pushes the page and a link does not fold it. The page list then folds at the rail-kept-open sum.

There is no "folder in the rail" peek: the rail strips its entries' items, so a folder cannot open there.

Two choices that never destroy each other: from the rail's threshold up, the saved open/collapsed boolean (`sidebar_state_<name>`) works exactly as today and is neither migrated nor cleared; below it, the pin is its own cookie, `sidebar_pin_<name>` (`none` or `open`), written as `path=/; max-age=31536000; SameSite=Lax`. Widening shows the wide choice, narrowing brings the pin back. The cookie is written by script, and Safari caps a cookie written through `document.cookie` at 7 days (WebKit's Intelligent Tracking Prevention 2.1; the `sidebar_state` cookie already lives 7 days), so in Safari the pin lasts a week unless the app sets it from the server: `onRailPinChange` lets an app do that. The docs say so.

**State table** (narrow range, icon mode, `contentMin` on):

| From | Gesture | To |
| --- | --- | --- |
| icons | edge, Ctrl/Cmd+B | peek (unsaved) |
| peek | edge, Ctrl/Cmd+B, Escape, a press or focus outside, a link, another page | icons |
| icons, or peek | bottom toggle | pinned, saved (a peek's own state is cleared, so an unpin never lands in a peek) |
| pinned | bottom toggle, edge, Ctrl/Cmd+B | icons, unpinned, saved |
| pinned | a link | stays |
| peek | the window grows past the rail's threshold, or shrinks into the phone range | dropped; the wide choice shows, or the sheet |
| pinned | the same | the pin is ignored there and returns when the window narrows again |

Ctrl/Cmd+B while pinned unpins: it means "close the rail" at every width. So the shortcut twice on a pinned rail ends in a peek, not a pin; the docs say so. Touch users have no new gesture: the edge strip is today's 16px target, and opening by the toggle is a saved pin. A pinned rail leaves `<main>` 552px at a 768px window; the docs say so.

**The provider** gets one generic prop with one meaning for every value, `narrowOpen?: "push" | "peek" | "pinned"`, default `"push"` (today: an opened narrow rail pushes the page, nothing changes). `"peek"` overlays the page and a link folds it; `"pinned"` keeps the sidebars open through links and reports a toggle gesture (Ctrl/Cmd+B, the edge strip) to a callback, `onNarrowToggle`, instead of flipping `openNarrow`, since only app-shell knows what an unpin means. Pinning from a peek clears `openNarrow` first. The pin's state, cookie and labels live in app-shell.

**Peek over the page.** The gap element keeps the icon width while the rail peeks, so `<main>` does not move. The `className` of `Sidebar` goes to the fixed container, not the gap, so the gap takes a variant on a `data-peek` attribute on the peer (`group-data-[peek=true]:w-(--sidebar-width-icon)`). Both the class and the attribute exist only when `narrowOpen` is `"peek"`: no constant class on every `Sidebar`, no `data-peek="false"`, so the markup pins stay as they are. A shadow marks the overlay.

**Layers.** The rail is `z-10` while a `PageSidebar` is `z-50` and `z-100` and a grid's parts `z-10` and `z-20`, so a peek would open under the page's content. With `contentMin`, `<main>` gets `isolate`, so the page's z-indexes stay inside it, and the rail stays below the header (`z-20`), header menus and dialogs, which are portalled. Raising the rail alone cannot work against a `z-100`. An app's own full-window overlay inside `<main>` that is not portalled would sit under the header and the rail; the docs say so.

**Closing a peek.** On `document`, capture phase for a pointer press and for focus, bubble phase for Escape. "Inside" is the whole `sidebar-container`, edge strip included, and the rail's own portalled content, which the rail marks with a data attribute (its action menus). Escape is ignored when the event is already `defaultPrevented` (an open menu takes it first) and while `isComposing`. A change of pathname closes it. The rail's entries keep a mounted, invisible tooltip that takes the first Escape and calls `preventDefault`, so the rail's tooltips do not open while it is expanded in peek mode. The shell's own `SidebarTrigger` counts as inside, so a press on it toggles the peek. Focus, on any close of the rail or unpin: if focus was inside the rail when it closed, it goes back to where the shortcut found it (`returnFocus`); when that is gone or cannot take focus, or the focused element is no longer visible (labels and actions hide in icon mode) or focus is on `<body>`, it goes to the rail's toggle. After an action chosen in an entry's menu, focus goes to the rail's toggle, unless the action moved it. Nothing moves focus when it left on purpose: a press or focus outside (the window blur of a press in an iframe included, unlike Alt+Tab, which leaves focus in the rail), a link, a dialog that an action opened. A press inside an iframe does not reach `document`: the window's `blur` closes the peek as well.

**First paint with a pin.** The server renders what it knows. With `defaultRailPinned` the rail is rendered expanded, and the page list at the rail-kept-open sum, whatever the saved wide state is; if the saved wide state is closed, the collapsed look is applied from the rail's threshold up (CSS on `data-rail-pin`), so hydration does not open 216px and push the page. All four combinations of saved state and pin are checked with JavaScript off and on, on both sides of the threshold.

**API:** `defaultRailPinned` (the server-read value), `onRailPinChange`, and a server-safe module `custom/app-shell/rail-pin` (no `"use client"`, no relative imports; `pnpm exports` adds it) exporting the cookie name and `parseRailPin(value)`; an invalid value counts as no pin. The root gets `data-rail-pin="open"` from React state, so the page list, its button and the sheet pick the threshold without `:has()`; the first-paint rules leave a pinned rail alone. Labels `pinRail` and `unpinRail` (English defaults) name the toggle in the narrow range and swap with the state; there is no `aria-pressed`, a swapped label and a pressed state would announce twice.

Optional, taken if cheap: when the shortcut opens a peek, focus moves to the current entry and returns on Escape.

## Tests

- (a) The folds: `contentMinFolds` for 1000 and a fractional value; invalid values (0, negative, `NaN`, `Infinity`, a string) count as not passed; the generated CSS as exact strings; a small N (100) keeps the list off phones.
- (a) Unchanged: the pins above, first; every layout and mode renders without `contentMin` with no `<style>`, no new attribute and no changed class, and with `"offcanvas"`, the right side and the tree layout `contentMin` changes nothing.
- (a) The rail: a length string calls `matchMedia` with `(48rem <= width < …)` and `matches` decides; the change event flips it; the number branch is as before. (A unitless string never matching is not tested here: jsdom cannot evaluate the query. The browser matrix checks it.)
- (a) Server render: the attribute on the root, the list and the button; the `<style>` first, with the `nonce`; `data-sidebar-settling="true"`; the button's `hidden md:inline-flex` and the list's `hidden` only; the first-paint selectors scoped and none unscoped. A fixture with the page list, a `PageSidebar` in the page and a nested shell checks that only the rail's own parts match.
- (a) The sheet: a page list sheet opened while the column's query already matches stays open (the style is blocked), and one closes when the window grows to the column while it is open.
- (b) The cookie parser; a peek is unsaved, overlays and a link folds it; a pin is saved and a link leaves it; every row of the state table, an unpin never landing in a peek; Escape, press outside and focus outside, with an open menu taking Escape first, and with an entry hovered and one focused; focus return; `data-peek` and the gap's class only in peek mode, `data-rail-pin`; the labels; the wide-range choice survives both; the markup pins stay green.
- `app-shell-header-narrow.test.tsx` stays green.

## Verification in a real browser

A harness that renders the shell from the branch's source on the server, hydrates it, and is driven with Playwright in Chromium, Firefox and WebKit: at each threshold and 1px either side, and 768px, `<main>`'s width and the rail, page list and button state; JavaScript off for the first paint and no hydration errors; a non-default browser font size; light and dark; no page list; `defaultOpen={false}`; a classic scrollbar; reduced motion; a small N; a blocked `<style>`. For (b): a peek over a `PageSidebar` and over a grid, Escape, press and focus outside, the pin across a reload, the four combinations of saved state and pin at first paint, with the page list as a column (about 1300px) and without one (about 1100px).

## Docs and release

`docs/components/app-shell.md` (props, the sums, modes, the limits, CSP and `nonce`, the unitless string, the pin), this plan's status, tests. CHANGELOG lines go in each PR's body; the release PR writes the file. Both PRs are additive, so a minor release; a release needs the owner's yes.

## Risks

- The first-paint clamp copies the collapsed look of the rail's inside. A change to those classes must update it; the browser check is the guard, and a test names the slots it selects.
- A `font-size` set on `html` splits the shell's rem widths from the media queries (see Limits).
- Two shells with the same value on one page emit the rule twice: harmless.

## Decisions taken in review

Rail layout only, the tree layout ignores `contentMin`. `collapseBelow: number | string`, number branch unchanged. A plain `<style>`, first child inside the provider, with a `nonce`.
