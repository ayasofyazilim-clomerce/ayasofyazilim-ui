import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import * as React from "react";

import { Badge } from "../components/badge";
import {
  DEFAULT_PAGE_NOTES_OVERLAY_LABELS,
  PageNotesOverlay,
  type PageNotesOverlayProps,
} from "../custom/page-notes-overlay";
import { TabLayout } from "../custom/tab-layout";
import { findAnchor } from "../lib/page-anchors";
import type { PageNotesData } from "../lib/page-notes";

/** The select tool on real tabs and other controls: a person points at a part and gets the whole control. */

jest.mock("next/navigation", () => ({
  usePathname: () => "/overview",
  useSearchParams: () => new URLSearchParams(""),
}));

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({ children, ...props }: React.ComponentProps<"a">) => (
    <a {...props}>{children}</a>
  ),
}));

// The gap between a label and its badge is a style, which jsdom does not have: here the tab reads "Files2".
const L = DEFAULT_PAGE_NOTES_OVERLAY_LABELS;

// jsdom has no PointerEvent: this one carries what the overlay reads.
class FakePointerEvent extends MouseEvent {
  pointerId = 1;
  isPrimary = true;
}

/** Boxes by element; everything else is a box that covers every point. */
let boxes = new Map<Element, [left: number, width: number]>();
let hit: Element | null = null;

beforeAll(() => {
  Object.defineProperty(window, "PointerEvent", { configurable: true, value: FakePointerEvent });
});

beforeEach(() => {
  boxes = new Map();
  hit = null;
  jest
    .spyOn(Element.prototype, "getBoundingClientRect")
    .mockImplementation(function (this: Element) {
      const [left, width] = boxes.get(this) ?? [0, 400];
      return {
        left, top: 0, width, height: 40, right: left + width, bottom: 40, x: left, y: 0, toJSON: () => ({}),
      } as DOMRect;
    });
  Object.defineProperty(document, "elementsFromPoint", {
    configurable: true,
    value: () => (hit ? [hit, document.body, document.documentElement] : []),
  });
});

afterEach(() => {
  jest.restoreAllMocks();
  delete (document as unknown as Record<string, unknown>).elementsFromPoint;
  document.body.innerHTML = "";
});

function Icon({ className }: { className?: string }) {
  return (
    <svg className={className}>
      <path d="M0 0h16v16H0z" />
    </svg>
  );
}

/** The tabs of a page: one with an icon and a badge, and the same one disabled. */
function tabs(label = "Files", count = 2) {
  const icon = Icon as React.ComponentProps<typeof TabLayout>["tabList"][number]["icon"];
  return render(
    <main aria-label="Item">
      <TabLayout
        tabList={[
          { href: "/overview", label: "Overview", testId: "tab-overview" },
          { href: "/files", label, icon, badge: <Badge>{count}</Badge>, testId: "tab-files" },
          { href: "/archive", label: "Archive", icon, badge: <Badge>9</Badge>, disabled: true, testId: "tab-archive" },
        ]}
      >
        <p>Content</p>
      </TabLayout>
    </main>
  );
}

function html(markup: string) {
  document.body.innerHTML = `<main>${markup}</main>`;
}

function at(selector: string): Element {
  const element = document.querySelector(selector);
  if (!element) throw new Error(`nothing matches ${selector}`);
  return element;
}

function part(testId: string, name: "text" | "icon" | "badge"): Element {
  const tab = screen.getByTestId(testId);
  const found = {
    text: tab.querySelector(".truncate"),
    icon: tab.querySelector("path"),
    badge: tab.querySelector('[data-slot="badge"]'),
  }[name];
  if (!found) throw new Error(`no ${name}`);
  return found;
}

function overlay(props: Partial<PageNotesOverlayProps> = {}) {
  const onDone = jest.fn();
  const view = render(<PageNotesOverlay textBudget={4000} onDone={onDone} {...props} />);
  return { onDone, ...view };
}

function click(target: Element, x = 200) {
  hit = target;
  fireEvent.click(target, { clientX: x, clientY: 20, detail: 1 });
}

const press = (key: string) => fireEvent.keyDown(screen.getByRole("application"), { key });
/** What the picker said last. */
const said = () => at("[data-page-notes-overlay] > [role=status]").textContent;
/** What the open note box is about. */
const heading = () => within(screen.getByRole("dialog")).getByText(/^Note on /).textContent;
const child = () => fireEvent.click(screen.getByRole("button", { name: L.child }));

