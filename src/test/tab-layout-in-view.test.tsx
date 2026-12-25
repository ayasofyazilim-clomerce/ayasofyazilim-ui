import React, { useEffect } from "react";
import { act, fireEvent, render } from "@testing-library/react";
import { TabLayout } from "../custom/tab-layout";

/**
 * A scrolling tab row keeps the active tab in view.
 *
 * jsdom has no layout, so the geometry is stubbed: a row 300px wide holding
 * tabs 100px wide, side by side, moved by the row's `scrollLeft`.
 */

let mockPathname = "/t1";
let mockQuery = "";

jest.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
  useSearchParams: () => new URLSearchParams(mockQuery),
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

let rowWidth = 300;
let tabWidth = 100;
let border = 0;
let zoom = 1;
let rowShown = true;
let rtl = false;
const scrollTo = jest.fn();

const observers = new Set<FakeResizeObserver>();
class FakeResizeObserver {
  targets = new Set<Element>();
  constructor(public callback: () => void) {
    observers.add(this);
  }
  observe(target: Element) {
    this.targets.add(target);
  }
  unobserve() {}
  disconnect() {
    observers.delete(this);
  }
}

/** Reports a size change of `target` to those watching it. */
function resize(target: Element) {
  act(() => {
    observers.forEach((o) => {
      if (o.targets.has(target)) o.callback();
    });
  });
}

/** The person scrolls the row, or the browser does. */
function scroll(row: Element, left: number) {
  row.scrollLeft = left;
  fireEvent.scroll(row);
}

/** Focus moves to `element` with the Tab key. */
function tabTo(element: HTMLElement) {
  fireEvent.keyDown(document.body, { key: "Tab" });
  act(() => element.focus());
  fireEvent.keyUp(element, { key: "Tab" });
}

const isRow = (element: Element) => element.getAttribute("role") === "tablist";

function rect(element: Element) {
  if (!rowShown) return { left: 0, width: 0 };
  if (isRow(element)) {
    return { left: 0, width: (rowWidth + 2 * border) * zoom };
  }
  const row = element.parentElement as HTMLElement;
  const index = Array.from(row.children).indexOf(element);
  // In RTL the first tab is on the right and `scrollLeft` goes negative.
  const left = rtl ? rowWidth - (index + 1) * tabWidth : index * tabWidth;
  return {
    left: (border + left - row.scrollLeft) * zoom,
    width: tabWidth * zoom,
  };
}

const RealResizeObserver = window.ResizeObserver;

