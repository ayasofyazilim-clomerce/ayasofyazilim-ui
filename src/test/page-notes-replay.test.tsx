import {
  act,
  configure,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import * as React from "react";

import {
  DEFAULT_PAGE_NOTES_REPLAY_LABELS,
  MAX_REPLAY_NOTES,
  PageNotesReplay,
  replayableNotes,
  type PageNotesReplayProps,
} from "@ayasofyazilim-clomerce/ui/custom/page-notes-replay";
import {
  describeArea,
  describeElement,
  describeRange,
} from "@ayasofyazilim-clomerce/ui/lib/page-anchors";
import {
  describePage,
  pathOf,
  type PageNote,
  type PageNotesData,
} from "@ayasofyazilim-clomerce/ui/lib/page-notes";

const L = DEFAULT_PAGE_NOTES_REPLAY_LABELS;

// The marks are found one for each animation frame, and these tests run on busy machines.
configure({ asyncUtilTimeout: 4000 });

function stubRect(
  element: Element,
  rect: { left: number; top: number; width: number; height: number }
) {
  element.getBoundingClientRect = () =>
    ({
      ...rect,
      right: rect.left + rect.width,
      bottom: rect.top + rect.height,
      x: rect.left,
      y: rect.top,
      toJSON: () => ({}),
    }) as DOMRect;
}

function noteOf(
  n: number,
  words: string,
  anchor: PageNote["anchor"],
  extra: Partial<PageNote> = {}
): PageNote {
  return {
    v: 1,
    n,
    note: words,
    kind: "element",
    url: pathOf(window.location.href),
    anchor,
    at: `2026-12-21T10:00:0${n % 10}.000Z`,
    ...extra,
  };
}

interface Page {
  save: HTMLElement;
  cancel: HTMLElement;
}

function buildPage(): Page {
  document.body.innerHTML = `
    <main>
      <h1>Orders</h1>
      <button id="save" data-testid="save-order">Save order</button>
      <button id="cancel">Cancel order</button>
    </main>`;
  const save = document.getElementById("save") as HTMLElement;
  const cancel = document.getElementById("cancel") as HTMLElement;
  stubRect(save, { left: 100, top: 300, width: 200, height: 40 });
  stubRect(cancel, { left: 100, top: 400, width: 200, height: 40 });
  return { save, cancel };
}

/** The notes of a page that has the two buttons: a note on each, and a third that was made on another page. */
function threeNotes(page: Page): PageNote[] {
  return [
    noteOf(1, "Make this bigger", describeElement(page.save)),
    noteOf(2, "Why two of these?", describeElement(page.cancel)),
    noteOf(3, "Check the totals", describeElement(page.save), { url: "/reports" }),
  ];
}

function replay(notes: PageNote[], props: Partial<PageNotesReplayProps> = {}) {
  const onClose = jest.fn();
  const view = render(
    <PageNotesReplay notes={notes} searchFor={3000} onClose={onClose} {...props} />
  );
  return { onClose, ...view };
}

function marks(): { number: string; tone: string | null; top: string }[] {
  return Array.from(
    document.querySelectorAll<HTMLElement>('[data-slot="page-notes-mark-number"]')
  ).map((mark) => ({
    number: mark.textContent ?? "",
    tone: mark.getAttribute("data-tone"),
    top: mark.style.top,
  }));
}

function position(): string {
  return screen.getByText(/^Note \d+ of \d+$/).textContent ?? "";
}

function bar() {
  return screen.getByRole("group", { name: L.bar });
}

/** The browser's own scroll: what it is called on, and what it does (a test may give it moves to make). */
const scrolledIntoView = jest.fn();
let moves: () => void = () => undefined;
const scrolledTo = jest.fn();

beforeEach(() => {
  Object.defineProperty(window, "innerWidth", { configurable: true, value: 1024 });
  Object.defineProperty(window, "innerHeight", { configurable: true, value: 768 });
  moves = () => undefined;
  Element.prototype.scrollIntoView = function scrollIntoView(this: Element, options: unknown) {
    scrolledIntoView(this, options);
    moves();
  } as typeof Element.prototype.scrollIntoView;
  // jsdom has none on elements.
  Element.prototype.scrollTo = function scrollTo(this: Element, options: ScrollToOptions) {
    scrolledTo(this, options);
    if (options.left !== undefined) this.scrollLeft = options.left;
    if (options.top !== undefined) this.scrollTop = options.top;
  } as typeof Element.prototype.scrollTo;
  window.scrollBy = jest.fn() as unknown as typeof window.scrollBy;
  window.history.pushState({}, "", "/");
});

afterEach(() => {
  document.body.innerHTML = "";
  delete (Element.prototype as { scrollTo?: unknown }).scrollTo;
  jest.clearAllMocks();
});

describe("PageNotesReplay: the bar and the marks", () => {
  it("opens on the first note, with its words, and draws the marks of the notes on this page", async () => {
    const page = buildPage();
    replay(threeNotes(page));
    expect(position()).toBe("Note 1 of 3");
    expect(screen.getByText("Make this bigger")).toBeInTheDocument();
    await waitFor(() =>
      expect(marks().map((mark) => mark.number)).toEqual(["1", "2"])
    );
  });

  it("marks the note that is shown and dims the others, and the bar steps with its buttons", async () => {
    const page = buildPage();
    replay(threeNotes(page));
    await waitFor(() => expect(marks()).toHaveLength(2));
    expect(marks().map((mark) => mark.tone)).toEqual(["current", "other"]);

    fireEvent.click(screen.getByRole("button", { name: L.next }));
    expect(position()).toBe("Note 2 of 3");
    expect(screen.getByText("Why two of these?")).toBeInTheDocument();
    expect(marks().map((mark) => mark.tone)).toEqual(["other", "current"]);

    fireEvent.click(screen.getByRole("button", { name: L.previous }));
    expect(position()).toBe("Note 1 of 3");
  });

  it("does not step past the first or the last note, and keeps focus on the button it was pressed on", () => {
    const page = buildPage();
    replay(threeNotes(page));
    const previous = screen.getByRole("button", { name: L.previous });
    const next = screen.getByRole("button", { name: L.next });
    expect(previous).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(previous);
    expect(position()).toBe("Note 1 of 3");
    fireEvent.click(next);
    fireEvent.click(next);
    expect(position()).toBe("Note 3 of 3");
    expect(next).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(next);
    expect(position()).toBe("Note 3 of 3");
  });

  it("steps with the arrow keys while focus is in the bar", () => {
    const page = buildPage();
    replay(threeNotes(page));
    fireEvent.keyDown(screen.getByRole("button", { name: L.next }), {
      key: "ArrowRight",
    });
    expect(position()).toBe("Note 2 of 3");
    fireEvent.keyDown(screen.getByRole("button", { name: L.next }), {
      key: "ArrowLeft",
    });
    expect(position()).toBe("Note 1 of 3");
  });

  it("does not take the arrow keys of the page", () => {
    const page = buildPage();
    replay(threeNotes(page));
    fireEvent.keyDown(page.save, { key: "ArrowRight" });
    expect(position()).toBe("Note 1 of 3");
  });

  it("starts at the note with the number it is given", () => {
    const page = buildPage();
    replay(threeNotes(page), { start: 2 });
    expect(position()).toBe("Note 2 of 3");
  });

  it("starts at the first note when the number is not one of them", () => {
    const page = buildPage();
    replay(threeNotes(page), { start: 9 });
    expect(position()).toBe("Note 1 of 3");
  });

  it("numbers the notes in the order given when their own numbers cannot be trusted", async () => {
    const page = buildPage();
    const [first, second] = threeNotes(page) as [PageNote, PageNote];
    replay([
      { ...first, n: 7 },
      { ...second, n: 7 },
    ]);
    expect(position()).toBe("Note 1 of 2");
    await waitFor(() =>
      expect(marks().map((mark) => mark.number)).toEqual(["1", "2"])
    );
  });

  it("uses the notes' own numbers when they are exactly 1 to the number of notes, and puts them in order", () => {
    const page = buildPage();
    const [first, second] = threeNotes(page) as [PageNote, PageNote];
    replay([
      { ...second, n: 2 },
      { ...first, n: 1 },
    ]);
    expect(position()).toBe("Note 1 of 2");
    expect(screen.getByText("Make this bigger")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: L.next }));
    expect(position()).toBe("Note 2 of 2");
    expect(screen.getByText("Why two of these?")).toBeInTheDocument();
  });

  it("numbers the notes by their place when a number is more than a mark can show", () => {
    const page = buildPage();
    const [first, second] = threeNotes(page) as [PageNote, PageNote];
    replay([
      { ...first, n: 1 },
      { ...second, n: 123456789 },
    ]);
    expect(position()).toBe("Note 1 of 2");
    fireEvent.click(screen.getByRole("button", { name: L.next }));
    expect(position()).toBe("Note 2 of 2");
  });

  it("writes the sender's words as text, never as markup", () => {
    const page = buildPage();
    const words = '<img src="x" onerror="window.hacked = 1"> <b>bold</b>';
    replay([noteOf(1, words, describeElement(page.save))]);
    expect(screen.getByText(words)).toBeInTheDocument();
    expect(document.querySelector("img")).toBeNull();
    expect(document.querySelector("b")).toBeNull();
  });

  it("cuts the words of a note to the length a note may have", () => {
    const page = buildPage();
    replay([noteOf(1, "x".repeat(900), describeElement(page.save))]);
    expect(screen.getByText("x".repeat(500))).toBeInTheDocument();
  });
});

