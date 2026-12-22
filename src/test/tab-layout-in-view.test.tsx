import React from "react";
import { act, fireEvent, render } from "@testing-library/react";
import { TabLayout } from "../custom/tab-layout";

/**
 * A scrolling tab row keeps the active tab in view.
 *
 * jsdom has no layout, so the geometry is stubbed: a row 300px wide holding
 * tabs 100px wide, side by side, moved by the row's `scrollLeft`.
 */

let mockPathname = "/t1";

jest.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
  useSearchParams: () => new URLSearchParams(""),
}));

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({ children, ...props }: React.ComponentProps<"a">) => (
    <a {...props}>{children}</a>
  ),
}));

const tabs = Array.from({ length: 6 }, (_, i) => ({
  href: `/t${i + 1}`,
  label: `Tab ${i + 1}`,
}));

const ROW = 300;
let tabWidth = 100;
let rowShown = true;
let rtl = false;
let reducedMotion = false;
let resize: () => void = () => {};
const disconnect = jest.fn();
const scrollTo = jest.fn();

const isRow = (element: Element) => element.getAttribute("role") === "tablist";

function rect(element: Element) {
  if (!rowShown) return { left: 0, width: 0 };
  if (isRow(element)) return { left: 0, width: ROW };
  const row = element.parentElement as HTMLElement;
  const index = Array.from(row.children).indexOf(element);
  // In RTL the first tab is on the right and `scrollLeft` goes negative.
  const left = rtl ? ROW - (index + 1) * tabWidth : index * tabWidth;
  return { left: left - row.scrollLeft, width: tabWidth };
}

beforeAll(() => {
  jest
    .spyOn(Element.prototype, "getBoundingClientRect")
    .mockImplementation(function (this: Element) {
      return rect(this) as DOMRect;
    });
  for (const size of ["clientWidth", "offsetWidth"]) {
    Object.defineProperty(HTMLElement.prototype, size, {
      configurable: true,
      get(this: HTMLElement) {
        return isRow(this) && rowShown ? ROW : 0;
      },
    });
  }
  Object.defineProperty(HTMLElement.prototype, "scrollTo", {
    configurable: true,
    value(this: HTMLElement, options: ScrollToOptions) {
      scrollTo(options);
      this.scrollLeft = options.left as number;
    },
  });
  window.matchMedia = () => ({ matches: reducedMotion }) as MediaQueryList;
  window.ResizeObserver = class {
    constructor(callback: () => void) {
      resize = () => act(() => callback());
    }
    observe() {}
    unobserve() {}
    disconnect = disconnect;
  } as unknown as typeof ResizeObserver;
});

beforeEach(() => {
  mockPathname = "/t1";
  tabWidth = 100;
  rowShown = true;
  rtl = false;
  reducedMotion = false;
  scrollTo.mockClear();
  disconnect.mockClear();
});

function layout(props: Partial<React.ComponentProps<typeof TabLayout>> = {}) {
  return (
    <TabLayout tabList={tabs} {...props}>
      <p>content</p>
    </TabLayout>
  );
}

function open(
  pathname: string,
  props: Partial<React.ComponentProps<typeof TabLayout>> = {},
) {
  mockPathname = pathname;
  const view = render(layout(props));
  const row = view.getByRole("tablist");
  const go = (
    next: string,
    nextProps: Partial<React.ComponentProps<typeof TabLayout>> = props,
  ) => {
    mockPathname = next;
    view.rerender(layout(nextProps));
  };
  return { ...view, row, go };
}

describe("TabLayout keeps the active tab in view", () => {
  it("shows the active tab on mount, with room for the next one, at once", () => {
    const { row } = open("/t5");
    // Tab 5 spans 400 to 500; the row shows 300, plus 32 of room.
    expect(row.scrollLeft).toBe(232);
    expect(scrollTo).toHaveBeenCalledWith({ left: 232, behavior: "instant" });
  });

  it("does not move for a tab already fully visible", () => {
    const { go } = open("/t2");
    go("/t3");
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("follows a later change smoothly, the shortest way", () => {
    const { row, go } = open("/t5");
    go("/t2");
    // Tab 2 starts at 100; 32 of room before it.
    expect(row.scrollLeft).toBe(68);
    expect(scrollTo).toHaveBeenLastCalledWith({
      left: 68,
      behavior: "smooth",
    });
  });

  it("does not animate with reduced motion", () => {
    reducedMotion = true;
    const { go } = open("/t1");
    go("/t5");
    expect(scrollTo).toHaveBeenLastCalledWith({
      left: 232,
      behavior: "instant",
    });
  });

  it("follows a change of the tabs", () => {
    const { row, go } = open("/t3");
    go("/t3", {
      tabList: [
        { href: "/n1", label: "New 1" },
        { href: "/n2", label: "New 2" },
        ...tabs,
      ],
    });
    expect(row.scrollLeft).toBe(232);
  });

  it("leaves the row alone when the same tabs render again", () => {
    const { row, go } = open("/t5");
    row.scrollLeft = 0;
    go("/t5", { tabList: tabs.map((tab) => ({ ...tab })) });
    expect(row.scrollLeft).toBe(0);
  });

  it("works in a right-to-left row", () => {
    rtl = true;
    const { row } = open("/t5");
    expect(row.scrollLeft).toBe(-232);
  });

  it("shows the tab when a hidden row is shown", () => {
    rowShown = false;
    const { row } = open("/t5");
    expect(row.scrollLeft).toBe(0);
    rowShown = true;
    resize();
    expect(row.scrollLeft).toBe(232);
  });

  it("follows tabs that grow", () => {
    const { row } = open("/t3");
    tabWidth = 150;
    resize();
    // Tab 3 now spans 300 to 450.
    expect(row.scrollLeft).toBe(182);
  });

  it.each([
    [
      "a horizontal wheel",
      (row: Element) => fireEvent.wheel(row, { deltaX: 40 }),
    ],
    [
      "shift and wheel",
      (row: Element) => fireEvent.wheel(row, { shiftKey: true }),
    ],
    ["a touch drag", (row: Element) => fireEvent.touchMove(row)],
    ["its scrollbar", (row: Element) => fireEvent.pointerDown(row)],
  ])("stays where the person put it with %s", (_, scrollByHand) => {
    const { row, go } = open("/t5");
    scrollByHand(row);
    row.scrollLeft = 0;
    tabWidth = 120;
    resize();
    expect(row.scrollLeft).toBe(0);
    // The next tab change brings the active tab into view again.
    go("/t6");
    expect(row.scrollLeft).toBeGreaterThan(0);
  });

  it("still follows sizes after a vertical wheel or a press on a tab", () => {
    const { row, getByText } = open("/t5");
    fireEvent.wheel(row, { deltaY: 40 });
    fireEvent.pointerDown(getByText("Tab 4"));
    row.scrollLeft = 0;
    tabWidth = 120;
    resize();
    expect(row.scrollLeft).toBeGreaterThan(0);
  });

  it("shows a tab reached with the keyboard, and only then", () => {
    const { row, getByText } = open("/t1");
    const link = getByText("Tab 6");
    const matches = jest.spyOn(link, "matches").mockReturnValue(false);
    act(() => link.focus());
    expect(row.scrollLeft).toBe(0);
    act(() => link.blur());
    matches.mockReturnValue(true);
    act(() => link.focus());
    expect(row.scrollLeft).toBe(332);
  });

  it("leaves a vertical list alone", () => {
    open("/t6", { orientation: "vertical" });
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("stops observing when it unmounts", () => {
    const { unmount } = open("/t1");
    unmount();
    expect(disconnect).toHaveBeenCalled();
  });
});