beforeAll(() => {
  jest
    .spyOn(Element.prototype, "getBoundingClientRect")
    .mockImplementation(function (this: Element) {
      return rect(this) as DOMRect;
    });
  const sizes: Record<string, (element: HTMLElement) => number> = {
    clientWidth: () => rowWidth,
    offsetWidth: () => rowWidth + 2 * border,
    clientLeft: () => border,
    scrollWidth: (row) => row.children.length * tabWidth,
  };
  for (const [name, value] of Object.entries(sizes)) {
    Object.defineProperty(HTMLElement.prototype, name, {
      configurable: true,
      get(this: HTMLElement) {
        return isRow(this) && rowShown ? value(this) : 0;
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
});

afterAll(() => {
  window.ResizeObserver = RealResizeObserver;
});

beforeEach(() => {
  mockPathname = "/t1";
  mockQuery = "";
  rowWidth = 300;
  tabWidth = 100;
  border = 0;
  zoom = 1;
  rowShown = true;
  rtl = false;
  observers.clear();
  window.ResizeObserver =
    FakeResizeObserver as unknown as typeof ResizeObserver;
  scrollTo.mockClear();
});

type Props = Partial<React.ComponentProps<typeof TabLayout>>;

function layout(props: Props) {
  return (
    <TabLayout tabList={tabs} {...props}>
      <p>content</p>
    </TabLayout>
  );
}

function open(pathname: string, props: Props = {}) {
  mockPathname = pathname;
  const view = render(layout(props));
  const row = view.getByRole("tablist");
  const go = (next: string, nextProps: Props = props) => {
    mockPathname = next;
    view.rerender(layout(nextProps));
  };
  return { ...view, row, go };
}

describe("TabLayout keeps the active tab in view", () => {
  it("shows the active tab on mount, with room for the next one", () => {
    const { row } = open("/t5");
    // Tab 5 spans 400 to 500; the row shows 300, plus 32 of room.
    expect(row.scrollLeft).toBe(232);
    expect(scrollTo).toHaveBeenCalledWith({ left: 232, behavior: "instant" });
  });

  it("is scrolled before the page's own effects run", () => {
    let seen: number | undefined;
    function Page() {
      useEffect(() => {
        seen = document.querySelector('[role="tablist"]')?.scrollLeft;
      }, []);
      return null;
    }
    mockPathname = "/t5";
    render(
      <TabLayout tabList={tabs}>
        <Page />
      </TabLayout>
    );
    expect(seen).toBe(232);
  });

  it("does not move for a tab already fully visible", () => {
    const { go } = open("/t2");
    go("/t3");
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("follows every change at once, the shortest way", () => {
    const { row, go } = open("/t1");
    go("/t6");
    go("/t2");
    // Tab 2 starts at 100; 32 of room before it.
    expect(row.scrollLeft).toBe(68);
    expect(scrollTo.mock.calls.map(([to]) => to.behavior)).toEqual([
      "instant",
      "instant",
    ]);
  });

  it("follows a change of the tabs' links", () => {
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

  it("does not take a new label for new tabs", () => {
    const { row, go } = open("/t5");
    scroll(row, 0);
    go("/t5", {
      tabList: tabs.map((tab) => ({ ...tab, label: `${tab.label} (4)` })),
    });
    resize(row);
    expect(row.scrollLeft).toBe(0);
  });

  it("works in a right-to-left row", () => {
    rtl = true;
    const { row } = open("/t5");
    expect(row.scrollLeft).toBe(-232);
  });

  it.each([
    ["left-to-right", false, 400],
    ["right-to-left", true, -400],
  ])("shows where a too wide tab starts, %s", (_, rightToLeft, expected) => {
    rtl = rightToLeft;
    rowWidth = 80;
    const style = jest.spyOn(window, "getComputedStyle").mockReturnValue({
      direction: rightToLeft ? "rtl" : "ltr",
    } as CSSStyleDeclaration);
    const { row } = open("/t5");
    // The tab's first 80px in LTR, its last 80px on screen in RTL.
    expect(row.scrollLeft).toBe(expected);
    style.mockRestore();
  });

  it("leaves less room when the row cannot spare it", () => {
    rowWidth = 120;
    const { row } = open("/t5");
    expect(row.scrollLeft).toBe(390);
  });

  it("forgives a pixel of rounding", () => {
    rowWidth = 299.5;
    open("/t3");
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it.each([
    ["end", "/t3", 298, 0, 34],
    ["start", "/t2", 300, 102, 68],
  ])(
    "moves a tab that sticks out 2px at the %s",
    (_, path, width, from, to) => {
      rowWidth = width;
      const { row, go } = open("/t1");
      row.scrollLeft = from;
      go(path);
      expect(row.scrollLeft).toBe(to);
    }
  );

  it("measures from inside the row's border", () => {
    border = 2;
    const { row } = open("/t5");
    expect(row.scrollLeft).toBe(232);
  });

  it("measures right while an ancestor is scaled", () => {
    zoom = 0.5;
    const { row } = open("/t5");
    expect(row.scrollLeft).toBe(232);
  });

  it("shows the tab when a hidden row is shown", () => {
    rowShown = false;
    const { row } = open("/t5");
    expect(row.scrollLeft).toBe(0);
    rowShown = true;
    resize(row);
    expect(row.scrollLeft).toBe(232);
  });

  it("does not move a row that has no width yet", () => {
    rowWidth = 0;
    open("/t5");
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("follows a tab that grows, the row's size unchanged", () => {
    const { row, getAllByRole } = open("/t3");
    tabWidth = 150;
    resize(getAllByRole("tab")[0] as HTMLElement);
    // Tab 3 now spans 300 to 450.
    expect(row.scrollLeft).toBe(182);
  });

  it("stays where the person scrolled it until the next tab change", () => {
    const { row, go } = open("/t5");
    fireEvent.scroll(row); // Its own scroll is not the person's.
    scroll(row, 0);
    tabWidth = 120;
    resize(row);
    expect(row.scrollLeft).toBe(0);
    go("/t6");
    expect(row.scrollLeft).toBeGreaterThan(0);
  });

  it("stays there when a kept parameter of the address changes", () => {
    const row = () => (
      <TabLayout keepParams={["p"]} tabList={[...tabs]}>
        <div />
      </TabLayout>
    );
    const { getByRole, rerender } = render(row());
    const list = getByRole("tablist");
    scroll(list, 250);
    mockQuery = "p=1";
    rerender(row());
    expect(getByRole("link", { name: "Tab 2" })).toHaveAttribute(
      "href",
      "/t2?p=1"
    );
    resize(list);
    expect(list.scrollLeft).toBe(250);
  });

  it("keeps following sizes after its own scroll", () => {
    const { row } = open("/t5");
    fireEvent.scroll(row);
    tabWidth = 120;
    resize(row);
    expect(row.scrollLeft).toBe(332);
  });

  it("keeps following after a press or swipe that does not move the row", () => {
    const { row, getByText } = open("/t5");
    fireEvent.pointerDown(getByText("Tab 5"));
    fireEvent.touchStart(row);
    fireEvent.touchMove(row);
    fireEvent.wheel(row, { deltaX: 40 });
    tabWidth = 120;
    resize(row);
    expect(row.scrollLeft).toBe(332);
  });

  it("does not take the browser's scroll on a resize for the person's", () => {
    const { row } = open("/t6");
    rowWidth = 400;
    scroll(row, 200); // Clamped to the new end.
    resize(row);
    rowWidth = 200;
    resize(row);
    expect(row.scrollLeft).toBe(432);
  });

  it("does not take a clamp of under a pixel for the person's", () => {
    const { row } = open("/t6");
    // The row widened by less than a pixel: its rounded sizes are unchanged.
    scroll(row, row.scrollLeft - 0.5);
    rowWidth = 200;
    resize(row);
    expect(row.scrollLeft).toBe(432);
  });

  it("counts a hand scroll of a few pixels", () => {
    const { row } = open("/t5");
    scroll(row, row.scrollLeft - 2);
    tabWidth = 120;
    resize(row);
    expect(row.scrollLeft).toBe(230);
  });

  it("does not take a clamp after the content shrank for the person's", () => {
    const { row } = open("/t6");
    tabWidth = 90;
    scroll(row, 240); // Clamped to the new end; the row's width is the same.
    resize(row);
    rowWidth = 200;
    resize(row);
    expect(row.scrollLeft).toBe(372);
  });

  it("notices a hand scroll after content changed size unobserved", () => {
    const { row } = open("/t5");
    tabWidth = 110;
    scroll(row, 100);
    scroll(row, 0);
    resize(row);
    expect(row.scrollLeft).toBe(0);
  });

  it("shows a tab reached with the Tab key, and keeps it in view", () => {
    const { row, getByText } = open("/t1");
    tabTo(getByText("Tab 6"));
    expect(row.scrollLeft).toBe(332);
    fireEvent.scroll(row);
    tabWidth = 120;
    resize(row);
    expect(row.scrollLeft).toBe(332);
  });

  it("does not move when Tab reaches the row itself, as in Firefox", () => {
    const { row } = open("/t1");
    row.tabIndex = 0;
    tabTo(row);
    expect(row.scrollLeft).toBe(0);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("does not move for focus that returns or follows a click", () => {
    const { row, getByText } = open("/t1");
    const link = getByText("Tab 6");
    act(() => link.focus());
    act(() => link.blur());
    // The Tab key was let go before the focus arrived.
    fireEvent.keyDown(document.body, { key: "Tab" });
    fireEvent.keyUp(document.body, { key: "Tab" });
    act(() => link.focus());
    act(() => link.blur());
    // Tab took the focus out of the window, so its release was never seen.
    fireEvent.keyDown(document.body, { key: "Tab" });
    fireEvent.blur(window);
    act(() => link.focus());
    act(() => link.blur());
    // Another key.
    fireEvent.keyDown(document.body, { key: "Enter" });
    act(() => link.focus());
    expect(row.scrollLeft).toBe(0);
  });

  it("works without ResizeObserver", () => {
    delete (window as { ResizeObserver?: unknown }).ResizeObserver;
    const { row, go } = open("/t5");
    expect(row.scrollLeft).toBe(232);
    go("/t2");
    expect(row.scrollLeft).toBe(68);
  });

  it("leaves a vertical list alone", () => {
    open("/t6", { orientation: "vertical" });
    expect(scrollTo).not.toHaveBeenCalled();
    expect(observers.size).toBe(0);
  });

  it("removes every listener and observer when it unmounts", () => {
    const spies = [EventTarget.prototype, window].map((target) => ({
      add: jest.spyOn(target, "addEventListener"),
      remove: jest.spyOn(target, "removeEventListener"),
    }));
    const { row, unmount } = open("/t1");
    const types = ["scroll", "focusin", "keydown", "keyup", "blur"];
    const ours = (name: "add" | "remove") =>
      spies.flatMap((spy) =>
        spy[name].mock.calls
          .filter((call, i) => {
            const target = spy[name].mock.contexts[i];
            return (
              (target === row || target === window) && types.includes(call[0])
            );
          })
          .map(([type, listener]) => ({ type, listener }))
      );
    const added = ours("add");
    expect(added.map(({ type }) => type).sort()).toEqual([...types].sort());

    unmount();

    const removed = ours("remove");
    for (const { type, listener } of added) {
      expect(
        removed.some((r) => r.type === type && r.listener === listener)
      ).toBe(true);
    }
    expect(observers.size).toBe(0);
    spies.forEach(({ add, remove }) => {
      add.mockRestore();
      remove.mockRestore();
    });
  });
});