describe("PageNotesReplay: where each note is", () => {
  it("says a note was made on another page, shows no mark for it, and still steps to it", async () => {
    const page = buildPage();
    replay(threeNotes(page), { start: 3 });
    expect(position()).toBe("Note 3 of 3");
    expect(screen.getByText("Check the totals")).toBeInTheDocument();
    const status = document.querySelector('[data-slot="page-notes-replay-status"]');
    expect(status).toHaveTextContent("Made on another page (/reports), so it is not shown here.");
    expect(status).toHaveAttribute("data-status", "elsewhere");
    await waitFor(() =>
      expect(marks().map((mark) => mark.number)).toEqual(["1", "2"])
    );
  });

  it("looks for a note that is not there, says so after a while, and draws nothing in its place", async () => {
    const page = buildPage();
    const notes = threeNotes(page);
    page.save.remove();
    replay([notes[0] as PageNote], { searchFor: 300 });
    const status = () =>
      document.querySelector('[data-slot="page-notes-replay-status"]');
    expect(status()).toHaveTextContent(L.searching);
    await waitFor(() => expect(status()).toHaveAttribute("data-status", "missing"), {
      timeout: 3000,
    });
    expect(status()).toHaveTextContent(L.missing);
    expect(marks()).toEqual([]);
  });

  it("finds a note when its element arrives after the replay has started", async () => {
    const page = buildPage();
    const notes = threeNotes(page);
    page.save.remove();
    replay([notes[0] as PageNote], { searchFor: 5000 });
    expect(marks()).toEqual([]);
    const late = document.createElement("button");
    late.id = "save";
    late.dataset.testid = "save-order";
    late.textContent = "Save order";
    stubRect(late, { left: 100, top: 300, width: 200, height: 40 });
    document.querySelector("main")?.appendChild(late);
    await waitFor(() => expect(marks().map((mark) => mark.number)).toEqual(["1"]), {
      timeout: 3000,
    });
    expect(
      document.querySelector('[data-slot="page-notes-replay-status"]')
    ).toBeNull();
  });

  it("finds a note again when its element is replaced by the page", async () => {
    const page = buildPage();
    const notes = threeNotes(page);
    replay([notes[0] as PageNote]);
    await waitFor(() => expect(marks()).toHaveLength(1));
    expect(marks()[0]?.top).toBe("290px");

    const fresh = document.createElement("button");
    fresh.id = "save";
    fresh.dataset.testid = "save-order";
    fresh.textContent = "Save order";
    stubRect(fresh, { left: 100, top: 500, width: 200, height: 40 });
    page.save.replaceWith(fresh);
    await waitFor(() => expect(marks()[0]?.top).toBe("490px"), { timeout: 3000 });
  });

  it("does not take the replay's own button for the page's, when both have the same name", async () => {
    document.body.innerHTML = `<main><button id="close">Close</button></main>`;
    const close = document.getElementById("close") as HTMLElement;
    stubRect(close, { left: 20, top: 300, width: 80, height: 30 });
    replay([noteOf(1, "This one", describeElement(close))]);
    await waitFor(() => expect(marks().map((mark) => mark.number)).toEqual(["1"]));
  });

  it("keeps a mark where its element is when the page scrolls", async () => {
    const page = buildPage();
    replay([threeNotes(page)[0] as PageNote]);
    await waitFor(() => expect(marks()[0]?.top).toBe("290px"));
    stubRect(page.save, { left: 100, top: 240, width: 200, height: 40 });
    act(() => {
      document.dispatchEvent(new Event("scroll"));
    });
    await waitFor(() => expect(marks()[0]?.top).toBe("230px"));
  });

  it("draws a piece of text as a tint on each of its lines", async () => {
    document.body.innerHTML = `<main><p id="quote">The totals do not add up on this page</p></main>`;
    const paragraph = document.getElementById("quote") as HTMLElement;
    stubRect(paragraph, { left: 40, top: 200, width: 400, height: 20 });
    const range = document.createRange();
    const text = paragraph.firstChild as Text;
    range.setStart(text, 4);
    range.setEnd(text, 10);
    const original = Range.prototype.getClientRects;
    Range.prototype.getClientRects = () =>
      [{ left: 70, top: 200, width: 60, height: 20 }] as unknown as DOMRectList;
    try {
      const anchor = describeRange(range);
      expect(anchor).not.toBeNull();
      replay([
        noteOf(1, "These do not match", anchor as NonNullable<typeof anchor>, {
          kind: "text",
        }),
      ]);
      await waitFor(() =>
        expect(marks().map((mark) => mark.number)).toEqual(["1"])
      );
      expect(document.querySelectorAll(".bg-primary\\/30")).toHaveLength(1);
    } finally {
      Range.prototype.getClientRects = original;
    }
  });
});

