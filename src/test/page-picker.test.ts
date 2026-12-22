import {
  OVERLAY_ATTRIBUTE,
  boxFromPoints,
  childPick,
  clampBox,
  elementUnder,
  endAfterText,
  eventElement,
  firstInView,
  focusablesOf,
  isArea,
  isInOverlay,
  isOverlayEvent,
  labelOfElement,
  parentPick,
  pickableAt,
  placeNear,
  rangeRects,
  selectionCopy,
  stepIn,
  unionRect,
} from "@ayasofyazilim-clomerce/ui/lib/page-picker";

/** jsdom has no layout: a test gives an element the box it needs. */
function box(
  element: Element,
  left: number,
  top: number,
  width: number,
  height: number
) {
  (element as HTMLElement).getBoundingClientRect = () =>
    ({
      left,
      top,
      width,
      height,
      right: left + width,
      bottom: top + height,
      x: left,
      y: top,
      toJSON() {},
    }) as DOMRect;
}

function page(html: string): HTMLElement {
  document.body.innerHTML = html;
  const all = document.body.querySelectorAll("*");
  // Everything has a box unless a test says otherwise.
  all.forEach((element, index) => box(element, 0, index * 10, 100, 10));
  return document.body;
}

/** What the browser's hit test would answer at every point: the given elements, front to back, then the page. */
function hitTest(...elements: Element[]) {
  Object.defineProperty(document, "elementsFromPoint", {
    configurable: true,
    value: () => [...elements, document.body, document.documentElement],
  });
}

afterEach(() => {
  document.body.innerHTML = "";
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  delete (document as any).elementsFromPoint;
  document.getSelection()?.removeAllRanges();
});

describe("the tool's own interface", () => {
  it("is told by the attribute, from the element or anything inside it", () => {
    page(`<div ${OVERLAY_ATTRIBUTE}><button id="in">x</button></div><button id="out">y</button>`);
    expect(isInOverlay(document.getElementById("in"))).toBe(true);
    expect(isInOverlay(document.getElementById("out"))).toBe(false);
    expect(isInOverlay(null)).toBe(false);
  });

  it("is told for an event by where it went, and an event for the page is not", () => {
    page(`<div ${OVERLAY_ATTRIBUTE}><button id="in">x</button></div><button id="out">y</button>`);
    const seen: boolean[] = [];
    window.addEventListener("click", (event) => seen.push(isOverlayEvent(event)), true);
    document.getElementById("in")!.click();
    document.getElementById("out")!.click();
    expect(seen).toEqual([true, false]);
  });

  it("gives the element an event was aimed at", () => {
    page(`<p><span id="s">x</span></p>`);
    let found: Element | null = null;
    document.addEventListener("click", (event) => (found = eventElement(event)));
    document.getElementById("s")!.click();
    expect(found).toBe(document.getElementById("s"));
  });
});

describe("pickableAt", () => {
  it("is the front-most element that is drawn", () => {
    page(`<main><button id="b">Save</button></main>`);
    hitTest(document.getElementById("b")!);
    expect(pickableAt(5, 5)?.id).toBe("b");
  });

  it("is never the page itself or the tool's own interface", () => {
    page(`<div ${OVERLAY_ATTRIBUTE}><span id="o">bar</span></div><p id="p">text</p>`);
    hitTest(document.getElementById("o")!, document.getElementById("p")!);
    expect(pickableAt(5, 5)?.id).toBe("p");
    hitTest();
    expect(pickableAt(5, 5)).toBeNull();
  });

  it("skips what is not drawn, however it is hidden", () => {
    page(
      `<p id="none" style="display:none">a</p><p id="vis" style="visibility:hidden">b</p><p id="ok">c</p>`
    );
    hitTest(
      document.getElementById("none")!,
      document.getElementById("vis")!,
      document.getElementById("ok")!
    );
    expect(pickableAt(5, 5)?.id).toBe("ok");
  });

  it("is where an area was drawn, drawn or not, for `elementUnder`", () => {
    page(`<div ${OVERLAY_ATTRIBUTE}><i id="o"></i></div><p id="p" style="display:none">x</p>`);
    hitTest(document.getElementById("o")!, document.getElementById("p")!);
    expect(elementUnder(1, 1)?.id).toBe("p");
  });
});

