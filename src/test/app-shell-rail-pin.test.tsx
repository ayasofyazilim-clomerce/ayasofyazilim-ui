import { readFileSync } from "fs";
import { join } from "path";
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
import { SidebarProvider, SidebarTrigger } from "../components/sidebar";
import {
  AppShell,
  type AppShellNavGroup,
  type AppShellProps,
} from "../custom/app-shell";
import {
  RAIL_PIN_COOKIE,
  parseRailPin,
  railPinCookie,
} from "../custom/app-shell/rail-pin";

/**
 * The rail's peek and pin, with `contentMin`: below the rail's threshold the
 * edge strip and Ctrl/Cmd+B open it over the page, unsaved; the bottom button
 * pins it, saved. The markup without `contentMin` is pinned in
 * `app-shell-rail-baseline.test.tsx`.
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
const originalMatchMedia = window.matchMedia;
const asked: string[] = [];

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
const inRange = (query: string) => query === RAIL_QUERY;
/** Wide: the rail's query is false and the page list's column query is true. */
const wide = (query: string) => query !== RAIL_QUERY;

const PIN_COOKIE = `${RAIL_PIN_COOKIE}=`;

function clearCookies() {
  document.cookie = "sidebar_state_app-shell=; max-age=0; path=/";
  document.cookie = `${RAIL_PIN_COOKIE}=; max-age=0; path=/`;
}

beforeEach(() => {
  mockPathname = "/reports/monthly";
  clearCookies();
  medias.clear();
  asked.length = 0;
  matcher = inRange;
  installMatchMedia();
});

/** Roots a test hydrated by hand: still listening for keys if left mounted. */
const hydrated: ReturnType<typeof hydrateRoot>[] = [];

const originalFocus = HTMLElement.prototype.focus;

afterEach(() => {
  HTMLElement.prototype.focus = originalFocus;
  act(() => hydrated.splice(0).forEach((root) => root.unmount()));
  // Markup a test put in the page by hand.
  document.body.innerHTML = "";
  window.matchMedia = originalMatchMedia;
  jest.restoreAllMocks();
  delete (HTMLElement.prototype as { checkVisibility?: unknown })
    .checkVisibility;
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
        actions: [
          { id: "new-report", label: "New report", href: "/new" },
          { id: "export", label: "Export", onSelect: () => {} },
        ],
        items: [{ id: "monthly", href: "/reports/monthly", label: "Monthly" }],
      },
    ],
  },
];

function shell(props: Partial<AppShellProps> = {}) {
  return (
    <AppShell
      nav={NAV}
      navLayout="rail"
      brand={<span>Brand</span>}
      userMenu={<button type="button">User</button>}
      contentMin={1000}
      {...props}
    >
      <p>Page body</p>
      <button type="button">Page button</button>
      <input aria-label="Outside field" />
    </AppShell>
  );
}

const rail = () =>
  document.querySelector(
    '[data-slot="app-shell-body"] > [data-slot="sidebar"]',
  ) as HTMLElement;
const rootEl = () =>
  document.querySelector('[data-app-shell-layout="rail"]') as HTMLElement;
const state = () => rail().getAttribute("data-state");
const peeking = () => rail().getAttribute("data-peek") === "true";
const bottomToggle = () =>
  document.querySelector(
    '[data-slot="app-shell-rail-toggle"]',
  ) as HTMLButtonElement;
const edge = () =>
  document.querySelector('[data-slot="sidebar-rail"]') as HTMLElement;
const home = () => screen.getByRole("link", { name: "Home" });
const pinCookies = () =>
  document.cookie.split("; ").filter((cookie) => cookie.startsWith(PIN_COOKIE));

/** The writes of the pin's cookie, in order, from the setter. */
function spyOnCookieWrites() {
  const writes: string[] = [];
  const descriptor = Object.getOwnPropertyDescriptor(
    Document.prototype,
    "cookie",
  ) as PropertyDescriptor;
  jest.spyOn(document, "cookie", "set").mockImplementation((value: string) => {
    writes.push(value);
    descriptor.set?.call(document, value);
  });
  jest
    .spyOn(document, "cookie", "get")
    .mockImplementation(() => descriptor.get?.call(document) as string);
  return () => writes.filter((write) => write.startsWith(PIN_COOKIE));
}

function pressCtrlB(target: Element = document.body) {
  act(() => {
    target.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "b",
        ctrlKey: true,
        bubbles: true,
        cancelable: true,
      }),
    );
  });
}

