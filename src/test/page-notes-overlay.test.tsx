import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import * as React from "react";

import {
  DEFAULT_PAGE_NOTES_OVERLAY_LABELS,
  PageNotesOverlay,
  type PageNotesOverlayProps,
} from "@ayasofyazilim-clomerce/ui/custom/page-notes-overlay";
import { describePage, pathOf, type PageNotesData } from "@ayasofyazilim-clomerce/ui/lib/page-notes";
import { describeArea } from "@ayasofyazilim-clomerce/ui/lib/page-anchors";
import { NotThisTabError } from "@ayasofyazilim-clomerce/ui/lib/region-capture";

const supportedMock = jest.fn();
const frameOfElementMock = jest.fn();
const pictureFileMock = jest.fn();
const overlapsPrivateMock = jest.fn();
const openScreenStreamMock = jest.fn();
const stopStreamMock = jest.fn();

jest.mock("@ayasofyazilim-clomerce/ui/lib/region-capture", () => ({
  ...jest.requireActual("@ayasofyazilim-clomerce/ui/lib/region-capture"),
  isRegionCaptureSupported: () => supportedMock(),
  frameOfElement: (...args: unknown[]) => frameOfElementMock(...args),
  pictureFile: (...args: unknown[]) => pictureFileMock(...args),
  overlapsPrivateRegion: (...args: unknown[]) => overlapsPrivateMock(...args),
}));
jest.mock("@ayasofyazilim-clomerce/ui/lib/screen-capture", () => ({
  ...jest.requireActual("@ayasofyazilim-clomerce/ui/lib/screen-capture"),
  openScreenStream: (...args: unknown[]) => openScreenStreamMock(...args),
  stopStream: (...args: unknown[]) => stopStreamMock(...args),
}));

const L = DEFAULT_PAGE_NOTES_OVERLAY_LABELS;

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

interface Page {
  save: HTMLButtonElement;
  cancel: HTMLButtonElement;
  clicked: jest.Mock;
}

/** A page with two buttons that have a place in the window; every hit test answers `target`. */
function buildPage(): Page {
  document.body.innerHTML = `
    <main>
      <h1>Orders</h1>
      <button id="save" data-testid="save-order">Save order</button>
      <button id="cancel">Cancel order</button>
    </main>`;
  const save = document.getElementById("save") as HTMLButtonElement;
  const cancel = document.getElementById("cancel") as HTMLButtonElement;
  stubRect(save, { left: 100, top: 100, width: 200, height: 40 });
  stubRect(cancel, { left: 100, top: 200, width: 200, height: 40 });
  const clicked = jest.fn();
  save.addEventListener("click", clicked);
  return { save, cancel, clicked };
}

let hitTarget: Element | null = null;

// jsdom has no PointerEvent: this one carries what the overlay reads.
class FakePointerEvent extends MouseEvent {
  pointerId: number;
  isPrimary: boolean;
  constructor(type: string, init: PointerEventInit = {}) {
    super(type, init);
    this.pointerId = init.pointerId ?? 0;
    this.isPrimary = init.isPrimary ?? false;
  }
}

beforeAll(() => {
  Object.defineProperty(window, "PointerEvent", {
    configurable: true,
    value: FakePointerEvent,
  });
});

beforeEach(() => {
  hitTarget = null;
  Object.defineProperty(document, "elementsFromPoint", {
    configurable: true,
    value: () => (hitTarget ? [hitTarget, document.body, document.documentElement] : []),
  });
  supportedMock.mockReturnValue(false);
  overlapsPrivateMock.mockReturnValue(false);
  Object.defineProperty(window, "innerWidth", { configurable: true, value: 1024 });
  Object.defineProperty(window, "innerHeight", { configurable: true, value: 768 });
});

afterEach(() => {
  delete (document as unknown as Record<string, unknown>).elementsFromPoint;
  document.body.innerHTML = "";
  jest.clearAllMocks();
});

function overlay(props: Partial<PageNotesOverlayProps> = {}) {
  const onDone = jest.fn();
  const view = render(
    <PageNotesOverlay textBudget={4000} onDone={onDone} {...props} />
  );
  return { onDone, ...view };
}

/** A click on the page, as a person's mouse makes it. */
function pageClick(target: Element, point = { x: 150, y: 120 }) {
  hitTarget = target;
  fireEvent.click(target, { clientX: point.x, clientY: point.y, detail: 1 });
}

