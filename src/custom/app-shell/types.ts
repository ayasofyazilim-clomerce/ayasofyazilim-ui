import type * as React from "react";

/** One link or folder in the sidebar and in the ⌘K menu. */
export type AppShellNavItem = {
  /**
   * Stable key, unique within its group. A folder's id is also its key in
   * `openFolders`, so folder ids must be unique across the whole nav.
   */
  id: string;
  /**
   * The page the item links to. A folder (an item with `items`) may have
   * none; a folder that has one is a link with a separate toggle.
   */
  href?: string;
  label: string;
  /** Decorative: rendered inside an `aria-hidden` wrapper, sized to 16px. */
  icon?: React.ReactNode;
  /** Shown next to the label, in the sidebar and in the ⌘K menu. */
  badge?: React.ReactNode;
  /** Spread onto the link or the folder's toggle (for example `data-tour` anchors). */
  dataAttributes?: Record<`data-${string}`, string>;
  /**
   * Makes the item a collapsible folder of these items, at any depth. A
   * folder with no items and no `href` is left out, like an empty group.
   */
  items?: AppShellNavItem[];
  /**
   * Heading the item is listed under, among the items of its module or folder,
   * already translated. Items with the same text are one section. The items
   * without a section come first, so one given after a section moves up, and a
   * module without an `href` then opens that page. The sidebar filter and ⌘K
   * find the item by it. On a top-level item it draws nothing: the group's
   * `label` is the heading there.
   */
  section?: string;
  /** Extra terms matched by the sidebar filter and the ⌘K search. */
  keywords?: string[];
  /**
   * Things to do with the item, on its row and in ⌘K under it: one action is
   * a button on the row, several are a dropdown behind a "more" button.
   */
  actions?: AppShellNavAction[];
};

/** Something to do with a nav item: a link (`href`) or a callback (`onSelect`). */
export type AppShellNavAction = {
  /** Stable key. Unique across the whole nav once shortcuts use it. */
  id: string;
  /** The button's accessible name and tooltip, or the dropdown entry. */
  label: string;
  /** A second line under the label in the dropdown, and a ⌘K search term. */
  description?: string;
  /** Decorative, sized to 16px. A single action without one shows a plus. */
  icon?: React.ReactNode;
  /** Where the action goes. Takes precedence over `onSelect`. */
  href?: string;
  /** Runs when the action is chosen and has no `href`. */
  onSelect?: () => void;
  /** Spread onto the action's button, link or dropdown entry. */
  dataAttributes?: Record<`data-${string}`, string>;
};

/** A labelled section of the sidebar and of the ⌘K menu. */
export type AppShellNavGroup = {
  id: string;
  label: string;
  items: AppShellNavItem[];
};

/** An action in the ⌘K menu that is not a nav link. */
export type AppShellCommand = {
  id: string;
  label: string;
  /** Group heading; commands with the same group are listed together. */
  group: string;
  icon?: React.ReactNode;
  /** Extra search terms matched by the ⌘K filter. */
  keywords?: string[];
  onSelect: () => void;
};

export type AppShellBreadcrumb = {
  label: string;
  href?: string;
  /**
   * The crumb holds the place of a record's name that its page has not set
   * yet. `label` is empty; `AppShell` draws a placeholder in its place.
   */
  pending?: boolean;
};

/**
 * Shortcuts the user assigns from the ⌘K menu, keyed `item:<id>` for a nav
 * item and `action:<id>` for an item action, valued like "ctrl+shift+h" (see
 * `custom/app-shell/shortcuts`). `useStoredShortcuts` keeps them in
 * localStorage.
 */
export type AppShellShortcuts = {
  value: Record<string, string>;
  onChange: (next: Record<string, string>) => void;
  /**
   * More combos that cannot be assigned, written like "ctrl+shift+p". ⌘K /
   * Ctrl+K, ⌘B / Ctrl+B and the browser's own are always reserved.
   */
  reserved?: string[];
};

