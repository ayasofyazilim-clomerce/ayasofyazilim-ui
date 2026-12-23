import { wholeControlOf } from "../lib/page-control.internal";
import { describeElement, findAnchor } from "../lib/page-anchors";
import { focusablesOf, isInOverlay } from "../lib/page-picker";

/**
 * The rule that takes a person from the part they point at to the whole control. Each condition has a case that fails
 * when the condition is taken out.
 */

let noBox = new Set<Element>();

/** Puts the markup on the page; everything has a box, except what is marked `data-nobox`. */
function page(html: string) {
  document.body.innerHTML = `<main>${html}</main>`;
  noBox = new Set(document.querySelectorAll("[data-nobox]"));
}

function at(selector: string): Element {
  const element = document.querySelector(selector);
  if (!element) throw new Error(`nothing matches ${selector}`);
  return element;
}

const options = { skip: isInOverlay };

beforeEach(() => {
  jest
    .spyOn(Element.prototype, "getBoundingClientRect")
    .mockImplementation(function (this: Element) {
      const side = noBox.has(this) ? 0 : 20;
      return new DOMRect(0, 0, side, side);
    });
});

beforeAll(() => {
  // jsdom has no DOMRect.
  globalThis.DOMRect ??= class {
    constructor(
      public x = 0,
      public y = 0,
      public width = 0,
      public height = 0
    ) {}
    get left() {
      return this.x;
    }
    get top() {
      return this.y;
    }
    get right() {
      return this.x + this.width;
    }
    get bottom() {
      return this.y + this.height;
    }
  } as unknown as typeof DOMRect;
});

afterEach(() => {
  jest.restoreAllMocks();
  document.body.innerHTML = "";
});

describe("wholeControlOf takes the control around a part", () => {
  it.each([
    ["the path of an icon button", `<button data-testid="c" aria-label="Edit"><svg><path class="part"></path></svg></button>`],
    ["the text of a tab", `<div role="tab" data-testid="c"><span class="part">Files</span></div>`],
    ["the link of a tab", `<span role="tab" data-testid="c"><a href="/files" class="part">Files</a></span>`],
    ["the text in the link of a tab", `<span role="tab" data-testid="c"><a href="/files"><b class="part">Files</b></a></span>`],
    ["the link of an option", `<div role="option" data-testid="c"><a href="/a" class="part">One</a></div>`],
    ["the link of a menu item", `<div role="menuitem" data-testid="c"><a href="/a" class="part">One</a></div>`],
    ["a small text in an option", `<div role="option" data-testid="c">One <small class="part">uno</small></div>`],
    ["the thumb of a switch", `<button role="switch" aria-checked="true" data-testid="c"><span class="part"></span></button>`],
    ["the mark of a checkbox", `<button role="checkbox" aria-checked="true" data-testid="c"><svg class="part"></svg></button>`],
    ["the mark of a radio", `<button role="radio" aria-checked="true" data-testid="c"><svg class="part"></svg></button>`],
    ["a part of a checkable menu item", `<div role="menuitemcheckbox" aria-checked="true" data-testid="c"><span class="part">On</span></div>`],
    ["a part of a radio menu item", `<div role="menuitemradio" aria-checked="true" data-testid="c"><span class="part">On</span></div>`],
    ["a paragraph in a card that is a button", `<button data-testid="c"><b>Title</b><p class="part">12</p></button>`],
    ["a text in a disabled button", `<button disabled data-testid="c"><span class="part">Save</span></button>`],
    ["a private part", `<button data-testid="c">Hi <span class="part" data-feedback-private>secret</span></button>`],
    ["a part with an empty test id", `<button data-testid="c"><span data-testid=""><b class="part">Go</b></span></button>`],
  ])("%s, and it is found again", (_, html) => {
    page(html);
    const control = at('[data-testid="c"]');
    expect(wholeControlOf(at(".part"), options)).toBe(control);

    const anchor = describeElement(control, options);
    expect(anchor.testId).toEqual({ id: "c", inside: false, unique: true });
    expect(findAnchor(anchor, document, options)).toBe(control);
  });

  it("from inside the shadow tree of an icon", () => {
    page(`<button data-testid="c"><x-icon></x-icon></button>`);
    const root = at("x-icon").attachShadow({ mode: "open" });
    root.innerHTML = "<svg></svg>";
    expect(wholeControlOf(root.firstElementChild as Element, options)).toBe(at("button"));
  });

  it("by the app's own test id attribute, and only by that one", () => {
    page(`<button data-qa="c"><b id="a">Go</b></button><button data-testid="d"><b id="b">Old</b></button>`);
    const custom = { ...options, testIdAttribute: "data-qa" };
    expect(wholeControlOf(at("#a"), custom)).toBe(at("[data-qa]"));
    expect(wholeControlOf(at("#b"), custom)).toBe(at("#b"));
  });

  it("when only the tool's own interface has the same test id", () => {
    page(`<button data-testid="c"><b class="part">Go</b></button><div data-page-notes-overlay><i data-testid="c"></i></div>`);
    expect(wholeControlOf(at(".part"), options)).toBe(at("button"));
  });
});

