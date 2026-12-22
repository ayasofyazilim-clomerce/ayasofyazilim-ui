import {
  describeArea,
  describeElement,
  describeRange,
  findAnchor,
  type AreaAnchor,
  type Box,
  type ElementAnchor,
  type TextAnchor,
} from "@ayasofyazilim-clomerce/ui/lib/page-anchors";

/**
 * `findAnchor` is built to one rule: take the candidates that the stored evidence allows, remove those that a veto
 * refuses, and answer only if exactly one is left. These tests are the wrong answers that five independent reviews found in
 * an earlier version, one each, plus the cases that make the rule hold: what is gone, doubled, moved, edited or hidden gives
 * `null`, never another element or another piece of text.
 */

function mount(html: string): HTMLElement {
  document.body.innerHTML = html;
  return document.body;
}

function byId<T extends Element = HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`no #${id}`);
  return element as unknown as T;
}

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
  Object.defineProperty(element, name, { value, writable: true, configurable: true });
}

function makeScroller(element: HTMLElement, box: Box) {
  element.style.overflowY = "auto";
  define(element, "scrollTop", 0);
  define(element, "scrollLeft", 0);
  define(element, "clientHeight", box.h);
  define(element, "clientWidth", box.w);
  define(element, "scrollHeight", box.h * 4);
  define(element, "scrollWidth", box.w);
  element.getBoundingClientRect = () => rect(box.x, box.y, box.w, box.h);
}

/** A range over the first occurrence of `quote` in one text node of `element`. */
function rangeOf(element: Element, quote: string): Range {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const at = (node as Text).data.indexOf(quote);
    if (at !== -1) {
      const range = document.createRange();
      range.setStart(node, at);
      range.setEnd(node, at + quote.length);
      return range;
    }
  }
  throw new Error(`no "${quote}" in the element`);
}

function elementAnchor(id: string): ElementAnchor {
  return describeElement(byId(id));
}

function textAnchor(range: Range): TextAnchor {
  const anchor = describeRange(range);
  if (!anchor) throw new Error("the range could not be described");
  return anchor;
}

/** What `findAnchor` answered for a text anchor: the quoted text and the node it starts in, or `null`. */
function found(range: Range | null): { text: string; node: Node } | null {
  return range ? { text: range.toString(), node: range.startContainer } : null;
}

afterEach(() => {
  document.body.innerHTML = "";
});

// ---------------------------------------------------------------------------------------------------------------------
// Element
// ---------------------------------------------------------------------------------------------------------------------

describe("findAnchor: an element by its own test id", () => {
  const PAGE = `
    <main aria-label="Orders">
      <table aria-label="Open orders"><tbody><tr>
        <td id="cell" data-testid="status-cell">Open</td>
      </tr></tbody></table>
      <table aria-label="Late orders"><tbody><tr><td id="other">Late</td></tr></tbody></table>
    </main>`;

  it("finds it when what it says has changed", () => {
    mount(PAGE);
    const anchor = elementAnchor("cell");
    byId("cell").textContent = "Closed";
    expect(findAnchor(anchor, document)).toBe(byId("cell"));
  });

  it("finds it when it has moved inside the container it was in", () => {
    mount(PAGE);
    const anchor = elementAnchor("cell");
    const row = byId("cell").parentElement as HTMLElement;
    const second = document.createElement("td");
    second.textContent = "x";
    row.insertBefore(second, byId("cell"));
    expect(findAnchor(anchor, document)).toBe(byId("cell"));
  });

  it("is null when the test id is now in another container", () => {
    mount(PAGE);
    const anchor = elementAnchor("cell");
    byId("other").setAttribute("data-testid", "status-cell");
    byId("cell").removeAttribute("data-testid");
    expect(findAnchor(anchor, document)).toBeNull();
  });

  it("is null when the test id is on another kind of element", () => {
    mount(PAGE);
    const anchor = elementAnchor("cell");
    byId("cell").removeAttribute("data-testid");
    const button = document.createElement("button");
    button.setAttribute("data-testid", "status-cell");
    button.textContent = "Open";
    byId("cell").parentElement?.append(button);
    expect(findAnchor(anchor, document)).toBeNull();
  });

  it("is null when the test id is on two elements now and nothing else says which", () => {
    mount(PAGE);
    const anchor = elementAnchor("cell");
    byId("cell").textContent = "Closed";
    const twin = byId("cell").cloneNode(true) as HTMLElement;
    twin.removeAttribute("id");
    byId("cell").after(twin);
    expect(findAnchor(anchor, document)).toBeNull();
  });

  it("trusts a test id that is on one element without checking the name (documented): another element that took it is found", () => {
    mount(PAGE);
    const anchor = elementAnchor("cell");
    byId("cell").remove();
    const replacement = document.createElement("td");
    replacement.id = "replacement";
    replacement.setAttribute("data-testid", "status-cell");
    replacement.textContent = "Done";
    byId("other").parentElement?.parentElement?.parentElement?.querySelector("tr")?.append(replacement);
    // Same kind, and the same container? It is in the other table: refused. In the first table's row it would be found.
    expect(findAnchor(anchor, document)).toBeNull();
  });

  it("is null for an element that is not drawn now", () => {
    mount(PAGE);
    const anchor = elementAnchor("cell");
    byId("cell").style.display = "none";
    expect(findAnchor(anchor, document)).toBeNull();
  });

  it("is null for an element that is inside a private region now", () => {
    mount(PAGE);
    const anchor = elementAnchor("cell");
    byId("cell").parentElement?.setAttribute("data-feedback-private", "");
    expect(findAnchor(anchor, document)).toBeNull();
  });
});

