# AppShell: `contentMin`, folds that keep the page wide enough

**Status:** plan for review, 2026-12-23. Two PRs, the second from `main` after the first merges: (a) the folds, (b) the pin.

## Goal

An app that wants its page to stay at least N px wide has to guess today. `railBelow` (a px number, measured in JS) and `pageListFrom` (a Tailwind breakpoint) know nothing of each other, nor of the widths the shell owns: the rail (13.5rem expanded, 4.25rem as icons) and the page list (13.125rem). `contentMin` takes the wanted width and folds the shell's parts in this order:

1. the expanded rail shows icons only,
2. the page list folds behind its header button.

Opt-in. **Without `contentMin`, markup, CSS and cookies are exactly today's**, proved by a test.

**N is the width of `<main>`** (the border box, its own padding included), worked out from the window width with media queries. A window-width query includes a classic scrollbar, so `<main>` can be up to a scrollbar's width under N at a threshold; the docs say so.

## Thresholds

The shell's widths are rem, so the thresholds are `Npx + rem` sums, and they follow the browser's default font size as Tailwind's breakpoints do. Below `48rem` (`md`, where the phone sheet takes over) nothing changes. With N = 1000 at a 16px font:

| Fold | Below this window width | Sum | Window |
| --- | --- | --- | --- |
| Rail shows icons | `calc(Npx + 26.625rem)` | rail expanded + page list | 1426px |
| Page list folds, rail as icons | `calc(Npx + 17.375rem)` | rail icons + page list | 1278px |
| Page list folds, rail kept open | `calc(Npx + 26.625rem)` | rail expanded + page list | 1426px |

The rail's threshold counts the page list even when the current entry has none, so one window width gives one answer and the rail never flips between pages.

"Rail kept open" is `sidebarCollapse="none"`, and in (b) a pinned rail.

## Modes

Applies to `navLayout="rail"` only: the page list exists there. The tree layout keeps `railBelow`.

| `sidebarCollapse` | Rail | Page list |
| --- | --- | --- |
| `"icon"` (default, left side) | folds by `contentMin` | folds by `contentMin` |
| `"none"` | always open, no fold | folds at the rail-kept-open sum |
| `"offcanvas"`, or `"icon"` on the right (it renders as `"offcanvas"`) | `contentMin` does nothing: `railBelow` as today | `pageListFrom` as today |

Passing both `contentMin` and `railBelow`/`pageListFrom` is allowed: `contentMin` governs where it applies, the old props where it does not.

## Design (a)

**One place for the widths.** `app-shell/rail-widths.ts` holds the numbers (`13.5`, `4.25`, `13.125`). `RAIL_WIDTHS` is built from them, a pure `contentMinFolds(contentMin)` returns the three sums, and a test pins the page list's `w-[13.125rem]` class to the constant (a Tailwind class cannot be interpolated). `contentMin` must be a finite number above 0; anything else counts as not passed.

**The rail (JS).** `SidebarProvider.collapseBelow` becomes `number | string`. A number keeps today's path unchanged. A string is a CSS length: the provider listens to `matchMedia("(48rem <= width < <length>)")` and `matches` decides, not `window.innerWidth`, so a rem sum follows the font size. AppShell passes `calc(Npx + 26.625rem)` for `"icon"` mode. That keeps the change in `components/sidebar.tsx` small and generic (it is used outside the shell); the shell's meaning stays in app-shell.

**The page list and its header button (CSS).** A pixel value from a prop cannot be a Tailwind class, and `var()` does not work in a media condition, so AppShell renders one generated `<style>` (precedent: `components/chart.tsx`), scoped by an attribute on the shell's root that carries the value, not by `useId`:

```css
@media (width >= calc(1000px + 17.375rem)) {
  [data-app-shell-content-min="1000"] [data-slot="app-shell-page-list"] { display: flex; }
}
@media (48rem <= width < calc(1000px + 17.375rem)) {
  [data-app-shell-content-min="1000"] [data-slot="app-shell-page-list-button"] { display: inline-flex; }
}
```

Only a number reaches the CSS text. The page list and the button then carry plain `hidden`: their `md:flex`, `lg:hidden` classes are replaced, not left beside the rule, or a leftover breakpoint class would show the column below the threshold. The rule is unlayered, so it wins over Tailwind's layered `hidden`. `PageListSheet` closes itself with the same threshold, through `useMediaQuery`. Under a Content-Security-Policy the `<style>` needs inline styles allowed; the docs say so.

