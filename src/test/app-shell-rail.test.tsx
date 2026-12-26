import React from "react";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  AppShell,
  type AppShellNavGroup,
  type AppShellProps,
} from "../custom/app-shell";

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
  default: ({ children, onClick, ...props }: React.ComponentProps<"a">) => (
    <a
      {...props}
      onClick={(event) => {
        onClick?.(event);
        event.preventDefault();
      }}
    >
      {children}
    </a>
  ),
}));

jest.mock("../hooks/use-mobile", () => ({
  useIsMobile: () => mockIsMobile,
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

beforeEach(() => {
  mockPathname = "/reports/monthly";
  mockIsMobile = false;
  document.cookie = "sidebar_state_app-shell=; max-age=0; path=/";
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

function renderShell(props: Partial<AppShellProps> = {}) {
  return render(shell(props));
}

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

const header = () =>
  document.querySelector('[data-slot="app-shell-header"]') as HTMLElement;
const rail = () => screen.getByRole("navigation", { name: "Main navigation" });
const sidebar = () =>
  document.querySelector('[data-slot="sidebar"]') as HTMLElement;
const pageList = () =>
  document.querySelector('[data-slot="app-shell-page-list"]') as HTMLElement;

describe("AppShell rail layout: the header", () => {
  it("puts the brand, headerStart and the current entry first, then the breadcrumb", () => {
    renderShell();
    const bar = header();
    const brand = within(bar).getByText("Brand");
    const start = within(bar).getByText("Switcher");
    const chip = bar.querySelector('[data-slot="app-shell-current-entry"]');
    const crumbs = within(bar).getByRole("navigation", { name: "Breadcrumb" });
    expect(chip).toHaveTextContent("Reports");
    const order = [brand, start, chip!, crumbs];
    for (let i = 1; i < order.length; i++) {
      expect(
        order[i - 1]!.compareDocumentPosition(order[i]!) &
          Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
    }
    // The user menu and search sit in the header, not in the sidebar.
    expect(
      within(bar).getByRole("button", { name: "User" })
    ).toBeInTheDocument();
    expect(sidebar().contains(within(bar).getByText("Brand"))).toBe(false);
  });

  it("fits a narrow header: the brand shrinks, and the trail shows from lg and shortens", () => {
    renderShell({
      breadcrumbs: [
        { label: "Reports", href: "/reports" },
        { label: "Archive" },
        { label: "Monthly" },
      ],
    });
    const bar = header();
    const brand = bar.querySelector('[data-slot="app-shell-brand"]');
    expect(brand).toHaveClass("min-w-0");
    expect(brand).not.toHaveClass("shrink-0");
    const crumbs = within(bar).getByRole("navigation", { name: "Breadcrumb" });
    const items = crumbs.querySelectorAll('[data-slot="breadcrumb-item"]');
    expect(items).toHaveLength(3);
    // The crumbs before the page wait for lg, and shorten instead of spilling.
    expect(items[0]).toHaveClass("hidden", "lg:inline-flex");
    expect(items[0]).not.toHaveClass("sm:inline-flex");
    expect(within(crumbs).getByRole("link", { name: "Reports" })).toHaveClass(
      "block",
      "truncate"
    );
    expect(within(crumbs).getByText("Archive")).toHaveClass(
      "block",
      "truncate"
    );
    for (const separator of crumbs.querySelectorAll(
      '[data-slot="breadcrumb-separator"]'
    )) {
      expect(separator).toHaveClass("hidden", "lg:block");
    }
    // The page itself shows wherever the header shows a breadcrumb.
    expect(items[2]).not.toHaveClass("hidden");
    expect(within(crumbs).getByText("Monthly")).toHaveAttribute(
      "aria-current",
      "page"
    );
  });

  it("names the page on phones too, in the room headerStart leaves", () => {
    renderShell();
    const bar = header();
    const crumbs = within(bar).getByRole("navigation", { name: "Breadcrumb" });
    // Below md only the page shows (the trail waits for lg), and it gets
    // whatever room is left after headerStart, cut with an ellipsis.
    const wrapper = crumbs.parentElement!;
    expect(wrapper).not.toHaveClass("hidden");
    expect(wrapper).toHaveClass("flex", "min-w-0");
    expect(within(crumbs).getByText("Monthly")).toHaveClass("block", "truncate");
    // With headerStart, a phone header leaves out the brand: the sheet has it.
    const brand = bar.querySelector('[data-slot="app-shell-brand"]');
    expect(brand).toHaveClass("hidden", "sm:flex", "min-w-0");
  });

  it("keeps the brand on phones without headerStart", () => {
    renderShell({ headerStart: undefined });
    const brand = header().querySelector('[data-slot="app-shell-brand"]');
    expect(brand).toHaveClass("flex", "min-w-0");
    expect(brand).not.toHaveClass("hidden");
  });

  it("spans the full width above the rail", () => {
    const { container } = renderShell();
    const wrapper = container.firstElementChild as HTMLElement;
    expect(wrapper).toHaveClass("flex-col");
    expect(wrapper.firstElementChild).toBe(header());
    expect(wrapper.style.getPropertyValue("--sidebar-width")).toBe("13.5rem");
    expect(wrapper.style.getPropertyValue("--sidebar-width-icon")).toBe(
      "4.25rem"
    );
    const container_ = document.querySelector(
      '[data-slot="sidebar-container"]'
    );
    expect(container_).toHaveClass("top-16", "h-[calc(100svh-4rem)]");
    expect(container_).not.toHaveClass("h-svh");
  });

  it("leaves the chip out with currentEntryBadge={false}, and keeps the rest of the header", async () => {
    renderShell({ currentEntryBadge: false, pageListFrom: "xl" });
    const bar = header();
    expect(bar.querySelector('[data-slot="app-shell-current-entry"]')).toBeNull();
    expect(within(bar).getByText("Brand")).toBeInTheDocument();
    expect(within(bar).getByText("Switcher")).toBeInTheDocument();
    expect(
      within(bar).getByRole("navigation", { name: "Breadcrumb" })
    ).toBeInTheDocument();
    // The page list sheet still names the entry the pages belong to.
    await userEvent.click(screen.getByRole("button", { name: "Pages" }));
    expect(
      screen.getByRole("dialog", { name: "Pages" })
    ).toHaveAccessibleDescription("Reports");
  });

  it("shows the chip by default", () => {
    renderShell();
    expect(
      header().querySelector('[data-slot="app-shell-current-entry"]')
    ).toHaveTextContent("Reports");
  });

  it("shows no chip and no page list on a page outside the nav", () => {
    mockPathname = "/elsewhere";
    renderShell();
    expect(
      document.querySelector('[data-slot="app-shell-current-entry"]')
    ).toBeNull();
    expect(pageList()).toBeNull();
    expect(
      document.querySelector('[data-slot="app-shell-page-list-button"]')
    ).toBeNull();
  });
});

describe("AppShell rail layout: the rail", () => {
  it("lists each group's top-level items, linking a folder to its first page", () => {
    renderShell();
    const links = within(rail()).getAllByRole("link");
    expect(
      links.map((link) => [link.textContent, link.getAttribute("href")])
    ).toEqual([
      ["Home", "/"],
      ["Reports", "/reports/monthly"],
      ["Settings", "/settings"],
      ["Users", "/admin/users"],
    ]);
    // Folders and their pages are not in the rail.
    expect(within(rail()).queryByText("Monthly")).toBeNull();
    expect(
      within(rail()).queryByRole("button", { name: /Archive/ })
    ).toBeNull();
    // An entry shows its own badge.
    expect(within(rail()).getByText("3")).toBeInTheDocument();
  });

  it("marks the entry that holds the active page as current", () => {
    renderShell();
    const reports = within(rail()).getByRole("link", { name: "Reports" });
    expect(reports).toHaveAttribute("aria-current", "true");
    expect(reports).toHaveAttribute("data-active", "true");
    expect(
      within(rail()).getByRole("link", { name: "Home" })
    ).not.toHaveAttribute("aria-current");
  });

  it("collapses to icons and expands again from its bottom toggle, saved", async () => {
    const onOpenChange = jest.fn();
    renderShell({ onOpenChange });
    await userEvent.click(
      screen.getByRole("button", { name: "Collapse sidebar" })
    );
    expect(sidebar()).toHaveAttribute("data-state", "collapsed");
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    const expand = screen.getByRole("button", { name: "Expand sidebar" });
    // Its name carries the state, so it has no aria-expanded too.
    expect(expand).not.toHaveAttribute("aria-expanded");
    await userEvent.click(expand);
    expect(sidebar()).toHaveAttribute("data-state", "expanded");
    expect(onOpenChange).toHaveBeenLastCalledWith(true);
  });

  // jsdom runs no transitions, so these check what keeps the motion smooth.
  describe("while it collapses or expands", () => {
    const INSET = "ps-[calc((var(--sidebar-width-icon)-2rem)/2)]";
    const toggle = () =>
      document.querySelector(
        '[data-slot="app-shell-rail-toggle"]'
      ) as HTMLElement;

    it("keeps its entries at one spot: a fixed inset, not centring in the icon rail", () => {
      renderShell();
      const groups = rail().querySelectorAll('[data-slot="sidebar-group"]');
      expect(groups.length).toBeGreaterThan(0);
      for (const group of groups) expect(group).toHaveClass(INSET);
      expect(toggle().closest('[data-slot="sidebar-footer"]')).toHaveClass(
        INSET
      );
      const menus = sidebar().querySelectorAll('[data-slot="sidebar-menu"]');
      expect(menus.length).toBeGreaterThan(0);
      for (const menu of menus) {
        expect(menu.className).not.toContain("items-center");
      }
    });

    it("resizes its buttons at the rail's pace, and clips and fades their labels, unless motion is reduced", () => {
      renderShell();
      const home = within(rail()).getByRole("link", { name: "Home" });
      for (const button of [home, toggle()]) {
        expect(button).toHaveClass(
          "duration-200",
          "ease-linear",
          "motion-reduce:transition-none"
        );
        const label = button.querySelector("span:last-child") as HTMLElement;
        expect(label).toHaveClass(
          "text-clip!",
          "transition-opacity",
          "motion-reduce:transition-none",
          "group-data-[collapsible=icon]:opacity-0"
        );
      }
    });

    it("keeps the toggle's text while its name follows the state", async () => {
      renderShell();
      const text = () => toggle().querySelector("span:last-child");
      expect(toggle()).toHaveAccessibleName("Collapse sidebar");
      expect(text()).toHaveTextContent("Collapse sidebar");
      await userEvent.click(toggle());
      expect(sidebar()).toHaveAttribute("data-state", "collapsed");
      expect(toggle()).toHaveAccessibleName("Expand sidebar");
      // Hidden in the icon rail; a swap would show while it fades out.
      expect(text()).toHaveTextContent("Collapse sidebar");
    });

    it("keeps the current entry in view by scrolling only up or down", () => {
      // jsdom has no layout: the rail's content scrolls (100px over 500px,
      // wider than its box), and the current entry, Reports, sits below it.
      const style = document.createElement("style");
      style.textContent =
        '[data-slot="sidebar-content"] { overflow-y: auto; }';
      document.head.append(style);
      jest
        .spyOn(HTMLElement.prototype, "scrollHeight", "get")
        .mockReturnValue(500);
      jest
        .spyOn(HTMLElement.prototype, "clientHeight", "get")
        .mockReturnValue(100);
      jest
        .spyOn(Element.prototype, "getBoundingClientRect")
        .mockImplementation(function (this: Element) {
          if (this.matches('[data-slot="sidebar-content"]')) {
            return { top: 0, bottom: 100, left: 0, right: 200 } as DOMRect;
          }
          const top = this.matches('a[data-active="true"]') ? 300 : 10;
          return { top, bottom: top + 32, left: 0, right: 300 } as DOMRect;
        });
      jest.spyOn(Element.prototype, "scrollTop", "get").mockReturnValue(0);
      const scrollTop = jest
        .spyOn(Element.prototype, "scrollTop", "set")
        .mockImplementation(() => undefined);
      const scrollLeft = jest
        .spyOn(Element.prototype, "scrollLeft", "set")
        .mockImplementation(() => undefined);
      try {
        renderShell();
        const reports = within(rail()).getByRole("link", { name: "Reports" });
        expect(reports).toHaveAttribute("data-active", "true");
        expect(scrollTop.mock.contexts).toEqual([
          reports.closest('[data-slot="sidebar-content"]'),
        ]);
        expect(scrollTop.mock.calls).toEqual([[232]]);
        expect(scrollLeft).not.toHaveBeenCalled();
        expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled();
      } finally {
        style.remove();
        jest.restoreAllMocks();
      }
    });

    it("leaves the tree layout's rows as they were", () => {
      renderShell({ navLayout: "tree" });
      const home = screen.getByRole("link", { name: "Home" });
      expect(home).not.toHaveClass("duration-200");
      expect(home.querySelector("span:last-child")).not.toHaveClass(
        "transition-opacity"
      );
    });
  });

  it("toggles only the rail with ⌘B / Ctrl+B", async () => {
    const onOpenChange = jest.fn();
    renderShell({ onOpenChange });
    await userEvent.keyboard("{Control>}b{/Control}");
    expect(sidebar()).toHaveAttribute("data-state", "collapsed");
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(false);
    // The page list has no state of its own: it is still there, and the rail
    // is the only sidebar, with the only saved state.
    expect(pageList()).toBeInTheDocument();
    expect(document.querySelectorAll('[data-slot="sidebar"]')).toHaveLength(1);
    expect(
      document.cookie
        .split("; ")
        .filter((cookie) => cookie.startsWith("sidebar_state_"))
    ).toEqual(["sidebar_state_app-shell=false"]);
  });

  it("names its entries on keyboard focus while collapsed", async () => {
    renderShell({ defaultOpen: false });
    act(() => within(rail()).getByRole("link", { name: "Settings" }).focus());
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Settings");
  });

  it("puts back the icon rail after a choice on a narrow screen", async () => {
    // jsdom's window is 1024px wide: below railBelow, the rail starts as icons.
    renderShell({ railBelow: 1280 });
    expect(sidebar()).toHaveAttribute("data-state", "collapsed");
    await userEvent.click(
      screen.getByRole("button", { name: "Expand sidebar" })
    );
    expect(sidebar()).toHaveAttribute("data-state", "expanded");
    await userEvent.click(within(rail()).getByRole("link", { name: "Users" }));
    expect(sidebar()).toHaveAttribute("data-state", "collapsed");
  });

  it("marks an entry that is the page as the page, and one that holds it as current", () => {
    mockPathname = "/admin/users";
    const { rerender } = renderShell();
    expect(within(rail()).getByRole("link", { name: "Users" })).toHaveAttribute(
      "aria-current",
      "page"
    );
    mockPathname = "/settings";
    rerender(shell());
    const settings = within(rail()).getByRole("link", { name: "Settings" });
    expect(settings).toHaveAttribute("aria-current", "page");
    mockPathname = "/settings/profile";
    rerender(shell());
    expect(settings).toHaveAttribute("aria-current", "true");
  });

  it("marks one entry when two open the same page", () => {
    mockPathname = "/x";
    renderShell({
      nav: [
        {
          id: "main",
          label: "Main",
          items: [
            { id: "x", href: "/x", label: "X" },
            {
              id: "y",
              label: "Y",
              items: [{ id: "y1", href: "/x", label: "Y1" }],
            },
          ],
        },
      ],
    });
    expect(
      within(rail())
        .getAllByRole("link")
        .filter((link) => link.hasAttribute("aria-current"))
        .map((link) => link.textContent)
    ).toEqual(["X"]);
  });

  it("keeps an entry's own actions and shortcut on the expanded rail", async () => {
    const onSelect = jest.fn();
    renderShell({
      nav: [
        {
          id: "admin",
          label: "Admin",
          items: [
            {
              id: "users",
              href: "/admin/users",
              label: "Users",
              actions: [{ id: "invite", label: "Invite user", onSelect }],
            },
          ],
        },
      ],
      shortcuts: { value: { "item:users": "alt+u" }, onChange: jest.fn() },
    });
    expect(within(rail()).getByRole("link", { name: "Users" })).toHaveAttribute(
      "aria-keyshortcuts"
    );
    await userEvent.click(
      within(rail()).getByRole("button", { name: "Invite user" })
    );
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it("takes the most specific entry when isActive accepts several", () => {
    mockPathname = "/a/b";
    renderShell({
      nav: [
        {
          id: "main",
          label: "Main",
          items: [
            { id: "a", href: "/a", label: "A" },
            {
              id: "b",
              label: "B",
              items: [{ id: "ab", href: "/a/b", label: "AB" }],
            },
          ],
        },
      ],
      isActive: (href, pathname) =>
        pathname === href || pathname.startsWith(`${href}/`),
    });
    expect(
      document.querySelector('[data-slot="app-shell-current-entry"]')
    ).toHaveTextContent("B");
    expect(within(rail()).getByRole("link", { name: "B" })).toHaveAttribute(
      "aria-current",
      "true"
    );
    expect(
      within(pageList()).getByRole("link", { name: "AB" })
    ).toBeInTheDocument();
  });
});

describe("AppShell rail layout: the page list", () => {
  it("shows the current entry's items under its label", () => {
    renderShell();
    const pages = within(pageList()).getByRole("navigation", { name: "Pages" });
    expect(within(pages).getByText("Reports")).toBeInTheDocument();
    expect(
      within(pages).getByRole("link", { name: "Monthly" })
    ).toHaveAttribute("aria-current", "page");
    expect(
      within(pages).getByRole("button", { name: /Archive/ })
    ).toBeInTheDocument();
    expect(within(pages).queryByRole("link", { name: "Profile" })).toBeNull();
  });

  it("follows the page: another entry's items, and none for an entry without items", () => {
    const { rerender } = renderShell();
    mockPathname = "/settings/profile";
    rerender(shell());
    expect(
      within(pageList()).getByRole("link", { name: "Profile" })
    ).toBeInTheDocument();
    expect(
      within(pageList()).queryByRole("link", { name: "Monthly" })
    ).toBeNull();
    mockPathname = "/";
    rerender(shell());
    expect(pageList()).toBeNull();
    expect(
      document.querySelector('[data-slot="app-shell-current-entry"]')
    ).toHaveTextContent("Home");
  });

  it("opens a folder without touching the collapsed rail or its saved state", async () => {
    const onOpenChange = jest.fn();
    renderShell({ defaultOpen: false, onOpenChange });
    expect(sidebar()).toHaveAttribute("data-state", "collapsed");
    await userEvent.click(
      within(pageList()).getByRole("button", { name: /Archive/ })
    );
    expect(
      within(pageList()).getByRole("link", { name: "Old reports" })
    ).toBeInTheDocument();
    expect(sidebar()).toHaveAttribute("data-state", "collapsed");
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(document.cookie).not.toContain("sidebar_state_app-shell");
  });

  it("shows a page two levels down, under its open folder", () => {
    mockPathname = "/reports/archive/old";
    renderShell();
    expect(
      document.querySelector('[data-slot="app-shell-current-entry"]')
    ).toHaveTextContent("Reports");
    expect(
      within(pageList()).getByRole("link", { name: "Old reports" })
    ).toHaveAttribute("aria-current", "page");
  });

  it("expands and collapses only its own folders", async () => {
    const onOpenFoldersChange = jest.fn();
    const { rerender } = renderShell({
      navFilter: true,
      openFolders: ["settings"],
      onOpenFoldersChange,
    });
    await userEvent.click(
      within(pageList()).getByRole("button", { name: "Expand all" })
    );
    expect(onOpenFoldersChange).toHaveBeenLastCalledWith([
      "settings",
      "archive",
    ]);
    rerender(
      shell({
        navFilter: true,
        openFolders: ["settings", "archive"],
        onOpenFoldersChange,
      })
    );
    await userEvent.click(
      within(pageList()).getByRole("button", { name: "Collapse all" })
    );
    expect(onOpenFoldersChange).toHaveBeenLastCalledWith(["settings"]);
  });

  it("takes classNames.pageList", () => {
    renderShell({ classNames: { pageList: "page-list-extra" } });
    expect(pageList()).toHaveClass("page-list-extra", "md:flex");
  });

  it("names no page in a tooltip while the rail is collapsed", async () => {
    renderShell({ defaultOpen: false });
    // The collapsed rail names its entries...
    await userEvent.hover(
      within(rail()).getByRole("link", { name: "Reports" })
    );
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Reports");
    await userEvent.unhover(
      within(rail()).getByRole("link", { name: "Reports" })
    );
    // ...but the page list, never collapsed, does not.
    const monthly = within(pageList()).getByRole("link", { name: "Monthly" });
    await userEvent.hover(monthly);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(
      screen
        .queryAllByRole("tooltip")
        .filter((tip) => tip.textContent?.includes("Monthly"))
    ).toEqual([]);
  });

  it("is a column from pageListFrom up, with a header button below it", () => {
    renderShell({ pageListFrom: "lg" });
    expect(pageList()).toHaveClass("hidden", "lg:flex");
    const button = screen.getByRole("button", { name: "Pages" });
    expect(button).toHaveClass("hidden", "md:inline-flex", "lg:hidden");
  });

  it("is always a column on desktop by default", () => {
    renderShell();
    expect(pageList()).toHaveClass("hidden", "md:flex");
    expect(
      screen.getByRole("button", { name: "Pages", hidden: true })
    ).toHaveClass("hidden");
  });

  it("opens in a sheet from the header button, and a choice closes it", async () => {
    renderShell({ pageListFrom: "xl" });
    const button = screen.getByRole("button", { name: "Pages" });
    expect(button).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(button);
    const sheet = screen.getByRole("dialog", { name: "Pages" });
    expect(button).toHaveAttribute("aria-expanded", "true");
    await userEvent.click(within(sheet).getByRole("link", { name: "Monthly" }));
    expect(screen.queryByRole("dialog", { name: "Pages" })).toBeNull();
  });

  it("gives focus back to its button when the sheet closes", async () => {
    renderShell({ pageListFrom: "xl" });
    const button = screen.getByRole("button", { name: "Pages" });
    await userEvent.click(button);
    expect(screen.getByRole("dialog", { name: "Pages" })).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Pages" })).toBeNull();
    expect(button).toHaveFocus();
  });

  it("closes the sheet on another page, and doesn't open it again by itself", async () => {
    const { rerender } = renderShell({ pageListFrom: "xl" });
    await userEvent.click(screen.getByRole("button", { name: "Pages" }));
    expect(screen.getByRole("dialog", { name: "Pages" })).toBeInTheDocument();
    // Back to a page whose entry has no pages, then on to one that has.
    mockPathname = "/";
    rerender(shell({ pageListFrom: "xl" }));
    mockPathname = "/settings/profile";
    rerender(shell({ pageListFrom: "xl" }));
    expect(screen.queryByRole("dialog", { name: "Pages" })).toBeNull();
    expect(screen.getByRole("button", { name: "Pages" })).toHaveAttribute(
      "aria-expanded",
      "false"
    );
    // And from one page with pages straight to another.
    await userEvent.click(screen.getByRole("button", { name: "Pages" }));
    mockPathname = "/reports/monthly";
    rerender(shell({ pageListFrom: "xl" }));
    expect(screen.queryByRole("dialog", { name: "Pages" })).toBeNull();
  });

  it("closes the sheet when the window grows wide enough for the column", async () => {
    const listeners: ((event: MediaQueryListEvent) => void)[] = [];
    const original = window.matchMedia;
    window.matchMedia = (query: string) =>
      ({
        matches: false,
        media: query,
        addEventListener: (
          _type: string,
          listener: (event: MediaQueryListEvent) => void
        ) => {
          if (query === "(min-width: 80rem)") listeners.push(listener);
        },
        removeEventListener: () => {},
      }) as unknown as MediaQueryList;
    try {
      renderShell({ pageListFrom: "xl" });
      await userEvent.click(screen.getByRole("button", { name: "Pages" }));
      expect(screen.getByRole("dialog", { name: "Pages" })).toBeInTheDocument();
      act(() => {
        for (const listener of listeners) {
          listener({ matches: true } as MediaQueryListEvent);
        }
      });
      expect(screen.queryByRole("dialog", { name: "Pages" })).toBeNull();
    } finally {
      window.matchMedia = original;
    }
  });
});

describe("AppShell rail layout: texts and phones", () => {
  it("takes its texts from labels", async () => {
    renderShell({
      pageListFrom: "lg",
      labels: {
        collapseRail: "Daralt",
        expandRail: "Genişlet",
        pages: "Sayfalar",
        close: "Kapat",
      },
    });
    expect(
      within(pageList()).getByRole("navigation", { name: "Sayfalar" })
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Daralt" }));
    expect(
      screen.getByRole("button", { name: "Genişlet" })
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Sayfalar" }));
    const sheet = screen.getByRole("dialog", { name: "Sayfalar" });
    expect(
      within(sheet).getByRole("button", { name: "Kapat" })
    ).toBeInTheDocument();
    for (const english of [
      "Collapse sidebar",
      "Expand sidebar",
      "Pages",
      "Close",
    ]) {
      expect(screen.queryByText(english)).toBeNull();
      expect(screen.queryByRole("button", { name: english })).toBeNull();
    }
  });

  it("gives phones one sheet with the whole tree and no rail toggle", async () => {
    mockIsMobile = true;
    renderShell();
    await act(async () => {
      await userEvent.click(
        screen.getByRole("button", { name: "Toggle Sidebar" })
      );
    });
    const sheet = screen.getByRole("dialog", { name: "Navigation" });
    const tree = within(sheet).getByRole("navigation", {
      name: "Main navigation",
    });
    expect(within(tree).getByRole("link", { name: "Monthly" })).toHaveAttribute(
      "aria-current",
      "page"
    );
    expect(
      within(tree).getByRole("button", { name: /Archive/ })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Collapse sidebar" })
    ).toBeNull();
    // The brand heads the sheet, as in the tree layout, so a phone header
    // can leave it out.
    expect(within(sheet).getByText("Brand")).toBeInTheDocument();
  });
});

describe("AppShell rail layout: filled chrome", () => {
  const FILLED_SURFACE = "in-data-[app-shell-chrome=filled]:chrome-surface";
  const FILLED_CANVAS = "in-data-[app-shell-chrome=filled]:bg-chrome-canvas";
  const root = () =>
    document.querySelector('[data-slot="sidebar-wrapper"]') as HTMLElement;
  const rail = () =>
    document.querySelector('[data-slot="sidebar-container"]') as HTMLElement;
  const main = () =>
    document.querySelector('[data-slot="sidebar-inset"]') as HTMLElement;
  const classes = (element: HTMLElement) => element.className.split(/\s+/);

  it("is off by default: nothing carries the attribute or a bare chrome class", () => {
    renderShell({ pageListFrom: "md" });
    expect(document.querySelector("[data-app-shell-chrome]")).toBeNull();
    for (const element of [header(), rail(), main(), pageList()]) {
      expect(classes(element)).not.toContain("chrome-surface");
      expect(classes(element)).not.toContain("bg-chrome-canvas");
    }
  });

  it("fills the header and the rail, not the page list, when chrome is filled", () => {
    renderShell({ chrome: "filled", pageListFrom: "md" });
    expect(root()).toHaveAttribute("data-app-shell-chrome", "filled");
    expect(classes(header())).toContain(FILLED_SURFACE);
    expect(classes(header())).toContain(
      "in-data-[app-shell-chrome=filled]:border-b-chrome-line"
    );
    expect(classes(rail())).toContain(
      "in-data-[app-shell-chrome=filled]:chrome-rail"
    );
    expect(classes(main())).toContain(FILLED_CANVAS);
    // The page list keeps the page's colours.
    expect(pageList().className).not.toContain("chrome");
  });

  it("takes the attribute from an element the app wraps the shell in", () => {
    render(<div data-app-shell-chrome="filled">{shell()}</div>);
    expect(root()).not.toHaveAttribute("data-app-shell-chrome");
    expect(header().closest('[data-app-shell-chrome="filled"]')).not.toBeNull();
    expect(rail().closest('[data-app-shell-chrome="filled"]')).not.toBeNull();
  });

  it("keeps a phone's sheet out of the filled chrome", async () => {
    mockIsMobile = true;
    renderShell({ chrome: "filled" });
    await act(async () => {
      await userEvent.click(
        screen.getByRole("button", { name: "Toggle Sidebar" })
      );
    });
    const sheet = screen.getByRole("dialog", { name: "Navigation" });
    expect(sheet.closest("[data-app-shell-chrome]")).toBeNull();
    expect(header().closest('[data-app-shell-chrome="filled"]')).not.toBeNull();
  });
});

describe("AppShell tree layout: filled chrome", () => {
  const FILLED = '[data-app-shell-chrome="filled"]';
  const IN_FILLED = "in-data-[app-shell-chrome=filled]:";
  const root = () =>
    document.querySelector('[data-slot="sidebar-wrapper"]') as HTMLElement;
  const sidebar = () =>
    document.querySelector('[data-slot="sidebar-container"]') as HTMLElement;
  const main = () =>
    document.querySelector('[data-slot="sidebar-inset"]') as HTMLElement;
  const openSheet = async () => {
    await act(async () => {
      await userEvent.click(
        screen.getByRole("button", { name: "Toggle Sidebar" })
      );
    });
    return screen.getByRole("dialog", { name: "Navigation" });
  };

  it("is off by default, on a phone too", async () => {
    mockIsMobile = true;
    renderShell({ navLayout: "tree" });
    const sheet = await openSheet();
    expect(document.querySelector("[data-app-shell-chrome]")).toBeNull();
    expect(sheet).not.toHaveClass("chrome-sidebar");
  });

  it("fills the header, the sidebar and the page when chrome is filled", () => {
    renderShell({ chrome: "filled", navLayout: "tree" });
    expect(root()).toHaveAttribute("data-app-shell-chrome", "filled");
    expect(header()).toHaveClass(`${IN_FILLED}chrome-surface`);
    expect(header()).toHaveClass(`${IN_FILLED}border-b-chrome-line`);
    expect(sidebar()).toHaveClass(`${IN_FILLED}chrome-sidebar`);
    expect(main()).toHaveClass(`${IN_FILLED}bg-chrome-canvas`);
  });

  it("takes the attribute from an element the app wraps the shell in", () => {
    render(
      <div data-app-shell-chrome="filled">{shell({ navLayout: "tree" })}</div>
    );
    expect(root()).not.toHaveAttribute("data-app-shell-chrome");
    expect(sidebar().closest(FILLED)).not.toBeNull();
    expect(sidebar()).toHaveClass(`${IN_FILLED}chrome-sidebar`);
  });

  it("fills a phone's sheet, and gives its contents the attribute", async () => {
    mockIsMobile = true;
    renderShell({ chrome: "filled", navLayout: "tree" });
    const sheet = await openSheet();
    expect(sheet).toHaveClass("chrome-sidebar");
    const brand = within(sheet).getByText("Brand");
    const carrier = brand.closest(FILLED) as HTMLElement;
    expect(sheet).toContainElement(carrier);
    expect(carrier).not.toBe(root());
    // No box of its own: the sheet's column keeps its header, list and footer.
    expect(carrier).toHaveClass("contents");
  });

  it("leaves a phone's sheet to an attribute the app sets on an ancestor", async () => {
    mockIsMobile = true;
    document.body.setAttribute("data-app-shell-chrome", "filled");
    try {
      renderShell({ navLayout: "tree" });
      const sheet = await openSheet();
      expect(sheet).toHaveClass(`${IN_FILLED}chrome-sidebar`);
      expect(sheet.closest(FILLED)).toBe(document.body);
    } finally {
      document.body.removeAttribute("data-app-shell-chrome");
    }
  });

  it("keeps a closed off-screen sidebar's edge strip usable", () => {
    // `Sidebar` keeps a rail out of its inert part only as a direct child, so
    // the sheet's wrapper must not be there on a desktop.
    renderShell({
      chrome: "filled",
      navLayout: "tree",
      sidebarCollapse: "offcanvas",
      defaultOpen: false,
    });
    const strip = document.querySelector('[data-slot="sidebar-rail"]');
    expect(sidebar().querySelector("[inert]")).not.toBeNull();
    expect(strip).not.toBeNull();
    expect(strip!.closest("[inert]")).toBeNull();
  });

  it.each(["floating", "inset"] as const)(
    "colours the root around a %s sidebar, for the prop and for a wrapper",
    (sidebarVariant) => {
      const fill =
        sidebarVariant === "floating"
          ? "bg-chrome-canvas"
          : "bg-[var(--chrome-rail,var(--chrome))]";
      renderShell({ chrome: "filled", navLayout: "tree", sidebarVariant });
      for (const on of [
        "data-[app-shell-chrome=filled]:",
        "in-data-[app-shell-chrome=filled]:",
      ]) {
        expect(root()).toHaveClass(
          `${on}has-data-[variant=${sidebarVariant}]:${fill}`
        );
      }
    }
  );

  it("fills a right sidebar and a column", () => {
    const { unmount } = renderShell({
      chrome: "filled",
      navLayout: "tree",
      sidebarSide: "right",
    });
    expect(sidebar()).toHaveClass(`${IN_FILLED}chrome-sidebar`);
    unmount();
    renderShell({
      chrome: "filled",
      navLayout: "tree",
      sidebarCollapse: "none",
    });
    expect(document.querySelector('[data-slot="sidebar"]')).toHaveClass(
      `${IN_FILLED}chrome-sidebar`
    );
  });
});
