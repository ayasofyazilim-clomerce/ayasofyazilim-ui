import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  AppShell,
  type AppShellNavGroup,
  type AppShellProps,
} from "../custom/app-shell";

const mockNavigate = jest.fn();

jest.mock("../custom/app-shell/use-app-shell-navigate", () => ({
  useAppShellNavigate: () => mockNavigate,
}));

jest.mock("next/navigation", () => ({
  usePathname: () => "/dashboard",
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
}));

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({
    children,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    onNavigate,
    ...props
  }: React.ComponentProps<"a"> & { onNavigate?: unknown }) => (
    <a {...props}>{children}</a>
  ),
}));

jest.mock("../hooks/use-mobile", () => ({
  useIsMobile: () => false,
}));

const originalMatchMedia = window.matchMedia;

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
    onchange: null,
  })) as unknown as typeof window.matchMedia;
});

afterAll(() => {
  window.matchMedia = originalMatchMedia;
});

beforeEach(() => {
  mockNavigate.mockReset();
});

/** `count` links "Order 1", "Order 2" …, with ids `o1`, `o2` …. */
function orders(count: number): AppShellNavGroup["items"] {
  return Array.from({ length: count }, (_, index) => ({
    id: `o${index + 1}`,
    href: `/orders/${index + 1}`,
    label: `Order ${index + 1}`,
  }));
}

function nav(count: number): AppShellNavGroup[] {
  return [{ id: "sales", label: "Sales", items: orders(count) }];
}

/** A group with one link, named and addressed by `label`. */
function single(id: string, label: string): AppShellNavGroup {
  return {
    id,
    label: `Group ${id}`,
    items: [{ id: label, href: `/${label}`, label }],
  };
}

function shell(props: Partial<AppShellProps> & Pick<AppShellProps, "nav">) {
  return (
    <AppShell brand="Acme" userMenu="Me" {...props}>
      <p>Page</p>
    </AppShell>
  );
}

function openMenu() {
  fireEvent.keyDown(document, { key: "k", ctrlKey: true });
}

const input = () => document.querySelector<HTMLInputElement>("[cmdk-input]")!;

const rows = () =>
  Array.from(document.querySelectorAll<HTMLElement>("[cmdk-item]"));

const names = () => rows().map((row) => row.textContent);

const selected = () =>
  rows().filter((row) => row.getAttribute("aria-selected") === "true");

const headings = () =>
  Array.from(document.querySelectorAll("[cmdk-group-heading]")).map(
    (heading) => heading.textContent
  );

const more = () =>
  document.querySelector('[data-slot="app-shell-command-more"]');

function search(text: string) {
  fireEvent.change(input(), { target: { value: text } });
}

function press(key: string) {
  fireEvent.keyDown(input(), { key });
}

function expectFirstSelected() {
  expect(selected()).toEqual([rows()[0]]);
}