describe("parentPick and childPick", () => {
  it("go to the nearest ancestor that is drawn and has a box, and never to html or body", () => {
    page(
      `<section id="s"><div id="hidden" style="display:none"><div id="boxless"><b id="x">x</b></div></div></section>`
    );
    box(document.getElementById("boxless")!, 0, 0, 0, 0);
    expect(parentPick(document.getElementById("x")!)?.id).toBe("s");
    expect(parentPick(document.getElementById("s")!)).toBeNull();
  });

  it("go to the first drawn child, looking into a child that has no box of its own", () => {
    page(
      `<ul id="u"><li id="gone" style="display:none">a</li><li id="wrap"><span id="deep">b</span></li><li id="last">c</li></ul>`
    );
    box(document.getElementById("wrap")!, 0, 0, 0, 0);
    expect(childPick(document.getElementById("u")!)?.id).toBe("deep");
    expect(childPick(document.getElementById("last")!)).toBeNull();
  });

  it("prefer the child that is under a point", () => {
    page(`<div id="d"><a id="a1">1</a><a id="a2">2</a></div>`);
    box(document.getElementById("a1")!, 0, 0, 50, 10);
    box(document.getElementById("a2")!, 50, 0, 50, 10);
    expect(childPick(document.getElementById("d")!, { x: 60, y: 5 })?.id).toBe("a2");
    expect(childPick(document.getElementById("d")!, { x: 900, y: 5 })?.id).toBe("a1");
  });

  it("never go into the tool's own interface", () => {
    page(`<div id="d"><div ${OVERLAY_ATTRIBUTE}><b id="o">o</b></div></div>`);
    expect(childPick(document.getElementById("d")!)).toBeNull();
  });
});

describe("the keyboard walk", () => {
  it("steps through what a person tabs to, in document order, and only what is drawn", () => {
    page(
      `<a href="#" id="a">a</a><button id="b" style="display:none">b</button><input id="i"><button id="c" disabled>c</button><div ${OVERLAY_ATTRIBUTE}><button id="o">o</button></div><input type="hidden" id="h"><div id="boxless" tabindex="0"></div>`
    );
    box(document.getElementById("boxless")!, 0, 0, 0, 0);
    expect(focusablesOf().map((element) => element.id)).toEqual(["a", "i", "c"]);
  });

  it("leaves out what is hidden from assistive technology, as the page behind a dialog is", () => {
    page(
      `<div aria-hidden="true"><button id="behind">behind</button></div><div role="dialog"><button id="in">in</button></div>`
    );
    expect(focusablesOf().map((element) => element.id)).toEqual(["in"]);
  });

  it("goes one step, and does not wrap", () => {
    page(`<a href="#" id="a">a</a><a href="#" id="b">b</a><a href="#" id="c">c</a>`);
    const list = focusablesOf();
    const [a, b, c] = list;
    expect(stepIn(list, a!, 1)).toBe(b);
    expect(stepIn(list, c!, -1)).toBe(b);
    expect(stepIn(list, c!, 1)).toBeNull();
    expect(stepIn(list, a!, -1)).toBeNull();
    expect(stepIn(list, null, 1)).toBe(a);
    expect(stepIn(list, null, -1)).toBe(c);
    expect(stepIn([], null, 1)).toBeNull();
  });

  it("goes from an element that is not in the list to its neighbours in the page", () => {
    page(`<a href="#" id="a">a</a><p id="p">x</p><a href="#" id="c">c</a>`);
    const list = focusablesOf();
    const p = document.getElementById("p")!;
    expect(stepIn(list, p, 1)?.id).toBe("c");
    expect(stepIn(list, p, -1)?.id).toBe("a");
  });

  it("starts at the first element that is in the window", () => {
    page(`<a href="#" id="a">a</a><a href="#" id="b">b</a>`);
    box(document.getElementById("a")!, 0, -500, 100, 10);
    box(document.getElementById("b")!, 0, 20, 100, 10);
    expect(firstInView(focusablesOf(), { w: 800, h: 600 })?.id).toBe("b");
    expect(firstInView([], { w: 800, h: 600 })).toBeNull();
  });
});

describe("what an outline is called", () => {
  it("is the role and the name, with the tag standing in for a missing role", () => {
    page(`<button id="b">Save</button><div id="d"></div>`);
    expect(labelOfElement(document.getElementById("b")!)).toBe('button "Save"');
    expect(labelOfElement(document.getElementById("d")!)).toBe("div");
  });

  it("does not read a field's value", () => {
    page(`<label>Name <input id="i" value="Jane Doe"></label>`);
    expect(labelOfElement(document.getElementById("i")!)).not.toContain("Jane");
  });
});

describe("boxes", () => {
  it("makes the rectangle between two corners, whichever way it was dragged", () => {
    expect(boxFromPoints({ x: 50, y: 40 }, { x: 10, y: 5 })).toEqual({
      x: 10,
      y: 5,
      w: 40,
      h: 35,
    });
  });

  it("cuts a box to the window", () => {
    expect(clampBox({ x: -20, y: 10, w: 60, h: 2000 }, { w: 800, h: 600 })).toEqual({
      x: 0,
      y: 10,
      w: 40,
      h: 590,
    });
    expect(clampBox({ x: 900, y: 10, w: 60, h: 20 }, { w: 800, h: 600 }).w).toBe(0);
  });

  it("takes a drag of eight pixels on both sides for an area, and less for a click", () => {
    expect(isArea({ x: 0, y: 0, w: 8, h: 8 })).toBe(true);
    expect(isArea({ x: 0, y: 0, w: 7, h: 40 })).toBe(false);
    expect(isArea({ x: 0, y: 0, w: 40, h: 3 })).toBe(false);
  });

  it("is the smallest box around several, leaving out empty ones", () => {
    expect(
      unionRect([
        { left: 10, top: 10, width: 20, height: 5 },
        { left: 5, top: 30, width: 10, height: 5 },
        { left: 500, top: 500, width: 0, height: 0 },
      ])
    ).toEqual({ left: 5, top: 10, width: 25, height: 25 });
    expect(unionRect([])).toBeNull();
  });
});