describe("wholeControlOf leaves the element as it is", () => {
  it.each([
    ["Close in a focusable tab", `<div role="tab" tabindex="0" data-testid="c">Doc <button class="part">Close</button></div>`],
    ["the icon of Close in a focusable tab", `<div role="tab" tabindex="0" data-testid="c">Doc <button><svg class="part"></svg></button></div>`],
    ["something in a tab that is focusable without a role", `<div role="tab" data-testid="c">Doc <span tabindex="0" class="part">x</span></div>`],
    ["a link in a role=button", `<div role="button" data-testid="c">Title <a href="/more" class="part">More</a></div>`],
    ["the text of a link in a role=button", `<div role="button" data-testid="c">Title <a href="/more"><b class="part">More</b></a></div>`],
    ["a link with a test id", `<a href="/a" data-testid="c"><span class="part">A</span></a>`],
    ["a select trigger", `<button role="combobox" data-testid="c"><span class="part">Red</span></button>`],
    ["a part of something that is not a control", `<div data-testid="c"><span class="part">text</span></div>`],
    ["a control without a test id", `<button><span class="part">Go</span></button>`],
    ["a control with an empty test id", `<button data-testid=""><span class="part">Go</span></button>`],
    ["a tab with two things to focus", `<div role="tab" data-testid="c"><a href="/a" class="part">Doc</a><button>Close</button></div>`],
    ["a card with a heading", `<button data-testid="c"><h3>Title</h3><p class="part">12</p></button>`],
    ["a card with a heading by role", `<div role="button" data-testid="c"><div role="heading">Title</div><p class="part">12</p></div>`],
    ["a menu item around its submenu", `<div role="menuitem" data-testid="c"><span class="part">File</span><div role="menu"></div></div>`],
    ["a control around a list", `<div role="option" data-testid="c"><ul><li class="part">a</li></ul></div>`],
    ["a control in a private region", `<div data-feedback-private><button data-testid="c"><span class="part">Go</span></button></div>`],
    ["a control in a field", `<div role="combobox"><button data-testid="c"><span class="part">x</span></button></div>`],
    ["a control without a box", `<button data-testid="c" data-nobox><span class="part">Go</span></button>`],
    ["a control that is not drawn itself", `<button data-testid="c" style="visibility:hidden"><span class="part" style="visibility:visible">Go</span></button>`],
    ["a control with a generated test id", `<button data-testid="b-3f2b8c1e-9d7a-4c1b-8f6e-2a5d9c0b7e41"><span class="part">Go</span></button>`],
    ["a control with a personal test id", `<button data-testid="row-someone@example.com"><span class="part">Go</span></button>`],
    ["a control whose test id is on another element too", `<button data-testid="c"><span class="part">Go</span></button><button data-testid="c">Go</button>`],
    ["a part with a test id of its own", `<button data-testid="c"><svg data-testid="PlusIcon"><path class="part"></path></svg></button>`],
    ["a control in a control", `<div role="option" data-testid="c"><span role="button"><b class="part">in</b></span></div>`],
  ])("%s", (_, html) => {
    page(html);
    expect(wholeControlOf(at(".part"), options)).toBe(at(".part"));
  });

  it.each([
    ["the control", `<x-tab role="tab" data-testid="c"><b slot="end" class="part">7</b></x-tab>`, "x-tab"],
    ["something in the control", `<button data-testid="c"><x-label><b class="part">7</b></x-label></button>`, "x-label"],
  ])("when it is slotted into %s, where Child could not reach it again", (_, html, host) => {
    page(html);
    at(host).attachShadow({ mode: "open" }).innerHTML = `<i>Doc</i><slot></slot><slot name="end"></slot>`;
    expect(wholeControlOf(at(".part"), options)).toBe(at(".part"));
  });

  it("in a control inside a shadow tree, whose test id a page query does not see", () => {
    page("<x-card></x-card>");
    const root = at("x-card").attachShadow({ mode: "open" });
    root.innerHTML = `<button data-testid="c"><b>In</b></button>`;
    const part = root.querySelector("b") as Element;
    expect(wholeControlOf(part, options)).toBe(part);
  });
});

it("searches the page for no control that is in the picker's list itself", () => {
  page(
    Array.from({ length: 200 }, (_, n) => `<button data-testid="b${n}"><span>B</span></button>`).join("")
  );
  const list = focusablesOf();
  expect(list).toHaveLength(200);
  const search = jest.spyOn(Document.prototype, "querySelectorAll");
  expect(list.map((element) => wholeControlOf(element, options))).toEqual(list);
  expect(search).not.toHaveBeenCalled();
});