describe("the ⌘K menu with a large nav", () => {
  it("draws the first 50 entries and says how many there are", () => {
    render(shell({ nav: nav(1569) }));
    openMenu();

    expect(rows()).toHaveLength(50);
    expect(names()[0]).toBe("Order 1");
    expect(names()[49]).toBe("Order 50");
    expect(more()).toHaveAttribute("role", "status");
    expect(more()).toHaveTextContent(
      "Showing 50 of 1,569. Type to narrow the list."
    );
    expect(screen.getByRole("listbox")).not.toContainElement(
      more() as HTMLElement
    );
  });

  it("takes the line's text from the labels", () => {
    render(
      shell({
        nav: nav(51),
        labels: { commandMore: (shown, total) => `${shown} / ${total}` },
      })
    );
    openMenu();

    expect(more()).toHaveTextContent("50 / 51");
  });

  it("has no line when the nav fits, and an empty one once the matches do", () => {
    const { unmount } = render(shell({ nav: nav(50) }));
    openMenu();
    expect(rows()).toHaveLength(50);
    expect(more()).toBeNull();
    unmount();

    render(shell({ nav: nav(120) }));
    openMenu();
    search("order 119");
    expect(names()).toContain("Order 119");
    expect(more()).toBeEmptyDOMElement();
  });

  it("finds an entry below the first 50", () => {
    render(shell({ nav: nav(120) }));
    openMenu();
    search("order 117");

    expect(names()[0]).toBe("Order 117");
    expectFirstSelected();
  });

  it("selects the first row after every key, also when the old one still matches", async () => {
    const user = userEvent.setup();
    render(shell({ nav: nav(120) }));
    openMenu();

    for (const key of "order 11") {
      // Move away from the first row, so keeping the old selection shows.
      press("ArrowDown");
      await user.type(input(), key);
      expectFirstSelected();
    }
  });

  it("opens the typed entry on an Enter right after the last key", () => {
    render(shell({ nav: nav(120) }));
    openMenu();
    search("order 9");
    search("order 98");
    press("Enter");

    expect(mockNavigate).toHaveBeenCalledWith("/orders/98");
  });

  it("recovers from a search without matches", () => {
    render(shell({ nav: nav(120) }));
    openMenu();
    search("zzzz");

    expect(rows()).toHaveLength(0);
    expect(headings()).toEqual([]);
    expect(screen.getByText("No results.")).toBeInTheDocument();
    expect(more()).toBeEmptyDOMElement();

    search("");
    expect(rows()).toHaveLength(50);
    expect(screen.queryByText("No results.")).not.toBeInTheDocument();
    expectFirstSelected();
  });

  it("ends at the last drawn row", () => {
    render(shell({ nav: nav(120) }));
    openMenu();
    press("End");

    expect(selected()).toEqual([rows()[49]]);
  });

  it("lists every command before typing, after the 50 entries", () => {
    const commands = Array.from({ length: 60 }, (_, index) => ({
      id: `c${index}`,
      label: `Command ${index}`,
      group: "Tools",
      onSelect: jest.fn(),
    }));
    render(shell({ nav: nav(120), commands }));
    openMenu();

    expect(rows()).toHaveLength(110);
    expect(headings()).toEqual(["Sales", "Tools"]);
    expect(more()).toHaveTextContent("Showing 50 of 120.");
  });

  it("keeps a matching command that 50 better entries would push out", () => {
    render(
      shell({
        nav: nav(120),
        commands: [
          {
            id: "export",
            label: "Export every older record",
            group: "Tools",
            onSelect: jest.fn(),
          },
        ],
      })
    );
    openMenu();
    search("order");

    expect(rows()).toHaveLength(51);
    expect(names()[50]).toBe("Export every older record");
    expect(more()).toHaveTextContent("Showing 50 of 120.");
  });

  it("keeps the nav's group order and sorts inside each group", () => {
    const groups: AppShellNavGroup[] = [
      {
        id: "a",
        label: "Alpha",
        items: [
          { id: "far", href: "/far", label: "Tools and alerts" },
          { id: "near", href: "/near", label: "Totals" },
        ],
      },
      {
        id: "b",
        label: "Beta",
        items: [
          { id: "old", href: "/old", label: "Old", keywords: ["  totals "] },
        ],
      },
      {
        id: "c",
        label: "Gamma",
        items: [{ id: "other", href: "/other", label: "Nothing here" }],
      },
    ];
    render(shell({ nav: groups }));
    openMenu();
    search("totals");

    expect(headings()).toEqual(["Alpha", "Beta"]);
    expect(names()).toEqual(["Totals", "Tools and alerts", "Old"]);
    expectFirstSelected();
  });

  it("assigns a shortcut to an entry only a search shows", () => {
    const onChange = jest.fn();
    render(shell({ nav: nav(120), shortcuts: { value: {}, onChange } }));
    openMenu();
    search("order 117");
    fireEvent.click(screen.getByRole("button", { name: "Assign shortcut" }));
    fireEvent.keyDown(window, {
      key: "y",
      code: "KeyY",
      ctrlKey: true,
      shiftKey: true,
    });

    expect(onChange).toHaveBeenCalledWith({ "item:o117": "ctrl+shift+y" });
  });

  it("names the highlighted entry in the bar when its label ends with a space", () => {
    const groups: AppShellNavGroup[] = [
      {
        id: "a",
        label: "Alpha",
        items: [{ id: "spaced", href: "/spaced", label: "Spaced " }],
      },
    ];
    render(shell({ nav: groups, shortcuts: { value: {}, onChange: jest.fn() } }));
    openMenu();

    expect(
      screen.getByRole("button", { name: "Assign shortcut" })
    ).toBeInTheDocument();
  });

  it("keeps the highlight when the app passes a new nav array", () => {
    const { rerender } = render(shell({ nav: nav(120) }));
    openMenu();
    press("ArrowDown");
    press("ArrowDown");
    expect(selected()).toEqual([rows()[2]]);

    rerender(shell({ nav: nav(120) }));

    expect(selected()).toEqual([rows()[2]]);
  });

  it("shows and opens the matches when two groups share an id", () => {
    render(
      shell({
        nav: [single("a", "Alpha"), single("b", "Bravo"), single("a", "Charlie")],
      })
    );
    openMenu();
    search("charlie");
    expect(names()).toEqual(["Charlie"]);

    search("");
    expect(names()).toEqual(["Alpha", "Bravo", "Charlie"]);

    search("charlie");
    press("Enter");
    expect(mockNavigate).toHaveBeenCalledWith("/Charlie");
  });

  it("keeps the highlight when the app puts a group in front", () => {
    const groups = [single("a", "Alpha"), single("b", "Bravo")];
    const { rerender } = render(shell({ nav: groups }));
    openMenu();
    press("ArrowDown");
    expect(selected()).toEqual([rows()[1]]);

    rerender(shell({ nav: [single("c", "Charlie"), ...groups] }));

    expect(selected().map((row) => row.textContent)).toEqual(["Bravo"]);
  });

  // cmdk trims a row's value and keywords before it scores them, but not the
  // typed text, so "totals " asks for something after the word.
  it("matches a value without the space at its end", () => {
    render(shell({ nav: [single("a", "Totals ")] }));
    openMenu();
    search("totals ");

    expect(rows()).toHaveLength(0);
  });

  it("matches a keyword without the space at its end", () => {
    const groups: AppShellNavGroup[] = [
      {
        id: "a",
        label: "Alpha",
        items: [
          { id: "old", href: "/old", label: "Old", keywords: ["totals "] },
        ],
      },
    ];
    render(shell({ nav: groups }));
    openMenu();
    search("totals ");

    expect(rows()).toHaveLength(0);
  });

  it("keeps a space at the end of the search", () => {
    render(
      shell({ nav: [single("a", "Totals"), single("b", "Totals report")] })
    );
    openMenu();
    search("totals ");

    expect(names()).toEqual(["Totals report"]);
  });

  it("starts empty when it is opened again", async () => {
    render(shell({ nav: nav(120) }));
    openMenu();
    search("order 7");
    await act(async () => {
      press("Escape");
    });
    expect(input()).toBeNull();

    openMenu();
    expect(input()).toHaveValue("");
    expect(rows()).toHaveLength(50);
  });
});