describe("the rail-pin module", () => {
  it("reads only open as a pin", () => {
    expect(parseRailPin("open")).toBe(true);
    for (const value of ["none", "", "OPEN", "true", undefined, null])
      expect(parseRailPin(value as string | undefined)).toBe(false);
  });

  it("writes the cookie the library reads, once a year, for the whole site", () => {
    expect(RAIL_PIN_COOKIE).toBe("sidebar_pin_app-shell");
    expect(railPinCookie(true)).toBe(
      `sidebar_pin_app-shell=open; path=/; max-age=31536000; SameSite=Lax`,
    );
    expect(railPinCookie(false)).toBe(
      `sidebar_pin_app-shell=none; path=/; max-age=31536000; SameSite=Lax`,
    );
  });

  it("can be imported by a server component: no client marker, no imports", () => {
    const source = readFileSync(
      join(__dirname, "../custom/app-shell/rail-pin.ts"),
      "utf8",
    );
    // The directive is a line of its own; the docs may name it.
    expect(source).not.toMatch(/^\s*["']use client["'];?\s*$/m);
    expect(source).not.toMatch(/^\s*import\s/m);
    expect(source).not.toMatch(/\brequire\(/);
  });
});

describe("first paint", () => {
  const COMBINATIONS = [
    { defaultOpen: true, pinned: false },
    { defaultOpen: true, pinned: true },
    { defaultOpen: false, pinned: false },
    { defaultOpen: false, pinned: true },
  ];

  it.each(COMBINATIONS)(
    "renders open=$defaultOpen pinned=$pinned: the rail open when either is, and the markup the CSS needs",
    ({ defaultOpen, pinned }) => {
      const html = renderToString(
        shell({ defaultOpen, defaultRailPinned: pinned }),
      );
      document.body.innerHTML = html;
      expect(rootEl().getAttribute("data-rail-pin")).toBe(
        pinned ? "open" : null,
      );
      expect(rootEl().getAttribute("data-rail-wide")).toBe(
        defaultOpen ? null : "closed",
      );
      expect(rootEl()).toHaveAttribute("data-sidebar-settling", "true");
      // The server does not know the width: a pinned rail is open for it,
      // and the saved wide state is not touched.
      expect(state()).toBe(defaultOpen || pinned ? "expanded" : "collapsed");
      expect(peeking()).toBe(false);
      // The pin's look is in the style, which comes first.
      expect(rootEl().firstElementChild?.tagName).toBe("STYLE");
      expect(rootEl().firstElementChild?.textContent).toContain(
        'data-rail-pin="open"',
      );
    },
  );

  it("reads the cookie's value as a prop, and the wide choice as before", () => {
    document.cookie = railPinCookie(true);
    const html = renderToString(
      shell({
        defaultOpen: false,
        defaultRailPinned: parseRailPin(
          document.cookie
            .split("; ")
            .find((c) => c.startsWith(PIN_COOKIE))
            ?.slice(PIN_COOKIE.length),
        ),
      }),
    );
    expect(html).toContain('data-rail-pin="open"');
    expect(html).toContain('data-rail-wide="closed"');
  });

  it.each([
    {
      name: "in the narrow range",
      match: inRange,
      defaultOpen: false,
      expected: "expanded",
      toggle: "Unpin sidebar",
    },
    {
      name: "above it, with the wide state closed",
      match: wide,
      defaultOpen: false,
      expected: "collapsed",
      toggle: "Expand sidebar",
    },
    {
      name: "above it, with the wide state open",
      match: wide,
      defaultOpen: true,
      expected: "expanded",
      toggle: "Collapse sidebar",
    },
  ])(
    "hydrates a pinned rail $name without a mismatch",
    async ({ match, defaultOpen, expected, toggle }) => {
      matcher = match;
      medias.clear();
      const error = jest.spyOn(console, "error").mockImplementation(() => {});
      const props = { defaultOpen, defaultRailPinned: true };
      const container = document.body.appendChild(
        document.createElement("div"),
      );
      container.innerHTML = renderToString(shell(props));
      await act(async () => {
        hydrated.push(hydrateRoot(container, shell(props)));
      });
      expect(error).not.toHaveBeenCalled();
      expect(state()).toBe(expected);
      expect(rootEl()).toHaveAttribute("data-rail-pin", "open");
      // Two frames after the first measurement the shell stops settling.
      await waitFor(() =>
        expect(rootEl()).not.toHaveAttribute("data-sidebar-settling", "true"),
      );
      expect(state()).toBe(expected);
      // The server named it for the narrow range; the width then decides.
      expect(bottomToggle()).toHaveAccessibleName(toggle);
    },
  );

  it("names the toggle in the server's markup as it will be in the narrow range, for a pinned rail", () => {
    const pinned = renderToString(shell({ defaultRailPinned: true }));
    expect(pinned).toContain('aria-label="Unpin sidebar"');
    expect(pinned).toContain("Unpin sidebar</span>");
    expect(pinned).not.toContain("Collapse sidebar");
    // Not pinned: the saved state's name, as before; its text is not on screen.
    const open = renderToString(shell());
    expect(open).toContain('aria-label="Collapse sidebar"');
    expect(open).not.toContain("Pin sidebar");
    const closed = renderToString(shell({ defaultOpen: false }));
    expect(closed).toContain('aria-label="Expand sidebar"');
  });

  it("only the first render reads defaultRailPinned", () => {
    const { rerender } = render(shell({ defaultRailPinned: false }));
    expect(rootEl().getAttribute("data-rail-pin")).toBeNull();
    rerender(shell({ defaultRailPinned: true }));
    expect(rootEl().getAttribute("data-rail-pin")).toBeNull();
  });

  describe("without contentMin, or without an icon rail", () => {
    it("is the markup it was, whatever the pin props say", () => {
      const plain = renderToString(shell({ contentMin: undefined }));
      const asked = renderToString(
        shell({
          contentMin: undefined,
          defaultRailPinned: true,
          onRailPinChange: () => {},
        }),
      );
      expect(asked).toBe(plain);
      expect(plain).not.toContain("data-rail-pin");
      expect(plain).not.toContain("data-rail-wide");
      expect(plain).not.toContain("data-app-shell-rail=");
      expect(plain).not.toContain("isolate");
    });

    it("has no pin where the rail never folds", () => {
      const html = renderToString(
        shell({ sidebarCollapse: "none", defaultRailPinned: true }),
      );
      expect(html).not.toContain("data-rail-pin");
      expect(html).not.toContain("data-rail-wide");
      expect(html).not.toContain("data-app-shell-rail=");
    });

    it("isolates the page only with contentMin", () => {
      const withMin = renderToString(shell());
      document.body.innerHTML = withMin;
      expect(document.querySelector("main")).toHaveClass("isolate");
      document.body.innerHTML = renderToString(
        shell({ contentMin: undefined }),
      );
      expect(document.querySelector("main")).not.toHaveClass("isolate");
    });
  });
});

describe("the state table", () => {
  it("starts on icons, with the toggle offering the pin", () => {
    render(shell());
    expect(state()).toBe("collapsed");
    expect(peeking()).toBe(false);
    expect(bottomToggle()).toHaveAccessibleName("Pin sidebar");
    expect(bottomToggle()).toHaveTextContent("Pin sidebar");
    expect(bottomToggle()).not.toHaveAttribute("aria-pressed");
    expect(edge()).toBeInTheDocument();
  });

  describe("icons", () => {
    it("peek on the edge strip, unsaved, and on Ctrl+B", async () => {
      const user = userEvent.setup();
      const onOpenChange = jest.fn();
      const onRailPinChange = jest.fn();
      render(shell({ onOpenChange, onRailPinChange }));
      await user.click(edge());
      expect(state()).toBe("expanded");
      expect(peeking()).toBe(true);
      await user.click(edge());
      expect(state()).toBe("collapsed");
      (document.activeElement as HTMLElement | null)?.blur();
      pressCtrlB();
      expect(peeking()).toBe(true);
      pressCtrlB();
      expect(peeking()).toBe(false);
      expect(state()).toBe("collapsed");
      expect(pinCookies()).toEqual([]);
      expect(onRailPinChange).not.toHaveBeenCalled();
      expect(onOpenChange).not.toHaveBeenCalled();
    });

    it("pin on the bottom toggle: saved once, reported, and the page is pushed", async () => {
      const user = userEvent.setup();
      const writes = spyOnCookieWrites();
      const onRailPinChange = jest.fn();
      render(shell({ onRailPinChange }));
      await user.click(bottomToggle());
      expect(state()).toBe("expanded");
      expect(peeking()).toBe(false);
      expect(rootEl()).toHaveAttribute("data-rail-pin", "open");
      expect(writes()).toEqual([railPinCookie(true)]);
      expect(onRailPinChange).toHaveBeenCalledTimes(1);
      expect(onRailPinChange).toHaveBeenLastCalledWith(true);
      expect(bottomToggle()).toHaveAccessibleName("Unpin sidebar");
      expect(bottomToggle()).toHaveTextContent("Unpin sidebar");
    });
  });

  describe("peek", () => {
    async function peek() {
      const user = userEvent.setup();
      const onRailPinChange = jest.fn();
      render(shell({ onRailPinChange }));
      await user.click(edge());
      expect(peeking()).toBe(true);
      return { user, onRailPinChange };
    }

    it("closes on Escape", async () => {
      const { user } = await peek();
      await user.keyboard("{Escape}");
      expect(state()).toBe("collapsed");
      expect(peeking()).toBe(false);
    });

    it("closes on the first Escape with an entry hovered", async () => {
      const { user } = await peek();
      await user.hover(home());
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 50));
      });
      await user.keyboard("{Escape}");
      expect(state()).toBe("collapsed");
    });

    it("closes on the first Escape with an entry focused, and keeps the focus on it", async () => {
      const { user } = await peek();
      act(() => home().focus());
      expect(peeking()).toBe(true);
      await user.keyboard("{Escape}");
      expect(state()).toBe("collapsed");
      expect(home()).toHaveFocus();
    });

    it("lets the entry's menu take the first Escape, then closes", async () => {
      const { user } = await peek();
      const more = screen.getByRole("button", { name: "More actions" });
      await user.click(more);
      const menu = await screen.findByRole("menu");
      expect(menu).toHaveAttribute("data-app-shell-rail-portal");
      expect(peeking()).toBe(true);
      await user.keyboard("{Escape}");
      expect(screen.queryByRole("menu")).toBeNull();
      expect(peeking()).toBe(true);
      await user.keyboard("{Escape}");
      expect(peeking()).toBe(false);
    });

    it("stays open for a press inside the entry's menu, which is outside the rail in the DOM", async () => {
      const { user } = await peek();
      await user.click(screen.getByRole("button", { name: "More actions" }));
      const menu = await screen.findByRole("menu");
      fireEvent.pointerDown(within(menu).getByText("Export"));
      expect(peeking()).toBe(true);
    });

    it("ignores an Escape that someone else handled, and one that composes text", async () => {
      await peek();
      const handled = new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        cancelable: true,
      });
      handled.preventDefault();
      act(() => {
        document.body.dispatchEvent(handled);
      });
      expect(peeking()).toBe(true);
      const composing = new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        cancelable: true,
        isComposing: true,
      });
      act(() => {
        document.body.dispatchEvent(composing);
      });
      expect(peeking()).toBe(true);
    });

    it("closes on a press outside, but not inside", async () => {
      const { user } = await peek();
      // The group's label is in the rail, though the icon look hides it.
      fireEvent.pointerDown(screen.getByText("Main"));
      expect(peeking()).toBe(true);
      await user.click(screen.getByText("Brand"));
      expect(peeking()).toBe(false);
      await user.click(edge());
      expect(peeking()).toBe(true);
      await user.click(screen.getByText("Page body"));
      expect(peeking()).toBe(false);
      expect(state()).toBe("collapsed");
    });

    it("closes when focus goes to the page", async () => {
      await peek();
      act(() => screen.getByLabelText("Outside field").focus());
      expect(peeking()).toBe(false);
    });

    it("closes when the window loses focus, as to an iframe", async () => {
      await peek();
      act(() => {
        window.dispatchEvent(new Event("blur"));
      });
      expect(peeking()).toBe(false);
    });

    it("closes on a link", async () => {
      const { user } = await peek();
      await user.click(home());
      expect(peeking()).toBe(false);
      expect(state()).toBe("collapsed");
    });

    it("closes when the pathname changes under it", async () => {
      const user = userEvent.setup();
      const { rerender } = render(shell());
      await user.click(edge());
      expect(peeking()).toBe(true);
      mockPathname = "/other";
      rerender(shell());
      expect(peeking()).toBe(false);
    });

    it("moves focus to the rail's button when Escape hides the focused element", async () => {
      Object.defineProperty(HTMLElement.prototype, "checkVisibility", {
        configurable: true,
        value(this: HTMLElement) {
          return !this.matches('[data-sidebar="menu-action"]');
        },
      });
      const { user } = await peek();
      const more = screen.getByRole("button", { name: "More actions" });
      act(() => more.focus());
      await user.keyboard("{Escape}");
      expect(peeking()).toBe(false);
      expect(bottomToggle()).toHaveFocus();
    });

    it("takes focus into the rail when the shortcut opens it, and gives it back on Escape", async () => {
      const user = userEvent.setup();
      render(shell());
      const pageButton = screen.getByRole("button", { name: "Page button" });
      act(() => pageButton.focus());
      act(() => {
        pageButton.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "b",
            ctrlKey: true,
            bubbles: true,
            cancelable: true,
          }),
        );
      });
      expect(peeking()).toBe(true);
      // The current entry, so Tab reaches the rest of the rail.
      const current = document.querySelector(
        '[data-slot="app-shell-rail"] [data-sidebar="menu-button"][data-active="true"]',
      );
      expect(current).not.toBeNull();
      expect(current).toHaveFocus();
      await user.keyboard("{Escape}");
      expect(peeking()).toBe(false);
      expect(pageButton).toHaveFocus();
    });

    it("leaves focus where the edge strip put it, and where a press outside moves it", async () => {
      const { user } = await peek();
      expect(edge()).toHaveFocus();
      await user.click(screen.getByRole("button", { name: "Page button" }));
      expect(peeking()).toBe(false);
      expect(screen.getByRole("button", { name: "Page button" })).toHaveFocus();
    });

    it("pins from the toggle, and unpinning lands on icons, never on a peek", async () => {
      const { user, onRailPinChange } = await peek();
      await user.click(bottomToggle());
      expect(state()).toBe("expanded");
      expect(peeking()).toBe(false);
      expect(rootEl()).toHaveAttribute("data-rail-pin", "open");
      expect(onRailPinChange).toHaveBeenCalledTimes(1);
      expect(onRailPinChange).toHaveBeenLastCalledWith(true);
      await user.click(bottomToggle());
      expect(state()).toBe("collapsed");
      expect(peeking()).toBe(false);
      expect(rootEl().getAttribute("data-rail-pin")).toBeNull();
      expect(onRailPinChange).toHaveBeenLastCalledWith(false);
    });

    it("shows the pin's name in the toggle while peeking", async () => {
      await peek();
      expect(bottomToggle()).toHaveAccessibleName("Pin sidebar");
      expect(bottomToggle()).toHaveTextContent("Pin sidebar");
    });

    it("is dropped when the window leaves the range, and stays dropped coming back", async () => {
      await peek();
      setMatcher(wide);
      expect(peeking()).toBe(false);
      setMatcher(inRange);
      expect(state()).toBe("collapsed");
      expect(peeking()).toBe(false);
    });
  });

  describe("pinned", () => {
    async function pinned() {
      const user = userEvent.setup();
      const onRailPinChange = jest.fn();
      const writes = spyOnCookieWrites();
      render(shell({ defaultRailPinned: true, onRailPinChange }));
      expect(state()).toBe("expanded");
      return { user, onRailPinChange, writes };
    }

    it("is open, and the toggle offers to unpin", async () => {
      await pinned();
      expect(peeking()).toBe(false);
      expect(bottomToggle()).toHaveAccessibleName("Unpin sidebar");
    });

    it("stays on a link, Escape, a press outside and focus outside", async () => {
      const { user, writes } = await pinned();
      await user.click(home());
      expect(state()).toBe("expanded");
      await user.keyboard("{Escape}");
      await user.click(screen.getByText("Page body"));
      act(() => screen.getByLabelText("Outside field").focus());
      act(() => {
        window.dispatchEvent(new Event("blur"));
      });
      expect(state()).toBe("expanded");
      expect(rootEl()).toHaveAttribute("data-rail-pin", "open");
      expect(writes()).toEqual([]);
    });

    it("unpins on the toggle, the edge strip and Ctrl+B, to icons, saved", async () => {
      for (const gesture of ["toggle", "edge", "shortcut"] as const) {
        document.body.innerHTML = "";
        clearCookies();
        medias.clear();
        const user = userEvent.setup();
        const writes = spyOnCookieWrites();
        const onRailPinChange = jest.fn();
        const view = render(
          shell({ defaultRailPinned: true, onRailPinChange }),
        );
        expect(state()).toBe("expanded");
        if (gesture === "toggle") await user.click(bottomToggle());
        else if (gesture === "edge") await user.click(edge());
        else {
          (document.activeElement as HTMLElement | null)?.blur();
          pressCtrlB();
        }
        expect(state()).toBe("collapsed");
        expect(peeking()).toBe(false);
        expect(rootEl().getAttribute("data-rail-pin")).toBeNull();
        expect(writes()).toEqual([railPinCookie(false)]);
        expect(onRailPinChange).toHaveBeenCalledTimes(1);
        expect(onRailPinChange).toHaveBeenLastCalledWith(false);
        view.unmount();
        jest.restoreAllMocks();
      }
    });

    it("pressing the shortcut twice ends in a peek, not a pin", async () => {
      await pinned();
      (document.activeElement as HTMLElement | null)?.blur();
      pressCtrlB();
      expect(state()).toBe("collapsed");
      pressCtrlB();
      expect(peeking()).toBe(true);
      expect(rootEl().getAttribute("data-rail-pin")).toBeNull();
    });

    it("is ignored on a wide screen, and returns when the screen is narrow again", async () => {
      await pinned();
      setMatcher(wide);
      // The wide state is the default, open: unchanged by the pin.
      expect(state()).toBe("expanded");
      document.body.innerHTML = "";
      medias.clear();
      matcher = wide;
      render(shell({ defaultOpen: false, defaultRailPinned: true }));
      expect(state()).toBe("collapsed");
      setMatcher(inRange);
      expect(state()).toBe("expanded");
    });
  });

  describe("on a wide screen", () => {
    beforeEach(() => {
      matcher = wide;
    });

    it("keeps the collapse and expand buttons and the saved wide state, and writes no pin", async () => {
      const user = userEvent.setup();
      const writes = spyOnCookieWrites();
      const onRailPinChange = jest.fn();
      render(shell({ onRailPinChange }));
      expect(state()).toBe("expanded");
      expect(bottomToggle()).toHaveAccessibleName("Collapse sidebar");
      expect(bottomToggle()).toHaveTextContent("Collapse sidebar");
      await user.click(bottomToggle());
      expect(state()).toBe("collapsed");
      expect(bottomToggle()).toHaveAccessibleName("Expand sidebar");
      expect(document.cookie).toContain("sidebar_state_app-shell=false");
      expect(writes()).toEqual([]);
      expect(onRailPinChange).not.toHaveBeenCalled();
      expect(peeking()).toBe(false);
    });
  });

  describe("labels", () => {
    it("takes the pin's names from labels", async () => {
      const user = userEvent.setup();
      render(
        shell({ labels: { pinRail: "Sabitle", unpinRail: "Serbest bırak" } }),
      );
      expect(bottomToggle()).toHaveAccessibleName("Sabitle");
      expect(bottomToggle()).toHaveTextContent("Sabitle");
      await user.click(bottomToggle());
      expect(bottomToggle()).toHaveAccessibleName("Serbest bırak");
      expect(bottomToggle()).toHaveTextContent("Serbest bırak");
    });
  });
});

