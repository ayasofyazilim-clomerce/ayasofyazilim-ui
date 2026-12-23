import React from "react";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToString } from "react-dom/server";
import {
  AppShell,
  type AppShellNavGroup,
  type AppShellProps,
} from "../custom/app-shell";
import { contentMinCss } from "../custom/app-shell/content-min-css.internal";
import { PageSidebar } from "../custom/app-shell/page-sidebar";
import {
  PAGE_LIST_REM,
  PAGE_LIST_WIDTH_CLASS,
  RAIL_EXPANDED_REM,
  RAIL_ICON_REM,
  RAIL_WIDTHS,
  contentMinFolds,
  isContentMin,
  remText,
} from "../custom/app-shell/rail-widths.internal";

/**
 * `contentMin`: the folds that keep the page's width. What it must not do
 * without being passed is pinned in `app-shell-rail-baseline.test.tsx`.
 */

let mockPathname = "/reports/monthly";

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
  useIsMobile: () => false,
}));

// A matchMedia whose answers a test sets, and that tells listeners of a change.
type Entry = { matches: boolean; listeners: Set<(event: unknown) => void> };
const medias = new Map<string, Entry>();
let matcher: (query: string) => boolean = () => false;
const asked: string[] = [];
const originalMatchMedia = window.matchMedia;

function installMatchMedia() {
  window.matchMedia = ((query: string) => {
    asked.push(query);
    let entry = medias.get(query);
    if (!entry) {
      entry = { matches: matcher(query), listeners: new Set() };
      medias.set(query, entry);
    }
    const shared = entry;
    return {
      get matches() {
        return shared.matches;
      },
      media: query,
      addEventListener: (_type: string, listener: (event: unknown) => void) =>
        shared.listeners.add(listener),
      removeEventListener: (
        _type: string,
        listener: (event: unknown) => void,
      ) => shared.listeners.delete(listener),
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
      onchange: null,
    } as unknown as MediaQueryList;
  }) as typeof window.matchMedia;
}

function setMatcher(next: (query: string) => boolean) {
  matcher = next;
  for (const [query, entry] of medias) {
    const value = next(query);
    if (value === entry.matches) continue;
    entry.matches = value;
    act(() =>
      entry.listeners.forEach((listener) => listener({ matches: value })),
    );
  }
}

const RAIL_QUERY = "(48rem <= width < calc(1000px + 26.625rem))";
const COLUMN_QUERY = "(width >= 48rem) and (width >= calc(1000px + 17.375rem))";

beforeEach(() => {
  mockPathname = "/reports/monthly";
  document.cookie = "sidebar_state_app-shell=; max-age=0; path=/";
  medias.clear();
  asked.length = 0;
  matcher = () => false;
  installMatchMedia();
});

afterEach(() => {
  window.matchMedia = originalMatchMedia;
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
        items: [{ id: "monthly", href: "/reports/monthly", label: "Monthly" }],
      },
    ],
  },
];

function shell(props: Partial<AppShellProps> = {}, children?: React.ReactNode) {
  return (
    <AppShell
      nav={NAV}
      navLayout="rail"
      brand={<span>Brand</span>}
      userMenu={<button type="button">User</button>}
      {...props}
    >
      {children ?? <p>Page body</p>}
    </AppShell>
  );
}

const root = (container: HTMLElement) =>
  container.firstElementChild as HTMLElement;
const pageList = () =>
  document.querySelector('[data-slot="app-shell-page-list"]') as HTMLElement;
const pageListButton = () =>
  document.querySelector(
    '[data-slot="app-shell-page-list-button"]',
  ) as HTMLElement;
const railState = () =>
  document
    .querySelector('[data-slot="app-shell-body"] > [data-slot="sidebar"]')
    ?.getAttribute("data-state");

