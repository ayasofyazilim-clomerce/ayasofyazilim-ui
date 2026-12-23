import React from "react";
import { renderToString } from "react-dom/server";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  Sidebar,
  SidebarContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from "../components/sidebar";
import { mockViewport } from "./helpers/viewport";

/**
 * `narrowOpen`: what opening a sidebar means while the screen is narrow.
 * `"push"` is what it always meant; the other two change the markup, the
 * state and the toggle only where they are asked for.
 */

jest.mock("../hooks/use-mobile", () => ({
  useIsMobile: () => false,
}));

beforeAll(() => {
  window.ResizeObserver =
    window.ResizeObserver ||
    (class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver);
});

const NARROW = 1000;
const WIDE = 1400;
const COLLAPSE_BELOW = 1280;

type Mode = "push" | "peek" | "pinned";

function Shell({
  narrowOpen,
  defaultOpen = true,
  onNarrowToggle,
  onOpenChange,
}: {
  narrowOpen?: Mode;
  defaultOpen?: boolean;
  onNarrowToggle?: (name: string) => void;
  onOpenChange?: (open: string[]) => void;
}) {
  return (
    <SidebarProvider
      defaultOpen={defaultOpen}
      collapseBelow={COLLAPSE_BELOW}
      narrowOpen={narrowOpen}
      onNarrowToggle={onNarrowToggle}
      onOpenChange={onOpenChange}
    >
      <Sidebar name="s" collapsible="icon">
        <SidebarContent>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton name="s" tooltip="Home">
                Home
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarContent>
        <SidebarRail name="s" />
      </Sidebar>
      <SidebarTrigger name="s" />
      <Probe />
    </SidebarProvider>
  );
}

/** What `useSidebar` reports, as text. */
function Probe() {
  const { open, peek, isNarrow } = useSidebar("s");
  return <output data-testid="probe">{`${open}/${peek}/${isNarrow}`}</output>;
}

const probe = () => screen.getByTestId("probe").textContent;
const root = () =>
  document.querySelector('[data-slot="sidebar"]') as HTMLElement;
const gap = () =>
  document.querySelector('[data-slot="sidebar-gap"]') as HTMLElement;
const container = () =>
  document.querySelector('[data-slot="sidebar-container"]') as HTMLElement;
const trigger = () =>
  document.querySelector('[data-slot="sidebar-trigger"]') as HTMLElement;
const edge = () =>
  document.querySelector('[data-slot="sidebar-rail"]') as HTMLElement;

function pressCtrlB() {
  act(() => {
    document.body.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "b",
        ctrlKey: true,
        bubbles: true,
        cancelable: true,
      }),
    );
  });
}

