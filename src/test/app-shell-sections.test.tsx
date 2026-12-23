import React from "react";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import {
  AppShell,
  type AppShellNavGroup,
  type AppShellNavItem,
  type AppShellProps,
} from "../custom/app-shell";
import { breadcrumbTrail } from "../custom/app-shell/breadcrumb-trail";

let mockIsMobile = false;
const mockNavigate = jest.fn();

jest.mock("../custom/app-shell/use-app-shell-navigate", () => ({
  useAppShellNavigate: () => mockNavigate,
}));

jest.mock("next/navigation", () => ({
  usePathname: () => "/hr/employees",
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
    ...rest
  }: React.ComponentProps<"a"> & { onNavigate?: unknown }) => {
    const props = { ...rest };
    // Next's own prop: on an `<a>` React would log it as unknown.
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
  mockIsMobile = false;
  mockNavigate.mockReset();
  document.cookie = "sidebar_state_app-shell=; max-age=0; path=/";
});

/** "Overview" comes after a section on purpose: it is listed first. */
const PAGES: AppShellNavItem[] = [
  {
    id: "employees",
    href: "/hr/employees",
    label: "Employees",
    section: "People",
    actions: [{ id: "new-employee", label: "New", href: "/hr/employees/new" }],
  },
  { id: "payslips", href: "/hr/payslips", label: "Payslips", section: "Payroll" },
  { id: "overview", href: "/hr", label: "Overview" },
  { id: "teams", href: "/hr/teams", label: "Teams", section: "People" },
  {
    id: "people-settings",
    href: "/hr/people-settings",
    label: "Settings",
    section: "People",
  },
  {
    id: "payroll-settings",
    href: "/hr/payroll-settings",
    label: "Settings",
    section: "Payroll",
  },
  {
    id: "taxes",
    label: "Taxes",
    section: "Payroll",
    items: [
      { id: "old-forms", href: "/hr/taxes/old", label: "Old", section: "Archive" },
      { id: "forms", href: "/hr/taxes/forms", label: "Forms" },
    ],
  },
  // Nothing to show: no `href` and no items.
  { id: "secret", label: "Secret", section: "Hidden section" },
];

const navOf = (
  items: AppShellNavItem[],
  module: Partial<AppShellNavItem> = {}
): AppShellNavGroup[] => [
  {
    id: "main",
    label: "Main",
    items: [
      { id: "hr", label: "Human resources", items, ...module },
      { id: "home", href: "/", label: "Home" },
    ],
  },
];

const withoutSections = (items: AppShellNavItem[]): AppShellNavItem[] =>
  items.map((item) => ({
    ...item,
    section: undefined,
    items: item.items && withoutSections(item.items),
  }));

function shell(props: Partial<AppShellProps> = {}) {
  return (
    <AppShell
      nav={navOf(PAGES)}
      navLayout="rail"
      brand={<span>Brand</span>}
      userMenu={<button type="button">User</button>}
      {...props}
    >
      <p>Page body</p>
    </AppShell>
  );
}

const pageList = () =>
  document.querySelector('[data-slot="app-shell-page-list"]') as HTMLElement;
const headings = (root: ParentNode) =>
  [...root.querySelectorAll('[data-slot="app-shell-nav-section"]')].map(
    (section) => section.firstElementChild?.textContent
  );
const linkNames = (root: HTMLElement) =>
  within(root)
    .getAllByRole("link")
    .map((link) => link.getAttribute("aria-label") ?? link.textContent);

/** The page list's filter, set in one go: typing key by key is slow here. */
const filterBy = (value: string) =>
  fireEvent.change(within(pageList()).getByRole("searchbox"), {
    target: { value },
  });

/** The parts of the page list every placement must show. */
function expectSections(root: HTMLElement) {
  expect(headings(root)).toEqual(["People", "Payroll"]);
  expect(linkNames(within(root).getByRole("list", { name: "People" }))).toEqual(
    ["Employees", "New", "Teams", "Settings"]
  );
  const overview = within(root).getByRole("link", { name: "Overview" });
  expect(overview.closest('[data-slot="app-shell-nav-section"]')).toBeNull();
  expect(
    overview.compareDocumentPosition(within(root).getByText("People")) &
      Node.DOCUMENT_POSITION_FOLLOWING
  ).toBeTruthy();
}