describe("PageNotesReplay: a piece of text whose words change", () => {
  it("drops the mark when the words under it are no longer the ones that were found", async () => {
    document.body.innerHTML = `<main><p id="quote">The totals do not add up on this page</p></main>`;
    const paragraph = document.getElementById("quote") as HTMLElement;
    stubRect(paragraph, { left: 40, top: 200, width: 400, height: 20 });
    const text = paragraph.firstChild as Text;
    const range = document.createRange();
    range.setStart(text, 4);
    range.setEnd(text, 10);
    const original = Range.prototype.getClientRects;
    Range.prototype.getClientRects = () =>
      [{ left: 70, top: 200, width: 60, height: 20 }] as unknown as DOMRectList;
    try {
      const anchor = describeRange(range) as NonNullable<ReturnType<typeof describeRange>>;
      replay([noteOf(1, "These do not match", anchor, { kind: "text" })]);
      await waitFor(() => expect(marks()).toHaveLength(1));
      text.data = "Nothing like the words that were here";
      await waitFor(() => expect(marks()).toEqual([]), { timeout: 4000 });
    } finally {
      Range.prototype.getClientRects = original;
    }
  });
});

function scrollerAt(
  element: HTMLElement,
  box: { left: number; top: number; width: number; height: number }
) {
  element.style.overflowY = "auto";
  for (const [name, value] of [
    ["scrollTop", 0],
    ["scrollLeft", 0],
    ["clientHeight", box.height],
    ["clientWidth", box.width],
    ["scrollHeight", box.height * 4],
    ["scrollWidth", box.width],
  ] as const) {
    Object.defineProperty(element, name, { value, writable: true, configurable: true });
  }
  stubRect(element, box);
}

async function waitMs(ms: number) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

describe("PageNotesReplay: what the page hides is not marked", () => {
  function foldedPage() {
    document.body.innerHTML = `
      <main>
        <section id="folded" style="height:0;overflow:hidden">
          <button id="adv" data-testid="advanced-save">Save advanced</button>
        </section>
        <button id="del" data-testid="delete-all">Delete everything</button>
      </main>`;
    const folded = document.getElementById("folded") as HTMLElement;
    const advanced = document.getElementById("adv") as HTMLElement;
    const remove = document.getElementById("del") as HTMLElement;
    stubRect(folded, { left: 40, top: 60, width: 300, height: 0 });
    stubRect(advanced, { left: 40, top: 60, width: 108, height: 21 });
    stubRect(remove, { left: 40, top: 70, width: 120, height: 21 });
    return { folded, advanced, remove };
  }

  it("draws no mark on a target a collapsed section hides, and says it is not on the page", async () => {
    const { advanced } = foldedPage();
    replay([noteOf(1, "Why is this here?", describeElement(advanced))], { searchFor: 300 });
    await waitFor(() =>
      expect(document.querySelector('[data-slot="page-notes-replay-status"]')).toHaveTextContent(
        L.missing
      )
    );
    expect(marks()).toEqual([]);
  });

  it("cuts a mark to the part the page shows", async () => {
    const { folded, advanced } = foldedPage();
    stubRect(folded, { left: 40, top: 80, width: 300, height: 30 });
    stubRect(advanced, { left: 40, top: 60, width: 108, height: 50 });
    replay([noteOf(1, "Look at this", describeElement(advanced))]);
    // The mark's number sits ten pixels above and left of the corner of what is shown: 80 - 10.
    await waitFor(() => expect(marks().map((mark) => mark.top)).toEqual(["70px"]));
  });

  it("marks the target when the list that had scrolled past it comes back to it", async () => {
    document.body.innerHTML = `
      <main>
        <div id="list"><button id="row" data-testid="row-9">Row nine</button></div>
      </main>`;
    const list = document.getElementById("list") as HTMLElement;
    const row = document.getElementById("row") as HTMLElement;
    scrollerAt(list, { left: 20, top: 100, width: 300, height: 200 });
    stubRect(row, { left: 30, top: 500, width: 200, height: 30 });
    replay([noteOf(1, "This row", describeElement(row))], { searchFor: 4000 });
    await waitMs(300);
    expect(marks()).toEqual([]);
    stubRect(row, { left: 30, top: 150, width: 200, height: 30 });
    fireEvent.scroll(list);
    await waitFor(() => expect(marks().map((mark) => mark.number)).toEqual(["1"]));
  });

  it("does not cut a fixed target by the overflow of what it sits in", async () => {
    document.body.innerHTML = `
      <main>
        <div id="box" style="height:0;overflow:hidden">
          <button id="bar" data-testid="fixed-bar" style="position:fixed">Help</button>
        </div>
      </main>`;
    const box = document.getElementById("box") as HTMLElement;
    const help = document.getElementById("bar") as HTMLElement;
    stubRect(box, { left: 0, top: 0, width: 100, height: 0 });
    stubRect(help, { left: 600, top: 700, width: 80, height: 30 });
    replay([noteOf(1, "Help", describeElement(help))]);
    await waitFor(() => expect(marks().map((mark) => mark.number)).toEqual(["1"]));
  });

  it("draws no mark for an area whose scroller has no box, and not at the corner of the window", async () => {
    document.body.innerHTML = `
      <main>
        <div id="tab"><div id="pane"><p id="p">Body</p></div></div>
      </main>`;
    const pane = document.getElementById("pane") as HTMLElement;
    scrollerAt(pane, { left: 100, top: 50, width: 400, height: 300 });
    stubRect(document.getElementById("p") as HTMLElement, {
      left: 120,
      top: 70,
      width: 50,
      height: 20,
    });
    document.elementsFromPoint = () => [
      document.getElementById("p") as Element,
      pane,
    ];
    const anchor = describeArea({ x: 110, y: 60, w: 200, h: 100 }, document);
    delete (document as unknown as { elementsFromPoint?: unknown }).elementsFromPoint;
    replay([noteOf(1, "This part", anchor, { kind: "area" })], { searchFor: 4000 });
    await waitFor(() => expect(marks().map((mark) => mark.number)).toEqual(["1"]));
    // The tab it is in is closed: the scroller has no box any more.
    stubRect(pane, { left: 0, top: 0, width: 0, height: 0 });
    await waitFor(() => expect(marks()).toEqual([]));
  });
});