describe("the widths", () => {
  it("add up from the numbers the rail is built from", () => {
    expect(RAIL_WIDTHS).toEqual({
      "--sidebar-width": "13.5rem",
      "--sidebar-width-icon": "4.25rem",
    });
    expect(remText(PAGE_LIST_REM)).toBe("13.125rem");
    expect(PAGE_LIST_WIDTH_CLASS).toBe(`w-[${remText(PAGE_LIST_REM)}]`);
    expect(RAIL_EXPANDED_REM + PAGE_LIST_REM).toBe(26.625);
    expect(RAIL_ICON_REM + PAGE_LIST_REM).toBe(17.375);
  });

  it("show in the page list's class", () => {
    render(shell());
    expect(pageList()).toHaveClass(PAGE_LIST_WIDTH_CLASS);
  });

  it("give the three folds", () => {
    expect(contentMinFolds(1000)).toEqual({
      railIcons: "calc(1000px + 26.625rem)",
      pageList: "calc(1000px + 17.375rem)",
      pageListRailOpen: "calc(1000px + 26.625rem)",
    });
    expect(contentMinFolds(1000.5).pageList).toBe("calc(1000.5px + 17.375rem)");
  });

  it("take only a finite number above 0", () => {
    expect(isContentMin(1000)).toBe(true);
    expect(isContentMin(0.5)).toBe(true);
    for (const value of [
      0,
      -1,
      NaN,
      Infinity,
      -Infinity,
      "1000",
      null,
      undefined,
      {},
    ])
      expect(isContentMin(value)).toBe(false);
  });
});

describe("the generated CSS", () => {
  it("shows the page list and hides its button above the fold, and clamps the first paint of the rail", () => {
    expect(contentMinCss({ contentMin: 1000, rail: "icon" })).toBe(
      [
        "@media (width >= 48rem) and (width >= calc(1000px + 17.375rem)) {",
        '[data-app-shell-content-min="1000"][data-slot="app-shell-page-list"]{display:flex}',
        '[data-app-shell-content-min="1000"][data-slot="app-shell-page-list-button"]{display:none}',
        "}",
        "@media (48rem <= width < calc(1000px + 26.625rem)) {",
        '[data-app-shell-content-min="1000"][data-sidebar-settling="true"]{--sidebar-width:4.25rem!important}',
        '[data-app-shell-content-min="1000"][data-sidebar-settling="true"] > [data-slot="app-shell-body"] > [data-slot="sidebar"] [data-sidebar="content"]{overflow-x:hidden;scrollbar-width:none}',
        '[data-app-shell-content-min="1000"][data-sidebar-settling="true"] > [data-slot="app-shell-body"] > [data-slot="sidebar"] [data-sidebar="group-label"]{margin-top:-2rem;opacity:0}',
        '[data-app-shell-content-min="1000"][data-sidebar-settling="true"] > [data-slot="app-shell-body"] > [data-slot="sidebar"] [data-sidebar="menu-button"]{width:2rem;height:2rem;padding:.5rem}',
        '[data-app-shell-content-min="1000"][data-sidebar-settling="true"] > [data-slot="app-shell-body"] > [data-slot="sidebar"] [data-sidebar="menu-button"]>span:last-child{opacity:0}',
        '[data-app-shell-content-min="1000"][data-sidebar-settling="true"] > [data-slot="app-shell-body"] > [data-slot="sidebar"] [data-sidebar="menu-action"],[data-app-shell-content-min="1000"][data-sidebar-settling="true"] > [data-slot="app-shell-body"] > [data-slot="sidebar"] [data-sidebar="menu-badge"]{display:none}',
        "}",
      ].join("\n"),
    );
  });

  it("folds the page list at the open rail's sum, and has no clamp, when the rail never folds", () => {
    const css = contentMinCss({ contentMin: 1000, rail: "none" });
    expect(css).toContain(
      "@media (width >= 48rem) and (width >= calc(1000px + 26.625rem)) {",
    );
    expect(css).not.toContain("data-sidebar-settling");
    expect(css).not.toContain("--sidebar-width");
  });

  it("guards a small N with 48rem, so the list never shows on a phone", () => {
    expect(contentMinCss({ contentMin: 100, rail: "icon" })).toContain(
      "@media (width >= 48rem) and (width >= calc(100px + 17.375rem)) {",
    );
  });

  it("adds the pin's rules only when asked, and keeps the rest as it was", () => {
    const plain = contentMinCss({ contentMin: 1000, rail: "icon" });
    const pinned = contentMinCss({ contentMin: 1000, rail: "icon", pin: true });
    const root = '[data-app-shell-content-min="1000"]';
    expect(plain).not.toContain("data-rail-pin");
    expect(plain).not.toContain("data-rail-wide");
    // The narrow-range clamp stays for a rail that is not pinned.
    expect(pinned).toContain(
      `${root}:not([data-rail-pin="open"])[data-sidebar-settling="true"]{--sidebar-width:4.25rem!important}`,
    );
    expect(pinned).not.toContain(`${root}[data-sidebar-settling="true"]{`);
    // A pinned rail keeps its room: the page list is a button until the open
    // rail's sum, and a pinned rail with a closed wide state looks folded above.
    expect(pinned).toContain(
      [
        "@media (width >= calc(1000px + 17.375rem)) and (width < calc(1000px + 26.625rem)) {",
        `${root}[data-rail-pin="open"] > [data-slot="app-shell-body"]>[data-slot="app-shell-page-list"]{display:none}`,
        `${root}[data-rail-pin="open"] > [data-slot="app-shell-header"] > [data-slot="app-shell-page-list-button"]{display:inline-flex}`,
        "}",
      ].join("\n"),
    );
    expect(pinned).toContain(
      [
        "@media (width >= calc(1000px + 26.625rem)) {",
        `${root}[data-rail-pin="open"][data-rail-wide="closed"][data-sidebar-settling="true"]{--sidebar-width:4.25rem!important}`,
      ].join("\n"),
    );
    expect(pinned).toContain(
      `${root}[data-rail-pin="open"][data-rail-wide="closed"][data-sidebar-settling="true"] > [data-slot="app-shell-body"] > [data-slot="sidebar"] [data-sidebar="menu-button"]{width:2rem;height:2rem;padding:.5rem}`,
    );
    // Nothing is pinned without an icon rail.
    expect(
      contentMinCss({ contentMin: 1000, rail: "none", pin: true }),
    ).toBe(contentMinCss({ contentMin: 1000, rail: "none" }));
  });

  it("scopes every rule, and never reaches a part by its slot alone", () => {
    const css = contentMinCss({ contentMin: 1000, rail: "icon" });
    const selectors = css
      .split("\n")
      .filter((line) => !line.startsWith("@media") && line !== "}")
      .flatMap((line) => line.slice(0, line.indexOf("{")).split(","));
    expect(selectors.length).toBeGreaterThan(0);
    for (const selector of selectors)
      expect(selector).toMatch(/^\[data-app-shell-content-min="1000"\]/);
    // The rail's insides are reached through the rail's own place only.
    for (const selector of selectors.filter((s) => /data-sidebar=/.test(s)))
      expect(selector).toContain(
        '> [data-slot="app-shell-body"] > [data-slot="sidebar"] ',
      );
    expect(css).not.toContain("sidebar-menu-button");
  });
});