describe("without contentMin", () => {
  it("is the toggle it was: collapse and expand in the narrow range, no peek", async () => {
    const user = userEvent.setup();
    const writes = spyOnCookieWrites();
    render(shell({ contentMin: undefined }));
    expect(bottomToggle()).toHaveAccessibleName(/sidebar/i);
    expect(bottomToggle()).not.toHaveAccessibleName("Pin sidebar");
    await user.click(bottomToggle());
    expect(peeking()).toBe(false);
    expect(writes()).toEqual([]);
  });
});

/**
 * The icon rail hides an entry's actions. jsdom has no layout, so a stand-in for
 * `checkVisibility` says so from the rail's own state, and `focus()` does what a
 * browser's does on an element that is not displayed: nothing.
 */
function hideActionsWhenCollapsed() {
  const hidden = (element: HTMLElement) =>
    element.matches('[data-sidebar="menu-action"]') &&
    element.closest('[data-slot="sidebar"]')?.getAttribute("data-state") ===
      "collapsed";
  Object.defineProperty(HTMLElement.prototype, "checkVisibility", {
    configurable: true,
    value(this: HTMLElement) {
      return !hidden(this);
    },
  });
  HTMLElement.prototype.focus = function focus(
    this: HTMLElement,
    options?: FocusOptions,
  ) {
    if (hidden(this)) return;
    originalFocus.call(this, options);
  };
}