describe("narrowOpen", () => {
  let viewport: ReturnType<typeof mockViewport>;

  beforeEach(() => {
    document.cookie = "sidebar_state_s=; path=/; max-age=0";
    viewport = mockViewport(NARROW);
  });

  afterEach(() => {
    viewport.restore();
  });

  describe('"push", the default', () => {
    it("changes nothing in the markup", () => {
      const without = renderToString(<Shell />);
      const push = renderToString(<Shell narrowOpen="push" />);
      expect(push).toBe(without);
      expect(without).not.toContain("peek");
    });

    it("opens in the page's flow, unsaved, and a toggle flips it", async () => {
      const user = userEvent.setup();
      const onOpenChange = jest.fn();
      render(<Shell onOpenChange={onOpenChange} />);
      expect(probe()).toBe("false/false/true");
      await user.click(trigger());
      expect(probe()).toBe("true/false/true");
      expect(root()).not.toHaveAttribute("data-peek");
      expect(gap().className).not.toContain("peek");
      expect(onOpenChange).not.toHaveBeenCalled();
    });
  });

  describe('"peek"', () => {
    it("has the class and the attribute only where it peeks", async () => {
      const user = userEvent.setup();
      render(<Shell narrowOpen="peek" />);
      // The class waits on the attribute: nothing changes while it is closed.
      expect(gap().className).toContain(
        "group-data-[peek=true]:w-(--sidebar-width-icon)",
      );
      expect(container().className).toContain(
        "group-data-[peek=true]:shadow-xl",
      );
      expect(root()).not.toHaveAttribute("data-peek");
      await user.click(trigger());
      expect(probe()).toBe("true/true/true");
      expect(root()).toHaveAttribute("data-peek", "true");
      expect(root()).toHaveAttribute("data-state", "expanded");
      await user.click(trigger());
      expect(probe()).toBe("false/false/true");
      expect(root()).not.toHaveAttribute("data-peek");
    });

    it("is not a peek on a wide screen, where the saved state shows", () => {
      viewport.setWidth(WIDE);
      render(<Shell narrowOpen="peek" />);
      expect(probe()).toBe("true/false/false");
      expect(root()).not.toHaveAttribute("data-peek");
    });

    it("is dropped when the screen grows past collapseBelow", async () => {
      const user = userEvent.setup();
      render(<Shell narrowOpen="peek" defaultOpen={false} />);
      await user.click(trigger());
      expect(probe()).toBe("true/true/true");
      viewport.setWidth(WIDE);
      expect(probe()).toBe("false/false/false");
      viewport.setWidth(NARROW);
      expect(probe()).toBe("false/false/true");
    });

    it("renders as the saved state on the server, as before", () => {
      const html = renderToString(
        <Shell narrowOpen="peek" defaultOpen={false} />,
      );
      expect(html).toContain('data-state="collapsed"');
      expect(html).not.toContain('data-peek="true"');
    });

    it("opens no tooltip while it is open over the page, and the toggle still flips", async () => {
      const user = userEvent.setup();
      render(<Shell narrowOpen="peek" />);
      const home = screen.getByRole("button", { name: "Home" });
      // Icons: the name shows.
      await user.hover(home);
      await waitFor(() =>
        expect(screen.getByRole("tooltip")).toBeInTheDocument(),
      );
      await user.unhover(home);
      await user.click(trigger());
      expect(probe()).toBe("true/true/true");
      // Peeking: a tooltip would be mounted, invisible, and take an Escape.
      await user.hover(home);
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 50));
      });
      expect(screen.queryByRole("tooltip")).toBeNull();
      expect(
        document.querySelector('[data-slot="tooltip-content"]'),
      ).toBeNull();
    });

    it("drops a tooltip that is still closing when it peeks, and keeps the entry and its focus", async () => {
      // jsdom has no animations: give the tooltip the one its classes name, so
      // that it stays mounted while it closes.
      const real = window.getComputedStyle.bind(window);
      const styles = jest
        .spyOn(window, "getComputedStyle")
        .mockImplementation((element, pseudo) => {
          const style = real(element, pseudo);
          if (!element.matches('[data-slot="tooltip-content"]')) return style;
          return new Proxy(style, {
            get(target, key) {
              if (key === "animationName") {
                return element.getAttribute("data-state") === "closed"
                  ? "exit"
                  : "enter";
              }
              const value = Reflect.get(target, key, target) as unknown;
              return typeof value === "function" ? value.bind(target) : value;
            },
          });
        });
      const content = () =>
        document.querySelector('[data-slot="tooltip-content"]');
      const user = userEvent.setup();
      render(<Shell narrowOpen="peek" />);
      const home = screen.getByRole("button", { name: "Home" });
      act(() => home.focus());
      expect(content()).not.toBeNull();
      await user.keyboard("{Escape}");
      expect(content()).toHaveAttribute("data-state", "closed");

      pressCtrlB();

      expect(probe()).toBe("true/true/true");
      // Left mounted, it would be hidden and take every Escape.
      expect(content()).toBeNull();
      expect(screen.getByRole("button", { name: "Home" })).toBe(home);
      expect(home).toHaveFocus();
      pressCtrlB();
      expect(probe()).toBe("false/false/true");
      expect(screen.getByRole("button", { name: "Home" })).toBe(home);
      expect(home).toHaveFocus();
      styles.mockRestore();
    });

    it("keeps the mounted, hidden tooltip of an expanded sidebar that does not peek", async () => {
      const user = userEvent.setup();
      render(<Shell narrowOpen="push" />);
      await user.click(trigger());
      const home = screen.getByRole("button", { name: "Home" });
      await user.hover(home);
      await waitFor(() =>
        expect(
          document.querySelector('[data-slot="tooltip-content"]'),
        ).not.toBeNull(),
      );
    });
  });

  describe('"pinned"', () => {
    it("is open in the narrow range whatever the saved state is", () => {
      render(<Shell narrowOpen="pinned" defaultOpen={false} />);
      expect(probe()).toBe("true/false/true");
      expect(root()).toHaveAttribute("data-state", "expanded");
      expect(root()).not.toHaveAttribute("data-peek");
    });

    it("leaves a wide screen to the saved state", () => {
      viewport.setWidth(WIDE);
      render(<Shell narrowOpen="pinned" defaultOpen={false} />);
      expect(probe()).toBe("false/false/false");
      expect(root()).toHaveAttribute("data-state", "collapsed");
    });

    it("renders open on the server, where the width is not known", () => {
      const open = renderToString(
        <Shell narrowOpen="pinned" defaultOpen={false} />,
      );
      expect(open).toContain('data-state="expanded"');
      const peek = renderToString(
        <Shell narrowOpen="peek" defaultOpen={false} />,
      );
      expect(peek).toContain('data-state="collapsed"');
      const push = renderToString(<Shell defaultOpen={false} />);
      expect(push).toContain('data-state="collapsed"');
    });

    it("reports a toggle gesture instead of changing, for the trigger, the edge and the shortcut", async () => {
      const user = userEvent.setup();
      const onNarrowToggle = jest.fn();
      const onOpenChange = jest.fn();
      render(
        <Shell
          narrowOpen="pinned"
          onNarrowToggle={onNarrowToggle}
          onOpenChange={onOpenChange}
        />,
      );
      await user.click(trigger());
      expect(onNarrowToggle).toHaveBeenCalledTimes(1);
      expect(onNarrowToggle).toHaveBeenLastCalledWith("s");
      await user.click(edge());
      expect(onNarrowToggle).toHaveBeenCalledTimes(2);
      (document.activeElement as HTMLElement | null)?.blur();
      pressCtrlB();
      expect(onNarrowToggle).toHaveBeenCalledTimes(3);
      expect(probe()).toBe("true/false/true");
      expect(onOpenChange).not.toHaveBeenCalled();
    });

    it("does not report on a wide screen, where a toggle saves as before", async () => {
      const user = userEvent.setup();
      viewport.setWidth(WIDE);
      const onNarrowToggle = jest.fn();
      const onOpenChange = jest.fn();
      render(
        <Shell
          narrowOpen="pinned"
          onNarrowToggle={onNarrowToggle}
          onOpenChange={onOpenChange}
        />,
      );
      await user.click(trigger());
      expect(onNarrowToggle).not.toHaveBeenCalled();
      expect(probe()).toBe("false/false/false");
      expect(onOpenChange).toHaveBeenCalledWith([]);
    });

    it("has nothing to report when the mode is not pinned", async () => {
      const user = userEvent.setup();
      const onNarrowToggle = jest.fn();
      render(<Shell narrowOpen="peek" onNarrowToggle={onNarrowToggle} />);
      await user.click(trigger());
      expect(onNarrowToggle).not.toHaveBeenCalled();
    });

    it("keeps it open through a close request, and the request is what a peek would have", async () => {
      // `setOpen(false)` is how a link folds a peek; on a pinned sidebar it
      // clears the unsaved state and shows nothing.
      function Closer() {
        const { setOpen } = useSidebar("s");
        return (
          <button type="button" onClick={() => setOpen(false)}>
            close
          </button>
        );
      }
      const user = userEvent.setup();
      render(
        <SidebarProvider collapseBelow={COLLAPSE_BELOW} narrowOpen="pinned">
          <Sidebar name="s" collapsible="icon">
            <SidebarContent />
          </Sidebar>
          <Closer />
          <Probe />
        </SidebarProvider>,
      );
      await user.click(screen.getByRole("button", { name: "close" }));
      expect(probe()).toBe("true/false/true");
    });
  });
});
