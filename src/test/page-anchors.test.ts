import {
  describeArea,
  describeElement,
  describeRange,
  looksGenerated,
  looksPersonal,
  rangeRefusal,
  scrollContainerOf,
  toScrollerBox,
  toWindowBox,
  type Box,
  type TextAnchor,
} from "@ayasofyazilim-clomerce/ui/lib/page-anchors";
import * as pageAnchors from "@ayasofyazilim-clomerce/ui/lib/page-anchors";

// ---------------------------------------------------------------------------------------------------------------------
// jsdom has no layout. These helpers give the fixture elements the boxes and the scrolling a browser would.
// ---------------------------------------------------------------------------------------------------------------------

function rect(left: number, top: number, width: number, height: number) {
  return {
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    x: left,
    y: top,
    toJSON: () => ({}),
  } as DOMRect;
}

function define(element: Element, name: string, value: unknown) {
  Object.defineProperty(element, name, {
    value,
    writable: true,
    configurable: true,
  });
}

/** Makes an element a scroller: it has content bigger than its box, and a scroll position the test can change. */
function makeScroller(
  element: HTMLElement,
  box: Box,
  content: { w?: number; h?: number } = {}
) {
  element.style.overflowY = "auto";
  define(element, "scrollTop", 0);
  define(element, "scrollLeft", 0);
  define(element, "clientHeight", box.h);
  define(element, "clientWidth", box.w);
  define(element, "scrollHeight", content.h ?? box.h * 4);
  define(element, "scrollWidth", content.w ?? box.w);
  element.getBoundingClientRect = () => rect(box.x, box.y, box.w, box.h);
}

/** Puts an element at a position in a scroller's content; its window box follows the scroller's scroll position. */
function place(element: Element, scroller: HTMLElement, box: Box) {
  element.getBoundingClientRect = () => {
    const outer = scroller.getBoundingClientRect();
    return rect(
      outer.left + scroller.clientLeft + box.x - scroller.scrollLeft,
      outer.top + scroller.clientTop + box.y - scroller.scrollTop,
      box.w,
      box.h
    );
  };
}

/** Puts an element at a fixed position in the window. */
function pin(element: Element, box: Box) {
  element.getBoundingClientRect = () => rect(box.x, box.y, box.w, box.h);
}

function scrollTo(scroller: HTMLElement, top: number) {
  (scroller as unknown as { scrollTop: number }).scrollTop = top;
}

const MAIN: Box = { x: 0, y: 60, w: 1200, h: 600 };

const PAGE = `
  <header data-testid="app-header"><h1>Orders</h1></header>
  <main data-testid="content" id="main">
    <h2 id="open-orders">Open orders</h2>
    <section aria-label="Summary" id="summary">
      <article aria-label="Open" data-testid="card-open" class="flex gap-2 p-4"><span id="open-count">3</span></article>
      <article aria-label="Late" data-testid="card-late" class="flex gap-2 p-4">1</article>
      <article aria-label="Done" data-testid="card-done" class="flex gap-2 p-4">9</article>
    </section>
    <table data-testid="orders-table">
      <caption>Orders</caption>
      <thead><tr><th>Order</th><th>Due date</th><th>Status</th></tr></thead>
      <tbody>
        <tr><td>Invoice 12</td><td data-testid="order-due-date">29 Dec 2026</td><td id="status-12">Valid</td></tr>
        <tr><td>Invoice 13</td><td>30 Dec 2026</td><td>Late</td></tr>
      </tbody>
    </table>
    <form aria-label="Delivery" id="delivery">
      <label for="address">Address</label><input id="address" value="1 Secret Road">
      <button type="submit" id="save">Save</button>
    </form>
    <p id="para">Delivery address: Valid until 1 Jan. Can be changed.</p>
  </main>
`;

interface Fixture {
  main: HTMLElement;
  card: (name: string) => HTMLElement;
  dueDate: HTMLElement;
  save: HTMLElement;
  para: HTMLElement;
}

function buildPage(html = PAGE): Fixture {
  document.body.innerHTML = html;
  const main = document.getElementById("main") as HTMLElement;
  makeScroller(main, MAIN, { h: 2400 });
  const card = (name: string) =>
    document.querySelector(`[aria-label="${name}"]`) as HTMLElement;
  place(card("Open"), main, { x: 440, y: 52, w: 150, h: 70 });
  place(card("Late"), main, { x: 600, y: 52, w: 150, h: 70 });
  place(card("Done"), main, { x: 760, y: 52, w: 150, h: 70 });
  const dueDate = document.querySelector(
    '[data-testid="order-due-date"]'
  ) as HTMLElement;
  place(dueDate, main, { x: 300, y: 200, w: 120, h: 24 });
  const save = document.getElementById("save") as HTMLElement;
  place(save, main, { x: 100, y: 400, w: 60, h: 28 });
  const para = document.getElementById("para") as HTMLElement;
  place(para, main, { x: 20, y: 460, w: 600, h: 20 });
  place(document.getElementById("open-orders") as Element, main, {
    x: 20,
    y: 20,
    w: 300,
    h: 30,
  });
  return { main, card, dueDate, save, para };
}

function textRange(
  element: Element,
  text: string,
  occurrence = 0
): Range {
  const walker = document.createTreeWalker(element, 4);
  let seen = 0;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    let from = 0;
    for (;;) {
      const at = (node as Text).data.indexOf(text, from);
      if (at === -1) break;
      if (seen === occurrence) {
        const range = document.createRange();
        range.setStart(node, at);
        range.setEnd(node, at + text.length);
        return range;
      }
      seen++;
      from = at + 1;
    }
  }
  throw new Error(`No text ${text}`);
}

function between(
  start: Node,
  startOffset: number,
  end: Node,
  endOffset: number
): Range {
  const range = document.createRange();
  range.setStart(start, startOffset);
  range.setEnd(end, endOffset);
  return range;
}

afterEach(() => {
  document.body.innerHTML = "";
  delete (document as unknown as Record<string, unknown>).elementsFromPoint;
  delete (Range.prototype as unknown as Record<string, unknown>)
    .getBoundingClientRect;
  delete (window as unknown as Record<string, unknown>).scrollY;
  delete (window as unknown as Record<string, unknown>).scrollX;
});

// ---------------------------------------------------------------------------------------------------------------------

describe("what the module offers", () => {
  it("exports exactly these names: a function added, renamed or brought back is a change made on purpose", () => {
    expect(Object.keys(pageAnchors).sort()).toEqual([
      "MAX_IDENTIFIER_LENGTH",
      "describeArea",
      "describeElement",
      "describeRange",
      "findAnchor",
      "idSelector",
      "isAreaAnchor",
      "isTextAnchor",
      "looksGenerated",
      "looksPersonal",
      "rangeRefusal",
      "scrollContainerOf",
      "toScrollerBox",
      "toWindowBox",
    ]);
  });

  it("writes exactly these keys in an element anchor, its place and its test id, and no flag about being looked up again", () => {
    document.body.innerHTML = '<main><button id="only" data-testid="save-it">Save</button></main>';
    const element = describeElement(document.getElementById("only") as Element);
    expect(Object.keys(element).sort()).toEqual(["box", "context", "id", "name", "nameUnique", "scroller", "selector", "testId", "text", "windowBox"]);
    expect(Object.keys(element.context).sort()).toEqual(["column", "heading", "landmark", "within"]);
    expect(Object.keys(element.box).sort()).toEqual(["h", "w", "x", "y"]);
    // The test id flag says the test id was on one element, when it was described.
    expect(element.testId).toEqual({ id: "save-it", inside: false, unique: true });
    expect(Object.keys(element.testId as object).sort()).toEqual(["id", "inside", "unique"]);
    document.body.innerHTML = '<main><button>Save</button></main>';
    const bare = describeElement(document.querySelector("button") as Element);
    expect(Object.keys(bare).sort()).toEqual(["box", "context", "id", "name", "nameUnique", "scroller", "selector", "testId", "text", "windowBox"]);
    expect(bare.testId).toBeNull();
  });

  it("writes exactly these keys in a text anchor, and `truncated` only for a quote that was cut", () => {
    document.body.innerHTML = `<main><p id="para">Pay by card today</p><p id="long">${"word ".repeat(80)}</p></main>`;
    const short = describeRange(textRange(document.getElementById("para") as Element, "card")) as TextAnchor;
    expect(short.quote).toBe("card");
    expect(Object.keys(short).sort()).toEqual(["block", "box", "prefix", "quote", "scroller", "suffix", "unique", "uniqueInBlock", "windowBox"]);
    expect(Object.keys(short.box).sort()).toEqual(["h", "w", "x", "y"]);
    const whole = describeRange(textRange(document.getElementById("para") as Element, "Pay by card today")) as TextAnchor;
    expect(Object.keys(whole).sort()).toEqual(["block", "box", "prefix", "quote", "scroller", "suffix", "unique", "uniqueInBlock", "windowBox"]);
    const range = document.createRange();
    range.selectNodeContents(document.getElementById("long") as Element);
    const cut = describeRange(range) as TextAnchor;
    expect(cut.truncated).toBe(true);
    expect(Object.keys(cut).sort()).toEqual(["block", "box", "prefix", "quote", "scroller", "suffix", "truncated", "windowBox"]);
  });

  it("writes exactly these keys in an area anchor", () => {
    document.body.innerHTML = '<main><button id="only">Save</button></main>';
    const area = describeArea({ x: 0, y: 0, w: 100, h: 40 });
    expect(Object.keys(area).sort()).toEqual(["box", "covers", "scroller", "windowBox"]);
    expect(Object.keys(area.box).sort()).toEqual(["h", "w", "x", "y"]);
    expect(Object.keys(area.windowBox).sort()).toEqual(["h", "w", "x", "y"]);
  });
});

describe("scrollContainerOf", () => {
  it("finds the nearest ancestor that scrolls", () => {
    const { main, dueDate } = buildPage();
    expect(scrollContainerOf(dueDate)).toBe(main);
  });

  it("does not count an element that cannot scroll, whatever its overflow says", () => {
    document.body.innerHTML = `
      <div id="outer"><div id="inner"><span id="leaf">x</span></div></div>`;
    const outer = document.getElementById("outer") as HTMLElement;
    const inner = document.getElementById("inner") as HTMLElement;
    makeScroller(outer, { x: 0, y: 0, w: 100, h: 100 });
    makeScroller(inner, { x: 0, y: 0, w: 100, h: 100 }, { h: 100 });
    const leaf = document.getElementById("leaf") as HTMLElement;
    expect(scrollContainerOf(leaf)).toBe(outer);
  });

  it("does not count overflow hidden or visible", () => {
    document.body.innerHTML = '<div id="a" style="overflow:hidden"><span id="leaf">x</span></div>';
    const a = document.getElementById("a") as HTMLElement;
    define(a, "scrollHeight", 500);
    define(a, "clientHeight", 100);
    expect(scrollContainerOf(document.getElementById("leaf") as Element)).toBeNull();
  });

  it("counts a container that scrolls sideways only", () => {
    document.body.innerHTML = '<div id="a" style="overflow-x:scroll"><span id="leaf">x</span></div>';
    const a = document.getElementById("a") as HTMLElement;
    define(a, "scrollWidth", 500);
    define(a, "clientWidth", 100);
    expect(scrollContainerOf(document.getElementById("leaf") as Element)).toBe(a);
  });

  it("returns null when only the window scrolls, and the body is never a container", () => {
    document.body.innerHTML = '<p id="p">x</p>';
    document.body.style.overflow = "auto";
    define(document.body, "scrollHeight", 5000);
    define(document.body, "clientHeight", 100);
    expect(scrollContainerOf(document.getElementById("p") as Element)).toBeNull();
    document.body.style.overflow = "";
  });

  it("starts at the element itself when asked", () => {
    const { main } = buildPage();
    expect(scrollContainerOf(main)).toBeNull();
    expect(scrollContainerOf(main, { includeSelf: true })).toBe(main);
  });
});

describe("boxes between the window and a scroller's content", () => {
  it("adds the scroll offset and takes the scroller's position off", () => {
    const { main } = buildPage();
    scrollTo(main, 300);
    expect(toScrollerBox(rect(440, 112, 150, 70), main)).toEqual({
      x: 440,
      y: 112 - 60 + 300,
      w: 150,
      h: 70,
    });
  });

  it("is undone by toWindowBox, whatever the scroll offset", () => {
    const { main } = buildPage();
    scrollTo(main, 300);
    const content = toScrollerBox(rect(440, 112, 150, 70), main);
    scrollTo(main, 500);
    expect(toWindowBox(content, main)).toEqual({ x: 440, y: 112 - 200, w: 150, h: 70 });
  });

  it("takes the scroller's border into account", () => {
    document.body.innerHTML = '<div id="a"></div>';
    const a = document.getElementById("a") as HTMLElement;
    makeScroller(a, { x: 10, y: 20, w: 100, h: 100 });
    define(a, "clientLeft", 2);
    define(a, "clientTop", 3);
    expect(toScrollerBox(rect(12, 23, 10, 10), a)).toEqual({ x: 0, y: 0, w: 10, h: 10 });
  });

  it("uses the window's scroll offset for the window", () => {
    Object.defineProperty(window, "scrollY", { value: 40, configurable: true });
    Object.defineProperty(window, "scrollX", { value: 5, configurable: true });
    expect(toScrollerBox(rect(10, 10, 20, 20), null)).toEqual({ x: 15, y: 50, w: 20, h: 20 });
    expect(toWindowBox({ x: 15, y: 50, w: 20, h: 20 }, null)).toEqual({ x: 10, y: 10, w: 20, h: 20 });
  });

  it("rounds, and never gives -0", () => {
    document.body.innerHTML = "<div id='a'></div>";
    const box = toScrollerBox(rect(-0.2, 0.4, 10.6, 10.4), null);
    expect(box).toEqual({ x: 0, y: 0, w: 11, h: 10 });
    expect(Object.is(box.x, -0)).toBe(false);
  });
});

describe("looksGenerated", () => {
  it.each([
    ":r1:",
    "radix-:r2:",
    "«r3»",
    "_r_0_",
    "_R_1_",
    "_app-r_2_",
    "_R_1H2_",
    "12345",
    "3f2504e0-4f89-11d3-9a0c-0305e82c3301",
    "a1b2c3d4e5f6",
    "headlessui-menu-button-0a1b2c3d",
  ])("%s is generated", (id) => {
    expect(looksGenerated(id)).toBe(true);
  });

  it.each(["save", "order-due-date", "main-content", "row_2", "price", "form1", "deadbeef"])(
    "%s is stable",
    (id) => {
      expect(looksGenerated(id)).toBe(false);
    }
  );
});

