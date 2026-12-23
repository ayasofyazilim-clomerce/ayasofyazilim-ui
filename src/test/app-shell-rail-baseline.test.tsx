import React from "react";
import { act, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import {
  AppShell,
  type AppShellNavGroup,
  type AppShellProps,
} from "../custom/app-shell";
import { SidebarProvider, Sidebar } from "../components/sidebar";

/**
 * Pins what the rail layout renders without `contentMin`, so that adding it
 * (and the narrow-range options after it) changes nothing for an app that does
 * not pass it. The snapshots in `__snapshots__/` were taken on the code before
 * `contentMin` existed, in a commit of their own: a diff here means an app that
 * never opted in renders differently, so the change has to go, not the
 * snapshot.
 *
 * - Server output and the client's first commit, for each layout the rail has:
 *   expanded, collapsed, `railBelow`, `sidebarCollapse` "none" and "offcanvas",
 *   the right side, every `pageListFrom`, and an entry without a page list.
 * - The numeric `collapseBelow` query and the saved-state cookie write.
 * - The widths the root sets.
 *
 * `useId` values count up across a file, so they depend on test order; they
 * become `_ID_`. A newline goes between adjacent tags, so a diff points at one
 * element.
 */

let mockPathname = "/reports/monthly";
let mockIsMobile = false;

jest.mock("../custom/app-shell/use-app-shell-navigate", () => ({
  useAppShellNavigate: () => jest.fn(),
}));

jest.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
  useRouter: () => ({
    push: jest.fn(),
    replace: jest.fn(),
    prefetch: jest.fn(),
  }),
}));

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({
    children,
    onClick,
    ...props
  }: React.ComponentProps<"a"> & { onNavigate?: unknown }) => {
    // Not an attribute of an <a>: React warns about it.
    delete props.onNavigate;
    return (
      <a
        {...props}
        onClick={(event) => {
          onClick?.(event);
          event.preventDefault();
        }}
      >
        {children}
      </a>
    );
  },
}));

jest.mock("../hooks/use-mobile", () => ({
  useIsMobile: () => mockIsMobile,
}));

type MatchMedia = typeof window.matchMedia;
const originalMatchMedia: MatchMedia | undefined = window.matchMedia;

function stubMatchMedia(spy: jest.Mock) {
  window.matchMedia = ((query: string) => {
    spy(query);
    return {
      matches: false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
      onchange: null,
    } as unknown as MediaQueryList;
  }) as MatchMedia;
}

let matchMediaCalls: jest.Mock;

beforeEach(() => {
  mockPathname = "/reports/monthly";
  mockIsMobile = false;
  document.cookie = "sidebar_state_app-shell=; max-age=0; path=/";
  matchMediaCalls = jest.fn();
  stubMatchMedia(matchMediaCalls);
});

afterEach(() => {
  if (originalMatchMedia) window.matchMedia = originalMatchMedia;
});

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
        actions: [{ id: "new-report", label: "New report", href: "/new" }],
        items: [
          { id: "monthly", href: "/reports/monthly", label: "Monthly" },
          {
            id: "archive",
            label: "Archive",
            items: [
              { id: "old", href: "/reports/archive/old", label: "Old reports" },
            ],
          },
        ],
      },
      {
        id: "settings",
        href: "/settings",
        label: "Settings",
        icon: <svg data-icon="settings" />,
        items: [{ id: "profile", href: "/settings/profile", label: "Profile" }],
      },
    ],
  },
  {
    id: "admin",
    label: "Admin",
    items: [{ id: "users", href: "/admin/users", label: "Users" }],
  },
];

function shell(props: Partial<AppShellProps> = {}) {
  return (
    <AppShell
      nav={NAV}
      navLayout="rail"
      brand={<span>Brand</span>}
      userMenu={<button type="button">User</button>}
      headerStart={<span>Switcher</span>}
      breadcrumbs={[{ label: "Reports" }, { label: "Monthly" }]}
      {...props}
    >
      <p>Page body</p>
    </AppShell>
  );
}

const markup = (html: string) =>
  html.replace(/_[rR]_[0-9a-z]+_/g, "_ID_").replace(/></g, ">\n<");

type Case = { name: string; path?: string; props: Partial<AppShellProps> };