const pageButton = () => screen.getByRole("button", { name: "Page button" });
const moreActions = () => screen.getByRole("button", { name: "More actions" });

describe("focus when the rail closes", () => {
  beforeEach(hideActionsWhenCollapsed);

  it("goes back to the page after a peek the shortcut opened, whatever in the rail had focus", async () => {
    render(shell());
    act(() => pageButton().focus());
    pressCtrlB(pageButton());
    expect(peeking()).toBe(true);
    // Tab to an entry's actions: the icon rail hides them.
    act(() => moreActions().focus());
    pressCtrlB(moreActions());
    expect(peeking()).toBe(false);
    expect(pageButton()).toHaveFocus();
  });

  it("goes back without scrolling the page to it, which may have scrolled meanwhile", async () => {
    const user = userEvent.setup();
    render(shell());
    act(() => pageButton().focus());
    pressCtrlB(pageButton());
    expect(peeking()).toBe(true);
    // jsdom does not scroll, so what the browser is asked for is checked.
    const focus = jest.spyOn(pageButton(), "focus");
    await user.keyboard("{Escape}");
    expect(peeking()).toBe(false);
    expect(pageButton()).toHaveFocus();
    expect(focus).toHaveBeenCalledTimes(1);
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
  });

  it("goes back to the page when focus is still on the entry the shortcut chose", () => {
    render(shell());
    act(() => pageButton().focus());
    pressCtrlB(pageButton());
    expect(
      document.querySelector(
        '[data-sidebar="menu-button"][data-active="true"]',
      ),
    ).toHaveFocus();
    pressCtrlB(document.activeElement as HTMLElement);
    expect(peeking()).toBe(false);
    expect(pageButton()).toHaveFocus();
  });

  it("goes to the rail's button when a pin is undone with focus on what the fold hides", () => {
    render(shell({ defaultRailPinned: true }));
    act(() => moreActions().focus());
    expect(state()).toBe("expanded");
    pressCtrlB(moreActions());
    expect(state()).toBe("collapsed");
    expect(rootEl().getAttribute("data-rail-pin")).toBeNull();
    expect(bottomToggle()).toHaveFocus();
  });

  it("goes to the rail's button when an action is chosen in a peek", async () => {
    const user = userEvent.setup();
    const onSelect = jest.fn();
    render(
      shell({
        nav: [
          {
            ...NAV[0]!,
            items: [
              NAV[0]!.items[0]!,
              {
                ...NAV[0]!.items[1]!,
                actions: [
                  { id: "a", label: "New report", href: "/new" },
                  { id: "export", label: "Export", onSelect },
                ],
              },
            ],
          },
        ],
      }),
    );
    await user.click(edge());
    await user.click(moreActions());
    await user.click(await screen.findByRole("menuitem", { name: "Export" }));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(peeking()).toBe(false);
    await waitFor(() => expect(bottomToggle()).toHaveFocus());
  });

  it("leaves focus where an action's dialog took it", async () => {
    const user = userEvent.setup();
    render(
      shell({
        nav: [
          {
            ...NAV[0]!,
            items: [
              NAV[0]!.items[0]!,
              {
                ...NAV[0]!.items[1]!,
                actions: [
                  { id: "a", label: "New report", href: "/new" },
                  {
                    id: "open",
                    label: "Open a dialog",
                    // A dialog that opens as the menu closes takes focus.
                    onSelect: () =>
                      setTimeout(
                        () => screen.getByLabelText("Outside field").focus(),
                        0,
                      ),
                  },
                ],
              },
            ],
          },
        ],
      }),
    );
    await user.click(edge());
    await user.click(moreActions());
    await user.click(
      await screen.findByRole("menuitem", { name: "Open a dialog" }),
    );
    expect(peeking()).toBe(false);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(screen.getByLabelText("Outside field")).toHaveFocus();
  });

  it("leaves focus on the link that was followed, and does not go back to the page", async () => {
    const user = userEvent.setup();
    render(shell());
    act(() => pageButton().focus());
    pressCtrlB(pageButton());
    expect(peeking()).toBe(true);
    act(() => home().focus());
    await user.keyboard("{Enter}");
    expect(peeking()).toBe(false);
    expect(home()).toHaveFocus();
  });

  it("leaves focus alone after a press outside, whatever the browser does to focus next", () => {
    render(shell());
    act(() => pageButton().focus());
    pressCtrlB(pageButton());
    expect(peeking()).toBe(true);
    act(() => {
      fireEvent.pointerDown(screen.getByText("Page body"));
      // Pressing something that cannot take focus blurs what had it: after the
      // peek was told to close, before it has rendered.
      (document.activeElement as HTMLElement).blur();
    });
    expect(peeking()).toBe(false);
    expect(document.body).toHaveFocus();
  });

  it("does not take focus when a pin is undone from the page", () => {
    render(shell({ defaultRailPinned: true }));
    act(() => pageButton().focus());
    pressCtrlB(pageButton());
    expect(state()).toBe("collapsed");
    expect(pageButton()).toHaveFocus();
  });
});