describe("AppShell with contentMin: the markup", () => {
  it("scopes the shell, its page list and the button by the value, and renders the style first, with the nonce", () => {
    const { container } = render(shell({ contentMin: 1000, nonce: "abc" }));
    const wrapper = root(container);
    expect(wrapper).toHaveAttribute("data-app-shell-content-min", "1000");
    const style = wrapper.firstElementChild as HTMLStyleElement;
    expect(style.tagName).toBe("STYLE");
    expect(style.getAttribute("nonce")).toBe("abc");
    // The icon rail can be pinned open, so its CSS knows the pin.
    expect(style.textContent).toBe(
      contentMinCss({ contentMin: 1000, rail: "icon", pin: true }),
    );
    expect(pageList()).toHaveAttribute("data-app-shell-content-min", "1000");
    expect(pageListButton()).toHaveAttribute(
      "data-app-shell-content-min",
      "1000",
    );
  });

  it("keeps plain hidden on the list and hidden md:inline-flex on the button, so a blocked style leaves the pages reachable", () => {
    render(shell({ contentMin: 1000, pageListFrom: "xl" }));
    const list = pageList().className.split(/\s+/);
    expect(list).toContain("hidden");
    for (const shown of ["md:flex", "lg:flex", "xl:flex", "2xl:flex"])
      expect(list).not.toContain(shown);
    const button = pageListButton().className.split(/\s+/);
    expect(button).toContain("hidden");
    expect(button).toContain("md:inline-flex");
    expect(button).not.toContain("xl:hidden");
    expect(button).not.toContain("lg:hidden");
  });

  it("renders the same on the server: the style, the settling flag and the attributes", () => {
    const html = renderToString(shell({ contentMin: 1000 }));
    expect(html).toContain('data-app-shell-content-min="1000"');
    expect(html).toContain('data-sidebar-settling="true"');
    expect(html.indexOf("<style")).toBeLessThan(html.indexOf("<header"));
    expect(html).toContain(
      "@media (width >= 48rem) and (width >= calc(1000px + 17.375rem))",
    );
  });

  it("uses the open rail's fold, and no clamp, with sidebarCollapse none", () => {
    const { container } = render(
      shell({ contentMin: 1000, sidebarCollapse: "none" }),
    );
    const style = root(container).querySelector("style")!;
    expect(style.textContent).toBe(
      contentMinCss({ contentMin: 1000, rail: "none" }),
    );
    expect(root(container)).not.toHaveAttribute("data-sidebar-settling");
  });

  it("works for a small N", () => {
    const { container } = render(shell({ contentMin: 100 }));
    expect(root(container).querySelector("style")!.textContent).toContain(
      "(width >= 48rem) and (width >= calc(100px + 17.375rem))",
    );
  });
});