describe("PageNotesReplay: what the page does not draw is not marked", () => {
  const redraw = () => act(() => void document.dispatchEvent(new Event("scroll")));

  it.each([
    ["visibility: hidden", "visibility", "hidden"],
    ["content-visibility: hidden", "content-visibility", "hidden"],
  ])("takes the mark away while an ancestor is %s, and draws it again after", async (_name, property, value) => {
    const page = buildPage();
    const main = document.querySelector("main") as HTMLElement;
    replay([threeNotes(page)[0] as PageNote]);
    await waitFor(() => expect(marks()).toHaveLength(1));
    const real = window.getComputedStyle.bind(window);
    // jsdom does not know every property: `content-visibility` is answered here.
    let hidden = true;
    const spy = jest.spyOn(window, "getComputedStyle").mockImplementation((element, pseudo) => {
      const style = real(element, pseudo);
      if (property !== "content-visibility" || element !== main) return style;
      return new Proxy(style, {
        get(target, key) {
          if (key === "getPropertyValue") {
            return (name: string) =>
              name === property ? (hidden ? value : "visible") : target.getPropertyValue(name);
          }
          const held = Reflect.get(target, key) as unknown;
          return typeof held === "function" ? held.bind(target) : held;
        },
      });
    });
    try {
      if (property === "visibility") main.style.visibility = value;
      redraw();
      await waitFor(() => expect(marks()).toEqual([]));
      hidden = false;
      main.style.visibility = "";
      redraw();
      await waitFor(() => expect(marks()).toHaveLength(1));
    } finally {
      spy.mockRestore();
    }
  });

  it("takes away the mark of a piece of text, and of an area, whose surroundings are hidden", async () => {
    document.body.innerHTML = `<main><p id="quote">The totals do not add up</p><div id="pane"><p id="p">Body</p></div></main>`;
    const quote = document.getElementById("quote") as HTMLElement;
    const pane = document.getElementById("pane") as HTMLElement;
    scrollerAt(pane, { left: 100, top: 50, width: 400, height: 300 });
    document.elementsFromPoint = () => [document.getElementById("p") as Element, pane];
    const area = describeArea({ x: 110, y: 60, w: 200, h: 100 }, document);
    delete (document as unknown as { elementsFromPoint?: unknown }).elementsFromPoint;
    const original = Range.prototype.getClientRects;
    Range.prototype.getClientRects = () =>
      [{ left: 70, top: 400, width: 60, height: 20 }] as unknown as DOMRectList;
    try {
      const range = document.createRange();
      range.setStart(quote.firstChild as Text, 4);
      range.setEnd(quote.firstChild as Text, 10);
      const text = describeRange(range) as NonNullable<ReturnType<typeof describeRange>>;
      replay([noteOf(1, "Words", text, { kind: "text" }), noteOf(2, "Part", area, { kind: "area" })]);
      const numbers = () => marks().map((mark) => mark.number);
      await waitFor(() => expect(numbers()).toEqual(["1", "2"]));
      quote.style.visibility = "hidden";
      redraw();
      await waitFor(() => expect(numbers()).toEqual(["2"]));
      quote.style.visibility = "";
      pane.style.visibility = "hidden";
      redraw();
      await waitFor(() => expect(numbers()).toEqual(["1"]));
    } finally {
      Range.prototype.getClientRects = original;
    }
  });

  it("keeps the mark of a target that is transparent: it is there, and may be fading in", async () => {
    const page = buildPage();
    page.save.style.opacity = "0";
    replay([threeNotes(page)[0] as PageNote]);
    await waitFor(() => expect(marks()).toHaveLength(1));
  });
});

