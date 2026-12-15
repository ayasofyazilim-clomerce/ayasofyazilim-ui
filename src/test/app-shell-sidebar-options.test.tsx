import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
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
        items: [
          { id: "monthly", href: "/reports/monthly", label: "Monthly" },
          { id: "yearly", href: "/reports/yearly", label: "Yearly" },
        ],
      },
      {
        id: "orders",
        href: "/orders",
        label: "Orders",
        icon: <svg data-icon="orders" />,
        actions: [
          { id: "new-order", label: "New order", href: "/orders/new" },
          { id: "import-orders", label: "Import orders", onSelect: () => {} },
        ],
      },
    ],
  },
];

function shell(props: Partial<AppShellProps> = {}) {
  return (
    <AppShell
      nav={NAV}
      brand={<span>Brand</span>}
      userMenu={<button type="button">User</button>}
      breadcrumbs={[{ label: "Reports" }, { label: "Monthly" }]}
      {...props}
    >
      <p>Page body</p>
    </AppShell>
  );
}

const renderShell = (props: Partial<AppShellProps> = {}) =>
  render(shell(props));

const sidebar = () =>
  document.querySelector('[data-slot="sidebar"]') as HTMLElement;
const wrapper = () =>
  document.querySelector('[data-slot="sidebar-wrapper"]') as HTMLElement;
const frame = () =>
  document.querySelector('[data-slot="app-shell-frame"]') as HTMLElement;
const body = () =>
  document.querySelector('[data-slot="app-shell-body"]') as HTMLElement;
const pageList = () =>
  document.querySelector('[data-slot="app-shell-page-list"]') as HTMLElement;
// The header's toggle; the sidebar's edge strip has the same name.
const trigger = () =>
  within(
    document.querySelector('[data-slot="app-shell-header"]') as HTMLElement,
  ).getByRole("button", { name: "Toggle Sidebar" });
const sidebarRail = () =>
  document.querySelector('[data-slot="sidebar-rail"]');
const tooltipTriggers = () =>
  sidebar().querySelectorAll('[data-slot="tooltip-trigger"]');
const savedState = () =>
  document.cookie
    .split("; ")
    .find((cookie) => cookie.startsWith("sidebar_state_app-shell="));

describe("AppShell sidebarCollapse='offcanvas'", () => {
  it("slides the tree's sidebar off the screen and keeps its toggle and rail", async () => {
    renderShell({ sidebarCollapse: "offcanvas" });
    expect(sidebar()).toHaveAttribute("data-collapsible", "");
    expect(sidebarRail()).toBeInTheDocument();
    expect(trigger()).not.toHaveClass("md:hidden");
    await userEvent.click(trigger());
    expect(sidebar()).toHaveAttribute("data-state", "collapsed");
    expect(sidebar()).toHaveAttribute("data-collapsible", "offcanvas");
    // Never the icon rail, so no row names itself in a tooltip.
    expect(tooltipTriggers()).toHaveLength(0);
  });

  it("shows the rail layout's header toggle on a desktop and hides the page list with the rail", async () => {
    renderShell({ navLayout: "rail", sidebarCollapse: "offcanvas" });
    expect(trigger()).not.toHaveClass("md:hidden");
    expect(pageList()).toHaveClass("peer-data-[collapsible=offcanvas]:hidden");
    // The rule reads the rail as the page list's earlier sibling with `peer`.
    expect(sidebar()).toHaveClass("peer");
    expect(pageList().previousElementSibling).toBe(sidebar());
    expect(
      document.querySelector('[data-slot="app-shell-rail-toggle"]'),
    ).toBeInTheDocument();
    await userEvent.click(trigger());
    expect(sidebar()).toHaveAttribute("data-collapsible", "offcanvas");
  });

  it("keeps the rail layout's header toggle phone-only with the icon rail", () => {
    renderShell({ navLayout: "rail" });
    expect(trigger()).toHaveClass("md:hidden");
    expect(pageList()).not.toHaveClass(
      "peer-data-[collapsible=offcanvas]:hidden",
    );
  });

  it("starts hidden on a narrow screen, opens without saving, and hides again after a choice", async () => {
    // jsdom's window is 1024px wide: below railBelow.
    renderShell({
      navLayout: "rail",
      sidebarCollapse: "offcanvas",
      railBelow: 1280,
    });
    expect(sidebar()).toHaveAttribute("data-collapsible", "offcanvas");
    await userEvent.click(trigger());
    expect(sidebar()).toHaveAttribute("data-state", "expanded");
    expect(savedState()).toBeUndefined();
    await userEvent.click(
      within(
        screen.getByRole("navigation", { name: "Main navigation" }),
      ).getByRole("link", { name: "Home" }),
    );
    expect(sidebar()).toHaveAttribute("data-collapsible", "offcanvas");
  });
});