describe("AppShell with contentMin: what it leaves alone", () => {
  const html = (props: Partial<AppShellProps>) =>
    render(shell(props)).container.innerHTML.replace(/_r_[0-9a-z]+_/g, "_ID_");

  it.each([
    ["the tree layout", { navLayout: "tree" as const }],
    ["an off-screen rail", { sidebarCollapse: "offcanvas" as const }],
    ["a rail on the right", { sidebarSide: "right" as const }],
  ])("changes nothing for %s", (_name, props) => {
    const without = html({ ...props });
    document.body.innerHTML = "";
    const withMin = html({ ...props, contentMin: 1000, nonce: "n" });
    expect(withMin).toBe(without);
  });

  it.each([0, -5, NaN, Infinity, "1000" as unknown as number])(
    "counts %p as not passed",
    (value) => {
      const without = html({ railBelow: 1280 });
      document.body.innerHTML = "";
      expect(html({ railBelow: 1280, contentMin: value })).toBe(without);
    },
  );

  it("keeps pageListFrom's classes and railBelow where contentMin does nothing", () => {
    render(
      shell({
        contentMin: 1000,
        sidebarCollapse: "offcanvas",
        pageListFrom: "lg",
      }),
    );
    expect(pageList()).toHaveClass("lg:flex");
    expect(pageListButton()).toHaveClass("lg:hidden");
    expect(document.querySelector("style")).toBeNull();
  });
});

describe("AppShell with contentMin: the rail", () => {
  it("asks for the rem range and ignores railBelow", () => {
    render(shell({ contentMin: 1000, railBelow: 1280 }));
    expect(asked).toContain(RAIL_QUERY);
    expect(
      asked.filter((query) => /^\(min-width: 768px\)/.test(query)),
    ).toEqual([]);
  });

  it("lets the browser's answer decide, and follows it", () => {
    setMatcher((query) => query === RAIL_QUERY);
    render(shell({ contentMin: 1000, defaultOpen: true }));
    expect(railState()).toBe("collapsed");
    setMatcher(() => false);
    expect(railState()).toBe("expanded");
    setMatcher((query) => query === RAIL_QUERY);
    expect(railState()).toBe("collapsed");
  });

  it("has no narrow range with sidebarCollapse none", () => {
    setMatcher((query) => query === RAIL_QUERY);
    render(shell({ contentMin: 1000, sidebarCollapse: "none" }));
    expect(asked).not.toContain(RAIL_QUERY);
  });
});