/** Every built-in text of the shell. Each key falls back to its English default. */
export type AppShellLabels = {
  toggleSidebar?: string;
  search?: string;
  commandTitle?: string;
  commandPlaceholder?: string;
  commandEmpty?: string;
  /**
   * The line under the ⌘K list when not every matching link and action is
   * drawn. Default "Showing 50 of 1,569. Type to narrow the list."
   */
  commandMore?: (shown: number, total: number) => string;
  breadcrumb?: string;
  navigation?: string;
  close?: string;
  mobileTitle?: string;
  /** The sidebar filter's placeholder and accessible name (`navFilter`). */
  filterPlaceholder?: string;
  /** The expand-all button's accessible name (`navFilter`). */
  expandAll?: string;
  /** The collapse-all button's accessible name (`navFilter`). */
  collapseAll?: string;
  /** The accessible name of the button that opens an item's actions. */
  moreActions?: string;
  /** The ⌘K button that records a shortcut for the highlighted entry (`shortcuts`). */
  assignShortcut?: string;
  /** The ⌘K button that removes the highlighted entry's shortcut (`shortcuts`). */
  removeShortcut?: string;
  /** Shown while a shortcut is being recorded (`shortcuts`). */
  pressShortcut?: string;
  /** Shown when the pressed combo is reserved (`shortcuts`). */
  shortcutReserved?: string;
  /** The rail's bottom button while the rail is expanded (`navLayout="rail"`). */
  collapseRail?: string;
  /** The rail's bottom button while the rail is collapsed (`navLayout="rail"`). */
  expandRail?: string;
  /**
   * The rail's bottom button where it pins the rail open: below the rail's
   * threshold, with `contentMin`. Its visible text while the rail is open, and
   * its accessible name. Default "Pin sidebar".
   */
  pinRail?: string;
  /** The same button while the rail is pinned. Default "Unpin sidebar". */
  unpinRail?: string;
  /**
   * The page list's accessible name, its header button and its sheet's title
   * (`navLayout="rail"`).
   */
  pages?: string;
};