describe("AppShell sections: where they show", () => {
  it("lists a module's pages under their headings in the page list", () => {
    render(shell());
    expectSections(pageList());
    expect(
      within(pageList()).getByRole("list", { name: "Human resources" })
    ).toBeInTheDocument();
  });

  it("shows the same in the page list's sheet", async () => {
    render(shell({ pageListFrom: "xl" }));
    await userEvent.click(screen.getByRole("button", { name: "Pages" }));
    expectSections(screen.getByRole("dialog", { name: "Pages" }));
  });

  it("shows the same inside the open module of the tree layout", () => {
    render(shell({ navLayout: "tree" }));
    expectSections(screen.getByRole("navigation", { name: "Main navigation" }));
  });

  it.each(["rail", "tree"] as const)(
    "shows the same in the phone sheet of the %s layout",
    async (navLayout) => {
      mockIsMobile = true;
      render(shell({ navLayout }));
      await userEvent.click(
        screen.getByRole("button", { name: "Toggle Sidebar" })
      );
      expectSections(screen.getByRole("dialog", { name: "Navigation" }));
    }
  );

  it("sets a heading apart from the module's label by weight and a line", () => {
    render(shell());
    const heading = within(pageList()).getByText("People");
    expect(heading).toHaveClass("font-normal", "after:bg-sidebar-border");
    const label = within(pageList()).getByText("Human resources");
    expect(label).toHaveClass("font-medium");
    expect(label.className).not.toContain("after:");
  });

  it("draws no heading for a section with nothing to show", () => {
    render(shell());
    expect(headings(pageList())).toHaveLength(2);
    expect(screen.queryByText("Hidden section")).toBeNull();
  });

  it("draws no heading for a section of only spaces", () => {
    render(
      shell({
        nav: navOf([
          { ...PAGES[0]!, section: "People " },
          { ...PAGES[3]!, section: "People" },
          { ...PAGES[2]!, section: "  " },
        ]),
      })
    );
    expect(headings(pageList())).toEqual(["People"]);
    expect(
      within(pageList())
        .getByRole("link", { name: "Overview" })
        .closest('[data-slot="app-shell-nav-section"]')
    ).toBeNull();
  });

  it("opens and closes a folder inside a section, with sections of its own", async () => {
    render(shell());
    const payroll = within(pageList()).getByRole("list", { name: "Payroll" });
    const toggle = within(payroll).getByRole("button", { name: "Taxes" });
    expect(within(payroll).queryByRole("link", { name: "Forms" })).toBeNull();
    await userEvent.click(toggle);
    expect(
      linkNames(within(payroll).getByRole("list", { name: "Archive" }))
    ).toEqual(["Old"]);
    const links = linkNames(payroll);
    expect(links.indexOf("Forms")).toBeLessThan(links.indexOf("Old"));
    await userEvent.click(toggle);
    expect(within(payroll).queryByRole("list", { name: "Archive" })).toBeNull();
  });

  it("does not make a section the menu item its rows pad themselves by", () => {
    render(shell());
    const section = within(pageList())
      .getByText("People")
      .closest('[data-slot="app-shell-nav-section"]') as HTMLElement;
    expect(section.tagName).toBe("LI");
    expect(
      within(section).getByRole("link", { name: "New" })
    ).toBeInTheDocument();
    expect(section).not.toHaveAttribute("data-sidebar");
    expect(section.className).not.toContain("group/menu-item");
  });

  it.each([true, false])(
    "keeps headings out of the rail (open: %s) and links an entry to the first page shown",
    (defaultOpen) => {
      render(shell({ defaultOpen }));
      const rail = screen.getByRole("navigation", { name: "Main navigation" });
      expect(headings(rail)).toEqual([]);
      expect(
        within(rail).getByRole("link", { name: "Human resources" })
      ).toHaveAttribute("href", "/hr");
    }
  );

  it.each(["rail", "tree"] as const)(
    "draws nothing for a module's own section (%s)",
    (navLayout) => {
      render(
        shell({
          navLayout,
          nav: navOf(withoutSections(PAGES), { section: "Back office" }),
        })
      );
      expect(screen.queryByText("Back office")).toBeNull();
      expect(headings(document)).toEqual([]);
    }
  );
});

