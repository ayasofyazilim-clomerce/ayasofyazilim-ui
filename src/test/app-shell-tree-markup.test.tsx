import React from "react";
import { render } from "@testing-library/react";
import { AppShell, type AppShellNavGroup } from "../custom/app-shell";

/**
 * Pins the exact markup of the default (`navLayout="tree"`) shell with a
 * folder, a badge and an item action, expanded and collapsed to the icon
 * rail. The snapshots were captured on `main` at 0.7.2, before the rail
 * layout existed, so a diff here means the default layout renders
 * differently: the change has to go, not the snapshot.
 *
 * Two approved changes since:
 * - A crumb before the page cuts its own text (`block truncate`) in the tree
 *   too, as it already did in the rail, so a squeezed header no longer runs
 *   one crumb over the next.
 * - A narrow header gives way in order: the breadcrumb first
 *   (`shrink-1000000000000`), then the right-hand group (`min-w-0` instead of
 *   `shrink-0`), so a phone's header fits when an app's control there can
 *   cut its own label.
 *
 * React's `useId` values become `_r_ID_`, and a newline goes between
 * adjacent tags (see `app-shell-unchanged-markup.test.tsx`).
 */

jest.mock("../custom/app-shell/use-app-shell-navigate", () => ({
  useAppShellNavigate: () => jest.fn(),
}));

jest.mock("next/navigation", () => ({
  usePathname: () => "/reports/monthly",
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), prefetch: jest.fn() }),
}));

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({ children, ...props }: React.ComponentProps<"a">) => (
    <a {...props}>{children}</a>
  ),
}));

jest.mock("../hooks/use-mobile", () => ({
  useIsMobile: () => false,
}));

beforeAll(() => {
  window.matchMedia =
    window.matchMedia ||
    ((query: string) =>
      ({
        matches: false,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        dispatchEvent: () => false,
        onchange: null,
      }) as unknown as MediaQueryList);
});

const markup = (element: Element) =>
  element.outerHTML.replace(/_r_[0-9a-z]+_/g, "_r_ID_").replace(/></g, ">\n<");

const NAV: AppShellNavGroup[] = [
  {
    id: "main",
    label: "Main",
    items: [
      { id: "home", href: "/", label: "Home", icon: <svg data-icon="home" /> },
      {
        id: "reports",
        label: "Reports",
        icon: <svg data-icon="reports" />,
        badge: <span>3</span>,
        items: [
          { id: "monthly", href: "/reports/monthly", label: "Monthly" },
          {
            id: "yearly",
            href: "/reports/yearly",
            label: "Yearly",
            actions: [{ id: "new-yearly", label: "New", href: "/reports/yearly/new" }],
          },
        ],
      },
    ],
  },
];

function renderShell(defaultOpen: boolean) {
  return render(
    <AppShell
      nav={NAV}
      defaultOpen={defaultOpen}
      brand={<span>Brand</span>}
      userMenu={<button type="button">User</button>}
      headerStart={<span>Start</span>}
      breadcrumbs={[{ label: "Reports" }, { label: "Monthly" }]}
      pageTitle="Monthly"
    >
      <p>Page body</p>
    </AppShell>
  );
}

