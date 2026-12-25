"use client";

import * as React from "react";
import { useCommandState } from "cmdk";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ChevronRightIcon,
  EllipsisIcon,
  KeyboardIcon,
  ListCollapseIcon,
  ListTreeIcon,
  PanelLeftCloseIcon,
  PanelLeftIcon,
  PanelLeftOpenIcon,
  PinIcon,
  PinOffIcon,
  PlusIcon,
  SearchIcon,
  XIcon,
} from "lucide-react";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@ayasofyazilim-clomerce/ui/components/breadcrumb";
import { Badge } from "@ayasofyazilim-clomerce/ui/components/badge";
import { Button } from "@ayasofyazilim-clomerce/ui/components/button";
import { Skeleton } from "@ayasofyazilim-clomerce/ui/components/skeleton";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@ayasofyazilim-clomerce/ui/components/collapsible";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@ayasofyazilim-clomerce/ui/components/command";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@ayasofyazilim-clomerce/ui/components/dropdown-menu";
import { Kbd, KbdGroup } from "@ayasofyazilim-clomerce/ui/components/kbd";
import { Separator } from "@ayasofyazilim-clomerce/ui/components/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@ayasofyazilim-clomerce/ui/components/sheet";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInput,
  SidebarInset,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from "@ayasofyazilim-clomerce/ui/components/sidebar";
import {
  useGuardedNavigation,
  type LinkNavigateEvent,
} from "@ayasofyazilim-clomerce/ui/custom/navigation-guard";
import { useMediaQuery } from "@ayasofyazilim-clomerce/ui/hooks/use-media-query";
import { contentMinCss } from "./content-min-css.internal";
import { hasContent, ItemIcon } from "./item-icon";
import { matchActiveHref } from "./match-active-href";
import {
  inSectionOrder,
  navSections,
  sectionOf,
  type NavItemSection,
} from "./nav-sections.internal";
import {
  currentEntry,
  filterNav,
  firstHref,
  foldersAbove,
  isNavFolder,
  navFolderIds,
  navHrefs,
  pruneNav,
} from "./nav-tree";
import { railPinCookie } from "./rail-pin";
import {
  DESKTOP_MIN,
  PAGE_LIST_WIDTH_CLASS,
  RAIL_WIDTHS,
  contentMinAttribute,
  contentMinFolds,
  isContentMin,
} from "./rail-widths.internal";
import {
  actionShortcutKey,
  ariaKeyShortcut,
  formatShortcut,
  isReservedShortcut,
  itemShortcutKey,
  normalizeShortcut,
  shortcutFromEvent,
} from "./shortcuts";
import type {
  AppShellBreadcrumb,
  AppShellCommand,
  AppShellLabels,
  AppShellNavAction,
  AppShellNavGroup,
  AppShellNavItem,
  AppShellProps,
  AppShellShortcuts,
} from "./types";
import { useAppShellNavigate } from "./use-app-shell-navigate";

/** The sidebar's name in the provider; its state cookie is `sidebar_state_app-shell`. */
/** The name of AppShell's sidebar in its provider; `useSidebar` takes it to read the shell's state from `userMenu`. */
export const APP_SHELL_SIDEBAR_NAME = "app-shell";

function resolveLabels(
  labels: AppShellLabels | undefined
): Required<AppShellLabels> {
  return {
    toggleSidebar: labels?.toggleSidebar ?? "Toggle Sidebar",
    search: labels?.search ?? "Search…",
    commandTitle: labels?.commandTitle ?? "Command menu",
    commandPlaceholder:
      labels?.commandPlaceholder ?? "Search pages and commands…",
    commandEmpty: labels?.commandEmpty ?? "No results.",
    breadcrumb: labels?.breadcrumb ?? "Breadcrumb",
    navigation: labels?.navigation ?? "Main navigation",
    close: labels?.close ?? "Close",
    mobileTitle: labels?.mobileTitle ?? "Navigation",
    filterPlaceholder: labels?.filterPlaceholder ?? "Filter menu…",
    expandAll: labels?.expandAll ?? "Expand all",
    collapseAll: labels?.collapseAll ?? "Collapse all",
    moreActions: labels?.moreActions ?? "More actions",
    assignShortcut: labels?.assignShortcut ?? "Assign shortcut",
    removeShortcut: labels?.removeShortcut ?? "Remove shortcut",
    pressShortcut:
      labels?.pressShortcut ??
      "Press a key combination with Ctrl, Alt or ⌘. Esc cancels.",
    shortcutReserved:
      labels?.shortcutReserved ?? "That combination is reserved. Try another.",
    collapseRail: labels?.collapseRail ?? "Collapse sidebar",
    expandRail: labels?.expandRail ?? "Expand sidebar",
    pinRail: labels?.pinRail ?? "Pin sidebar",
    unpinRail: labels?.unpinRail ?? "Unpin sidebar",
    pages: labels?.pages ?? "Pages",
  };
}

/** What every row of the sidebar tree needs from the nav around it. */
type NavTreeState = {
  /** Whether the row of `item`, a link to `href`, is the active one. */
  isItemActive: (href: string, item: AppShellNavItem) => boolean;
  isFolderOpen: (id: string) => boolean;
  onFolderOpenChange: (id: string, open: boolean) => void;
  onLinkClick: () => void;
  moreActionsLabel: string;
  /** The `aria-keyshortcuts` of a `shortcuts` key, when one is assigned. */
  keyShortcut: (key: string) => string | undefined;
  /**
   * Props for a sidebar link to `href`: none with `navPrefetch="viewport"`;
   * with `"intent"`, no in-view prefetch and a prefetch on hover, focus or
   * touch.
   */
  linkPrefetch: (href: string) => IntentPrefetchProps;
  /**
   * The link's `onNavigate`: asks before leaving while a
   * `NavigationGuardProvider` guard is on; `undefined` without a provider.
   */
  linkGuard: (href: string) => ((event: LinkNavigateEvent) => void) | undefined;
  /** Whether a top-level row names itself in a tooltip while the sidebar is the icon rail. */
  tooltips: boolean;
  /** The rail's classes for a top-level row's button and label (`RAIL_MOTION`); none in the tree. */
  rowMotion?: { button: string; label: string };
  /**
   * The active link's `aria-current`: `"page"` in a tree of pages. In the
   * rail, `"true"` for an entry that holds the page rather than being it.
   */
  ariaCurrent: (item: AppShellNavItem) => "page" | "true";
};

type IntentPrefetchProps = {
  prefetch?: false;
  onMouseEnter?: () => void;
  onFocus?: () => void;
  onTouchStart?: () => void;
};

const NavTreeContext = React.createContext<NavTreeState | null>(null);

/** The rail's pin, with `contentMin`: saved, and read by the toggle and the shell. */
type RailPin = { pinned: boolean; setPinned: (next: boolean) => void };

type ShellSidebarOptions = {
  /** What renders: a right sidebar's "icon" is already "offcanvas" here. */
  collapse: NonNullable<AppShellProps["sidebarCollapse"]>;
  side: NonNullable<AppShellProps["sidebarSide"]>;
  /** Where the rail can be pinned (`contentMin`, the icon rail); otherwise null. */
  pin: RailPin | null;
};

/** AppShell's sidebar options, for the pieces inside it. */
const ShellSidebarContext = React.createContext<ShellSidebarOptions>({
  collapse: "icon",
  side: "left",
  pin: null,
});

/**
 * AppShell's `Sidebar`. With `collapse` "none" it is a plain column on a
 * desktop and still the sheet on a phone. `Sidebar` hands its `className` to
 * the phone's sheet too, so the column's classes (`max-md:hidden` among them)
 * go on only off a phone. The server renders the column: a phone's first
 * paint shows no sidebar until the sheet takes over.
 */
function ShellSidebar({
  columnClassName,
  filledSheet = false,
  className,
  children,
  ...props
}: Omit<React.ComponentProps<typeof Sidebar>, "collapsible" | "side"> & {
  columnClassName: string;
  /**
   * Fills the phone's sheet with the chrome. It opens in a portal, outside the
   * shell's root, so it carries the attribute itself: the app's own brand can
   * read it there too. Only on a phone, as `Sidebar` looks for `SidebarRail`
   * among its direct children.
   */
  filledSheet?: boolean;
}) {
  const { collapse, side } = React.useContext(ShellSidebarContext);
  const { isMobile } = useSidebar(APP_SHELL_SIDEBAR_NAME);
  const column = collapse === "none" && !isMobile;
  let collapsible: React.ComponentProps<typeof Sidebar>["collapsible"] =
    collapse;
  if (collapse === "none") collapsible = column ? "none" : "offcanvas";
  const fillsSheet = filledSheet && isMobile;
  return (
    <Sidebar
      {...props}
      side={side}
      collapsible={collapsible}
      className={cn(
        className,
        column && columnClassName,
        fillsSheet && "chrome-sidebar"
      )}
    >
      {fillsSheet ? (
        <div data-app-shell-chrome="filled" className="contents">
          {children}
        </div>
      ) : (
        children
      )}
    </Sidebar>
  );
}

/** The column's own border, on the side next to the page. */
const COLUMN_BORDER = { left: "md:border-r", right: "md:border-l" } as const;

/**
 * The tree layout's inset frame: the page in a panel with round corners next
 * to the sidebar. `SidebarInset`'s own inset classes need it to be the
 * sidebar's sibling, and in the tree it sits inside the frame.
 * `overflow-clip` rounds the sticky header's corners without making a scroll
 * container.
 */
const INSET_FRAME = {
  left: "bg-background md:m-2 md:ml-0 md:rounded-xl md:shadow-sm md:overflow-clip md:peer-data-[state=collapsed]:ml-2",
  right:
    "bg-background md:m-2 md:mr-0 md:rounded-xl md:shadow-sm md:overflow-clip md:peer-data-[state=collapsed]:mr-2",
} as const;

function useNavTree(): NavTreeState {
  const state = React.useContext(NavTreeContext);
  if (!state) throw new Error("AppShell nav rows render inside AppShellNav.");
  return state;
}

/** The chevron of a folder toggle; it turns while the toggle is expanded. */
function FolderChevron({ className }: { className?: string }) {
  return (
    <ChevronRightIcon
      aria-hidden="true"
      data-app-shell-chevron=""
      className={cn("size-4 shrink-0 transition-transform", className)}
    />
  );
}

const TURN_CHEVRON = "aria-expanded:[&_[data-app-shell-chevron]]:rotate-90";

/**
 * A row button inside a folder is marked `menu-sub-action`, not the
 * primitive's `menu-action`: the top-level row pads its button for any
 * `menu-action` inside its item, which would also count the nested rows.
 */
function subRowAction(depth: number) {
  return depth > 0 ? { "data-sidebar": "menu-sub-action" } : {};
}

/** An action's icon: its own, or a plus. */
function ActionIcon({ action }: { action: AppShellNavAction }) {
  return (
    <ItemIcon icon={hasContent(action.icon) ? action.icon : <PlusIcon />} />
  );
}

/** An action's label, with its description on a second line. */
function ActionText({ action }: { action: AppShellNavAction }) {
  return (
    <span className="flex min-w-0 flex-col">
      <span className="truncate">{action.label}</span>
      {action.description ? (
        <span className="text-muted-foreground truncate text-xs">
          {action.description}
        </span>
      ) : null}
    </span>
  );
}

/**
 * An item's actions at the right of its row: one action is a button (a link
 * when it has an `href`), several are a dropdown behind a "more" button. Like
 * the primitive's row actions they are hidden in the icon rail; ⌘K lists
 * them there too. `nextToChevron` moves them left of a folder's toggle.
 */