describe("focus when the rail closes: the rest", () => {
  beforeEach(hideActionsWhenCollapsed);

  const navWithMenu = (onSelect: () => void): AppShellNavGroup[] => [
    {
      ...NAV[0]!,
      items: [
        NAV[0]!.items[0]!,
        {
          ...NAV[0]!.items[1]!,
          actions: [
            { id: "a", label: "New report", href: "/new" },
            { id: "export", label: "Export", onSelect },
          ],
        },
      ],
    },
  ];

  it("goes back to the page when the edge strip closes a peek the shortcut opened", async () => {
    const user = userEvent.setup();
    render(shell());
    act(() => pageButton().focus());
    pressCtrlB(pageButton());
    expect(peeking()).toBe(true);
    await user.click(edge());
    expect(peeking()).toBe(false);
    expect(pageButton()).toHaveFocus();
  });

  it("goes to the rail's button, not the page, after an action chosen with the keyboard in a peek the shortcut opened", async () => {
    const user = userEvent.setup();
    const onSelect = jest.fn();
    render(shell({ nav: navWithMenu(onSelect) }));
    act(() => pageButton().focus());
    pressCtrlB(pageButton());
    act(() => moreActions().focus());
    await user.keyboard("{Enter}");
    await user.keyboard("{ArrowDown}{Enter}");
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(peeking()).toBe(false);
    await waitFor(() => expect(bottomToggle()).toHaveFocus());
  });

  it("does not pull focus into the rail when a pin is undone with nothing focused", () => {
    render(shell({ defaultRailPinned: true }));
    expect(document.body).toHaveFocus();
    pressCtrlB();
    expect(state()).toBe("collapsed");
    expect(document.body).toHaveFocus();
  });

  it("does not move focus when the window leaves the narrow range", async () => {
    const user = userEvent.setup();
    render(shell({ defaultOpen: false }));
    await user.click(edge());
    act(() => moreActions().focus());
    expect(moreActions()).toHaveFocus();
    setMatcher(wide);
    expect(peeking()).toBe(false);
    expect(bottomToggle()).not.toHaveFocus();
  });

  it("forgets where a peek found focus once it is pinned", async () => {
    const user = userEvent.setup();
    render(shell());
    act(() => pageButton().focus());
    pressCtrlB(pageButton());
    await user.click(bottomToggle());
    expect(state()).toBe("expanded");
    expect(peeking()).toBe(false);
    act(() => moreActions().focus());
    pressCtrlB(moreActions());
    expect(state()).toBe("collapsed");
    expect(bottomToggle()).toHaveFocus();
  });

  it("goes to the rail's button when the element to go back to cannot take focus any more", () => {
    render(shell());
    const button = pageButton() as HTMLButtonElement;
    act(() => button.focus());
    pressCtrlB(button);
    button.disabled = true;
    act(() => moreActions().focus());
    pressCtrlB(moreActions());
    expect(peeking()).toBe(false);
    expect(bottomToggle()).toHaveFocus();
  });

  it("goes to the rail's button when the window loses focus with focus on an entry's actions", async () => {
    const user = userEvent.setup();
    render(shell());
    await user.click(edge());
    act(() => moreActions().focus());
    act(() => {
      window.dispatchEvent(new Event("blur"));
    });
    expect(peeking()).toBe(false);
    expect(bottomToggle()).toHaveFocus();
  });

  it("leaves focus alone when it had already left the rail as the window lost it (a press in a frame)", async () => {
    const user = userEvent.setup();
    render(shell());
    await user.click(edge());
    act(() => (document.activeElement as HTMLElement).blur());
    act(() => {
      window.dispatchEvent(new Event("blur"));
    });
    expect(peeking()).toBe(false);
    expect(document.body).toHaveFocus();
  });
});

