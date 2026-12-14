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
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), prefetch: jest.fn() }),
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
  return render(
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
    expect(within(bar).getByRole("button", { name: "User" })).toBeInTheDocument();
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
    expect(within(crumbs).getByText("Archive")).toHaveClass("block", "truncate");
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
    expect(links.map((link) => [link.textContent, link.getAttribute("href")]))
      .toEqual([
        ["Home", "/"],
        ["Reports", "/reports/monthly"],
        ["Settings", "/settings"],
        ["Users", "/admin/users"],
      ]);
    // Folders and their pages are not in the rail.
    expect(within(rail()).queryByText("Monthly")).toBeNull();
    expect(within(rail()).queryByRole("button", { name: /Archive/ })).toBeNull();
    // An entry shows its own badge.
    expect(within(rail()).getByText("3")).toBeInTheDocument();
  });

  it("marks the entry that holds the active page as current", () => {
    renderShell();
    const reports = within(rail()).getByRole("link", { name: "Reports" });
    expect(reports).toHaveAttribute("aria-current", "true");
    expect(reports).toHaveAttribute("data-active", "true");
    expect(within(rail()).getByRole("link", { name: "Home" })).not.toHaveAttribute(
      "aria-current"
    );
  });

  it("collapses to icons and expands again from its bottom toggle, saved", async () => {
    const onOpenChange = jest.fn();
    renderShell({ onOpenChange });
    await userEvent.click(screen.getByRole("button", { name: "Collapse sidebar" }));
    expect(sidebar()).toHaveAttribute("data-state", "collapsed");
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    const expand = screen.getByRole("button", { name: "Expand sidebar" });
    expect(expand).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(expand);
    expect(sidebar()).toHaveAttribute("data-state", "expanded");
    expect(onOpenChange).toHaveBeenLastCalledWith(true);
  });

  it("toggles only the rail with ⌘B / Ctrl+B", async () => {
    const onOpenChange = jest.fn();
    renderShell({ onOpenChange });
    await userEvent.keyboard("{Control>}b{/Control}");
    expect(sidebar()).toHaveAttribute("data-state", "collapsed");
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(false);
    // The page list has no state of its own: it is still there.
    expect(pageList()).toBeInTheDocument();
  });
});

describe("AppShell rail layout: the page list", () => {
  it("shows the current entry's items under its label", () => {
    renderShell();
    const pages = within(pageList()).getByRole("navigation", { name: "Pages" });
    expect(within(pages).getByText("Reports")).toBeInTheDocument();
    expect(within(pages).getByRole("link", { name: "Monthly" })).toHaveAttribute(
      "aria-current",
      "page"
    );
    expect(within(pages).getByRole("button", { name: /Archive/ })).toBeInTheDocument();
    expect(within(pages).queryByRole("link", { name: "Profile" })).toBeNull();
  });

  it("follows the page: another entry's items, and none for an entry without items", () => {
    mockPathname = "/settings/profile";
    const { unmount } = renderShell();
    expect(
      within(pageList()).getByRole("link", { name: "Profile" })
    ).toBeInTheDocument();
    unmount();
    mockPathname = "/";
    renderShell();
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
    expect(document.cookie).not.toContain("sidebar_state_app-shell=true");
  });

  it("names no page in a tooltip while the rail is collapsed", async () => {
    renderShell({ defaultOpen: false });
    // The collapsed rail names its entries...
    await userEvent.hover(within(rail()).getByRole("link", { name: "Reports" }));
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Reports");
    await userEvent.unhover(within(rail()).getByRole("link", { name: "Reports" }));
    // ...but the page list, never collapsed, does not.
    const monthly = within(pageList()).getByRole("link", { name: "Monthly" });
    await userEvent.hover(monthly);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(
      screen.queryAllByRole("tooltip").filter((tip) =>
        tip.textContent?.includes("Monthly")
      )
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
    expect(screen.getByRole("button", { name: "Pages", hidden: true })).toHaveClass(
      "hidden"
    );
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
    expect(screen.getByRole("button", { name: "Genişlet" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Sayfalar" }));
    const sheet = screen.getByRole("dialog", { name: "Sayfalar" });
    expect(within(sheet).getByRole("button", { name: "Kapat" })).toBeInTheDocument();
    for (const english of ["Collapse sidebar", "Expand sidebar", "Pages", "Close"]) {
      expect(screen.queryByText(english)).toBeNull();
      expect(screen.queryByRole("button", { name: english })).toBeNull();
    }
  });

  it("gives phones one sheet with the whole tree and no rail toggle", async () => {
    mockIsMobile = true;
    renderShell();
    await act(async () => {
      await userEvent.click(screen.getByRole("button", { name: "Toggle Sidebar" }));
    });
    const sheet = screen.getByRole("dialog", { name: "Navigation" });
    const tree = within(sheet).getByRole("navigation", { name: "Main navigation" });
    expect(within(tree).getByRole("link", { name: "Monthly" })).toHaveAttribute(
      "aria-current",
      "page"
    );
    expect(within(tree).getByRole("button", { name: /Archive/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Collapse sidebar" })).toBeNull();
  });
});