describe("findAnchor: an element by a selector", () => {
  it("finds it by a selector whose last hop names it", () => {
    mount(`<form aria-label="Filters"><input name="query" aria-label="Search"><input name="other" aria-label="Other"></form>`);
    const target = document.querySelector("input") as HTMLElement;
    const anchor = describeElement(target);
    expect(anchor.selector).toMatch(/name|aria-label/);
    // Its name is the same in a second place now, so only the selector, whose last hop names it, can say which one it is.
    const twin = document.createElement("input");
    twin.setAttribute("aria-label", "Search");
    document.querySelector("form")?.append(twin);
    expect(findAnchor(anchor, document)).toBe(target);
  });

  it("finds it by an id that was on one element", () => {
    mount(`<main><p id="target">Status</p></main>`);
    const anchor = elementAnchor("target");
    expect(anchor.id).toBe("target");
    expect(findAnchor(anchor, document)).toBe(byId("target"));
  });

  it("is null when an element with the id is no longer the kind of element it was", () => {
    mount(`<main><button id="target">Save</button></main>`);
    const anchor = elementAnchor("target");
    byId("target").replaceWith(Object.assign(document.createElement("a"), { id: "target", textContent: "Save", href: "#x" }));
    expect(findAnchor(anchor, document)).toBeNull();
  });

  it("is null when a wrapper takes the target's place under a selector of tags only (the target is still drawn)", () => {
    mount(`
      <div>Intro</div>
      <section aria-label="Filters"><div>Status</div></section>`);
    const target = document.querySelector("section > div") as HTMLElement;
    const anchor = describeElement(target);
    expect(anchor.id).toBeNull();
    const wrapper = document.createElement("div");
    target.replaceWith(wrapper);
    wrapper.append(target);
    // The wrapper and the target now both read "Status": two candidates, and the answer is not the wrapper.
    const result = findAnchor(anchor, document);
    expect(result).not.toBe(wrapper);
    expect(result).toBeNull();
  });

  it("is null for a nested list item that took the same content-derived name", () => {
    mount(`<ul aria-label="Steps"><li>Pay</li></ul>`);
    const inner = document.querySelector("li") as HTMLElement;
    const anchor = describeElement(inner);
    const outer = document.createElement("li");
    inner.replaceWith(outer);
    outer.append(inner);
    const result = findAnchor(anchor, document);
    expect(result).not.toBe(outer);
    expect(result).toBeNull();
  });
});

describe("findAnchor: an element by its role and name", () => {
  const PAGE = `
    <main aria-label="Orders">
      <h2>Open orders</h2>
      <section aria-label="Actions"><button data-save>Save</button><button>Cancel</button></section>
      <section aria-label="Other"><button>Print</button></section>
    </main>`;
  const save = () => document.querySelector("[data-save]") as HTMLElement;

  it("finds the one element that has the role and the name, in the place it was", () => {
    mount(PAGE);
    const anchor = describeElement(save());
    expect(anchor.nameUnique).toBe(true);
    // Something above it changes; the place holds.
    const note = document.createElement("p");
    note.textContent = "A new note";
    save().parentElement?.before(note);
    expect(findAnchor(anchor, document)).toBe(save());
  });

  it("is null when another element with the same role and name appears, anywhere", () => {
    mount(PAGE);
    const anchor = describeElement(save());
    const twin = document.createElement("button");
    twin.textContent = "Save";
    document.querySelector('[aria-label="Other"]')?.append(twin);
    expect(findAnchor(anchor, document)).toBeNull();
  });

  it("is null when the element moved to another container", () => {
    mount(PAGE);
    const anchor = describeElement(save());
    document.querySelector('[aria-label="Other"]')?.append(save());
    expect(findAnchor(anchor, document)).toBeNull();
  });

  it("is null for an anchor made when another element had the same role and name", () => {
    mount(`<main><button data-save>Save</button><button id="b">Save</button></main>`);
    const anchor = describeElement(save());
    expect(anchor.nameUnique).toBeUndefined();
    byId("b").remove();
    expect(findAnchor(anchor, document)).toBeNull();
  });

  it("is null for an anchor from before names were checked for being the only one (no nameUnique)", () => {
    mount(PAGE);
    const anchor = { ...describeElement(save()) };
    delete anchor.nameUnique;
    expect(findAnchor(anchor, document)).toBeNull();
  });

  it("is null when the heading above it that the anchor stored is another one now", () => {
    mount(PAGE);
    const anchor = describeElement(save());
    document.querySelector("h2")!.textContent = "Late orders";
    expect(findAnchor(anchor, document)).toBeNull();
  });

  it("is null when it carries a test id of its own that is another one", () => {
    mount(`<main><button data-save data-testid="save-a">Save</button></main>`);
    const anchor = describeElement(save());
    // Not unique by test id any more (it is on two elements), and the name is unique: the element is found...
    save().setAttribute("data-testid", "save-b");
    // ...unless it now says it is another element.
    expect(findAnchor({ ...anchor, testId: { id: "save-a", inside: false, unique: false } }, document)).toBeNull();
  });
});