describe("describeElement", () => {
  it("describes a table cell: name, test id, selector, text, box, scroller and where it sits", () => {
    const { main, dueDate } = buildPage();
    scrollTo(main, 300);
    const anchor = describeElement(dueDate);
    expect(anchor).toEqual({
      name: 'cell "29 Dec 2026"',
      testId: { id: "order-due-date", inside: false, unique: true },
      id: null,
      nameUnique: true,
      selector: '[data-testid="order-due-date"]',
      text: "29 Dec 2026",
      box: { x: 300, y: 200, w: 120, h: 24 },
      windowBox: { x: 300, y: -40, w: 120, h: 24 },
      scroller: '[data-testid="content"]',
      context: {
        heading: "Open orders",
        landmark: "main",
        within: 'table "Orders"',
        column: "Due date",
      },
    });
  });

  it("stores the box relative to the scroller's content, so it does not change when the content scrolls", () => {
    const { main, dueDate } = buildPage();
    scrollTo(main, 0);
    const before = describeElement(dueDate).box;
    scrollTo(main, 450);
    const after = describeElement(dueDate).box;
    expect(after).toEqual(before);
  });

  it("keeps where it was in the window too, which moves when the content scrolls (the box above does not)", () => {
    const { main, dueDate } = buildPage();
    scrollTo(main, 0);
    const before = describeElement(dueDate);
    scrollTo(main, 450);
    const after = describeElement(dueDate);
    expect(after.box).toEqual(before.box);
    expect(before.windowBox).toBeDefined();
    expect(after.windowBox?.y).toBe((before.windowBox as { y: number }).y - 450);
    expect(after.windowBox?.x).toBe((before.windowBox as { x: number }).x);
  });

  it("says where it sits: the heading above, the landmark and the named container around it", () => {
    document.body.innerHTML = `
      <nav aria-label="Primary"><h2>Menu</h2></nav>
      <main><h2>Delivery</h2><form aria-label="Order"><button id="save">Save</button></form></main>`;
    const anchor = describeElement(document.getElementById("save") as Element);
    expect(anchor.context).toEqual({
      heading: "Delivery",
      // A named form is a landmark, so it is the nearest one and the nearest named container as well.
      landmark: 'form "Order"',
      within: 'form "Order"',
      column: null,
    });
  });

  it("holds a test id from an ancestor up to three levels up, marked inside", () => {
    const { card } = buildPage();
    const count = document.getElementById("open-count") as Element;
    expect(card("Open")).toBeDefined();
    expect(describeElement(count).testId).toEqual({
      id: "card-open",
      inside: true,
      unique: true,
    });

    document.body.innerHTML = `
      <div data-testid="far"><div><div><div><span id="deep">x</span></div></div></div></div>
      <div data-testid="near"><div><div><span id="level3">x</span></div></div></div>`;
    expect(describeElement(document.getElementById("deep") as Element).testId).toBeNull();
    expect(describeElement(document.getElementById("level3") as Element).testId).toEqual({
      id: "near",
      inside: true,
      unique: true,
    });
  });

  it("keeps a stable id and drops a generated one", () => {
    document.body.innerHTML = `
      <button id="save-order">Save</button>
      <button id=":r1:">Generated</button>
      <button id="_r_4_">Newer</button>`;
    const buttons = Array.from(document.querySelectorAll("button"));
    expect(describeElement(buttons[0] as Element).id).toBe("save-order");
    expect(describeElement(buttons[0] as Element).selector).toBe("#save-order");
    expect(describeElement(buttons[1] as Element).id).toBeNull();
    expect(describeElement(buttons[2] as Element).id).toBeNull();
    expect(describeElement(buttons[1] as Element).selector ?? "").not.toContain(":r1:");
  });

  describe("the selector", () => {
    it("matches only the element, and is never made of classes", () => {
      document.body.innerHTML = `
        <div class="flex gap-2 p-4"><span class="text-sm font-bold">one</span></div>
        <div class="flex gap-2 p-4"><button class="btn">Other</button><button type="submit" name="save" class="rounded-md px-3 btn-primary">Save</button></div>`;
      const button = document.querySelector("[name=save]") as Element;
      const { selector } = describeElement(button);
      expect(selector).toBe('button[name="save"]');
      expect(selector).not.toMatch(/\.|flex|btn|rounded/);
      expect(document.querySelectorAll(selector as string)).toHaveLength(1);
    });

    it("tries the shortest first and takes more hops only when it has to", () => {
      document.body.innerHTML = `
        <form aria-label="One"><button type="submit">Save</button></form>
        <form aria-label="Two"><button type="submit">Save</button></form>`;
      const second = document.querySelectorAll("button")[1] as Element;
      const { selector } = describeElement(second);
      expect(selector).toBe('form[aria-label="Two"] > button[type="submit"]');
      expect(document.querySelector(selector as string)).toBe(second);
    });

    it("goes through the nearest ancestor that has a test id or a stable id", () => {
      document.body.innerHTML = `
        <div data-testid="a"><div><div><span>x</span></div></div></div>
        <div data-testid="b"><div><div><span id="target">x</span></div></div></div>`;
      const target = document.getElementById("target") as Element;
      const { selector } = describeElement(target);
      expect(selector).toBe("#target");

      document.body.innerHTML = `
        <div data-testid="a"><div><div><span>x</span></div></div></div>
        <div data-testid="b"><div><div><span>x</span></div></div></div>`;
      const second = document.querySelectorAll("span")[1] as Element;
      expect(describeElement(second).selector).toBe('[data-testid="b"] span');
    });

    it("is null when no selector of at most four hops names only this element", () => {
      document.body.innerHTML = `
        <div><div><div><div><div><span id="a-1">x</span></div></div></div></div></div>
        <div><div><div><div><div><span>x</span></div></div></div></div></div>
        <div><div><div><div><div><span>x</span></div></div></div></div></div>`;
      const spans = document.querySelectorAll("span");
      expect(describeElement(spans[1] as Element).selector).toBeNull();
    });

    it("quotes values that hold quotes and backslashes", () => {
      document.body.innerHTML = "<div id='host'></div>";
      const host = document.getElementById("host") as HTMLElement;
      const button = document.createElement("button");
      button.setAttribute("data-testid", 'say "hi" \\ now');
      host.append(button, document.createElement("button"));
      const { selector } = describeElement(button);
      expect(document.querySelector(selector as string)).toBe(button);
    });

    it("does not use :nth-child or any position", () => {
      document.body.innerHTML = "<ul><li>a</li><li>b</li><li>c</li></ul>";
      const { selector } = describeElement(document.querySelectorAll("li")[1] as Element);
      expect(selector).toBeNull();
    });

    it("uses another test id attribute when asked", () => {
      document.body.innerHTML = '<button data-qa="save">Save</button>';
      const anchor = describeElement(document.querySelector("button") as Element, {
        testIdAttribute: "data-qa",
      });
      expect(anchor.testId).toEqual({ id: "save", inside: false, unique: true });
      expect(anchor.selector).toBe('[data-qa="save"]');
    });

    it("is null for an element in a shadow tree, which a page query cannot reach", () => {
      document.body.innerHTML = "<div id='host'></div>";
      const shadow = (document.getElementById("host") as HTMLElement).attachShadow({
        mode: "open",
      });
      shadow.innerHTML = '<button id="in-shadow" data-testid="x">Save</button>';
      const anchor = describeElement(shadow.getElementById("in-shadow") as Element);
      expect(anchor.selector).toBeNull();
      expect(anchor.id).toBeNull();
      expect(anchor.name).toBe('button "Save"');
    });
  });

  describe("what it never reads", () => {
    it("never gives the value of a field, in the name, the text or the selector", () => {
      document.body.innerHTML = `
        <label for="a">Address</label><input id="a" value="1 Secret Road">
        <textarea id="b" aria-label="Comment">Secret comment</textarea>
        <select id="c" aria-label="Country"><option selected>Secret country</option></select>
        <div id="d" contenteditable aria-label="Notes">Secret notes</div>`;
      for (const id of ["a", "b", "c", "d"]) {
        const anchor = describeElement(document.getElementById(id) as Element);
        expect(JSON.stringify(anchor)).not.toMatch(/Secret/);
        expect(anchor.text).toBe("");
      }
      expect(describeElement(document.getElementById("a") as Element).name).toBe(
        'textbox "Address"'
      );
    });

    it("hides a private region: the name and text are [hidden], and no attribute value is used", () => {
      document.body.innerHTML = `
        <div data-feedback-private id="region">
          <span id="who" aria-label="Sample Customer" title="Sample Customer" name="sample-customer" role="note">Sample Customer</span>
          <span id="named" id-x="" data-testid="customer-name">Sample Customer</span>
        </div>
        <span>x</span>`;
      const who = describeElement(document.getElementById("who") as Element);
      expect(who.name).toBe('note "[hidden]"');
      expect(who.text).toBe("[hidden]");
      expect(who.id).toBeNull();
      expect(JSON.stringify(who)).not.toMatch(/sample/i);

      const named = describeElement(document.getElementById("named") as Element);
      expect(named.name).toBe('span "[hidden]"');
      // A test id is written by the app and can carry data (a row named after a person): no test id, no selector.
      expect(named.testId).toBeNull();
      expect(named.selector).toBeNull();
      expect(JSON.stringify(named)).not.toMatch(/Sample|customer-name/);
    });

    it("gives no test id and no selector for anything inside a private region, even from an ancestor's test id", () => {
      document.body.innerHTML = `
        <section data-feedback-private data-testid="row-someone@example.test">
          <span id="inner">x</span>
        </section>
        <div data-testid="plain"><span id="outer">y</span></div>`;
      const inner = describeElement(document.getElementById("inner") as Element);
      expect(inner.testId).toBeNull();
      expect(inner.selector).toBeNull();
      expect(JSON.stringify(inner)).not.toMatch(/someone/);
      const region = describeElement(document.querySelector("[data-feedback-private]") as Element);
      expect(region.testId).toBeNull();
      expect(region.selector).toBeNull();
      expect(JSON.stringify(region)).not.toMatch(/someone/);
      // An element outside one still has them.
      const outer = describeElement(document.getElementById("outer") as Element);
      expect(outer.testId).toEqual({ id: "plain", inside: true, unique: true });
      expect(outer.selector).not.toBeNull();
    });

    it("does not name a private scroller by its test id", () => {
      document.body.innerHTML = `
        <div data-feedback-private data-testid="panel-someone@example.test" id="scroller">
          <button id="b">Save</button>
        </div>`;
      const scroller = document.getElementById("scroller") as HTMLElement;
      Object.defineProperty(scroller, "scrollHeight", { value: 900, configurable: true });
      Object.defineProperty(scroller, "clientHeight", { value: 300, configurable: true });
      scroller.style.overflowY = "auto";
      const anchor = describeElement(document.getElementById("b") as Element);
      expect(JSON.stringify(anchor)).not.toMatch(/someone/);
    });

    it("does not use the id or the aria-label of a private element in its selector", () => {
      document.body.innerHTML = `
        <div data-feedback-private>
          <span id="sample-customer-id" aria-label="Sample Customer">a</span><span id="sample-customer-2" aria-label="Sample Customer">b</span>
        </div>`;
      const anchor = describeElement(document.getElementById("sample-customer-id") as Element);
      expect(anchor.selector).toBeNull();
      expect(anchor.id).toBeNull();
    });
  });
});

