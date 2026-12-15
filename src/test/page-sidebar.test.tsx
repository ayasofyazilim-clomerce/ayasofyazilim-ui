import React from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SidebarTrigger, useSidebar } from "../components/sidebar";
import { AppShell, type AppShellNavGroup } from "../custom/app-shell";
import {
  PageSidebar,
  type PageSidebarItem,
} from "../custom/app-shell/page-sidebar";

let mockPathname = "/orders/42";
let mockIsMobile = false;

jest.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
}));

jest.mock("../custom/app-shell/use-app-shell-navigate", () => ({
  useAppShellNavigate: () => jest.fn(),
}));

// Like the real next/link, a click is handled in the page: the default
// (a full navigation, which jsdom cannot do) is prevented.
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
  mockPathname = "/orders/42";
  mockIsMobile = false;
});

const ITEMS: PageSidebarItem[] = [
  {
    id: "details",
    label: "Details",
    href: "/orders/42",
    icon: <svg data-testid="icon-details" />,
    dataAttributes: { "data-testid": "details" },
  },
  {
    id: "lines",
    label: "Lines",
    href: "/orders/42/lines",
    dataAttributes: { "data-testid": "lines" },
  },
];

const NAV: AppShellNavGroup[] = [
  {
    id: "main",
    label: "Main",
    items: [{ id: "orders", href: "/orders", label: "Orders" }],
  },
];

const inset = () =>
  document.querySelector('[data-slot="sidebar-inset"]') as HTMLElement;
const contentArea = () =>
  document.querySelector('[data-slot="page-sidebar-content"]') as HTMLElement;

describe("PageSidebar: landmarks and scrolling", () => {
  it("renders no main landmark of its own", () => {
    render(
      <PageSidebar name="order" items={ITEMS}>
        <p>Order body</p>
      </PageSidebar>
    );
    expect(screen.queryByRole("main")).not.toBeInTheDocument();
    expect(screen.getByText("Order body")).toBeInTheDocument();
  });

  it("keeps the app shell's content area the only main, also when nested twice", () => {
    render(
      <AppShell nav={NAV} brand={<span>Brand</span>} userMenu={null}>
        <PageSidebar name="order" items={ITEMS}>
          <PageSidebar
            name="order-section"
            side="right"
            collapsible="offcanvas"
            items={[{ id: "a", label: "Alpha", onSelect: () => {} }]}
          >
            <p>Section body</p>
          </PageSidebar>
        </PageSidebar>
      </AppShell>
    );
    expect(screen.getAllByRole("main")).toHaveLength(1);
    expect(
      within(screen.getByRole("main")).getByText("Section body")
    ).toBeInTheDocument();
  });

  it("clips the inset and keeps it the positioning frame (core-web#1543)", () => {
    render(
      <PageSidebar name="order" items={ITEMS}>
        <p>Order body</p>
      </PageSidebar>
    );
    expect(inset().tagName).toBe("DIV");
    expect(inset()).toHaveClass("relative", "min-w-0", "overflow-clip");
    expect(inset()).not.toHaveClass("overflow-auto");
  });

  it("scrolls in the content area, which is not a positioning frame", () => {
    render(
      <PageSidebar name="order" items={ITEMS}>
        <p>Order body</p>
      </PageSidebar>
    );
    expect(contentArea()).toHaveClass("overflow-auto");
    expect(contentArea()).not.toHaveClass("relative");
    expect(contentArea()).toContainElement(screen.getByText("Order body"));
  });

  it("puts the sidebar on the right with flex-row-reverse", () => {
    const { container } = render(
      <PageSidebar name="order" side="right" items={ITEMS}>
        <p>Order body</p>
      </PageSidebar>
    );
    expect(container.firstElementChild).toHaveClass("flex-row-reverse");
    expect(
      document.querySelector('[data-slot="sidebar"]')
    ).toHaveAttribute("data-side", "right");
  });

  it("paints the sidebar with a theme token, not a fixed colour", () => {
    render(
      <PageSidebar name="order" items={ITEMS}>
        <p>Order body</p>
      </PageSidebar>
    );
    const container = document.querySelector(
      '[data-slot="sidebar-container"]'
    ) as HTMLElement;
    expect(container.className).toContain("[&>div]:bg-background");
    expect(container.className).not.toMatch(/bg-(white|black)/);
  });

  it("passes the class names to their parts", () => {
    const { container } = render(
      <PageSidebar
        name="order"
        items={ITEMS}
        classNames={{
          root: "root-x",
          sidebar: "sidebar-x",
          inset: "inset-x",
          content: "content-x",
        }}
      >
        <p>Order body</p>
      </PageSidebar>
    );
    expect(container.firstElementChild).toHaveClass("root-x");
    expect(
      document.querySelector('[data-slot="sidebar-container"]')
    ).toHaveClass("sidebar-x");
    expect(inset()).toHaveClass("inset-x");
    expect(contentArea()).toHaveClass("content-x");
  });
});

