# AppShell: a rail layout with a page list

**Status:** approved by the consuming product's owner on 2026-12-11. This file records the library side.

## Goal

Some apps want module navigation as two columns instead of one tree. A rail of the top-level entries sits at the far
left, and a list of the current entry's pages sits next to it, under a header that spans the full width. `AppShell`
gets this as an opt-in layout. The default tree layout must render exactly as before.

Acceptance:

- `navLayout="rail"`, opt-in. `"tree"` stays the default, and its markup is pinned by a test captured on `main` at
  0.7.2.
- The header comes first and spans the full width. On the left: `brand`, `headerStart`, the current entry as a chip,
  the breadcrumb and `headerContent`. On the right: `headerActions`, search and `userMenu`.
- The rail shows each group's top-level items. Expanded, it is 13.5rem with labels; collapsed, it is 4.25rem of icons
  with tooltips. It has a toggle at its bottom and is saved in the existing cookie. An entry opens its `href`, or the
  first page under it.
- The page list is 13.125rem wide and shows the current entry's items with the tree's own renderer. There is none for
  an entry without items, and it has no saved state.
- Narrow screens: `railBelow` works as before. Below `pageListFrom`, a header button opens the page list in a sheet.
  Phones get one sheet with the whole tree.
- All new texts come in through `labels`.

## Approach

- **No second `Sidebar` for the page list.** Every collapsible `Sidebar` is `fixed` at `left-0`, so a second one
  would sit over the rail. ⌘B toggles every registered sidebar, and a registered one also writes a cookie. The page
  list is therefore a plain sticky column (`top-16`, `h-[calc(100svh-4rem)]`) inside the same provider. That way ⌘B
  toggles only the rail, with no new provider option.
- **The rows learn their placement.** `NavTreeState` gains `tooltips` and `ariaCurrent`, and `AppShellNav` gains
  `placement: "sidebar" | "pageList"`. In the page list, the tree never reads or changes the sidebar's state: a
  folder never expands a collapsed rail. Its rows have no tooltips.
- **The rail reuses `NavLinkRow`.** Each entry renders as a top-level link to `firstHref(item)`, without its items.
  Its own actions stay, shown while the rail is expanded. The current entry gets `aria-current="true"` when it holds
  the page, and `"page"` when its own `href` is the page.
- **`pageListFrom` is a Tailwind breakpoint, not a number.** Literal classes (`lg:flex`,
  `hidden md:inline-flex lg:hidden`) make the server's HTML right at every width. There is no measurement, and
  nothing moves after hydration. `railBelow` keeps its number and its measurement.
- **The header uses `sidebar-16`'s pattern.** The provider becomes `flex-col` with the header first. The rail
  container is moved under the header (`top-16`, `h-[calc(100svh-4rem)]`), and the widths are set through the
  provider's `--sidebar-width` and `--sidebar-width-icon`.

## OSS used

- The library's own `Sidebar` primitives: `collapsible="icon"`, the tooltip of `SidebarMenuButton`, the cookie,
  `collapseBelow`, and the mobile sheet. Also `Sheet` (the narrow-screen page list), `Badge` (the chip) and `Button`.
- shadcn/ui's `sidebar-16` block, for the header above the sidebar.

## Custom code

- `RailNav`, `RailToggle`, `RailSidebarBody` and the rail frame in `AppShell`: about 300 lines.
- `firstHref` and `currentEntry` in `nav-tree.ts`: about 25 lines.

No primitive offers a two-level rail fed from one nav tree. shadcn's `sidebar-09` nests two sidebars, but its icons
have no labels, and collapsing it hides the second column.

## Files

- `src/custom/app-shell/index.tsx`, `types.ts` and `nav-tree.ts`.
- `docs/components/app-shell.md`.
- New tests: `src/test/app-shell-rail.test.tsx` and `src/test/app-shell-tree-markup.test.tsx` (the pin).
- `src/test/app-shell-render.test.tsx`: its full-label fixtures gain the new keys.

## Risks

- **The default layout changes by accident.** Both markup pins guard it: flat (0.3.0) and tree (0.7.2).
- **The page list clobbers the rail's saved state.** It has no `Sidebar` and never calls `setOpen`. A test opens a
  folder in it while the rail is collapsed, and checks that `onOpenChange` stays uncalled and the cookie stays
  unwritten.
- **Sticky positioning in real browsers.** jsdom has no layout, so the consuming app checks this live at 1440, 1100,
  900 and 375 px, in light and dark.

## Verification

- `src/test/app-shell-rail.test.tsx`: the header order and width; the rail's entries, its current entry and toggle,
  and ⌘B; the page list for each entry, none for home-like entries, the folder test above, and no tooltips; the
  `pageListFrom` classes and the sheet; labels; and the phone sheet with the whole tree.
- The library's checks (`lint`, `type-check`, `test`, `build`) and an independent verifier review.
- A live check in a consuming app before the release.