/** Writes the note, finishes, and gives the anchor that was made. */
function anchorOf(onDone: jest.Mock) {
  fireEvent.change(screen.getByRole("textbox", { name: new RegExp(L.noteLabel) }), {
    target: { value: "a note" },
  });
  fireEvent.click(screen.getByRole("button", { name: L.addNote }));
  fireEvent.click(screen.getByRole("button", { name: L.done }));
  const [data] = onDone.mock.calls[0] as [PageNotesData];
  const note = data.notes[0];
  if (note?.kind !== "element") throw new Error("not a note on an element");
  return note.anchor as Parameters<typeof findAnchor>[0] & { testId: unknown };
}

describe.each([
  ["a tab", "tab-files", 'tab "Files2"'],
  ["a disabled tab", "tab-archive", 'tab "Archive9"'],
])("the select tool on %s of TabLayout", (_, testId, name) => {
  it.each(["text", "icon", "badge"] as const)("outlines the whole tab when its %s is pointed at", async (which) => {
    tabs();
    overlay();
    hit = part(testId, which);
    fireEvent(hit, new FakePointerEvent("pointermove", { bubbles: true, clientX: 200, clientY: 20 }));
    await waitFor(() =>
      expect(at("[data-page-notes-overlay] > [aria-hidden]")).toHaveTextContent(name)
    );
  });

  it.each(["text", "icon", "badge"] as const)("makes the note about the tab when its %s is clicked", (which) => {
    tabs();
    const { onDone } = overlay();
    click(part(testId, which));
    expect(heading()).toBe(`Note on ${name}`);
    expect(anchorOf(onDone).testId).toEqual({ id: testId, inside: false, unique: true });
  });
});

it("finds the tab again from a click on its badge, after the label and the count have changed", () => {
  const before = tabs("Files", 2);
  const { onDone, unmount } = overlay();
  click(part("tab-files", "badge"));
  const anchor = anchorOf(onDone);
  unmount();
  before.unmount();

  tabs("Documents", 3);
  expect(findAnchor(anchor, document)).toBe(screen.getByTestId("tab-files"));
});

it("selects the icon button, not the path that is pointed at", () => {
  html(`<button data-testid="edit" aria-label="Edit"><svg><path></path></svg></button>`);
  const { onDone } = overlay();
  click(at("path"));
  expect(anchorOf(onDone).testId).toEqual({ id: "edit", inside: false, unique: true });
});

it("uses the app's own test id attribute", () => {
  html(`<button data-qa="edit"><span><b>Edit</b></span></button>`);
  overlay({ testIdAttribute: "data-qa" });
  click(at("b"));
  expect(heading()).toBe('Note on button "Edit"');
});

it("selects the tab when Enter is pressed on its link", () => {
  tabs();
  overlay();
  // A click that the keyboard makes has no place.
  fireEvent.click(at('[data-testid="tab-files"] a'), { detail: 0 });
  expect(heading()).toBe('Note on tab "Files2"');
});

describe("what is in a control and is operated by itself stays selectable", () => {
  it.each([
    ["Close in a tab", `<div role="tab" tabindex="0" data-testid="c"><span>Doc</span> <button class="own">Close</button></div>`, 'button "Close"'],
    ["the link in a role=button", `<div role="button" tabindex="0" data-testid="c"><span>Title</span> <a href="/more" class="own">More</a></div>`, 'link "More"'],
  ])("%s, by pointer and by keyboard", (_, markup, name) => {
    html(markup);
    overlay();
    click(at(".own"));
    expect(heading()).toBe(`Note on ${name}`);
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: L.cancelNote }));

    fireEvent.focus(screen.getByRole("application"));
    press("ArrowRight");
    expect(said()).toBe(`${name}, 2 of 2`);
    press("Enter");
    expect(heading()).toBe(`Note on ${name}`);
  });
});

