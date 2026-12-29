# AppShell

`AppShell` from `@ayasofyazilim-clomerce/ui/custom/app-shell` is the frame around an app's signed-in pages: a sidebar of grouped links and folders that collapses to an icon rail (an off-canvas sheet on mobile), a header with a breadcrumb and a search button, a ⌘K / Ctrl+K command menu over the same links plus extra commands, and a slot for the user menu. It is a client component built on `components/sidebar`, `components/breadcrumb` and `components/command`. Every text arrives through props; the library translates nothing.

## When to use

- The frame of a Next.js App Router app, rendered once in the layout that wraps the signed-in pages.
- A nav made of groups of links, flat or nested in folders at any depth, with an optional filter box over the sidebar (`navFilter`).

## Minimal example

The layout reads the saved sidebar state on the server, so the first paint shows the sidebar as the user left it:

```tsx
// app/(app)/layout.tsx
import { cookies } from "next/headers";
import { Frame } from "./frame";

export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const saved = (await cookies()).get("sidebar_state_app-shell")?.value;
  return <Frame defaultOpen={saved !== "false"}>{children}</Frame>;
}
```

```tsx
// app/(app)/frame.tsx
"use client";

import {
  AppShell,
  type AppShellNavGroup,
} from "@ayasofyazilim-clomerce/ui/custom/app-shell";
import { Badge } from "@ayasofyazilim-clomerce/ui/components/badge";
import { FileTextIcon, PlayIcon } from "lucide-react";

export function Frame({
  defaultOpen,
  children,
}: {
  defaultOpen: boolean;
  children: React.ReactNode;
}) {
  const t = useT(); // the app's own translation function
  const nav: AppShellNavGroup[] = [
    {
      id: "workspace",
      label: t("Workspace"),
      items: [
        {
          id: "playground",
          href: "/playground",
          label: t("Playground"),
          icon: <PlayIcon />,
        },
        {
          id: "records",
          href: "/records",
          label: t("Records"),
          icon: <FileTextIcon />,
          badge: <Badge size="sm">{t("Preview")}</Badge>,
          dataAttributes: { "data-tour": "nav-records" },
        },
      ],
    },
  ];

  return (
    <AppShell
      nav={nav}
      brand={<Logo />}
      userMenu={<UserMenu />}
      breadcrumbs={[{ label: t("Workspace") }, { label: t("Playground") }]}
      pageTitle={t("Playground")}
      commands={[
        {
          id: "sign-out",
          label: t("Sign out"),
          group: t("Account"),
          onSelect: signOut,
        },
      ]}
      defaultOpen={defaultOpen}
      labels={{
        search: t("Search…"),
        commandTitle: t("Command menu"),
        // …and the other 15 keys, so no English default shows
      }}
    >
      {children}
    </AppShell>
  );
}
```

## Props

