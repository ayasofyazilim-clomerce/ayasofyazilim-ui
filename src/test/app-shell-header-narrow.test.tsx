import React from "react";
import { render, within } from "@testing-library/react";
import { AppShell, type AppShellProps } from "../custom/app-shell";

/**
 * A narrow header (a 375px phone) runs out of room. jsdom does no layout, so
 * these tests pin the classes that decide what gives way: the brand and the
 * breadcrumb first (cut with an ellipsis, the full text still in the DOM),
 * then `headerContent`, then the right-hand group, so an app's control there
 * can cut its own label; the shell's own buttons and `headerStart` keep their
 * size.
 */

jest.mock("../custom/app-shell/use-app-shell-navigate", () => ({
  useAppShellNavigate: () => jest.fn(),
}));

jest.mock("next/navigation", () => ({
  usePathname: () => "/customers/new",
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
}));

// Only what these tests read: the real next/link also takes `onNavigate`.
jest.mock("next/link", () => ({
  __esModule: true,
  default: ({ children, href, className }: React.ComponentProps<"a">) => (
    <a href={href} className={className}>
      {children}
    </a>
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

const PAGE = "A record name too long for a phone's header";

/** The class that makes the header's text give way before anything else. */
const GIVES_WAY_FIRST = "shrink-10000000";
/** The class that makes `headerContent` give way next, before the group. */
const GIVES_WAY_SECOND = "shrink-100";

function renderShell(props: Partial<AppShellProps> = {}) {
  return render(
    <AppShell
      nav={[
        {
          id: "main",
          label: "Main",
          items: [
            { id: "home", href: "/", label: "Home" },
            {
              id: "customers",
              label: "Customers",
              items: [
                { id: "all", href: "/customers", label: "All customers" },
                { id: "new", href: "/customers/new", label: "New customer" },
              ],
            },
          ],
        },
      ]}
      brand={<span className="truncate">Brand</span>}
      userMenu={<button type="button">User</button>}
      headerStart={<button type="button">Scope</button>}
      headerActions={<button type="button">Alerts</button>}
      breadcrumbs={[
        { label: "Customers", href: "/customers" },
        { label: PAGE },
      ]}
      pageTitle={PAGE}
      {...props}
    >
      <p>Page body</p>
    </AppShell>
  );
}

const header = () =>
  document.querySelector('[data-slot="app-shell-header"]') as HTMLElement;
const search = () => within(header()).getByRole("button", { name: "Search…" });
const crumbs = () =>
  within(header()).getByRole("navigation", { name: "Breadcrumb" });

/** The page's crumb: cut with an ellipsis, its full text still there. */
function expectPageCutNotLost() {
  const page = crumbs().querySelector(
    '[data-slot="breadcrumb-page"]'
  ) as HTMLElement;
  expect(page).toHaveClass("block", "truncate");
  expect(page).toHaveTextContent(PAGE);
  const title = within(header()).getByRole("heading", { level: 1 });
  expect(title).toHaveTextContent(PAGE);
  expect(title).toHaveClass("sr-only");
}

describe.each(["tree", "rail"] as const)(
  "AppShell header on a narrow screen (%s layout)",
  (navLayout) => {
    it("lets the right-hand group shrink, after the text", () => {
      renderShell({ navLayout });
      const group = search().parentElement as HTMLElement;
      expect(group.parentElement).toBe(header());
      expect(group).toContainElement(
        within(header()).getByRole("button", { name: "Alerts" })
      );
      expect(group).toHaveClass("ml-auto", "flex", "min-w-0");
      expect(group).not.toHaveClass("shrink-0");
    });

    it("cuts the breadcrumb first, keeping its full text", () => {
      renderShell({ navLayout });
      expect(crumbs()).toHaveClass("min-w-0", GIVES_WAY_FIRST);
      expectPageCutNotLost();
    });

    describe("next to headerContent, from sm", () => {
      const headerContent = <p className="truncate">A long message</p>;
      // In the rail the breadcrumb sits in a slot that shrinks as well.
      const boxes = () =>
        navLayout === "rail" ? [crumbs(), crumbs().parentElement] : [crumbs()];

      it("keeps 56px of the breadcrumb, but not on a phone", () => {
        renderShell({ navLayout, headerContent });
        for (const box of boxes()) {
          expect(box).toHaveClass("min-w-0", "sm:min-w-14", GIVES_WAY_FIRST);
          // A minimum there would push headerContent over the next button.
          expect(box).not.toHaveClass("min-w-14");
        }
      });

      it("keeps a short name that stands alone whole, with no space after", () => {
        renderShell({
          navLayout,
          headerContent,
          breadcrumbs: [{ label: "Home" }],
        });
        for (const box of boxes()) {
          expect(box).toHaveClass("sm:min-w-min");
          expect(box).not.toHaveClass("sm:min-w-14");
        }
      });

      it("cuts the crumbs before the page first, each with its separator", () => {
        renderShell({ navLayout, headerContent });
        const [first, page, ...rest] = within(crumbs()).getAllByRole("listitem");
        expect(rest).toHaveLength(0);
        expect(page).toHaveClass("min-w-0", "sm:shrink-100");
        expect(first).toHaveClass("min-w-0", "shrink-10000000");
        // One item in a clipped line: the link and its separator show or go
        // together.
        expect(first).toHaveClass("h-5", "flex-wrap", "overflow-clip");
        const link = within(crumbs()).getByRole("link", { name: "Customers" });
        expect(first?.children).toHaveLength(1);
        expect(link.parentElement).toBe(first?.firstElementChild);
        const separator = link.nextElementSibling;
        expect(separator).toHaveAttribute("data-slot", "breadcrumb-separator");
        expect(separator).toHaveAttribute("aria-hidden", "true");
        // With the focus the link comes back, and its ring is not clipped.
        expect(first).toHaveClass(
          "has-[a:focus-visible]:flex-nowrap",
          "has-[a:focus-visible]:overflow-visible",
          "has-[a:focus-visible]:shrink"
        );
        expect(link).toHaveAttribute("href", "/customers");
        expectPageCutNotLost();
      });

      it("leaves the breadcrumb as it is without headerContent", () => {
        renderShell({ navLayout });
        for (const box of boxes()) {
          expect(box?.className).not.toMatch(/sm:min-w-/);
        }
        const separator = crumbs().querySelector(
          '[data-slot="breadcrumb-separator"]'
        );
        expect(separator?.parentElement?.tagName).toBe("OL");
      });
    });

    it("gives headerContent its room after the text, before the group", () => {
      renderShell({ navLayout, headerContent: <a href="/customers">Back</a> });
      const slot = within(header()).getByRole("link", { name: "Back" })
        .parentElement as HTMLElement;
      expect(slot.parentElement).toBe(header());
      // A content basis: with flex-1's zero basis, a long breadcrumb left the
      // slot 0px and its content over the next button.
      expect(slot).toHaveClass("flex", "min-w-0", "flex-auto", GIVES_WAY_SECOND);
      expect(slot).not.toHaveClass("flex-1");
      // Clipping would cut its controls' focus rings.
      expect(slot.className).not.toMatch(/overflow-/);
      expect(crumbs()).toHaveClass(GIVES_WAY_FIRST);
      const group = search().parentElement as HTMLElement;
      expect(slot.nextElementSibling).toBe(group);
      expect(group.className).not.toMatch(/(^| )shrink/);
    });

    it("keeps the shell's buttons and headerStart at their size", () => {
      renderShell({ navLayout });
      const trigger = header().querySelector(
        '[data-slot="sidebar-trigger"]'
      ) as HTMLElement;
      // 28px and 32px squares: above the 24px minimum target (WCAG 2.5.8).
      expect(trigger).toHaveClass("shrink-0", "size-7");
      expect(search()).toHaveClass("shrink-0", "h-8");
      const start = header().querySelector(
        '[data-slot="app-shell-header-start"]'
      );
      expect(start).toHaveClass("shrink-0");
      expect(start).not.toHaveClass("min-w-0");
    });
  }
);

describe("AppShell header on a narrow screen (rail layout extras)", () => {
  it("cuts the brand and the breadcrumb's slot first", () => {
    renderShell({ navLayout: "rail" });
    const brand = header().querySelector('[data-slot="app-shell-brand"]');
    expect(brand).toHaveClass("min-w-0", GIVES_WAY_FIRST);
    expect(crumbs().parentElement).toHaveClass(
      "flex",
      "min-w-0",
      GIVES_WAY_FIRST
    );
  });

  it("keeps userMenu in the group that shrinks, after the search button", () => {
    renderShell({ navLayout: "rail" });
    const user = within(header()).getByRole("button", { name: "User" });
    expect(user.parentElement).toBe(search().parentElement);
    expect(search().nextElementSibling).toBe(user);
  });

  it("keeps the page-list button at its size", () => {
    renderShell({ navLayout: "rail", pageListFrom: "lg" });
    const button = header().querySelector(
      '[data-slot="app-shell-page-list-button"]'
    );
    expect(button).toHaveClass("shrink-0", "size-8");
  });
});