describe("AppShell: the default tree layout", () => {
  it("renders expanded as in 0.7.2", () => {
    const { container } = renderShell(true);
    expect(markup(container.firstElementChild!)).toMatchInlineSnapshot(`
"<div data-slot="sidebar-wrapper" style="--sidebar-width: 16rem; --sidebar-width-icon: 3rem;" class="group/sidebar-wrapper has-data-[variant=inset]:bg-sidebar flex min-h-svh w-full">
<div class="group peer text-sidebar-foreground hidden md:block" data-state="expanded" data-collapsible="" data-variant="sidebar" data-side="left" data-slot="sidebar">
<div data-slot="sidebar-gap" class="relative w-(--sidebar-width) bg-transparent transition-[width] duration-200 ease-linear group-data-[collapsible=offcanvas]:w-0 group-data-[side=right]:rotate-180 group-data-[collapsible=icon]:w-(--sidebar-width-icon)">
</div>
<div data-slot="sidebar-container" class="fixed inset-y-0 z-10 hidden h-svh w-(--sidebar-width) transition-[left,right,width] duration-200 ease-linear md:flex left-0 group-data-[collapsible=offcanvas]:left-[calc(var(--sidebar-width)*-1)] group-data-[collapsible=icon]:w-(--sidebar-width-icon) group-data-[side=left]:border-r group-data-[side=right]:border-l in-data-[app-shell-chrome=filled]:chrome-sidebar">
<div data-sidebar="sidebar" data-slot="sidebar-inner" class="bg-sidebar group-data-[variant=floating]:border-sidebar-border flex h-full w-full flex-col group-data-[variant=floating]:rounded-lg group-data-[variant=floating]:border group-data-[variant=floating]:shadow-sm">
<div data-slot="sidebar-header" data-sidebar="header" class="flex flex-col gap-2 p-2 min-h-16 justify-center border-b">
<span>Brand</span>
</div>
<div data-slot="sidebar-content" data-sidebar="content" class="flex min-h-0 flex-1 flex-col gap-2 overflow-auto group-data-[collapsible=icon]:overflow-x-hidden group-data-[collapsible=icon]:[scrollbar-width:none] group-data-[collapsible=icon]:[&amp;::-webkit-scrollbar]:hidden">
<nav aria-label="Main navigation" class="flex flex-col gap-2">
<div data-slot="sidebar-group" data-sidebar="group" class="relative flex w-full min-w-0 flex-col p-2">
<div data-slot="sidebar-group-label" data-sidebar="group-label" class="text-sidebar-foreground/70 ring-sidebar-ring flex h-8 shrink-0 items-center rounded-md px-2 text-xs font-medium outline-hidden transition-[margin,opacity] duration-200 ease-linear focus-visible:ring-2 [&amp;>svg]:size-4 [&amp;>svg]:shrink-0 group-data-[collapsible=icon]:-mt-8 group-data-[collapsible=icon]:opacity-0" id="_r_ID_-group-0">Main</div>
<ul data-slot="sidebar-menu" data-sidebar="menu" class="flex w-full min-w-0 flex-col gap-1" aria-labelledby="_r_ID_-group-0">
<li data-slot="sidebar-menu-item" data-sidebar="menu-item" class="group/menu-item relative">
<a href="/" data-slot="sidebar-menu-button" data-sidebar="menu-button" data-size="default" data-active="false" class="peer/menu-button flex w-full items-center gap-2 overflow-hidden rounded-md p-2 text-left outline-hidden ring-sidebar-ring transition-[width,height,padding] focus-visible:ring-2 active:bg-sidebar-accent active:text-sidebar-accent-foreground disabled:pointer-events-none disabled:opacity-50 group-has-data-[sidebar=menu-action]/menu-item:pr-8 aria-disabled:pointer-events-none aria-disabled:opacity-50 data-[active=true]:bg-sidebar-accent data-[active=true]:font-medium data-[active=true]:text-sidebar-accent-foreground data-[state=open]:hover:bg-sidebar-accent data-[state=open]:hover:text-sidebar-accent-foreground group-data-[collapsible=icon]:size-8! group-data-[collapsible=icon]:p-2! [&amp;>span:last-child]:truncate [&amp;>svg]:size-4 [&amp;>svg]:shrink-0 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground h-8 text-sm" data-state="closed">
<span aria-hidden="true" class="flex size-4 shrink-0 items-center justify-center [&amp;>svg]:size-4">
<svg data-icon="home">
</svg>
</span>
<span>Home</span>
</a>
</li>
<li data-slot="collapsible" data-sidebar="menu-item" class="group/menu-item relative" data-state="open">
<button data-slot="collapsible-trigger" data-sidebar="menu-button" data-size="default" data-active="false" class="peer/menu-button flex w-full items-center gap-2 overflow-hidden rounded-md p-2 text-left outline-hidden ring-sidebar-ring transition-[width,height,padding] focus-visible:ring-2 active:bg-sidebar-accent active:text-sidebar-accent-foreground disabled:pointer-events-none disabled:opacity-50 group-has-data-[sidebar=menu-action]/menu-item:pr-8 aria-disabled:pointer-events-none aria-disabled:opacity-50 data-[active=true]:bg-sidebar-accent data-[active=true]:font-medium data-[active=true]:text-sidebar-accent-foreground data-[state=open]:hover:bg-sidebar-accent data-[state=open]:hover:text-sidebar-accent-foreground group-data-[collapsible=icon]:size-8! group-data-[collapsible=icon]:p-2! [&amp;>span:last-child]:truncate [&amp;>svg]:size-4 [&amp;>svg]:shrink-0 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground h-8 text-sm aria-expanded:[&amp;_[data-app-shell-chevron]]:rotate-90" type="button" aria-controls="radix-_r_ID_" aria-expanded="true" data-state="open">
<span aria-hidden="true" class="flex size-4 shrink-0 items-center justify-center [&amp;>svg]:size-4">
<svg data-icon="reports">
</svg>
</span>
<span class="truncate">Reports</span>
<span class="ml-auto shrink-0 group-data-[collapsible=icon]:hidden">
<span>3</span>
</span>
<svg aria-hidden="true" data-app-shell-chevron="" class="size-4 shrink-0 transition-transform" data-lucide="ChevronRightIcon" data-testid="lucide-chevron-right-icon">
<path d="M0 0">
</path>
</svg>
</button>
<div data-state="open" id="radix-_r_ID_" data-slot="collapsible-content" style="transition-duration: 0s; animation-name: none;">
<ul data-slot="sidebar-menu-sub" data-sidebar="menu-sub" class="border-sidebar-border mx-3.5 flex min-w-0 translate-x-px flex-col gap-1 border-l px-2.5 py-0.5 group-data-[collapsible=icon]:hidden">
<li data-slot="sidebar-menu-sub-item" data-sidebar="menu-sub-item" class="group/menu-sub-item relative">
<a href="/reports/monthly" aria-current="page" data-slot="sidebar-menu-sub-button" data-sidebar="menu-sub-button" data-size="md" data-active="true" class="text-sidebar-foreground ring-sidebar-ring hover:bg-sidebar-accent hover:text-sidebar-accent-foreground active:bg-sidebar-accent active:text-sidebar-accent-foreground [&amp;>svg]:text-sidebar-accent-foreground flex h-7 min-w-0 -translate-x-px items-center gap-2 overflow-hidden rounded-md px-2 outline-hidden focus-visible:ring-2 disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 [&amp;>span:last-child]:truncate [&amp;>svg]:size-4 [&amp;>svg]:shrink-0 data-[active=true]:bg-sidebar-accent data-[active=true]:text-sidebar-accent-foreground text-sm group-data-[collapsible=icon]:hidden">
<span class="truncate">Monthly</span>
</a>
</li>
<li data-slot="sidebar-menu-sub-item" data-sidebar="menu-sub-item" class="group/menu-sub-item relative">
<a href="/reports/yearly" data-slot="sidebar-menu-sub-button" data-sidebar="menu-sub-button" data-size="md" data-active="false" class="text-sidebar-foreground ring-sidebar-ring hover:bg-sidebar-accent hover:text-sidebar-accent-foreground active:bg-sidebar-accent active:text-sidebar-accent-foreground [&amp;>svg]:text-sidebar-accent-foreground flex h-7 min-w-0 -translate-x-px items-center gap-2 overflow-hidden rounded-md px-2 outline-hidden focus-visible:ring-2 disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 [&amp;>span:last-child]:truncate [&amp;>svg]:size-4 [&amp;>svg]:shrink-0 data-[active=true]:bg-sidebar-accent data-[active=true]:text-sidebar-accent-foreground text-sm group-data-[collapsible=icon]:hidden pr-7">
<span class="truncate">Yearly</span>
</a>
<a href="/reports/yearly/new" aria-label="New" title="New" data-slot="sidebar-menu-action" data-sidebar="menu-sub-action" class="text-sidebar-foreground ring-sidebar-ring hover:bg-sidebar-accent hover:text-sidebar-accent-foreground peer-hover/menu-button:text-sidebar-accent-foreground absolute right-1 flex aspect-square w-5 items-center justify-center rounded-md p-0 outline-hidden transition-transform focus-visible:ring-2 [&amp;>svg]:size-4 [&amp;>svg]:shrink-0 after:absolute after:-inset-2 md:after:hidden peer-data-[size=sm]/menu-button:top-1 peer-data-[size=default]/menu-button:top-1.5 peer-data-[size=lg]/menu-button:top-2.5 group-data-[collapsible=icon]:hidden top-1">
<span aria-hidden="true" class="flex size-4 shrink-0 items-center justify-center [&amp;>svg]:size-4">
<svg data-lucide="PlusIcon" data-testid="lucide-plus-icon">
<path d="M0 0">
</path>
</svg>
</span>
</a>
</li>
</ul>
</div>
</li>
</ul>
</div>
</nav>
</div>
<div data-slot="sidebar-footer" data-sidebar="footer" class="flex flex-col gap-2 p-2">
<button type="button">User</button>
</div>
<button data-sidebar="rail" data-slot="sidebar-rail" aria-label="Toggle Sidebar" tabindex="-1" title="Toggle Sidebar" class="hover:after:bg-sidebar-border absolute inset-y-0 z-20 hidden w-4 -translate-x-1/2 transition-all ease-linear group-data-[side=left]:-right-4 group-data-[side=right]:left-0 after:absolute after:inset-y-0 after:left-1/2 after:w-0.5 sm:flex in-data-[side=left]:cursor-w-resize in-data-[side=right]:cursor-e-resize! [[data-side=left][data-state=collapsed]_&amp;]:cursor-e-resize [[data-side=right][data-state=collapsed]_&amp;]:cursor-w-resize hover:group-data-[collapsible=offcanvas]:bg-sidebar group-data-[collapsible=offcanvas]:translate-x-0 group-data-[collapsible=offcanvas]:after:left-full [[data-side=left][data-collapsible=offcanvas]_&amp;]:-right-2 [[data-side=right][data-collapsible=offcanvas]_&amp;]:-left-2">
</button>
</div>
</div>
</div>
<div data-slot="app-shell-frame" class="flex min-w-0 flex-1 flex-col">
<header data-slot="app-shell-header" class="bg-background sticky top-0 z-10 flex h-16 shrink-0 items-center gap-2 border-b px-4 in-data-[app-shell-chrome=filled]:chrome-surface in-data-[app-shell-chrome=filled]:border-b-2 in-data-[app-shell-chrome=filled]:border-b-chrome-line">
<button data-slot="sidebar-trigger" data-variant="ghost" data-size="icon" class="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-all disabled:pointer-events-none disabled:opacity-50 [&amp;_svg]:pointer-events-none [&amp;_svg:not([class*='size-'])]:size-4 shrink-0 [&amp;_svg]:shrink-0 outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive hover:bg-accent hover:text-accent-foreground dark:hover:bg-accent/50 size-7 -ml-1" data-sidebar="trigger" aria-expanded="true">
<svg data-lucide="PanelLeftIcon" data-testid="lucide-panel-left-icon">
<path d="M0 0">
</path>
</svg>
<span class="sr-only">Toggle Sidebar</span>
</button>
<div data-orientation="vertical" role="none" data-slot="separator" class="bg-border shrink-0 data-[orientation=horizontal]:h-px data-[orientation=horizontal]:w-full data-[orientation=vertical]:w-px mr-2 data-[orientation=vertical]:h-4">
</div>
<div data-slot="app-shell-header-start" class="flex shrink-0 items-center gap-2">
<span>Start</span>
</div>
<div data-orientation="vertical" role="none" data-slot="separator" class="bg-border shrink-0 data-[orientation=horizontal]:h-px data-[orientation=horizontal]:w-full data-[orientation=vertical]:w-px mr-2 data-[orientation=vertical]:h-4">
</div>
<nav aria-label="Breadcrumb" data-slot="breadcrumb" class="min-w-0 shrink-1000000000000">
<ol data-slot="breadcrumb-list" class="text-muted-foreground flex items-center gap-1.5 text-sm wrap-break-word sm:gap-2.5 flex-nowrap">
<li data-slot="breadcrumb-item" class="items-center gap-1.5 min-w-0 hidden sm:inline-flex">
<span class="block truncate">Reports</span>
</li>
<li data-slot="breadcrumb-separator" role="presentation" aria-hidden="true" class="[&amp;>svg]:size-3.5 hidden sm:block">
<svg data-lucide="ChevronRight" data-testid="lucide-chevron-right">
<path d="M0 0">
</path>
</svg>
</li>
<li data-slot="breadcrumb-item" class="inline-flex items-center gap-1.5 min-w-0">
<span data-slot="breadcrumb-page" role="link" aria-disabled="true" aria-current="page" class="text-foreground font-normal block truncate">Monthly</span>
</li>
</ol>
</nav>
<h1 class="sr-only">Monthly</h1>
<div class="ml-auto flex min-w-0 items-center gap-2">
<button data-slot="button" data-variant="outline" data-size="sm" class="inline-flex items-center justify-center whitespace-nowrap text-sm font-medium transition-all disabled:pointer-events-none disabled:opacity-50 [&amp;_svg]:pointer-events-none [&amp;_svg:not([class*='size-'])]:size-4 shrink-0 [&amp;_svg]:shrink-0 outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive border bg-background shadow-xs hover:bg-accent hover:text-accent-foreground dark:bg-input/30 dark:border-input dark:hover:bg-input/50 h-8 rounded-md gap-1.5 px-3 has-[>svg]:px-2.5 text-muted-foreground" type="button" aria-haspopup="dialog" aria-keyshortcuts="Meta+K Control+K">
<svg aria-hidden="true" class="size-4" data-lucide="SearchIcon" data-testid="lucide-search-icon">
<path d="M0 0">
</path>
</svg>
<span class="sr-only sm:not-sr-only">Search…</span>
<kbd data-slot="kbd" class="bg-muted text-muted-foreground pointer-events-none h-5 w-fit min-w-5 items-center justify-center gap-1 rounded-sm px-1 font-sans text-xs font-medium select-none [&amp;_svg:not([class*='size-'])]:size-3 in-data-[slot=tooltip-content]:bg-background/20 in-data-[slot=tooltip-content]:text-background dark:in-data-[slot=tooltip-content]:bg-background/10 hidden sm:inline-flex" aria-hidden="true">⌘K</kbd>
</button>
</div>
</header>
<main data-slot="sidebar-inset" class="bg-background relative flex w-full flex-1 flex-col md:peer-data-[variant=inset]:m-2 md:peer-data-[variant=inset]:ml-0 md:peer-data-[variant=inset]:rounded-xl md:peer-data-[variant=inset]:shadow-sm md:peer-data-[variant=inset]:peer-data-[state=collapsed]:ml-2 in-data-[app-shell-chrome=filled]:bg-chrome-canvas">
<p>Page body</p>
</main>
</div>
</div>"
`);
  });

  it("renders collapsed to the icon rail as in 0.7.2", () => {
    const { container } = renderShell(false);
    expect(markup(container.firstElementChild!)).toMatchInlineSnapshot(`
"<div data-slot="sidebar-wrapper" style="--sidebar-width: 16rem; --sidebar-width-icon: 3rem;" class="group/sidebar-wrapper has-data-[variant=inset]:bg-sidebar flex min-h-svh w-full">
<div class="group peer text-sidebar-foreground hidden md:block" data-state="collapsed" data-collapsible="icon" data-variant="sidebar" data-side="left" data-slot="sidebar">
<div data-slot="sidebar-gap" class="relative w-(--sidebar-width) bg-transparent transition-[width] duration-200 ease-linear group-data-[collapsible=offcanvas]:w-0 group-data-[side=right]:rotate-180 group-data-[collapsible=icon]:w-(--sidebar-width-icon)">
</div>
<div data-slot="sidebar-container" class="fixed inset-y-0 z-10 hidden h-svh w-(--sidebar-width) transition-[left,right,width] duration-200 ease-linear md:flex left-0 group-data-[collapsible=offcanvas]:left-[calc(var(--sidebar-width)*-1)] group-data-[collapsible=icon]:w-(--sidebar-width-icon) group-data-[side=left]:border-r group-data-[side=right]:border-l in-data-[app-shell-chrome=filled]:chrome-sidebar">
<div data-sidebar="sidebar" data-slot="sidebar-inner" class="bg-sidebar group-data-[variant=floating]:border-sidebar-border flex h-full w-full flex-col group-data-[variant=floating]:rounded-lg group-data-[variant=floating]:border group-data-[variant=floating]:shadow-sm">
<div data-slot="sidebar-header" data-sidebar="header" class="flex flex-col gap-2 p-2 min-h-16 justify-center border-b">
<span>Brand</span>
</div>
<div data-slot="sidebar-content" data-sidebar="content" class="flex min-h-0 flex-1 flex-col gap-2 overflow-auto group-data-[collapsible=icon]:overflow-x-hidden group-data-[collapsible=icon]:[scrollbar-width:none] group-data-[collapsible=icon]:[&amp;::-webkit-scrollbar]:hidden">
<nav aria-label="Main navigation" class="flex flex-col gap-2">
<div data-slot="sidebar-group" data-sidebar="group" class="relative flex w-full min-w-0 flex-col p-2">
<div data-slot="sidebar-group-label" data-sidebar="group-label" class="text-sidebar-foreground/70 ring-sidebar-ring flex h-8 shrink-0 items-center rounded-md px-2 text-xs font-medium outline-hidden transition-[margin,opacity] duration-200 ease-linear focus-visible:ring-2 [&amp;>svg]:size-4 [&amp;>svg]:shrink-0 group-data-[collapsible=icon]:-mt-8 group-data-[collapsible=icon]:opacity-0" id="_r_ID_-group-0">Main</div>
<ul data-slot="sidebar-menu" data-sidebar="menu" class="flex w-full min-w-0 flex-col gap-1" aria-labelledby="_r_ID_-group-0">
<li data-slot="sidebar-menu-item" data-sidebar="menu-item" class="group/menu-item relative">
<a href="/" data-slot="sidebar-menu-button" data-sidebar="menu-button" data-size="default" data-active="false" class="peer/menu-button flex w-full items-center gap-2 overflow-hidden rounded-md p-2 text-left outline-hidden ring-sidebar-ring transition-[width,height,padding] focus-visible:ring-2 active:bg-sidebar-accent active:text-sidebar-accent-foreground disabled:pointer-events-none disabled:opacity-50 group-has-data-[sidebar=menu-action]/menu-item:pr-8 aria-disabled:pointer-events-none aria-disabled:opacity-50 data-[active=true]:bg-sidebar-accent data-[active=true]:font-medium data-[active=true]:text-sidebar-accent-foreground data-[state=open]:hover:bg-sidebar-accent data-[state=open]:hover:text-sidebar-accent-foreground group-data-[collapsible=icon]:size-8! group-data-[collapsible=icon]:p-2! [&amp;>span:last-child]:truncate [&amp;>svg]:size-4 [&amp;>svg]:shrink-0 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground h-8 text-sm" data-state="closed">
<span aria-hidden="true" class="flex size-4 shrink-0 items-center justify-center [&amp;>svg]:size-4">
<svg data-icon="home">
</svg>
</span>
<span>Home</span>
</a>
</li>
<li data-slot="collapsible" data-sidebar="menu-item" class="group/menu-item relative" data-state="open">
<button data-slot="collapsible-trigger" data-sidebar="menu-button" data-size="default" data-active="false" class="peer/menu-button flex w-full items-center gap-2 overflow-hidden rounded-md p-2 text-left outline-hidden ring-sidebar-ring transition-[width,height,padding] focus-visible:ring-2 active:bg-sidebar-accent active:text-sidebar-accent-foreground disabled:pointer-events-none disabled:opacity-50 group-has-data-[sidebar=menu-action]/menu-item:pr-8 aria-disabled:pointer-events-none aria-disabled:opacity-50 data-[active=true]:bg-sidebar-accent data-[active=true]:font-medium data-[active=true]:text-sidebar-accent-foreground data-[state=open]:hover:bg-sidebar-accent data-[state=open]:hover:text-sidebar-accent-foreground group-data-[collapsible=icon]:size-8! group-data-[collapsible=icon]:p-2! [&amp;>span:last-child]:truncate [&amp;>svg]:size-4 [&amp;>svg]:shrink-0 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground h-8 text-sm aria-expanded:[&amp;_[data-app-shell-chevron]]:rotate-90" type="button" aria-controls="radix-_r_ID_" aria-expanded="true" data-state="open">
<span aria-hidden="true" class="flex size-4 shrink-0 items-center justify-center [&amp;>svg]:size-4">
<svg data-icon="reports">
</svg>
</span>
<span class="truncate">Reports</span>
<span class="ml-auto shrink-0 group-data-[collapsible=icon]:hidden">
<span>3</span>
</span>
<svg aria-hidden="true" data-app-shell-chevron="" class="size-4 shrink-0 transition-transform" data-lucide="ChevronRightIcon" data-testid="lucide-chevron-right-icon">
<path d="M0 0">
</path>
</svg>
</button>
<div data-state="open" id="radix-_r_ID_" data-slot="collapsible-content" style="transition-duration: 0s; animation-name: none;">
<ul data-slot="sidebar-menu-sub" data-sidebar="menu-sub" class="border-sidebar-border mx-3.5 flex min-w-0 translate-x-px flex-col gap-1 border-l px-2.5 py-0.5 group-data-[collapsible=icon]:hidden">
<li data-slot="sidebar-menu-sub-item" data-sidebar="menu-sub-item" class="group/menu-sub-item relative">
<a href="/reports/monthly" aria-current="page" data-slot="sidebar-menu-sub-button" data-sidebar="menu-sub-button" data-size="md" data-active="true" class="text-sidebar-foreground ring-sidebar-ring hover:bg-sidebar-accent hover:text-sidebar-accent-foreground active:bg-sidebar-accent active:text-sidebar-accent-foreground [&amp;>svg]:text-sidebar-accent-foreground flex h-7 min-w-0 -translate-x-px items-center gap-2 overflow-hidden rounded-md px-2 outline-hidden focus-visible:ring-2 disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 [&amp;>span:last-child]:truncate [&amp;>svg]:size-4 [&amp;>svg]:shrink-0 data-[active=true]:bg-sidebar-accent data-[active=true]:text-sidebar-accent-foreground text-sm group-data-[collapsible=icon]:hidden">
<span class="truncate">Monthly</span>
</a>
</li>
<li data-slot="sidebar-menu-sub-item" data-sidebar="menu-sub-item" class="group/menu-sub-item relative">
<a href="/reports/yearly" data-slot="sidebar-menu-sub-button" data-sidebar="menu-sub-button" data-size="md" data-active="false" class="text-sidebar-foreground ring-sidebar-ring hover:bg-sidebar-accent hover:text-sidebar-accent-foreground active:bg-sidebar-accent active:text-sidebar-accent-foreground [&amp;>svg]:text-sidebar-accent-foreground flex h-7 min-w-0 -translate-x-px items-center gap-2 overflow-hidden rounded-md px-2 outline-hidden focus-visible:ring-2 disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 [&amp;>span:last-child]:truncate [&amp;>svg]:size-4 [&amp;>svg]:shrink-0 data-[active=true]:bg-sidebar-accent data-[active=true]:text-sidebar-accent-foreground text-sm group-data-[collapsible=icon]:hidden pr-7">
<span class="truncate">Yearly</span>
</a>
<a href="/reports/yearly/new" aria-label="New" title="New" data-slot="sidebar-menu-action" data-sidebar="menu-sub-action" class="text-sidebar-foreground ring-sidebar-ring hover:bg-sidebar-accent hover:text-sidebar-accent-foreground peer-hover/menu-button:text-sidebar-accent-foreground absolute right-1 flex aspect-square w-5 items-center justify-center rounded-md p-0 outline-hidden transition-transform focus-visible:ring-2 [&amp;>svg]:size-4 [&amp;>svg]:shrink-0 after:absolute after:-inset-2 md:after:hidden peer-data-[size=sm]/menu-button:top-1 peer-data-[size=default]/menu-button:top-1.5 peer-data-[size=lg]/menu-button:top-2.5 group-data-[collapsible=icon]:hidden top-1">
<span aria-hidden="true" class="flex size-4 shrink-0 items-center justify-center [&amp;>svg]:size-4">
<svg data-lucide="PlusIcon" data-testid="lucide-plus-icon">
<path d="M0 0">
</path>
</svg>
</span>
</a>
</li>
</ul>
</div>
</li>
</ul>
</div>
</nav>
</div>
<div data-slot="sidebar-footer" data-sidebar="footer" class="flex flex-col gap-2 p-2">
<button type="button">User</button>
</div>
<button data-sidebar="rail" data-slot="sidebar-rail" aria-label="Toggle Sidebar" tabindex="-1" title="Toggle Sidebar" class="hover:after:bg-sidebar-border absolute inset-y-0 z-20 hidden w-4 -translate-x-1/2 transition-all ease-linear group-data-[side=left]:-right-4 group-data-[side=right]:left-0 after:absolute after:inset-y-0 after:left-1/2 after:w-0.5 sm:flex in-data-[side=left]:cursor-w-resize in-data-[side=right]:cursor-e-resize! [[data-side=left][data-state=collapsed]_&amp;]:cursor-e-resize [[data-side=right][data-state=collapsed]_&amp;]:cursor-w-resize hover:group-data-[collapsible=offcanvas]:bg-sidebar group-data-[collapsible=offcanvas]:translate-x-0 group-data-[collapsible=offcanvas]:after:left-full [[data-side=left][data-collapsible=offcanvas]_&amp;]:-right-2 [[data-side=right][data-collapsible=offcanvas]_&amp;]:-left-2">
</button>
</div>
</div>
</div>
<div data-slot="app-shell-frame" class="flex min-w-0 flex-1 flex-col">
<header data-slot="app-shell-header" class="bg-background sticky top-0 z-10 flex h-16 shrink-0 items-center gap-2 border-b px-4 in-data-[app-shell-chrome=filled]:chrome-surface in-data-[app-shell-chrome=filled]:border-b-2 in-data-[app-shell-chrome=filled]:border-b-chrome-line">
<button data-slot="sidebar-trigger" data-variant="ghost" data-size="icon" class="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-all disabled:pointer-events-none disabled:opacity-50 [&amp;_svg]:pointer-events-none [&amp;_svg:not([class*='size-'])]:size-4 shrink-0 [&amp;_svg]:shrink-0 outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive hover:bg-accent hover:text-accent-foreground dark:hover:bg-accent/50 size-7 -ml-1" data-sidebar="trigger" aria-expanded="false">
<svg data-lucide="PanelLeftIcon" data-testid="lucide-panel-left-icon">
<path d="M0 0">
</path>
</svg>
<span class="sr-only">Toggle Sidebar</span>
</button>
<div data-orientation="vertical" role="none" data-slot="separator" class="bg-border shrink-0 data-[orientation=horizontal]:h-px data-[orientation=horizontal]:w-full data-[orientation=vertical]:w-px mr-2 data-[orientation=vertical]:h-4">
</div>
<div data-slot="app-shell-header-start" class="flex shrink-0 items-center gap-2">
<span>Start</span>
</div>
<div data-orientation="vertical" role="none" data-slot="separator" class="bg-border shrink-0 data-[orientation=horizontal]:h-px data-[orientation=horizontal]:w-full data-[orientation=vertical]:w-px mr-2 data-[orientation=vertical]:h-4">
</div>
<nav aria-label="Breadcrumb" data-slot="breadcrumb" class="min-w-0 shrink-1000000000000">
<ol data-slot="breadcrumb-list" class="text-muted-foreground flex items-center gap-1.5 text-sm wrap-break-word sm:gap-2.5 flex-nowrap">
<li data-slot="breadcrumb-item" class="items-center gap-1.5 min-w-0 hidden sm:inline-flex">
<span class="block truncate">Reports</span>
</li>
<li data-slot="breadcrumb-separator" role="presentation" aria-hidden="true" class="[&amp;>svg]:size-3.5 hidden sm:block">
<svg data-lucide="ChevronRight" data-testid="lucide-chevron-right">
<path d="M0 0">
</path>
</svg>
</li>
<li data-slot="breadcrumb-item" class="inline-flex items-center gap-1.5 min-w-0">
<span data-slot="breadcrumb-page" role="link" aria-disabled="true" aria-current="page" class="text-foreground font-normal block truncate">Monthly</span>
</li>
</ol>
</nav>
<h1 class="sr-only">Monthly</h1>
<div class="ml-auto flex min-w-0 items-center gap-2">
<button data-slot="button" data-variant="outline" data-size="sm" class="inline-flex items-center justify-center whitespace-nowrap text-sm font-medium transition-all disabled:pointer-events-none disabled:opacity-50 [&amp;_svg]:pointer-events-none [&amp;_svg:not([class*='size-'])]:size-4 shrink-0 [&amp;_svg]:shrink-0 outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive border bg-background shadow-xs hover:bg-accent hover:text-accent-foreground dark:bg-input/30 dark:border-input dark:hover:bg-input/50 h-8 rounded-md gap-1.5 px-3 has-[>svg]:px-2.5 text-muted-foreground" type="button" aria-haspopup="dialog" aria-keyshortcuts="Meta+K Control+K">
<svg aria-hidden="true" class="size-4" data-lucide="SearchIcon" data-testid="lucide-search-icon">
<path d="M0 0">
</path>
</svg>
<span class="sr-only sm:not-sr-only">Search…</span>
<kbd data-slot="kbd" class="bg-muted text-muted-foreground pointer-events-none h-5 w-fit min-w-5 items-center justify-center gap-1 rounded-sm px-1 font-sans text-xs font-medium select-none [&amp;_svg:not([class*='size-'])]:size-3 in-data-[slot=tooltip-content]:bg-background/20 in-data-[slot=tooltip-content]:text-background dark:in-data-[slot=tooltip-content]:bg-background/10 hidden sm:inline-flex" aria-hidden="true">⌘K</kbd>
</button>
</div>
</header>
<main data-slot="sidebar-inset" class="bg-background relative flex w-full flex-1 flex-col md:peer-data-[variant=inset]:m-2 md:peer-data-[variant=inset]:ml-0 md:peer-data-[variant=inset]:rounded-xl md:peer-data-[variant=inset]:shadow-sm md:peer-data-[variant=inset]:peer-data-[state=collapsed]:ml-2 in-data-[app-shell-chrome=filled]:bg-chrome-canvas">
<p>Page body</p>
</main>
</div>
</div>"
`);
  });
});