describe("PageSidebar: items", () => {
  it("renders link items with their data attributes and marks the current page", () => {
    render(
      <PageSidebar name="order" items={ITEMS}>
        <p>Order body</p>
      </PageSidebar>
    );
    const details = screen.getByRole("link", { name: "Details" });
    expect(details).toHaveAttribute("href", "/orders/42");
    expect(details).toHaveAttribute("data-testid", "details");
    expect(details).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Lines" })).not.toHaveAttribute(
      "aria-current"
    );
  });

  it("marks the closest item on a sub-path that is not an item", () => {
    mockPathname = "/orders/42/lines/7";
    render(
      <PageSidebar name="order" items={ITEMS}>
        <p>Order body</p>
      </PageSidebar>
    );
    expect(screen.getByRole("link", { name: "Lines" })).toHaveAttribute(
      "aria-current",
      "page"
    );
    expect(screen.getByRole("link", { name: "Details" })).not.toHaveAttribute(
      "aria-current"
    );
  });

  it("lets isActive override the path match", () => {
    render(
      <PageSidebar
        name="order"
        items={ITEMS.map((item) => ({
          ...item,
          isActive: item.id === "lines",
        }))}
      >
        <p>Order body</p>
      </PageSidebar>
    );
    expect(screen.getByRole("link", { name: "Details" })).not.toHaveAttribute(
      "aria-current"
    );
    expect(screen.getByRole("link", { name: "Lines" })).toHaveAttribute(
      "aria-current",
      "page"
    );
  });

  it("renders an item without href as a button that calls onSelect", async () => {
    const onSelect = jest.fn();
    render(
      <PageSidebar
        name="order"
        items={[
          {
            id: "alpha",
            label: "Alpha",
            onSelect,
            isActive: true,
            dataAttributes: { "data-testid": "alpha" },
          },
          { id: "beta", label: "Beta", onSelect: () => {} },
        ]}
      >
        <p>Order body</p>
      </PageSidebar>
    );
    const alpha = screen.getByRole("button", { name: "Alpha" });
    expect(alpha).toHaveAttribute("type", "button");
    expect(alpha).toHaveAttribute("data-testid", "alpha");
    expect(alpha).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("button", { name: "Beta" })).not.toHaveAttribute(
      "aria-current"
    );
    await userEvent.click(alpha);
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it("puts icons inside an aria-hidden wrapper", () => {
    render(
      <PageSidebar name="order" items={ITEMS}>
        <p>Order body</p>
      </PageSidebar>
    );
    expect(screen.getByTestId("icon-details").parentElement).toHaveAttribute(
      "aria-hidden",
      "true"
    );
  });

  it("shows content instead of the items, and the header and footer", () => {
    render(
      <PageSidebar
        name="order"
        items={ITEMS}
        content={<p>Settings panel</p>}
        header={<p>Sidebar header</p>}
        footer={<p>Sidebar footer</p>}
      >
        <p>Order body</p>
      </PageSidebar>
    );
    expect(screen.getByText("Settings panel")).toBeInTheDocument();
    expect(screen.getByText("Sidebar header")).toBeInTheDocument();
    expect(screen.getByText("Sidebar footer")).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Details" })
    ).not.toBeInTheDocument();
  });

  it("keeps a collapsed sidebar collapsed when the page re-renders", async () => {
    // A section kept in the page's state: choosing it re-renders PageSidebar.
    function Page() {
      const [section, setSection] = React.useState("alpha");
      return (
        <PageSidebar
          name="order"
          items={["alpha", "beta"].map((id) => ({
            id,
            label: id === "alpha" ? "Alpha" : "Beta",
            isActive: section === id,
            onSelect: () => setSection(id),
          }))}
        >
          <SidebarTrigger name="order" label="Toggle" />
          <p>Section {section}</p>
        </PageSidebar>
      );
    }
    render(<Page />);
    const state = () =>
      document.querySelector('[data-slot="sidebar"]')?.getAttribute("data-state");
    await userEvent.click(screen.getByRole("button", { name: "Toggle" }));
    expect(state()).toBe("collapsed");
    await userEvent.click(screen.getByRole("button", { name: "Beta" }));
    expect(screen.getByText("Section beta")).toBeInTheDocument();
    expect(state()).toBe("collapsed");
  });

  it("collapses to an icon rail by default, or off canvas when asked", () => {
    const { unmount } = render(
      <PageSidebar name="order" items={ITEMS} defaultOpen={false}>
        <p>Order body</p>
      </PageSidebar>
    );
    expect(document.querySelector('[data-slot="sidebar"]')).toHaveAttribute(
      "data-collapsible",
      "icon"
    );
    unmount();
    render(
      <PageSidebar
        name="order"
        items={ITEMS}
        defaultOpen={false}
        collapsible="offcanvas"
      >
        <p>Order body</p>
      </PageSidebar>
    );
    expect(document.querySelector('[data-slot="sidebar"]')).toHaveAttribute(
      "data-collapsible",
      "offcanvas"
    );
  });

  it("puts style on the provider, e.g. a custom width", () => {
    const { container } = render(
      <PageSidebar
        name="order"
        items={ITEMS}
        style={{ "--sidebar-width": "20rem" } as React.CSSProperties}
      >
        <p>Order body</p>
      </PageSidebar>
    );
    expect(
      (container.firstElementChild as HTMLElement).style.getPropertyValue(
        "--sidebar-width"
      )
    ).toBe("20rem");
  });

  it("starts collapsed when defaultOpen is false", () => {
    render(
      <PageSidebar name="order" items={ITEMS} defaultOpen={false}>
        <p>Order body</p>
      </PageSidebar>
    );
    expect(document.querySelector('[data-slot="sidebar"]')).toHaveAttribute(
      "data-state",
      "collapsed"
    );
  });
});