describe("findAnchor: a control named by a wrapping label", () => {
  it("is never named uniquely: the label names its first control, so a clone put before it takes the name", () => {
    mount(`<main><label>Total <input name="t"></label></main>`);
    const original = document.querySelector("input") as HTMLElement;
    const anchor = describeElement(original);
    expect(anchor.nameUnique).toBeUndefined();
    // The clone goes in before the original inside the label: the label now names the clone.
    const clone = document.createElement("input");
    original.before(clone);
    expect(findAnchor(anchor, document)).toBeNull();
  });

  it("is not named uniquely when a label for its id names it (a second element with the id would take the name), but its id still finds it", () => {
    mount(`<main><label for="total">Total</label> <input id="total"></main>`);
    const anchor = elementAnchor("total");
    expect(anchor.nameUnique).toBeUndefined();
    expect(findAnchor(anchor, document)).toBe(byId("total"));
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// Text
// ---------------------------------------------------------------------------------------------------------------------

describe("findAnchor: text in a block with an identifier", () => {
  it("finds the quote in its block", () => {
    mount(`<p id="blk">Please check the <b>delivery address</b> before you pay.</p><p>Another paragraph.</p>`);
    const anchor = textAnchor(rangeOf(byId("blk"), "delivery address"));
    expect(anchor.block).toBe("#blk");
    expect(found(findAnchor(anchor, document))?.text).toBe("delivery address");
  });

  it("is null when the quote is edited", () => {
    mount(`<p id="blk">Please check the delivery address before you pay.</p>`);
    const anchor = textAnchor(rangeOf(byId("blk"), "delivery address"));
    byId("blk").textContent = "Please check the billing address before you pay.";
    expect(findAnchor(anchor, document)).toBeNull();
  });

  it("is null when the quote has the words around it of the original on one side only (the other side changed)", () => {
    mount(`<p id="blk">Click Save to continue. Click Save to finish.</p>`);
    const anchor = textAnchor(rangeOf(byId("blk"), "Save"));
    // The first sentence goes; the second has the same words before "Save" but not after it.
    byId("blk").textContent = "Click Save to finish.";
    expect(findAnchor(anchor, document)).toBeNull();
  });

  it("is null when the original is edited and another copy has the words before it", () => {
    mount(`<p id="blk"><span id="s1">Click Save to continue.</span> <span id="s2">Click Save to finish.</span></p>`);
    const anchor = textAnchor(rangeOf(byId("s1"), "Save"));
    byId("s1").remove();
    expect(findAnchor(anchor, document)).toBeNull();
  });

  it("is null when the original is hidden and another copy is left in the block", () => {
    mount(`<p id="blk"><span id="s1">Click Save to continue.</span> <span id="s2">Click Save to finish.</span></p>`);
    const anchor = textAnchor(rangeOf(byId("s1"), "Save"));
    byId("s1").style.display = "none";
    expect(findAnchor(anchor, document)).toBeNull();
  });

  it("is null when only a short suffix agrees (a one-character suffix is not agreement)", () => {
    mount(`<p id="blk">Alpha Beta Straße. Gamma Delta Straße</p>`);
    const anchor = textAnchor(rangeOf(byId("blk"), "Straße"));
    expect(anchor.suffix.length).toBeGreaterThan(0);
    byId("blk").textContent = "Alpha Beta Platz. Gamma Delta Straße";
    expect(findAnchor(anchor, document)).toBeNull();
  });

  it("is null when three near-identical sentences are left and the original is gone", () => {
    mount(`
      <p id="blk"><span id="a">Pay the invoice today please.</span>
      <span id="b">Pay the invoice tomorrow please.</span>
      <span id="c">Pay the invoice later please.</span></p>`);
    const anchor = textAnchor(rangeOf(byId("a"), "invoice"));
    byId("a").remove();
    expect(findAnchor(anchor, document)).toBeNull();
  });

  it("is null for a block that says the same sentence twice: the second one agrees on the words after it, so it is not told apart", () => {
    mount(`<p id="blk">Save to continue. Save to continue.</p>`);
    const anchor = textAnchor(rangeOf(byId("blk"), "Save"));
    expect(anchor.uniqueInBlock).toBeUndefined();
    expect(findAnchor(anchor, document)).toBeNull();
  });

  it("is null when two places in the block fit equally (a tie gives null)", () => {
    mount(`<p id="blk">Save</p>`);
    const anchor = textAnchor(rangeOf(byId("blk"), "Save"));
    // A whole block with nothing around the quote; now the block is "Save Save": the first has a suffix, the second a prefix.
    byId("blk").textContent = "Save Save";
    expect(findAnchor(anchor, document)).toBeNull();
  });

  it("a side that was stored empty means the edge of the block: the quote at the edge is found, the same words inside are not", () => {
    mount(`<p id="blk">Save and go on to the next page when you are ready.</p>`);
    const anchor = textAnchor(rangeOf(byId("blk"), "Save"));
    expect(anchor.prefix).toBe("");
    byId("blk").textContent = "Please Save and go on to the next page when you are ready.";
    expect(findAnchor(anchor, document)).toBeNull();
  });
});

describe("findAnchor: text where the block says nothing (found as the only place on the page)", () => {
  it("finds the quote on the page when it was the only place that fitted, and is the only one now", () => {
    mount(`<div><p>The delivery address is shown below this text in the page.</p></div>`);
    const anchor = textAnchor(rangeOf(document.body, "delivery address"));
    expect(anchor.block).toBeNull();
    expect(anchor.unique).toBe(true);
    const moved = document.createElement("section");
    moved.append(document.querySelector("p") as Node);
    document.body.append(moved);
    expect(found(findAnchor(anchor, document))?.text).toBe("delivery address");
  });

  it("is null when the quote was not the only place when it was described (no unique)", () => {
    mount(`<p>Use the code below.</p><p>Use the code below.</p>`);
    const anchor = textAnchor(rangeOf(document.querySelectorAll("p")[0] as Element, "code"));
    expect(anchor.unique).toBeUndefined();
    expect(findAnchor(anchor, document)).toBeNull();
  });

  it("is null when the same words with the same words around them are in two places now", () => {
    mount(`<div><p>The delivery address is shown below this text in the page.</p></div>`);
    const anchor = textAnchor(rangeOf(document.body, "delivery address"));
    expect(anchor.unique).toBe(true);
    const copy = document.createElement("p");
    copy.textContent = "The delivery address is shown below this text in the page.";
    document.body.append(copy);
    expect(findAnchor(anchor, document)).toBeNull();
  });

  it("is null when the quote's own span is removed and an earlier copy fits one side only", () => {
    mount(`<p>Press save <b id="bb">now and save</b> to continue.</p>`);
    const anchor = textAnchor(rangeOf(byId("bb"), "save"));
    byId("bb").remove();
    expect(findAnchor(anchor, document)).toBeNull();
  });

  it("is null in a block that is gone, hidden or private", () => {
    mount(`<div id="box"><p>The delivery address is shown below this text in the page.</p></div>`);
    const anchor = textAnchor(rangeOf(document.body, "delivery address"));
    byId("box").style.display = "none";
    expect(findAnchor(anchor, document)).toBeNull();
    byId("box").style.display = "";
    byId("box").setAttribute("data-feedback-private", "");
    expect(findAnchor(anchor, document)).toBeNull();
  });
});

describe("findAnchor: the block selector", () => {
  it("is null when the block selector matches two elements", () => {
    mount(`
      <div data-testid="card"><p>Total due: 12 euros, payable now.</p></div>
      <div data-testid="card"><p>Total due: 12 euros, payable now.</p></div>`);
    const anchor = textAnchor(rangeOf(document.querySelectorAll("p")[0] as Element, "12 euros"));
    const blocked: TextAnchor = { ...anchor, block: '[data-testid="card"] > p', unique: undefined };
    expect(findAnchor(blocked, document)).toBeNull();
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// Area
// ---------------------------------------------------------------------------------------------------------------------

describe("findAnchor: an area", () => {
  function twoPanels(): { first: HTMLElement; second: HTMLElement } {
    mount(`
      <div id="first" role="region" aria-label="Panel"><p>One</p></div>
      <div id="second" role="region" aria-label="Panel"><p>Two</p></div>`);
    const first = byId("first");
    const second = byId("second");
    makeScroller(first, { x: 0, y: 0, w: 400, h: 300 });
    makeScroller(second, { x: 500, y: 0, w: 400, h: 300 });
    return { first, second };
  }

  it("is found against its scroller, as the window box now", () => {
    mount(`<main id="pane" aria-label="Details"><p id="p">Body</p></main>`);
    makeScroller(byId("pane"), { x: 100, y: 50, w: 400, h: 300 });
    byId("p").getBoundingClientRect = () => rect(120, 70, 50, 20);
    document.elementsFromPoint = () => [byId("p"), byId("pane")];
    const anchor = describeArea({ x: 110, y: 60, w: 200, h: 100 }, document);
    delete (document as unknown as { elementsFromPoint?: unknown }).elementsFromPoint;
    expect(anchor.scroller).not.toBe("window");
    byId("pane").scrollTop = 40;
    const result = findAnchor(anchor, document);
    expect(result).toEqual({ box: { x: 110, y: 20, w: 200, h: 100 }, scroller: byId("pane") });
  });

  it("is found against the window when the scroller was the window", () => {
    mount(`<p>Body</p>`);
    const anchor = describeArea({ x: 10, y: 20, w: 30, h: 40 }, document);
    expect(anchor.scroller).toBe("window");
    expect(findAnchor(anchor, document)).toEqual({ box: { x: 10, y: 20, w: 30, h: 40 }, scroller: null });
  });

  it("is null when two scrolling regions have the same role and name and the first one is gone", () => {
    const { first } = twoPanels();
    first.getBoundingClientRect = () => rect(0, 0, 400, 300);
    document.elementsFromPoint = () => [byId("first")];
    const anchor = describeArea({ x: 50, y: 50, w: 100, h: 100 }, document);
    delete (document as unknown as { elementsFromPoint?: unknown }).elementsFromPoint;
    first.remove();
    expect(findAnchor(anchor, document)).toBeNull();
  });

  it("does not write role and name for a scroller that is not the only one with them (the describe side)", () => {
    const { first } = twoPanels();
    document.elementsFromPoint = () => [first];
    const anchor = describeArea({ x: 50, y: 50, w: 100, h: 100 }, document);
    delete (document as unknown as { elementsFromPoint?: unknown }).elementsFromPoint;
    expect(anchor.scroller).not.toBe('region "Panel"');
  });

  it("writes role and name for a scroller that is the only one with them", () => {
    mount(`<div id="only" role="region" aria-label="Panel"><p>One</p></div><div id="elsewhere"></div>`);
    makeScroller(byId("only"), { x: 0, y: 0, w: 400, h: 300 });
    document.elementsFromPoint = () => [byId("only")];
    const anchor: AreaAnchor = describeArea({ x: 50, y: 50, w: 100, h: 100 }, document);
    delete (document as unknown as { elementsFromPoint?: unknown }).elementsFromPoint;
    expect(anchor.scroller).toMatch(/Panel|#only/);
    expect(findAnchor(anchor, document)).not.toBeNull();
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// What the describe side must keep doing for the find side to hold
// ---------------------------------------------------------------------------------------------------------------------

describe("describing what an anchor is found by", () => {
  it("has no column for a cell whose headers attribute names an aria-hidden header, even with a header at its position", () => {
    mount(`<table aria-label="Orders"><thead><tr>
        <th id="h1" aria-hidden="true">Hidden name</th><th id="h2">Second</th>
      </tr></thead><tbody><tr>
        <td id="cell" headers="h1">value</td><td>other</td>
      </tr></tbody></table>`);
    const anchor = elementAnchor("cell");
    expect(anchor.context.column).toBeNull();
    expect(JSON.stringify(anchor)).not.toContain("Hidden name");
  });

  it("still gives the test id and the container name of an element inside an aria-hidden ancestor that is drawn", () => {
    mount(`<main><div aria-hidden="true" aria-label="Decor" data-testid="decor"><button id="b" data-testid="inner">Go</button></div></main>`);
    const anchor = elementAnchor("b");
    expect(anchor.testId).toEqual({ id: "inner", inside: false, unique: true });
    expect(findAnchor(anchor, document)).toBe(byId("b"));
    const plain = describeElement(byId("b"), { testIdAttribute: "data-testid" });
    expect(plain.context.landmark).toBe("main");
  });

  it("gives an ancestor's test id as inside, found again by the one element that carries it", () => {
    mount(`<main><section data-testid="panel"><button id="b">Go</button></section><section><button>Stop</button></section></main>`);
    const anchor = elementAnchor("b");
    expect(anchor.testId).toEqual({ id: "panel", inside: true, unique: true });
    // Without its id: the test id of the section and the name inside it say which button it is.
    const without = { ...anchor, id: null, selector: null };
    expect(findAnchor(without, document)).toBe(byId("b"));
    // A second button with the same name in the same section: two candidates.
    const twin = document.createElement("button");
    twin.textContent = "Go";
    byId("b").after(twin);
    expect(findAnchor(without, document)).toBeNull();
    // The same name in another section is not in the place the name was unique: still the one.
    twin.remove();
    const stop = document.querySelectorAll("section")[1]?.querySelector("button") as HTMLElement;
    stop.textContent = "Go";
    expect(findAnchor(without, document)).toBe(byId("b"));
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// What an independent review of the first version found: each is a wrong answer that is now `null`
// ---------------------------------------------------------------------------------------------------------------------

describe("findAnchor: a control named by a label for it", () => {
  it("is never named uniquely: a second element with the same id put before it takes the label, and the name", () => {
    mount(`<main><label for="x">Name</label><input id="x"></main>`);
    const target = byId("x");
    const anchor = describeElement(target);
    expect(anchor.nameUnique).toBeUndefined();
    const clone = target.cloneNode(true) as HTMLElement;
    target.before(clone);
    // The label names the first element with the id now: the clone. The id says nothing (two elements): so, null.
    expect(findAnchor(anchor, document)).toBeNull();
  });

  it("is null for a select and a button named that way too", () => {
    mount(`<main><label for="s">Pick</label><select id="s"><option>a</option></select></main>`);
    const select = byId("s");
    const anchor = describeElement(select);
    const clone = select.cloneNode(true) as HTMLElement;
    select.before(clone);
    expect(findAnchor(anchor, document)).toBeNull();
  });

  it("does not follow a label that was pointed at another control, when the target lost its id", () => {
    mount(`<main><label for="a">Name</label><input id="a"><input id="b"></main>`);
    const anchor = describeElement(byId("a"));
    document.querySelector("label")?.setAttribute("for", "b");
    byId("a").removeAttribute("id");
    expect(findAnchor(anchor, document)).toBeNull();
  });
});

describe("findAnchor: an element inside another of the same role", () => {
  it("is not found by its name when the outer element could take that name: the inner one removed gives null", () => {
    mount(`<ul aria-label="Items"><li>Alpha<ul><li id="inner">Alpha</li></ul></li></ul>`);
    const anchor = describeElement(byId("inner"));
    expect(anchor.nameUnique).toBeUndefined();
    byId("inner").remove();
    expect(findAnchor(anchor, document)).toBeNull();
  });
});

describe("findAnchor: text whose place was not alone when it was described", () => {
  it("is null when the same words in the same block agreed on both sides at the start: the edited original leaves the other one", () => {
    mount(`<p id="d">Shipments to the northern region are delivered within five working days of the order. Shipments to the southern region are delivered within five working days of the order.</p>`);
    const anchor = textAnchor(rangeOf(byId("d"), "five working days"));
    expect(anchor.uniqueInBlock).toBeUndefined();
    expect(findAnchor(anchor, document)).toBeNull();
    const node = byId("d").firstChild as Text;
    node.data = node.data.replace("within five", "inside five");
    expect(findAnchor(anchor, document)).toBeNull();
  });

  it("is null for the line that is left when the first of two equal lines is changed or removed", () => {
    mount(`<p id="d">Yes<br>No<br>Yes</p>`);
    const anchor = textAnchor(rangeOf(byId("d"), "Yes"));
    (byId("d").firstChild as Text).data = "Maybe";
    expect(findAnchor(anchor, document)).toBeNull();
    mount(`<p id="d">Delivery in five working days<br>Returns in thirty days<br>Delivery in five working days</p>`);
    const second = textAnchor(rangeOf(byId("d"), "Delivery in five working days"));
    byId("d").firstChild?.remove();
    expect(findAnchor(second, document)).toBeNull();
  });
});

describe("findAnchor: a copy of the words, with the original still there", () => {
  const SENTENCE = "Orders placed before noon on a working day are delivered within five working days";

  it("is null when the same sentence is added after the original in its block, which changes the original's surroundings", () => {
    mount(`<p id="d">${SENTENCE}</p>`);
    const anchor = textAnchor(rangeOf(byId("d"), "five working days"));
    expect(findAnchor(anchor, document)).not.toBeNull();
    const copy = document.createElement("span");
    copy.textContent = ` ${SENTENCE}`;
    byId("d").append(copy);
    expect(findAnchor(anchor, document)).toBeNull();
  });

  it("is null when the same sentence is added before it", () => {
    mount(`<p id="d">Five working days is the usual delivery time for orders placed before noon on a working day</p>`);
    const anchor = textAnchor(rangeOf(byId("d"), "Five working days"));
    const copy = document.createElement("span");
    copy.textContent = "Five working days is the usual delivery time for orders placed before noon on a working day ";
    byId("d").prepend(copy);
    expect(findAnchor(anchor, document)).toBeNull();
  });

  it("is null when the block is kept, the quote is edited away and a copy of the block stands elsewhere", () => {
    mount(`<p id="b1">Alpha Save Beta</p>`);
    const anchor = textAnchor(rangeOf(byId("b1"), "Save"));
    expect(anchor.unique).toBe(true);
    const copy = document.createElement("p");
    copy.textContent = "Alpha Save Beta";
    document.body.append(copy);
    byId("b1").textContent = "Zed";
    expect(findAnchor(anchor, document)).toBeNull();
  });

  it("is still found where the block moved: the block's selector says which block it is", () => {
    mount(`<section><p id="b1">Alpha Save Beta and more words to read here</p></section><div id="other"></div>`);
    const anchor = textAnchor(rangeOf(byId("b1"), "Save"));
    byId("other").append(byId("b1"));
    expect(found(findAnchor(anchor, document))?.text).toBe("Save");
  });

  it("is still the one place on a page that was not changed, when another place in the page agrees on neither side", () => {
    mount(`<p id="a">Click Save to continue.</p><p>Pay now, then press Save here.</p>`);
    const anchor = textAnchor(rangeOf(byId("a"), "Save"));
    expect(found(findAnchor(anchor, document))?.text).toBe("Save");
  });

  it("is not alone, so not found elsewhere, when another place agrees on one side when it is described", () => {
    mount(`<p id="a">Click Save to continue.</p><p>Click Save to finish.</p>`);
    const anchor = textAnchor(rangeOf(byId("a"), "Save"));
    expect(anchor.unique).toBeUndefined();
    expect(anchor.uniqueInBlock).toBe(true);
    expect(found(findAnchor(anchor, document))?.text).toBe("Save");
    byId("a").remove();
    expect(findAnchor(anchor, document)).toBeNull();
  });
});

describe("findAnchor: a range must not hold what the describe side never reads", () => {
  function pageWith(inserted: string) {
    mount(`<p id="b">Total due bar</p>`);
    const anchor = textAnchor(rangeOf(byId("b"), "Total due bar"));
    byId("b").innerHTML = `Total ${inserted} due bar`;
    return anchor;
  }

  it.each([
    ["a private region", '<span data-feedback-private>SECRET-123</span>'],
    ["a text area", "<textarea>SECRET-123</textarea>"],
    ["an editable span", '<span contenteditable="true">SECRET-123</span>'],
    ["a select", "<select><option>SECRET-123</option></select>"],
  ])("is null when %s was put between the words", (_, inserted) => {
    const anchor = pageWith(inserted);
    expect(findAnchor(anchor, document)).toBeNull();
  });
});

describe("findAnchor: a scroller that is not the only one with its role and name", () => {
  const at = (name: string) => document.querySelector(`[data-t="${name}"]`) as HTMLElement;

  it("is not written as role and name when another element has them, even one that does not scroll yet", () => {
    mount(`
      <div data-t="first" role="region" aria-label="Feed"><p>One</p></div>
      <div data-t="second" role="region" aria-label="Feed" style="overflow:visible"><p>Two</p></div>`);
    makeScroller(at("first"), { x: 0, y: 0, w: 400, h: 300 });
    document.elementsFromPoint = () => [at("first")];
    const anchor = describeArea({ x: 50, y: 50, w: 100, h: 100 }, document);
    delete (document as unknown as { elementsFromPoint?: unknown }).elementsFromPoint;
    expect(anchor.scroller).not.toBe('region "Feed"');
    at("first").remove();
    makeScroller(at("second"), { x: 0, y: 0, w: 400, h: 300 });
    expect(findAnchor(anchor, document)).toBeNull();
  });
});

describe("findAnchor: an anchor that is not well formed", () => {
  it("gives null, and does not throw, for data of the wrong shape", () => {
    mount(`<main><button>Save</button></main>`);
    const good = describeElement(document.querySelector("button") as Element);
    const bad = (value: unknown) => findAnchor(value as never, document);
    for (const value of [null, undefined, 5, "text", [], {}, { scroller: "window" }]) {
      expect(bad(value)).toBeNull();
    }
    // An element anchor: each part that is read is checked.
    expect(bad({ ...good, context: undefined })).toBeNull();
    expect(bad({ ...good, context: { ...good.context, heading: 5 } })).toBeNull();
    expect(bad({ ...good, name: 7 })).toBeNull();
    expect(bad({ ...good, text: null })).toBeNull();
    expect(bad({ ...good, id: 3 })).toBeNull();
    expect(bad({ ...good, testId: { id: 4 } })).toBeNull();
    // A text anchor.
    const text = { quote: "Save", prefix: "", suffix: "", block: null, box: { x: 0, y: 0, w: 1, h: 1 }, scroller: "window" };
    expect(bad({ ...text, quote: 5 })).toBeNull();
    expect(bad({ ...text, prefix: null })).toBeNull();
    expect(bad({ ...text, suffix: {} })).toBeNull();
    expect(bad({ ...text, block: 7 })).toBeNull();
    expect(bad({ ...text, box: { x: 0, y: 0, w: Number.NaN, h: 1 } })).toBeNull();
    expect(bad({ ...text, scroller: undefined })).toBeNull();
    // An area anchor.
    const area = { scroller: "window", box: { x: 0, y: 0, w: 1, h: 1 }, windowBox: { x: 0, y: 0, w: 1, h: 1 }, covers: [] };
    expect(bad({ ...area, box: undefined })).toBeNull();
    expect(bad({ ...area, scroller: 4 })).toBeNull();
    expect(bad({ ...area, box: { x: "0", y: 0, w: 1, h: 1 } })).toBeNull();
  });

  it("still reads an anchor that a describe function made, and one without the optional fields", () => {
    mount(`<main><button data-testid="go">Save</button></main>`);
    const anchor = describeElement(document.querySelector("button") as Element);
    expect(findAnchor(anchor, document)).toBe(document.querySelector("button"));
    const older = { ...anchor } as Partial<ElementAnchor>;
    delete older.windowBox;
    delete older.nameUnique;
    expect(findAnchor(older as ElementAnchor, document)).toBe(document.querySelector("button"));
  });
});

describe("findAnchor: what a stored note may run on the reader's page", () => {
  // Notes can come from another person's file, and their selectors run on the reader's page. Only what the describe side
  // writes is run: tags, ids and attributes with quoted values, in at most four hops. Each of these ends in a hop that
  // names the target, so it would be run, and would find it, if it were not refused.
  const NAMED = '[data-testid="save"]';
  const HOSTILE = [
    `main:has(*) ${NAMED}`,
    `div:has(div:has(div:has(button))) ${NAMED}`,
    `* ${NAMED}`,
    `.page ${NAMED}`,
    `main:not(.x) ${NAMED}`,
    `:root ${NAMED}`,
    `${NAMED}:hover`,
    `${NAMED}::before`,
    `main, ${NAMED}`,
    `h1 ~ ${NAMED}`,
    `h1 + ${NAMED}`,
    `body main div ${NAMED}`,
    `html > body > main > div > ${NAMED}`,
    `body main > ${NAMED}`,
    "[data-testid=save]",
    "[data-testid='save']",
    '[data-testid="save" i]',
    '[data-testid^="sa"]',
    `  ${NAMED}`,
    `main\n${NAMED}`,
    // The shape of one, but longer than the describe side writes.
    `section[aria-label="${"x".repeat(4100)}"] ${NAMED}`,
    // The shape of a scroller's role and name, and longer too.
    `main "${"x".repeat(4100)}"`,
  ];

  function spyOnQueries(): { ran: string[]; restore: () => void } {
    const ran: string[] = [];
    const spies = [Document.prototype, Element.prototype].map((proto) => {
      const original = proto.querySelectorAll;
      return jest.spyOn(proto, "querySelectorAll").mockImplementation(function (this: ParentNode, selector: string) {
        ran.push(selector);
        return original.call(this, selector);
      } as typeof proto.querySelectorAll);
    });
    return { ran, restore: () => spies.forEach((spy) => spy.mockRestore()) };
  }

  const PAGE = `<main class="page"><h1>Orders</h1><div><button data-testid="save" aria-label="Save order">Save</button></div></main>`;

  it.each(HOSTILE)("does not run the selector %j of an element, and finds nothing", (selector) => {
    mount(PAGE);
    // Nothing else to find it by, so today's search would come to the selector.
    const anchor: ElementAnchor = {
      ...describeElement(document.querySelector("button") as Element),
      testId: null,
      id: null,
      nameUnique: undefined,
      selector,
    };
    const queries = spyOnQueries();
    try {
      expect(findAnchor(anchor, document)).toBeNull();
      expect(queries.ran).not.toContain(selector);
    } finally {
      queries.restore();
    }
  });

  it.each(HOSTILE)("does not run the block %j of a piece of text, and finds nothing", (block) => {
    mount(PAGE);
    const words = textAnchor(rangeOf(document.querySelector("h1") as Element, "Orders"));
    const anchor: TextAnchor = { ...words, block, uniqueInBlock: true, unique: true };
    const queries = spyOnQueries();
    try {
      expect(findAnchor(anchor, document)).toBeNull();
      expect(queries.ran).not.toContain(block);
    } finally {
      queries.restore();
    }
  });

  it.each(HOSTILE)("does not run the scroller %j of an area, and finds nothing", (scroller) => {
    mount(PAGE);
    const anchor: AreaAnchor = {
      scroller,
      box: { x: 0, y: 0, w: 10, h: 10 },
      windowBox: { x: 0, y: 0, w: 10, h: 10 },
      covers: [],
    };
    const queries = spyOnQueries();
    try {
      expect(findAnchor(anchor, document)).toBeNull();
      expect(queries.ran).not.toContain(scroller);
    } finally {
      queries.restore();
    }
  });

  it("does not look up an id or a test id longer than the describe side writes", () => {
    const long = `a${"b".repeat(128)}`;
    mount(`<main><button id="${long}" data-testid="${long}">Save</button></main>`);
    const button = document.querySelector("button") as HTMLElement;
    const anchor = describeElement(button);
    // The describe side does not write them…
    expect(anchor.id).toBeNull();
    expect(anchor.testId).toBeNull();
    // …and the find side does not run them.
    const queries = spyOnQueries();
    try {
      expect(findAnchor({ ...anchor, id: long, selector: null }, document)).toBeNull();
      expect(findAnchor({ ...anchor, testId: { id: long, inside: false, unique: true }, selector: null }, document)).toBeNull();
      expect(queries.ran.filter((selector) => selector.includes(long))).toEqual([]);
    } finally {
      queries.restore();
    }
  });

  it("still finds an element by each shape of selector the describe side writes", () => {
    mount(`
      <main>
        <button data-testid='sa"ve\\x'>Save</button>
        <button id="9 lives">Lives</button>
        <div data-testid="card"><span aria-label="Total">12</span><span>euros</span></div>
        <span aria-label="Total">13</span>
        <x-item aria-label="Ünïcode item">Item</x-item>
        <x-item>Other</x-item>
        <x-prüfung aria-label="Check">Check</x-prüfung>
        <x-prüfung>Other</x-prüfung>
        <section aria-label="One"><div><p><button aria-label="Go">Go</button></p></div></section>
        <section aria-label="Two"><div><p><button aria-label="Go">Go</button></p></div></section>
      </main>`);
    const formFeed = document.createElement("button");
    formFeed.setAttribute("aria-label", "Page\fbreak");
    formFeed.textContent = "Break";
    document.querySelector("main")?.append(formFeed);
    const targets = [
      document.querySelectorAll("button")[0],
      byId("9 lives"),
      document.querySelector('[data-testid="card"] span'),
      document.querySelector("x-item"),
      document.querySelector("x-prüfung"),
      document.querySelector('section[aria-label="One"] button'),
      formFeed,
    ] as Element[];
    const selectors = targets.map((target) => {
      const anchor = describeElement(target);
      // Found by the selector alone: no test id, no id and no name to fall back on.
      const bySelector: ElementAnchor = { ...anchor, testId: null, id: null, nameUnique: undefined };
      expect(findAnchor(bySelector, document)).toBe(target);
      return anchor.selector;
    });
    expect(selectors).toEqual([
      '[data-testid="sa\\"ve\\\\x"]',
      '[id="9 lives"]',
      '[data-testid="card"] span[aria-label="Total"]',
      'x-item[aria-label="Ünïcode item"]',
      'x-prüfung[aria-label="Check"]',
      'section[aria-label="One"] > div > p > button[aria-label="Go"]',
      'button[aria-label="Page\\c break"]',
    ]);
  });

  it("still finds a piece of text by the block the describe side writes, and an area by its scroller", () => {
    mount(`<main><div data-testid="card"><p id="para">Total due: 12 euros, payable now.</p></div></main>`);
    const anchor = textAnchor(rangeOf(byId("para"), "12 euros"));
    expect(anchor.block).toBe("#para");
    expect(found(findAnchor(anchor, document))?.text).toBe("12 euros");

    mount(`<main id="pane" aria-label="Details"><p id="p">Body</p></main>`);
    makeScroller(byId("pane"), { x: 100, y: 50, w: 400, h: 300 });
    byId("p").getBoundingClientRect = () => rect(120, 70, 50, 20);
    document.elementsFromPoint = () => [byId("p"), byId("pane")];
    const area = describeArea({ x: 110, y: 60, w: 200, h: 100 }, document);
    delete (document as unknown as { elementsFromPoint?: unknown }).elementsFromPoint;
    expect(area.scroller).toBe("#pane");
    expect(findAnchor(area, document)).not.toBeNull();
    // A scroller written as its role and name is read too (as a selector it matches nothing; it is found by its name).
    expect(findAnchor({ ...area, scroller: 'main "Details"' }, document)?.scroller).toBe(byId("pane"));
  });
});
