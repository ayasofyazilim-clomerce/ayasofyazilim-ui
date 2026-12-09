import React from "react";
import { renderToString } from "react-dom/server";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  Sidebar,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
} from "../components/sidebar";

/**
 * A collapsed offcanvas sidebar is only moved off-screen, so its controls stay
 * mounted. It has to be `inert`, or Tab walks into controls nobody can see.
 *
 * jsdom (26) does not implement `inert`: `focus()` and Tab still reach a button
 * inside `<div inert>`. These tests therefore check what browsers act on: the
 * attribute is there, and every control in the panel sits under it.
 */

let mockIsMobile = false;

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
});

/** A control a keyboard user could reach, were it not for `inert`. */
const isInert = (element: Element) => element.closest("[inert]") !== null;

function Panel({
  name,
  collapsible,
  withRail = false,
}: {
  name: string;
  collapsible: "offcanvas" | "icon" | "none";
  withRail?: boolean;
}) {
  return (
    <Sidebar name={name} collapsible={collapsible} data-testid={`panel-${name}`}>
      <button type="button">{`${name} option`}</button>
      <a href="#theme">{`${name} link`}</a>
      {withRail && <SidebarRail name={name} label={`Rail ${name}`} />}
    </Sidebar>
  );
}

function Shell({
  defaultOpen = true,
  collapsible = "offcanvas",
  withRail = false,
}: {
  defaultOpen?: boolean | string[];
  collapsible?: "offcanvas" | "icon" | "none";
  withRail?: boolean;
}) {
  return (
    <SidebarProvider defaultOpen={defaultOpen}>
      <Panel name="theme" collapsible={collapsible} withRail={withRail} />
      <SidebarTrigger name="theme" label="Toggle theme" />
    </SidebarProvider>
  );
}

const panel = (name = "theme") => screen.getByTestId(`panel-${name}`);
const trigger = (label = "Toggle theme") =>
  screen.getByRole("button", { name: label });

describe("collapsed offcanvas sidebar on desktop", () => {
  it("is inert, so its controls cannot be focused", () => {
    render(<Shell defaultOpen={false} />);
    const inner = panel().querySelector('[data-slot="sidebar-inner"]');
    expect(inner).toHaveAttribute("inert");
    expect(isInert(within(panel()).getByText("theme option"))).toBe(true);
    expect(isInert(within(panel()).getByText("theme link"))).toBe(true);
  });

  it("is not inert while expanded", () => {
    render(<Shell defaultOpen />);
    expect(document.querySelector("[inert]")).toBeNull();
  });

  it("becomes inert when the trigger collapses it, and not when it reopens", async () => {
    const user = userEvent.setup();
    render(<Shell defaultOpen />);
    const option = within(panel()).getByText("theme option");
    expect(isInert(option)).toBe(false);
    await user.click(trigger());
    expect(isInert(option)).toBe(true);
    await user.click(trigger());
    expect(isInert(option)).toBe(false);
  });

  it("keeps the rail outside the inert part, so a click on it still reopens the sidebar", async () => {
    const user = userEvent.setup();
    render(<Shell defaultOpen={false} withRail />);
    const rail = screen.getByRole("button", { name: "Rail theme" });
    expect(isInert(rail)).toBe(false);
    // The rail stays in the fixed container its absolute position resolves to.
    expect(rail.parentElement).toHaveAttribute("data-slot", "sidebar-container");
    expect(isInert(within(panel()).getByText("theme option"))).toBe(true);
    await user.click(rail);
    expect(document.querySelector("[inert]")).toBeNull();
    expect(trigger()).toHaveAttribute("aria-expanded", "true");
  });

  it("renders inert on the server when it starts collapsed", () => {
    const collapsed = renderToString(<Shell defaultOpen={false} />);
    expect(collapsed).toContain('inert=""');
    expect(collapsed).toContain('aria-expanded="false"');
    const expanded = renderToString(<Shell defaultOpen />);
    expect(expanded).not.toContain("inert");
    expect(expanded).toContain('aria-expanded="true"');
  });
});

describe("sidebars that stay usable when collapsed", () => {
  it("icon mode keeps its icon rail usable", () => {
    render(<Shell defaultOpen={false} collapsible="icon" withRail />);
    expect(panel().closest('[data-slot="sidebar"]')).toHaveAttribute(
      "data-state",
      "collapsed"
    );
    expect(document.querySelector("[inert]")).toBeNull();
  });

  it("a non-collapsible sidebar is never inert", () => {
    render(<Shell defaultOpen={false} collapsible="none" />);
    expect(document.querySelector("[inert]")).toBeNull();
  });

  it("the mobile sheet is not inert (it unmounts when closed)", async () => {
    mockIsMobile = true;
    const user = userEvent.setup();
    render(<Shell defaultOpen={false} />);
    expect(screen.queryByText("theme option")).toBeNull();
    await user.click(trigger());
    const option = await screen.findByText("theme option");
    expect(isInert(option)).toBe(false);
  });
});

describe("SidebarTrigger aria-expanded", () => {
  it("follows a named sidebar and leaves the others alone", async () => {
    const user = userEvent.setup();
    render(
      <SidebarProvider defaultOpen>
        <Panel name="nav" collapsible="offcanvas" />
        <Panel name="theme" collapsible="offcanvas" />
        <SidebarTrigger name="nav" label="Toggle nav" />
        <SidebarTrigger name="theme" label="Toggle theme" />
      </SidebarProvider>
    );
    expect(trigger("Toggle nav")).toHaveAttribute("aria-expanded", "true");
    expect(trigger("Toggle theme")).toHaveAttribute("aria-expanded", "true");

    await user.click(trigger("Toggle theme"));
    expect(trigger("Toggle theme")).toHaveAttribute("aria-expanded", "false");
    expect(trigger("Toggle nav")).toHaveAttribute("aria-expanded", "true");
    expect(isInert(within(panel("theme")).getByText("theme option"))).toBe(
      true
    );
    expect(isInert(within(panel("nav")).getByText("nav option"))).toBe(false);

    await user.click(trigger("Toggle theme"));
    expect(trigger("Toggle theme")).toHaveAttribute("aria-expanded", "true");
  });

  it("starts from the provider's open list", () => {
    render(
      <SidebarProvider defaultOpen={["nav"]}>
        <Panel name="nav" collapsible="offcanvas" />
        <Panel name="theme" collapsible="offcanvas" />
        <SidebarTrigger name="nav" label="Toggle nav" />
        <SidebarTrigger name="theme" label="Toggle theme" />
      </SidebarProvider>
    );
    expect(trigger("Toggle nav")).toHaveAttribute("aria-expanded", "true");
    expect(trigger("Toggle theme")).toHaveAttribute("aria-expanded", "false");
  });

  it("follows the mobile sheet on mobile, not the desktop state", async () => {
    mockIsMobile = true;
    const user = userEvent.setup();
    render(<Shell defaultOpen />);
    expect(trigger()).toHaveAttribute("aria-expanded", "false");
    await user.click(trigger());
    expect(
      screen.getByRole("button", { name: "Toggle theme", hidden: true })
    ).toHaveAttribute("aria-expanded", "true");
  });

  it("keeps a translated label", () => {
    render(
      <SidebarProvider defaultOpen>
        <Panel name="theme" collapsible="offcanvas" />
        <SidebarTrigger name="theme" label="Kenar çubuğunu aç/kapat" />
      </SidebarProvider>
    );
    expect(trigger("Kenar çubuğunu aç/kapat")).toHaveAttribute(
      "aria-expanded",
      "true"
    );
  });
});