describe("describeRange", () => {
  it("describes a piece of text: the quote, the words around it and the block", () => {
    const { para } = buildPage();
    const anchor = describeRange(textRange(para, "Valid until")) as TextAnchor;
    expect(anchor).toEqual({
      quote: "Valid until",
      prefix: "Delivery address: ",
      suffix: " 1 Jan. Can be changed.",
      block: "#para",
      unique: true,
      uniqueInBlock: true,
      box: { x: 20, y: 460, w: 600, h: 20 },
      windowBox: { x: 20, y: 520, w: 600, h: 20 },
      scroller: '[data-testid="content"]',
    });
  });

  it("keeps a quote that crosses element boundaries, and collapses white space", () => {
    document.body.innerHTML = `
      <p id="p">Status:
        <b>Va</b><i>lid</i>
        until   tomorrow</p>`;
    const p = document.getElementById("p") as Element;
    const range = between(
      (p.querySelector("b") as Element).firstChild as Node,
      0,
      p.lastChild as Node,
      (p.lastChild as Text).data.length
    );
    const anchor = describeRange(range) as TextAnchor;
    expect(anchor.quote).toBe("Valid until tomorrow");
    expect(anchor.prefix).toBe("Status: ");
    expect(anchor.suffix).toBe("");
  });

  it("takes at most 32 characters either side, and only from the same block", () => {
    document.body.innerHTML = `
      <div id="d"><p>Heading before this</p>
      <p id="p">${"a".repeat(50)} MIDDLE ${"b".repeat(50)}</p>
      <p>Paragraph after this</p></div>`;
    const p = document.getElementById("p") as Element;
    const anchor = describeRange(textRange(p, "MIDDLE")) as TextAnchor;
    expect(anchor.prefix).toBe(`${"a".repeat(31)} `);
    expect(anchor.prefix).toHaveLength(32);
    expect(anchor.suffix).toBe(` ${"b".repeat(31)}`);

    const first = describeRange(textRange(p, "a".repeat(5))) as TextAnchor;
    expect(first.prefix).toBe("");
    const last = describeRange(textRange(p, "b".repeat(5), 45)) as TextAnchor;
    expect(last.suffix).toBe("");
    expect(`${first.prefix}${first.suffix}`).not.toMatch(/Heading|Paragraph/);
  });

  it("takes the words around a quote that crosses blocks from the block each end is in, not from further away", () => {
    document.body.innerHTML = `
      <div id="d"><p>Zero zero zero zero zero zero zero zero zero zero</p>
      <p id="one">Before one two</p>
      <p id="two">three four after</p>
      <p>Last last last last last last last last last last last last</p></div>`;
    const one = document.getElementById("one") as Element;
    const two = document.getElementById("two") as Element;
    const range = between(one.firstChild as Node, 11, two.firstChild as Node, 5);
    const anchor = describeRange(range) as TextAnchor;
    expect(anchor.quote).toBe("two three");
    expect(anchor.prefix).toBe("Before one ");
    expect(anchor.suffix).toBe(" four after");
    expect(anchor.block).toBe("#d");
  });

  it("cuts a long quote to 300 characters, says so, and takes the suffix from right after what it kept", () => {
    const text = Array.from({ length: 120 }, (_, index) => `w${String(index).padStart(3, "0")}`).join(" ");
    document.body.innerHTML = `<p id="p">${text}</p>`;
    const p = document.getElementById("p") as Element;
    const range = between(p.firstChild as Node, 0, p.firstChild as Node, text.length);
    const anchor = describeRange(range) as TextAnchor;
    // At most 300: a space at the cut is not kept.
    expect(anchor.quote.length).toBeLessThanOrEqual(300);
    expect(anchor.quote.length).toBeGreaterThan(290);
    expect(anchor.truncated).toBe(true);
    expect(text.startsWith(anchor.quote)).toBe(true);
    expect(anchor.suffix).toBe(text.slice(anchor.quote.length, anchor.quote.length + 32));
    expect(anchor.suffix.trim()).not.toBe("");
  });

  it("leaves text out of the words around it when it is hidden, private or in a field", () => {
    document.body.innerHTML = `
      <p id="p">Before <span style="display:none">HIDDEN</span><span data-feedback-private>Sample Customer</span><textarea>Typed secret</textarea><span hidden>GONE</span> TARGET <span data-feedback-private>Sample Customer</span> after</p>`;
    const p = document.getElementById("p") as Element;
    const anchor = describeRange(textRange(p, "TARGET")) as TextAnchor;
    expect(anchor.prefix).toBe("Before ");
    expect(anchor.suffix).toBe(" after");
    expect(JSON.stringify(anchor)).not.toMatch(/Sample|HIDDEN|GONE|secret/);
  });

  it("gives null for an empty selection, and for a selection of only white space", () => {
    document.body.innerHTML = '<p id="p">a   <b> </b>  b</p>';
    const p = document.getElementById("p") as Element;
    const collapsed = document.createRange();
    collapsed.setStart(p.firstChild as Node, 1);
    collapsed.collapse(true);
    expect(rangeRefusal(collapsed)).toBe("empty");
    expect(describeRange(collapsed)).toBeNull();
    expect(describeRange(textRange(p, "   "))).toBeNull();
  });

  describe("refuses what it must not read", () => {
    it("refuses a selection in a text area, a content-editable region or a custom textbox", () => {
      document.body.innerHTML = `
        <textarea id="a">Typed secret</textarea>
        <div id="b" contenteditable="true">Typed secret</div>
        <div id="c" role="textbox">Typed secret</div>
        <p id="d">Typed <span contenteditable>inner secret</span> text</p>`;
      for (const id of ["a", "b", "c"]) {
        const range = textRange(document.getElementById(id) as Element, "secret");
        expect(rangeRefusal(range)).toBe("field");
        expect(describeRange(range)).toBeNull();
      }
      const d = document.getElementById("d") as Element;
      expect(describeRange(textRange(d, "inner secret"))).toBeNull();
    });

    it("refuses a selection that has a field between its two ends", () => {
      document.body.innerHTML =
        '<p id="p">Start <select><option>Secret option</option></select> end</p>';
      const p = document.getElementById("p") as Element;
      const range = between(p.firstChild as Node, 0, p.lastChild as Node, 4);
      expect(rangeRefusal(range)).toBe("field");
      expect(describeRange(range)).toBeNull();
    });

    it("refuses a selection that starts, ends or runs through a private region", () => {
      document.body.innerHTML = `
        <div id="d"><p id="p1">One two</p>
        <p id="p2" data-feedback-private>Sample Customer</p>
        <p id="p3">Three four</p></div>`;
      const p1 = document.getElementById("p1") as Element;
      const p2 = document.getElementById("p2") as Element;
      const p3 = document.getElementById("p3") as Element;
      expect(rangeRefusal(textRange(p2, "Sample"))).toBe("private");
      expect(rangeRefusal(between(p1.firstChild as Node, 2, p2.firstChild as Node, 2))).toBe("private");
      expect(rangeRefusal(between(p2.firstChild as Node, 2, p3.firstChild as Node, 2))).toBe("private");
      const across = between(p1.firstChild as Node, 2, p3.firstChild as Node, 2);
      expect(rangeRefusal(across)).toBe("private");
      expect(describeRange(across)).toBeNull();
      // Next to it, but not touching: fine.
      expect(describeRange(textRange(p1, "One"))).not.toBeNull();
      expect(describeRange(textRange(p3, "Three"))).not.toBeNull();
    });

    it("refuses a selection inside a shadow tree", () => {
      document.body.innerHTML = "<div id='host'></div>";
      const shadow = (document.getElementById("host") as HTMLElement).attachShadow({
        mode: "open",
      });
      shadow.innerHTML = "<p>Hello shadow world</p>";
      const range = textRange(shadow.querySelector("p") as Element, "shadow");
      expect(rangeRefusal(range)).toBe("shadow");
      expect(describeRange(range)).toBeNull();
    });
  });

  it("uses the range's own box when the browser has one, and the block's otherwise", () => {
    const { para } = buildPage();
    Object.defineProperty(Range.prototype, "getBoundingClientRect", {
      value: () => rect(100, 520, 80, 16),
      configurable: true,
    });
    const anchor = describeRange(textRange(para, "Valid")) as TextAnchor;
    expect(anchor.box).toEqual({ x: 100, y: 520 - 60, w: 80, h: 16 });
  });

  it("has no block when the nearest block cannot be named", () => {
    document.body.innerHTML = "<p>one</p><p>one</p>";
    const anchor = describeRange(textRange(document.querySelectorAll("p")[1] as Element, "one")) as TextAnchor;
    expect(anchor.block).toBeNull();
  });
});