const CASES: Case[] = [
  { name: "expanded", props: { defaultOpen: true } },
  { name: "collapsed", props: { defaultOpen: false } },
  { name: "railBelow", props: { railBelow: 1280 } },
  { name: "sidebarCollapse none", props: { sidebarCollapse: "none" } },
  {
    name: "sidebarCollapse offcanvas",
    props: { sidebarCollapse: "offcanvas" },
  },
  { name: "right side", props: { sidebarSide: "right" } },
  { name: "pageListFrom md", props: { pageListFrom: "md" } },
  { name: "pageListFrom lg", props: { pageListFrom: "lg" } },
  { name: "pageListFrom xl", props: { pageListFrom: "xl" } },
  { name: "pageListFrom 2xl", props: { pageListFrom: "2xl" } },
  {
    name: "railBelow with pageListFrom",
    props: { railBelow: 1280, pageListFrom: "lg" },
  },
  { name: "no page list", path: "/", props: { pageListFrom: "lg" } },
];

describe("AppShell rail layout without contentMin: server output", () => {
  it.each(CASES)("$name", ({ path, props }) => {
    if (path) mockPathname = path;
    expect(markup(renderToString(shell(props)))).toMatchSnapshot();
  });
});

// The client's first commit differs from the server's only by what hydration
// sets, so a few layouts are enough here.
const CLIENT_CASES = CASES.filter(({ name }) =>
  [
    "expanded",
    "collapsed",
    "railBelow",
    "sidebarCollapse none",
    "no page list",
  ].includes(name),
);

describe("AppShell rail layout without contentMin: the client's markup", () => {
  it.each(CLIENT_CASES)("$name", ({ path, props }) => {
    if (path) mockPathname = path;
    const { container } = render(shell(props));
    expect(markup(container.innerHTML)).toMatchSnapshot();
  });
});

describe("AppShell rail layout without contentMin: what it sets", () => {
  it("sets the rail's widths on the root", () => {
    const { container } = render(shell());
    const root = container.firstElementChild as HTMLElement;
    expect(root.style.getPropertyValue("--sidebar-width")).toBe("13.5rem");
    expect(root.style.getPropertyValue("--sidebar-width-icon")).toBe("4.25rem");
  });

  it("adds no style element, no attribute for a minimum width and no media query for one", () => {
    const { container } = render(shell({ railBelow: 1280 }));
    expect(container.querySelector("style")).toBeNull();
    expect(container.querySelector("[data-app-shell-content-min]")).toBeNull();
    expect(container.querySelector("[data-rail-pin]")).toBeNull();
  });

  it("asks matchMedia for the pixel range of a numeric collapseBelow, and for nothing else but the page list's breakpoint", () => {
    render(shell({ railBelow: 1280 }));
    const queries = new Set(matchMediaCalls.mock.calls.map(([query]) => query));
    expect([...queries].sort()).toEqual([
      "(min-width: 48rem)",
      "(min-width: 768px) and (max-width: 1279px)",
    ]);
  });

  it("decides a numeric collapseBelow by the window's width, as before", () => {
    const original = window.innerWidth;
    try {
      Object.defineProperty(window, "innerWidth", {
        configurable: true,
        value: 1100,
      });
      render(shell({ railBelow: 1280, defaultOpen: true }));
      expect(
        document
          .querySelector('[data-slot="app-shell-body"] > [data-slot="sidebar"]')
          ?.getAttribute("data-state"),
      ).toBe("collapsed");
    } finally {
      Object.defineProperty(window, "innerWidth", {
        configurable: true,
        value: original,
      });
    }
  });

  it("writes the saved state to the cookie as before", () => {
    const writes: string[] = [];
    const descriptor = Object.getOwnPropertyDescriptor(
      Document.prototype,
      "cookie",
    )!;
    Object.defineProperty(document, "cookie", {
      configurable: true,
      get: () => descriptor.get!.call(document),
      set: (value: string) => {
        writes.push(value);
        descriptor.set!.call(document, value);
      },
    });
    try {
      render(shell({ defaultOpen: true }));
      act(() => {
        screen.getByRole("button", { name: "Collapse sidebar" }).click();
      });
      expect(writes).toContain(
        "sidebar_state_app-shell=false; path=/; max-age=604800",
      );
    } finally {
      delete (document as unknown as { cookie?: unknown }).cookie;
    }
  });
});

describe("SidebarProvider: the numeric collapseBelow", () => {
  it("renders the settling flag from the server for a number", () => {
    const html = renderToString(
      <SidebarProvider collapseBelow={1280}>
        <Sidebar name="s" collapsible="icon">
          x
        </Sidebar>
      </SidebarProvider>,
    );
    expect(markup(html)).toMatchSnapshot();
  });
});
