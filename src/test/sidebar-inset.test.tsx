import React from "react";
import { render, screen, within } from "@testing-library/react";
import {
  Sidebar,
  SidebarInset,
  SidebarProvider,
} from "../components/sidebar";

/**
 * `SidebarInset` is a `<main>` landmark. A page has one, so a sidebar nested in
 * another sidebar's inset renders its own inset through `asChild`.
 */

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

function Nested({ asChild }: { asChild: boolean }) {
  return (
    <SidebarProvider defaultOpen={["outer", "section"]}>
      <Sidebar name="outer" collapsible="icon">
        <a href="#outer">Outer menu</a>
      </Sidebar>
      <SidebarInset>
        <SidebarProvider defaultOpen={["section"]}>
          <Sidebar name="section" collapsible="icon">
            <a href="#section">Section menu</a>
          </Sidebar>
          {asChild ? (
            <SidebarInset asChild className="min-w-0" data-testid="section-inset">
              <div>
                <p>Section body</p>
              </div>
            </SidebarInset>
          ) : (
            <SidebarInset className="min-w-0" data-testid="section-inset">
              <p>Section body</p>
            </SidebarInset>
          )}
        </SidebarProvider>
      </SidebarInset>
    </SidebarProvider>
  );
}

describe("SidebarInset", () => {
  it("is a main landmark by default", () => {
    render(
      <SidebarInset className="h-full">
        <p>Body</p>
      </SidebarInset>
    );
    const main = screen.getByRole("main");
    expect(main.tagName).toBe("MAIN");
    expect(main).toHaveAttribute("data-slot", "sidebar-inset");
    expect(main).toHaveClass("bg-background", "relative", "flex-1", "h-full");
    expect(within(main).getByText("Body")).toBeInTheDocument();
  });

  it("with asChild renders its child instead, keeping the slot, the classes and the props", () => {
    render(
      <SidebarInset asChild className="min-w-0" data-testid="inset">
        <div id="content">
          <p>Body</p>
        </div>
      </SidebarInset>
    );
    expect(screen.queryByRole("main")).not.toBeInTheDocument();
    const inset = screen.getByTestId("inset");
    expect(inset.tagName).toBe("DIV");
    expect(inset).toHaveAttribute("id", "content");
    expect(inset).toHaveAttribute("data-slot", "sidebar-inset");
    expect(inset).toHaveClass("bg-background", "relative", "flex-1", "min-w-0");
    expect(within(inset).getByText("Body")).toBeInTheDocument();
  });
});

describe("a sidebar nested in another sidebar's inset", () => {
  it("without asChild nests a second main landmark", () => {
    render(<Nested asChild={false} />);
    expect(screen.getAllByRole("main")).toHaveLength(2);
  });

  it("with asChild leaves the outer inset the only main landmark", () => {
    render(<Nested asChild />);
    const mains = screen.getAllByRole("main");
    expect(mains).toHaveLength(1);
    const sectionInset = screen.getByTestId("section-inset");
    expect(sectionInset.tagName).toBe("DIV");
    expect(mains[0]).toContainElement(sectionInset);
    expect(within(sectionInset).getByText("Section body")).toBeInTheDocument();
  });
});
