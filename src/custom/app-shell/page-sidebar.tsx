"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from "@ayasofyazilim-clomerce/ui/components/sidebar";
import { useGuardedNavigation } from "@ayasofyazilim-clomerce/ui/custom/navigation-guard";
import { hasContent, ItemIcon } from "./item-icon";
import { matchActiveHref } from "./match-active-href";

/** One entry of a page's section menu: a link (`href`) or a button (`onSelect`). Shaped like AppShellNavAction. */
export type PageSidebarItem = {
  id: string;
  label: string;
  /** Decorative, rendered at 16px inside an aria-hidden wrapper. */
  icon?: React.ReactNode;
  href?: string;
  onSelect?: () => void;
  /** Overrides the path match, e.g. a section kept in state rather than in the URL. */
  isActive?: boolean;
  dataAttributes?: Record<`data-${string}`, string>;
};

export type PageSidebarLabels = {
  /** Screen-reader title of the sheet the sidebar becomes on phones. Default "Sections". */
  mobileTitle?: string;
  /** Screen-reader description of that sheet. Default "Page sections". */
  mobileDescription?: string;
  /** The name of the collapse button and of the rail beside it. Default "Toggle sections". */
  toggleSidebar?: string;
};

export type PageSidebarProps = {
  /** The sidebar's name in its own provider; a `SidebarTrigger` in the children takes it too. */
  name: string;
  /** Already filtered by the app (permissions, conditions). */
  items?: PageSidebarItem[];
  /** Shown instead of the item menu, e.g. a settings panel. */
  content?: React.ReactNode;
  header?: React.ReactNode;
  footer?: React.ReactNode;
  side?: "left" | "right";
  collapsible?: "icon" | "offcanvas" | "none";
  /**
   * A collapse button at the bottom of the sidebar, from the `md` breakpoint
   * up. It stays in the icon rail, so a collapsed sidebar can be opened again
   * without hunting for the rail's edge. Only with `collapsible="icon"`: an
   * off-canvas sidebar slides away with it, so put a `SidebarTrigger` (with
   * this `name`) in the page instead. Left out, it shows when the sidebar is
   * an item menu and every item has an `icon`: an icon rail of `content`, or
   * of items without icons, would be empty. `true` or `false` decide it.
   */
  toggle?: boolean;
  defaultOpen?: boolean;
  labels?: PageSidebarLabels;
  classNames?: {
    root?: string;
    sidebar?: string;
    inset?: string;
    content?: string;
  };
  style?: React.CSSProperties;
  children: React.ReactNode;
};

const DEFAULT_LABELS: Required<PageSidebarLabels> = {
  mobileTitle: "Sections",
  mobileDescription: "Page sections",
  toggleSidebar: "Toggle sections",
};

/** The item menu; inside the provider, so it can close the phone sheet. */
function PageSidebarItems({
  name,
  items,
}: {
  name: string;
  items: PageSidebarItem[];
}) {
  const pathname = usePathname();
  const { isMobile, setOpenMobile } = useSidebar(name);
  // Inside a NavigationGuardProvider, a link asks before leaving a guarded page.
  const { onNavigate } = useGuardedNavigation();
  const activeHref = matchActiveHref(
    items.flatMap((item) => (item.href === undefined ? [] : [item.href])),
    pathname ?? ""
  );
  const closeOnPhone = () => {
    if (isMobile) setOpenMobile(false);
  };

  return (
    <SidebarGroup>
      <SidebarMenu>
        {items.map((item) => {
          const active =
            item.isActive ??
            (item.href !== undefined && item.href === activeHref);
          const label = (
            <>
              <ItemIcon icon={item.icon} />
              <span>{item.label}</span>
            </>
          );
          return (
            <SidebarMenuItem key={item.id}>
              {item.href === undefined ? (
                <SidebarMenuButton
                  {...item.dataAttributes}
                  name={name}
                  type="button"
                  isActive={active}
                  aria-current={active ? "true" : undefined}
                  tooltip={item.label}
                  onClick={() => {
                    item.onSelect?.();
                    closeOnPhone();
                  }}
                >
                  {label}
                </SidebarMenuButton>
              ) : (
                <SidebarMenuButton
                  name={name}
                  asChild
                  isActive={active}
                  tooltip={item.label}
                >
                  <Link
                    {...item.dataAttributes}
                    href={item.href}
                    onNavigate={onNavigate(item.href)}
                    aria-current={active ? "page" : undefined}
                    onClick={closeOnPhone}
                  >
                    {label}
                  </Link>
                </SidebarMenuButton>
              )}
            </SidebarMenuItem>
          );
        })}
      </SidebarMenu>
    </SidebarGroup>
  );
}