describe("placeNear", () => {
  const size = { w: 300, h: 200 };
  const win = { w: 1000, h: 800 };

  it("puts the box under the target when there is room", () => {
    expect(placeNear({ left: 100, top: 100, width: 50, height: 20 }, size, win)).toEqual({
      left: 100,
      top: 128,
    });
  });

  it("puts it over the target when there is no room under", () => {
    expect(placeNear({ left: 100, top: 700, width: 50, height: 20 }, size, win)).toEqual({
      left: 100,
      top: 492,
    });
  });

  it("keeps it inside the window sideways", () => {
    expect(placeNear({ left: 950, top: 100, width: 50, height: 20 }, size, win).left).toBe(692);
  });

  it("goes beside a target that is as tall as the window, on the side with more room", () => {
    const place = placeNear({ left: 600, top: 0, width: 300, height: 800 }, size, win);
    expect(place.left).toBe(292);
    expect(place.top).toBeGreaterThanOrEqual(8);
  });
});

describe("selectionCopy", () => {
  it("is a copy of the selection, which outlives it", () => {
    page(`<p id="p">Hello world</p>`);
    const text = document.getElementById("p")!.firstChild!;
    document.getSelection()!.setBaseAndExtent(text, 0, text, 5);
    const copy = selectionCopy();
    expect(copy?.toString()).toBe("Hello");
    document.getSelection()!.removeAllRanges();
    expect(copy?.toString()).toBe("Hello");
  });

  it("is nothing when there is no selection or it is inside the tool's own interface", () => {
    page(`<p id="p">Hello</p><div ${OVERLAY_ATTRIBUTE}><span id="o">bar text</span></div>`);
    expect(selectionCopy()).toBeNull();
    const inside = document.getElementById("o")!.firstChild!;
    document.getSelection()!.setBaseAndExtent(inside, 0, inside, 3);
    expect(selectionCopy()).toBeNull();
  });

  it("ends a triple click's selection after its text, not at the start of the next block", () => {
    page(
      `<div id="entries"><div><span>New</span><p id="first">First paragraph.</p></div>` +
        `<div id="second"><i id="icon"></i><span>Team</span><p>Second paragraph.</p></div></div>`
    );
    const first = document.getElementById("first")!.firstChild!;
    // What a triple click on the first paragraph selects in Chromium: its start, and the start of the next block.
    document
      .getSelection()!
      .setBaseAndExtent(first, 0, document.getElementById("second")!, 0);
    const copy = selectionCopy()!;
    expect(copy.endContainer).toBe(first);
    expect(copy.endOffset).toBe("First paragraph.".length);
    expect(copy.toString()).toBe("First paragraph.");
  });

  it("leaves an end that is inside text as it is, and skips text nobody sees", () => {
    page(
      `<p id="p">Hello world</p><p id="gone" style="display: none">hidden words</p><p id="next">Next</p>`
    );
    const text = document.getElementById("p")!.firstChild!;
    const inside = document.createRange();
    inside.setStart(text, 0);
    inside.setEnd(text, 5);
    expect(endAfterText(inside).endOffset).toBe(5);

    const across = document.createRange();
    across.setStart(text, 6);
    across.setEnd(document.getElementById("next")!, 0);
    const trimmed = endAfterText(across);
    expect(trimmed.endContainer).toBe(text);
    expect(trimmed.endOffset).toBe("Hello world".length);
  });

  it("leaves out the empty rectangle a range reports at the start of the next block", () => {
    page(`<p id="p">Hello</p>`);
    const range = document.createRange();
    range.selectNodeContents(document.getElementById("p")!);
    const rect = (left: number, top: number, width: number, height: number) =>
      ({ left, top, width, height }) as DOMRect;
    range.getClientRects = () =>
      [rect(10, 10, 80, 16), rect(10, 26, 40, 16), rect(10, 60, 0, 16)] as unknown as DOMRectList;
    expect(rangeRects(range)).toEqual([
      { left: 10, top: 10, width: 80, height: 16 },
      { left: 10, top: 26, width: 40, height: 16 },
    ]);
  });

  it("has no rectangles when the document has no layout", () => {
    page(`<p id="p">Hello</p>`);
    const range = document.createRange();
    range.selectNodeContents(document.getElementById("p")!);
    range.getClientRects = () => [] as unknown as DOMRectList;
    expect(rangeRects(range)).toEqual([]);
  });
});