describe("what counts as the rail's own", () => {
  it("includes the shell's own SidebarTrigger, which toggles the peek instead of reopening it", async () => {
    const user = userEvent.setup();
    render(
      shell({
        headerActions: (
          <SidebarTrigger name="app-shell" label="Header toggle" />
        ),
      }),
    );
    await user.click(edge());
    expect(peeking()).toBe(true);
    const trigger = screen.getByRole("button", { name: "Header toggle" });
    await user.click(trigger);
    expect(peeking()).toBe(false);
    await user.click(trigger);
    expect(peeking()).toBe(true);
  });

  it("does not include a PageSidebar's trigger, whose provider is its own", async () => {
    const user = userEvent.setup();
    render(
      <AppShell
        nav={NAV}
        navLayout="rail"
        brand={<span>Brand</span>}
        userMenu={<button type="button">User</button>}
        contentMin={1000}
      >
        <SidebarProvider>
          <SidebarTrigger name="other" label="Other toggle" />
        </SidebarProvider>
      </AppShell>,
    );
    await user.click(edge());
    expect(peeking()).toBe(true);
    fireEvent.pointerDown(screen.getByRole("button", { name: "Other toggle" }));
    expect(peeking()).toBe(false);
  });

  it("reads presses and focus before the page can stop them", async () => {
    const user = userEvent.setup();
    render(shell());
    const stop = (event: Event) => event.stopPropagation();
    const button = pageButton();
    button.addEventListener("pointerdown", stop);
    button.addEventListener("focusin", stop);
    await user.click(edge());
    expect(peeking()).toBe(true);
    fireEvent.pointerDown(button);
    expect(peeking()).toBe(false);
    await user.click(edge());
    expect(peeking()).toBe(true);
    act(() => button.focus());
    expect(peeking()).toBe(false);
  });
});