describe("AppShell sections: rows keep their element", () => {
  it("keeps an unsectioned row's node and focus while sections come and go", () => {
    const loose = PAGES.filter((item) => !item.section);
    const { rerender } = render(shell({ nav: navOf(loose) }));
    const overview = within(pageList()).getByRole("link", { name: "Overview" });
    act(() => overview.focus());

    rerender(shell());
    expect(headings(pageList())).toEqual(["People", "Payroll"]);
    expect(within(pageList()).getByRole("link", { name: "Overview" })).toBe(
      overview
    );
    expect(overview).toHaveFocus();

    rerender(shell({ nav: navOf(loose) }));
    expect(headings(pageList())).toEqual([]);
    expect(within(pageList()).getByRole("link", { name: "Overview" })).toBe(
      overview
    );
    expect(overview).toHaveFocus();
  });

  it("keeps the node while the filter hides the sections and brings them back", () => {
    render(shell({ navFilter: true }));
    const overview = within(pageList()).getByRole("link", { name: "Overview" });
    filterBy("overv");
    expect(headings(pageList())).toEqual([]);
    expect(within(pageList()).getByRole("link", { name: "Overview" })).toBe(
      overview
    );
    filterBy("");
    expect(headings(pageList())).toEqual(["People", "Payroll"]);
    expect(within(pageList()).getByRole("link", { name: "Overview" })).toBe(
      overview
    );
  });
});

describe("AppShell sections: the filter", () => {
  it("keeps the heading of a match and the module's label", () => {
    render(shell({ navFilter: true }));
    filterBy("teams");
    expect(headings(pageList())).toEqual(["People"]);
    expect(linkNames(pageList())).toEqual(["Teams"]);
    expect(within(pageList()).getByText("Human resources")).toBeInTheDocument();
  });

  it("lists a section's items by its heading", () => {
    render(shell({ navFilter: true }));
    filterBy("people");
    expect(headings(pageList())).toEqual(["People"]);
    expect(linkNames(pageList())).toEqual([
      "Employees",
      "New",
      "Teams",
      "Settings",
    ]);
  });

  it("leaves no heading when nothing matches", () => {
    render(shell({ navFilter: true }));
    expect(headings(pageList())).toEqual(["People", "Payroll"]);
    filterBy("zzzz");
    expect(headings(pageList())).toEqual([]);
    expect(within(pageList()).getByRole("status")).toHaveTextContent(
      "No results."
    );
  });
});