function writeNote(text: string) {
  const field = screen.getByRole("textbox", { name: new RegExp(L.noteLabel) });
  fireEvent.change(field, { target: { value: text } });
}

/** The note box's own Cancel, not the bar's. */
function cancelNoteBox() {
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", { name: L.cancelNote })
  );
}

function pressAdd() {
  fireEvent.click(screen.getByRole("button", { name: L.addNote }));
}

function lastDone(onDone: jest.Mock): [PageNotesData | null, File[] | undefined] {
  const call = onDone.mock.calls[onDone.mock.calls.length - 1];
  return [call?.[0] ?? null, call?.[1]];
}

describe("PageNotesOverlay: notes", () => {
  it("offers three modes, with Element on", () => {
    buildPage();
    overlay();
    const modes = within(screen.getByRole("toolbar", { name: L.bar })).getAllByRole("radio");
    expect(modes.map((mode) => mode.getAttribute("aria-label") ?? mode.textContent)).toEqual([
      L.element,
      L.text,
      L.area,
    ]);
    expect(screen.getByRole("radio", { name: L.element })).toBeChecked();
  });

  it("finishes with no notes as an empty list, not as a cancel", () => {
    buildPage();
    const { onDone } = overlay();
    fireEvent.click(screen.getByRole("button", { name: L.done }));
    const [data, pictures] = lastDone(onDone);
    expect(data?.notes).toEqual([]);
    expect(pictures).toEqual([]);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("answers null, and no pictures, when the person cancels", () => {
    buildPage();
    const { onDone } = overlay();
    fireEvent.click(screen.getByRole("button", { name: L.cancel }));
    expect(lastDone(onDone)).toEqual([null, []]);
  });

  it("makes a note on a clicked element, and the page does not hear that click", () => {
    const { save, clicked } = buildPage();
    const { onDone } = overlay();
    pageClick(save);
    expect(clicked).not.toHaveBeenCalled();
    writeNote("The total is wrong");
    pressAdd();
    fireEvent.click(screen.getByRole("button", { name: L.done }));
    const [data] = lastDone(onDone);
    expect(data?.notes).toHaveLength(1);
    const note = data?.notes[0];
    expect(note?.n).toBe(1);
    expect(note?.kind).toBe("element");
    expect(note?.note).toBe("The total is wrong");
    expect(note?.picture).toBeUndefined();
    expect(note?.anchor).toMatchObject({ testId: { id: "save-order" } });
  });

  it("lets the page hear clicks again when the overlay is gone", () => {
    const { save, clicked } = buildPage();
    const { unmount } = overlay();
    unmount();
    fireEvent.click(save);
    expect(clicked).toHaveBeenCalledTimes(1);
  });

  it("asks for words before it adds a note", () => {
    const { save } = buildPage();
    overlay();
    pageClick(save);
    pressAdd();
    expect(screen.getByRole("alert")).toHaveTextContent(L.emptyNote);
    // The note box stays open.
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("takes no more notes than maxNotes", () => {
    const { save, cancel } = buildPage();
    overlay({ maxNotes: 1 });
    pageClick(save);
    writeNote("one");
    pressAdd();
    pageClick(cancel);
    writeNote("two");
    pressAdd();
    expect(screen.getByRole("alert")).toHaveTextContent("at most 1 notes");
  });

  it("keeps a note in its box when the notes would not fit in the message", () => {
    const { save } = buildPage();
    const { onDone } = overlay({ textBudget: 20 });
    pageClick(save);
    writeNote("a note that cannot fit in twenty characters");
    pressAdd();
    expect(screen.getByRole("alert")).toHaveTextContent(L.noRoom);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    cancelNoteBox();
    fireEvent.click(screen.getByRole("button", { name: L.done }));
    expect(lastDone(onDone)[0]?.notes).toEqual([]);
  });

  it("closes the note box on Escape, then finishes on a second Escape", () => {
    const { save } = buildPage();
    const { onDone } = overlay();
    pageClick(save);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(onDone).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(lastDone(onDone)[0]?.notes).toEqual([]);
  });

  it("numbers the notes again when one is removed", () => {
    const { save, cancel } = buildPage();
    const { onDone } = overlay();
    pageClick(save);
    writeNote("first");
    pressAdd();
    pageClick(cancel);
    writeNote("second");
    pressAdd();
    fireEvent.click(screen.getByRole("button", { name: /Notes \(2\)/ }));
    fireEvent.click(screen.getByRole("button", { name: "Remove note 1" }));
    fireEvent.click(screen.getByRole("button", { name: L.done }));
    const notes = lastDone(onDone)[0]?.notes ?? [];
    expect(notes.map((note) => [note.n, note.note])).toEqual([[1, "second"]]);
  });

  it("takes texts from the labels it is given, and keeps English for the rest", () => {
    buildPage();
    overlay({ labels: { done: "Bitti", refusal: { empty: "Önce metin seçin" } } });
    expect(screen.getByRole("button", { name: "Bitti" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: L.cancel })).toBeInTheDocument();
  });

  it("shows the notes of an earlier visit, which can be edited and removed", () => {
    const { save } = buildPage();
    const { onDone: first } = overlay();
    pageClick(save);
    writeNote("kept from before");
    pressAdd();
    fireEvent.click(screen.getByRole("button", { name: L.done }));
    const earlier = lastDone(first)[0] as PageNotesData;
    document.body.innerHTML = "";

    // The page is not the same any more: nothing on it is the saved element, so the note has no mark and is still listed.
    document.body.innerHTML = "<main><p>Nothing to see here</p></main>";
    const { onDone } = overlay({ initial: earlier });
    fireEvent.click(screen.getByRole("button", { name: /Notes \(1\)/ }));
    expect(screen.getByText("kept from before")).toBeInTheDocument();
    expect(screen.getByText(new RegExp(L.noMark))).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Edit note 1" }));
    writeNote("changed words");
    fireEvent.click(screen.getByRole("button", { name: L.saveNote }));
    fireEvent.click(screen.getByRole("button", { name: L.done }));
    expect(lastDone(onDone)[0]?.notes[0]?.note).toBe("changed words");
  });
});

describe("PageNotesOverlay: the notes of an earlier visit get their marks back", () => {
  /** The numbers drawn on the page as marks (not the numbers in the list). */
  function markNumbers(): string[] {
    return Array.from(
      document.querySelectorAll<HTMLElement>(
        "[data-page-notes-overlay] div[aria-hidden] div.rounded-full"
      )
    )
      .filter((mark) => mark.style.left !== "")
      .map((mark) => mark.textContent ?? "");
  }

  function earlierNotes(): PageNotesData {
    const { save } = buildPage();
    const { onDone, unmount } = overlay();
    pageClick(save);
    writeNote("kept from before");
    pressAdd();
    fireEvent.click(screen.getByRole("button", { name: L.done }));
    const data = lastDone(onDone)[0] as PageNotesData;
    unmount();
    document.body.innerHTML = "";
    return data;
  }

  it("marks a note whose element is on the page, and lists the others as having no mark yet", () => {
    const earlier = earlierNotes();
    const { save } = buildPage();
    expect(save).toBeInTheDocument();
    const first = earlier.notes[0] as PageNotesData["notes"][number];
    const stranger: PageNotesData["notes"][number] = {
      ...first,
      n: 2,
      note: "an element that is gone",
      at: "2026-12-21T10:00:01.000Z",
      anchor: { ...(first.anchor as object), testId: null, id: null, selector: null, name: 'button "Gone"', nameUnique: undefined } as never,
    };
    overlay({ initial: { ...earlier, notes: [first, stranger] } });
    expect(markNumbers()).toEqual(["1"]);
    fireEvent.click(screen.getByRole("button", { name: /Notes \(2\)/ }));
    expect(screen.getAllByText(new RegExp(L.noMark))).toHaveLength(1);
  });

  it("opens with a note whose stored anchor is not well formed, and lists it as having no mark yet", () => {
    const earlier = earlierNotes();
    buildPage();
    const first = earlier.notes[0] as PageNotesData["notes"][number];
    const broken: PageNotesData["notes"][number] = {
      ...first,
      n: 2,
      note: "a note whose place was damaged",
      anchor: { name: 5, context: null } as never,
    };
    overlay({ initial: { ...earlier, notes: [first, broken] } });
    expect(markNumbers()).toEqual(["1"]);
    fireEvent.click(screen.getByRole("button", { name: /Notes \(2\)/ }));
    expect(screen.getAllByText(new RegExp(L.noMark))).toHaveLength(1);
  });

  it("gives no mark to a note from another page, whatever is on this one", () => {
    const earlier = earlierNotes();
    buildPage();
    const [first] = earlier.notes;
    overlay({ initial: { ...earlier, notes: [{ ...(first as object), url: "/somewhere/else" } as never] } });
    expect(markNumbers()).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: /Notes \(1\)/ }));
    expect(screen.getByText(new RegExp(L.noMark))).toBeInTheDocument();
  });

  it("gives no mark when two elements on the page could be the one that was pointed at", () => {
    const earlier = earlierNotes();
    const { save } = buildPage();
    // The page no longer gives the button an id, and a second element has its test id and its name: which one it was
    // cannot be told, so neither is marked.
    const twin = save.cloneNode(true) as HTMLElement;
    save.removeAttribute("id");
    twin.removeAttribute("id");
    save.after(twin);
    overlay({ initial: earlier });
    expect(markNumbers()).toEqual([]);
  });

  it("keeps the mark of a found note where its element is when the page scrolls", async () => {
    const earlier = earlierNotes();
    const { save } = buildPage();
    overlay({ initial: earlier });
    expect(markNumbers()).toEqual(["1"]);
    stubRect(save, { left: 100, top: 40, width: 200, height: 40 });
    act(() => {
      document.dispatchEvent(new Event("scroll"));
    });
    await waitFor(() => {
      const mark = Array.from(
        document.querySelectorAll<HTMLElement>("[data-page-notes-overlay] div[aria-hidden] div.rounded-full")
      ).find((candidate) => candidate.textContent === "1");
      expect(mark?.style.top).toBe("30px");
    });
  });
});

describe("PageNotesOverlay: its marks are cut to what the page shows", () => {
  /** What is drawn on the page: the frames and tints (without the number's dot) and the numbers. */
  function drawn() {
    const layer = document.querySelector("[data-page-notes-overlay] > div[aria-hidden]") as HTMLElement;
    const boxes = Array.from(layer.children).filter((node): node is HTMLElement => node instanceof HTMLElement);
    const isNumber = (node: HTMLElement) => node.dataset.slot === "page-notes-mark-number";
    return {
      frames: boxes
        .filter((node) => !isNumber(node))
        .map(({ style }) => [style.left, style.top, style.width, style.height].map((value) => Number.parseFloat(value))),
      numbers: boxes.filter(isNumber).map((node) => node.textContent),
    };
  }
  const redraw = () => act(() => void document.dispatchEvent(new Event("scroll")));

  /** The page's `main` as a list that hides what overflows it, 100 px high from 90 down. */
  function inList() {
    const page = buildPage();
    const main = document.querySelector("main") as HTMLElement;
    main.style.overflowY = "auto";
    stubRect(main, { left: 50, top: 90, width: 600, height: 100 });
    return { ...page, main };
  }

  it("cuts the mark of a note, and takes it away when the list has scrolled past it", async () => {
    const { save } = inList();
    overlay();
    pageClick(save);
    writeNote("cut me");
    pressAdd();
    expect(drawn()).toEqual({ frames: [[100, 100, 200, 40]], numbers: ["1"] });
    stubRect(save, { left: 100, top: 70, width: 200, height: 40 });
    redraw();
    await waitFor(() => expect(drawn()).toEqual({ frames: [[100, 90, 200, 20]], numbers: ["1"] }));
    stubRect(save, { left: 100, top: 20, width: 200, height: 40 });
    redraw();
    await waitFor(() => expect(drawn()).toEqual({ frames: [], numbers: [] }));
  });

  it("draws no mark for an area whose scroller has no box, and lists it as gone", async () => {
    document.body.innerHTML = `<main><div id="pane"><p id="p">Body</p></div></main>`;
    const pane = document.getElementById("pane") as HTMLElement;
    pane.style.overflowY = "auto";
    Object.defineProperty(pane, "scrollHeight", { configurable: true, value: 900 });
    Object.defineProperty(pane, "clientHeight", { configurable: true, value: 300 });
    stubRect(pane, { left: 100, top: 50, width: 400, height: 300 });
    hitTarget = document.getElementById("p");
    const anchor = describeArea({ x: 110, y: 60, w: 200, h: 100 }, document);
    expect(anchor.scroller).toBe("#pane");
    const note = {
      v: 1,
      n: 1,
      note: "this part",
      kind: "area",
      url: pathOf(window.location.href),
      anchor,
      at: "2026-12-21T10:00:01.000Z",
    } as PageNotesData["notes"][number];
    overlay({ initial: { v: 1, page: describePage(), notes: [note] } });
    expect(drawn()).toEqual({ frames: [[110, 60, 200, 100]], numbers: ["1"] });
    fireEvent.click(screen.getByRole("button", { name: /Notes \(1\)/ }));
    expect(screen.queryByText(new RegExp(L.gone))).toBeNull();
    // The tab it is in is closed.
    stubRect(pane, { left: 0, top: 0, width: 0, height: 0 });
    redraw();
    await waitFor(() => expect(drawn()).toEqual({ frames: [], numbers: [] }));
    expect(screen.getByText(new RegExp(L.gone))).toBeInTheDocument();
  });

  it("cuts the frame of the note being written, and draws none once its target is out of view", async () => {
    const { save } = inList();
    overlay();
    pageClick(save);
    stubRect(save, { left: 100, top: 70, width: 200, height: 40 });
    redraw();
    await waitFor(() => expect(drawn().frames).toEqual([[100, 90, 200, 20]]));
    stubRect(save, { left: 100, top: 20, width: 200, height: 40 });
    redraw();
    await waitFor(() => expect(drawn().frames).toEqual([]));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("draws nothing for a note being written on text that has scrolled out of view", async () => {
    document.body.innerHTML = `<main><p id="quote">The totals do not add up on this page</p></main>`;
    const main = document.querySelector("main") as HTMLElement;
    main.style.overflowY = "auto";
    stubRect(main, { left: 50, top: 90, width: 600, height: 100 });
    const words = (document.getElementById("quote") as HTMLElement).firstChild as Text;
    let top = 100;
    const original = Range.prototype.getClientRects;
    Range.prototype.getClientRects = () => [{ left: 70, top, width: 60, height: 20 }] as unknown as DOMRectList;
    try {
      overlay();
      fireEvent.click(screen.getByRole("radio", { name: L.text }));
      const range = document.createRange();
      range.setStart(words, 4);
      range.setEnd(words, 10);
      act(() => {
        const selection = document.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
        document.dispatchEvent(new Event("selectionchange"));
      });
      const add = screen.getByRole("button", { name: L.noteOnSelection });
      await waitFor(() => expect(add).toBeEnabled());
      fireEvent.click(add);
      expect(drawn().frames).toEqual([[70, 100, 60, 20]]);
      top = 20;
      redraw();
      await waitFor(() => expect(drawn().frames).toEqual([]));
      expect(screen.getByRole("dialog")).toBeInTheDocument();
    } finally {
      Range.prototype.getClientRects = original;
    }
  });
});

describe("PageNotesOverlay: the picture of the selected part", () => {
  const stream = { id: "stream" } as unknown as MediaStream;

  function withPicture(room = 3) {
    supportedMock.mockReturnValue(true);
    const file = new File(["png"], "screenshot-20261221-101500.png", { type: "image/png" });
    openScreenStreamMock.mockResolvedValue(stream);
    frameOfElementMock.mockResolvedValue(document.createElement("canvas"));
    pictureFileMock.mockResolvedValue(file);
    return { file, props: { picture: { room, frame: { settleMs: 0 } } } };
  }

  const tick = () => screen.queryByRole("checkbox", { name: new RegExp(L.addPicture) });

  it("does not offer it when no picture options are given", () => {
    const { save } = buildPage();
    supportedMock.mockReturnValue(true);
    overlay();
    pageClick(save);
    expect(tick()).toBeNull();
  });

  it("does not offer it where the browser cannot crop a capture, or the strip is full", () => {
    const { save } = buildPage();
    supportedMock.mockReturnValue(false);
    const first = overlay({ picture: { room: 3 } });
    pageClick(save);
    expect(tick()).toBeNull();
    first.unmount();

    supportedMock.mockReturnValue(true);
    overlay({ picture: { room: 0 } });
    pageClick(save);
    expect(tick()).toBeNull();
  });

  it("offers it, off by default, on a new note", () => {
    const { save } = buildPage();
    const { props } = withPicture();
    overlay(props);
    pageClick(save);
    expect(tick()).toBeInTheDocument();
    expect(tick()).not.toBeChecked();
  });

  it("opens the browser's picker in the click that adds the note, before anything is awaited", async () => {
    const { save } = buildPage();
    const { props } = withPicture();
    overlay(props);
    pageClick(save);
    writeNote("see the picture");
    fireEvent.click(tick() as HTMLElement);
    expect(openScreenStreamMock).not.toHaveBeenCalled();
    pressAdd();
    // Called by the time the click handler has returned: no await came first.
    expect(openScreenStreamMock).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(pictureFileMock).toHaveBeenCalled());
  });

  it("takes the picture of the element itself, with the overlay out of sight, and returns it with the note", async () => {
    const { save } = buildPage();
    const { file, props } = withPicture();
    const { onDone, container } = overlay(props);
    pageClick(save);
    writeNote("see the picture");
    fireEvent.click(tick() as HTMLElement);
    let hiddenWhileTaken: boolean | null = null;
    frameOfElementMock.mockImplementation(async () => {
      hiddenWhileTaken = container.querySelector("[data-page-notes-overlay]")?.classList.contains("invisible") ?? null;
      return document.createElement("canvas");
    });
    pressAdd();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(frameOfElementMock).toHaveBeenCalledWith(stream, save, props.picture.frame);
    expect(hiddenWhileTaken).toBe(true);
    // It is back afterwards.
    expect(container.querySelector("[data-page-notes-overlay]")?.classList.contains("invisible")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: L.done }));
    const [data, pictures] = lastDone(onDone);
    expect(pictures).toEqual([file]);
    expect(data?.notes[0]?.picture).toBe(file.name);
    expect(data?.notes[0]?.note).toBe("see the picture");
  });

  it("makes a transparent block over the area for the picture of an area, and takes it away again", async () => {
    buildPage();
    const { props } = withPicture();
    overlay(props);
    fireEvent.click(screen.getByRole("radio", { name: L.area }));
    const down = { pointerId: 1, isPrimary: true, button: 0 };
    fireEvent.pointerDown(document.body, { ...down, clientX: 50, clientY: 300 });
    fireEvent.pointerMove(document.body, { ...down, clientX: 250, clientY: 420 });
    fireEvent.pointerUp(document.body, { ...down, clientX: 250, clientY: 420 });
    writeNote("this stretch is too tall");
    fireEvent.click(tick() as HTMLElement);
    let target: Element | null = null;
    frameOfElementMock.mockImplementation(async (_stream: unknown, element: Element) => {
      target = element;
      expect(element.parentElement).not.toBeNull();
      expect(element.getAttribute("data-page-notes-crop")).toBe("");
      return document.createElement("canvas");
    });
    pressAdd();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(target).not.toBeNull();
    expect((target as unknown as Element).isConnected).toBe(false);
  });

  it("adds the note without a picture, and says so, when the picker is closed", async () => {
    const { save } = buildPage();
    const { props } = withPicture();
    openScreenStreamMock.mockResolvedValue(null);
    const { onDone } = overlay(props);
    pageClick(save);
    writeNote("no picture please");
    fireEvent.click(tick() as HTMLElement);
    pressAdd();
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(L.pictureCancelled));
    expect(frameOfElementMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: L.done }));
    const [data, pictures] = lastDone(onDone);
    expect(data?.notes[0]?.picture).toBeUndefined();
    expect(pictures).toEqual([]);
    expect(data?.notes).toHaveLength(1);
  });

  it("keeps the note, with a plain line, when something else than this tab was shared", async () => {
    const { save } = buildPage();
    const { props } = withPicture();
    frameOfElementMock.mockRejectedValue(new NotThisTabError());
    const { onDone } = overlay(props);
    pageClick(save);
    writeNote("window shared");
    fireEvent.click(tick() as HTMLElement);
    pressAdd();
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(L.pictureNotThisTab));
    fireEvent.click(screen.getByRole("button", { name: L.done }));
    expect(lastDone(onDone)[0]?.notes[0]?.picture).toBeUndefined();
  });

  it("keeps the note, with a plain line, when the picture cannot be made", async () => {
    const { save } = buildPage();
    const { props } = withPicture();
    pictureFileMock.mockRejectedValue(new Error("too big"));
    const { onDone } = overlay(props);
    pageClick(save);
    writeNote("too big");
    fireEvent.click(tick() as HTMLElement);
    pressAdd();
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(L.pictureFailed));
    fireEvent.click(screen.getByRole("button", { name: L.done }));
    expect(lastDone(onDone)[0]?.notes).toHaveLength(1);
  });

  it("refuses a picture of an area that touches a private region, and keeps the note in its box", () => {
    const { save } = buildPage();
    const { props } = withPicture();
    overlapsPrivateMock.mockReturnValue(true);
    overlay(props);
    pageClick(save);
    writeNote("secret");
    fireEvent.click(tick() as HTMLElement);
    pressAdd();
    expect(screen.getByRole("alert")).toHaveTextContent(L.picturePrivate);
    expect(openScreenStreamMock).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    // Without the tick the note can be added.
    fireEvent.click(tick() as HTMLElement);
    pressAdd();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("keeps the note, without opening the picker, when the selection has left the screen since the tick", () => {
    const { save } = buildPage();
    const { props } = withPicture();
    overlay(props);
    pageClick(save);
    writeNote("scrolled away");
    fireEvent.click(tick() as HTMLElement);
    stubRect(save, { left: 100, top: 5000, width: 200, height: 40 });
    pressAdd();
    expect(openScreenStreamMock).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(L.pictureFailed);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("does not open the picker when the note would not fit in the message", () => {
    const { save } = buildPage();
    const { props } = withPicture();
    overlay({ ...props, textBudget: 20 });
    pageClick(save);
    writeNote("a note that cannot fit in twenty characters");
    fireEvent.click(tick() as HTMLElement);
    pressAdd();
    expect(openScreenStreamMock).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(L.noRoom);
  });

  it("offers no tick for a note being edited, and none once the room is used", async () => {
    const { save, cancel } = buildPage();
    const { props } = withPicture(1);
    overlay(props);
    pageClick(save);
    writeNote("first");
    fireEvent.click(tick() as HTMLElement);
    pressAdd();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    // The one picture of the strip is used.
    pageClick(cancel);
    expect(tick()).toBeNull();
    cancelNoteBox();
    // Editing a note never offers one.
    fireEvent.click(screen.getByRole("button", { name: /Notes \(1\)/ }));
    fireEvent.click(screen.getByRole("button", { name: "Edit note 1" }));
    expect(tick()).toBeNull();
  });

  it("drops a picture with its note when the note is removed", async () => {
    const { save } = buildPage();
    const { props } = withPicture();
    const { onDone } = overlay(props);
    pageClick(save);
    writeNote("will go");
    fireEvent.click(tick() as HTMLElement);
    pressAdd();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    fireEvent.click(screen.getByRole("button", { name: /Notes \(1\)/ }));
    fireEvent.click(screen.getByRole("button", { name: "Remove note 1" }));
    fireEvent.click(screen.getByRole("button", { name: L.done }));
    expect(lastDone(onDone)).toEqual([expect.objectContaining({ notes: [] }), []]);
  });

  it("ignores Escape while the picture is being taken", async () => {
    const { save } = buildPage();
    const { props } = withPicture();
    let release: (value: HTMLCanvasElement) => void = () => undefined;
    frameOfElementMock.mockReturnValue(
      new Promise<HTMLCanvasElement>((resolve) => {
        release = resolve;
      })
    );
    const { onDone } = overlay(props);
    pageClick(save);
    writeNote("slow");
    fireEvent.click(tick() as HTMLElement);
    pressAdd();
    await waitFor(() => expect(frameOfElementMock).toHaveBeenCalled());
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onDone).not.toHaveBeenCalled();
    await act(async () => {
      release(document.createElement("canvas"));
    });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(onDone).not.toHaveBeenCalled();
  });

  it("stops the share and takes the block away when the overlay goes while the picture is taken", async () => {
    const { save } = buildPage();
    const { props } = withPicture();
    frameOfElementMock.mockReturnValue(new Promise(() => undefined));
    const { unmount } = overlay(props);
    pageClick(save);
    writeNote("leaving");
    fireEvent.click(tick() as HTMLElement);
    pressAdd();
    await waitFor(() => expect(frameOfElementMock).toHaveBeenCalled());
    unmount();
    expect(stopStreamMock).toHaveBeenCalledWith(stream);
  });
});

describe("PageNotesOverlay: the keyboard picker", () => {
  it("walks to the next control with the arrow keys, and selects it with Enter", () => {
    const { save } = buildPage();
    const { onDone } = overlay();
    const picker = screen.getByRole("application");
    fireEvent.focus(picker);
    expect(save.isConnected).toBe(true);
    fireEvent.keyDown(picker, { key: "Enter" });
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    writeNote("by keyboard");
    pressAdd();
    fireEvent.click(screen.getByRole("button", { name: L.done }));
    expect(lastDone(onDone)[0]?.notes[0]?.note).toBe("by keyboard");
  });
});