describe("the page list beside a pinned rail", () => {
  const CLOSED_RAIL_SUM =
    "(width >= 48rem) and (width >= calc(1000px + 17.375rem))";
  const OPEN_RAIL_SUM =
    "(width >= 48rem) and (width >= calc(1000px + 26.625rem))";

  it("folds at the icon rail's sum, and at the open rail's sum once pinned", async () => {
    const user = userEvent.setup();
    render(shell());
    expect(asked).toContain(CLOSED_RAIL_SUM);
    expect(asked).not.toContain(OPEN_RAIL_SUM);
    asked.length = 0;
    await user.click(bottomToggle());
    expect(asked).toContain(OPEN_RAIL_SUM);
    asked.length = 0;
    await user.click(bottomToggle());
    expect(asked).toContain(CLOSED_RAIL_SUM);
  });

  it("starts at the open rail's sum when the pin is saved", () => {
    render(shell({ defaultRailPinned: true }));
    expect(asked).toContain(OPEN_RAIL_SUM);
    expect(asked).not.toContain(CLOSED_RAIL_SUM);
  });
});

describe("the rail's menus", () => {
  it("are marked as the rail's own only where the rail can peek", async () => {
    const user = userEvent.setup();
    const { unmount } = render(shell({ contentMin: undefined }));
    await user.click(moreActions());
    expect(await screen.findByRole("menu")).not.toHaveAttribute(
      "data-app-shell-rail-portal",
    );
    unmount();
    render(shell());
    await user.click(moreActions());
    expect(await screen.findByRole("menu")).toHaveAttribute(
      "data-app-shell-rail-portal",
    );
  });
});
