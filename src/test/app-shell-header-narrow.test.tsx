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
const GIVES_WAY_FIRST = "shrink-1000000000000";
/** The class that makes `headerContent` give way next, before the group. */
const GIVES_WAY_SECOND = "shrink-10000000";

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
      // What shares the header's row: in the rail, the breadcrumb's slot.
      const box = () =>
        (navLayout === "rail" ? crumbs().parentElement : crumbs()) as HTMLElement;
      const items = () => within(crumbs()).getAllByRole("listitem");

      it.each([
        ["a trail", [{ label: "Customers", href: "/customers" }, { label: PAGE }]],
        ["a name of 8 characters", [{ label: "Invoices" }]],
        ["a name of 9 characters", [{ label: "Customers" }]],
        ["a name still on its way", [{ label: "Customer", pending: true }]],
      ])("asks for 56px, or all of a shorter breadcrumb: %s", (_, breadcrumbs) => {
        renderShell({ navLayout, headerContent, breadcrumbs });
        expect(box().parentElement).toBe(header());
        // max-w-max: no empty space after a short name.
        expect(box()).toHaveClass("sm:basis-14", "sm:max-w-max");
        // It takes free room before headerContent does ...
        expect(box()).toHaveClass("sm:grow-10000000");
        // ... and gives way after it, but before the right-hand group. A
        // minimum would make the page scroll next to an open sidebar.
        expect(box()).toHaveClass("min-w-0", "sm:shrink-1000");
        expect(box().className).not.toMatch(/min-w-(?!0)/);
        // On a phone the breadcrumb still goes first.
        expect(box()).toHaveClass(GIVES_WAY_FIRST);
      });

      it("lets a name still on its way shrink with the breadcrumb", () => {
        renderShell({
          navLayout,
          headerContent,
          breadcrumbs: [{ label: "Customer", pending: true }],
        });
        expect(
          crumbs().querySelector('[data-slot="breadcrumb-pending"]')
        ).toHaveClass("w-24", "min-w-0");
      });

      it("cuts the crumb farthest from the page first, the page last", () => {
        const labels = "ABCDEFGHI".split("");
        renderShell({
          navLayout,
          headerContent,
          breadcrumbs: labels.map((label) => ({ label, href: `/${label}` })),
        });
        const crumbItems = items();
        expect(crumbItems).toHaveLength(labels.length);
        const page = crumbItems.pop() as HTMLElement;
        expect(page).toHaveClass("min-w-0", "sm:shrink-100");
        const factors = crumbItems.map((item) => {
          expect(item).toHaveClass("min-w-0", "shrink-(--crumb-shrink)");
          return Number(item.style.getPropertyValue("--crumb-shrink"));
        });
        // The seven nearest go one after the other. Farther ones share the
        // largest factor, which has to fit a 32-bit float.
        expect(factors[7]).toBe(1e7);
        for (let i = 2; i < factors.length; i++) {
          expect((factors[i - 1] ?? 0) / (factors[i] ?? 1)).toBeCloseTo(1e4, 3);
        }
        expect(factors[0]).toBe(factors[1]);
        expect(factors[0]).toBeLessThan(1e32);
      });

      it("keeps a very short second crumb of eight while the first one shows", () => {
        const labels = [
          "Regions and branches",
          "EU",
          "Billing",
          "Settings",
          "North",
          "Users and groups",
          "Roles",
          "Permissions",
        ];
        renderShell({
          navLayout,
          headerContent,
          breadcrumbs: labels.map((label) => ({ label, href: `/${label}` })),
        });
        const [first = 0, second = 1] = items().map((item) =>
          Number(item.style.getPropertyValue("--crumb-shrink"))
        );
        // At a hundred times the next one's factor, "EU" was gone while the
        // farthest crumb still showed.
        expect(first / second).toBeCloseTo(1e4, 3);
      });

      it("shows a crumb and its separator together or not at all", () => {
        renderShell({ navLayout, headerContent });
        const [first] = items();
        const list = first?.parentElement;
        // The separator's box holds the space around it.
        expect(list).toHaveClass("sm:gap-0");
        const link = within(crumbs()).getByRole("link", { name: "Customers" });
        const content = link.parentElement;
        expect(first?.children).toHaveLength(1);
        expect(content).toBe(first?.firstElementChild);
        const separator = link.nextElementSibling;
        expect(separator).toHaveAttribute("data-slot", "breadcrumb-separator");
        expect(separator).toHaveAttribute("aria-hidden", "true");
        expect(separator).toHaveClass("w-8.5", "min-w-8", "shrink-10000000");
        expect(separator?.querySelectorAll("svg")).toHaveLength(1);
        // One line is clipped to its height. Without its basis the content
        // would wrap out of it as soon as it is cut, without its maximum it
        // would push the separator away from the name, and without the empty
        // item before it, it would never wrap.
        expect(first).toHaveClass(
          "h-[1lh]",
          "flex-wrap",
          "overflow-clip",
          "before:h-[1lh]"
        );
        expect(content).toHaveClass("basis-13", "grow", "max-w-max", "min-w-0");
      });

      it("shows one separator between two crumbs, none on a phone", () => {
        renderShell({
          navLayout,
          headerContent,
          breadcrumbs: [
            { label: "Customers", href: "/customers" },
            { label: "Region" },
            { label: PAGE },
          ],
        });
        const [first, second, page] = items();
        expect(items()).toHaveLength(3);
        const separators = crumbs().querySelectorAll(
          '[data-slot="breadcrumb-separator"]'
        );
        expect(separators).toHaveLength(2);
        expect(first).toContainElement(separators[0] as HTMLElement);
        expect(second).toContainElement(separators[1] as HTMLElement);
        // The crumbs before the page show from the same width as without
        // headerContent, and their separators, inside them, with them.
        const from = navLayout === "rail" ? "lg:inline-flex" : "sm:inline-flex";
        for (const item of [first, second]) {
          expect(item).toHaveClass("hidden", from);
          expect(item).not.toHaveClass("inline-flex");
        }
        expect(page).toHaveClass("inline-flex");
        expect(page).not.toHaveClass("hidden");
      });

      it("brings a crumb's link back while it has the keyboard focus", () => {
        renderShell({ navLayout, headerContent });
        const [first] = items();
        // On the one line, its focus ring not clipped, before the page's name.
        expect(first).toHaveClass(
          "has-[a:focus-visible]:flex-nowrap",
          "has-[a:focus-visible]:overflow-visible",
          "has-[a:focus-visible]:shrink"
        );
        // Where that is too narrow for both, the separator goes, not the link.
        expect(
          first?.querySelector('[data-slot="breadcrumb-separator"]')
        ).toHaveClass("group-has-[a:focus-visible]/crumb:min-w-0");
        expect(
          within(crumbs()).getByRole("link", { name: "Customers" })
        ).toHaveAttribute("href", "/customers");
        expectPageCutNotLost();
      });

      it("leaves the breadcrumb as it is without headerContent", () => {
        renderShell({ navLayout });
        expect(box().className).not.toMatch(/sm:/);
        for (const item of items()) expect(item).not.toHaveAttribute("style");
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
  it("cuts headerContent before the brand from lg, so a logo keeps its room", () => {
    const brand = () =>
      header().querySelector('[data-slot="app-shell-brand"]') as HTMLElement;
    const { unmount } = renderShell({
      navLayout: "rail",
      headerContent: <p className="truncate">A long message</p>,
    });
    // Between headerContent (1e7) and the page's last 56px (1000). Not from
    // sm: there the page's name would lose its room to the brand.
    expect(brand()).toHaveClass(GIVES_WAY_FIRST, "lg:shrink-10000");
    expect(brand().className).not.toMatch(/(sm|md):shrink/);
    unmount();

    renderShell({ navLayout: "rail" });
    expect(brand().className).not.toMatch(/lg:/);
  });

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