describe("PageNotesReplay: a page that draws the target again", () => {
  it("brings the note into view once, and does not pull the reader back after they scroll away", async () => {
    const page = buildPage();
    replay(threeNotes(page), { searchFor: 4000 });
    await waitFor(() => expect(marks()).toHaveLength(2));
    expect(scrolledIntoView).toHaveBeenCalledTimes(1);
    let current = page.save;
    for (let round = 0; round < 3; round += 1) {
      const again = current.cloneNode(true) as HTMLElement;
      stubRect(again, { left: 100, top: 300, width: 200, height: 40 });
      current.replaceWith(again);
      current = again;
      await waitMs(700);
    }
    await waitFor(() => expect(marks()).toHaveLength(2));
    expect(scrolledIntoView).toHaveBeenCalledTimes(1);
  });

  it("brings the next note into view when the bar steps to it", async () => {
    const page = buildPage();
    replay(threeNotes(page));
    await waitFor(() => expect(marks()).toHaveLength(2));
    fireEvent.click(screen.getByRole("button", { name: L.next }));
    await waitFor(() => expect(scrolledIntoView).toHaveBeenCalledTimes(2));
    fireEvent.click(screen.getByRole("button", { name: L.previous }));
    await waitFor(() => expect(scrolledIntoView).toHaveBeenCalledTimes(3));
  });

  it("brings a note into view again when the bar comes back to it from one that has no place on the page", async () => {
    const page = buildPage();
    const [first, , elsewhere] = threeNotes(page) as [PageNote, PageNote, PageNote];
    replay([first, { ...elsewhere, n: 2 }]);
    await waitFor(() => expect(scrolledIntoView).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole("button", { name: L.next }));
    expect(position()).toBe("Note 2 of 2");
    expect(scrolledIntoView).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: L.previous }));
    await waitFor(() => expect(scrolledIntoView).toHaveBeenCalledTimes(2));
    // Past the first note there is nothing to step to: it is the same visit, and nothing scrolls.
    fireEvent.keyDown(screen.getByRole("button", { name: L.previous }), { key: "ArrowLeft" });
    await waitMs(100);
    expect(scrolledIntoView).toHaveBeenCalledTimes(2);
  });
});

describe("PageNotesReplay: numbers that are not the cards'", () => {
  it("numbers the notes by their place when the numbers are not exactly 1 to the number of notes", () => {
    const page = buildPage();
    const [first, second] = threeNotes(page) as [PageNote, PageNote];
    replay(
      [
        { ...first, n: 4 },
        { ...second, n: 9 },
      ],
      { start: 9 }
    );
    // 9 is not a number of the cards of two notes, so it starts at the first.
    expect(position()).toBe("Note 1 of 2");
  });
});

describe("PageNotesReplay: ending", () => {
  it("ends when the page takes the replay out of the document", async () => {
    const page = buildPage();
    const { onClose, container } = replay(threeNotes(page));
    container.remove();
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });

  it("ends at once when the browser says the address changed", async () => {
    const page = buildPage();
    const { onClose } = replay(threeNotes(page));
    window.history.pushState({}, "", "/elsewhere");
    window.dispatchEvent(new PopStateEvent("popstate"));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1), { timeout: 200 });
  });

  describe("leaves nothing behind", () => {
    /** Keeps count of what is started and not ended: listeners, timers, frames and observers. */
    function watching() {
      const open = new Map<unknown, string>();
      const undo: (() => void)[] = [];
      const wrap = <T extends object, K extends keyof T>(target: T, key: K, make: (original: T[K]) => T[K]) => {
        const own = Object.getOwnPropertyDescriptor(target, key);
        const original = target[key];
        Object.defineProperty(target, key, { configurable: true, writable: true, value: make(original) });
        undo.push(() => {
          if (own) Object.defineProperty(target, key, own);
          else delete target[key];
        });
      };

      const captures = (options: unknown) =>
        typeof options === "object" && options ? !!(options as { capture?: boolean }).capture : !!options;
      const ids = new Map<unknown, number>();
      const idOf = (listener: unknown) => {
        if (!ids.has(listener)) ids.set(listener, ids.size);
        return ids.get(listener);
      };
      for (const [name, target] of [
        ["window", window],
        ["document", document],
      ] as [string, EventTarget][]) {
        wrap(target, "addEventListener", (original) => (type, listener, options) => {
          const key = `${name}:${type}:${captures(options)}:${idOf(listener)}`;
          if (type !== "selectionchange") open.set(key, `listener ${key}`);
          original.call(target, type, listener, options);
        });
        wrap(target, "removeEventListener", (original) => (type, listener, options) => {
          open.delete(`${name}:${type}:${captures(options)}:${idOf(listener)}`);
          original.call(target, type, listener, options);
        });
      }

      const timers = window as unknown as Record<string, (...args: unknown[]) => unknown>;
      for (const [start, stop, once] of [
        ["setTimeout", "clearTimeout", true],
        ["setInterval", "clearInterval", false],
        ["requestAnimationFrame", "cancelAnimationFrame", true],
      ] as const) {
        wrap(timers, start, (original) => (callback, ...rest) => {
          const id = original.call(
            window,
            (...args: unknown[]) => {
              if (once) open.delete(`${start}:${String(id)}`);
              return (callback as (...args: unknown[]) => unknown)(...args);
            },
            ...rest
          );
          open.set(`${start}:${String(id)}`, start);
          return id;
        });
        wrap(timers, stop, (original) => (id) => {
          open.delete(`${start}:${String(id)}`);
          return original.call(window, id);
        });
      }

      for (const name of ["MutationObserver", "ResizeObserver"] as const) {
        const Original = window[name] as unknown as new (callback: unknown) => {
          observe(...args: unknown[]): void;
          disconnect(): void;
        };
        class Watched extends Original {
          observe(...args: unknown[]) {
            open.set(this, name);
            super.observe(...args);
          }
          disconnect() {
            open.delete(this);
            super.disconnect();
          }
        }
        wrap(window as unknown as Record<string, unknown>, name, () => Watched);
      }
      return {
        open: () => Array.from(open.values()),
        restore: () => undo.reverse().forEach((put) => put()),
      };
    }

    const ways: [string, () => Promise<void> | void][] = [
      ["Close", () => void fireEvent.click(screen.getByRole("button", { name: L.close }))],
      ["Escape", () => void fireEvent.keyDown(document.body, { key: "Escape" })],
      [
        "a change of path",
        async () => {
          window.history.pushState({}, "", "/elsewhere");
          window.dispatchEvent(new PopStateEvent("popstate"));
          await waitMs(20);
        },
      ],
    ];
    it.each(ways)("after %s", async (_name, end) => {
      const page = buildPage();
      const before = document.documentElement.outerHTML;
      const watch = watching();
      try {
        const { onClose, unmount, container } = replay(threeNotes(page));
        await waitFor(() => expect(marks()).toHaveLength(2));
        expect(watch.open()).toEqual(
          expect.arrayContaining(["setInterval", "MutationObserver", "ResizeObserver"])
        );
        await end();
        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        unmount();
        // At once: what is only waited for would be gone by itself a moment later.
        expect(watch.open()).toEqual([]);
        container.remove();
        // Nothing is put on the page, and nothing on it is changed.
        expect(document.documentElement.outerHTML).toBe(before);
      } finally {
        watch.restore();
      }
    });

    it("when it goes while the first look waits for its frame", () => {
      const page = buildPage();
      const watch = watching();
      try {
        const { unmount } = replay(threeNotes(page));
        expect(watch.open()).toContain("requestAnimationFrame");
        unmount();
        expect(watch.open()).toEqual([]);
      } finally {
        watch.restore();
      }
    });

    it("when it goes in the pause after a slow look", async () => {
      const page = buildPage();
      const notes = threeNotes(page);
      let now = 0;
      // Each look seems to take five seconds, so the pause after the first one does not end during the test.
      const clock = jest.spyOn(performance, "now").mockImplementation(() => (now += 5000));
      const watch = watching();
      try {
        const { unmount } = replay(notes);
        await waitFor(() => expect(marks()).toHaveLength(1));
        expect(watch.open()).toContain("setTimeout");
        unmount();
        expect(watch.open()).toEqual([]);
      } finally {
        watch.restore();
        clock.mockRestore();
      }
    });

    it("when it goes while a change of the page waits for the next round, and a scroll for its frame", async () => {
      const page = buildPage();
      const watch = watching();
      try {
        const { unmount } = replay(threeNotes(page));
        await waitFor(() => expect(marks()).toHaveLength(2));
        await waitMs(50);
        const idle = watch.open();
        expect(idle).not.toContain("setTimeout");
        page.cancel.classList.add("changed");
        await act(async () => undefined);
        document.dispatchEvent(new Event("scroll"));
        expect(watch.open()).toEqual(expect.arrayContaining(["setTimeout", "requestAnimationFrame"]));
        unmount();
        expect(watch.open()).toEqual([]);
      } finally {
        watch.restore();
      }
    });
  });
});

