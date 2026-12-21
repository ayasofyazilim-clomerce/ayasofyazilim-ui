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
    <PageNotesReplay notes={notes} searchFor={300} onClose={onClose} {...props} />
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

beforeEach(() => {
  Object.defineProperty(window, "innerWidth", { configurable: true, value: 1024 });
  Object.defineProperty(window, "innerHeight", { configurable: true, value: 768 });
  Element.prototype.scrollIntoView = jest.fn();
  window.scrollBy = jest.fn() as unknown as typeof window.scrollBy;
  window.history.pushState({}, "", "/");
});

afterEach(() => {
  document.body.innerHTML = "";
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

  it("uses the notes' own numbers when each is different, and puts them in order", () => {
    const page = buildPage();
    const [first, second] = threeNotes(page) as [PageNote, PageNote];
    replay([
      { ...second, n: 5 },
      { ...first, n: 3 },
    ]);
    expect(position()).toBe("Note 3 of 2");
    expect(screen.getByText("Make this bigger")).toBeInTheDocument();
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
    replay([notes[0] as PageNote]);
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

describe("PageNotesReplay: bringing the note into view", () => {
  it("scrolls the note that is shown into view when it is found, and again when the bar steps to another", async () => {
    const page = buildPage();
    replay(threeNotes(page));
    await waitFor(() => expect(Element.prototype.scrollIntoView).toHaveBeenCalled());
    expect(
      (Element.prototype.scrollIntoView as jest.Mock).mock.contexts[0]
    ).toBe(page.save);
    fireEvent.click(screen.getByRole("button", { name: L.next }));
    await waitFor(() =>
      expect(
        (Element.prototype.scrollIntoView as jest.Mock).mock.contexts
      ).toContain(page.cancel)
    );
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