describe("AppShell sections: the command menu", () => {
  const openMenu = () =>
    act(() => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "k",
          code: "KeyK",
          ctrlKey: true,
          bubbles: true,
          cancelable: true,
        })
      );
    });
  const options = () =>
    within(screen.getByRole("dialog"))
      .getAllByRole("option")
      .map((option) => option.textContent);

  it("lists entries in the order shown, with the heading in the path", () => {
    render(shell());
    openMenu();
    expect(options()).toEqual([
      "Human resources / Overview",
      "Human resources / People / Employees",
      "Human resources / People / Employees / New",
      "Human resources / People / Teams",
      "Human resources / People / Settings",
      "Human resources / Payroll / Payslips",
      "Human resources / Payroll / Settings",
      "Human resources / Payroll / Taxes / Forms",
      "Human resources / Payroll / Taxes / Archive / Old",
      "Home",
    ]);
  });

  it("trims the heading in the path, and leaves out one of only spaces", () => {
    render(
      shell({
        nav: navOf([
          { ...PAGES[3]!, section: " People " },
          { ...PAGES[2]!, section: "  " },
        ]),
      })
    );
    openMenu();
    expect(options()).toEqual([
      "Human resources / Overview",
      "Human resources / People / Teams",
      "Home",
    ]);
  });

  it("finds entries by the heading and keeps equal names apart", async () => {
    render(shell());
    openMenu();
    const dialog = screen.getByRole("dialog");
    const search = (value: string) =>
      fireEvent.change(within(dialog).getByRole("combobox"), {
        target: { value },
      });
    search("People Settings");
    await waitFor(() =>
      expect(options()).toEqual(["Human resources / People / Settings"])
    );
    search("Settings");
    await waitFor(() => expect(options()).toHaveLength(2));
    expect(dialog.querySelectorAll('[aria-selected="true"]')).toHaveLength(1);
  });

  it("puts the path and the name in their own boxes, so the path is cut first", async () => {
    render(
      shell({
        nav: [
          {
            id: "main",
            label: "Main",
            items: [
              {
                id: "hr",
                label: "Human resources",
                items: [
                  { id: "teams", href: "/hr/teams", label: "Teams" },
                  PAGES[0]!,
                ],
              },
              { id: "home", href: "/", label: "Home" },
            ],
          },
        ],
        shortcuts: { value: {}, onChange: jest.fn() },
      })
    );
    openMenu();
    const parts = (root: Element) =>
      [
        ...(root.querySelector('[data-slot="app-shell-entry-name"]')
          ?.children ?? []),
      ].map((part) => part.textContent);
    const [folder, sectioned, action, plain] = screen.getAllByRole("option");
    expect(parts(folder!)).toEqual(["Human resources", " / ", "Teams"]);
    expect(parts(sectioned!)).toEqual([
      "Human resources / People",
      " / ",
      "Employees",
    ]);
    expect(parts(action!)).toEqual([
      "Human resources / People / Employees",
      " / ",
      "New",
    ]);
    expect(parts(plain!)).toEqual([]);
    expect(plain).toHaveTextContent("Home");
    // Every part may shrink. Only the separator keeps its spaces as they are:
    // a line break in a label must not make the row taller.
    const line = folder!.querySelector('[data-slot="app-shell-entry-name"]')!;
    expect(line).toHaveClass("flex", "min-w-0");
    expect(line).not.toHaveClass("whitespace-pre");
    const [path, separator, name] = Array.from(line.children);
    expect(path).toHaveClass("shrink-1000000000000", "truncate");
    expect(separator).toHaveClass(
      "shrink-10000000",
      "overflow-hidden",
      "whitespace-pre"
    );
    expect(name).toHaveClass("truncate");
    expect(name!.className).not.toContain("shrink");

    // Each label is isolated, so the labels follow the page's direction
    // whatever their own script is.
    const labels = (root: Element) =>
      [...root.querySelectorAll("bdi")].map((label) => label.textContent);
    expect(labels(folder!)).toEqual(["Human resources", "Teams"]);
    expect(labels(action!)).toEqual([
      "Human resources",
      "People",
      "Employees",
      "New",
    ]);

    // The shortcut bar names the highlighted entry the same way.
    const bar = document.querySelector('[data-slot="app-shell-shortcut-bar"]')!;
    expect(parts(bar)).toEqual(["Human resources", " / ", "Teams"]);
    expect(
      within(bar as HTMLElement).getByRole("button", { name: "Assign shortcut" })
    ).toHaveAccessibleDescription("Human resources / Teams");
  });

  it("ignores a top-level module's own section, for its path and its order", () => {
    render(shell({ nav: navOf([PAGES[0]!], { section: "Back office" }) }));
    openMenu();
    // "Home" has no section, and still comes after the module.
    expect(options()).toEqual([
      "Human resources / People / Employees",
      "Human resources / People / Employees / New",
      "Home",
    ]);
  });

  it("still fires a saved shortcut of a page in a section", () => {
    render(
      shell({
        shortcuts: {
          value: { "item:employees": "ctrl+shift+e" },
          onChange: jest.fn(),
        },
      })
    );
    act(() => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "E",
          code: "KeyE",
          ctrlKey: true,
          shiftKey: true,
          bubbles: true,
          cancelable: true,
        })
      );
    });
    expect(mockNavigate).toHaveBeenCalledWith("/hr/employees");
  });
});

describe("AppShell sections: server and breadcrumb", () => {
  it("has the headings in the server's HTML and hydrates without a mismatch", async () => {
    const container = document.createElement("div");
    container.innerHTML = renderToString(shell());
    document.body.append(container);
    expect(headings(container)).toEqual(["People", "Payroll"]);

    const onRecoverableError = jest.fn();
    const errors = jest.spyOn(console, "error").mockImplementation(() => {});
    let root: ReturnType<typeof hydrateRoot>;
    await act(async () => {
      root = hydrateRoot(container, shell(), { onRecoverableError });
    });
    const logged = errors.mock.calls.length;
    errors.mockRestore();
    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(logged).toBe(0);
    expect(headings(container)).toEqual(["People", "Payroll"]);
    act(() => root.unmount());
    container.remove();
  });

  it("does not change the breadcrumb", () => {
    const trail = (nav: AppShellNavGroup[]) =>
      breadcrumbTrail({ pathname: "/hr/employees", nav }).map(
        (crumb) => crumb.label
      );
    expect(trail(navOf(PAGES))).toEqual(["Human resources", "Employees"]);
    expect(trail(navOf(withoutSections(PAGES)))).toEqual(trail(navOf(PAGES)));
  });
});