describe("PageNotesReplay: bringing the note into view", () => {
  it("has the browser scroll the note that is shown when it is found, and again when the bar steps to another", async () => {
    const page = buildPage();
    replay(threeNotes(page));
    const how = { block: "center", inline: "nearest", behavior: "instant" };
    await waitFor(() => expect(scrolledIntoView.mock.calls).toEqual([[page.save, how]]));
    fireEvent.click(screen.getByRole("button", { name: L.next }));
    await waitFor(() => expect(scrolledIntoView.mock.calls[1]).toEqual([page.cancel, how]));
  });

  /** A row in a list, in a frame that hides what overflows it, which only a script can scroll. */
  function nestedPage() {
    document.body.innerHTML = `
      <main>
        <div id="frame">
          <div id="list"><button id="row" data-testid="row-9">Row nine</button></div>
        </div>
      </main>`;
    const frame = document.getElementById("frame") as HTMLElement;
    const list = document.getElementById("list") as HTMLElement;
    const row = document.getElementById("row") as HTMLElement;
    scrollerAt(frame, { left: 0, top: 50, width: 400, height: 400 });
    scrollerAt(list, { left: 20, top: 100, width: 300, height: 200 });
    stubRect(row, { left: 30, top: 150, width: 200, height: 40 });
    // On each axis: jsdom does not work them out from `overflow`.
    frame.style.overflowX = "hidden";
    frame.style.overflowY = "hidden";
    return { frame, list, notes: [noteOf(1, "This row", describeElement(row))] };
  }

  it("scrolls the list smoothly to where the browser put it, from where it was", async () => {
    const { list, notes } = nestedPage();
    list.scrollTop = 30;
    moves = () => void (list.scrollTop = 320);
    replay(notes);
    await waitFor(() => expect(scrolledIntoView).toHaveBeenCalled());
    expect(scrolledTo.mock.calls).toEqual([
      [list, { left: 0, top: 30, behavior: "instant" }],
      [list, { left: 0, top: 320, behavior: "smooth" }],
    ]);
  });

  it("makes a box that hides its overflow no scroller while the browser scrolls, and gives its style back", async () => {
    const { frame, notes } = nestedPage();
    frame.style.setProperty("min-height", "10px", "important");
    const before = frame.style.cssText;
    let during: string[] = [];
    moves = () => {
      during = [frame.style.overflowX, frame.style.overflowY, frame.style.display];
    };
    replay(notes);
    await waitFor(() => expect(scrolledIntoView).toHaveBeenCalled());
    expect(during).toEqual(["clip", "clip", "flow-root"]);
    expect(frame.style.cssText).toBe(before);
  });

  it("leaves no style behind when the browser's scroll throws", () => {
    const { frame, notes } = nestedPage();
    const before = frame.style.cssText;
    // Found at once, so that the throw is in the render of this test and not in a later frame.
    const frames = jest.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      queued.push(callback);
      return queued.length;
    });
    const queued: FrameRequestCallback[] = [];
    const quiet = jest.spyOn(console, "error").mockImplementation(() => undefined);
    moves = () => {
      expect(frame.style.overflowY).toBe("clip");
      throw new Error("no scroll");
    };
    try {
      replay(notes);
      expect(() => act(() => queued.splice(0).forEach((callback) => callback(0)))).toThrow("no scroll");
      expect(frame.style.cssText).toBe(before);
    } finally {
      quiet.mockRestore();
      frames.mockRestore();
    }
  });

  it("puts back a hidden box that a script had scrolled, and does not restyle it", async () => {
    const { frame, notes } = nestedPage();
    frame.scrollLeft = 200;
    let during = "";
    moves = () => {
      during = frame.style.overflowX;
      frame.scrollLeft = 0;
      frame.scrollTop = 90;
    };
    replay(notes);
    await waitFor(() => expect(scrolledIntoView).toHaveBeenCalled());
    expect(during).toBe("hidden");
    expect([frame.scrollLeft, frame.scrollTop]).toEqual([200, 0]);
  });

  it("goes to the box that hides the target when no scroll by hand shows it", async () => {
    const { frame, list, notes } = nestedPage();
    const root = document.documentElement;
    // The list is far below what the frame shows.
    stubRect(list, { left: 20, top: 900, width: 300, height: 200 });
    stubRect(document.getElementById("row") as HTMLElement, { left: 30, top: 950, width: 200, height: 40 });
    moves = () => void (root.scrollTop = scrolledIntoView.mock.calls.length === 1 ? 600 : 7);
    try {
      replay(notes);
      await waitFor(() => expect(scrolledIntoView).toHaveBeenCalledTimes(2));
      expect(scrolledIntoView.mock.calls[1]).toEqual([
        frame,
        { block: "nearest", inline: "nearest", behavior: "instant" },
      ]);
      expect(root.scrollTop).toBe(7);
    } finally {
      root.scrollTop = 0;
    }
  });

  it("holds only the axis that is hidden of a list that scrolls the other way", async () => {
    const { list, notes } = nestedPage();
    list.style.overflowX = "hidden";
    moves = () => {
      list.scrollLeft = 70;
      list.scrollTop = 320;
    };
    replay(notes);
    await waitFor(() => expect(scrolledIntoView).toHaveBeenCalled());
    expect([list.scrollLeft, list.scrollTop]).toEqual([0, 320]);
  });

  it.each([
    ["html", () => document.documentElement],
    ["body", () => document.body],
  ])("leaves the window where it is while %s has taken its scroll away", async (_name, holder) => {
    const { notes } = nestedPage();
    const root = document.documentElement;
    root.scrollTop = 40;
    moves = () => void (root.scrollTop = 900);
    try {
      holder().style.overflowX = "hidden";
      holder().style.overflowY = "hidden";
      const first = replay(notes);
      await waitFor(() => expect(scrolledIntoView).toHaveBeenCalledTimes(1));
      expect(root.scrollTop).toBe(40);
      first.unmount();
      holder().removeAttribute("style");
      replay(notes);
      await waitFor(() => expect(root.scrollTop).toBe(900));
    } finally {
      holder().removeAttribute("style");
      root.scrollTop = 0;
    }
  });

  it("brings a piece of text to the middle, moving neither a held window nor a list on a held axis", async () => {
    document.body.innerHTML = `<main><p id="quote">The totals do not add up</p></main>`;
    const main = document.querySelector("main") as HTMLElement;
    const words = (document.getElementById("quote") as HTMLElement).firstChild as Text;
    const range = document.createRange();
    range.setStart(words, 4);
    range.setEnd(words, 10);
    const original = Range.prototype.getClientRects;
    Range.prototype.getClientRects = () =>
      [{ left: 70, top: 600, width: 60, height: 20 }] as unknown as DOMRectList;
    const listScrolled = jest.fn();
    Element.prototype.scrollBy = listScrolled as unknown as typeof Element.prototype.scrollBy;
    try {
      const text = describeRange(range) as NonNullable<ReturnType<typeof describeRange>>;
      const show = async () => {
        const view = replay([noteOf(1, "Words", text, { kind: "text" })]);
        await waitFor(() => expect(marks()).toHaveLength(1));
        view.unmount();
      };
      document.body.style.overflowX = "hidden";
      document.body.style.overflowY = "hidden";
      await show();
      expect(window.scrollBy).not.toHaveBeenCalled();
      document.body.removeAttribute("style");
      await show();
      // The middle for 20 pixels in 768.
      expect(window.scrollBy).toHaveBeenCalledWith({ top: 600 - 374, behavior: "smooth" });

      // In a list that a person scrolls sideways only.
      scrollerAt(main, { left: 0, top: 500, width: 400, height: 300 });
      Object.defineProperty(main, "scrollWidth", { value: 900, configurable: true });
      main.style.overflowX = "auto";
      main.style.overflowY = "hidden";
      await show();
      expect(listScrolled).not.toHaveBeenCalled();
      main.style.overflowY = "auto";
      await show();
      expect(listScrolled).toHaveBeenCalledWith({ top: 600 - 500 - 140, behavior: "smooth" });
    } finally {
      Range.prototype.getClientRects = original;
      document.body.removeAttribute("style");
      delete (Element.prototype as { scrollBy?: unknown }).scrollBy;
    }
  });
});

