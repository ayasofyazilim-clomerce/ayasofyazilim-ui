import React from "react";
import { renderToString } from "react-dom/server";
import { render, renderHook, screen } from "@testing-library/react";
import {
  Sheet,
  SheetDescription,
  SheetTitle,
} from "../components/sheet";
import {
  ResponsiveSheetContent,
  useResponsiveSheetSide,
  type ResponsiveSheetContentProps,
} from "../custom/responsive-sheet";

/**
 * `ResponsiveSheetContent` opens a sheet from `wideSide` on wide screens and from the bottom on narrow ones. The
 * matchMedia stub answers `max-width` queries against a viewport width the test sets.
 */

let viewportWidth = 1024;

function setWidth(width: number) {
  viewportWidth = width;
}

beforeEach(() => {
  setWidth(1024);
  window.matchMedia = ((query: string) => {
    const maxWidth = /max-width:\s*(\d+)px/.exec(query);
    return {
      matches: maxWidth ? viewportWidth <= Number(maxWidth[1]) : false,
      media: query,
      onchange: null,
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
      addListener: jest.fn(),
      removeListener: jest.fn(),
      dispatchEvent: jest.fn(),
    };
  }) as unknown as typeof window.matchMedia;
});

function renderSheet(props: Omit<ResponsiveSheetContentProps, "children"> = {}) {
  render(
    <Sheet open>
      <ResponsiveSheetContent {...props}>
        <SheetTitle>Record details</SheetTitle>
        <SheetDescription>The fields of one record.</SheetDescription>
      </ResponsiveSheetContent>
    </Sheet>
  );
  return screen.getByRole("dialog");
}

describe("ResponsiveSheetContent", () => {
  it("opens from the right on a wide screen", () => {
    const sheet = renderSheet();
    expect(sheet).toHaveAttribute("data-side", "right");
    expect(sheet).toHaveClass(
      "right-0",
      "data-[state=open]:slide-in-from-right"
    );
    expect(sheet).not.toHaveClass("max-h-[85dvh]", "overflow-y-auto");
  });

  it("opens from the left on a wide screen with wideSide='left'", () => {
    const sheet = renderSheet({ wideSide: "left" });
    expect(sheet).toHaveAttribute("data-side", "left");
    expect(sheet).toHaveClass(
      "left-0",
      "data-[state=open]:slide-in-from-left"
    );
  });

  it("opens from the bottom, height-capped and scrollable, on a narrow screen", () => {
    setWidth(500);
    const sheet = renderSheet({ wideSide: "left" });
    expect(sheet).toHaveAttribute("data-side", "bottom");
    expect(sheet).toHaveClass(
      "bottom-0",
      "data-[state=open]:slide-in-from-bottom",
      "max-h-[85dvh]",
      "overflow-y-auto"
    );
  });

  it("stays on the wide side at exactly the breakpoint", () => {
    setWidth(768);
    expect(renderSheet()).toHaveAttribute("data-side", "right");
  });

  it("opens from the bottom one pixel below the breakpoint", () => {
    setWidth(767);
    expect(renderSheet()).toHaveAttribute("data-side", "bottom");
  });

  it("honours a custom breakpoint", () => {
    setWidth(900);
    expect(renderSheet({ breakpoint: 1024 })).toHaveAttribute(
      "data-side",
      "bottom"
    );
  });

  it("merges the caller's className, which wins over the bottom cap", () => {
    setWidth(500);
    const sheet = renderSheet({ className: "max-h-[60dvh] gap-2" });
    expect(sheet).toHaveClass("max-h-[60dvh]", "gap-2", "overflow-y-auto");
    expect(sheet).not.toHaveClass("max-h-[85dvh]", "gap-4");
  });

  it("passes SheetContent's own props through", () => {
    render(
      <Sheet open>
        <ResponsiveSheetContent closeLabel="Dismiss" aria-describedby={undefined}>
          <SheetTitle>Record details</SheetTitle>
        </ResponsiveSheetContent>
      </Sheet>
    );
    expect(screen.getByRole("button", { name: "Dismiss" })).toBeInTheDocument();
  });
});

describe("useResponsiveSheetSide", () => {
  it("returns the wide side on a wide screen", () => {
    expect(renderHook(() => useResponsiveSheetSide()).result.current).toBe(
      "right"
    );
    expect(
      renderHook(() => useResponsiveSheetSide({ wideSide: "left" })).result
        .current
    ).toBe("left");
  });

  it("returns bottom on a narrow screen", () => {
    setWidth(500);
    expect(
      renderHook(() => useResponsiveSheetSide({ wideSide: "left" })).result
        .current
    ).toBe("bottom");
  });

  it("honours a custom breakpoint", () => {
    setWidth(900);
    expect(
      renderHook(() => useResponsiveSheetSide({ breakpoint: 1024 })).result
        .current
    ).toBe("bottom");
    expect(
      renderHook(() => useResponsiveSheetSide({ breakpoint: 640 })).result
        .current
    ).toBe("right");
  });

  it("returns the wide side on the server, whatever the width", () => {
    setWidth(500);
    function Probe() {
      return <span>{useResponsiveSheetSide({ wideSide: "left" })}</span>;
    }
    expect(renderToString(<Probe />)).toBe("<span>left</span>");
  });
});