export type AppShellProps = {
  nav: AppShellNavGroup[];
  brand: React.ReactNode;
  userMenu: React.ReactNode;
  breadcrumbs?: AppShellBreadcrumb[];
  pageTitle?: string;
  /**
   * Rendered in the header right after the sidebar toggle, before the
   * breadcrumb (with a separator between them when there is one), in a
   * `data-slot="app-shell-header-start"` row that does not shrink, on purpose:
   * give a wide control here (a scope picker) its own maximum width and
   * `truncate` on its label. Nothing renders when absent.
   */
  headerStart?: React.ReactNode;
  /**
   * Rendered in the header right after the breadcrumb, filling the space
   * before `headerActions`. When the row runs out of room, at any screen width,
   * it gets the room its content needs: the breadcrumb is cut first, then this
   * slot shrinks, then the right-hand group. In the rail layout the brand is
   * cut before this slot below `lg`, down to nothing next to wide content, and
   * after it from `lg`. Let a link here shrink with it: `min-w-0 shrink` on the
   * link, `truncate` on its text, `shrink-0` on its icon. Wide content cuts the
   * breadcrumb, on a desktop too: the crumbs before the page go first, the
   * farthest one first, then the page's name down to 56px (nothing on a phone,
   * or where even that does not fit). To keep the trail, give content that
   * truncates or scrolls `w-0 grow lg:min-w-40`: it takes the room left over,
   * and the minimum keeps it from ending at 0px next to a long trail on a
   * desktop. Below `lg` it still can. Give a field a fixed width such as
   * `w-40`.
   */
  headerContent?: React.ReactNode;
  /**
   * Rendered on the right of the header, before the search button. The group
   * shrinks only after the brand, the breadcrumb and `headerContent`. Then
   * content here that can wrap or shrink gives way too (`shrink-0`, or
   * `whitespace-nowrap` on text, keeps it as it is), and a control can cut its
   * own label: `shrink`, a minimum width that fits its padding and avatar or
   * icon (`min-w-12` for a `size="sm"` Button with a 24px avatar), and
   * `justify-start` on it; `truncate` on the label.
   */
  headerActions?: React.ReactNode;
  commands?: AppShellCommand[];
  defaultOpen?: boolean;
  /**
   * Called with the saved sidebar state when the user changes it (and when
   * the mobile sheet opens or closes, with the unchanged value). Not called
   * for changes on a narrow screen (`railBelow`).
   */
  onOpenChange?: (open: boolean) => void;
  /**
   * A width in px. From the mobile breakpoint (768px) up to just below it,
   * the sidebar shows as the icon rail whatever the saved state is. The
   * toggle, ⌘B / Ctrl+B and a folder in the rail expand it there without
   * saving: the cookie and `onOpenChange` keep the wide-screen choice. Picking
   * a link collapses it again, and growing past `railBelow` brings back the
   * saved state. The server renders the saved state, so a narrow screen sees
   * it until hydration, then the rail without an animation. Passed to the
   * `SidebarProvider` as `collapseBelow`. Off unless passed. `contentMin`
   * replaces it where `contentMin` applies.
   */
  railBelow?: number;
  /**
   * With `navLayout="rail"`: the width, in px, that `<main>` (the page) keeps,
   * as long as the window has room for it next to the icon rail (next to the
   * open rail with `sidebarCollapse="none"`); in a smaller window the page gets
   * what is left. The shell folds its parts in order to
   * keep it, from the window width: the expanded rail shows icons below
   * `contentMin + 26.625rem`, and the page list folds behind its header button
   * below `contentMin + 17.375rem` (below
   * `contentMin + 26.625rem` with `sidebarCollapse="none"`). It replaces
   * `railBelow` and `pageListFrom` where it applies: the rail layout's left
   * rail, and the page list unless the sidebar is `"offcanvas"` (a right-hand
   * sidebar renders as that). The tree layout ignores it. Must be a finite
   * number above 0; anything else counts as not passed.
   *
   * The sums are `calc()` lengths in px and rem, so they follow the browser's
   * default font size as Tailwind's breakpoints do, not a root `font-size`, and
   * a window width includes a classic scrollbar. Custom widths through
   * `classNames` make them wrong. The shell renders one `<style>` for the page
   * list: under a Content-Security-Policy allow inline styles or pass `nonce`.
   * Off unless passed.
   */
  contentMin?: number;
  /** The nonce of the `<style>` that `contentMin` renders. */
  nonce?: string;
  /**
   * With `contentMin` and the icon rail: whether the rail starts pinned open in
   * its narrow range. Read it from the cookie on the server with
   * `parseRailPin(cookie)` (`custom/app-shell/rail-pin`), so the first paint
   * has the pin and nothing moves. Only the first render reads it.
   *
   * Below the rail's threshold the rail is icons. The edge strip and ⌘B /
   * Ctrl+B peek: they open it over the page, unsaved, and a link, Escape, a
   * press outside or another page close it. The rail's bottom button pins it
   * open, saved: a pinned rail pushes the page, a link leaves it open, and the
   * button, the edge strip or ⌘B / Ctrl+B unpin it. The wide-screen choice
   * (`defaultOpen`) is neither read nor changed by the pin.
   */
  defaultRailPinned?: boolean;
  /**
   * Called after the rail is pinned or unpinned, with the new state. The shell
   * has already written the cookie (`RAIL_PIN_COOKIE`) from script, which
   * Safari keeps for 7 days: an app that wants it longer sets the cookie from
   * the server here.
   */
  onRailPinChange?: (pinned: boolean) => void;
  /**
   * How the sidebar collapses on a desktop (phones always get the sheet).
   *
   * - `"icon"` (default): to the icon rail.
   * - `"offcanvas"`: off the screen. The header's toggle brings it back (in the
   *   rail layout too), and the rail layout hides its page list meanwhile.
   * - `"none"`: never. The sidebar is a column that stays open, with no toggle
   *   or rail on a desktop; ⌘B / Ctrl+B leaves it alone, and `railBelow` is
   *   ignored.
   *
   * A right sidebar (`sidebarSide="right"`) never uses the icon rail: its
   * icons could not stay put while it shrinks, so `"icon"` renders as
   * `"offcanvas"` there.
   */
  sidebarCollapse?: "icon" | "offcanvas" | "none";
  /**
   * The tree layout's sidebar style: `"sidebar"` (default), `"floating"` (a
   * rounded, outlined panel) or `"inset"` (the page sits in a rounded panel
   * next to the sidebar). The rail layout ignores it, and so does
   * `sidebarCollapse="none"`.
   */
  sidebarVariant?: "sidebar" | "floating" | "inset";
  /** The side of the screen the sidebar is on (default `"left"`). The header keeps its toggle at the start. */
  sidebarSide?: "left" | "right";
  /**
   * How the nav is laid out.
   *
   * - `"tree"` (default): one sidebar holds the whole tree, its folders open
   *   in place, and the header sits next to it.
   * - `"rail"`: the header spans the full width (the toggle, a page-list
   *   button where needed, `brand`, `headerStart`, the current entry's name,
   *   the breadcrumb and `headerContent`; on the right `headerActions`, the
   *   search button and `userMenu`). Under it, the sidebar is a rail of each
   *   group's top-level items: icons and labels when expanded (13.5rem), icons
   *   with a tooltip when collapsed (4.25rem), and a toggle at its bottom. An
   *   entry opens its `href`, or the first page under it. Next to the rail, a
   *   page list (13.125rem) shows the items under the current entry, the
   *   top-level item that holds the active page. Home-like entries without
   *   items get no page list. On phones one sheet holds the whole tree, as in
   *   `"tree"`.
   */
  navLayout?: "tree" | "rail";
  /**
   * `"filled"` paints the header and the rail, or the tree layout's whole
   * sidebar, in the theme's `--chrome` colours, with a `--chrome-highlight`
   * line under the header, and puts the pages on `--chrome-canvas`. Their
   * contents read the chrome through the `chrome-surface` utility
   * (globals.css): a primary or secondary element there, such as the current
   * entry's chip or a count badge, takes the highlight. The page list and the
   * rail layout's phone sheet keep the page's colours; the tree layout's phone
   * sheet is filled.
   *
   * It sets `data-app-shell-chrome="filled"` on the shell's root. An element
   * the app wraps the shell in can carry that attribute instead, with the
   * same effect; the app's own header content can read it too
   * (`in-data-[app-shell-chrome=filled]:…`). Default `"default"`: as before.
   */
  chrome?: "default" | "filled";
  /**
   * With `navLayout="rail"`: the Tailwind breakpoint from which the page list
   * shows next to the rail. Below it, from 768px up, a header button opens it
   * in a sheet over the page. A CSS breakpoint, so the server's HTML is right
   * at every width. Default `"md"`: always next to the rail. `contentMin`
   * replaces it where `contentMin` applies.
   */
  pageListFrom?: "md" | "lg" | "xl" | "2xl";
  /**
   * With `navLayout="rail"`: the current entry's name as a badge in the header,
   * after `headerStart`. Default `true`. `false` leaves it out, for an app whose
   * rail already marks the current entry; the page list sheet still names it in
   * its description.
   */
  currentEntryBadge?: boolean;
  isActive?: (href: string, pathname: string) => boolean;
  /**
   * When sidebar links prefetch their page. `"viewport"` (default) is Next's own
   * behaviour: every link in view is prefetched. `"intent"` prefetches a page only
   * when the person points at its link (hover, keyboard focus or a touch), so a
   * dynamic app does not render every page in the sidebar on each load.
   */
  navPrefetch?: "viewport" | "intent";
  /**
   * Called with the `href` of a nav item chosen in the ⌘K menu, instead of
   * `router.push(href)`. Lets the app ask before leaving (an unsaved draft).
   * Sidebar and breadcrumb links are plain links and do not call it. To guard
   * every link of the shell, wrap it in `NavigationGuardProvider`
   * (`custom/navigation-guard`) instead: the sidebar, breadcrumb and ⌘K then
   * ask through its guards.
   */
  onNavigate?: (href: string) => void;
  /**
   * The ids of the open folders, controlled. Without it the shell keeps its
   * own: the folders above the active page start open, and the folders above
   * each page the user reaches open as well.
   */
  openFolders?: string[];
  /** Called with the next open folder ids when the user opens or closes one. */
  onOpenFoldersChange?: (ids: string[]) => void;
  /**
   * A filter box over the sidebar (from two characters) and an expand/collapse
   * all button. Off by default.
   */
  navFilter?: boolean;
  /**
   * User-assigned shortcuts: assigned, shown and removed from the ⌘K menu,
   * and fired from anywhere. Off unless passed.
   */
  shortcuts?: AppShellShortcuts;
  labels?: AppShellLabels;
  className?: string;
  classNames?: {
    sidebar?: string;
    header?: string;
    main?: string;
    /** The page list's column (`navLayout="rail"`). */
    pageList?: string;
  };
  children: React.ReactNode;
};