function NavItemActions({
  item,
  depth,
  nextToChevron,
}: {
  item: AppShellNavItem;
  depth: number;
  nextToChevron: boolean;
}) {
  const tree = useNavTree();
  const { side, pin } = React.useContext(ShellSidebarContext);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  // Away from the screen edge: to the right of a left sidebar, to the left of a right one.
  const menuSide = side === "right" ? "left" : "right";
  const actions = item.actions ?? [];
  if (actions.length === 0) return null;
  const position = cn(depth > 0 && "top-1", nextToChevron && "right-7");
  const run = (action: AppShellNavAction) => {
    action.onSelect?.();
    tree.onLinkClick();
  };

  if (actions.length === 1) {
    const action = actions[0] as AppShellNavAction;
    return (
      <SidebarMenuAction {...subRowAction(depth)} asChild className={position}>
        {action.href !== undefined ? (
          <Link
            {...action.dataAttributes}
            {...tree.linkPrefetch(action.href)}
            href={action.href}
            onNavigate={tree.linkGuard(action.href)}
            aria-label={action.label}
            aria-keyshortcuts={tree.keyShortcut(actionShortcutKey(action.id))}
            title={action.label}
            onClick={tree.onLinkClick}
          >
            <ActionIcon action={action} />
          </Link>
        ) : (
          <button
            {...action.dataAttributes}
            type="button"
            aria-label={action.label}
            aria-keyshortcuts={tree.keyShortcut(actionShortcutKey(action.id))}
            title={action.label}
            onClick={() => run(action)}
          >
            <ActionIcon action={action} />
          </button>
        )}
      </SidebarMenuAction>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <SidebarMenuAction
          ref={triggerRef}
          {...subRowAction(depth)}
          aria-label={tree.moreActionsLabel}
          title={tree.moreActionsLabel}
          className={cn(position, "data-[state=open]:bg-sidebar-accent")}
        >
          <EllipsisIcon aria-hidden="true" />
        </SidebarMenuAction>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side={menuSide}
        align="start"
        className="min-w-48"
        // Portalled out of the rail: a peeking rail counts it as its own.
        data-app-shell-rail-portal={pin && tree.rowMotion ? "" : undefined}
        onCloseAutoFocus={
          pin
            ? (event) => {
                // Choosing an action folds a peeking rail, and its trigger is
                // hidden by then: focus would be dropped. The rail's button
                // takes it, unless the action moved it on purpose.
                const trigger = triggerRef.current;
                if (trigger?.checkVisibility?.() !== false) return;
                const active = document.activeElement;
                if (
                  active &&
                  active !== document.body &&
                  !(event.currentTarget as Element | null)?.contains(active)
                )
                  return;
                event.preventDefault();
                trigger
                  .closest("[data-app-shell-rail]")
                  ?.querySelector<HTMLElement>(
                    '[data-slot="app-shell-rail-toggle"]'
                  )
                  ?.focus();
              }
            : undefined
        }
      >
        <DropdownMenuLabel className="text-muted-foreground text-xs font-normal">
          {item.label}
        </DropdownMenuLabel>
        {actions.map((action) =>
          action.href !== undefined ? (
            <DropdownMenuItem key={action.id} asChild>
              <Link
                {...action.dataAttributes}
                {...tree.linkPrefetch(action.href)}
                href={action.href}
                onNavigate={tree.linkGuard(action.href)}
                aria-keyshortcuts={tree.keyShortcut(
                  actionShortcutKey(action.id)
                )}
                onClick={tree.onLinkClick}
              >
                <ActionIcon action={action} />
                <ActionText action={action} />
              </Link>
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem
              key={action.id}
              {...action.dataAttributes}
              aria-keyshortcuts={tree.keyShortcut(actionShortcutKey(action.id))}
              onSelect={() => run(action)}
            >
              <ActionIcon action={action} />
              <ActionText action={action} />
            </DropdownMenuItem>
          )
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** A link row. At the top level its markup is the one 0.3.0 rendered. */
function NavLinkRow({
  item,
  href,
  depth,
}: {
  item: AppShellNavItem;
  href: string;
  depth: number;
}) {
  const tree = useNavTree();
  const active = tree.isItemActive(href, item);
  const hasActions = (item.actions?.length ?? 0) > 0;
  if (depth === 0) {
    return (
      <SidebarMenuItem>
        <SidebarMenuButton
          name={APP_SHELL_SIDEBAR_NAME}
          asChild
          isActive={active}
          tooltip={tree.tooltips ? item.label : undefined}
          className={tree.rowMotion?.button}
        >
          <Link
            {...item.dataAttributes}
            {...tree.linkPrefetch(href)}
            href={href}
            onNavigate={tree.linkGuard(href)}
            aria-current={active ? tree.ariaCurrent(item) : undefined}
            aria-keyshortcuts={tree.keyShortcut(itemShortcutKey(item.id))}
            onClick={tree.onLinkClick}
          >
            <ItemIcon icon={item.icon} />
            <span className={tree.rowMotion?.label}>{item.label}</span>
          </Link>
        </SidebarMenuButton>
        {hasContent(item.badge) ? (
          <SidebarMenuBadge className={hasActions ? "right-7" : undefined}>
            {item.badge}
          </SidebarMenuBadge>
        ) : null}
        <NavItemActions item={item} depth={0} nextToChevron={false} />
      </SidebarMenuItem>
    );
  }
  return (
    <SidebarMenuSubItem>
      <SidebarMenuSubButton
        asChild
        isActive={active}
        className={hasActions ? "pr-7" : undefined}
      >
        <Link
          {...item.dataAttributes}
          {...tree.linkPrefetch(href)}
          href={href}
          onNavigate={tree.linkGuard(href)}
          aria-current={active ? tree.ariaCurrent(item) : undefined}
          aria-keyshortcuts={tree.keyShortcut(itemShortcutKey(item.id))}
          onClick={tree.onLinkClick}
        >
          <ItemIcon icon={item.icon} />
          <span className="truncate">{item.label}</span>
          {hasContent(item.badge) ? (
            <span className="ml-auto shrink-0">{item.badge}</span>
          ) : null}
        </Link>
      </SidebarMenuSubButton>
      <NavItemActions item={item} depth={depth} nextToChevron={false} />
    </SidebarMenuSubItem>
  );
}

/**
 * A folder row and, while it is open, its items. A folder without an `href`
 * is one toggle button; a folder with one is a link plus a chevron toggle.
 */
function NavFolderRow({
  item,
  items,
  depth,
}: {
  item: AppShellNavItem;
  items: AppShellNavItem[];
  depth: number;
}) {
  const tree = useNavTree();
  const open = tree.isFolderOpen(item.id);
  const active = item.href !== undefined && tree.isItemActive(item.href, item);
  const badge = hasContent(item.badge) ? item.badge : null;
  const hasActions = (item.actions?.length ?? 0) > 0;
  const Row = depth === 0 ? SidebarMenuItem : SidebarMenuSubItem;

  let head: React.ReactNode;
  if (item.href === undefined) {
    const content = (
      <>
        <ItemIcon icon={item.icon} />
        <span className="truncate">{item.label}</span>
        {badge ? (
          <span className="ml-auto shrink-0 group-data-[collapsible=icon]:hidden">
            {badge}
          </span>
        ) : null}
        <FolderChevron className={badge ? undefined : "ml-auto"} />
      </>
    );
    head =
      depth === 0 ? (
        <CollapsibleTrigger asChild>
          <SidebarMenuButton
            {...item.dataAttributes}
            name={APP_SHELL_SIDEBAR_NAME}
            tooltip={tree.tooltips ? item.label : undefined}
            className={TURN_CHEVRON}
          >
            {content}
          </SidebarMenuButton>
        </CollapsibleTrigger>
      ) : (
        <CollapsibleTrigger asChild>
          <SidebarMenuSubButton asChild>
            <button
              {...item.dataAttributes}
              type="button"
              className={cn(
                "w-full text-left",
                hasActions && "pr-7",
                TURN_CHEVRON
              )}
            >
              {content}
            </button>
          </SidebarMenuSubButton>
        </CollapsibleTrigger>
      );
  } else {
    const link = (
      <Link
        {...item.dataAttributes}
        {...tree.linkPrefetch(item.href)}
        href={item.href}
        onNavigate={tree.linkGuard(item.href)}
        aria-current={active ? tree.ariaCurrent(item) : undefined}
        aria-keyshortcuts={tree.keyShortcut(itemShortcutKey(item.id))}
        onClick={tree.onLinkClick}
      >
        <ItemIcon icon={item.icon} />
        <span className="truncate">{item.label}</span>
        {depth > 0 && badge ? (
          <span className="ml-auto shrink-0">{badge}</span>
        ) : null}
      </Link>
    );
    head = (
      <>
        {depth === 0 ? (
          <SidebarMenuButton
            name={APP_SHELL_SIDEBAR_NAME}
            asChild
            isActive={active}
            tooltip={tree.tooltips ? item.label : undefined}
            className={
              hasActions
                ? "group-has-data-[sidebar=menu-action]/menu-item:pr-14"
                : undefined
            }
          >
            {link}
          </SidebarMenuButton>
        ) : (
          <SidebarMenuSubButton
            asChild
            isActive={active}
            className={hasActions ? "pr-13" : "pr-7"}
          >
            {link}
          </SidebarMenuSubButton>
        )}
        {depth === 0 && badge ? (
          <SidebarMenuBadge className={hasActions ? "right-13" : "right-7"}>
            {badge}
          </SidebarMenuBadge>
        ) : null}
        <CollapsibleTrigger asChild>
          <SidebarMenuAction
            {...subRowAction(depth)}
            aria-label={item.label}
            className={cn(depth > 0 && "top-1", TURN_CHEVRON)}
          >
            <FolderChevron />
          </SidebarMenuAction>
        </CollapsibleTrigger>
      </>
    );
  }

  return (
    <Collapsible
      asChild
      open={open}
      onOpenChange={(next) => tree.onFolderOpenChange(item.id, next)}
    >
      <Row>
        {head}
        <NavItemActions
          item={item}
          depth={depth}
          nextToChevron={item.href !== undefined}
        />
        <CollapsibleContent>
          <SidebarMenuSub className={depth > 0 ? "mr-0 pr-0" : undefined}>
            <NavRows items={items} depth={depth + 1} />
          </SidebarMenuSub>
        </CollapsibleContent>
      </Row>
    </Collapsible>
  );
}

function NavTreeRow({ item, depth }: { item: AppShellNavItem; depth: number }) {
  if (isNavFolder(item)) {
    return <NavFolderRow item={item} items={item.items} depth={depth} />;
  }
  // `pruneNav` has left out every item that is neither a folder nor a link.
  return <NavLinkRow item={item} href={item.href as string} depth={depth} />;
}

/**
 * The items of one module or folder: the rows without a `section`, then each
 * section under its heading. One flat keyed list, so a row without a section
 * keeps its element, and its focus, when sections come and go beside it.
 */
function NavRows({
  items,
  depth,
}: {
  items: AppShellNavItem[];
  depth: number;
}) {
  const { loose, sections } = navSections(items);
  return [
    ...loose.map((item) => (
      <NavTreeRow key={item.id} item={item} depth={depth} />
    )),
    ...sections.map((section) => (
      <NavSection
        key={`section:${section.label}`}
        section={section}
        depth={depth}
      />
    )),
  ];
}

/**
 * A heading and the list it names. A plain `li`, not `SidebarMenuItem`: that
 * one marks the parent a row's button looks at to make room for its action, so
 * one row's action would pad every row of the section. The line after the
 * heading sets it apart from the module's label right above it: the lighter
 * weight alone is lost in a font that has no medium one.
 */
function NavSection({
  section,
  depth,
}: {
  section: NavItemSection;
  depth: number;
}) {
  const labelId = React.useId();
  return (
    <li data-slot="app-shell-nav-section" className="not-first:mt-2">
      <SidebarGroupLabel
        id={labelId}
        className="after:bg-sidebar-border h-auto min-h-8 gap-2 py-1.5 font-normal wrap-anywhere after:h-px after:min-w-4 after:flex-1"
      >
        {section.label}
      </SidebarGroupLabel>
      <SidebarMenu aria-labelledby={labelId}>
        {section.items.map((item) => (
          <NavTreeRow key={item.id} item={item} depth={depth} />
        ))}
      </SidebarMenu>
    </li>
  );
}

/** The open folders: the `openFolders` prop, or the shell's own state. */
type OpenFolders = {
  ids: string[];
  set: (ids: string[]) => void;
};

/**
 * Uncontrolled, the folders above the active page start open, so the server
 * HTML already shows the page, and the folders above every later active page
 * (a navigation, or a nav that arrives after a permission check) open too,
 * leaving the folders the user opened or closed alone.
 */
function useOpenFolders(
  groups: AppShellNavGroup[],
  isActive: AppShellProps["isActive"],
  openFolders: string[] | undefined,
  onOpenFoldersChange: ((ids: string[]) => void) | undefined
): OpenFolders {
  const pathname = usePathname();
  const above = React.useMemo(
    () => foldersAbove(groups, pathname, isActive),
    [groups, pathname, isActive]
  );
  const aboveKey = above.join("\n");
  const [own, setOwn] = React.useState<string[]>(above);
  const [seenKey, setSeenKey] = React.useState(aboveKey);
  if (seenKey !== aboveKey) {
    setSeenKey(aboveKey);
    setOwn((previous) => {
      const missing = above.filter((id) => !previous.includes(id));
      return missing.length === 0 ? previous : [...previous, ...missing];
    });
  }

  const controlled = openFolders !== undefined;
  const set = React.useCallback(
    (ids: string[]) => {
      if (!controlled) setOwn(ids);
      onOpenFoldersChange?.(ids);
    },
    [controlled, onOpenFoldersChange]
  );
  return { ids: openFolders ?? own, set };
}

function NavFilterBox({
  query,
  onQueryChange,
  labels,
  folderIds,
  folders,
  filtering,
}: {
  query: string;
  onQueryChange: (query: string) => void;
  labels: Required<AppShellLabels>;
  folderIds: string[];
  folders: OpenFolders;
  filtering: boolean;
}) {
  const anyOpen = folderIds.some((id) => folders.ids.includes(id));
  const toggleLabel = anyOpen ? labels.collapseAll : labels.expandAll;
  return (
    <div
      role="search"
      data-slot="app-shell-nav-filter"
      className="bg-sidebar sticky top-0 z-10 flex items-center gap-1 px-2 pt-2 group-data-[collapsible=icon]:hidden"
    >
      <SidebarInput
        type="search"
        value={query}
        placeholder={labels.filterPlaceholder}
        aria-label={labels.filterPlaceholder}
        onChange={(event) => onQueryChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape" && query !== "") {
            event.preventDefault();
            onQueryChange("");
          }
        }}
      />
      {folderIds.length > 0 ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="shrink-0"
          aria-label={toggleLabel}
          title={toggleLabel}
          disabled={filtering}
          onClick={() =>
            // Only this list's folders: in the rail layout the page list holds
            // one entry's folders, and the others keep their state.
            folders.set(
              anyOpen
                ? folders.ids.filter((id) => !folderIds.includes(id))
                : [
                    ...folders.ids,
                    ...folderIds.filter((id) => !folders.ids.includes(id)),
                  ]
            )
          }
        >
          {anyOpen ? (
            <ListCollapseIcon aria-hidden="true" />
          ) : (
            <ListTreeIcon aria-hidden="true" />
          )}
        </Button>
      ) : null}
    </div>
  );
}

/** The top-level sidebar row (`SidebarMenuItem`) an element sits in, or the element itself. */
/**
 * Scrolls the nearest scrolling ancestor so `element` is in view, as
 * `scrollIntoView({ block: "nearest" })` does, but only up or down. For a few
 * frames while the sidebar expands, its content is wider than its box, and
 * the sideways half of `scrollIntoView` scrolled it there (smoothly, as the
 * stylesheet asks): the icons slid left and back.
 */
function scrollIntoViewVertically(element: Element) {
  let container = element.parentElement;
  while (container && !scrollsVertically(container)) {
    container = container.parentElement;
  }
  if (!container) return;
  const box = element.getBoundingClientRect();
  const view = container.getBoundingClientRect();
  if (box.top < view.top) container.scrollTop -= view.top - box.top;
  else if (box.bottom > view.bottom) {
    container.scrollTop += box.bottom - view.bottom;
  }
}

/** Whether `element` scrolls its content up and down. */
function scrollsVertically(element: HTMLElement): boolean {
  if (element.scrollHeight <= element.clientHeight) return false;
  const { overflowY } = getComputedStyle(element);
  return overflowY === "auto" || overflowY === "scroll";
}

function outermostMenuItem(element: Element): Element {
  let outermost = element;
  let item = element.closest('[data-sidebar="menu-item"]');
  while (item) {
    outermost = item;
    item = item.parentElement?.closest('[data-sidebar="menu-item"]') ?? null;
  }
  return outermost;
}

/**
 * The link props every nav row shares: `navPrefetch`'s prefetch and the
 * navigation guard's `onNavigate`.
 */
function useNavLinkProps(prefetch: "viewport" | "intent") {
  const router = useRouter();
  const guarded = useGuardedNavigation();
  return {
    // "intent": no prefetch while a link is merely in view; its page is
    // prefetched when the person points at it (hover, keyboard focus or a
    // touch).
    linkPrefetch: (href: string): IntentPrefetchProps =>
      prefetch === "intent"
        ? {
            prefetch: false,
            onMouseEnter: () => router.prefetch(href),
            onFocus: () => router.prefetch(href),
            onTouchStart: () => router.prefetch(href),
          }
        : {},
    linkGuard: (href: string) => guarded.onNavigate(href),
  };
}

/** The `aria-keyshortcuts` of a `shortcuts` key, when one is assigned. */
function shortcutLabel(
  shortcuts: AppShellShortcuts | undefined
): NavTreeState["keyShortcut"] {
  return (key) => {
    const shortcut = shortcuts?.value[key];
    return shortcut ? ariaKeyShortcut(shortcut) : undefined;
  };
}

function AppShellNav({
  groups,
  isActive,
  labels,
  folders,
  navFilter,
  shortcuts,
  prefetch,
  placement = "sidebar",
  onPageListLinkClick,
}: {
  groups: AppShellNavGroup[];
  isActive?: (href: string, pathname: string) => boolean;
  labels: Required<AppShellLabels>;
  folders: OpenFolders;
  navFilter: boolean;
  shortcuts?: AppShellShortcuts;
  prefetch: "viewport" | "intent";
  /**
   * `"pageList"`: the rail layout's page list, outside the sidebar. It never
   * reads or changes the sidebar's state, and its rows have no tooltips.
   */
  placement?: "sidebar" | "pageList";
  /** Called when a page-list link is chosen (closes the page-list sheet). */
  onPageListLinkClick?: () => void;
}) {
  const links = useNavLinkProps(prefetch);
  const pathname = usePathname();
  const idPrefix = React.useId();
  const sidebar = useSidebar(APP_SHELL_SIDEBAR_NAME);
  const { isMobile, isNarrow, setOpenMobile, setOpen } = sidebar;
  const inSidebar = placement === "sidebar";
  // Only a sidebar that collapses to icons is ever the icon rail: the page
  // list, an off-screen sidebar and a column never are, whatever the state.
  const { collapse } = React.useContext(ShellSidebarContext);
  const iconRail = inSidebar && collapse === "icon";
  const state = iconRail ? sidebar.state : "expanded";
  const navRef = React.useRef<HTMLElement>(null);
  const [query, setQuery] = React.useState("");

  // Keep the current page in view: after a navigation, and when the sidebar
  // collapses to the icon rail or expands again.
  React.useEffect(() => {
    const root = navRef.current;
    const active =
      root?.querySelector('[aria-current="page"]') ??
      root?.querySelector('[data-active="true"]');
    if (!active) return;
    // In the icon rail a page inside a folder is hidden, and a folder without
    // an `href` is never marked active: its top-level row stands for it.
    const target =
      state === "collapsed" && !isMobile ? outermostMenuItem(active) : active;
    scrollIntoViewVertically(target);
  }, [pathname, state, isMobile]);
  // Folders the user opened or closed while filtering; the filter itself
  // opens every folder it shows, without touching `folders`.
  const [filterToggles, setFilterToggles] = React.useState<
    Record<string, boolean>
  >({});
  const deferredQuery = React.useDeferredValue(query);
  const filtered = React.useMemo(
    () => (navFilter ? filterNav(groups, deferredQuery) : null),
    [navFilter, groups, deferredQuery]
  );
  const shown = filtered ?? groups;
  const folderIds = React.useMemo(() => navFolderIds(groups), [groups]);
  const activeHref = isActive
    ? null
    : matchActiveHref(navHrefs(groups), pathname);

  const openIds = folders.ids;
  const tree: NavTreeState = {
    isItemActive: (href) =>
      isActive ? isActive(href, pathname) : href === activeHref,
    isFolderOpen: (id) =>
      filtered ? (filterToggles[id] ?? true) : openIds.includes(id),
    onFolderOpenChange: (id, open) => {
      // In the icon rail a folder has no room for its items: choosing it
      // expands the sidebar with the folder open.
      if (state === "collapsed" && !isMobile) {
        setOpen(true);
        if (!openIds.includes(id)) folders.set([...openIds, id]);
        return;
      }
      if (filtered) {
        setFilterToggles((previous) => ({ ...previous, [id]: open }));
        return;
      }
      folders.set(
        open
          ? openIds.includes(id)
            ? openIds
            : [...openIds, id]
          : openIds.filter((openId) => openId !== id)
      );
    },
    // A chosen link closes the mobile sheet; on a narrow screen it puts back
    // the icon rail that a folder choice expanded.
    onLinkClick: () => {
      if (!inSidebar) onPageListLinkClick?.();
      else if (isMobile) setOpenMobile(false);
      else if (isNarrow && state === "expanded") setOpen(false);
    },
    moreActionsLabel: labels.moreActions,
    keyShortcut: shortcutLabel(shortcuts),
    linkPrefetch: links.linkPrefetch,
    linkGuard: links.linkGuard,
    tooltips: iconRail,
    ariaCurrent: () => "page",
  };

  return (
    <>
      {navFilter ? (
        <NavFilterBox
          query={query}
          onQueryChange={(next) => {
            setQuery(next);
            setFilterToggles({});
          }}
          labels={labels}
          folderIds={folderIds}
          folders={folders}
          filtering={filtered !== null}
        />
      ) : null}
      <nav
        ref={navRef}
        aria-label={inSidebar ? labels.navigation : labels.pages}
        className="flex flex-col gap-2"
      >
        {filtered && filtered.length === 0 ? (
          <p role="status" className="text-muted-foreground px-4 py-2 text-sm">
            {labels.commandEmpty}
          </p>
        ) : null}
        <NavTreeContext.Provider value={tree}>
          {shown.map((group, groupIndex) => {
            const labelId = `${idPrefix}-group-${groupIndex}`;
            return (
              <SidebarGroup key={group.id}>
                <SidebarGroupLabel id={labelId}>
                  {group.label}
                </SidebarGroupLabel>
                <SidebarMenu aria-labelledby={labelId}>
                  {inSidebar ? (
                    // The modules: `section` draws nothing on them.
                    group.items.map((item) => (
                      <NavTreeRow key={item.id} item={item} depth={0} />
                    ))
                  ) : (
                    <NavRows items={group.items} depth={0} />
                  )}
                </SidebarMenu>
              </SidebarGroup>
            );
          })}
        </NavTreeContext.Provider>
      </nav>
    </>
  );
}

/**
 * When the header row runs out of room, its text gives way first: the brand
 * and the breadcrumb, cut with an ellipsis. Their flex-shrink is so far above
 * the right-hand group's 1 that the group's share stays under a hundredth of
 * a pixel until the text is cut to nothing. Only then do `headerContent` and,
 * after it, the group shrink, so an app's control there can cut its own label.
 * One exception: next to `headerContent`, from `lg`, the brand gives way after
 * it (see `app-shell-brand`).
 * The shell's buttons and `headerStart` never shrink.
 */
const GIVES_WAY_FIRST = "shrink-1000000000000";

/**
 * `headerContent` gives way second: after the text, and before the right-hand
 * group, whose fixed buttons would run past the screen's edge if both shrank
 * alike. The steps between these factors are wide on purpose: a tenth of a
 * pixel lost early already puts an ellipsis on a label that fits. The slot is
 * `flex-auto`, not `flex-1`: a zero basis would leave it nothing next to a
 * long breadcrumb, with its content over the next button.
 */
const GIVES_WAY_SECOND = "shrink-10000000";

/**
 * How the breadcrumb gives way to `headerContent` from `sm` up, so that a long
 * message or a row of tabs leaves the page's name readable. Below `sm` only
 * the page shows, and it goes first: a phone has no room to spare.
 *
 * `box` asks for 56px, or all of a shorter breadcrumb, and grows to its full
 * width before anything else takes free room. Those 56px give way after
 * `headerContent` and before the right-hand group. They are not a minimum: next
 * to an open sidebar that would make the page scroll sideways.
 *
 * In the list the crumb farthest from the page goes first (`crumbShrink`), and
 * the page's name last. Each crumb before the page holds its own separator, so
 * neither is left without the other. The two go together once there is no room
 * for a letter: they are one item (`content`) that then wraps to a second line,
 * which the crumb's fixed height clips. The empty `before:` item makes it wrap.
 * The separator's box has 2px to spare, which take up what browsers round off
 * the crumb, so its name is not cut for a fraction of a pixel.
 * A link reached with the keyboard comes back, in the room of the page's name,
 * while it has the focus.
 */
const MAKES_ROOM = {
  box: "sm:max-w-max sm:grow-10000000 sm:shrink-1000 sm:basis-14",
  list: "sm:gap-0",
  crumb:
    "group/crumb h-[1lh] flex-wrap gap-0 overflow-clip shrink-(--crumb-shrink) before:h-[1lh] has-[a:focus-visible]:flex-nowrap has-[a:focus-visible]:overflow-visible has-[a:focus-visible]:shrink",
  content: "flex min-w-0 max-w-max grow basis-13 items-center",
  separator:
    "flex w-8.5 min-w-8 shrink-10000000 justify-center overflow-hidden group-has-[a:focus-visible]/crumb:min-w-0 [&>svg]:size-3.5 [&>svg]:shrink-0",
  page: "sm:shrink-100",
} as const;

/**
 * The flex-shrink of a crumb with `between` crumbs between it and the page,
 * 10000 times that of the next one. Browsers keep it as a 32-bit float (up to
 * 3.4e38) and multiply it by the crumb's width; WebKit appears to multiply by
 * the missing space as well. So it stops at 1e31: seven crumbs before the page
 * go one after the other, and farther ones shrink together with the seventh. A
 * lower cap would cut a very short crumb next to the farthest one too early.
 * The accepted limit: in WebKit an extremely long label (500 wide letters, about
 * 6,500px; 100 are fine) stops shrinking.
 */
function crumbShrink(between: number) {
  return { "--crumb-shrink": Math.min(1e7 * 1e4 ** between, 1e31) };
}

/**
 * From which breakpoint the crumbs before the current page show. The tree
 * layout shows them from `sm`. The rail layout's header also holds the brand
 * and the user menu, so there they show from `lg` and shorten with an ellipsis
 * when the header runs out of room.
 */
const CRUMB_TRAIL_FROM = {
  sm: { item: "hidden sm:inline-flex", separator: "hidden sm:block" },
  lg: { item: "hidden lg:inline-flex", separator: "hidden lg:block" },
} as const;

function AppShellBreadcrumbs({
  crumbs,
  label,
  trailFrom = "sm",
  makesRoom,
  className,
}: {
  crumbs: AppShellBreadcrumb[];
  label: string;
  trailFrom?: keyof typeof CRUMB_TRAIL_FROM;
  /** `headerContent` is there to make room for. */
  makesRoom: boolean;
  className?: string;
}) {
  const lastIndex = crumbs.length - 1;
  const trail = CRUMB_TRAIL_FROM[trailFrom];
  // A narrow header squeezes every crumb: each cuts its own text rather than
  // spilling over the separator and the next crumb.
  const shorten = "block truncate";
  const { onNavigate } = useGuardedNavigation();
  return (
    <Breadcrumb
      aria-label={label}
      className={cn(
        "min-w-0",
        GIVES_WAY_FIRST,
        className
      )}
    >
      <BreadcrumbList
        className={cn("flex-nowrap", makesRoom && MAKES_ROOM.list)}
      >
        {crumbs.map((crumb, index) => {
          const isLast = index === lastIndex;
          const name = crumb.pending ? (
            // A record's name still on its way: keep its place.
            <Skeleton
              aria-hidden="true"
              data-slot="breadcrumb-pending"
              className={cn("h-4 w-24", makesRoom && "min-w-0")}
            />
          ) : isLast ? (
            <BreadcrumbPage className="block truncate">
              {crumb.label}
            </BreadcrumbPage>
          ) : crumb.href ? (
            <BreadcrumbLink asChild className={shorten}>
              <Link href={crumb.href} onNavigate={onNavigate(crumb.href)}>
                {crumb.label}
              </Link>
            </BreadcrumbLink>
          ) : (
            <span className={shorten}>{crumb.label}</span>
          );
          return (
            <React.Fragment key={`${index}-${crumb.label}`}>
              {index > 0 && !makesRoom ? (
                <BreadcrumbSeparator className={trail.separator} />
              ) : null}
              {/* Below `sm` only the page itself is shown. */}
              <BreadcrumbItem
                className={cn(
                  "min-w-0",
                  !isLast && trail.item,
                  makesRoom && (isLast ? MAKES_ROOM.page : MAKES_ROOM.crumb)
                )}
                style={
                  makesRoom && !isLast
                    ? (crumbShrink(lastIndex - index - 1) as React.CSSProperties)
                    : undefined
                }
              >
                {makesRoom && !isLast ? (
                  <span className={MAKES_ROOM.content}>
                    {name}
                    <span
                      aria-hidden="true"
                      data-slot="breadcrumb-separator"
                      className={MAKES_ROOM.separator}
                    >
                      <ChevronRightIcon />
                    </span>
                  </span>
                ) : (
                  name
                )}
              </BreadcrumbItem>
            </React.Fragment>
          );
        })}
      </BreadcrumbList>
    </Breadcrumb>
  );
}

/** Commands grouped by `group`, groups and commands in first-seen order. */
function groupCommands(commands: readonly AppShellCommand[]) {
  const groups = new Map<string, AppShellCommand[]>();
  for (const command of commands) {
    const group = groups.get(command.group);
    if (group) group.push(command);
    else groups.set(command.group, [command]);
  }
  return Array.from(groups, ([heading, items]) => ({ heading, items }));
}

/**
 * A link of a nav group, or one of an item's actions, as ⌘K lists it, with
 * the labels above it.
 */
type NavCommandEntry = {
  key: string;
  kind: "item" | "action";
  /** The item's id, or the action's. */
  id: string;
  label: string;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  keywords?: string[];
  /**
   * The folders and section headings above an item; for an action, the item
   * too.
   */
  path: string[];
  href?: string;
  onSelect?: () => void;
};

/**
 * Every link of the group, folders with an `href` included, each followed by
 * its actions, in the order the nav shows them. A folder without an `href`
 * lists only its actions. Among the group's own items, the modules, `section`
 * changes neither the order nor the path, as in the sidebar.
 */
function navCommandEntries(group: AppShellNavGroup): NavCommandEntry[] {
  const entries: NavCommandEntry[] = [];
  const visit = (items: AppShellNavItem[], ids: string[], path: string[]) => {
    for (const item of items) {
      const itemIds = [...ids, item.id];
      const section = ids.length > 0 ? sectionOf(item) : undefined;
      const itemPath = section === undefined ? path : [...path, section];
      if (item.href !== undefined) {
        entries.push({
          key: itemIds.join("/"),
          kind: "item",
          id: item.id,
          label: item.label,
          icon: item.icon,
          badge: item.badge,
          keywords: item.keywords,
          path: itemPath,
          href: item.href,
        });
      }
      for (const action of item.actions ?? []) {
        entries.push({
          key: `${itemIds.join("/")}#${action.id}`,
          kind: "action",
          id: action.id,
          label: action.label,
          icon: action.icon,
          keywords: action.description ? [action.description] : undefined,
          path: [...itemPath, item.label],
          href: action.href,
          onSelect: action.onSelect,
        });
      }
      if (item.items) {
        visit(inSectionOrder(item.items), itemIds, [...itemPath, item.label]);
      }
    }
  };
  visit(group.items, [], []);
  return entries;
}

/** The value cmdk filters and selects a nav entry by. */
function entryValue(group: AppShellNavGroup, entry: NavCommandEntry): string {
  return entry.path.length === 0
    ? `${group.label} ${entry.label}`
    : `${group.label} ${[...entry.path, entry.label].join(" / ")}`;
}

/** The `shortcuts.value` key of a nav entry. */
function entryShortcutKey(entry: NavCommandEntry): string {
  return entry.kind === "item"
    ? itemShortcutKey(entry.id)
    : actionShortcutKey(entry.id);
}

/**
 * An entry's path and name on one line: "Orders / New order". Without room the
 * path is cut first, then the separator goes, and the name is cut last. The
 * text reads the same as one string: the separator keeps its spaces
 * (`whitespace-pre`), which a flex item would drop. Each label is a `bdi`, so
 * the labels follow the page's direction, as the breadcrumb's do, whatever
 * script each is in.
 */
function EntryName({
  path,
  label,
  pathClassName,
  className,
  ...props
}: Pick<NavCommandEntry, "path" | "label"> & {
  pathClassName?: string;
} & React.ComponentProps<"span">) {
  if (path.length === 0) {
    return (
      <span {...props} className={cn("truncate", className)}>
        {label}
      </span>
    );
  }
  return (
    <span
      {...props}
      data-slot="app-shell-entry-name"
      className={cn("flex min-w-0", className)}
    >
      <span className={cn("truncate", GIVES_WAY_FIRST, pathClassName)}>
        {path.map((part, index) => (
          <React.Fragment key={index}>
            {index > 0 ? " / " : null}
            <bdi>{part}</bdi>
          </React.Fragment>
        ))}
      </span>
      <span
        className={cn(
          "overflow-hidden whitespace-pre",
          GIVES_WAY_SECOND,
          pathClassName
        )}
      >
        {" / "}
      </span>
      <bdi className="truncate">{label}</bdi>
    </span>
  );
}

type NavCommandGroup = { group: AppShellNavGroup; entries: NavCommandEntry[] };

/** A shortcut as keys: Ctrl Shift H. Hidden from assistive tech, which reads `aria-keyshortcuts`. */
function ShortcutKeys({
  shortcut,
  className,
}: {
  shortcut: string;
  className?: string;
}) {
  return (
    <KbdGroup aria-hidden="true" className={cn("shrink-0", className)}>
      {formatShortcut(shortcut).map((part, index) => (
        <Kbd key={index}>{part}</Kbd>
      ))}
    </KbdGroup>
  );
}

/** The entry a shortcut is being recorded for. */
type Recording = { key: string } & Pick<NavCommandEntry, "path" | "label">;

/**
 * The bar under the ⌘K list that assigns and removes the highlighted entry's
 * shortcut. Its buttons are reached with Tab from the search box, so the
 * keyboard needs no buttons inside the options. While recording it says what
 * to do, and why a combo was refused.
 */
function ShortcutBar({
  navGroups,
  shortcuts,
  labels,
  recording,
  rejected,
  onRecordingChange,
}: {
  navGroups: NavCommandGroup[];
  shortcuts: AppShellShortcuts;
  labels: Required<AppShellLabels>;
  recording: Recording | null;
  rejected: string | null;
  onRecordingChange: (recording: Recording | null) => void;
}) {
  const selected = useCommandState((state) => state.value);
  const labelId = React.useId();
  const targets = React.useMemo(() => {
    const map = new Map<string, Recording>();
    for (const { group, entries } of navGroups) {
      for (const entry of entries) {
        map.set(entryValue(group, entry), {
          key: entryShortcutKey(entry),
          path: entry.path,
          label: entry.label,
        });
      }
    }
    return map;
  }, [navGroups]);
  const target = recording ?? targets.get(selected);
  if (!target) return null;
  const current = shortcuts.value[target.key];

  return (
    <div
      data-slot="app-shell-shortcut-bar"
      className="flex flex-wrap items-center gap-2 border-t px-3 py-2 text-xs"
      // cmdk handles Enter and the arrows on the whole menu; here they belong
      // to the bar's buttons. Escape still closes the dialog (Radix listens
      // on the document).
      onKeyDown={(event) => event.stopPropagation()}
    >
      <EntryName
        id={labelId}
        path={target.path}
        label={target.label}
        className="text-muted-foreground min-w-0 flex-1"
      />
      {recording ? (
        <span role="status" className="text-foreground">
          {labels.pressShortcut}
        </span>
      ) : current ? (
        <ShortcutKeys shortcut={current} />
      ) : null}
      {recording && rejected ? (
        <span role="alert" className="text-destructive flex items-center gap-1">
          {labels.shortcutReserved}
          <ShortcutKeys shortcut={rejected} />
        </span>
      ) : null}
      {!recording && current ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-describedby={labelId}
          onClick={() => {
            const next = { ...shortcuts.value };
            delete next[target.key];
            shortcuts.onChange(next);
          }}
        >
          <XIcon aria-hidden="true" />
          {labels.removeShortcut}
        </Button>
      ) : null}
      <Button
        type="button"
        variant="outline"
        size="sm"
        aria-describedby={labelId}
        aria-pressed={recording !== null}
        className="aria-pressed:bg-accent aria-pressed:text-accent-foreground"
        onClick={() => onRecordingChange(recording ? null : target)}
      >
        <KeyboardIcon aria-hidden="true" />
        {labels.assignShortcut}
      </Button>
    </div>
  );
}

function AppShellCommandMenu({
  open,
  onOpenChange,
  navGroups,
  commands,
  labels,
  run,
  shortcuts,
  recording,
  rejected,
  onRecordingChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  navGroups: NavCommandGroup[];
  commands: readonly AppShellCommand[];
  labels: Required<AppShellLabels>;
  run: (entry: NavCommandEntry) => void;
  shortcuts?: AppShellShortcuts;
  recording: Recording | null;
  rejected: string | null;
  onRecordingChange: (recording: Recording | null) => void;
}) {
  const commandGroups = React.useMemo(
    () => groupCommands(commands),
    [commands]
  );
  const choose = (action: () => void) => {
    onOpenChange(false);
    action();
  };

  // cmdk filters on `value` and selects by it, so each value carries its group
  // label, its folders and its sections: searching one of those names lists
  // its entries, and an item label that repeats in two places stays two distinct
  // entries.
  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title={labels.commandTitle}
      description={labels.commandPlaceholder}
      inputLabel={labels.commandPlaceholder}
      closeLabel={labels.close}
    >
      <CommandInput placeholder={labels.commandPlaceholder} />
      <CommandList label={labels.commandTitle}>
        <CommandEmpty>{labels.commandEmpty}</CommandEmpty>
        {navGroups.map(({ group, entries }) => (
          <CommandGroup key={`nav-${group.id}`} heading={group.label}>
            {entries.map((entry) => {
              const shortcut = shortcuts?.value[entryShortcutKey(entry)];
              return (
                <CommandItem
                  key={entry.key}
                  value={entryValue(group, entry)}
                  keywords={entry.keywords}
                  aria-keyshortcuts={
                    shortcut ? ariaKeyShortcut(shortcut) : undefined
                  }
                  onSelect={() => choose(() => run(entry))}
                >
                  <ItemIcon icon={entry.icon} />
                  <EntryName
                    path={entry.path}
                    label={entry.label}
                    pathClassName="text-muted-foreground"
                  />
                  {hasContent(entry.badge) ? (
                    <span className="ml-auto">{entry.badge}</span>
                  ) : null}
                  {shortcut ? (
                    <ShortcutKeys
                      shortcut={shortcut}
                      className={hasContent(entry.badge) ? "ml-2" : "ml-auto"}
                    />
                  ) : null}
                </CommandItem>
              );
            })}
          </CommandGroup>
        ))}
        {commandGroups.map((group) => (
          <CommandGroup
            key={`command-${group.heading}`}
            heading={group.heading}
          >
            {group.items.map((command) => (
              <CommandItem
                key={command.id}
                value={`${command.group} ${command.label}`}
                keywords={command.keywords}
                onSelect={() => choose(command.onSelect)}
              >
                <ItemIcon icon={command.icon} />
                <span className="truncate">{command.label}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
      </CommandList>
      {shortcuts ? (
        <ShortcutBar
          navGroups={navGroups}
          shortcuts={shortcuts}
          labels={labels}
          recording={recording}
          rejected={rejected}
          onRecordingChange={onRecordingChange}
        />
      ) : null}
    </CommandDialog>
  );
}

/**
 * Records a shortcut while `recording` is set: every key press is taken
 * before anything else sees it (the search box, cmdk, the dialog's Escape).
 * Escape cancels; a reserved combo is refused; any other combo with Ctrl,
 * Alt or ⌘ is assigned, taken from any entry that had it.
 */
function useShortcutRecorder(
  shortcuts: AppShellShortcuts | undefined,
  recording: Recording | null,
  setRecording: (recording: Recording | null) => void,
  setRejected: (combo: string | null) => void
) {
  React.useEffect(() => {
    if (!shortcuts || !recording) return;
    const onKeyDown = (event: KeyboardEvent) => {
      // Plain Tab still moves focus.
      if (
        event.key === "Tab" &&
        !event.ctrlKey &&
        !event.altKey &&
        !event.metaKey
      ) {
        return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.key === "Escape") {
        setRecording(null);
        setRejected(null);
        return;
      }
      const combo = shortcutFromEvent(event);
      if (!combo) return;
      if (isReservedShortcut(combo, shortcuts.reserved)) {
        setRejected(combo);
        return;
      }
      const next: Record<string, string> = {};
      for (const [key, value] of Object.entries(shortcuts.value)) {
        if (key !== recording.key && normalizeShortcut(value) !== combo) {
          next[key] = value;
        }
      }
      next[recording.key] = combo;
      shortcuts.onChange(next);
      setRecording(null);
      setRejected(null);
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [shortcuts, recording, setRecording, setRejected]);
}

/**
 * Fires the entry a pressed shortcut is assigned to, from anywhere, except
 * while recording. A press a page already handled (`defaultPrevented`), an
 * auto-repeat of a held combo, a reserved combo and a key for an entry not in
 * the nav are left alone.
 */
function useShortcutFiring(
  shortcuts: AppShellShortcuts | undefined,
  recording: Recording | null,
  navGroups: NavCommandGroup[],
  fire: (entry: NavCommandEntry) => void
) {
  const targets = React.useMemo(() => {
    const map = new Map<string, NavCommandEntry>();
    for (const { entries } of navGroups) {
      for (const entry of entries) {
        const key = entryShortcutKey(entry);
        if (!map.has(key)) map.set(key, entry);
      }
    }
    return map;
  }, [navGroups]);

  React.useEffect(() => {
    if (!shortcuts || recording) return;
    const onKeyDown = (event: KeyboardEvent) => {
      // A held combo auto-repeats; it fires once.
      if (event.defaultPrevented || event.repeat) return;
      const combo = shortcutFromEvent(event);
      if (!combo || isReservedShortcut(combo, shortcuts.reserved)) return;
      for (const [key, value] of Object.entries(shortcuts.value)) {
        if (normalizeShortcut(value) !== combo) continue;
        const entry = targets.get(key);
        if (!entry) continue;
        event.preventDefault();
        fire(entry);
        return;
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [shortcuts, recording, targets, fire]);
}

const NO_COMMANDS: readonly AppShellCommand[] = [];

/** The rail layout's widths: the rail expanded and collapsed. */
const RAIL_STYLE = RAIL_WIDTHS as React.CSSProperties;

/*
 * The rail's start side: a 2rem entry sits in the middle of the collapsed
 * rail, and stays at that spot while the rail collapses or expands. Centring
 * the entries in the icon rail instead moved them on the first frame, while
 * the rail was still wide, and they slid back as it narrowed. The end side
 * keeps the group's own padding, so labels keep their room.
 */
const RAIL_INSET = "ps-[calc((var(--sidebar-width-icon)-2rem)/2)]";

/*
 * The rail's entries while it collapses or expands: each button resizes at the
 * rail's own pace (200ms linear, not the button's 150ms ease), so its chip
 * keeps up with the rail's edge. The label fades, and is clipped rather than
 * ellipsized: an ellipsis moved a letter at a time as the button narrowed or
 * widened, while a clipped label stays still under the moving edge. With
 * reduced motion both snap.
 */
const RAIL_MOTION = {
  button: "duration-200 ease-linear motion-reduce:transition-none",
  label:
    "text-clip! transition-opacity duration-200 ease-linear motion-reduce:transition-none group-data-[collapsible=icon]:opacity-0",
} as const;

/** The page list next to the rail, from `pageListFrom` up. */
const PAGE_LIST_FROM = {
  md: "md:flex",
  lg: "lg:flex",
  xl: "xl:flex",
  "2xl": "2xl:flex",
} as const;

/** The header's page-list button: from 768px up to `pageListFrom`. */
const PAGE_LIST_BUTTON = {
  md: "hidden",
  lg: "hidden md:inline-flex lg:hidden",
  xl: "hidden md:inline-flex xl:hidden",
  "2xl": "hidden md:inline-flex 2xl:hidden",
} as const;

/** Tailwind's breakpoints, for the width the page list shows as a column from. */
const PAGE_LIST_MEDIA = {
  md: "(min-width: 48rem)",
  lg: "(min-width: 64rem)",
  xl: "(min-width: 80rem)",
  "2xl": "(min-width: 96rem)",
} as const;

/** The longest of `hrefs`, the most specific page; null when there is none. */
function longest(hrefs: readonly string[]): string | null {
  let best: string | null = null;
  for (const href of hrefs)
    if (best === null || href.length > best.length) best = href;
  return best;
}

/**
 * The header's page-list button and its sheet, below `pageListFrom`. Rendered
 * only while the current entry has pages, so leaving them drops its state.
 */
function PageListSheet({
  from,
  fold,
  title,
  description,
  labels,
  side,
  children,
}: {
  from: NonNullable<AppShellProps["pageListFrom"]>;
  /**
   * With `contentMin`: the value, and the media query that is true while the
   * page list is a column. It replaces `from`.
   */
  fold?: { value: number; column: string };
  /** The sidebar's side: the sheet opens from it. */
  side: "left" | "right";
  title: string;
  description: React.ReactNode;
  labels: Required<AppShellLabels>;
  children: (close: () => void) => React.ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = React.useState(false);
  const [openedOn, setOpenedOn] = React.useState(pathname);
  const column = useMediaQuery(fold ? fold.column : PAGE_LIST_MEDIA[from]);
  const [wasColumn, setWasColumn] = React.useState(column);
  if (wasColumn !== column) setWasColumn(column);
  // Another page (Back, ⌘K, a shortcut), or a window that grows wide enough
  // for the column while the sheet is open, closes the sheet. A window that
  // already is wide enough does not: with the generated CSS of `contentMin`
  // blocked, the button stays and must open the sheet at any width.
  if (open && (openedOn !== pathname || (column && !wasColumn)))
    setOpen(false);
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setOpenedOn(pathname);
      }}
    >
      <SheetTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={title}
          title={title}
          data-slot="app-shell-page-list-button"
          data-app-shell-content-min={
            fold ? contentMinAttribute(fold.value) : undefined
          }
          className={cn(
            "-ml-1",
            // With contentMin the generated CSS hides it above the fold. If
            // that CSS is blocked the button stays, and so do the pages.
            fold ? "hidden md:inline-flex" : PAGE_LIST_BUTTON[from]
          )}
        >
          <PanelLeftIcon aria-hidden="true" />
        </Button>
      </SheetTrigger>
      <SheetContent
        side={side}
        closeLabel={labels.close}
        data-slot="app-shell-page-list-sheet"
        className="bg-sidebar text-sidebar-foreground w-72 gap-0 p-0"
      >
        <SheetHeader className="sr-only">
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription>{description}</SheetDescription>
        </SheetHeader>
        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-auto pt-10">
          {children(() => setOpen(false))}
        </div>
      </SheetContent>
    </Sheet>
  );
}

/** The items under the rail's current entry, as one group headed by its label. */
function pageListGroups(entry: AppShellNavItem): AppShellNavGroup[] {
  return [{ id: entry.id, label: entry.label, items: entry.items ?? [] }];
}

/**
 * The rail: each group's top-level items, without their folders. An entry
 * links to its `href` or to the first page under it.
 */
function RailNav({
  groups,
  current,
  activeHref,
  labels,
  shortcuts,
  prefetch,
}: {
  groups: AppShellNavGroup[];
  current: AppShellNavItem | undefined;
  activeHref: string | null;
  labels: Required<AppShellLabels>;
  shortcuts?: AppShellShortcuts;
  prefetch: "viewport" | "intent";
}) {
  const links = useNavLinkProps(prefetch);
  const pathname = usePathname();
  const idPrefix = React.useId();
  const { isNarrow, state, setOpen } = useSidebar(APP_SHELL_SIDEBAR_NAME);
  const { collapse } = React.useContext(ShellSidebarContext);
  const navRef = React.useRef<HTMLElement>(null);
  const currentId = current?.id;

  // Keep the current entry in view, as the tree does with the current page.
  React.useEffect(() => {
    const active = navRef.current?.querySelector('[data-active="true"]');
    if (active) scrollIntoViewVertically(active);
  }, [pathname, state]);

  const entryHrefs = new Map<string, string>();
  for (const group of groups) {
    for (const item of group.items) {
      const href = firstHref(item);
      if (href !== undefined) entryHrefs.set(item.id, href);
    }
  }

  const tree: NavTreeState = {
    // By id: two entries may open the same first page.
    isItemActive: (_href, item) => item.id === currentId,
    isFolderOpen: () => false,
    onFolderOpenChange: () => {},
    // On a narrow screen, a choice puts back the icon rail the toggle expanded.
    onLinkClick: () => {
      if (isNarrow && state === "expanded") setOpen(false);
    },
    moreActionsLabel: labels.moreActions,
    keyShortcut: shortcutLabel(shortcuts),
    linkPrefetch: links.linkPrefetch,
    linkGuard: links.linkGuard,
    // Names show in tooltips only while the rail can be icons.
    tooltips: collapse === "icon",
    rowMotion: RAIL_MOTION,
    // An entry that is the page says so; one that holds it is only current.
    ariaCurrent: (item) => (item.href === activeHref ? "page" : "true"),
  };

  return (
    <nav
      ref={navRef}
      aria-label={labels.navigation}
      data-slot="app-shell-rail"
      className="flex flex-col gap-2"
    >
      <NavTreeContext.Provider value={tree}>
        {groups.map((group, groupIndex) => {
          const labelId = `${idPrefix}-group-${groupIndex}`;
          return (
            <SidebarGroup key={group.id} className={RAIL_INSET}>
              <SidebarGroupLabel id={labelId}>{group.label}</SidebarGroupLabel>
              <SidebarMenu aria-labelledby={labelId}>
                {group.items.map((item) => {
                  const href = entryHrefs.get(item.id);
                  if (href === undefined) return null;
                  // The entry and its actions: its folders live in the page list.
                  const entry = { ...item, items: undefined };
                  return (
                    <NavLinkRow
                      key={item.id}
                      item={entry}
                      href={href}
                      depth={0}
                    />
                  );
                })}
              </SidebarMenu>
            </SidebarGroup>
          );
        })}
      </NavTreeContext.Provider>
    </nav>
  );
}

/**
 * The rail's bottom button: collapses it to icons or expands it again. Where
 * the rail can be pinned (`contentMin`, below its threshold) it pins it open or
 * unpins it instead, and the wide-screen choice is left alone.
 */
function RailToggle({ labels }: { labels: Required<AppShellLabels> }) {
  const { state, toggleSidebar, isNarrow, narrowPending, setOpen } =
    useSidebar(APP_SHELL_SIDEBAR_NAME);
  const { pin } = React.useContext(ShellSidebarContext);
  const expanded = state === "expanded";
  // Until the width is known, a pinned rail shows what it will in the narrow
  // range, where a pin is made: its text is on screen, and does not change
  // when the page hydrates.
  const pinning = pin !== null && (isNarrow || (narrowPending && pin.pinned));
  let label = expanded ? labels.collapseRail : labels.expandRail;
  let Icon = expanded ? PanelLeftCloseIcon : PanelLeftOpenIcon;
  if (pin && pinning) {
    label = pin.pinned ? labels.unpinRail : labels.pinRail;
    Icon = pin.pinned ? PinOffIcon : PinIcon;
  }
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <SidebarMenuButton
          name={APP_SHELL_SIDEBAR_NAME}
          tooltip={label}
          aria-label={label}
          data-slot="app-shell-rail-toggle"
          onClick={() => {
            if (!pin || !pinning) {
              toggleSidebar();
              return;
            }
            // Pinning from a peek ends the peek, so that unpinning later
            // lands on icons and not on a peek.
            if (!pin.pinned) setOpen(false);
            pin.setPinned(!pin.pinned);
          }}
          className={RAIL_MOTION.button}
        >
          <Icon aria-hidden="true" />
          {/* Shown only while the rail is expanded, so it keeps that text: a
              swap to "expand" on the first frame would show while the label
              is still on screen. The button's name follows the state. Where it
              pins, the text is the name, since it shows in a peek and when
              pinned. */}
          <span className={RAIL_MOTION.label}>
            {pinning ? label : labels.collapseRail}
          </span>
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}

/** The shell's rail container, which carries the id from `AppShell`. */
function railElement(railId: string) {
  return document.querySelector<HTMLElement>(
    `[data-app-shell-rail="${railId}"]`
  );
}

/** In the rail: its container, edge strip included, and its portalled menus. */
function inRail(rail: Element | null, target: EventTarget | null) {
  return (
    target instanceof Element &&
    (rail?.contains(target) === true ||
      target.closest("[data-app-shell-rail-portal]") !== null)
  );
}

/**
 * Whether a press or focus on `target` is the rail's own: in it, or on a
 * `SidebarTrigger` of the shell's own provider (in `headerActions`, say),
 * which toggles the rail itself. A trigger of a `PageSidebar` has a provider of
 * its own, so it counts as outside.
 */
function belongsToRail(rail: Element | null, target: EventTarget | null) {
  if (inRail(rail, target)) return true;
  if (!(target instanceof Element)) return false;
  return (
    target
      .closest('[data-sidebar="trigger"]')
      ?.closest('[data-slot="sidebar-wrapper"]')
      ?.hasAttribute("data-app-shell-layout") === true
  );
}

/**
 * The rail's peek and where focus goes when the rail closes. Renders nothing.
 *
 * While the rail peeks open over the page (below its threshold, with
 * `contentMin`, unpinned) it closes on Escape, a press or focus outside it, the
 * window losing focus to an iframe, or another page. "Inside" is the whole
 * sidebar container, edge strip included, the rail's own portalled menus and the
 * shell's own `SidebarTrigger`s. Presses and focus are read in the capture
 * phase, so a handler that stops them still closes it; Escape is read when it
 * bubbles, so an open menu or dialog that took it keeps it.
 *
 * Focus: a peek that the shortcut opened takes focus to the current entry, since
 * Tab could not reach the rail from the page and would close it. When the rail
 * closes (a peek, or a pin that is undone) with focus in it, focus goes back to
 * where the shortcut found it; and when that is gone or cannot take focus, or
 * what had focus is hidden by the fold (an entry's actions), to the rail's
 * button. Focus is left alone when it moved out on purpose: a press or focus
 * outside, a link (the page changes), a dialog an action opened. An action
 * chosen in an entry's menu is handled by the menu (`NavItemActions`).
 */
function RailPeek({ railId }: { railId: string }) {
  const { peek, open, isNarrow, setOpen } = useSidebar(APP_SHELL_SIDEBAR_NAME);
  const pathname = usePathname();
  // A peek or a pin: the rail is open in its narrow range.
  const railOpen = isNarrow && open;
  const close = React.useRef(setOpen);
  /** Where focus was when the shortcut opened the peek. */
  const returnFocus = React.useRef<HTMLElement | null>(null);
  /** Whether focus was last in the rail, while it was open. */
  const focusInRail = React.useRef(false);
  /** How the rail closes, when focus left it on purpose. */
  const closedFrom = React.useRef<"outside" | "link" | null>(null);
  const wasOpen = React.useRef(false);
  const lastPathname = React.useRef(pathname);

  React.useEffect(() => {
    close.current = setOpen;
  });

  // Another page: Back, ⌘K, a shortcut, a link outside the rail.
  React.useEffect(() => {
    if (lastPathname.current === pathname) return;
    lastPathname.current = pathname;
    if (!peek) return;
    closedFrom.current = "outside";
    close.current(false);
  }, [pathname, peek]);

  // A peek that the shortcut opened leaves focus on the page: it goes to the
  // current entry. One that the edge strip opened already has it. A pin has no
  // place to give focus back to.
  React.useEffect(() => {
    if (!peek) {
      if (railOpen) returnFocus.current = null;
      return;
    }
    const container = railElement(railId);
    const active = document.activeElement;
    if (!container || container.contains(active)) {
      returnFocus.current = null;
      return;
    }
    returnFocus.current =
      active instanceof HTMLElement && active !== document.body ? active : null;
    const entries = '[data-slot="app-shell-rail"] [data-sidebar="menu-button"]';
    (
      container.querySelector<HTMLElement>(`${entries}[data-active="true"]`) ??
      container.querySelector<HTMLElement>(entries)
    )?.focus();
  }, [peek, railOpen, railId]);

  // What the close needs to know, while the rail is open: where focus is and
  // whether a link was followed.
  React.useEffect(() => {
    if (!railOpen) return;
    const rail = () => railElement(railId);
    focusInRail.current = inRail(rail(), document.activeElement);
    const onFocusIn = (event: FocusEvent) => {
      focusInRail.current = inRail(rail(), event.target);
    };
    const onClick = (event: MouseEvent) => {
      if (
        inRail(rail(), event.target) &&
        (event.target as Element).closest("a[href]")
      )
        closedFrom.current = "link";
    };
    document.addEventListener("focusin", onFocusIn, true);
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("focusin", onFocusIn, true);
      document.removeEventListener("click", onClick, true);
    };
  }, [railOpen, railId]);

  React.useEffect(() => {
    if (!peek) return;
    const onOutside = (event: Event) => {
      if (belongsToRail(railElement(railId), event.target)) return;
      closedFrom.current = "outside";
      close.current(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || event.isComposing)
        return;
      close.current(false);
    };
    const onBlur = () => {
      // A press inside an iframe moves focus to the frame: that is on purpose.
      // Alt+Tab leaves it where it was, so it still counts as in the rail.
      if (!inRail(railElement(railId), document.activeElement))
        closedFrom.current = "outside";
      close.current(false);
    };
    document.addEventListener("pointerdown", onOutside, true);
    document.addEventListener("focusin", onOutside, true);
    document.addEventListener("keydown", onKeyDown);
    // A press inside an iframe never reaches the document: the window loses focus.
    window.addEventListener("blur", onBlur);
    return () => {
      document.removeEventListener("pointerdown", onOutside, true);
      document.removeEventListener("focusin", onOutside, true);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("blur", onBlur);
    };
  }, [peek, railId]);

  // The rail closed, a peek or a pin: where focus goes.
  React.useEffect(() => {
    const was = wasOpen.current;
    wasOpen.current = railOpen;
    if (railOpen || !was) return;
    const from = closedFrom.current;
    const back = returnFocus.current;
    const had = focusInRail.current;
    closedFrom.current = null;
    returnFocus.current = null;
    focusInRail.current = false;
    // Out of the narrow range, or focus left on purpose, or was never here.
    if (!isNarrow || from === "outside" || !had) return;
    const rail = railElement(railId);
    const active = document.activeElement;
    const hidden =
      active === null ||
      active === document.body ||
      (active instanceof HTMLElement &&
        rail?.contains(active) === true &&
        active.checkVisibility?.() === false);
    if (
      from !== "link" &&
      back?.isConnected &&
      (hidden || rail?.contains(active))
    ) {
      // The page may have scrolled since: it stays where it is.
      back.focus({ preventScroll: true });
      // It may have been disabled or hidden meanwhile: then focus did not move.
      if (document.activeElement === back) return;
    }
    if (hidden)
      rail
        ?.querySelector<HTMLElement>('[data-slot="app-shell-rail-toggle"]')
        ?.focus();
  }, [railOpen, isNarrow, railId]);

  return null;
}

/**
 * The rail layout's sidebar content: the rail and its toggle, or on phones
 * (where the sidebar is a sheet) the whole tree.
 */
function RailSidebarBody({
  brand,
  groups,
  current,
  activeHref,
  isActive,
  labels,
  folders,
  navFilter,
  shortcuts,
  prefetch,
}: {
  /** Heads the phone sheet, as in the tree layout. */
  brand: React.ReactNode;
  groups: AppShellNavGroup[];
  current: AppShellNavItem | undefined;
  activeHref: string | null;
  isActive?: (href: string, pathname: string) => boolean;
  labels: Required<AppShellLabels>;
  folders: OpenFolders;
  navFilter: boolean;
  shortcuts?: AppShellShortcuts;
  prefetch: "viewport" | "intent";
}) {
  const { isMobile } = useSidebar(APP_SHELL_SIDEBAR_NAME);
  const { collapse } = React.useContext(ShellSidebarContext);
  if (isMobile) {
    return (
      <>
        <SidebarHeader className="min-h-16 justify-center border-b">
          {brand}
        </SidebarHeader>
        <SidebarContent>
          <AppShellNav
            groups={groups}
            isActive={isActive}
            labels={labels}
            folders={folders}
            navFilter={navFilter}
            shortcuts={shortcuts}
            prefetch={prefetch}
          />
        </SidebarContent>
      </>
    );
  }
  return (
    <>
      <SidebarContent>
        <RailNav
          groups={groups}
          current={current}
          activeHref={activeHref}
          labels={labels}
          shortcuts={shortcuts}
          prefetch={prefetch}
        />
      </SidebarContent>
      {/* A column never collapses, so it has no toggle. */}
      {collapse === "none" ? null : (
        <SidebarFooter className={RAIL_INSET}>
          <RailToggle labels={labels} />
        </SidebarFooter>
      )}
    </>
  );
}

/*
 * The filled chrome, under an element with
 * data-app-shell-chrome="filled": the shell's root when `chrome="filled"`,
 * or an element the app wraps the shell in. The header and the rail (in the
 * tree layout: the sidebar) take the chrome colours, a highlight line runs
 * under the header, and the pages sit on the canvas colour. A phone's sheet is
 * in a portal, outside that element: the rail layout's keeps the page's
 * colours, the tree's is filled by `ShellSidebar`.
 */
const FILLED = {
  surface: "in-data-[app-shell-chrome=filled]:chrome-surface",
  rail: "in-data-[app-shell-chrome=filled]:chrome-rail",
  sidebar: "in-data-[app-shell-chrome=filled]:chrome-sidebar",
  // The header's own bottom border, so it stays 4rem tall (border-box): `--chrome-line` when set, else the highlight.
  line: "in-data-[app-shell-chrome=filled]:border-b-2 in-data-[app-shell-chrome=filled]:border-b-chrome-line",
  canvas: "in-data-[app-shell-chrome=filled]:bg-chrome-canvas",
} as const;

/*
 * The tree layout's root shows around a floating sidebar and around an inset
 * page. Filled, that is the canvas next to a floating sidebar and the
 * sidebar's fill around an inset page. Two selectors each: `in-data-*` never
 * matches the element that carries the attribute, the root itself. The
 * `has-data-*` part outweighs `SidebarProvider`'s own inset background.
 */
const FILLED_ROOT = {
  sidebar: undefined,
  floating:
    "data-[app-shell-chrome=filled]:has-data-[variant=floating]:bg-chrome-canvas in-data-[app-shell-chrome=filled]:has-data-[variant=floating]:bg-chrome-canvas",
  inset:
    "data-[app-shell-chrome=filled]:has-data-[variant=inset]:bg-[var(--chrome-rail,var(--chrome))] in-data-[app-shell-chrome=filled]:has-data-[variant=inset]:bg-[var(--chrome-rail,var(--chrome))]",
} as const;

/**
 * The application frame: a sidebar of grouped links that collapses to an
 * icon rail (an off-canvas sheet on mobile), a header with the breadcrumb and
 * a search button, and a ⌘K / Ctrl+K command menu over the same links plus
 * `commands`. Every text arrives through `labels`.
 */
export function AppShell({
  nav,
  brand,
  userMenu,
  breadcrumbs,
  pageTitle,
  headerStart,
  headerContent,
  headerActions,
  commands,
  defaultOpen,
  onOpenChange,
  railBelow,
  contentMin,
  nonce,
  defaultRailPinned,
  onRailPinChange,
  sidebarCollapse = "icon",
  sidebarVariant = "sidebar",
  sidebarSide = "left",
  navLayout = "tree",
  pageListFrom = "md",
  currentEntryBadge = true,
  chrome = "default",
  isActive,
  onNavigate,
  openFolders,
  onOpenFoldersChange,
  navFilter = false,
  shortcuts,
  navPrefetch = "viewport",
  labels,
  className,
  classNames,
  children,
}: AppShellProps): React.JSX.Element {
  const text = resolveLabels(labels);
  const chromeAttribute = chrome === "filled" ? "filled" : undefined;
  const hasBreadcrumbs = breadcrumbs !== undefined && breadcrumbs.length > 0;
  const [commandOpen, setCommandOpen] = React.useState(false);
  const groups = React.useMemo(() => pruneNav(nav), [nav]);
  // Kept here, not in the nav, so the mobile sheet's folders survive the
  // sheet closing.
  const folders = useOpenFolders(
    groups,
    isActive,
    openFolders,
    onOpenFoldersChange
  );
  const push = useAppShellNavigate();
  const navigate = onNavigate ?? push;
  const pathname = usePathname();
  const rail = navLayout === "rail";
  const side: ShellSidebarOptions["side"] =
    sidebarSide === "right" ? "right" : "left";
  // A right sidebar's icons cannot stay put while it shrinks: no icon rail there.
  const collapse: ShellSidebarOptions["collapse"] =
    side === "right" && sidebarCollapse === "icon"
      ? "offcanvas"
      : sidebarCollapse;
  // The rail layout and a column have no style of their own.
  const variant = rail || collapse === "none" ? "sidebar" : sidebarVariant;
  // `contentMin` folds the rail layout's left rail and its page list. An
  // off-screen rail (and the tree layout) keeps `railBelow` and `pageListFrom`.
  const minValue =
    rail && collapse !== "offcanvas" && isContentMin(contentMin)
      ? contentMin
      : undefined;
  const minFolds =
    minValue === undefined ? undefined : contentMinFolds(minValue);
  const minAttribute =
    minValue === undefined ? undefined : contentMinAttribute(minValue);
  // With `contentMin` an icon rail can be pinned open in its narrow range. The
  // pin is saved here, once per change, and reported to the app.
  const pinnable = minValue !== undefined && collapse === "icon";
  const [railPinned, setRailPinned] = React.useState(defaultRailPinned === true);
  const pinned = pinnable && railPinned;
  const railId = React.useId();
  const changeRailPin = React.useCallback(
    (next: boolean) => {
      document.cookie = railPinCookie(next);
      setRailPinned(next);
      onRailPinChange?.(next);
    },
    [onRailPinChange]
  );
  // On a pinned rail the edge strip and ⌘B / Ctrl+B mean "close it".
  const handleNarrowToggle = React.useCallback(
    (name: string) => {
      if (name === APP_SHELL_SIDEBAR_NAME) changeRailPin(false);
    },
    [changeRailPin]
  );
  const sidebarOptions = React.useMemo<ShellSidebarOptions>(
    () => ({
      collapse,
      side,
      pin: pinnable ? { pinned, setPinned: changeRailPin } : null,
    }),
    [collapse, side, pinnable, pinned, changeRailPin]
  );
  const minCss =
    minValue === undefined
      ? undefined
      : contentMinCss({
          contentMin: minValue,
          rail: collapse === "none" ? "none" : "icon",
          pin: pinnable,
        });
  // A rail that stays open (a column, or pinned) leaves the page list room
  // only from the open rail's sum.
  const pageListFold =
    minValue === undefined || minFolds === undefined
      ? undefined
      : {
          value: minValue,
          column: `(width >= ${DESKTOP_MIN}) and (width >= ${
            collapse === "none" || pinned
              ? minFolds.pageListRailOpen
              : minFolds.pageList
          })`,
        };
  // A column never collapses, so the narrow range does not apply to it.
  const collapseBelow =
    collapse === "none" ? undefined : (minFolds?.railIcons ?? railBelow);
  // The rail's active page and current entry, the top-level item that holds
  // it. With `isActive`, the longest href it accepts is the page.
  const { current, activeHref } = React.useMemo(() => {
    if (!rail) return { current: undefined, activeHref: null };
    const hrefs = navHrefs(groups);
    const page = isActive
      ? longest(hrefs.filter((href) => isActive(href, pathname)))
      : matchActiveHref(hrefs, pathname);
    return {
      current:
        page === null
          ? undefined
          : currentEntry(groups, (href) => href === page),
      activeHref: page,
    };
  }, [rail, groups, pathname, isActive]);
  const navGroups = React.useMemo(
    () => groups.map((group) => ({ group, entries: navCommandEntries(group) })),
    [groups]
  );
  const run = React.useCallback(
    (entry: NavCommandEntry) => {
      if (entry.href !== undefined) navigate(entry.href);
      else entry.onSelect?.();
    },
    [navigate]
  );
  const [recording, setRecording] = React.useState<Recording | null>(null);
  const [rejected, setRejected] = React.useState<string | null>(null);
  useShortcutRecorder(shortcuts, recording, setRecording, setRejected);
  const fire = React.useCallback(
    (entry: NavCommandEntry) => {
      setCommandOpen(false);
      run(entry);
    },
    [run]
  );
  useShortcutFiring(shortcuts, recording, navGroups, fire);
  const handleCommandOpenChange = React.useCallback((open: boolean) => {
    setCommandOpen(open);
    if (!open) {
      setRecording(null);
      setRejected(null);
    }
  }, []);

  // ⌘K / Ctrl+K opens the menu from anywhere, text fields included.
  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // `key` is missing on the keydown some browsers fire for autofill.
      if (
        (event.metaKey || event.ctrlKey) &&
        event.key?.toLowerCase() === "k"
      ) {
        event.preventDefault();
        setCommandOpen(true);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleOpenChange = React.useMemo(
    () =>
      onOpenChange
        ? (openNames: string[]) =>
            onOpenChange(openNames.includes(APP_SHELL_SIDEBAR_NAME))
        : undefined,
    [onOpenChange]
  );

  const searchButton = (
    <Button
      type="button"
      variant="outline"
      size="sm"
      aria-haspopup="dialog"
      aria-keyshortcuts="Meta+K Control+K"
      className="text-muted-foreground"
      onClick={() => setCommandOpen(true)}
    >
      <SearchIcon aria-hidden="true" className="size-4" />
      <span className="sr-only sm:not-sr-only">{text.search}</span>
      <Kbd aria-hidden="true" className="hidden sm:inline-flex">
        ⌘K
      </Kbd>
    </Button>
  );
  const commandMenu = (
    <AppShellCommandMenu
      open={commandOpen}
      onOpenChange={handleCommandOpenChange}
      navGroups={navGroups}
      commands={commands ?? NO_COMMANDS}
      labels={text}
      run={run}
      shortcuts={shortcuts}
      recording={recording}
      rejected={rejected}
      onRecordingChange={(next) => {
        setRecording(next);
        setRejected(null);
      }}
    />
  );
  // It does not shrink: in the middle of the row, a wrapper that did would let
  // a control that cannot (a Button) spill over the items after it.
  const headerStartRow = hasContent(headerStart) ? (
    <div
      data-slot="app-shell-header-start"
      className="flex shrink-0 items-center gap-2"
    >
      {headerStart}
    </div>
  ) : null;

  if (rail) {
    const pages =
      current?.items !== undefined && current.items.length > 0
        ? pageListGroups(current)
        : null;
    const pageListNav = (onPageListLinkClick?: () => void) =>
      pages ? (
        <AppShellNav
          groups={pages}
          isActive={isActive}
          labels={text}
          folders={folders}
          navFilter={navFilter}
          shortcuts={shortcuts}
          prefetch={navPrefetch}
          placement="pageList"
          onPageListLinkClick={onPageListLinkClick}
        />
      ) : null;
    return (
      <ShellSidebarContext.Provider value={sidebarOptions}>
        <SidebarProvider
          defaultOpen={defaultOpen}
          onOpenChange={handleOpenChange}
          collapseBelow={collapseBelow}
          narrowOpen={pinnable ? (pinned ? "pinned" : "peek") : undefined}
          onNarrowToggle={pinnable ? handleNarrowToggle : undefined}
          className={cn("flex-col", className)}
          style={RAIL_STYLE}
          data-app-shell-layout="rail"
          data-app-shell-chrome={chromeAttribute}
          data-app-shell-content-min={minAttribute}
          data-rail-pin={pinned ? "open" : undefined}
          data-rail-wide={
            pinnable && defaultOpen === false ? "closed" : undefined
          }
        >
          {/* First, so the rules exist before the shell paints. */}
          {minCss ? (
            <style
              nonce={nonce}
              dangerouslySetInnerHTML={{ __html: minCss }}
            />
          ) : null}
          {pinnable ? <RailPeek railId={railId} /> : null}
          <header
            data-slot="app-shell-header"
            className={cn(
              "bg-background sticky top-0 z-20 flex h-16 shrink-0 items-center gap-2 border-b px-4",
              FILLED.surface,
              FILLED.line,
              classNames?.header
            )}
          >
            {/* On a desktop only an off-screen rail needs it to come back. */}
            <SidebarTrigger
              name={APP_SHELL_SIDEBAR_NAME}
              label={text.toggleSidebar}
              className={cn("-ml-1", collapse !== "offcanvas" && "md:hidden")}
            />
            {pages ? (
              <PageListSheet
                side={side}
                from={pageListFrom}
                fold={pageListFold}
                title={text.pages}
                description={current?.label}
                labels={text}
              >
                {pageListNav}
              </PageListSheet>
            ) : null}
            {/* With headerStart, a phone header leaves the brand to the sheet,
                so headerStart and the page name keep the room. Next to wide
                headerContent the brand would lose all its width, a logo with
                it. From lg it gives way after headerContent instead, and before
                the page's last 56px. Below lg there is no room for both the
                brand and the page's name, and the name stays. */}
            <div
              data-slot="app-shell-brand"
              className={cn(
                "min-w-0 items-center",
                GIVES_WAY_FIRST,
                headerContent && "lg:shrink-10000",
                headerStartRow ? "hidden sm:flex" : "flex"
              )}
            >
              {brand}
            </div>
            {headerStartRow}
            {current && currentEntryBadge ? (
              <Badge
                variant="secondary"
                data-slot="app-shell-current-entry"
                className="hidden shrink-0 md:inline-flex"
              >
                {current.label}
              </Badge>
            ) : null}
            {hasBreadcrumbs ? (
              <>
                <Separator
                  orientation="vertical"
                  className="mx-1 hidden data-[orientation=vertical]:h-4 md:block"
                />
                {/* Below lg only the page shows, cut to the room left. */}
                <div
                  className={cn(
                    "flex min-w-0",
                    GIVES_WAY_FIRST,
                    headerContent && MAKES_ROOM.box
                  )}
                >
                  <AppShellBreadcrumbs
                    crumbs={breadcrumbs}
                    label={text.breadcrumb}
                    trailFrom="lg"
                    makesRoom={Boolean(headerContent)}
                  />
                </div>
              </>
            ) : null}
            {pageTitle ? <h1 className="sr-only">{pageTitle}</h1> : null}
            {headerContent ? (
              <div
                className={cn(
                  "flex min-w-0 flex-auto items-center gap-2",
                  GIVES_WAY_SECOND
                )}
              >
                {headerContent}
              </div>
            ) : null}
            {/* Shrinks after the text and headerContent. Last in the row, so a
                control here that cannot shrink runs past the end as before,
                over nothing. */}
            <div className="ml-auto flex min-w-0 items-center gap-2">
              {headerActions}
              {searchButton}
              {userMenu}
            </div>
          </header>
          {/* A right sidebar reverses the row; the DOM order, and so the
              peer-data selectors, stay. */}
          <div
            data-slot="app-shell-body"
            className={cn(
              "flex min-w-0 flex-1",
              side === "right" && "flex-row-reverse"
            )}
          >
            <ShellSidebar
              name={APP_SHELL_SIDEBAR_NAME}
              mobileTitle={text.mobileTitle}
              mobileDescription={text.navigation}
              className={cn(
                "top-16 h-[calc(100svh-4rem)]",
                FILLED.rail,
                classNames?.sidebar
              )}
              columnClassName={cn(
                "max-md:hidden md:sticky shrink-0 self-start",
                COLUMN_BORDER[side]
              )}
              data-app-shell-rail={pinnable ? railId : undefined}
            >
              <RailSidebarBody
                brand={brand}
                groups={groups}
                current={current}
                activeHref={activeHref}
                isActive={isActive}
                labels={text}
                folders={folders}
                navFilter={navFilter}
                shortcuts={shortcuts}
                prefetch={navPrefetch}
              />
              {collapse === "none" ? null : (
                <SidebarRail
                  name={APP_SHELL_SIDEBAR_NAME}
                  label={text.toggleSidebar}
                />
              )}
            </ShellSidebar>
            {pages ? (
              <div
                data-slot="app-shell-page-list"
                data-app-shell-content-min={minAttribute}
                className={cn(
                  `bg-sidebar text-sidebar-foreground sticky top-16 hidden h-[calc(100svh-4rem)] ${PAGE_LIST_WIDTH_CLASS} shrink-0 flex-col self-start`,
                  side === "right" ? "border-l" : "border-r",
                  // With contentMin the generated CSS shows it from its fold up.
                  minValue === undefined && PAGE_LIST_FROM[pageListFrom],
                  // An off-screen rail takes its page list with it.
                  collapse === "offcanvas" &&
                    "peer-data-[collapsible=offcanvas]:hidden",
                  classNames?.pageList
                )}
              >
                <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-auto">
                  {pageListNav()}
                </div>
              </div>
            ) : null}
            {/* With contentMin a peeking rail opens over the page: the page's
                own z-indexes stay inside it, below the rail. */}
            <SidebarInset
              className={cn(
                "min-w-0",
                minValue !== undefined && "isolate",
                FILLED.canvas,
                classNames?.main
              )}
            >
              {children}
            </SidebarInset>
          </div>
          {commandMenu}
        </SidebarProvider>
      </ShellSidebarContext.Provider>
    );
  }

  return (
    <ShellSidebarContext.Provider value={sidebarOptions}>
      <SidebarProvider
        defaultOpen={defaultOpen}
        onOpenChange={handleOpenChange}
        collapseBelow={collapseBelow}
        className={cn(
          side === "right" && "flex-row-reverse",
          FILLED_ROOT[variant],
          className
        )}
        data-app-shell-chrome={chromeAttribute}
      >
        <ShellSidebar
          name={APP_SHELL_SIDEBAR_NAME}
          variant={variant}
          mobileTitle={text.mobileTitle}
          mobileDescription={text.navigation}
          className={cn(FILLED.sidebar, classNames?.sidebar)}
          filledSheet={chrome === "filled"}
          columnClassName={cn(
            "max-md:hidden md:sticky md:top-0 md:h-svh shrink-0 self-start",
            COLUMN_BORDER[side]
          )}
        >
          <SidebarHeader className="min-h-16 justify-center border-b">
            {brand}
          </SidebarHeader>
          <SidebarContent>
            <AppShellNav
              groups={groups}
              isActive={isActive}
              labels={text}
              folders={folders}
              navFilter={navFilter}
              shortcuts={shortcuts}
              prefetch={navPrefetch}
            />
          </SidebarContent>
          <SidebarFooter>{userMenu}</SidebarFooter>
          {collapse === "none" ? null : (
            <SidebarRail
              name={APP_SHELL_SIDEBAR_NAME}
              label={text.toggleSidebar}
            />
          )}
        </ShellSidebar>
        <div
          data-slot="app-shell-frame"
          className={cn(
            "flex min-w-0 flex-1 flex-col",
            variant === "inset" && INSET_FRAME[side]
          )}
        >
          <header
            data-slot="app-shell-header"
            className={cn(
              "bg-background sticky top-0 z-10 flex h-16 shrink-0 items-center gap-2 border-b px-4",
              FILLED.surface,
              FILLED.line,
              classNames?.header
            )}
          >
            {/* A column has nothing to toggle on a desktop. */}
            <SidebarTrigger
              name={APP_SHELL_SIDEBAR_NAME}
              label={text.toggleSidebar}
              className={cn("-ml-1", collapse === "none" && "md:hidden")}
            />
            <Separator
              orientation="vertical"
              className={cn(
                "mr-2 data-[orientation=vertical]:h-4",
                collapse === "none" && "md:hidden"
              )}
            />
            {headerStartRow ? (
              <>
                {headerStartRow}
                {hasBreadcrumbs ? (
                  <Separator
                    orientation="vertical"
                    className="mr-2 data-[orientation=vertical]:h-4"
                  />
                ) : null}
              </>
            ) : null}
            {hasBreadcrumbs ? (
              <AppShellBreadcrumbs
                crumbs={breadcrumbs}
                label={text.breadcrumb}
                makesRoom={Boolean(headerContent)}
                className={headerContent ? MAKES_ROOM.box : undefined}
              />
            ) : null}
            {pageTitle ? <h1 className="sr-only">{pageTitle}</h1> : null}
            {headerContent ? (
              <div
                className={cn(
                  "flex min-w-0 flex-auto items-center gap-2",
                  GIVES_WAY_SECOND
                )}
              >
                {headerContent}
              </div>
            ) : null}
            {/* Shrinks after headerContent (see the rail layout's). */}
            <div className="ml-auto flex min-w-0 items-center gap-2">
              {headerActions}
              {searchButton}
            </div>
          </header>
          <SidebarInset className={cn(FILLED.canvas, classNames?.main)}>
            {children}
          </SidebarInset>
        </div>
        {commandMenu}
      </SidebarProvider>
    </ShellSidebarContext.Provider>
  );
}

export { matchActiveHref } from "./match-active-href";
export { filterNav, foldersAbove } from "./nav-tree";
export {
  formatShortcut,
  isReservedShortcut,
  normalizeShortcut,
  RESERVED_SHORTCUTS,
  shortcutFromEvent,
} from "./shortcuts";
export { useAppShellNavigate } from "./use-app-shell-navigate";
export {
  DEFAULT_SHORTCUTS_STORAGE_KEY,
  useStoredShortcuts,
} from "./use-stored-shortcuts";
export type {
  AppShellBreadcrumb,
  AppShellCommand,
  AppShellLabels,
  AppShellNavAction,
  AppShellNavGroup,
  AppShellNavItem,
  AppShellProps,
  AppShellShortcuts,
} from "./types";