describe("AppShell with contentMin: the page list's sheet", () => {
  it("closes it with the column's query, built from the same sum", () => {
    render(shell({ contentMin: 1000 }));
    expect(asked).toContain(COLUMN_QUERY);
  });

  it("follows the open rail's sum with sidebarCollapse none", () => {
    render(shell({ contentMin: 1000, sidebarCollapse: "none" }));
    expect(asked).toContain(
      "(width >= 48rem) and (width >= calc(1000px + 26.625rem))",
    );
  });

  it("closes when the window grows to the column while it is open", async () => {
    render(shell({ contentMin: 1000 }));
    await userEvent.click(screen.getByRole("button", { name: "Pages" }));
    expect(screen.getByRole("dialog", { name: "Pages" })).toBeInTheDocument();
    setMatcher((query) => query === COLUMN_QUERY);
    expect(screen.queryByRole("dialog", { name: "Pages" })).toBeNull();
  });

  it("stays open when the column's query already matched: a blocked style leaves the button, and it must open the sheet", async () => {
    setMatcher((query) => query === COLUMN_QUERY);
    render(shell({ contentMin: 1000 }));
    // The generated style is blocked: nothing hides the button above the fold.
    document.querySelectorAll("style").forEach((style) => style.remove());
    await userEvent.click(screen.getByRole("button", { name: "Pages" }));
    expect(screen.getByRole("dialog", { name: "Pages" })).toBeInTheDocument();
    // And still, after other updates.
    await act(async () => {});
    expect(screen.getByRole("dialog", { name: "Pages" })).toBeInTheDocument();
  });
});

describe("the first paint's selectors", () => {
  // The server's HTML, with the shell's own rail, its page list, a section
  // menu inside the page and a second shell inside the page.
  function fixture() {
    const inner = shell({ contentMin: 1000 }, <p>Nested page</p>);
    const html = renderToString(
      shell(
        { contentMin: 1000 },
        <>
          <PageSidebar
            name="sections"
            items={[
              { id: "a", label: "Section one", href: "/a" },
              { id: "b", label: "Section two", href: "/b" },
            ]}
          >
            <p>Section content</p>
          </PageSidebar>
          {inner}
        </>,
      ),
    );
    document.body.innerHTML = html;
  }

  it("reach only the outer shell's own rail", () => {
    fixture();
    const css = contentMinCss({ contentMin: 1000, rail: "icon" });
    const rules = css
      .split("\n")
      .filter((line) => line.includes("{") && !line.startsWith("@media"))
      .map((line) => line.slice(0, line.indexOf("{")));
    const outer = document.querySelector(
      '[data-app-shell-layout="rail"]',
    ) as HTMLElement;
    const ownRail = outer.querySelector(
      ':scope > [data-slot="app-shell-body"] > [data-slot="sidebar"]',
    )!;
    const outerPageList = outer.querySelector(
      ':scope > [data-slot="app-shell-body"] > [data-slot="app-shell-page-list"]',
    )!;
    const main = outer.querySelector(
      ':scope > [data-slot="app-shell-body"] > main',
    )!;
    expect(main.querySelector('[data-sidebar="menu-button"]')).not.toBeNull();
    expect(
      outerPageList.querySelector('[data-sidebar="group-label"]'),
    ).not.toBeNull();
    for (const rule of rules) {
      if (!/data-sidebar=/.test(rule)) continue;
      for (const element of document.querySelectorAll(rule)) {
        // Every match is inside the outer shell's rail, or a nested shell's own.
        const inOuterRail = ownRail.contains(element);
        const nestedRoot = element.closest('[data-app-shell-layout="rail"]');
        const inNestedRail =
          nestedRoot !== outer &&
          nestedRoot
            ?.querySelector(
              ':scope > [data-slot="app-shell-body"] > [data-slot="sidebar"]',
            )
            ?.contains(element);
        expect(inOuterRail || inNestedRail).toBe(true);
        expect(outerPageList.contains(element)).toBe(false);
        expect(main.contains(element) && !nestedRoot?.contains(element)).toBe(
          false,
        );
      }
    }
  });

  it("reach the rail's toggle, which overrides its slot", () => {
    fixture();
    const toggle = document.querySelector(
      '[data-slot="app-shell-rail-toggle"]',
    )!;
    expect(toggle.matches('[data-sidebar="menu-button"]')).toBe(true);
    expect(toggle.matches('[data-slot="sidebar-menu-button"]')).toBe(false);
  });
});