describe("AppShell sidebarCollapse='none'", () => {
  it("renders the tree's sidebar as a column: no rail, no desktop toggle, its own border", () => {
    renderShell({ sidebarCollapse: "none" });
    const column = sidebar();
    expect(column).not.toHaveAttribute("data-collapsible");
    expect(column).toHaveClass(
      "max-md:hidden",
      "md:sticky",
      "md:top-0",
      "md:h-svh",
      "md:border-r",
    );
    expect(sidebarRail()).toBeNull();
    expect(trigger()).toHaveClass("md:hidden");
    expect(
      document.querySelector(
        '[data-slot="app-shell-header"] [data-slot="separator"]',
      ),
    ).toHaveClass("md:hidden");
    expect(tooltipTriggers()).toHaveLength(0);
  });

  it("renders the rail layout's sidebar as a column without its toggle", () => {
    renderShell({ navLayout: "rail", sidebarCollapse: "none" });
    expect(sidebar()).toHaveClass("max-md:hidden", "md:sticky", "md:border-r");
    expect(sidebarRail()).toBeNull();
    expect(
      document.querySelector('[data-slot="app-shell-rail-toggle"]'),
    ).toBeNull();
    expect(trigger()).toHaveClass("md:hidden");
    expect(tooltipTriggers()).toHaveLength(0);
  });

  it("keeps the filled chrome's rail colour on the rail layout's column", () => {
    renderShell({ navLayout: "rail", sidebarCollapse: "none", chrome: "filled" });
    expect(sidebar()).toHaveClass(
      "in-data-[app-shell-chrome=filled]:chrome-rail",
      "md:sticky",
    );
    // A column has no container or inner part.
    expect(
      sidebar().querySelector(
        '[data-slot="sidebar-container"], [data-slot="sidebar-inner"]',
      ),
    ).toBeNull();
  });

  it("leaves ⌘B / Ctrl+B alone: nothing is toggled, saved or reported", async () => {
    const onOpenChange = jest.fn();
    renderShell({ sidebarCollapse: "none", onOpenChange });
    await userEvent.keyboard("{Control>}b{/Control}");
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(savedState()).toBeUndefined();
  });

  it("stays a full column with a saved collapsed state", () => {
    renderShell({ sidebarCollapse: "none", defaultOpen: false });
    expect(sidebar()).toHaveClass("md:sticky");
    expect(tooltipTriggers()).toHaveLength(0);
    expect(screen.getByRole("link", { name: "Home" })).toBeInTheDocument();
  });

  it("ignores railBelow", () => {
    renderShell({ sidebarCollapse: "none", railBelow: 1280 });
    expect(sidebar()).toHaveClass("md:sticky");
    expect(sidebar()).not.toHaveAttribute("data-state", "collapsed");
  });

  it("ignores the style", () => {
    renderShell({ sidebarCollapse: "none", sidebarVariant: "inset" });
    expect(sidebar()).not.toHaveAttribute("data-variant");
    expect(frame()).not.toHaveClass("md:m-2");
  });

  it("keeps the sheet on a phone, without the column's classes", async () => {
    mockIsMobile = true;
    renderShell({ sidebarCollapse: "none" });
    await userEvent.click(trigger());
    const sheet = await screen.findByRole("dialog");
    expect(sheet).toHaveAttribute("data-mobile", "true");
    expect(sheet).not.toHaveClass("max-md:hidden");
    expect(sheet).not.toHaveClass("md:sticky");
    expect(within(sheet).getByRole("link", { name: "Home" })).toBeInTheDocument();
  });

  it("server-renders the column hidden below md, so a phone's first paint shows no sidebar", () => {
    const html = renderToStaticMarkup(shell({ sidebarCollapse: "none" }));
    const container = document.createElement("div");
    container.innerHTML = html;
    const column = container.querySelector('[data-slot="sidebar"]');
    expect(column).toHaveClass("max-md:hidden");
  });

  it("becomes the icon rail again after a switch to icon, and ⌘B works", async () => {
    const onOpenChange = jest.fn();
    const { rerender } = render(
      shell({ sidebarCollapse: "none", onOpenChange }),
    );
    rerender(shell({ sidebarCollapse: "icon", onOpenChange }));
    expect(sidebar()).toHaveAttribute("data-state", "expanded");
    expect(sidebarRail()).toBeInTheDocument();
    await userEvent.keyboard("{Control>}b{/Control}");
    expect(sidebar()).toHaveAttribute("data-collapsible", "icon");
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
  });

  it("turns a collapsed icon rail into a full column after a switch to none", async () => {
    const { rerender } = render(shell({ defaultOpen: false }));
    expect(sidebar()).toHaveAttribute("data-collapsible", "icon");
    rerender(shell({ defaultOpen: false, sidebarCollapse: "none" }));
    expect(sidebar()).toHaveClass("md:sticky");
    expect(tooltipTriggers()).toHaveLength(0);
  });
});