describe("describeArea", () => {
  function underPoint(...stack: Element[]) {
    Object.defineProperty(document, "elementsFromPoint", {
      value: () => stack,
      configurable: true,
    });
  }

  it("holds the scroller, the box in its content, the window box and what it covers", () => {
    const { main, card } = buildPage();
    scrollTo(main, 300);
    // The cards stay where they were in the window: 112 down, 60 below the scroller's top, 300 scrolled.
    for (const [name, x] of [["Open", 440], ["Late", 600], ["Done", 760]] as const) {
      place(card(name), main, { x, y: 112 - 60 + 300, w: 150, h: 70 });
    }
    underPoint(document.getElementById("summary") as Element, main, document.body);
    const anchor = describeArea({ x: 434, y: 108, w: 490, h: 82 }, document);
    expect(anchor).toEqual({
      scroller: '[data-testid="content"]',
      box: { x: 434, y: 108 - 60 + 300, w: 490, h: 82 },
      windowBox: { x: 434, y: 108, w: 490, h: 82 },
      covers: ['article "Open"', 'article "Late"', 'article "Done"'],
    });
  });

  it("is on the window when nothing scrolls under it, or the browser cannot say", () => {
    document.body.innerHTML = '<p id="p">x</p>';
    expect(describeArea({ x: 1, y: 2, w: 3, h: 4 }, document).scroller).toBe("window");
    underPoint(document.getElementById("p") as Element, document.body);
    const anchor = describeArea({ x: 1.4, y: 2.6, w: 3, h: 4 }, document);
    expect(anchor.scroller).toBe("window");
    expect(anchor.box).toEqual({ x: 1, y: 3, w: 3, h: 4 });
  });

  it("ignores elements the caller asks it to, such as its own overlay, when looking under the point", () => {
    const { main } = buildPage();
    document.body.insertAdjacentHTML("beforeend", '<div id="overlay"></div>');
    const overlay = document.getElementById("overlay") as Element;
    underPoint(overlay, main, document.body);
    const anchor = describeArea({ x: 434, y: 108, w: 490, h: 82 }, document, {
      skip: (element) => element === overlay,
    });
    expect(anchor.scroller).toBe('[data-testid="content"]');
  });

  describe("covers", () => {
    function boxes(
      html: string,
      layout: Record<string, Box>
    ): HTMLElement {
      document.body.innerHTML = html;
      for (const [id, box] of Object.entries(layout)) {
        pin(document.getElementById(id) as Element, box);
      }
      return document.body;
    }
    const AREA: Box = { x: 0, y: 0, w: 400, h: 300 };

    it("takes the elements that are mostly inside, largest first, and not the others", () => {
      boxes(
        `<section aria-label="Big" id="big"></section>
         <section aria-label="Small" id="small"></section>
         <section aria-label="Half" id="half"></section>
         <section aria-label="Out" id="out"></section>`,
        {
          big: { x: 10, y: 10, w: 300, h: 200 },
          small: { x: 20, y: 20, w: 50, h: 50 },
          half: { x: 350, y: 0, w: 100, h: 100 },
          out: { x: 600, y: 0, w: 50, h: 50 },
        }
      );
      // "Half" is only half inside: left out. 60% is the line.
      expect(describeArea(AREA, document).covers).toEqual(['region "Big"', 'region "Small"']);
    });

    it("includes an element that is exactly 60% inside, and leaves one just under", () => {
      boxes(
        `<section aria-label="At" id="at"></section><section aria-label="Under" id="under"></section>`,
        {
          at: { x: 340, y: 0, w: 100, h: 100 },
          under: { x: 361, y: 150, w: 100, h: 100 },
        }
      );
      expect(describeArea(AREA, document).covers).toEqual(['region "At"']);
    });

    it("gives at most five", () => {
      let html = "";
      const layout: Record<string, Box> = {};
      for (let index = 0; index < 8; index++) {
        html += `<section aria-label="Card ${index}" id="c${index}"></section>`;
        layout[`c${index}`] = { x: 10, y: 10, w: 100 - index, h: 50 };
      }
      boxes(html, layout);
      const covers = describeArea(AREA, document).covers;
      expect(covers).toHaveLength(5);
      expect(covers[0]).toBe('region "Card 0"');
    });

    it("skips what has no size, no name or no role", () => {
      boxes(
        `<section aria-label="Flat" id="flat"></section>
         <section id="unnamed"></section>
         <div aria-label="No role" id="plain"></div>
         <section aria-label="Fine" id="fine"></section>`,
        {
          flat: { x: 10, y: 10, w: 100, h: 0 },
          unnamed: { x: 10, y: 10, w: 100, h: 50 },
          plain: { x: 10, y: 10, w: 100, h: 50 },
          fine: { x: 10, y: 10, w: 100, h: 50 },
        }
      );
      expect(describeArea(AREA, document).covers).toEqual(['region "Fine"']);
    });

    it("skips hidden elements, including those inside a hidden ancestor, and private ones", () => {
      boxes(
        `<div style="display:none"><section aria-label="By ancestor" id="a"></section></div>
         <section aria-label="By attribute" id="b" hidden></section>
         <section aria-label="Sample Customer" id="c" data-feedback-private></section>
         <div data-feedback-private><section aria-label="Inside" id="d"></section></div>
         <section aria-label="Shown" id="e"></section>`,
        {
          a: { x: 10, y: 10, w: 100, h: 50 },
          b: { x: 10, y: 10, w: 100, h: 50 },
          c: { x: 10, y: 10, w: 100, h: 50 },
          d: { x: 10, y: 10, w: 100, h: 50 },
          e: { x: 10, y: 10, w: 100, h: 50 },
        }
      );
      const covers = describeArea(AREA, document).covers;
      expect(covers).toEqual(['region "Shown"']);
      expect(JSON.stringify(covers)).not.toMatch(/Sample/);
    });

    it("does not list the inside of an element it already lists", () => {
      boxes(
        `<section aria-label="Cards" id="cards"><article aria-label="Open" id="open"><button id="b">Go</button></article></section>
         <button id="outside">Outside</button>`,
        {
          cards: { x: 10, y: 10, w: 300, h: 100 },
          open: { x: 20, y: 20, w: 100, h: 80 },
          b: { x: 30, y: 30, w: 40, h: 20 },
          outside: { x: 10, y: 200, w: 60, h: 24 },
        }
      );
      expect(describeArea(AREA, document).covers).toEqual([
        'region "Cards"',
        'button "Outside"',
      ]);
    });

    it("looks at the whole page, however many elements come first", () => {
      const lots = "<div></div>".repeat(5200);
      boxes(`${lots}<section aria-label="Low" id="low"></section>`, {
        low: { x: 10, y: 10, w: 100, h: 50 },
      });
      expect(describeArea(AREA, document).covers).toEqual(['region "Low"']);
    });

    it("lists a name once, and skips the tool's own elements", () => {
      boxes(
        `<button id="a">Save</button><button id="b">Save</button><button id="own">Own</button>`,
        {
          a: { x: 10, y: 10, w: 100, h: 50 },
          b: { x: 10, y: 100, w: 90, h: 50 },
          own: { x: 10, y: 200, w: 200, h: 50 },
        }
      );
      const covers = describeArea(AREA, document, {
        skip: (element) => element.id === "own",
      }).covers;
      expect(covers).toEqual(['button "Save"']);
    });
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// What describing writes for pages that have repeats: names, quotes, test ids and scrollers.
// ---------------------------------------------------------------------------------------------------------------------

describe("what is written for a repeated name, a repeated quote and an area on a scroller", () => {
  it("stores the heading above two same-named buttons, no selector, and an id only when each has one", () => {
    document.body.innerHTML = `
      <section><h2>First</h2><button type="button">Save</button></section>
      <section><h2>Second</h2><button type="button">Save</button></section>`;
    const [first, second] = Array.from(document.querySelectorAll("button")) as Element[];
    const anchor = describeElement(second as Element);
    expect(anchor.context.heading).toBe("Second");
    expect(anchor.selector).toBeNull();
    expect(anchor.id).toBeNull();
    expect(anchor.testId).toBeNull();
    (first as Element).id = "save-one";
    (second as Element).id = "save-two";
    expect(describeElement(second as Element).id).toBe("save-two");
    expect(describeElement(first as Element).id).toBe("save-one");
  });

  it("stores the words around one of several repeats of a quote, and the block that has an id", () => {
    document.body.innerHTML = `
      <p id="a">Total: <b>Open</b> items</p>
      <p id="b">Status: <b>Open</b> since Monday</p>
      <p id="c">Case: <b>Open</b> for review</p>`;
    const second = document.querySelector("#b b") as Element;
    const anchor = describeRange(between(second.firstChild as Node, 0, second.firstChild as Node, 4)) as TextAnchor;
    expect(anchor.quote).toBe("Open");
    expect(anchor.prefix).toBe("Status: ");
    expect(anchor.suffix).toBe(" since Monday");
    expect(anchor.block).toBe("#b");
  });

  describe("an area", () => {
    it("is on the window when it was drawn on the window, with the window's scroll offset in its box", () => {
      document.body.innerHTML = "<p>x</p>";
      Object.defineProperty(window, "scrollY", { value: 30, configurable: true });
      const anchor = describeArea({ x: 10, y: 20, w: 30, h: 40 }, document);
      expect(anchor.scroller).toBe("window");
      expect(anchor.box).toEqual({ x: 10, y: 50, w: 30, h: 40 });
      expect(anchor.windowBox).toEqual({ x: 10, y: 20, w: 30, h: 40 });
    });

    it("names its scroller by role and name when no selector names only it", () => {
      document.body.innerHTML = `
        <h2 id="a-title">Orders list</h2><h2 id="b-title">Returns list</h2>
        <div><div><div><div><div><div role="region" aria-labelledby="a-title" id="_r_1_"><p id="pa">x</p></div></div></div></div></div></div>
        <div><div><div><div><div><div role="region" aria-labelledby="b-title" id="_r_2_"><p id="pb">y</p></div></div></div></div></div></div>`;
      const a = document.getElementById("_r_1_") as HTMLElement;
      const b = document.getElementById("_r_2_") as HTMLElement;
      makeScroller(a, { x: 0, y: 0, w: 300, h: 200 });
      makeScroller(b, { x: 0, y: 300, w: 300, h: 200 });
      Object.defineProperty(document, "elementsFromPoint", {
        value: () => [document.getElementById("pb"), b, document.body],
        configurable: true,
      });
      scrollTo(b, 40);
      const anchor = describeArea({ x: 10, y: 320, w: 50, h: 50 }, document);
      expect(anchor.scroller).toBe('region "Returns list"');
      expect(anchor.box).toEqual({ x: 10, y: 20 + 40, w: 50, h: 50 });
    });
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// Verifier findings: what is inside a field, shadow trees, test ids and blocks that are shared, and the rest
// ---------------------------------------------------------------------------------------------------------------------

/** True when a string has a high surrogate without a low one after it, or a low one without a high one before it. */
function hasLoneSurrogate(text: string): boolean {
  for (let index = 0; index < text.length; index++) {
    const unit = text.charCodeAt(index);
    if (unit >= 0xd800 && unit <= 0xdbff) {
      const next = text.charCodeAt(index + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return true;
      index++;
    } else if (unit >= 0xdc00 && unit <= 0xdfff) {
      return true;
    }
  }
  return false;
}

describe("what is inside a field", () => {
  const FIELD = `
    <div contenteditable id="edit">
      <img id="i" alt="Secret alt" src="x.png">
      <a id="l" href="#" title="Secret title">x</a>
      <span id="s" aria-label="Secret label">y</span>
      <h2 id="h" aria-label="Secret heading">z</h2>
      <button id="b" data-testid="Secret-testid">q</button>
    </div>
    <div role="textbox" id="rt"><span id="rs" aria-label="Secret rt label">w</span></div>
    <p id="after">after</p>`;

  it("is described by its role only: no name, id, test id or selector", () => {
    document.body.innerHTML = FIELD;
    const roles: Record<string, string> = {
      i: "img",
      l: "link",
      s: "span",
      h: "heading",
      b: "button",
      rs: "span",
    };
    for (const [id, role] of Object.entries(roles)) {
      const anchor = describeElement(document.getElementById(id) as Element);
      expect(anchor.name).toBe(role);
      expect(anchor.text).toBe("");
      expect(anchor.testId).toBeNull();
      expect(anchor.id).toBeNull();
      expect(anchor.selector).toBeNull();
      expect(JSON.stringify(anchor)).not.toMatch(/secret/i);
    }
  });

  it("leaves the field itself named by its label, with its own test id", () => {
    document.body.innerHTML =
      '<div id="f" role="textbox" aria-label="Notes" data-testid="notes-field"><span>x</span></div>';
    const anchor = describeElement(document.getElementById("f") as Element);
    expect(anchor.name).toBe('textbox "Notes"');
    expect(anchor.testId).toEqual({ id: "notes-field", inside: false, unique: true });
  });

  it("does not let a heading inside a field be the heading of what comes after it", () => {
    document.body.innerHTML = FIELD;
    expect(
      describeElement(document.getElementById("after") as Element).context.heading
    ).toBeNull();
  });

  it("does not let a container inside a field name the place of what is in it", () => {
    document.body.innerHTML =
      '<div contenteditable><section aria-label="Secret region"><button id="b">q</button></section></div>';
    const anchor = describeElement(document.getElementById("b") as Element);
    expect(anchor.context.within).toBeNull();
    expect(anchor.context.landmark).toBeNull();
    expect(JSON.stringify(anchor)).not.toMatch(/secret/i);
  });

  it("is left out of what an area covers; the field itself, named by its label, is not", () => {
    document.body.innerHTML = `${FIELD}
      <div role="textbox" id="notes" aria-label="Notes"><span id="ns" aria-label="Secret in notes">w</span></div>`;
    Object.defineProperty(document, "elementsFromPoint", {
      value: () => [],
      configurable: true,
    });
    for (const element of Array.from(document.querySelectorAll("body *"))) {
      pin(element, { x: 10, y: 10, w: 100, h: 30 });
    }
    const { covers } = describeArea({ x: 0, y: 0, w: 300, h: 200 }, document);
    expect(JSON.stringify(covers)).not.toMatch(/secret/i);
    expect(covers).toContain('textbox "Notes"');
    expect(covers.some((cover) => /^(img|link|heading|button) /.test(cover))).toBe(false);
  });
});

describe("shadow trees", () => {
  function shadowOf(html: string, shadowHtml: string, hostTag = "x-card") {
    document.body.innerHTML = html;
    const host = document.querySelector(hostTag) as HTMLElement;
    const root = host.attachShadow({ mode: "open" });
    root.innerHTML = shadowHtml;
    return root;
  }
  const BUTTON =
    '<button id="inner" aria-label="Secret shadow label" data-testid="secret-testid">Secret shadow text</button>';

  it("hides what is in a shadow tree inside a private region", () => {
    const root = shadowOf('<div data-feedback-private><x-card id="h"></x-card></div>', BUTTON);
    const anchor = describeElement(root.getElementById("inner") as Element);
    expect(anchor.name).toBe('button "[hidden]"');
    expect(anchor.text).toBe("[hidden]");
    expect(anchor.testId).toBeNull();
    expect(anchor.id).toBeNull();
    expect(anchor.selector).toBeNull();
    expect(JSON.stringify(anchor)).not.toMatch(/secret/i);
  });

  it("names what is in a shadow tree inside a field by its role only", () => {
    const root = shadowOf("<div contenteditable><x-card id='h'></x-card></div>", BUTTON);
    const anchor = describeElement(root.getElementById("inner") as Element);
    expect(anchor.name).toBe("button");
    expect(anchor.text).toBe("");
    expect(anchor.testId).toBeNull();
    expect(anchor.selector).toBeNull();
    expect(JSON.stringify(anchor)).not.toMatch(/secret/i);
  });

  it("hides a light child that a shadow tree slots into a private region", () => {
    shadowOf(
      '<div id="outer"><x-wrap><button id="b" data-testid="slot-test">Secret slotted text</button></x-wrap></div>',
      "<div data-feedback-private><slot></slot></div>",
      "x-wrap"
    );
    const anchor = describeElement(document.getElementById("b") as Element);
    expect(anchor.name).toBe('button "[hidden]"');
    expect(anchor.text).toBe("[hidden]");
    expect(anchor.testId).toBeNull();
    expect(anchor.selector).toBeNull();
    expect(JSON.stringify(anchor)).not.toMatch(/secret|slot-test/i);
  });

  it("refuses a selection that ends in a light child slotted into a private region", () => {
    shadowOf(
      '<p id="p">Start <x-wrap><b id="b">Secret slotted text</b></x-wrap> end</p>',
      "<div data-feedback-private><slot></slot></div>",
      "x-wrap"
    );
    const b = document.getElementById("b") as Element;
    const range = between(b.firstChild as Node, 0, b.firstChild as Node, 6);
    expect(rangeRefusal(range)).toBe("private");
    expect(describeRange(range)).toBeNull();
  });

  it("refuses a selection that spans a light child slotted into a private region, or into a field", () => {
    shadowOf(
      '<p id="p">Start <x-wrap><b>Secret slotted text</b></x-wrap> end</p>',
      "<div data-feedback-private><slot></slot></div>",
      "x-wrap"
    );
    let p = document.getElementById("p") as Element;
    let range = between(p.firstChild as Node, 0, p.lastChild as Node, 4);
    expect(rangeRefusal(range)).toBe("private");
    expect(describeRange(range)).toBeNull();

    shadowOf(
      '<p id="p">Start <x-wrap><b>Secret typed text</b></x-wrap> end</p>',
      "<div contenteditable><slot></slot></div>",
      "x-wrap"
    );
    p = document.getElementById("p") as Element;
    range = between(p.firstChild as Node, 0, p.lastChild as Node, 4);
    expect(rangeRefusal(range)).toBe("field");
    expect(describeRange(range)).toBeNull();
  });
});

describe("a test id that is on several elements is written down as not unique", () => {
  it("when it is the element's own test id", () => {
    setPage('<div><button data-testid="primary">Save</button><button data-testid="primary">Cancel</button></div>');
    expect(describeElement(document.querySelector("button") as Element).testId).toEqual({
      id: "primary",
      inside: false,
      unique: false,
    });
    setPage(`
      <form aria-label="Delivery"><button data-testid="save">Save</button></form>
      <form aria-label="Billing"><button data-testid="save">Save</button></form>`);
    expect(describeElement(document.querySelector("button") as Element).testId).toEqual({
      id: "save",
      inside: false,
      unique: false,
    });
  });

  it("when it is the test id of rows that look alike", () => {
    const rows = Array.from(
      { length: 3 },
      (_, index) =>
        `<tr><td>Order ${index + 1}</td><td><button data-testid="row-delete">Delete</button></td></tr>`
    ).join("");
    setPage(`<table><caption>Orders</caption><tbody>${rows}</tbody></table>`);
    const second = document.querySelectorAll("button")[1] as Element;
    expect(describeElement(second).testId).toEqual({ id: "row-delete", inside: false, unique: false });
  });

  it("when it is the test id of a container that the element is inside of", () => {
    setPage('<div data-testid="cell"><button>Save</button></div><div data-testid="cell"><button>Save</button></div>');
    expect(describeElement(document.querySelector("button") as Element).testId).toEqual({
      id: "cell",
      inside: true,
      unique: false,
    });
    setPage(
      `<main><table aria-label="Items"><tbody>${["Pens", "Ink", "Paper"]
        .map((name) => `<tr data-testid="row"><td data-k="${name}">${name}</td></tr>`)
        .join("")}</tbody></table></main>`
    );
    expect(describeElement(document.querySelector('[data-k="Ink"]') as Element).testId).toEqual({
      id: "row",
      inside: true,
      unique: false,
    });
  });

  it("among 2,100 rows, whichever one is described", () => {
    setPage(
      `<table><tbody>${Array.from(
        { length: 2100 },
        (_, index) => `<tr data-testid="order-row"><td>Order ${index}</td></tr>`
      ).join("")}</tbody></table>`
    );
    const anchor = describeElement(document.querySelectorAll("tr")[1500] as Element);
    expect(anchor.testId).toEqual({ id: "order-row", inside: false, unique: false });
    expect(anchor.name).toBe('row "Order 1500"');
  });

  it("is written as unique when it is on one element only", () => {
    setPage('<div><button data-testid="primary">Save</button></div><div><button>Other</button></div>');
    expect(describeElement(document.querySelector("button") as Element).testId).toEqual({
      id: "primary",
      inside: false,
      unique: true,
    });
  });
});

describe("what is written for a name that is private, and for ids that look like personal data in an ancestor", () => {
  it("writes [hidden] for a name made of private text, and keeps the visible words around it", () => {
    setPage('<main><span id="lbl" data-feedback-private>secret</span><button aria-labelledby="lbl">Pay</button></main>');
    const labelled = describeElement(document.querySelector("button") as Element);
    expect(labelled.name).toBe('button "[hidden]"');
    expect(labelled.text).toBe("Pay");
    expect(JSON.stringify(labelled)).not.toContain("secret");
    setPage('<main><button>Pay <span data-feedback-private>x</span></button></main>');
    expect(describeElement(document.querySelector("button") as Element).name).toBe('button "Pay [hidden]"');
  });

  it("names no place after a private container or a private heading above an element", () => {
    setPage(
      '<main><h1>Orders</h1><section aria-label="Customer" data-feedback-private><button data-k="in">Pay</button></section><h2 data-feedback-private>Sample Customer</h2><button data-k="after">Go</button></main>'
    );
    const inside = describeElement(document.querySelector('[data-k="in"]') as Element);
    expect(inside.context.within).toBeNull();
    expect(inside.context.landmark).toBe("main");
    const after = describeElement(document.querySelector('[data-k="after"]') as Element);
    // A private heading is not read and names nothing: the one above it is the heading of what comes after.
    expect(after.context.heading).toBe("Orders");
    expect(JSON.stringify([inside, after])).not.toMatch(/Sample|Customer/);
  });

  it("does not write the test id of a container that looks like personal data", () => {
    setPage(
      '<main><ul><li data-testid="edit-1000100"><button data-k="a">Edit</button></li><li data-testid="edit-1000101"><button data-k="b">Edit</button></li></ul></main>'
    );
    const anchor = describeElement(document.querySelector('[data-k="a"]') as Element);
    expect(anchor.testId).toBeNull();
    expect(JSON.stringify(anchor)).not.toContain("1000100");
  });

  it("does not write the test id of 600 alike rows that end in seven digits, and still writes the heading above", () => {
    setPage(
      `<main>${Array.from(
        { length: 600 },
        (_, index) =>
          `<article><h3>Item ${index}</h3><button type="button" data-testid="edit-${1000100 + index}">Edit</button></article>`
      ).join("")}</main>`
    );
    const anchor = describeElement(document.querySelectorAll("button")[300] as Element);
    expect(anchor.testId).toBeNull();
    expect(anchor.context.heading).toBe("Item 300");
    expect(anchor.selector).toBeNull();
  });
});

describe("the block of a quote that is a whole block, or that has an id or none", () => {
  it("has no words around it and no block when it is a lone paragraph with no id", () => {
    setPage("<p>Pending approval</p>");
    const anchor = describeRange(textRange(document.querySelector("p") as Element, "Pending approval")) as TextAnchor;
    expect(anchor.quote).toBe("Pending approval");
    expect(anchor.prefix).toBe("");
    expect(anchor.suffix).toBe("");
    // `p` names no block of its own: it is not stored.
    expect(anchor.block).toBeNull();
  });

  it("stores a block selector that has an identifier in it, and not one that only says where", () => {
    setPage('<div id="a"><p>Pending approval</p></div><div><p>Pending approval</p></div>');
    const anchor = describeRange(textRange(document.querySelector("p") as Element, "Pending approval")) as TextAnchor;
    expect(anchor.block).not.toBeNull();
    expect(document.querySelectorAll(anchor.block as string)).toHaveLength(1);
    setPage("<p>Click here to continue</p>");
    expect(describeRange(textRange(document.querySelector("p") as Element, "here"))?.block).toBeNull();
    setPage('<div data-testid="card"><p>Click here to continue</p></div><div data-testid="card"><p>Click here to continue</p></div>');
    expect(describeRange(textRange(document.querySelector("p") as Element, "here"))?.block).toBeNull();
  });
});

describe("text read for a quote", () => {
  it("never cuts a surrogate pair in the words around a quote", () => {
    document.body.innerHTML = `<p id="p">${"😀".repeat(20)}x${"TARGET"}x${"😀".repeat(20)}</p>`;
    const p = document.getElementById("p") as Element;
    const anchor = describeRange(textRange(p, "TARGET")) as TextAnchor;
    expect(anchor.quote).toBe("TARGET");
    expect(anchor.prefix.length).toBeGreaterThan(20);
    expect(anchor.suffix.length).toBeGreaterThan(20);
    expect(hasLoneSurrogate(anchor.prefix)).toBe(false);
    expect(hasLoneSurrogate(anchor.suffix)).toBe(false);
    expect(JSON.stringify(anchor)).not.toMatch(/\\ud[89a-f][0-9a-f]{2}/i);
  });

  it("does not read the text of a closed details, a canvas fallback or an svg description", () => {
    document.body.innerHTML =
      '<div id="d">Start <details><summary>Sum</summary>Secret closed details</details> <canvas>Secret canvas fallback</canvas> <svg><desc>Secret desc</desc><text>Svg text</text></svg> <output>out</output></div>';
    const d = document.getElementById("d") as Element;
    const anchor = describeRange(between(d, 0, d, d.childNodes.length)) as TextAnchor;
    expect(anchor.quote).not.toContain("Secret");
    for (const word of ["Start", "Sum", "Svg text", "out"]) {
      expect(anchor.quote).toContain(word);
    }
    expect(JSON.stringify(anchor)).not.toMatch(/secret/i);
  });

  it("reads an open details whole", () => {
    document.body.innerHTML =
      '<div id="d"><details open><summary>Sum</summary>Open content</details></div>';
    const d = document.getElementById("d") as Element;
    const anchor = describeRange(between(d, 0, d, d.childNodes.length)) as TextAnchor;
    expect(anchor.quote).toBe("Sum Open content");
  });

  it("leaves the bidirectional controls out of a quote and keeps right-to-left text", () => {
    document.body.innerHTML = '<p id="p">ab\u202ecd ef\u2066gh שלום</p>';
    const p = document.getElementById("p") as Element;
    const anchor = describeRange(between(p.firstChild as Node, 0, p.firstChild as Node, (p.firstChild as Text).length)) as TextAnchor;
    expect(anchor.quote).toBe("abcd efgh שלום");
  });

  it("reads at most 10,000 characters of one text node, and refuses a selection beyond them", () => {
    document.body.innerHTML = `<p id="p">Start ${"x".repeat(15_000)} End</p>`;
    const p = document.getElementById("p") as Element;
    const start = describeRange(textRange(p, "Start")) as TextAnchor;
    expect(start.quote).toBe("Start");
    expect(start.suffix.length).toBe(32);
    expect(describeRange(textRange(p, "End"))).toBeNull();
  });
});

describe("ids and test ids that look like personal data", () => {
  it.each([
    ["user-name.surname@example.test", true],
    ["row-someone@example.test", true],
    ["phone-+000000000000", true],
    ["1234567", true],
    ["call-0555-12345-67", true],
    ["user%40example.test", true],
    ["user\uFF20example.test", true],
    ["user\uFE6Bexample.test", true],
    ["user%40example%zz", true],
    ["%31%32%33%34%35%36%37", true],
    ["user%EF%BC%A0example.test", true],
    ["555-123-4567", true],
    ["+90 532 123 45 67", true],
    ["4111-1111-1111-1111", true],
    ["4111 1111 1111 1111", true],
    ["DE89 3704 0044 0532 0130 00", true],
    ["DE89-3704-0044-0532-0130-00", true],
    ["\uFF11\uFF12\uFF13\uFF14\uFF15\uFF16\uFF17\uFF18", true],
    ["\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668", true],
    ["row-\u0661\u0662\u0663\u0664\u0665\u0666", false],
    // Joined from its three parts: a line that reads as a whole token looks like a credential to a secret scanner.
    [["eyJhbGciOiJIUzI1NiJ9", "eyJzdWIiOiIxMjM0NTY3ODkwIn0", "dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U"].join("."), true],
    ["session-eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.abc", true],
    ["report-2026-12-20", true],
    ["row-123456", false],
    ["row-12-34-56", false],
    ["order-due-date", false],
    ["card-open", false],
    ["save", false],
  ])("looksPersonal(%s) is %s", (value, expected) => {
    expect(looksPersonal(value)).toBe(expected);
  });

  it.each([
    "user%40example.test",
    "user\uFF20example.test",
    "user\uFE6Bexample.test",
    "555-123-4567",
    "+90 532 123 45 67",
    "4111 1111 1111 1111",
    "DE89 3704 0044 0532 0130 00",
    "\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668",
    "9f86d081884c7d659a2feaa0c55ad015",
    "row-9f86d081884c7d659a2feaa0c55ad015",
    "3f2504e0-4f89-11d3-9a0c-0305e82c3301",
  ])("never writes down the id or test id %s", (value) => {
    document.body.innerHTML = `<button id="${value}" data-testid="${value}" name="open">Open</button><button name="close">Close</button>`;
    const button = document.querySelector("button") as Element;
    const anchor = describeElement(button);
    expect(anchor.id).toBeNull();
    expect(anchor.testId).toBeNull();
    expect(anchor.selector).not.toBeNull();
    expect(anchor.selector).not.toContain(value);
    expect(document.querySelector(anchor.selector as string)).toBe(button);
    document.body.innerHTML = `<section data-testid="${value}"><p>Greeting for everyone</p></section><p>Other</p>`;
    const text = describeRange(textRange(document.querySelector("p") as Element, "Greeting")) as TextAnchor;
    expect(text.block ?? "").not.toContain(value);
  });

  it("still writes down an id and a test id that say what the element is", () => {
    document.body.innerHTML = '<button id="save-order" data-testid="order-save">Save</button><button>x</button>';
    const anchor = describeElement(document.querySelector("button") as Element);
    expect(anchor.id).toBe("save-order");
    expect(anchor.testId).toEqual({ id: "order-save", inside: false, unique: true });
  });

  it("is not put in the id, the test id or the selector", () => {
    document.body.innerHTML = `
      <button id="user-name.surname@example.test" data-testid="row-name.surname@example.test" name="open">Open</button>
      <button id="phone-0000000" data-testid="phone-+000000000000" name="call">Call</button>
      <button name="close">Close</button>`;
    for (const button of Array.from(document.querySelectorAll("button")).slice(0, 2)) {
      const anchor = describeElement(button);
      expect(anchor.id).toBeNull();
      expect(anchor.testId).toBeNull();
      expect(JSON.stringify(anchor)).not.toMatch(/someone|name\.surname|@|000000000000|0000000/);
      expect(anchor.selector).not.toBeNull();
      expect(document.querySelector(anchor.selector as string)).toBe(button);
    }
  });

  it("takes the nearest test id that is not personal", () => {
    document.body.innerHTML =
      '<div data-testid="orders"><div data-testid="row-someone@example.test"><span id="x">x</span></div></div>';
    const anchor = describeElement(document.getElementById("x") as Element);
    expect(anchor.testId).toEqual({ id: "orders", inside: true, unique: true });
  });

  it("is not in the selector of a block either, nor in its hops", () => {
    document.body.innerHTML = `
      <section data-testid="panel-someone@example.test"><p id="user-someone@example.test">Greeting for everyone</p></section>
      <section data-testid="panel-b"><p>Other</p></section>`;
    const anchor = describeRange(
      textRange(document.querySelector("p") as Element, "Greeting")
    ) as TextAnchor;
    expect(anchor.block ?? "").not.toMatch(/someone|@/);
  });

  it("is not in a selector built from an attribute value either", () => {
    document.body.innerHTML =
      '<button aria-label="x@example.test">A</button><button aria-label="z@example.test">B</button>';
    const anchor = describeElement(document.querySelector("button") as Element);
    expect(anchor.selector ?? "").not.toContain("@");
  });
});

describe("describing on a large page", () => {
  /** A table with a header row, `rows` rows of `columns` cells, and the same text in every cell of the last column. */
  function bigTable(rows: number, columns = 10) {
    const head = `<thead><tr>${Array.from({ length: columns }, (_, c) => `<th>Column ${c + 1}</th>`).join("")}</tr></thead>`;
    const body = Array.from(
      { length: rows },
      (_, r) =>
        `<tr>${Array.from({ length: columns }, (_, c) => `<td>${c === columns - 1 ? "Pending" : `R${r}C${c}`}</td>`).join("")}</tr>`
    ).join("");
    return `<main><h1>Orders</h1><table><caption>Orders</caption>${head}<tbody>${body}</tbody></table></main>`;
  }

  function lastColumnCell(row: number): Element {
    return document.querySelector(`tbody tr:nth-child(${row}) td:last-child`) as Element;
  }

  /** What a call counts of the three things that make describing slow: styles, queries below an element, tree walks. */
  function countWork<T>(run: () => T): { result: T; styles: number; queries: number; walks: number } {
    const styles = jest.spyOn(window, "getComputedStyle");
    const queries = jest.spyOn(Element.prototype, "querySelectorAll");
    const walks = jest.spyOn(Document.prototype, "createTreeWalker");
    try {
      const result = run();
      return {
        result,
        styles: styles.mock.calls.length,
        queries: queries.mock.calls.length,
        walks: walks.mock.calls.length,
      };
    } finally {
      styles.mockRestore();
      queries.mockRestore();
      walks.mockRestore();
    }
  }

  it("reads each element's style once to describe a cell of a large table, and the table's header once", () => {
    document.body.innerHTML = bigTable(400);
    const elements = document.querySelectorAll("*").length;
    const work = countWork(() => describeElement(lastColumnCell(200)));
    expect(work.styles).toBeLessThanOrEqual(elements);
    expect(work.queries).toBeLessThanOrEqual(10);
    expect(work.walks).toBeLessThanOrEqual(1);
    expect(work.result.name).toBe('cell "Pending"');
    expect(work.result.selector).toBeNull();
    expect(work.result.context.column).toBe("Column 10");
  });

  it("describes 30 alike elements, each with the heading above it", () => {
    const sections = Array.from(
      { length: 30 },
      (_, index) => `<section><h2>Section ${index + 1}</h2><button type="button">Open</button></section>`
    ).join("");
    document.body.innerHTML = `<main>${sections}</main>`;
    const buttons = Array.from(document.querySelectorAll("button"));
    const target = buttons[11] as Element;
    const anchor = describeElement(target);
    expect(anchor.context.heading).toBe("Section 12");
    expect(anchor.selector).toBeNull();
    // Taken one by one, every heading is still read the way a single element's is.
    for (const index of [0, 11, 29]) {
      expect(describeElement(buttons[index] as Element).context.heading).toBe(`Section ${index + 1}`);
    }
    // A heading that cannot be read does not name a place, and the next one up does.
    (buttons[11] as Element).parentElement!.querySelector("h2")!.setAttribute("aria-hidden", "true");
    expect(describeElement(target).context.heading).toBe("Section 11");
  });

  it("reads the column of a cell from the first header row that is not its own row", () => {
    document.body.innerHTML = `
      <table>
        <tr><th>Order</th><th>Due date</th></tr>
        <tr><td>Invoice 12</td><td id="due">29 Dec 2026</td></tr>
        <tr><td>Invoice 13</td><td>30 Dec 2026</td></tr>
      </table>`;
    expect(describeElement(document.getElementById("due") as Element).context.column).toBe("Due date");
  });
});

/** Replaces the page. */
function setPage(html: string) {
  document.body.innerHTML = html;
}

describe("an id or a test id with direction controls", () => {
  it("is not put in the id, the test id or the selector", () => {
    setPage('<button id="a\u202eb" data-testid="c\u202ed">Save</button>');
    const anchor = describeElement(document.querySelector("button") as Element);
    expect(anchor.id).toBeNull();
    expect(anchor.testId).toBeNull();
    expect(JSON.stringify(anchor)).not.toMatch(/[\u202a-\u202e\u2066-\u2069]/);
  });
});

describe("a selection that reaches past the characters that are read", () => {
  it("is refused when it starts inside the first 10,000 characters and ends beyond them", () => {
    document.body.innerHTML = `<p id="p">${"x".repeat(15_000)}</p>`;
    const text = (document.getElementById("p") as Element).firstChild as Text;
    expect(describeRange(between(text, 9_990, text, 10_010))).toBeNull();
    const inside = describeRange(between(text, 9_980, text, 10_000)) as TextAnchor;
    expect(inside.quote).toBe("x".repeat(20));
  });
});

describe("a heading that is not drawn is not the heading above an element", () => {
  /** The heading found above the button in `html`, by describing it. */
  function headingAbove(html: string, setup?: () => void): string | null {
    document.body.innerHTML = html;
    setup?.();
    return describeElement(document.querySelector("button#go") as Element).context.heading;
  }

  it("is not one in the body of a closed details", () => {
    expect(
      headingAbove('<details><summary>S</summary><h2>SECRET</h2></details><button id="go">Go</button>')
    ).toBeNull();
    expect(
      headingAbove('<details open><summary>S</summary><h2>Shown</h2></details><button id="go">Go</button>')
    ).toBe("Shown");
  });

  it("is not one in the fallback of a canvas", () => {
    expect(headingAbove('<canvas><h2>SECRET</h2></canvas><button id="go">Go</button>')).toBeNull();
  });

  it("is not one under content-visibility: hidden", () => {
    expect(
      headingAbove(
        '<div style="content-visibility:hidden"><h2>SECRET</h2></div><button id="go">Go</button>'
      )
    ).toBeNull();
  });

  it("is not one in a light child that its host does not draw", () => {
    expect(
      headingAbove(
        '<div id="host"><h2>SECRET</h2></div><button id="go">Go</button>',
        () => {
          (document.getElementById("host") as Element).attachShadow({ mode: "open" }).innerHTML =
            "<span>shadow</span>";
        }
      )
    ).toBeNull();
  });

  it("is left out of the heading above each of many alike elements", () => {
    const section = (index: number) =>
      `<section><h2>Section ${index}</h2><details><summary>S</summary><h2>SECRET ${index}</h2></details><button type="button">Open</button></section>`;
    document.body.innerHTML = `<main>${Array.from({ length: 30 }, (_, index) => section(index + 1)).join("")}</main>`;
    const target = document.querySelectorAll("button")[11] as Element;
    const anchor = describeElement(target);
    expect(anchor.context.heading).toBe("Section 12");
    expect(JSON.stringify(anchor)).not.toContain("SECRET");
  });
});

describe("text that is not drawn is not in a quote", () => {
  it("leaves out what is under content-visibility: hidden", () => {
    document.body.innerHTML =
      '<p id="p">Visible start <span style="content-visibility:hidden">SECRET</span> visible end</p>';
    const p = document.getElementById("p") as Element;
    const range = document.createRange();
    range.selectNodeContents(p);
    const anchor = describeRange(range) as TextAnchor;
    expect(anchor.quote).toBe("Visible start visible end");
    expect(JSON.stringify(anchor)).not.toContain("SECRET");
  });

  it("leaves out a light child that its host does not draw", () => {
    document.body.innerHTML = '<p id="p">Visible start <span id="host">LIGHT unslotted</span> visible end</p>';
    (document.getElementById("host") as Element).attachShadow({ mode: "open" }).innerHTML = "<i>x</i>";
    const range = document.createRange();
    range.selectNodeContents(document.getElementById("p") as Element);
    expect((describeRange(range) as TextAnchor).quote).toBe("Visible start visible end");
  });
});

describe("a selector that holds a name or an aria-label", () => {
  const form = (label: string, first: string) =>
    `<main><form aria-label="${label}"><button ${first}>Save</button><button type="reset">Save</button></form></main>`;

  it("is written for a button by its name, whichever form it is in", () => {
    setPage(form("Billing", 'type="submit" name="save"'));
    expect(describeElement(document.querySelector("button") as Element).selector).toBe('button[name="save"]');
    setPage(form("Shipping", 'type="submit" name="save"'));
    expect(describeElement(document.querySelector("button") as Element).selector).toBe('button[name="save"]');
  });

  it("is written for a button by its aria-label", () => {
    setPage(form("Billing", 'aria-label="Save now"'));
    expect(describeElement(document.querySelector("button") as Element).selector).toBe('button[aria-label="Save now"]');
  });
});

describe("a quote that is a whole block", () => {
  /** What a triple click selects: the contents of one element. */
  function selectContents(element: Element): TextAnchor {
    const range = document.createRange();
    range.selectNodeContents(element);
    return describeRange(range) as TextAnchor;
  }

  it.each([
    ["a paragraph", "<main><p>Alpha text here.</p><p>Beta text here.</p></main>", "p:nth-of-type(2)", "Beta text here."],
    ["a heading", "<main><h2>Orders</h2><h2>Invoices</h2></main>", "h2:nth-of-type(2)", "Invoices"],
    ["a list item", "<ul><li>One</li><li>Two</li></ul>", "li:nth-of-type(2)", "Two"],
    [
      "a table cell",
      "<table><tbody><tr><td>A1</td></tr><tr><td>B1</td></tr></tbody></table>",
      "tr:nth-of-type(2) td",
      "B1",
    ],
  ])("has no words around it and no block: %s with no id", (_, html, selector, quote) => {
    setPage(html);
    const element = document.querySelector(selector) as Element;
    const anchor = selectContents(element);
    expect(anchor.quote).toBe(quote);
    expect(anchor.block).toBeNull();
    expect(anchor.prefix).toBe("");
    expect(anchor.suffix).toBe("");
  });
});

describe("a range that starts or ends inside a surrogate pair (5)", () => {
  const LONE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

  /** Every string in an anchor, and its JSON (which writes a lone half as an escape). */
  function stringsOf(anchor: TextAnchor): string[] {
    return [anchor.quote, anchor.prefix, anchor.suffix, anchor.block ?? "", anchor.scroller, JSON.stringify(anchor)];
  }

  it.each([
    [2, 5, "😀b😀", "a", "c"],
    [2, 4, "😀b", "a", "😀c"],
    [3, 5, "b😀", "a😀", "c"],
    [1, 6, "😀b😀", "a", "c"],
  ])("takes whole characters for a range from %i to %i", (from, to, quote, prefix, suffix) => {
    setPage("<p>a😀b😀c</p>");
    const text = document.querySelector("p")!.firstChild as Text;
    const anchor = describeRange(between(text, from, text, to)) as TextAnchor;
    expect(anchor.quote).toBe(quote);
    expect(anchor.prefix).toBe(prefix);
    expect(anchor.suffix).toBe(suffix);
    for (const value of stringsOf(anchor)) expect(value).not.toMatch(LONE);
    expect(JSON.stringify(anchor)).not.toMatch(/\\ud[89a-f][0-9a-f]{2}/i);
  });

  it("does not take half of a pair that sits at the 10,000 character limit", () => {
    setPage(`<p>${"x".repeat(9_999)}😀${"y".repeat(10)}</p>`);
    const text = document.querySelector("p")!.firstChild as Text;
    const anchor = describeRange(between(text, 9_980, text, 9_999)) as TextAnchor;
    expect(anchor.quote).toBe("x".repeat(19));
    expect(anchor.suffix).toBe("");
    for (const value of stringsOf(anchor)) expect(value).not.toMatch(LONE);
    // The pair is past what is read; a selection that reaches it is refused.
    expect(describeRange(between(text, 9_990, text, 10_000))).toBeNull();
    expect(describeRange(between(text, 9_990, text, 10_001))).toBeNull();
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// Round 4
// ---------------------------------------------------------------------------------------------------------------------

describe("light content that a shadow wrapper does not draw is not in a heading, a quote or a name (F6)", () => {
  const WRAPPERS: [string, string][] = [
    ["a hidden div", "<div hidden><slot></slot></div>"],
    ["a div with display: none", '<div style="display:none"><slot></slot></div>'],
    ["a closed details", "<details><slot></slot></details>"],
  ];

  function shadowed(html: string, shadow: string) {
    setPage(html);
    for (const host of Array.from(document.querySelectorAll("[data-host]"))) {
      host.attachShadow({ mode: "open" }).innerHTML = shadow;
    }
  }

  it.each(WRAPPERS)("does not take the heading in %s as the heading of what is below", (_, shadow) => {
    shadowed('<div data-host><h2>SECRET</h2></div><button>Go</button>', shadow);
    const anchor = describeElement(document.querySelector("button") as Element);
    expect(anchor.context.heading).toBeNull();
    expect(JSON.stringify(anchor)).not.toContain("SECRET");
  });

  it.each(WRAPPERS)("does not put the slotted text in a quote that ends after it (%s)", (_, shadow) => {
    shadowed('<p id="p">Before <span data-host><b>SECRET</b></span> after</p>', shadow);
    const range = document.createRange();
    range.selectNodeContents(document.getElementById("p") as Element);
    const anchor = describeRange(range) as TextAnchor;
    expect(anchor.quote).toBe("Before after");
    expect(JSON.stringify(anchor)).not.toContain("SECRET");
  });

  it.each(WRAPPERS)("does not put text slotted directly (no element around it) into a quote (%s)", (_, shadow) => {
    shadowed('<p id="p">Before <span data-host>SECRET</span> after</p>', shadow);
    const range = document.createRange();
    range.selectNodeContents(document.getElementById("p") as Element);
    const anchor = describeRange(range) as TextAnchor;
    expect(anchor.quote).toBe("Before after");
    expect(JSON.stringify(anchor)).not.toContain("SECRET");
  });

  it("does not take the text of a quote's neighbours from a wrapper that is not drawn", () => {
    shadowed(
      '<p id="p">Alpha <span data-host><b>SECRET</b></span>beta gamma</p>',
      "<div hidden><slot></slot></div>"
    );
    const anchor = describeRange(textRange(document.getElementById("p") as Element, "beta")) as TextAnchor;
    expect(anchor.prefix).toBe("Alpha ");
    expect(JSON.stringify(anchor)).not.toContain("SECRET");
  });
});

describe("a quote whose range ends at the start of the next block is that block's own (F3, N1)", () => {
  function triple(from: Element, to: Element) {
    const range = document.createRange();
    range.setStart(from.firstChild as Node, 0);
    range.setEnd(to, 0);
    return describeRange(range) as TextAnchor;
  }

  it("is the paragraph, with an id, when it has one", () => {
    setPage('<main><section><p id="a">Total</p><p id="b">Other words</p></section></main>');
    const anchor = triple(document.getElementById("a") as Element, document.getElementById("b") as Element);
    expect(anchor.quote).toBe("Total");
    expect(anchor.block).toBe("#a");
  });

  it("is stored as no block when its selector says only where, not which (N1)", () => {
    setPage("<main><section><p>Total</p><p>Other words</p></section></main>");
    const anchor = triple(document.querySelector("p") as Element, document.querySelectorAll("p")[1] as Element);
    expect(anchor.block).toBeNull();
  });
});

describe("ids, test ids and path segments are not read when they are long, and the token is read in one pass (F9)", () => {
  it("counts a value of more than 128 characters as personal and as generated, without a regular expression", () => {
    const long = "eyJ".repeat(34000);
    const tests = jest.spyOn(RegExp.prototype, "test");
    const replaces = jest.spyOn(String.prototype, "replace");
    const normalizes = jest.spyOn(String.prototype, "normalize");
    try {
      expect(looksPersonal(long)).toBe(true);
      expect(looksGenerated(long)).toBe(true);
      expect(tests).not.toHaveBeenCalled();
      expect(replaces).not.toHaveBeenCalled();
      expect(normalizes).not.toHaveBeenCalled();
    } finally {
      tests.mockRestore();
      replaces.mockRestore();
      normalizes.mockRestore();
    }
  });

  it("reads a value of 128 characters with a number of steps that grows with its length, not with its square", () => {
    const steps = (value: string) => {
      const tests = jest.spyOn(RegExp.prototype, "test");
      try {
        looksPersonal(value);
        return tests.mock.calls.length;
      } finally {
        tests.mockRestore();
      }
    };
    const adversarial = `${"eyJ".repeat(20)}.${"eyJ".repeat(20)}`;
    expect(looksPersonal(adversarial)).toBe(true);
    // A pass over each part, a test for each character at most; the old expression backtracked through every `eyJ`.
    expect(steps(adversarial)).toBeLessThanOrEqual(8 * 128);
    expect(steps("a".repeat(128))).toBeLessThanOrEqual(8 * 128);
  });

  it("does not write an id or a test id of more than 128 characters, and masks a path segment of that length", () => {
    const long = "x".repeat(200);
    setPage(`<main><button id="${long}" data-testid="${long}">Save</button></main>`);
    const anchor = describeElement(document.querySelector("button") as Element);
    expect(anchor.id).toBeNull();
    expect(anchor.testId).toBeNull();
    expect(JSON.stringify(anchor)).not.toContain("xxxxxxxxxx");
  });

  it("still takes an id and a test id of up to 128 characters", () => {
    const edge = "x".repeat(128);
    setPage(`<main><button id="${edge}">Save</button><button data-testid="${edge}">Print</button></main>`);
    expect(describeElement(document.querySelector("button") as Element).id).toBe(edge);
    expect(describeElement(document.querySelectorAll("button")[1] as Element).testId?.id).toBe(edge);
  });
});

describe("looksPersonal reads numbers however they are written (F8)", () => {
  it.each([
    ["555_123_4567", true],
    ["555/123/4567", true],
    ["555\u2011123\u20114567", true],
    ["555\u2013123\u20134567", true],
    ["555\u2212123\u22124567", true],
    ["555\u2014123\u20144567", true],
    ["1,234,567,890", true],
    ["1.234.567.890", true],
    ["%35%35%35%31%32%33%34%35%36%37%", true],
    ["%35%35%35%31%32%33%34%35%36%37%zz", true],
    ["user%252540example.test", true],
    ["user%25252540example.test", true],
    ["%2535%2535%2535%2531%2532%2533%2534", true],
    ["%FF%35%35%35%31%32%33%34%35%36%37", true],
    ["user%FF%2540example.test", true],
    ["a_1_2_3_4", false],
    ["item/12/34", false],
    ["v1.2.3", false],
    ["row-1,234", false],
    ["50%", false],
    ["100%25", false],
    ["%", false],
  ])("looksPersonal(%s) is %s", (value, expected) => {
    expect(looksPersonal(value)).toBe(expected);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// Round 5
// ---------------------------------------------------------------------------------------------------------------------

describe("an id that was on several elements says nothing about which one (round 5: F3)", () => {
  it("is not stored, whichever of two buttons with one id is described", () => {
    setPage('<ul><li><button id="save" data-k="a">Save</button></li><li><button id="save" data-k="b">Save</button></li></ul>');
    const anchor = describeElement(document.querySelector('[data-k="a"]') as Element);
    expect(anchor.id).toBeNull();
    expect(anchor.selector ?? "").not.toContain("#save");
    expect(anchor.selector ?? "").not.toContain('id="save"');
  });

  it("is stored when it was on one element only", () => {
    setPage('<ul><li><button id="save" data-k="a">Save</button></li><li><button data-k="b">Save</button></li></ul>');
    const anchor = describeElement(document.querySelector('[data-k="a"]') as Element);
    expect(anchor.id).toBe("save");
  });

  it("is not a hop of a selector, so a copy of the container with the same id is not the container", () => {
    setPage(
      '<main><div id="panel"><span><button data-k="a">Save</button></span></div><div id="panel"><button data-k="b">Other</button></div></main>'
    );
    const anchor = describeElement(document.querySelector('[data-k="a"]') as Element);
    expect(anchor.selector ?? "").not.toContain("#panel");
    expect(anchor.selector ?? "").not.toContain('id="panel"');
    // Even when the id would make the selector one that matches only this element.
    setPage(
      '<main><div id="panel"><button data-k="a">Save</button></div><div id="panel"><p>Other</p></div><button data-k="b">Other</button></main>'
    );
    const inside = describeElement(document.querySelector('[data-k="a"]') as Element);
    expect(inside.selector).not.toBeNull();
    expect(inside.selector ?? "").not.toContain("panel");
    expect(document.querySelector(inside.selector as string)).toBe(document.querySelector('[data-k="a"]'));
  });

  it("does not write the id of a labelled input when another input has the same id", () => {
    setPage('<main><label for="n">Name</label><input id="n" data-k="a"><input id="n" data-k="b"></main>');
    const first = document.querySelector('[data-k="a"]') as Element;
    const anchor = describeElement(first);
    expect(anchor.name).toBe('textbox "Name"');
    expect(anchor.id).toBeNull();
  });
});

describe("the block and the words around a quote that is repeated elsewhere, or that has no block of its own", () => {
  const PAGE =
    '<main><section aria-label="One"><p>Total: 5 items in stock</p></section><section aria-label="Two"><p>Total: 5 items in stock</p></section></main>';

  it("stores the block that names only its own paragraph, and the words around the quote", () => {
    setPage(PAGE);
    const first = document.querySelector("section p") as Element;
    const anchor = describeRange(textRange(first, "5 items")) as TextAnchor;
    expect(anchor.quote).toBe("5 items");
    expect(anchor.prefix).toBe("Total: ");
    expect(anchor.suffix).toBe(" in stock");
    expect(anchor.block).toBe('section[aria-label="One"] > p');
    expect(document.querySelectorAll(anchor.block as string)).toHaveLength(1);
  });

  it("stores no block for the same words in two paragraphs with nothing to tell them apart", () => {
    setPage("<main><p>Total: 5 items in stock</p><p>Total: 5 items in stock</p></main>");
    const anchor = describeRange(textRange(document.querySelector("p") as Element, "5 items")) as TextAnchor;
    expect(anchor.block).toBeNull();
    expect(anchor.prefix).toBe("Total: ");
  });

  it("stores the words before a quote inside a longer block, and no block when the block has no identifier", () => {
    setPage("<main><p>Alpha beta gamma delta epsilon</p><p>Other words entirely</p></main>");
    const anchor = describeRange(textRange(document.querySelector("p") as Element, "gamma")) as TextAnchor;
    expect(anchor.prefix).toBe("Alpha beta ");
    expect(anchor.suffix).toBe(" delta epsilon");
    expect(anchor.block).toBeNull();
  });

  it("stores only the words after a quote that starts its block", () => {
    setPage("<main><p>Total due today</p></main>");
    const anchor = describeRange(textRange(document.querySelector("p") as Element, "Total")) as TextAnchor;
    expect(anchor.prefix).toBe("");
    expect(anchor.suffix).toBe(" due today");
  });
});

describe("looksPersonal: more ways to write a number or an address (round 5: F7)", () => {
  const SEPARATORS: [string, string][] = [
    ["a semicolon", ";"],
    ["a colon", ":"],
    ["a vertical bar", "|"],
    ["an asterisk", "*"],
    ["a plus sign", "+"],
    ["a tilde", "~"],
    ["an opening parenthesis", "("],
    ["a closing parenthesis", ")"],
    ["a hash sign", "#"],
    ["a backslash", "\\"],
    ["an apostrophe", "'"],
    ["an equals sign", "="],
    ["an ampersand", "&"],
    ["a middle dot", "\u00b7"],
    ["a zero width space (U+200B)", "\u200b"],
    ["a zero width non-joiner (U+200C)", "\u200c"],
    ["a zero width joiner (U+200D)", "\u200d"],
    ["a left-to-right mark (U+200E)", "\u200e"],
    ["a right-to-left mark (U+200F)", "\u200f"],
    ["a soft hyphen (U+00AD)", "\u00ad"],
    ["a word joiner (U+2060)", "\u2060"],
    ["a Mongolian vowel separator (U+180E)", "\u180e"],
    ["an Arabic letter mark (U+061C)", "\u061c"],
    ["a Arabic decimal separator (U+066B)", "\u066b"],
    ["an Arabic thousands separator (U+066C)", "\u066c"],
    ["a bullet (U+2022)", "\u2022"],
    ["a hyphenation point (U+2027)", "\u2027"],
    ["a katakana middle dot (U+30FB)", "\u30fb"],
    ["a division slash (U+2215)", "\u2215"],
    ["a fraction slash (U+2044)", "\u2044"],
    // Round 7: the rest of the punctuation and the symbols, and the separators of other scripts that were reported.
    ["a caret", "^"],
    ["an exclamation mark", "!"],
    ["a question mark", "?"],
    ["a percent sign", "%"],
    ["a dollar sign", "$"],
    ["a less-than sign", "<"],
    ["a greater-than sign", ">"],
    ["an opening bracket", "["],
    ["a closing bracket", "]"],
    ["an opening brace", "{"],
    ["a closing brace", "}"],
    ["a double quote", '"'],
    ["a section sign (U+00A7)", "\u00a7"],
    ["a pilcrow (U+00B6)", "\u00b6"],
    ["an inverted exclamation mark (U+00A1)", "\u00a1"],
    ["an inverted question mark (U+00BF)", "\u00bf"],
    ["a bullet operator (U+2219)", "\u2219"],
    ["a dot operator (U+22C5)", "\u22c5"],
    ["a ratio (U+2236)", "\u2236"],
    ["a set minus (U+2216)", "\u2216"],
    ["a big solidus (U+29F8)", "\u29f8"],
    ["a dot above (U+02D9)", "\u02d9"],
    ["a raised dot (U+2E31)", "\u2e31"],
    ["a combining dot above (U+0307)", "\u0307"],
    ["a no-break space (U+00A0)", "\u00a0"],
    ["a line separator (U+2028)", "\u2028"],
  ];

  it.each(SEPARATORS)("sees a number split by %s", (_, separator) => {
    expect(looksPersonal(`1234${separator}567`)).toBe(true);
    expect(looksPersonal(`id-12${separator}34${separator}5678`)).toBe(true);
  });

  it("still sees an at sign when it is one of the characters that separate digits", () => {
    expect(looksPersonal("name@host")).toBe(true);
    expect(looksPersonal("1234@567")).toBe(true);
    expect(looksPersonal("12@34")).toBe(true);
  });

  it("takes every one of these separators out between digits, on a value as long as the longest that is read", () => {
    for (const [, separator] of SEPARATORS) {
      expect(looksPersonal(`1${separator}`.repeat(64))).toBe(true);
      // Separators only, 128 characters (the longest value that is read): no digits, so no number.
      expect(looksPersonal(separator.repeat(128))).toBe(false);
    }
  });

  it("sees the number in a phone written with semicolons", () => {
    expect(looksPersonal("555;123;4567")).toBe(true);
  });

  it("does not see a number in short groups of digits", () => {
    for (const [, separator] of SEPARATORS) expect(looksPersonal(`row-1${separator}2${separator}3`)).toBe(false);
  });

  it.each([
    ["a numeric reference", "name&#64;host"],
    ["a hexadecimal reference", "name&#x40;host"],
    ["a hexadecimal reference in capitals", "name&#X40;host"],
    ["a padded numeric reference", "name&#0064;host"],
    ["a named reference", "name&commat;host"],
    ["a named reference in capitals", "name&COMMAT;host"],
    ["a unicode escape", "name\\u0040host"],
    ["a unicode escape in capitals", "name\\u0040HOST"],
    ["an encoded percent sign that hides an encoded at sign", "name%2540host"],
    ["a numeric reference of the percent sign that hides an encoded at sign", "name&#37;40host"],
    ["a reference of an ampersand that hides a reference", "name&#38;#64;host"],
  ])("sees the at sign written as %s", (_, value) => {
    expect(looksPersonal(value)).toBe(true);
  });

  it("sees digits written as numeric references", () => {
    expect(looksPersonal("&#49;&#50;&#51;&#52;&#53;&#54;&#55;")).toBe(true);
  });

  it.each([
    ["an address with [at]", "name [at] host"],
    ["an address with the word at", "name at host"],
    ["a sentence with at", "look at the list"],
    ["a reference that is not a character", "name&#0;host"],
    ["a reference past the last character", "name&#x110000;host"],
    ["a reference with too many digits", "name&#xaaaaaaa;host"],
    ["an ampersand and a hash with nothing after", "a&#b"],
    ["an escape that is cut short", "name\\u40host"],
  ])("leaves %s alone: it is not written down as an address", (_, value) => {
    expect(looksPersonal(value)).toBe(false);
  });

  it("reads a long value in the time of a short one", () => {
    const long = "&#".repeat(60) + "1;".repeat(60);
    expect(looksPersonal(long)).toBe(true);
    const start = Date.now();
    for (let index = 0; index < 20; index++) looksPersonal(`${"\u200b".repeat(100)}x`);
    expect(Date.now() - start).toBeLessThan(1000);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// What is not drawn is not read
// ---------------------------------------------------------------------------------------------------------------------

describe("a label, a legend, a caption and a figcaption that are not drawn name nothing, here and around", () => {
  const CASES: [string, string, string, string, string][] = [
    // [what, html, selector of the element described, its name now, what is not in the anchor]
    ["a label that is display: none", '<main><label for="a" style="display:none">SECRETLABEL</label><input id="a"></main>', "#a", "textbox", "SECRETLABEL"],
    ["a legend with the hidden attribute", '<main><fieldset id="a"><legend hidden>SECRETLEGEND</legend><p id="in">x</p></fieldset></main>', "#a", "group", "SECRETLEGEND"],
    ["a caption that is display: none", '<main><table id="a"><caption style="display:none">SECRETCAP</caption><tbody><tr><td id="in">c</td></tr></tbody></table></main>', "#a", "table", "SECRETCAP"],
    ["a figcaption with the hidden attribute", '<main><figure id="a"><figcaption hidden>SECRETFIG</figcaption><p id="in">y</p></figure></main>', "#a", "figure", "SECRETFIG"],
    ["a label in a hidden container", '<main><div hidden><label for="a">SECRETLABEL</label></div><input id="a"></main>', "#a", "textbox", "SECRETLABEL"],
  ];

  it.each(CASES)("names the element by its role alone: %s", (_, html, selector, name, secret) => {
    setPage(html);
    const anchor = describeElement(document.querySelector(selector) as Element);
    expect(anchor.name).toBe(name);
    expect(JSON.stringify(anchor)).not.toContain(secret);
  });

  it.each(CASES.filter(([, , , , secret]) => secret !== "SECRETLABEL"))(
    "is not the place of what is inside: %s",
    (_, html, _selector, _name, secret) => {
      setPage(html);
      const anchor = describeElement(document.getElementById("in") as Element);
      expect(anchor.context.within).toBeNull();
      expect(JSON.stringify(anchor)).not.toContain(secret);
    }
  );

  it.each(CASES)("is not in what an area covers: %s", (_, html, _selector, _name, secret) => {
    setPage(html);
    const target = document.getElementById("a") as Element;
    pin(target, { x: 10, y: 10, w: 200, h: 60 });
    Object.defineProperty(document, "elementsFromPoint", { value: () => [target, document.body], configurable: true });
    const anchor = describeArea({ x: 0, y: 0, w: 300, h: 100 });
    // With no name left it is not an element that an area covers by name.
    expect(anchor.covers).toEqual([]);
    expect(JSON.stringify(anchor)).not.toContain(secret);
  });

  it("is still the name and the place when it is drawn, and when it is read through aria-labelledby", () => {
    setPage(`<main>
      <label for="a">Shown label</label><input id="a">
      <table id="t"><caption>Shown caption</caption><tbody><tr><td id="tc">c</td></tr></tbody></table>
      <input id="b" aria-labelledby="hidden-label"><label id="hidden-label" for="b" hidden>Referenced label</label>
    </main>`);
    expect(describeElement(document.getElementById("a") as Element).name).toBe('textbox "Shown label"');
    expect(describeElement(document.getElementById("tc") as Element).context.within).toBe('table "Shown caption"');
    expect(describeElement(document.getElementById("b") as Element).name).toBe('textbox "Referenced label"');
    const target = document.getElementById("a") as Element;
    pin(target, { x: 10, y: 10, w: 200, h: 60 });
    Object.defineProperty(document, "elementsFromPoint", { value: () => [target, document.body], configurable: true });
    expect(describeArea({ x: 0, y: 0, w: 300, h: 100 }).covers).toEqual(['textbox "Shown label"']);
  });
});

describe("the column of a cell whose header is not drawn is null", () => {
  const columnOf = (selector: string) => describeElement(document.querySelector(selector) as Element).context.column;

  it("is null for the cell under a header that is display: none, and the next header is not its column", () => {
    setPage(
      '<table><tbody><tr><th style="display:none">SECRETCOL</th><th>Real</th></tr><tr><td id="a">a</td><td id="b">b</td></tr></tbody></table>'
    );
    const anchor = describeElement(document.getElementById("a") as Element);
    expect(anchor.context.column).toBeNull();
    expect(JSON.stringify(anchor)).not.toContain("SECRETCOL");
    expect(JSON.stringify(describeElement(document.getElementById("b") as Element))).not.toContain("SECRETCOL");
  });

  it("is null for a header that is drawn but aria-hidden, over a cell that is not", () => {
    setPage(
      '<table><thead aria-hidden="true"><tr><th>SECRETCOL</th><th>Other</th></tr></thead><tbody><tr><td id="a">a</td><td id="b">b</td></tr></tbody></table>'
    );
    expect(columnOf("#a")).toBeNull();
    expect(columnOf("#b")).toBeNull();
    expect(JSON.stringify(describeElement(document.getElementById("a") as Element))).not.toContain("SECRETCOL");
    // The same table with the header exposed names the columns.
    setPage(
      '<table><thead><tr><th>Shown</th><th>Other</th></tr></thead><tbody><tr><td id="a">a</td><td id="b">b</td></tr></tbody></table>'
    );
    expect(columnOf("#a")).toBe("Shown");
    expect(columnOf("#b")).toBe("Other");
  });

  it.each([
    ["the header cell is visibility: hidden", '<tr><th style="visibility:hidden">SECRETCOL</th></tr>'],
    ["the header cell has the hidden attribute", "<tr><th hidden>SECRETCOL</th></tr>"],
    ["the header row is hidden", "<tr hidden><th>SECRETCOL</th></tr>"],
    ["the header group is display: none", '<thead style="display:none"><tr><th>SECRETCOL</th></tr></thead>'],
  ])("is null when %s", (_, head) => {
    setPage(`<table><tbody>${head}<tr><td id="a">a</td></tr></tbody></table>`);
    const anchor = describeElement(document.getElementById("a") as Element);
    expect(anchor.context.column).toBeNull();
    expect(JSON.stringify(anchor)).not.toContain("SECRETCOL");
  });

  it("is null for a header that a headers attribute names and that is not drawn, and does not go on to the next one", () => {
    setPage(`<table><tbody>
      <tr><th id="h1" style="display:none">SECRETCOL</th><th id="h2">Second</th></tr>
      <tr><td id="a" headers="h1">a</td><td id="b" headers="h2">b</td><td id="c" headers="h1 h2">c</td></tr>
    </tbody></table>`);
    expect(columnOf("#a")).toBeNull();
    expect(columnOf("#b")).toBe("Second");
    expect(columnOf("#c")).toBeNull();
  });

  it("is null for a header that is in a private region, whether by position or by a headers attribute", () => {
    setPage(`<table><tbody>
      <tr><th id="p1" data-feedback-private>PRIVATECOL</th><th id="p2">Plain</th></tr>
      <tr><td id="a">a</td><td id="b">b</td><td id="c" headers="p1">c</td><td id="d" headers="p1 p2">d</td></tr>
    </tbody></table>`);
    expect(columnOf("#a")).toBeNull();
    expect(columnOf("#c")).toBeNull();
    expect(columnOf("#d")).toBeNull();
    for (const id of ["a", "b", "c", "d"]) {
      expect(JSON.stringify(describeElement(document.getElementById(id) as Element))).not.toContain("PRIVATECOL");
      expect(JSON.stringify(describeElement(document.getElementById(id) as Element))).not.toContain("[hidden]");
    }
  });

  it("is the name of the header when it is drawn, by position and by a headers attribute", () => {
    setPage(`<table><tbody>
      <tr><th id="h1">First</th><th id="h2" style="visibility:visible">Second</th></tr>
      <tr><td id="a">a</td><td id="b">b</td><td id="c" headers="h2">c</td></tr>
    </tbody></table>`);
    expect(columnOf("#a")).toBe("First");
    expect(columnOf("#b")).toBe("Second");
    expect(columnOf("#c")).toBe("Second");
  });
});

describe("a quote whose block is not drawn is not described", () => {
  /** What a triple click selects: the contents of one element. */
  const contentsOf = (selector: string): Range => {
    const range = document.createRange();
    range.selectNodeContents(document.querySelector(selector) as Element);
    return range;
  };

  it("gives nothing for a word that is drawn again inside a paragraph that is visibility: hidden", () => {
    setPage(
      '<p id="p" data-testid="hidden-parent" style="visibility:hidden">Before <span id="shown" style="visibility:visible">shown</span> after HIDDENTEXT</p>'
    );
    const range = textRange(document.getElementById("p") as Element, "shown");
    expect(describeRange(range)).toBeNull();
  });

  it.each([
    ["a div with the hidden attribute above it", '<main><div hidden><p id="t">SECRETA quote words here</p></div></main>'],
    ["display: none", '<main><p id="t" style="display:none">SECRETA quote words here</p></main>'],
    ["visibility: hidden", '<main><p id="t" style="visibility:hidden">SECRETA quote words here</p></main>'],
    ["the hidden attribute", '<main><p id="t" hidden>SECRETA quote words here</p></main>'],
    ["the body of a closed details", '<main><details><summary>S</summary><p id="t">SECRETA quote words here</p></details></main>'],
    ["content-visibility: hidden above it", '<main><div style="content-visibility:hidden"><p id="t">SECRETA quote words here</p></div></main>'],
    ["a container that is display: none, three levels up", '<main><div style="display:none"><div><section><p id="t">SECRETA quote words here</p></section></div></div></main>'],
  ])("gives nothing for the contents of a block with %s", (_, html) => {
    setPage(html);
    expect(describeRange(contentsOf("#t"))).toBeNull();
    const range = textRange(document.getElementById("t") as Element, "quote words");
    expect(describeRange(range)).toBeNull();
  });

  it("gives nothing for a light child that an open shadow tree has no slot for", () => {
    setPage('<main><div id="host"><p id="t" slot="nowhere">SECRETA quote words here</p></div></main>');
    (document.getElementById("host") as Element).attachShadow({ mode: "open" }).innerHTML = '<slot name="x"></slot>';
    expect(describeRange(contentsOf("#t"))).toBeNull();
  });

  it("describes a block that sets visibility: visible again inside something hidden, and one that is only aria-hidden", () => {
    setPage(`<main>
      <div style="visibility:hidden"><p id="back" style="visibility:visible">Drawn again words here</p></div>
      <p id="aria" aria-hidden="true">Aria hidden words that are still drawn</p>
    </main>`);
    const back = describeRange(contentsOf("#back")) as TextAnchor;
    expect(back.quote).toBe("Drawn again words here");
    expect(back.block).toBe("#back");
    expect((describeRange(contentsOf("#aria")) as TextAnchor).quote).toBe("Aria hidden words that are still drawn");
  });

  it("describes the summary of a closed details, which is drawn", () => {
    setPage('<main><details><summary id="s">Summary words here</summary><p>Body</p></details></main>');
    expect((describeRange(contentsOf("#s")) as TextAnchor).quote).toBe("Summary words here");
  });

  it("describes a block in an open shadow tree's slot, which is drawn where the slot is", () => {
    setPage('<main><div id="host"><p id="t" slot="x">Slotted words here</p></div></main>');
    (document.getElementById("host") as Element).attachShadow({ mode: "open" }).innerHTML = '<slot name="x"></slot>';
    expect((describeRange(contentsOf("#t")) as TextAnchor).quote).toBe("Slotted words here");
  });
});

describe("a scroller that is not drawn gives no name and no attribute to the place of what is in it", () => {
  function scrollers() {
    setPage(`<main>
      <div id="hs" aria-label="Section SECRETSCROLL" data-testid="secret-box" style="visibility:hidden"><p id="hp" style="visibility:visible">Visible child words</p></div>
      <div id="outer" aria-label="Outer list"><div id="inner" role="log" aria-label="Inner SECRETSCROLL" style="visibility:hidden"><p id="ip" style="visibility:visible">Inside inner words</p></div></div>
      <div id="vs" aria-label="Shown list"><p id="vp">Visible words</p></div>
    </main>`);
    makeScroller(document.getElementById("hs") as HTMLElement, { x: 0, y: 0, w: 300, h: 150 }, { h: 600 });
    makeScroller(document.getElementById("outer") as HTMLElement, { x: 0, y: 200, w: 300, h: 150 }, { h: 600 });
    makeScroller(document.getElementById("inner") as HTMLElement, { x: 0, y: 220, w: 280, h: 100 }, { h: 500 });
    makeScroller(document.getElementById("vs") as HTMLElement, { x: 0, y: 400, w: 300, h: 150 }, { h: 600 });
    place(document.getElementById("hp") as Element, document.getElementById("hs") as HTMLElement, { x: 10, y: 20, w: 100, h: 20 });
    place(document.getElementById("ip") as Element, document.getElementById("inner") as HTMLElement, { x: 10, y: 20, w: 100, h: 20 });
    place(document.getElementById("vp") as Element, document.getElementById("vs") as HTMLElement, { x: 10, y: 20, w: 100, h: 20 });
  }

  it("is the bare tag or role for an element in it, with the box of the same scroller", () => {
    scrollers();
    const hidden = describeElement(document.getElementById("hp") as Element);
    expect(hidden.scroller).toBe("div");
    expect(hidden.box).toEqual({ x: 10, y: 20, w: 100, h: 20 });
    expect(JSON.stringify(hidden)).not.toContain("SECRETSCROLL");
    // Not the scroller above it: the nearest one is not drawn, and the next one is another element.
    const inner = describeElement(document.getElementById("ip") as Element);
    expect(inner.scroller).toBe("log");
    expect(inner.box).toEqual({ x: 10, y: 20, w: 100, h: 20 });
    expect(JSON.stringify(inner)).not.toContain("SECRETSCROLL");
  });

  it("is the same for a quote and for an area", () => {
    scrollers();
    const quote = describeRange(textRange(document.getElementById("hp") as Element, "Visible")) as TextAnchor;
    expect(quote.scroller).toBe("div");
    expect(JSON.stringify(quote)).not.toContain("SECRETSCROLL");
    Object.defineProperty(document, "elementsFromPoint", {
      value: () => [document.getElementById("ip"), document.getElementById("inner"), document.getElementById("outer"), document.body],
      configurable: true,
    });
    const area = describeArea({ x: 10, y: 240, w: 100, h: 20 });
    expect(area.scroller).toBe("log");
    expect(area.box).toEqual({ x: 10, y: 20, w: 100, h: 20 });
    expect(JSON.stringify(area)).not.toContain("SECRETSCROLL");
  });

  it("is a name and a selector as before for a scroller that is drawn", () => {
    scrollers();
    expect(describeElement(document.getElementById("vp") as Element).scroller).toBe("#vs");
    expect((describeRange(textRange(document.getElementById("vp") as Element, "Visible")) as TextAnchor).scroller).toBe("#vs");
  });

  it("is a selector as before for a scroller that is only aria-hidden: it is drawn", () => {
    setPage(
      '<main><div id="as" aria-hidden="true" aria-label="Drawn list" data-testid="drawn-box"><p id="ap">Words</p></div></main>'
    );
    makeScroller(document.getElementById("as") as HTMLElement, { x: 0, y: 0, w: 300, h: 150 }, { h: 600 });
    place(document.getElementById("ap") as Element, document.getElementById("as") as HTMLElement, { x: 10, y: 20, w: 100, h: 20 });
    expect(describeElement(document.getElementById("ap") as Element).scroller).toBe('[data-testid="drawn-box"]');
  });

  it("is still [hidden] for a private scroller", () => {
    setPage('<main><div id="ps" data-feedback-private aria-label="Private list"><p id="pp">Private words</p></div></main>');
    makeScroller(document.getElementById("ps") as HTMLElement, { x: 0, y: 0, w: 300, h: 150 }, { h: 600 });
    place(document.getElementById("pp") as Element, document.getElementById("ps") as HTMLElement, { x: 10, y: 20, w: 100, h: 20 });
    expect(describeElement(document.getElementById("pp") as Element).scroller).toBe('div "[hidden]"');
  });
});

describe("what a shadow tree draws inside a private region or a field is not in the words around a quote", () => {
  it.each([
    ["a private region", '<span data-feedback-private>', "</span>"],
    ["a field", '<div contenteditable="true">', "</div>"],
  ])("leaves out an element and a text that are slotted into %s", (_, open, close) => {
    setPage(
      '<main><div id="host"><span id="q" slot="a">Quote words here</span> <span slot="b">SECRETSLOT words</span>SECRETBARE text</div></main>'
    );
    (document.getElementById("host") as Element).attachShadow({ mode: "open" }).innerHTML =
      `<p><slot name="a"></slot> ${open}<slot name="b"></slot><slot></slot>${close}</p>`;
    const anchor = describeRange(textRange(document.getElementById("q") as Element, "Quote")) as TextAnchor;
    expect(anchor.quote).toBe("Quote");
    expect(anchor.suffix).toBe(" words here");
    expect(JSON.stringify(anchor)).not.toContain("SECRET");
  });
});

describe("an id and a selector are not written for an element in a shadow tree", () => {
  it("writes neither, even when the place to look in is an element inside the shadow tree", () => {
    setPage('<main><div id="host"></div></main>');
    const root = (document.getElementById("host") as Element).attachShadow({ mode: "open" });
    root.innerHTML = '<div id="wrap"><button id="save" aria-label="Save now">Save</button></div>';
    const button = root.getElementById("save") as Element;
    const anchor = describeElement(button, { root: root.getElementById("wrap") as Element });
    expect(anchor.id).toBeNull();
    expect(anchor.selector).toBeNull();
    expect(anchor.name).toBe('button "Save now"');
    // The same button in the light tree has both.
    setPage('<main><div id="wrap"><button id="save" aria-label="Save now">Save</button></div></main>');
    const light = describeElement(document.getElementById("save") as Element, { root: document.getElementById("wrap") as Element });
    expect(light.id).toBe("save");
    expect(light.selector).toBe("#save");
  });
});

describe("what a hidden ancestor holds is not in the anchor of a child that is drawn again", () => {
  const drawn = 'style="visibility: visible"';
  // No id on the element: an own id is the shortest selector and would hide what the hops and the ancestors do.
  const go = () => document.querySelector("[data-go]") as Element;

  it("takes no test id from an ancestor that is not drawn, and takes it from one that is", () => {
    setPage(`<main><div data-testid="hidden-box" style="visibility: hidden"><button data-go ${drawn}>Go</button></div></main>`);
    expect(describeElement(go()).testId).toBeNull();
    setPage(`<main><div data-testid="hidden-box"><button data-go ${drawn}>Go</button></div></main>`);
    expect(describeElement(go()).testId).toEqual({ id: "hidden-box", inside: true, unique: true });
  });

  it("goes on to the next test id above a hidden one", () => {
    setPage(
      `<main data-testid="outer-box"><div data-testid="hidden-box" style="visibility: hidden"><button data-go ${drawn}>Go</button></div></main>`
    );
    expect(describeElement(go()).testId?.id).toBe("outer-box");
  });

  it("does not put the test id of an ancestor that is not drawn into a selector", () => {
    setPage(
      `<main><div data-testid="hidden-box" style="visibility: hidden"><button data-go ${drawn}>Save</button></div>` +
        '<div data-testid="shown-box"><button>Save</button></div></main>'
    );
    const anchor = describeElement(go());
    expect(anchor.selector ?? "").not.toContain("hidden-box");
    setPage(
      `<main><div data-testid="shown-box"><button data-go ${drawn}>Save</button></div>` +
        '<div data-testid="other-box"><button>Save</button></div></main>'
    );
    expect(describeElement(go()).selector).toBe('[data-testid="shown-box"] button');
  });

  it("does not put an attribute of an ancestor that is not drawn into a hop of a selector", () => {
    setPage(
      `<main><span aria-label="Hidden label" style="visibility: hidden"><button data-go ${drawn}>Save</button></span>` +
        '<span aria-label="Other label"><button>Save</button></span></main>'
    );
    const anchor = describeElement(go());
    expect(anchor.selector ?? "").not.toContain("Hidden label");
    setPage(
      `<main><span aria-label="Shown label"><button data-go ${drawn}>Save</button></span>` +
        '<span aria-label="Other label"><button>Save</button></span></main>'
    );
    expect(describeElement(go()).selector).toBe('span[aria-label="Shown label"] > button');
  });

  it("names no landmark and no container from an ancestor that is not drawn", () => {
    setPage(`<main><nav aria-label="Hidden menu" style="visibility: hidden"><button data-go ${drawn}>Go</button></nav></main>`);
    const hidden = describeElement(go()).context;
    expect(hidden.landmark).toBe("main");
    expect(hidden.within).toBeNull();
    setPage(`<main><nav aria-label="Shown menu"><button data-go ${drawn}>Go</button></nav></main>`);
    const shown = describeElement(go()).context;
    expect(shown.landmark).toBe('navigation "Shown menu"');
    expect(shown.within).toBe('navigation "Shown menu"');
  });

  it("writes none of it into the block of a quote either", () => {
    setPage(
      `<main><div data-testid="hidden-box" style="visibility: hidden"><p data-go ${drawn}>Some drawn words</p></div>` +
        '<div data-testid="shown-box"><p>Some drawn words</p></div></main>'
    );
    const anchor = describeRange(textRange(go(), "drawn")) as TextAnchor;
    expect(JSON.stringify(anchor)).not.toContain("hidden-box");
  });
});