describe("PageNotesReplay: where the bar is", () => {
  const height = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetHeight");

  beforeEach(() => {
    Object.defineProperty(HTMLElement.prototype, "offsetHeight", {
      configurable: true,
      get: () => 80,
    });
  });

  afterEach(() => {
    if (height) Object.defineProperty(HTMLElement.prototype, "offsetHeight", height);
    else delete (HTMLElement.prototype as unknown as Record<string, unknown>).offsetHeight;
  });

  it("stays at the top while the mark is clear of it", async () => {
    const page = buildPage();
    replay([threeNotes(page)[0] as PageNote]);
    await waitFor(() => expect(marks()).toHaveLength(1));
    expect(bar()).toHaveAttribute("data-placement", "top");
  });

  it("moves to the bottom when the mark would sit under it, and comes back when it does not", async () => {
    const page = buildPage();
    stubRect(page.save, { left: 100, top: 20, width: 200, height: 40 });
    replay([threeNotes(page)[0] as PageNote]);
    await waitFor(() => expect(bar()).toHaveAttribute("data-placement", "bottom"));
    stubRect(page.save, { left: 100, top: 300, width: 200, height: 40 });
    act(() => {
      document.dispatchEvent(new Event("scroll"));
    });
    await waitFor(() => expect(bar()).toHaveAttribute("data-placement", "top"));
  });

  it("stays at the top for a mark that is as tall as the window", async () => {
    const page = buildPage();
    stubRect(page.save, { left: 0, top: 0, width: 1000, height: 768 });
    replay([threeNotes(page)[0] as PageNote]);
    await waitFor(() => expect(marks()).toHaveLength(1));
    expect(bar()).toHaveAttribute("data-placement", "top");
  });
});