/**
 * A page's own section menu, nested in AppShell's content area: a record's
 * tabs, a settings page's groups. It renders no `<main>` (the shell's content
 * area is the page's one), and only its content area scrolls. On phones the
 * sidebar is a sheet that closes when an item is chosen.
 */
export function PageSidebar({
  name,
  items = [],
  content,
  header,
  footer,
  side = "left",
  collapsible = "icon",
  toggle,
  defaultOpen = true,
  labels,
  classNames,
  style,
  children,
}: PageSidebarProps) {
  const text = { ...DEFAULT_LABELS, ...labels };
  const showToggle =
    collapsible === "icon" &&
    (toggle ??
      (content === undefined &&
        items.length > 0 &&
        items.every((item) => hasContent(item.icon))));
  // The provider re-registers the sidebar, back in its initial state, when
  // this list changes identity, so a collapsed sidebar would open again on
  // every re-render of the page (a section kept in the page's state).
  const initiallyOpen = React.useMemo(
    () => (defaultOpen ? [name] : []),
    [defaultOpen, name]
  );

  return (
    <SidebarProvider
      style={style}
      defaultOpen={initiallyOpen}
      className={cn(
        "relative min-h-full overflow-hidden",
        side === "right" && "flex-row-reverse",
        classNames?.root
      )}
    >
      <Sidebar
        name={name}
        side={side}
        collapsible={collapsible}
        mobileTitle={text.mobileTitle}
        mobileDescription={text.mobileDescription}
        className={cn(
          "absolute z-50 h-full [&>div]:bg-background",
          classNames?.sidebar
        )}
      >
        {header ? (
          <SidebarHeader className="border-b">{header}</SidebarHeader>
        ) : null}
        <SidebarContent className="z-100">
          {content ?? <PageSidebarItems name={name} items={items} />}
        </SidebarContent>
        {footer || showToggle ? (
          <SidebarFooter>
            {footer}
            {showToggle ? (
              <SidebarTrigger
                name={name}
                label={text.toggleSidebar}
                className="hidden self-end md:inline-flex group-data-[collapsible=icon]:self-center"
              />
            ) : null}
          </SidebarFooter>
        ) : null}
        <SidebarRail name={name} label={text.toggleSidebar} />
      </Sidebar>
      {/* The app shell's content area is the page's one `main` landmark, so
          this inset and its content area are plain `div`s. */}
      <SidebarInset
        asChild
        // Only the content area below scrolls. The inset is the positioning
        // frame for its absolute children (form controls' hidden native
        // inputs, floating triggers), so with `overflow-auto` those made it
        // scroll too: a second scrollbar. `clip` is not a scroll container,
        // so it needs `min-w-0` to keep wide content from widening it.
        className={cn(
          "group/page-sidebar h-full min-h-full min-w-0 overflow-clip",
          classNames?.inset
        )}
      >
        <div>
          <div
            data-slot="page-sidebar-content"
            className={cn(
              "flex h-full flex-1 flex-col overflow-auto p-2",
              classNames?.content
            )}
          >
            {children}
          </div>
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
