import React from "react";
import { renderToString } from "react-dom/server";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CommandDialog } from "../components/command";
import {
  Sidebar,
  SidebarContent,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
} from "../components/sidebar";
import { mockViewport } from "./helpers/viewport";

let mockIsMobile = false;

jest.mock("../hooks/use-mobile", () => ({
  useIsMobile: () => mockIsMobile,
}));

beforeEach(() => {
  mockIsMobile = false;
});

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({ children, ...props }: React.ComponentProps<"a">) => (
    <a {...props}>{children}</a>
  ),
}));

beforeAll(() => {
  Element.prototype.scrollIntoView = () => {};
  window.ResizeObserver =
    window.ResizeObserver ||
    (class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver);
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

function pressCtrlB(target: Element | Document = document.body) {
  act(() => {
    target.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "b",
        ctrlKey: true,
        bubbles: true,
        cancelable: true,
      })
    );
  });
}

function Shell(props: {
  defaultOpen?: boolean | string[];
  onOpenChange?: (open: string[]) => void;
  collapseBelow?: number;
}) {
  return (
    <SidebarProvider {...props}>
      <Sidebar name="s" collapsible="icon">
        <SidebarRail name="s" />
      </Sidebar>
      <SidebarTrigger name="s" />
      <input aria-label="field" />
    </SidebarProvider>
  );
}

const trigger = () =>
  document.querySelector('[data-slot="sidebar-trigger"]') as HTMLElement;

const state = () =>
  document.querySelector('[data-slot="sidebar"]')?.getAttribute("data-state");

describe("sidebar server render", () => {
  it("renders expanded when defaultOpen", () => {
    const html = renderToString(
      <SidebarProvider defaultOpen>
        <Sidebar name="s" collapsible="icon">
          x
        </Sidebar>
      </SidebarProvider>
    );
    expect(html).toContain('data-state="expanded"');
  });

  it("renders collapsed when defaultOpen is false", () => {
    const html = renderToString(
      <SidebarProvider defaultOpen={false}>
        <Sidebar name="s" collapsible="icon">
          x
        </Sidebar>
      </SidebarProvider>
    );
    expect(html).toContain('data-state="collapsed"');
  });

  it("honours a name list", () => {
    const html = renderToString(
      <SidebarProvider defaultOpen={["other"]}>
        <Sidebar name="s" collapsible="icon">
          x
        </Sidebar>
      </SidebarProvider>
    );
    expect(html).toContain('data-state="collapsed"');
  });
});

describe("sidebar cookie", () => {
  it("writes false then true", async () => {
    const user = userEvent.setup();
    render(<Shell defaultOpen />);
    await user.click(trigger());
    expect(document.cookie).toContain("sidebar_state_s=false");
    await user.click(trigger());
    expect(document.cookie).toContain("sidebar_state_s=true");
  });
});

describe("sidebar Ctrl+B", () => {
  it("does nothing while an input has focus", () => {
    render(<Shell defaultOpen />);
    const input = screen.getByLabelText("field");
    input.focus();
    pressCtrlB(input);
    expect(state()).toBe("expanded");
  });

  it("toggles with focus on the body", () => {
    render(<Shell defaultOpen />);
    (document.activeElement as HTMLElement | null)?.blur();
    pressCtrlB(document.body);
    expect(state()).toBe("collapsed");
  });

  it("leaves a sidebar that cannot collapse alone, and still toggles the others", () => {
    const onOpenChange = jest.fn();
    function Pair({ fixed }: { fixed: boolean }) {
      return (
        <SidebarProvider defaultOpen onOpenChange={onOpenChange}>
          <Sidebar name="fixed" collapsible={fixed ? "none" : "icon"}>
            x
          </Sidebar>
          <Sidebar name="other" collapsible="icon">
            y
          </Sidebar>
        </SidebarProvider>
      );
    }
    const { rerender } = render(<Pair fixed />);
    pressCtrlB(document.body);
    expect(onOpenChange).toHaveBeenLastCalledWith(["fixed"]);
    // Once it can collapse again, the shortcut reaches it.
    rerender(<Pair fixed={false} />);
    pressCtrlB(document.body);
    expect(onOpenChange).toHaveBeenLastCalledWith(["other"]);
  });
});

describe("sidebar onOpenChange", () => {
  it("is called once per toggle with the open names", async () => {
    const user = userEvent.setup();
    const onOpenChange = jest.fn();
    render(<Shell defaultOpen onOpenChange={onOpenChange} />);
    expect(onOpenChange).not.toHaveBeenCalled();
    await user.click(trigger());
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenLastCalledWith([]);
    await user.click(trigger());
    expect(onOpenChange).toHaveBeenCalledTimes(2);
    expect(onOpenChange).toHaveBeenLastCalledWith(["s"]);
  });
});

describe("labels", () => {
  it("SidebarRail uses label", () => {
    render(
      <SidebarProvider>
        <SidebarRail name="s" label="Kenar" />
      </SidebarProvider>
    );
    expect(document.querySelector('[data-slot="sidebar-rail"]')).toHaveAttribute(
      "aria-label",
      "Kenar"
    );
    expect(document.querySelector('[data-slot="sidebar-rail"]')).toHaveAttribute(
      "title",
      "Kenar"
    );
  });

  it("SidebarRail keeps the English default", () => {
    render(
      <SidebarProvider>
        <SidebarRail name="s" />
      </SidebarProvider>
    );
    expect(document.querySelector('[data-slot="sidebar-rail"]')).toHaveAttribute(
      "aria-label",
      "Toggle Sidebar"
    );
  });

  it("CommandDialog forwards closeLabel", () => {
    render(<CommandDialog open closeLabel="Kapat" />);
    expect(screen.getByRole("button", { name: "Kapat" })).toBeInTheDocument();
  });

  it("CommandDialog default close label is Close", () => {
    render(<CommandDialog open />);
    expect(screen.getByRole("button", { name: "Close" })).toBeInTheDocument();
  });
});