describe("PageNotesReplay: leaving", () => {
  it("closes once with Escape, and the page does not hear the key", () => {
    const page = buildPage();
    const pageHears = jest.fn();
    window.addEventListener("keydown", pageHears);
    const { onClose } = replay(threeNotes(page));
    fireEvent.keyDown(document.body, { key: "Escape" });
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(pageHears).not.toHaveBeenCalled();
    window.removeEventListener("keydown", pageHears);
  });

  it("closes with the Close button", () => {
    const page = buildPage();
    const { onClose } = replay(threeNotes(page));
    fireEvent.click(screen.getByRole("button", { name: L.close }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("gives focus back to what had it before", () => {
    const page = buildPage();
    page.cancel.focus();
    replay(threeNotes(page));
    expect(bar().contains(document.activeElement)).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: L.close }));
    expect(document.activeElement).toBe(page.cancel);
  });

  it("gives focus back to what had it before in React's strict mode too", () => {
    const page = buildPage();
    page.cancel.focus();
    render(
      <React.StrictMode>
        <PageNotesReplay notes={threeNotes(page)} searchFor={300} onClose={jest.fn()} />
      </React.StrictMode>
    );
    fireEvent.click(screen.getByRole("button", { name: L.close }));
    expect(document.activeElement).toBe(page.cancel);
  });

  it("closes when the page changes its address, but not when only the query changes", async () => {
    const page = buildPage();
    const { onClose } = replay(threeNotes(page));
    window.history.replaceState({}, "", "/?feedback=gone");
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 900));
    });
    expect(onClose).not.toHaveBeenCalled();
    window.history.pushState({}, "", "/somewhere-else");
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1), { timeout: 3000 });
  });

  it("closes when it is aborted, and at once when it was aborted already", () => {
    const page = buildPage();
    const controller = new AbortController();
    const { onClose } = replay(threeNotes(page), { signal: controller.signal });
    controller.abort();
    expect(onClose).toHaveBeenCalledTimes(1);

    const early = new AbortController();
    early.abort();
    const second = replay(threeNotes(page), { signal: early.signal });
    expect(second.onClose).toHaveBeenCalledTimes(1);
  });

  it("draws no more than the most notes it takes", () => {
    const page = buildPage();
    const many = Array.from({ length: MAX_REPLAY_NOTES + 5 }, (_, at) =>
      noteOf(at + 1, `Note ${at + 1}`, describeElement(page.save))
    );
    replay(many);
    expect(position()).toBe(`Note 1 of ${MAX_REPLAY_NOTES}`);
  });
});

describe("PageNotesReplay: what a screen reader hears", () => {
  it("announces the note's number and words when the bar steps, and that a note is not there", async () => {
    const page = buildPage();
    replay(threeNotes(page));
    const live = () => screen.getByRole("status");
    await waitFor(() => expect(live()).toHaveTextContent("Note 1 of 3"));
    await waitFor(() => expect(marks()).toHaveLength(2));
    fireEvent.click(screen.getByRole("button", { name: L.next }));
    await waitFor(() =>
      expect(live()).toHaveTextContent("Note 2 of 3. Why two of these?")
    );
    fireEvent.click(screen.getByRole("button", { name: L.next }));
    await waitFor(() =>
      expect(live()).toHaveTextContent(
        "Note 3 of 3. Made on another page (/reports), so it is not shown here. Check the totals."
      )
    );
  });

  it("lets the keyboard reach the words, which scroll when they are long, by the note's position", () => {
    const page = buildPage();
    replay(threeNotes(page));
    const words = screen.getByRole("group", { name: "Note 1 of 3" });
    expect(words).toHaveTextContent("Make this bigger");
    expect(words).toHaveAttribute("tabindex", "0");
    act(() => words.focus());
    expect(words).toHaveFocus();
    // The bar's keys work from there too.
    fireEvent.keyDown(words, { key: "ArrowRight" });
    expect(screen.getByRole("group", { name: "Note 2 of 3" })).toHaveTextContent("Why two of these?");
  });

  it("ends the parts of an announcement with the text it is given", async () => {
    const page = buildPage();
    const said = async (sentenceEnd: string | undefined, text: string) => {
      const view = replay(threeNotes(page), {
        start: 3,
        labels: { elsewhere: "Elsewhere", ...(sentenceEnd === undefined ? {} : { sentenceEnd }) },
      });
      await waitFor(() => expect(screen.getByRole("status").textContent).toBe(text));
      view.unmount();
    };
    await said(undefined, "Note 3 of 3. Elsewhere. Check the totals.");
    await said("\u3002", "Note 3 of 3\u3002 Elsewhere\u3002 Check the totals\u3002");
    await said("", "Note 3 of 3 Elsewhere Check the totals");
    // Words that end with it already are not given another.
    const ended = threeNotes(page).map((note) => ({ ...note, note: "Check the totals\u3002" }));
    replay(ended, { start: 3, labels: { elsewhere: "Elsewhere", sentenceEnd: "\u3002" } });
    await waitFor(() =>
      expect(screen.getByRole("status").textContent).toBe(
        "Note 3 of 3\u3002 Elsewhere\u3002 Check the totals\u3002"
      )
    );
  });

  it("takes every text from the labels it is given", () => {
    const page = buildPage();
    replay(threeNotes(page), {
      labels: { bar: "Notizen", position: "Notiz {0} von {1}", next: "Weiter" },
    });
    expect(screen.getByRole("group", { name: "Notizen" })).toBeInTheDocument();
    expect(screen.getByText("Notiz 1 von 3")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Weiter" })).toBeInTheDocument();
  });
});

describe("replayableNotes", () => {
  function dataOf(notes: PageNote[]): PageNotesData {
    return { v: 1, page: describePage(), notes };
  }

  it("answers the notes of data that has some made on this page", () => {
    const page = buildPage();
    const notes = threeNotes(page);
    expect(replayableNotes(dataOf(notes))).toEqual(notes);
  });

  it("answers null for what is not notes, for none, and for too many", () => {
    const page = buildPage();
    expect(replayableNotes(null)).toBeNull();
    expect(replayableNotes({ v: 1 })).toBeNull();
    expect(replayableNotes("notes")).toBeNull();
    expect(replayableNotes(dataOf([]))).toBeNull();
    const many = Array.from({ length: MAX_REPLAY_NOTES + 1 }, (_, at) =>
      noteOf(at + 1, "x", describeElement(page.save))
    );
    expect(replayableNotes(dataOf(many))).toBeNull();
  });

  it("answers null when no note was made on this page, the language segment included", () => {
    const page = buildPage();
    const [first] = threeNotes(page) as [PageNote];
    expect(replayableNotes(dataOf([{ ...first, url: "/reports" }]))).toBeNull();
    expect(replayableNotes(dataOf([{ ...first, url: "/en/" }]))).toBeNull();
  });
});