| Prop                  | Type                                          | Default           | Notes                                                                                                                                                                                                                                                         |
| --------------------- | --------------------------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `nav`                 | `AppShellNavGroup[]`                          | required          | `{ id, label, items }`. One sidebar group and one ⌘K group each, in order. A group with no items is left out.                                                                                                                                                 |
| `brand`               | `ReactNode`                                   | required          | Sidebar header. It stays visible in the icon rail, so it must fit 2rem when collapsed.                                                                                                                                                                        |
| `userMenu`            | `ReactNode`                                   | required          | Sidebar footer. Sidebar parts inside it take `name={APP_SHELL_SIDEBAR_NAME}`, exported as `"app-shell"`.                                                                                                                                                                                              |
| `breadcrumbs`         | `AppShellBreadcrumb[]`                        | none              | `{ label, href? }`. The last crumb is the current page (`aria-current="page"`, never a link); the others are links when they have an `href`. Below `sm` only the last one shows. To build the trail from the nav and the path, see [Breadcrumbs](breadcrumbs.md).                                                                              |
| `pageTitle`           | `string`                                      | none              | A visually hidden `<h1>` in the header.                                                                                                                                                                                                                       |
| `headerStart`         | `ReactNode`                                   | none              | Rendered in the header right after the sidebar toggle and its separator, before the breadcrumb, in a `data-slot="app-shell-header-start"` row that does not shrink (`flex shrink-0 items-center gap-2`). A vertical separator follows it when there are breadcrumbs. Use it for a short control such as a scope picker. Nothing renders when absent. |
| `headerContent`       | `ReactNode`                                   | none              | Rendered in the header right after the breadcrumb, in a `min-w-0 flex-auto` flex container that fills the space before `headerActions`. When the row runs out of room it keeps the width its content needs while the breadcrumb is cut, on a desktop too, and below 1024px (`lg`) the rail's `brand` as well; then it shrinks, before the right-hand group. Give content that truncates or scrolls `w-0 grow lg:min-w-40`. Nothing renders when absent. See [A narrow header](#a-narrow-header).                                                                                             |
| `headerActions`       | `ReactNode`                                   | none              | Right side of the header, before the search button. Shrinks only after the brand, the breadcrumb and `headerContent`; then content in it that can wrap or shrink gives way too (`shrink-0`, or `whitespace-nowrap` on text, keeps it as it is). See [A narrow header](#a-narrow-header). |
| `commands`            | `AppShellCommand[]`                           | `[]`              | `{ id, label, group, icon?, keywords?, onSelect }`. Listed in ⌘K after the nav groups, grouped by `group` in first-seen order. `keywords` are extra search terms.                                                                                             |
| `defaultOpen`         | `boolean`                                     | `true`            | The sidebar's state on the first render, server included.                                                                                                                                                                                                     |
| `onOpenChange`        | `(open: boolean) => void`                     | none              | Called after each sidebar change, and also when the mobile sheet opens or closes (with the unchanged value). The library has already written the cookie. Not called for changes on a narrow screen (`railBelow`, or the narrow range of `contentMin`), which are not saved.                         |
| `railBelow`           | `number` (px)                                 | none              | From the mobile breakpoint (768px) up to just below this width, the sidebar shows as the icon rail whatever the saved state is, and opening it there is not saved. See [Narrow screens](#narrow-screens). Passed to `SidebarProvider` as `collapseBelow`. `contentMin` replaces it where it applies. |
| `sidebarCollapse` | `"icon" \| "offcanvas" \| "none"` | `"icon"` | How the sidebar collapses on a desktop: to the icon rail, off the screen, or never. A right sidebar never uses the icon rail. See [Sidebar options](#sidebar-options). |
| `sidebarVariant` | `"sidebar" \| "floating" \| "inset"` | `"sidebar"` | The tree layout's sidebar style. Ignored by the rail layout and with `sidebarCollapse="none"`. See [Sidebar options](#sidebar-options). |
| `sidebarSide` | `"left" \| "right"` | `"left"` | The side of the screen the sidebar is on. See [Sidebar options](#sidebar-options). |
| `navLayout`           | `"tree" \| "rail"`                            | `"tree"`          | `"tree"`: one sidebar with the whole tree. `"rail"`: a full-width header, a rail of the top-level items and a page list for the current one. See [Rail layout](#rail-layout).                                                                                  |
| `pageListFrom`        | `"md" \| "lg" \| "xl" \| "2xl"`               | `"md"`            | With `navLayout="rail"`: the breakpoint from which the page list is a column next to the rail. Below it, from 768px up, a header button opens it in a sheet. See [Rail layout](#rail-layout). `contentMin` replaces it where it applies.                      |
| `contentMin`          | `number` (px)                                 | none              | With `navLayout="rail"`: the width the page (`<main>`) keeps. The rail folds to icons, then the page list folds into its button, early enough that the page is at least this wide, as long as the window has room for it next to the icon rail (next to the open rail with `sidebarCollapse="none"`) (at the browser's default font size). Replaces `railBelow` and `pageListFrom`. A number that is not finite and above 0 counts as not passed. See [Keeping the page wide](#keeping-the-page-wide-contentmin). |
| `nonce`               | `string`                                      | none              | The CSP nonce for the one `<style>` element `contentMin` renders. Without a `contentMin` nothing is rendered. See [Keeping the page wide](#keeping-the-page-wide-contentmin).                                                                                |
| `defaultRailPinned`   | `boolean`                                     | `false`           | With `contentMin` and the icon rail: whether the rail starts pinned open in its narrow range. Read the cookie on the server with `parseRailPin`, so the first paint has the pin. Only the first render reads it. See [Peek and pin](#peek-and-pin). |
| `onRailPinChange`     | `(pinned: boolean) => void`                   | none              | Called after the rail is pinned or unpinned. The shell has already written the cookie from script, which Safari keeps for 7 days: an app that wants it longer sets it from the server here. See [Peek and pin](#peek-and-pin). |
| `currentEntryBadge`   | `boolean`                                     | `true`            | With `navLayout="rail"`: the current entry's name as a badge in the header, after `headerStart`. `false` leaves it out, for an app whose rail already marks the current entry; the page list sheet still names it. |
| `chrome`              | `"default" \| "filled"`                       | `"default"`       | `"filled"` paints the header and the rail (in the tree layout, the whole sidebar) in the theme's chrome colours. See [Filled chrome](#filled-chrome).                                                                                                                      |
| `isActive`            | `(href: string, pathname: string) => boolean` | `matchActiveHref` | Decides the highlighted item. Without it, the item whose `href` is the longest whole-segment prefix of the path is highlighted.                                                                                                                               |
| `navPrefetch`         | `"viewport" \| "intent"`                      | `"viewport"`      | When sidebar links (items, folders and action links) prefetch their page. `"viewport"` is Next's default: every link in view. `"intent"` prefetches only on hover, keyboard focus or touch, so a dynamic app does not render each sidebar page on every load. |
| `onNavigate`          | `(href: string) => void`                      | `router.push`     | Called with the `href` of a nav item chosen in ⌘K, in place of `router.push(href)`. To guard every link of the shell against unsaved work, use `NavigationGuardProvider` instead (see below). Commands and links do not call it.                                                                                 |
| `openFolders`         | `string[]`                                    | none              | The ids of the open folders, controlled. Without it the shell keeps its own state (see [Folders](#folders)).                                                                                                                                                  |
| `onOpenFoldersChange` | `(ids: string[]) => void`                     | none              | Called with the next open folder ids when the user opens or closes a folder or uses expand/collapse all, controlled or not. Not called for the folders the filter opens.                                                                                      |
| `navFilter`           | `boolean`                                     | `false`           | A filter box over the sidebar and, when the nav has folders, an expand/collapse all button. See [Sidebar filter](#sidebar-filter).                                                                                                                            |
| `shortcuts`           | `AppShellShortcuts`                           | none              | User-assigned shortcuts, recorded from ⌘K and fired from anywhere. Nothing changes without it. See [Shortcuts](#shortcuts).                                                                                                                                   |
| `labels`              | `AppShellLabels`                              | English           | See below. Each key falls back to its own default.                                                                                                                                                                                                            |
| `className`           | `string`                                      | none              | Merged onto the outer wrapper.                                                                                                                                                                                                                                |
| `classNames`          | `{ sidebar?, header?, main?, pageList? }`     | none              | Merged onto the sidebar container, the `<header>`, the `<main>` and, in the rail layout, the page list's column.                                                                                                                                               |
| `children`            | `ReactNode`                                   | required          | The page, inside `<main>`.                                                                                                                                                                                                                                    |

`AppShellNavItem` is `{ id, label, href?, icon?, badge?, dataAttributes?, items?, section?, keywords?, actions? }`. `icon` is an element (`<PlayIcon />`), rendered at 16px and hidden from assistive technology. `badge` sits at the right of the label in the sidebar (hidden in the icon rail) and in ⌘K. `dataAttributes` (`{ "data-tour": "…" }`) are spread onto the sidebar link, or onto the toggle of a folder that has no `href`. `items` makes the item a folder (see [Folders](#folders)); `section` is the heading it is listed under inside its module or folder (see [Sections](#sections)); `keywords` are extra terms for the sidebar filter and ⌘K. `actions` puts buttons on the row (see [Item actions](#item-actions)). The active link gets `data-active="true"` and `aria-current="page"`. On mobile, choosing a link closes the sheet.

An item with neither `href` nor `items`, a folder whose items are all left out and that has no `href`, and a group left with no items are not rendered. The app filters by permission before passing `nav`; the shell drops what that leaves empty.

| `labels` key         | Default                                                       | Used for                                                                |
| -------------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `toggleSidebar`      | `"Toggle Sidebar"`                                            | Header trigger (sr-only) and the sidebar rail (`aria-label`).           |
| `search`             | `"Search…"`                                                   | Search button.                                                          |
| `commandTitle`       | `"Command menu"`                                              | ⌘K dialog title (its accessible name) and its result list's label.      |
| `commandPlaceholder` | `"Search pages and commands…"`                                | ⌘K input placeholder and accessible name, and the dialog's description. |
| `commandEmpty`       | `"No results."`                                               | ⌘K empty state.                                                         |
| `commandMore`        | `"Showing 50 of 1,569. Type to narrow the list."`              | `(shown, total) => string`: the line under the ⌘K list when not every match is drawn. |
| `breadcrumb`         | `"Breadcrumb"`                                                | Breadcrumb `<nav>` `aria-label`.                                        |
| `navigation`         | `"Main navigation"`                                           | Sidebar `<nav>` `aria-label` and the mobile sheet description.          |
| `close`              | `"Close"`                                                     | ⌘K close button, and the rail layout's page-list sheet's close button.  |
| `mobileTitle`        | `"Navigation"`                                                | Mobile sheet title.                                                     |
| `filterPlaceholder`  | `"Filter menu…"`                                              | Sidebar filter placeholder and accessible name (`navFilter`).           |
| `expandAll`          | `"Expand all"`                                                | Expand-all button name and tooltip (`navFilter`).                       |
| `collapseAll`        | `"Collapse all"`                                              | Collapse-all button name and tooltip (`navFilter`).                     |
| `moreActions`        | `"More actions"`                                              | The button that opens an item's actions when it has several.            |
| `assignShortcut`     | `"Assign shortcut"`                                           | The ⌘K bar button that records a shortcut (`shortcuts`).                |
| `removeShortcut`     | `"Remove shortcut"`                                           | The ⌘K bar button that removes one (`shortcuts`).                       |
| `pressShortcut`      | `"Press a key combination with Ctrl, Alt or ⌘. Esc cancels."` | Shown while recording (`shortcuts`).                                    |
| `shortcutReserved`   | `"That combination is reserved. Try another."`                | Shown when the pressed combo is reserved (`shortcuts`).                 |
| `collapseRail`       | `"Collapse sidebar"`                                          | The rail's bottom button while it is expanded (`navLayout="rail"`).     |
| `expandRail`         | `"Expand sidebar"`                                            | The rail's bottom button while it is collapsed (`navLayout="rail"`).    |
| `pinRail`            | `"Pin sidebar"`                                               | The rail's bottom button where it pins the rail: the narrow range with `contentMin`. Its visible text and name. |
| `unpinRail`          | `"Unpin sidebar"`                                             | The same button while the rail is pinned.                               |
| `pages`              | `"Pages"`                                                     | The page list's `<nav>`, its header button and its sheet title (rail).  |

The primitives' own English defaults never reach the page: the ⌘K dialog's description, its input's name and its list's label, and the mobile sheet's description all reuse the keys above.

The sidebar filter reuses `commandEmpty` when nothing matches.

Keyboard: ⌘K and Ctrl+K open the menu from anywhere, text fields included; the search button does too. ⌘B / Ctrl+B toggles the sidebar, except while typing in a text field or with `sidebarCollapse="none"` (a sidebar with `collapsible="none"` never toggles). A folder toggle is a button: Enter or Space opens and closes it, and Tab moves into its items. In the filter box, Escape clears the filter.

**⌘K with a large nav.** The menu draws at most 50 of the nav's links and actions: the first 50 before typing, and during a search the 50 best matches, under their groups in the nav's order and best first inside each group. Every entry is searched, so any of them can be found by typing, but the whole nav cannot be scrolled in the menu, and End goes to the last drawn row. While not every match is drawn, a line under the list says so (`commandMore`, a status region). `commands` do not count: all of them are listed before typing, and all that match during a search, after the nav.

## Folders

An item with `items` is a folder, at any depth. A folder without an `href` is one toggle button (`aria-expanded`, `aria-controls`) with a chevron. A folder with an `href` is a link to its own page plus a separate chevron toggle named after the folder. Folder ids are also the keys of `openFolders`, so they must be unique across the whole nav, not just within a group.

```tsx
const nav: AppShellNavGroup[] = [
  {
    id: "operations",
    label: t("Operations"),
    items: [
      {
        id: "refunds",
        label: t("Refunds"),
        icon: <ReceiptIcon />,
        items: [
          { id: "refunds-open", href: "/refunds/open", label: t("Open") },
          {
            id: "refunds-closed",
            href: "/refunds/closed",
            label: t("Closed"),
            keywords: [t("archive")],
          },
        ],
      },
      { id: "invoices", href: "/invoices", label: t("Invoices") },
    ],
  },
];
```

- **Active page.** The active link is the longest whole-segment match (`matchActiveHref`) over every `href` in the tree, folders included, or the ones `isActive` accepts.
- **Open folders, uncontrolled.** The folders above the active page start open, in the server HTML too. When the active page changes (a navigation, or a nav that arrives after a permission check), the folders above it open as well; folders the user opened or closed elsewhere stay as they are.
- **Open folders, controlled.** Pass `openFolders` and update it from `onOpenFoldersChange`. `foldersAbove(nav, pathname, isActive?)` gives the folders above a page, to seed the state or to open them on navigation.
- **Icon rail.** A folder's items have no room in the rail, so choosing a folder there expands the sidebar with the folder open. A folder with an `href` shows its link in the rail; its toggle is hidden there. On a narrow screen (`railBelow`), choosing a link then collapses the sidebar back to the rail.
- **Mobile sheet.** Folders work the same in the sheet and keep their state after it closes. Choosing a link closes the sheet; opening a folder does not.
- **⌘K.** Every link is in the menu under its group with the folders above it (`Operations / Refunds / Open`), folders with an `href` included. An entry is one line: without room its path is cut first, and its name only when it doesn't fit by itself. The labels follow the page's direction, as in the breadcrumb: on a right-to-left page they run from the right, module first, whatever script they are in. Searching a folder's name finds its links, and `keywords` are matched too.

## Sections

An item inside a module or a folder can name a `section`: a heading its siblings with the same text share. Use it when a module has many pages and folders would hide them.

```tsx
{
  id: "hr",
  label: t("Human resources"),
  items: [
    { id: "overview", href: "/hr", label: t("Overview") },
    { id: "employees", href: "/hr/employees", label: t("Employees"), section: t("People") },
    { id: "teams", href: "/hr/teams", label: t("Teams"), section: t("People") },
    { id: "payslips", href: "/hr/payslips", label: t("Payslips"), section: t("Payroll") },
  ],
}
```

```text
Human resources
  Overview
People
  Employees
  Teams
Payroll
  Payslips
```

Three things have similar names: the groups of `nav` head the modules, `section` heads the pages inside one module or folder, and [`PageSidebar`](page-sidebar.md)'s sections are the parts of a single page.

- **Where they show.** In the rail layout's page list and its sheet, in the tree layout and in the phone sheet, at any depth. The rail and the breadcrumb don't show them. Each section is a list named by its heading. The heading is lighter than the module's label, with a thin line after it, and wraps when it is long.
- **Order.** The items without a section come first, then the sections in the order they first appear in `items`. Items of one section are listed together even when they are apart in `items`. So an item without a section that you put last moves to the top; give it a section if it belongs at the end.
- **The page a module opens.** A module without an `href` opens the first page its list shows. An item without a section that moves to the top becomes that page. Give the module an `href` to choose the page yourself.
- **Empty sections.** A heading shows only while one of its items does, so a permission or the filter that takes the items away takes the heading too.
- **Folders.** A folder with a `section` sits under the heading with everything in it. Its items don't inherit the section; they can have sections of their own.
- **Filter and ⌘K.** Both find the items by the heading. ⌘K shows it in the path (`Human resources / People / Employees`, and `Human resources / People / Employees / New` for an action), and lists the items in the same order while its search is empty.
- **On a top-level item** `section` draws nothing, and ⌘K ignores it: the group's `label` is the heading there. The sidebar filter still matches its text, like a keyword.
- **The text is the identity.** Spaces around it are ignored, and a section of only spaces is none. Two sections of one module whose translations are the same become one. Don't save state under the text: it changes with the language.

## Icon rail and narrow screens

- **The rail scrolls.** When the nav is taller than the screen, the icon rail scrolls by wheel, touch and keyboard, without a visible scrollbar, instead of cutting off the items below the fold. This is the `SidebarContent` primitive, so every icon sidebar does it.
- **The current page stays in view.** After each navigation, and when the sidebar collapses to the rail or expands again, the active link is scrolled into view, up or down only: to the nearest edge, as `scrollIntoView({ block: "nearest" })` does, but never sideways, so the icons don't slide while the sidebar expands. In the rail a page inside a folder is hidden, so its top-level row is scrolled instead. Nothing scrolls when no item is active or the active page is inside a closed folder.

### Narrow screens

With many top-level modules the full sidebar takes too much of a laptop or tablet screen. `railBelow` keeps it as the icon rail there:

```tsx
<AppShell railBelow={1280} defaultOpen={defaultOpen} …>
```

- **Narrow** is a width from 768px (where the mobile sheet ends) up to just below `railBelow`. There the sidebar shows as the icon rail whatever the saved state is. Below 768px the mobile sheet is unchanged; from `railBelow` up the saved state applies.
- **Opening it on a narrow screen is not saved.** The toggle, ⌘B / Ctrl+B and a folder in the rail expand the sidebar, but the cookie and `onOpenChange` keep the wide-screen choice. Choosing a link collapses it again. When the screen grows past `railBelow`, the saved state comes back; what was opened on the narrow screen is dropped.
- **First paint.** The server does not know the screen's width, so it renders the saved state (usually expanded). On a narrow screen the page shows that until hydration, then the rail. The sidebar's transitions are off for that change (the wrapper carries `data-sidebar-settling="true"` for two frames), so the sidebar snaps to the rail instead of animating; the moment before hydration cannot be avoided.
- `SidebarProvider` takes the same setting as `collapseBelow`, for every sidebar inside it, and `useSidebar(name)` returns `isNarrow`. `open` and `state` from `useSidebar` are the ones shown, narrow screens included.
- `collapseBelow` is a number of pixels, or a CSS length such as `"calc(1000px + 26.625rem)"`. A number is compared with `window.innerWidth`, as before. A string is the upper bound of a media query, `(48rem <= width < <length>)`, and the browser's answer decides, so it follows the browser's real viewport and the page's media queries agree with it. A string needs a unit: a unitless one such as `"1280"` is not a valid length, the query never matches and the sidebar is never narrow. Use a number for pixels.

### A narrow header

A 375px phone leaves the header about 340px, and long content can fill a desktop header too. When the row runs out of room, it gives way in this order, at any screen width:

1. **The text**: the breadcrumb and, in the rail layout, `brand`, cut with an ellipsis. The page's crumb keeps its full text in the DOM for screen readers, and `pageTitle` stays in the hidden `<h1>`. Next to `headerContent`, from 640px (`sm`), the crumbs before the page go first, the farthest one first and each together with its separator. The page's name keeps 56px, or all of a shorter name, until `headerContent` has given way too. Below 640px it can be cut to nothing. `brand` goes first below 1024px (`lg`); from there, next to `headerContent`, it gives way after it, and before the page's last 56px.
2. **`headerContent`**, which until then keeps the width its content needs. What is in it has to be able to shrink too (see below).
3. **The group on the right**: `headerActions`, the search button and, in the rail layout, `userMenu`. Once `headerContent` has given way too, the group shrinks, and content in it that can wrap or shrink gives way too: a plain `<button>` whose label is not `whitespace-nowrap` wraps to a second line, and an `Input` (it has `min-w-0`) narrows. `Button`, `Badge` and the `LanguageSwitcher` trigger are `whitespace-nowrap` and keep their size. To keep such content as it is, put `shrink-0` on it, or `whitespace-nowrap` on text. A control of yours there can also cut its own label (see below).

A control that cuts its own label, such as a user button with an avatar and a name, needs `shrink` (`Button` has `shrink-0`), a minimum width that fits its padding and the avatar or icon that has to stay whole, and `justify-start`; `truncate` goes on the label. Without the minimum it can shrink to nothing, and its avatar, centred, spills over the controls before it. With it, the label is cut first and, at the minimum, the avatar shows on its own:

```tsx
{/* size="sm" pads 12px a side: 12 + a 24px avatar + 12 = 48px, min-w-12 */}
<Button variant="ghost" size="sm" className="min-w-12 shrink justify-start">
  <Avatar className="size-6">
    <AvatarFallback>{initials}</AvatarFallback>
  </Avatar>
  <span className="truncate">{name}</span>
</Button>
```

A link in `headerContent`, such as a way back to a list, needs `min-w-0 shrink`, with `truncate` on its text and `shrink-0` on its icon. `buttonVariants(...)` includes `shrink-0` and only joins class names, so `shrink` passed to it does not win. Merge the classes with `cn`:

```tsx
<Link
  href="/customers"
  className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "min-w-0 shrink")}
>
  <ChevronLeftIcon className="shrink-0" />
  <span className="truncate">Back to the list</span>
</Link>
```

Content that truncates or scrolls, such as a one-line message or a row of tabs, needs `w-0 grow` and, from `lg`, a minimum width. Its full, uncut width would otherwise count as the room it needs, and cost the trail its earlier crumbs even on a desktop. With `w-0 grow` it takes only the room the breadcrumb leaves. Next to a long trail that can be nothing at all, on a desktop too, so say how much it needs at least there. Below `lg` leave the minimum out: the content can then still end at 0px, but with a minimum it would lie over the next button where the room is not there:

```tsx
<p className="w-0 grow lg:min-w-40 truncate">{message}</p>
<div className="flex w-0 grow lg:min-w-40 gap-1 overflow-x-auto">{tabs}</div>
```

Limits of `headerContent`:

- **Wide content cuts the breadcrumb, on a desktop too**, because the breadcrumb gives way first. The crumbs before the page can go altogether. They stay in the DOM for screen readers, and a link among them shows again while it has the keyboard focus, but a mouse cannot reach it. The page's name keeps 56px from 640px, except where even that does not fit, such as next to an open sidebar below 1024px with a wide control on the right; on a phone it can be cut to nothing. Use `w-0 grow lg:min-w-40` as above, give a field a fixed width such as `<Input className="w-40" />` instead of its default `w-full`, and keep a link's text short.
- **A control on the right that can shrink still squeezes the slot.** `headerContent` gives way before it, so on a small screen (below about 1024px, or wider with a larger root font size), next to a wide user button or an `Input` in `headerActions`, the slot can shrink to nothing, and its content then lies over the next button. Keep the right-hand group small there.
- **Below 1024px, wide content takes the room of `brand`** (rail layout), down to nothing: next to a long message or a row of tabs the brand is lost at these widths. A logo that cannot shrink then lies almost whole under what follows it, and so does a plain text brand; a text brand with `truncate` disappears. A logo can shrink with `min-w-0` instead of `shrink-0`, and `object-contain` on an image: it then covers nothing, but it can shrink to nothing as well. To keep part of the brand in view there, give the content `w-0 grow lg:min-w-40` as above, or keep it short. From 1024px the brand gives way only after `headerContent`.

The shell's own buttons (the sidebar toggle, 28px; the page-list and search buttons, 32px tall) and `headerStart` keep their size. A part that cannot shrink still runs past the screen's edge, so keep the header's parts small below 640px (`sm`): an avatar-only user button, and a language switch in the user menu rather than next to it.

**`headerStart` never shrinks, on purpose**, in both layouts, so a wide control there (a scope picker) pushes the rest of the header out. Give it a maximum width of its own, and `truncate` on its label:

```tsx
headerStart={
  <Button variant="outline" size="sm" className="max-w-32 sm:max-w-56">
    <span className="truncate">{scopeName}</span>
  </Button>
}
```

## Sidebar options

Three props change how the sidebar behaves. Each defaults to today's behaviour. An app usually takes them from its
theme config (`sidebarCollapse`, `sidebarVariant` and `sidebarSide`, which the theme configurator edits).

```tsx
<AppShell sidebarCollapse="offcanvas" sidebarVariant="inset" sidebarSide="right" …>
```

- **`sidebarCollapse="offcanvas"`** slides the whole sidebar off the screen; it does not become icons. The header's
  toggle brings it back; the rail layout shows that toggle on a desktop too, and hides its page list while the rail is
  away. On a narrow screen (`railBelow`) it starts hidden, opening it pushes the page and is not saved, and choosing a
  link hides it again.
- **`sidebarCollapse="none"`** keeps the sidebar open as a column that stays in view while the page scrolls. A desktop
  has no toggle, edge strip or rail toggle, ⌘B / Ctrl+B leaves it alone, and `railBelow` is ignored. A phone still gets
  the sheet. The server renders the column hidden below 768px, so a phone's first paint shows no sidebar until the
  sheet takes over. The column is a single element (`data-slot="sidebar"`) with no `sidebar-container` or
  `sidebar-inner` inside, so a style that targets those slots does not reach it; the filled chrome still colours it.
- **`sidebarVariant`** (tree layout only): `"floating"` draws the sidebar as a rounded, outlined panel; `"inset"` sets
  the page in a rounded panel next to the sidebar, on the sidebar's colour. The rail layout sits under a full-width
  header, so it has no style of its own; a column has none either.
- **`sidebarSide="right"`** puts the sidebar (and in the rail layout, the page list next to it) on the right. The
  sheets open from the right and a row's actions menu opens to the left; the header keeps its toggle at the start.
- **A right sidebar never uses the icon rail.** Its right edge stays put while it shrinks and its rows start at the
  left, so its icons could not stay still. `sidebarCollapse="icon"` renders as `"offcanvas"` there, and a right sidebar
  shows no tooltips.

## Rail layout

`navLayout="rail"` lays the shell out as a module rail and a page list, under a header across the full width:

```tsx
<AppShell nav={nav} navLayout="rail" railBelow={1280} pageListFrom="lg" defaultOpen={defaultOpen} …>
```

- **The header** comes first and spans the width. From the left: the mobile toggle (phones only), the page-list button (see below), `brand`, `headerStart`, the current entry's label as a chip, the breadcrumb and `headerContent`. On the right: `headerActions`, the search button and `userMenu`. `brand` and `userMenu` live in the header here, not in the sidebar, so pass a `userMenu` made for a header: a compact dropdown trigger such as an avatar, not `SidebarMenuButton`s. `headerStart` never shrinks; the right-hand group shrinks only after the brand, the breadcrumb and `headerContent` (see [A narrow header](#a-narrow-header)). The breadcrumb shows the current page at every width, in the room left after `headerStart`, cut with an ellipsis; the crumbs before it show from 1024px (`lg`) and shorten the same way. Below 768px the chip is hidden, and with `headerStart` the brand is too below 640px (`sm`): the phone sheet shows it instead. The brand's slot may shrink, so let a long brand truncate (`min-w-0` and `truncate` inside it).
- **The rail** is the sidebar, under the header. It lists each group's top-level items, with the group's label above them while it is expanded. Expanded it is 13.5rem, with icons and labels. Collapsed it is 4.25rem of icons, and a tooltip names each entry on hover and keyboard focus. The entries sit 1.125rem in from the rail's start side in both states (the middle of the collapsed rail), so they stay still while it collapses or expands. Their labels fade in step with the rail (200ms, linear), and each button resizes at the same pace; with reduced motion both snap. A label is clipped at the button's edge, not ellipsized, so it stays still while the rail moves; keep module names short enough for the expanded rail (about 150px of text). An entry links to its `href`, or to the first page under it, and shows its own `badge`, `actions` (while the rail is expanded, as in the tree's icon rail) and shortcut. Its folders are not in the rail: they are in the page list.
- **The current entry** is the top-level item that is, or holds, the active page: `matchActiveHref` over the whole tree or, with `isActive`, the longest `href` it accepts. It gets `data-active="true"`, and `aria-current="page"` when its own `href` is the page or `aria-current="true"` when it only holds it.
- **The rail's toggle** is a button at its bottom, named `labels.collapseRail` or `labels.expandRail` after the state (`aria-label` and tooltip). Its visible text is always `labels.collapseRail`, since it shows only while the rail is expanded. It, ⌘B / Ctrl+B and the edge strip collapse or expand the rail, saved in the same cookie (`sidebar_state_app-shell`) and reported through `onOpenChange`, as in the tree layout. `railBelow` works as described above: below it the rail is icons, and opening it there is not saved. With `contentMin`, the narrow range has a [peek and a pin](#peek-and-pin) instead, and the button pins.
- **The page list** is a column, 13.125rem wide, next to the rail. It shows the current entry's items under the entry's label, with the tree's folders, badges, actions, filter (`navFilter`) and shortcuts. Its `<nav>` is named `labels.pages`. It has no state of its own: it is always shown when the current entry has items. With no current entry, or one without items (a home page), there is no page list and the page takes the width. It never changes the rail: a folder opened in it opens in place, even while the rail is collapsed, and its rows have no tooltips.
- **Narrow screens.** From `pageListFrom` up the page list is a column. Below it, from 768px up, the column is hidden and a header button (`labels.pages`) opens the list in a sheet over the page. Choosing a page, any other navigation, or a window that grows to `pageListFrom` closes it, and focus goes back to the button. This is a CSS breakpoint, so the server's HTML is right at every width and nothing moves after hydration.
- **The header is 4rem tall** (`h-16`), and the rail and the page list start under it (`top-16`). Keep that height if `classNames.header` changes the header.
- **Phones** (below 768px) have one sheet with `brand` at its top and the whole tree, as in the tree layout: the header's toggle opens it, and there is no page list.

### Keeping the page wide (`contentMin`)

`railBelow` and `pageListFrom` are each a fixed width, so the page is as narrow as the window minus whatever is shown: a window that fits a rail and a page list can leave the page 600px. `contentMin` goes the other way round: say how wide the page must stay, and the shell folds what it has to.

```tsx
<AppShell navLayout="rail" contentMin={1000} defaultOpen={defaultOpen} nonce={nonce} …>
```

With `contentMin={1000}`, at the browser's default font size (16px) and from 768px up:

| Window width | Rail | Page list | The page (`<main>`) |
| --- | --- | --- | --- |
| 1426px and up | expanded (the saved state) | column | at least 1000px |
| 1278px to 1425px | icons | column | at least 1000px |
| 768px to 1277px | icons | in a sheet, from the header button | the rest of the window (700px at 768px, 832px at 900px) |
| below 768px | the phone sheet, as before | none | the whole window |

The sums are widths in rem, so they follow the shell's own widths: the expanded rail is 13.5rem, the icon rail 4.25rem and the page list 13.125rem.

- **The rail shows icons** below `calc(<N>px + 26.625rem)`, the expanded rail plus the page list, and the saved state applies from there up. Narrow is a range, as with `railBelow`: below it opening the rail is not saved, `onOpenChange` is not called and choosing a link folds it again.
- **The page list becomes a column** from `calc(<N>px + 17.375rem)` up, the icon rail plus the page list, and folds into the header's button below it. A rail opened in its narrow range (768px to 1425px for 1000) is a [peek, over the page, or a pin, which pushes it](#peek-and-pin): a peek takes nothing from the page. A pin takes 148px from it, and folds the page list into its button up to the open rail's sum (1426px), so the page is the window minus 216px: 552px at 768px, 884px at 1100px, and 1000px or more from 1216px.
- **Every threshold only applies from 768px up** (`48rem`). A small `contentMin` never shows the page list on a phone.
- **A window's width includes a classic scrollbar**; the thresholds are for the window, so with a 15px scrollbar `<main>` is that much narrower than `contentMin`.
- **First paint.** The server does not know the width, so the shell renders a small `<style>` element that carries the thresholds as media queries: the page list column, its button and the rail's first paint (the rail at icon width, labels and actions hidden) are right in the server's HTML at every width, and nothing moves when the page hydrates.
- **Content Security Policy.** The element is an inline style. Allow inline styles or pass `nonce`, the policy's nonce, and it is set on the element. Blocked, the page still works: the page list stays folded into its button at every width, the rail folds after hydration, and the button opens the sheet, though the first paint can move.
- **With `sidebarCollapse="none"`** the rail never folds, so the page list becomes a column from `calc(<N>px + 26.625rem)`, the open rail plus the list, and there is no clamp. **With `"offcanvas"`, and with a rail on the right** (which renders as `"offcanvas"`), `contentMin` does nothing, and `railBelow` and `pageListFrom` apply as before.
- **Only the rail layout.** `navLayout="tree"` has one sidebar and ignores `contentMin`.
- **It replaces `railBelow` and `pageListFrom`** where it applies: both are ignored.

Limits:

- A media query counts in rem of the browser's default font size, never of `html { font-size }`, while the shell's widths count in rem of `html`. A user's own default font size moves both together, so the sums hold. An app that sets `html { font-size }` to something other than the default does not: at 20px against a 16px default the rail and the page list are 25% wider than the thresholds assume, and `<main>` is about 890px instead of 1000 at the rail's threshold. Keep `html` at the default, or raise `contentMin` by the difference.
- The phone sheet's breakpoint (768px) is a width in pixels in script, while the page list's is in rem, so with a 20px default font the two disagree between 768px and 959px, as they do without `contentMin`.
- Widths set through `classNames` (a wider rail or page list) are not in the sums.
- The rules the shell generates are unlayered, so they beat Tailwind's layered classes: a class an app adds through `classNames.pageList` to change its display, such as `lg:hidden`, does not take effect above the fold while `contentMin` is on.

### Peek and pin

With `contentMin` and the icon rail, the rail opens two ways in its narrow range (768px to 1425px for 1000), and neither changes the wide-screen choice (`defaultOpen`, the `sidebar_state_app-shell` cookie):

- **A peek** opens it over the page, so it takes no width from it: the edge strip and ⌘B / Ctrl+B. It is not saved and `onOpenChange` is not called. A link, Escape, a press or focus outside the rail, the window losing focus (a press inside an iframe never reaches the page) and another page close it. A menu of an entry's actions belongs to the rail: Escape closes the menu first, and a press inside it keeps the peek open. So does the shell's own `SidebarTrigger name="app-shell"` (in `headerActions`, say): a press on it toggles the peek instead of closing it and opening it again. A trigger of a `PageSidebar` has a provider of its own and counts as outside. The shortcut moves focus to the current entry, so Tab reaches the rest of the rail (a Tab out of it closes the peek).
- **Focus when the rail closes.** The rail folds to icons and hides an entry's actions, so focus on one of them would be dropped on the page. When a peek closes, or a pin is undone, with focus in the rail (Escape, ⌘B / Ctrl+B, the edge strip, the window losing focus), focus goes back to where the shortcut found it. With nowhere to go back to (the edge strip opened the peek, or the element is gone or cannot take focus any more) or on something the fold hides, it goes to the rail's button. After an action chosen in an entry's menu, focus goes to the rail's button, unless the action moved it. Focus is left alone where it moved on purpose: a press or focus outside (a press in an iframe included), a dialog that an action opened, the page a link led to. Unpinning from the page does not take focus into the rail.
- **A pin** opens it and pushes the page. The rail's bottom button pins it (`labels.pinRail`; while pinned, `labels.unpinRail`), the cookie `sidebar_pin_app-shell` saves it, and `onRailPinChange` reports it. A link leaves a pinned rail open. The button, the edge strip and ⌘B / Ctrl+B unpin it.

| From | Gesture | To |
| --- | --- | --- |
| icons | the edge strip, ⌘B / Ctrl+B | peek |
| peek | the edge strip, ⌘B / Ctrl+B, Escape, a press or focus outside, a link, another page | icons |
| icons or a peek | the bottom button | pinned, saved. A peek's own state is cleared first, so unpinning never lands in a peek |
| pinned | the bottom button, the edge strip, ⌘B / Ctrl+B | icons, unpinned, saved |
| pinned | a link, Escape, a press or focus outside | stays |
| a peek | the window grows past the rail's threshold, or shrinks to a phone | dropped |
| pinned | the same | the pin is ignored there, and comes back when the window is narrow again |

On a wide screen the bottom button collapses and expands the rail, as before, and the pin is neither read nor changed. The button's visible text and its name are one: `labels.pinRail` or `labels.unpinRail` in the narrow range, since a peek and a pinned rail show it. The server's HTML names a pinned rail's button for the narrow range, where it is made, so its text does not change when the page hydrates there. It has no `aria-pressed`, because its name already changes.

Read the pin on the server, so the first paint has it:

```tsx
import { cookies } from "next/headers";
import { RAIL_PIN_COOKIE, parseRailPin } from "@ayasofyazilim-clomerce/ui/custom/app-shell/rail-pin";

const jar = await cookies();
<AppShell
  navLayout="rail"
  contentMin={1000}
  defaultOpen={jar.get("sidebar_state_app-shell")?.value !== "false"}
  defaultRailPinned={parseRailPin(jar.get(RAIL_PIN_COOKIE)?.value)}
  nonce={nonce}
  …
/>
```

`custom/app-shell/rail-pin` has no `"use client"` and imports nothing, so a server component can use it. `railPinCookie(pinned)` returns the `document.cookie` string the shell writes (`sidebar_pin_app-shell=open; path=/; max-age=31536000; SameSite=Lax`).

- **Safari keeps a cookie that script writes for 7 days.** An app that wants the pin longer sets the cookie itself from the server, with the same name and value (`open` or `none`) and its own `Set-Cookie` attributes, in `onRailPinChange` (a server action).
- **First paint.** The server renders a pinned rail open, whatever the saved wide state is, and does not know the width. Each of the four combinations of the saved wide state and the pin is right in the server's HTML, with scripts off, on both sides of the rail's threshold: in the narrow range a pinned rail is expanded and an unpinned one is icons (as before), and above it a pinned rail with a closed wide state takes the icon look in CSS until the script has measured. The root carries `data-rail-pin="open"` from the pin's state, and `data-rail-wide="closed"` when `defaultOpen` is `false`; both are there only with `contentMin` and an icon rail.
- **Layers.** `<main>` is `isolate` with `contentMin`, so the page's own z-indexes stay inside it and a peeking rail (z-10) opens over them, grids' sticky parts (z-10, z-20) and a `PageSidebar` (z-50 and above) included. The header is z-20. This holds for any `fixed` element that an app renders inside the page without a portal, not only a full-window overlay (`fixed inset-0 z-50`): where it overlaps the header or the rail, it is under them. Portal it, as the library's dialogs and sheets do. `FeedbackLauncher` is one: rendered inside the page, its `bottom-left`, `top-left` and `top-right` placements are covered by the rail or the header with `contentMin`. Render it outside the shell, or keep the default `bottom-right`.
- **Accepted limits.** Pressing ⌘B / Ctrl+B twice on a pinned rail ends in a peek, not a pin: the first press unpins it. A tap on the edge strip peeks; the bottom button pins. A pinned rail leaves `<main>` 552px at 768px.
- `SidebarProvider` takes `narrowOpen` for this: `"push"` (the default) is today's behaviour, `"peek"` opens a sidebar over the page and `"pinned"` keeps it open in the narrow range and reports a toggle through `onNarrowToggle(name)` instead of changing it. `useSidebar(name)` also returns `peek`. `AppShell` sets them itself.

### Filled chrome

`chrome="filled"` fills the header and the rail (in the tree layout, the whole sidebar) with a brand colour, for an app whose frame should carry its brand. The page list and the pages stay light:

```tsx
<AppShell nav={nav} navLayout="rail" chrome="filled" …>
```

- **Colours come from theme tokens**, defined in `globals.css` for light and dark. Set them in the app's theme:

  | Token | What |
  |---|---|
  | `--chrome` / `--chrome-foreground` | the header's and the rail's fill, and their text and icons |
  | `--chrome-highlight` / `--chrome-highlight-foreground` | the 2px line under the header, the current entry's chip, and any primary or secondary element in the header or the rail (a count badge, a primary button) |
  | `--chrome-line` | optional: the 2px line under the header, when it differs from the highlight; without it the line takes `--chrome-highlight` |
  | `--chrome-canvas` | the page area behind the content |
  | `--chrome-rail` | optional: the fill of the rail and of the tree layout's sidebar, when it differs from the header's; without it they take `--chrome` |

  Keep `--chrome-foreground` on `--chrome`, and `--chrome-highlight-foreground` on `--chrome-highlight`, at 4.5:1 or more in both themes.
- **The header's and the rail's contents follow** through the `chrome-surface` utility (`chrome-rail` on the rail, the same on `--chrome-rail`): inside it `--background`, `--foreground`, `--muted-foreground`, `--accent`, `--border`, `--input`, `--ring` and the `--sidebar-*` tokens are mixed from the chrome colours, and `--primary` and `--secondary` become the highlight. So the search button, the breadcrumb, the rail's active entry (a lighter square) and the app's own `headerStart`, `headerActions` and `userMenu` read on the fill without changes. Menus, popovers and dialogs open in portals and keep the page's colours. An element of the app's own can use `chrome-surface` too.
- **The page canvas follows too** (light mode). The canvas is the theme's own gray (`--chrome-canvas`, by default the
  base's `muted`), which is also what `--muted`, `--accent` and `--secondary` are, so a tab track, a selected toggle, a
  hover or a secondary badge drawn with them would vanish on it, and the controls that are transparent (a form field, a
  table, an outline badge or toggle) would show the gray through. Inside the page area (`sidebar-inset`) the library
  therefore re-points the tokens, from the canvas, `--foreground` and the page's muted text, so it follows any base
  colour: `--muted`, `--accent` and `--secondary` become the canvas one step towards the text (94% canvas), and
  `--muted-foreground` moves 25% towards the text so it keeps 4.5:1 on that fill. The `--field` token, transparent by
  default, becomes `--card`. Input, Textarea, Select, InputGroup, Table, the outline Badge and Toggle, the date
  picker and TagInput are filled with `bg-field`, so a field is a white well on the gray page, and still transparent
  anywhere else. An app's own background class on any of them wins over `bg-field`. Dark mode, the default header and
  rail, and the portals (menus, dialogs) are unchanged. A panel of the app's own on the canvas, such as a summary strip
  or a side list, takes `bg-card` and a border like a card.
- **The attribute.** `chrome="filled"` sets `data-app-shell-chrome="filled"` on the shell's root. An element the app wraps the shell in can carry that attribute instead, with the same effect, when the code that renders `AppShell` is not the app's own. The app's header content can adapt to it with `in-data-[app-shell-chrome=filled]:…`, for example to swap a logo for its light version.
- **The tree layout** fills its header the same way, and its whole sidebar through the `chrome-sidebar` utility: the
  brand, the filter field, the entries, their actions and the user menu, open or as icons, on either side, in every
  `sidebarCollapse`. The sidebar takes `--chrome-rail`, else `--chrome`, and mixes its hovers, the current entry and its
  muted text from that same fill, so they keep 4.5:1 on every theme palette. With `sidebarVariant="floating"` the canvas
  shows around the panel; with `"inset"` the sidebar's fill frames the page.
- **Status badges in the tree's filled sidebar are solid.** `Badge` in `destructive`, `warning`, `success` or `info` is a
  pale tint elsewhere, which does not read on a fill. In the filled sidebar and its sheet it takes the full status colour
  with a text of 4.5:1 or more, light and dark, so an entry's `badge` needs no style of its own; a class on the badge
  still wins. An app that changes `--destructive`, `--warning`, `--success` or `--info` sets the matching
  `--destructive-solid-text` (and so on) where that text no longer reads on it. The header and the rail layout keep the
  tints, which can be hard to read there: use `default` or `secondary` (the highlight) or a class of your own. A surface of the app's own can do the same: set `--badge-warning` and `--badge-warning-text` on it.
- **Phones.** The header stays filled. The tree layout's sheet is filled too when the prop is set: it opens in a portal,
  so its contents carry the attribute themselves, and a brand that reads `in-data-[app-shell-chrome=filled]:…` adapts
  there. The rail layout's sheet keeps the page's colours. With the attribute on an element of the app's own instead of
  the prop, the tree's sheet is filled only if that element is `body` or `html`.
- **From a theme config.** `chromeColor: "primary"` in a `ThemeConfig` (ThemeConfigurator's Header and rail) makes
  `themeConfigToCss` write these tokens from the theme's primary colour, with an optional `chromeHighlight`. The app
  still turns the fill on: `chrome={config.chromeColor === "primary" ? "filled" : "default"}`. See
  [ThemeConfigurator](./theme-configurator.md#header-and-rail-colour).

## Item actions

`actions` on an item (`AppShellNavAction[]`) are things to do with it: `{ id, label, description?, icon?, href?, onSelect?, dataAttributes? }`. An action with an `href` is a link; otherwise choosing it calls `onSelect`.

```tsx
{
  id: "orders",
  href: "/orders",
  label: t("Orders"),
  actions: [
    { id: "orders-new", label: t("New order"), href: "/orders/new", icon: <PlusIcon /> },
    { id: "orders-import", label: t("Import orders"), onSelect: openImport },
  ],
}
```

- **One action** is a small button at the right of the row: a link when it has an `href`, a button otherwise. Its `label` is its accessible name and tooltip. Without an `icon` it shows a plus.
- **Several actions** sit behind a "more" button (`labels.moreActions`) that opens a dropdown menu with the item's label as its heading, then each action's icon, label and `description`. The menu is keyboard-operable (Enter or Space opens it, the arrow keys move, Enter chooses).
- Folders take actions too, on their own row; on a folder with an `href` the actions sit left of the chevron. A badge moves left of the actions.
- **Icon rail.** The row buttons are hidden there, like every sidebar row action; the actions stay reachable through ⌘K.
- **Mobile sheet.** The buttons and the dropdown work in the sheet, and choosing an action closes it.
- **⌘K** lists each action right after its item, as `Orders / New order`. A link action navigates (through `onNavigate` when given); an `onSelect` action runs. `description` is matched by the search.
- `dataAttributes` are spread onto the action's button, link or menu entry, for e2e selectors.

Keep action ids unique across the whole nav.

## Shortcuts

With `shortcuts`, a user assigns their own key combinations to nav links and item actions from the ⌘K menu, and presses them anywhere to go there or run the action. The shell keeps no state of its own: `shortcuts` is `{ value, onChange, reserved? }`, where `value` maps `item:<id>` (a nav item) and `action:<id>` (an item action) to a combo such as `"ctrl+shift+h"`. Item and action ids must be unique across the whole nav for this.

```tsx
import { AppShell, useStoredShortcuts } from "@ayasofyazilim-clomerce/ui/custom/app-shell";

const shortcuts = useStoredShortcuts(); // localStorage, this browser only

<AppShell nav={nav} shortcuts={shortcuts} labels={{ assignShortcut: t("Assign shortcut") }} …>
```

- **Assigning.** Under the ⌘K list a bar names the highlighted link or action and offers **Assign shortcut** (and **Remove shortcut** when it has one). Tab moves from the search box to the bar, so the keyboard never needs buttons inside the options. Pressing **Assign shortcut** starts recording (`aria-pressed="true"`, with `pressShortcut` in a status region): the next combo with Ctrl, Alt or ⌘ is assigned and taken from any entry that had it. Escape, or pressing the button again, cancels without closing the menu. Lone modifiers and keys without Ctrl, Alt or ⌘ are ignored.
- **Reserved combos are refused** with `shortcutReserved` in an alert: ⌘K / Ctrl+K with any other modifier, ⌘B / Ctrl+B (the sidebar), the browser's own (tabs, windows, address bar, find, history, downloads, editing, print, save, zoom, reload, back and forward, dev tools; `RESERVED_SHORTCUTS`), and the app's `reserved` list (written any way, `"Shift+Alt+X"` included).
- **Showing.** ⌘K shows each assigned combo as keys on its entry, and the entry and its sidebar link or action button carry `aria-keyshortcuts` (`Control+Shift+H`).
- **Firing.** A combo fires its link (through `onNavigate` when given) or its action from anywhere, text fields included, and closes ⌘K if it is open. It does not fire while recording, for a press the page already handled (`defaultPrevented`), for a reserved combo, or for a key whose item is not in the nav (a permission took it away; the key is kept for when it comes back).
- **Keys.** Letters and digits come from the physical key (`event.code`), so Alt on a Mac or another keyboard layout does not change the combo; AltGr and text being composed never count.

`useStoredShortcuts(storageKey = "app-shell-shortcuts")` returns a stable `AppShellShortcuts` kept in `localStorage`. The server and the first client render see no shortcuts, so hydration matches, and the stored ones arrive right after; other tabs follow changes. Unreadable or malformed data reads as none; if storage throws (private mode, a full quota), shortcuts live in memory until the page reloads. It never prunes keys. An app that stored shortcuts under another key passes that key to keep them.

## Sidebar filter

With `navFilter`, a filter box sits at the top of the sidebar (hidden in the icon rail).

- From two characters, the sidebar shows only the items whose label, `section` or `keywords` contain the text, ignoring case and accents (`istanbul` finds `İstanbul`). A match keeps the folders above it, and a matching folder keeps all its items. Groups with nothing left disappear.
- The folders the filter shows are open for display only: `onOpenFoldersChange` is not called, and clearing the filter brings back the folders as they were.
- Escape clears the filter.
- The expand/collapse all button, shown when the nav has folders, closes every folder when any is open and opens them all otherwise. It is disabled while filtering.

Also exported from the same path:

- `matchActiveHref(hrefs, pathname)`: the default active-item rule. It returns the `href` (exactly as given) that is the longest whole-segment prefix of `pathname`, or `null`. `/playground` matches `/playground/x` but not `/playground-x`; query strings, hashes and trailing slashes are ignored; `/` matches only `/`.
- `useAppShellNavigate()`: `(href) => router.push(href)`, the navigation the ⌘K menu uses when no `onNavigate` is given. Inside a `NavigationGuardProvider` it asks first while a guard is on. An `onNavigate` that decides to go ahead calls it (or its own `router.push`).
- `foldersAbove(nav, pathname, isActive?)`: the ids of the folders above the active page, outermost first. `filterNav(nav, query)`: the nav as the sidebar filter shows it, or `null` below two characters. Both are pure; a Server Component imports them from `@ayasofyazilim-clomerce/ui/custom/app-shell/nav-tree`, which also has `pruneNav`, `walkNav`, `navHrefs`, `navFolderIds`, `isNavFolder`, `foldNavText`, `currentEntry` and `firstHref`. `firstHref(item)` follows the order the nav shows ([Sections](#sections)), also for a nav you have not pruned; `walkNav` and `navHrefs` keep the order you gave.
- `pathOf(url)`, from `@ayasofyazilim-clomerce/ui/custom/app-shell/match-active-href` only (not this path): the path of a URL, without its query string, hash or trailing slash (the helper `matchActiveHref` uses).
- `useStoredShortcuts(storageKey?)` and `DEFAULT_SHORTCUTS_STORAGE_KEY` (see [Shortcuts](#shortcuts)), and the pure helpers `shortcutFromEvent`, `normalizeShortcut`, `isReservedShortcut`, `formatShortcut` and `RESERVED_SHORTCUTS`. The helpers are also importable from a Server Component through `@ayasofyazilim-clomerce/ui/custom/app-shell/shortcuts`, with `ariaKeyShortcut`, `itemShortcutKey` and `actionShortcutKey`.
- The types `AppShellProps`, `AppShellShortcuts`, `AppShellNavGroup`, `AppShellNavItem`, `AppShellNavAction`, `AppShellCommand`, `AppShellBreadcrumb` and `AppShellLabels`.

## Common mistakes

- **Reading the wrong cookie.** The sidebar is named `app-shell`, so its state is in `sidebar_state_app-shell` (`"true"` or `"false"`). A missing cookie means open. Not passing it as `defaultOpen` makes a collapsed sidebar flash open on every load.
- **Calling `matchActiveHref` from a Server Component through `@ayasofyazilim-clomerce/ui/custom/app-shell`.** That entry is a client module, so its non-component exports are client references on the server. Import it from `@ayasofyazilim-clomerce/ui/custom/app-shell/match-active-href` instead.
- **Guarding only some links against unsaved work.** Wrap the shell in `NavigationGuardProvider` and call `useNavigationGuard({ when: dirty })` in the page ([NavigationGuard](navigation-guard.md)). The shell then asks before its sidebar links and actions, its breadcrumb links, ⌘K and shortcuts leave the page. `brand`, `userMenu`, `headerContent` and `headerActions` are your own nodes: their links use `useGuardedNavigation()` themselves.
- **Expecting aliases to highlight on their own.** A route that should highlight another item (`/runs` for a Traces item) needs `isActive`.
- **Binding ⌘K or Ctrl+K in a page.** The shell claims it on `document` and prevents the default, so a page's own binding fights it. Give the page another key.
- **Passing the icon component instead of an element.** `icon={<PlayIcon />}`, not `icon={PlayIcon}`.
- **Reusing a folder id.** `openFolders` holds folder ids, so two folders with the same id open and close together. Make folder ids unique across the whole nav.
- **Reading `item.href` as a `string`.** It is optional since folders came in. Code that only builds items is unaffected; code that reads `href` from an `AppShellNavItem` must handle `undefined`.
- **Repeating a label within a group.** ⌘K matches and selects entries by group label, path (folders and sections) and item label, so two entries with all three the same highlight together. That includes a section and an unsectioned folder with the same name, each with a page of the same name.
- **Long badges next to long labels.** The sidebar badge sits over the right edge of the link; keep it short (`Badge size="sm"`).
- **Charts that stutter while the sidebar slides.** Collapsing or expanding the sidebar resizes the page on every frame
  for 200 ms, and a chart redraws on each one, which costs frames. `resizeDelay` (on `ChartContainer` and the charts in
  `custom/charts`) makes the chart redraw once instead: `300` waits out the slide, so the slide runs smoothly and the
  chart redraws about 100 ms after it ends. Until then it shows its previous drawing: scaled down in a narrower
  container, or at its old size with space beside it in a wider one. On a page whose chart grid changes its number of
  columns with the page width, a chart can grow from half the page to all of it, and then shows at about a third of
  its final size for that moment before it fills in. Weigh that against the stutter, page by page.
- **A second `<main>` in a page.** The shell's content area is the page's one `main` landmark. For a page's own sidebar (a record's section menu), use [PageSidebar](page-sidebar.md), which keeps its inset and content area `<div>`s. A sidebar built from the primitives renders its inset with `<SidebarInset asChild><div>…</div></SidebarInset>`, and its own content area as a `<div>`, not a `<main>`.