describe("SidebarContent", () => {
  it("lets the icon rail scroll, without a scrollbar", () => {
    render(<SidebarContent className="px-1" />);
    const content = document.querySelector('[data-slot="sidebar-content"]');
    expect(content).toHaveClass(
      "overflow-auto",
      "group-data-[collapsible=icon]:overflow-x-hidden",
      "group-data-[collapsible=icon]:[scrollbar-width:none]",
      "group-data-[collapsible=icon]:[&::-webkit-scrollbar]:hidden",
      "px-1"
    );
    expect(content).not.toHaveClass("group-data-[collapsible=icon]:overflow-hidden");
  });
});

describe("sidebar collapseBelow", () => {
  const NARROW = 1000;
  const WIDE = 1400;
  const COLLAPSE_BELOW = 1280;
  let viewport: ReturnType<typeof mockViewport>;

  const wrapper = () =>
    document.querySelector('[data-slot="sidebar-wrapper"]') as HTMLElement;

  beforeEach(() => {
    document.cookie = "sidebar_state_s=; path=/; max-age=0";
    viewport = mockViewport(NARROW);
  });

  afterEach(() => {
    viewport.restore();
  });

  it("renders the saved state on the server, with transitions held back", () => {
    const html = renderToString(
      <Shell defaultOpen collapseBelow={COLLAPSE_BELOW} />
    );
    expect(html).toContain('data-state="expanded"');
    expect(html).toContain('data-sidebar-settling="true"');
  });

  it("collapses in range while defaultOpen says open", () => {
    render(<Shell defaultOpen collapseBelow={COLLAPSE_BELOW} />);
    expect(state()).toBe("collapsed");
    expect(trigger()).toHaveAttribute("aria-expanded", "false");
  });

  it("keeps the saved state on a wide screen", () => {
    viewport.setWidth(WIDE);
    render(<Shell defaultOpen collapseBelow={COLLAPSE_BELOW} />);
    expect(state()).toBe("expanded");
  });

  it("expands on a toggle in range without saving it", async () => {
    const user = userEvent.setup();
    const onOpenChange = jest.fn();
    render(
      <Shell
        defaultOpen
        collapseBelow={COLLAPSE_BELOW}
        onOpenChange={onOpenChange}
      />
    );
    await user.click(trigger());
    expect(state()).toBe("expanded");
    await user.click(trigger());
    expect(state()).toBe("collapsed");
    (document.activeElement as HTMLElement | null)?.blur();
    pressCtrlB(document.body);
    expect(state()).toBe("expanded");
    expect(document.cookie).not.toContain("sidebar_state_s=");
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("brings back the saved state when the screen grows past collapseBelow", async () => {
    const user = userEvent.setup();
    render(<Shell defaultOpen={false} collapseBelow={COLLAPSE_BELOW} />);
    await user.click(trigger());
    expect(state()).toBe("expanded");
    viewport.setWidth(WIDE);
    expect(state()).toBe("collapsed");
    // What was opened on the narrow screen is dropped.
    viewport.setWidth(NARROW);
    expect(state()).toBe("collapsed");
  });

  it("saves toggles again once the screen is wide", async () => {
    const user = userEvent.setup();
    const onOpenChange = jest.fn();
    render(
      <Shell
        defaultOpen
        collapseBelow={COLLAPSE_BELOW}
        onOpenChange={onOpenChange}
      />
    );
    viewport.setWidth(WIDE);
    expect(state()).toBe("expanded");
    await user.click(trigger());
    expect(state()).toBe("collapsed");
    expect(document.cookie).toContain("sidebar_state_s=false");
    expect(onOpenChange).toHaveBeenLastCalledWith([]);
  });

  it("still uses the sheet below the mobile breakpoint", async () => {
    const user = userEvent.setup();
    mockIsMobile = true;
    viewport.setWidth(500);
    render(<Shell defaultOpen collapseBelow={COLLAPSE_BELOW} />);
    expect(state()).toBeUndefined();
    await user.click(trigger());
    expect(screen.getByRole("dialog", { name: "Sidebar" })).toBeInTheDocument();
  });

  it("hydrates a narrow screen to the rail without a transition, then allows them again", async () => {
    const ui = <Shell defaultOpen collapseBelow={COLLAPSE_BELOW} />;
    const container = document.createElement("div");
    container.innerHTML = renderToString(ui);
    document.body.appendChild(container);
    expect(state()).toBe("expanded");

    render(ui, { container, hydrate: true });
    expect(state()).toBe("collapsed");
    expect(wrapper()).toHaveAttribute("data-sidebar-settling", "true");
    expect(wrapper()).toHaveClass(
      "data-[sidebar-settling=true]:[&_[data-slot=sidebar]_*]:transition-none"
    );
    await waitFor(() =>
      expect(wrapper()).not.toHaveAttribute("data-sidebar-settling")
    );
    expect(state()).toBe("collapsed");
  });

  it("adds nothing to the wrapper without collapseBelow", () => {
    render(<Shell defaultOpen />);
    expect(wrapper()).not.toHaveAttribute("data-sidebar-settling");
    expect(wrapper().className).not.toContain("sidebar-settling");
    expect(state()).toBe("expanded");
  });
});