describe("PageSidebar: the collapse button", () => {
  const sidebar = () =>
    document.querySelector('[data-slot="sidebar"]') as HTMLElement;
  const footer = () =>
    document.querySelector('[data-slot="sidebar-footer"]') as HTMLElement;
  const toggle = () =>
    within(footer()).getByRole("button", { name: "Toggle sections" });
  // The button is on by default for an item menu in which every item has an icon.
  const ICON_ITEMS: PageSidebarItem[] = ITEMS.map((item) => ({
    ...item,
    icon: item.icon ?? <svg data-testid={`icon-${item.id}`} />,
  }));

  it("is in the sidebar's footer from md up, named like the rail", () => {
    render(
      <PageSidebar name="order" items={ICON_ITEMS}>
        <p>Order body</p>
      </PageSidebar>
    );
    expect(sidebar()).toContainElement(toggle());
    expect(toggle()).toHaveClass("hidden", "md:inline-flex");
    expect(toggle()).toHaveAttribute("data-slot", "sidebar-trigger");
  });

  it("collapses and expands the sidebar, and says which it is", async () => {
    render(
      <PageSidebar name="order" items={ICON_ITEMS}>
        <p>Order body</p>
      </PageSidebar>
    );
    expect(sidebar()).toHaveAttribute("data-state", "expanded");
    expect(toggle()).toHaveAttribute("aria-expanded", "true");
    await userEvent.click(toggle());
    expect(sidebar()).toHaveAttribute("data-state", "collapsed");
    expect(toggle()).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(toggle());
    expect(sidebar()).toHaveAttribute("data-state", "expanded");
    expect(toggle()).toHaveAttribute("aria-expanded", "true");
  });

  it("stays in the icon rail, so a collapsed sidebar can be opened again", () => {
    render(
      <PageSidebar name="order" items={ICON_ITEMS} defaultOpen={false}>
        <p>Order body</p>
      </PageSidebar>
    );
    expect(sidebar()).toHaveAttribute("data-state", "collapsed");
    expect(toggle()).toBeInTheDocument();
    expect(toggle()).toHaveClass("group-data-[collapsible=icon]:self-center");
  });

  it("keeps the app's footer above it", () => {
    render(
      <PageSidebar name="order" items={ICON_ITEMS} footer={<p>Order footer</p>}>
        <p>Order body</p>
      </PageSidebar>
    );
    const note = within(footer()).getByText("Order footer");
    expect(
      note.compareDocumentPosition(toggle()) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it("uses the label passed in", () => {
    render(
      <PageSidebar
        name="order"
        items={ICON_ITEMS}
        labels={{ toggleSidebar: "Bölümleri aç/kapat" }}
      >
        <p>Order body</p>
      </PageSidebar>
    );
    expect(
      within(footer()).getByRole("button", { name: "Bölümleri aç/kapat" })
    ).toBeInTheDocument();
  });

  it("is left out by default for content, for no items, and for an item without an icon", () => {
    const { rerender } = render(
      <PageSidebar name="order" content={<p>Settings panel</p>}>
        <p>Order body</p>
      </PageSidebar>
    );
    expect(document.querySelector('[data-slot="sidebar-trigger"]')).toBeNull();
    rerender(
      <PageSidebar name="order">
        <p>Order body</p>
      </PageSidebar>
    );
    expect(document.querySelector('[data-slot="sidebar-trigger"]')).toBeNull();
    // ITEMS has an item without an icon: an empty button in the icon rail.
    rerender(
      <PageSidebar name="order" items={ITEMS}>
        <p>Order body</p>
      </PageSidebar>
    );
    expect(document.querySelector('[data-slot="sidebar-trigger"]')).toBeNull();
  });

  it("is added by toggle, also for content and for items without an icon", () => {
    const { rerender } = render(
      <PageSidebar name="order" items={ITEMS} toggle>
        <p>Order body</p>
      </PageSidebar>
    );
    expect(toggle()).toBeInTheDocument();
    rerender(
      <PageSidebar name="order" content={<p>Settings panel</p>} toggle>
        <p>Order body</p>
      </PageSidebar>
    );
    expect(toggle()).toBeInTheDocument();
  });

  it("is left out with toggle={false}; the rail stays", () => {
    render(
      <PageSidebar name="order" items={ICON_ITEMS} toggle={false}>
        <p>Order body</p>
      </PageSidebar>
    );
    expect(document.querySelector('[data-slot="sidebar-footer"]')).toBeNull();
    expect(document.querySelector('[data-slot="sidebar-trigger"]')).toBeNull();
    expect(
      document.querySelector('[data-slot="sidebar-rail"]')
    ).toBeInTheDocument();
  });

  it.each(["offcanvas", "none"] as const)(
    "is left out with collapsible=%s: off canvas it would slide away with the sidebar",
    (collapsible) => {
      render(
        <PageSidebar name="order" items={ICON_ITEMS} collapsible={collapsible}>
          <p>Order body</p>
        </PageSidebar>
      );
      expect(
        document.querySelector('[data-slot="sidebar-trigger"]')
      ).toBeNull();
    }
  );

  it("shares the sidebar with a SidebarTrigger the page adds", async () => {
    render(
      <PageSidebar name="order" items={ICON_ITEMS}>
        <SidebarTrigger name="order" label="Page toggle" />
        <p>Order body</p>
      </PageSidebar>
    );
    await userEvent.click(screen.getByRole("button", { name: "Page toggle" }));
    expect(sidebar()).toHaveAttribute("data-state", "collapsed");
    expect(toggle()).toHaveAttribute("aria-expanded", "false");
  });
});

describe("PageSidebar: labels and the phone sheet", () => {
  it("uses English defaults for the rail", () => {
    render(
      <PageSidebar name="order" items={ITEMS}>
        <p>Order body</p>
      </PageSidebar>
    );
    expect(
      document.querySelector('[data-slot="sidebar-rail"]')
    ).toHaveAttribute("aria-label", "Toggle sections");
  });

  it("uses the labels passed in", () => {
    render(
      <PageSidebar
        name="order"
        items={ITEMS}
        labels={{ toggleSidebar: "Bölümleri aç/kapat" }}
      >
        <p>Order body</p>
      </PageSidebar>
    );
    expect(
      document.querySelector('[data-slot="sidebar-rail"]')
    ).toHaveAttribute("aria-label", "Bölümleri aç/kapat");
  });

  function OpenButton() {
    const { setOpenMobile } = useSidebar("order");
    return (
      <button type="button" onClick={() => setOpenMobile(true)}>
        Open sections
      </button>
    );
  }

  it("titles the phone sheet and closes it when an item is chosen", async () => {
    mockIsMobile = true;
    render(
      <PageSidebar
        name="order"
        items={ITEMS}
        labels={{ mobileTitle: "Bölümler", mobileDescription: "Sayfa bölümleri" }}
      >
        <OpenButton />
      </PageSidebar>
    );
    await userEvent.click(screen.getByRole("button", { name: "Open sections" }));
    const sheet = screen.getByRole("dialog", { name: "Bölümler" });
    expect(within(sheet).getByText("Sayfa bölümleri")).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole("link", { name: "Lines" }));
    expect(
      screen.queryByRole("dialog", { name: "Bölümler" })
    ).not.toBeInTheDocument();
  });

  it("closes the phone sheet when a button item is chosen", async () => {
    mockIsMobile = true;
    const onSelect = jest.fn();
    render(
      <PageSidebar
        name="order"
        items={[{ id: "alpha", label: "Alpha", onSelect }]}
      >
        <OpenButton />
      </PageSidebar>
    );
    await userEvent.click(screen.getByRole("button", { name: "Open sections" }));
    const sheet = screen.getByRole("dialog", { name: "Sections" });
    await userEvent.click(within(sheet).getByRole("button", { name: "Alpha" }));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(
      screen.queryByRole("dialog", { name: "Sections" })
    ).not.toBeInTheDocument();
  });

  it("titles the phone sheet in English by default", async () => {
    mockIsMobile = true;
    render(
      <PageSidebar name="order" items={ITEMS}>
        <OpenButton />
      </PageSidebar>
    );
    await userEvent.click(screen.getByRole("button", { name: "Open sections" }));
    const sheet = screen.getByRole("dialog", { name: "Sections" });
    expect(within(sheet).getByText("Page sections")).toBeInTheDocument();
  });
});