describe("the keyboard picker", () => {
  it("goes from tab to tab, not to the links in them", () => {
    tabs();
    overlay();
    fireEvent.focus(screen.getByRole("application"));
    expect(said()).toBe('tab "Overview"');
    press("ArrowRight");
    expect(said()).toBe('tab "Files2", 2 of 2');
    press("ArrowRight");
    expect(said()).toBe(L.noMore);
    press("ArrowLeft");
    expect(said()).toBe('tab "Overview", 1 of 2');
  });

  it("goes on from a focusable tab past its own link, both ways, and counts them as one", () => {
    html(`
      <button data-testid="a">First</button>
      <div role="tab" tabindex="0" data-testid="b"><a href="/doc">Doc</a></div>
      <button data-testid="c">Last</button>`);
    overlay();
    fireEvent.focus(screen.getByRole("application"));
    const heard = ["ArrowRight", "ArrowRight", "ArrowLeft", "ArrowLeft"].map((key) => {
      press(key);
      return said();
    });
    expect(heard).toEqual([
      'tab "Doc", 2 of 3',
      'button "Last", 3 of 3',
      'tab "Doc", 2 of 3',
      'button "First", 1 of 3',
    ]);
  });

  // This one holds without the change too: it guards that what Down reaches is not turned back into the control.
  it("selects the child that Down went to, not the control around it", () => {
    html(`<button data-testid="save"><span>Save</span></button>`);
    overlay();
    fireEvent.focus(screen.getByRole("application"));
    press("ArrowDown");
    press("Enter");
    expect(heading()).toBe("Note on span");
  });
});

it("goes toward the clicked point with Child after the page has scrolled", () => {
  html(`<button data-testid="c"><b>Title</b><i>12</i></button>`);
  overlay();
  const place = (left: number) => {
    boxes.set(at("button"), [left, 200]);
    boxes.set(at("b"), [left, 100]);
    boxes.set(at("i"), [left + 100, 100]);
  };
  place(100);
  click(at("i"), 210);
  place(150);
  child();
  expect(heading()).toBe("Note on i");
});

describe("Child goes to the part that was clicked, not to what is at its place now", () => {
  // The badge was at 200 to 300. After the change it is at 400, and the title is under the clicked point.
  const place = (title: [number, number], badge: [number, number]) => {
    boxes.set(at("b"), title);
    boxes.set(at("i"), badge);
  };
  const clickThenMove = (part: Element) => {
    place([100, 100], [200, 100]);
    click(part, 210);
    place([100, 300], [400, 100]);
    child();
  };

  it("when the control has changed its size", () => {
    html(`<button data-testid="c"><b>Title</b><i>12</i></button>`);
    overlay();
    clickThenMove(at("i"));
    expect(heading()).toBe("Note on i");
  });

  it("when the pointer was on something deeper in it, in a shadow tree", () => {
    html(`<button data-testid="c"><b>Title</b><i><x-icon></x-icon></i></button>`);
    const root = at("x-icon").attachShadow({ mode: "open" });
    root.innerHTML = "<svg><path></path></svg>";
    overlay();
    // `elementsFromPoint` of the document answers the host, and that of the shadow tree what is in it.
    Object.defineProperty(root, "elementsFromPoint", { value: () => [root.querySelector("path")] });
    clickThenMove(at("x-icon"));
    expect(heading()).toBe("Note on i");
    child();
    expect(heading()).toBe("Note on x-icon");
    child();
    child();
    expect(heading()).toBe("Note on path");
  });

  // These two hold without the part too: they are why the point is still remembered.
  it("or by the point, for an icon that takes no pointer events", () => {
    html(`<button data-testid="c"><b>Title</b><i></i></button>`);
    overlay();
    place([100, 100], [200, 100]);
    click(at("button"), 210);
    child();
    expect(heading()).toBe("Note on i");
  });

  it("or by the point, when the page has replaced the part", () => {
    html(`<button data-testid="c"><b>Title</b><i>12</i></button>`);
    overlay();
    place([100, 100], [200, 100]);
    click(at("i"), 210);
    at("i").replaceWith(document.createElement("i"));
    place([100, 100], [200, 100]);
    child();
    expect(heading()).toBe("Note on i");
  });
});

it("goes toward the clicked point with Child, here to the badge after the text", () => {
  tabs();
  const { onDone } = overlay();
  const badge = part("tab-files", "badge");
  boxes.set(part("tab-files", "icon").parentElement as Element, [0, 20]);
  boxes.set(part("tab-files", "text").parentElement as Element, [20, 380]);
  boxes.set(part("tab-files", "text"), [20, 280]);
  boxes.set(badge.parentElement as Element, [300, 100]);
  boxes.set(badge, [300, 100]);
  click(badge, 350);
  child();
  expect(heading()).toBe('Note on link "Files2"');
  child();
  child();
  expect(anchorOf(onDone)).toMatchObject({ text: "2", windowBox: { x: 300, w: 100 } });
});