**First paint.** The server cannot know the width, and the rail's fold is JS: from 768px to the rail's threshold the server renders the saved state (open by default), and hydration then snaps the rail to icons. The wrapper already carries `data-sidebar-settling="true"` from the server whenever `collapseBelow` is set. In the same `<style>`, a media rule on it sets `--sidebar-width` to the icon width (`!important`: the variable is an inline style) and gives the rail's inside the collapsed look (group labels, entry labels, actions), so nothing shifts when JS arrives. No width cookie: it would be shared by every window and go stale. Acceptance, in a real browser with JavaScript off and on: the rail, page list and `<main>` boxes and the icons' positions agree to 1px at every width from 768px up to the rail's threshold.

## Design (b): the pin

A narrow rail today opens as a push and is not saved. With `contentMin` two gestures separate:

- **Peek** (rail edge, Ctrl/Cmd+B, a folder in the rail): as today, unsaved, folds after a link, but it opens **over** the page: while it is a peek the gap element keeps the icon width, so `<main>` does not shrink.
- **Pin**: the toggle at the rail's bottom. In the narrow range it pins the rail open, or back to icons, and is saved. A pinned rail is not folded by a link. The page list then folds at the rail-kept-open sum.

Two choices that never destroy each other: from the rail's threshold up, the saved open/collapsed boolean (`sidebar_state_<name>`) works exactly as today and is neither migrated nor cleared; below it, the pin is its own cookie, `sidebar_pin_<name>` (`none` or `open`, one year). Widening shows the wide choice, narrowing brings the pin back. A phone keeps the sheet.

API: `defaultRailPinned` (the server-read value), `onRailPinChange`, and a server-safe module `custom/app-shell/rail-pin` (no `"use client"`, so a server component can import it) exporting the cookie name and `parseRailPin(value)`; an invalid value counts as no pin. The provider gets one generic, optional prop, `pinnedNarrow`: sidebars stay open in the narrow range, a link does not fold them. The pin's state, cookie and labels live in app-shell. The root gets `data-rail-pin="open"` from React state, so the page list, its button and the sheet pick the right threshold without `:has()`; the first-paint rule leaves a pinned rail alone. New labels `pinRail` and `unpinRail` (English defaults) name the toggle in the narrow range, with `aria-pressed`.

## Tests

- The folds: `contentMinFolds` for 1000 and a fractional value; invalid values (0, negative, `NaN`, `Infinity`, a string) count as not passed; the generated CSS as exact strings.
- Unchanged: the existing markup pins stay green; a new test renders every layout and mode without `contentMin` and checks no `<style>`, no new attribute and no changed class, and with `offcanvas` / the tree layout that `contentMin` changes nothing.
- The rail: with a length string, `matchMedia` is called with the query and `matches` decides; the change event flips it; `railBelow` as a number is untouched (the existing state tests).
- Server render (`renderToString`): the attribute, the `<style>`, `data-sidebar-settling="true"`, and none of the old breakpoint classes.
- (b): the cookie parser; a peek is unsaved and a link folds it; a pin is saved and a link leaves it; the toggle's name and `aria-pressed`; `data-rail-pin`; the narrow gap keeps the icon width during a peek; an unpin restores icons; the wide-range choice survives both.
- `app-shell-header-narrow.test.tsx` stays green.

## Verification in a real browser

A consuming app built against a packed build of the branch (`next build` then `next start`), the shell with `contentMin={1000}`: at each threshold and 1px either side (and 768px), `<main>`'s width and the rail, page list and button state; JavaScript off for the first paint; one non-default browser font size; light and dark; Firefox for the `calc()` media queries (Chrome-family measured too). The Tailwind build also checked: no `md:flex`-style class left on the two elements.

## Docs and release

`docs/components/app-shell.md` (props, the sums, modes, CSP, the scrollbar note, the pin), this plan's status, tests. CHANGELOG lines go in each PR's body; the release PR writes the file. Both props are additive, so a minor release; a release needs the owner's yes.

## Risks

- The first-paint clamp copies the collapsed look of the rail's inside. A change to those classes must update it; a test names the slots it selects, and the browser check is the guard.
- Firefox and Safari `calc()` in a range media query: checked in Firefox before the first PR merges; Safari not tested here.
- A `font-size` set on `html` splits the shell's rem widths from the media queries (they follow the browser's default). The docs say so.
- Two shells with the same value on one page emit the rule twice: harmless.

## Questions for review

1. Rail layout only (proposed), or the tree layout too? The tree needs one more sum (its 16rem sidebar and 3rem icons).
2. `collapseBelow: number | string` (proposed) or a separate prop?
3. A plain `<style>` (proposed, as `chart.tsx`) or React 19's hoisted `<style href precedence>`?