describe("AppShell sidebarVariant", () => {
  it("floats the tree's sidebar", () => {
    renderShell({ sidebarVariant: "floating" });
    expect(sidebar()).toHaveAttribute("data-variant", "floating");
    expect(frame()).not.toHaveClass("md:m-2");
  });

  it("sets the page in an inset frame next to the sidebar", () => {
    renderShell({ sidebarVariant: "inset" });
    expect(sidebar()).toHaveAttribute("data-variant", "inset");
    expect(frame()).toHaveClass(
      "bg-background",
      "md:m-2",
      "md:ml-0",
      "md:rounded-xl",
      "md:shadow-sm",
      "md:overflow-clip",
      "md:peer-data-[state=collapsed]:ml-2",
    );
    // The provider paints the margin around the frame in the sidebar's colour.
    expect(wrapper()).toHaveClass("has-data-[variant=inset]:bg-sidebar");
  });

  it("mirrors the inset frame's margins on the right", () => {
    renderShell({ sidebarVariant: "inset", sidebarSide: "right" });
    expect(frame()).toHaveClass("md:mr-0", "md:peer-data-[state=collapsed]:mr-2");
    expect(frame()).not.toHaveClass("md:ml-0");
  });

  it("is ignored by the rail layout", () => {
    renderShell({ navLayout: "rail", sidebarVariant: "inset" });
    expect(sidebar()).toHaveAttribute("data-variant", "sidebar");
  });
});

describe("AppShell sidebarSide='right'", () => {
  it("puts the tree's sidebar on the right and never collapses it to icons", async () => {
    renderShell({ sidebarSide: "right" });
    expect(wrapper()).toHaveClass("flex-row-reverse");
    expect(sidebar()).toHaveAttribute("data-side", "right");
    expect(tooltipTriggers()).toHaveLength(0);
    await userEvent.click(trigger());
    expect(sidebar()).toHaveAttribute("data-collapsible", "offcanvas");
  });

  it("keeps a right column's border on its left", () => {
    renderShell({ sidebarSide: "right", sidebarCollapse: "none" });
    expect(sidebar()).toHaveClass("md:border-l");
    expect(sidebar()).not.toHaveClass("md:border-r");
  });

  it("reverses the rail layout's body and moves the page list's border", () => {
    renderShell({ navLayout: "rail", sidebarSide: "right" });
    expect(body()).toHaveClass("flex-row-reverse");
    expect(pageList()).toHaveClass("border-l");
    expect(pageList()).not.toHaveClass("border-r");
    // A right rail is never icons: the header toggle shows on a desktop.
    expect(trigger()).not.toHaveClass("md:hidden");
  });

  it("opens the page-list sheet from the right", async () => {
    renderShell({ navLayout: "rail", sidebarSide: "right" });
    await userEvent.click(screen.getByRole("button", { name: "Pages" }));
    const sheet = document.querySelector(
      '[data-slot="app-shell-page-list-sheet"]',
    );
    expect(sheet).toHaveClass("right-0");
  });

  it("opens the phone sheet from the right", async () => {
    mockIsMobile = true;
    renderShell({ sidebarSide: "right" });
    await userEvent.click(trigger());
    expect(await screen.findByRole("dialog")).toHaveClass("right-0");
  });

  it("opens a row's actions menu to the left", async () => {
    renderShell({ sidebarSide: "right" });
    await userEvent.click(
      screen.getByRole("button", { name: "More actions" }),
    );
    const menu = await screen.findByRole("menu");
    await act(async () => {});
    expect(menu).toHaveAttribute("data-side", "left");
  });

  it("opens a left sidebar's actions menu to the right, as before", async () => {
    renderShell();
    await userEvent.click(
      screen.getByRole("button", { name: "More actions" }),
    );
    const menu = await screen.findByRole("menu");
    await act(async () => {});
    expect(menu).toHaveAttribute("data-side", "right");
  });
});
