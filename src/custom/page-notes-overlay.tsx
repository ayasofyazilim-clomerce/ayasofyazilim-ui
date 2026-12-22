"use client";

import {
  ArrowDownIcon,
  ArrowUpIcon,
  BoxSelectIcon,
  CheckIcon,
  ListIcon,
  MousePointerClickIcon,
  PencilIcon,
  TextSelectIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import { Toolbar } from "radix-ui";
import * as React from "react";

import { buttonVariants } from "@ayasofyazilim-clomerce/ui/components/button";
import { Checkbox } from "@ayasofyazilim-clomerce/ui/components/checkbox";
import { Textarea } from "@ayasofyazilim-clomerce/ui/components/textarea";
import { fillTemplate } from "@ayasofyazilim-clomerce/ui/lib/fill-template";
import {
  describeArea,
  describeElement,
  describeRange,
  findAnchor,
  isAreaAnchor,
  isTextAnchor,
  rangeRefusal,
  scrollContainerOf,
  toWindowBox,
  type Box,
  type DescribeOptions,
  type PageAnchor,
  type RangeRefusal,
} from "@ayasofyazilim-clomerce/ui/lib/page-anchors";
import {
  DEFAULT_PAGE_NOTES_WORDS,
  MAX_NOTES,
  NOTE_MAX_LENGTH,
  describePage,
  fitNotes,
  pathOf,
  type PageNote,
  type PageNotesData,
  type PageNotesWords,
} from "@ayasofyazilim-clomerce/ui/lib/page-notes";
import {
  OVERLAY_ATTRIBUTE,
  boxFromPoints,
  childPick,
  clampBox,
  elementUnder,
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
import {
  NotThisTabError,
  frameOfElement,
  isRegionCaptureSupported,
  overlapsPrivateRegion,
  pictureFile,
  placeCropTarget,
  visiblePart,
  type CropTargetHolder,
  type PictureFileOptions,
} from "@ayasofyazilim-clomerce/ui/lib/region-capture";
import {
  openScreenStream,
  stopStream,
  type FrameOptions,
} from "@ayasofyazilim-clomerce/ui/lib/screen-capture";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";

/** What a person can select. */
export type PageNotesMode = "element" | "text" | "area";

/** Every text of the overlay. `{0}`, `{1}` and `{2}` are filled where a comment says so. */
export interface PageNotesOverlayLabels {
  /** The bar's name, read by screen readers. */
  bar: string;
  /** The name of the group of three modes. */
  modes: string;
  element: string;
  text: string;
  area: string;
  /** Shown while the mode is Element. The keyboard picker is described in `pickerHelp`. */
  elementHelp: string;
  /** Shown while the mode is Text. */
  textHelp: string;
  /** Shown while the mode is Area. */
  areaHelp: string;
  /** The keyboard picker's visible text. */
  picker: string;
  /** What a screen reader calls the picker (`aria-roledescription`). */
  pickerRole: string;
  /** The picker's name; start it with the visible text. */
  pickerName: string;
  /** How the picker is used, read after its name. */
  pickerHelp: string;
  /** The bar's button for the text that is selected on the page. */
  noteOnSelection: string;
  /** The small button next to a selection on the page. */
  addNoteHere: string;
  /** The notes button; `{0}` is how many there are. */
  notes: string;
  /** The name of the list of notes. */
  notesList: string;
  noNotes: string;
  cancel: string;
  done: string;
  /** The button on a note in the list; `{0}` is its number. */
  edit: string;
  /** The button on a note in the list; `{0}` is its number. */
  remove: string;
  /** In the list, for a note from an earlier visit that has no mark on the page yet. */
  noMark: string;
  /** In the list, for a note whose place is no longer on the page. */
  gone: string;
  /** The note box's name; `{0}` is what the note is about. */
  noteOn: string;
  /** The text box's label. */
  noteLabel: string;
  /** Beside the text box; `{0}` is how many characters, `{1}` the most. */
  counter: string;
  parent: string;
  child: string;
  addNote: string;
  saveNote: string;
  cancelNote: string;
  /** What an area is called; `{0}` is its width and `{1}` its height, in pixels. */
  areaSize: string;
  /** The text of a selection in the note box's name; `{0}` is the text. */
  quote: string;
  /** Said when the picker moves; `{0}` is what is outlined, `{1}` its place in the list, `{2}` the length of the list. */
  position: string;
  noParent: string;
  noChild: string;
  noMore: string;
  /** Said after a note is added, saved or removed; `{0}` is its number. */
  added: string;
  saved: string;
  removed: string;
  /** Said when the mode changes; `{0}` is the mode's name. */
  modeChanged: string;
  emptyNote: string;
  /** `{0}` is the most notes in one item. */
  tooMany: string;
  noRoom: string;
  finishNote: string;
  /** The tick in the note box that asks for a picture of the selected part of the page. */
  addPicture: string;
  /** Under the tick, when only part of the selected area is inside the window. */
  pictureClipped: string;
  /** Said while the picture is taken. */
  pictureBusy: string;
  /** Said when the browser shared something that cannot be cropped to the area (a window, a screen, another tab). */
  pictureNotThisTab: string;
  /** Said when the person closed the browser's picker. */
  pictureCancelled: string;
  /** Said when the picture could not be made (for example it is too big for the limit). */
  pictureFailed: string;
  /** Said when the area touches a region the app marked private. */
  picturePrivate: string;
  /** Said after a note is added with a picture; `{0}` is its number. */
  pictureAdded: string;
  refusal: Record<RangeRefusal, string>;
}

export const DEFAULT_PAGE_NOTES_OVERLAY_LABELS: PageNotesOverlayLabels = {
  bar: "Select on page",
  modes: "What to select",
  element: "Element",
  text: "Text",
  area: "Area",
  elementHelp: "Click an element on the page to write a note on it.",
  textHelp: "Select some text on the page, then press the note button.",
  areaHelp: "Drag over an area of the page to write a note on it.",
  picker: "Keyboard picker",
  pickerRole: "page picker",
  pickerName: "Keyboard picker: choose an element on the page",
  pickerHelp:
    "Left and right arrows move through the page, up and down arrows go to the parent and the child, Enter selects, Escape finishes.",
  noteOnSelection: "Note on selection",
  addNoteHere: "Add note",
  notes: "Notes ({0})",
  notesList: "Notes on this page",
  noNotes: "No notes yet.",
  cancel: "Cancel",
  done: "Done",
  edit: "Edit note {0}",
  remove: "Remove note {0}",
  noMark: "no mark on the page yet",
  gone: "no longer on the page",
  noteOn: "Note on {0}",
  noteLabel: "Your note",
  counter: "{0}/{1}",
  parent: "Parent",
  child: "Child",
  addNote: "Add note",
  saveNote: "Save note",
  cancelNote: "Cancel",
  areaSize: "area {0} × {1}",
  quote: "the text “{0}”",
  position: "{0}, {1} of {2}",
  noParent: "No parent element.",
  noChild: "No child element.",
  noMore: "Nothing further in that direction.",
  added: "Note {0} added.",
  saved: "Note {0} saved.",
  removed: "Note {0} removed.",
  modeChanged: "{0} mode.",
  emptyNote: "Write a note first.",
  tooMany: "An item takes at most {0} notes.",
  noRoom:
    "There is no room for this note in the message. Shorten it, or remove another note.",
  finishNote: "Add or cancel the open note first.",
  addPicture: "Add a picture of this area",
  pictureClipped: "Only the part that is on the screen is in the picture.",
  pictureBusy: "Taking the picture…",
  pictureNotThisTab:
    "No picture was taken: the browser has to share this tab. The note is saved.",
  pictureCancelled: "No picture was taken. The note is saved.",
  pictureFailed: "The picture could not be made. The note is saved.",
  picturePrivate:
    "Part of this area is private, so no picture can be taken of it. Untick the picture to add the note.",
  pictureAdded: "Note {0} added with a picture.",
  refusal: {
    empty: "Select some text first.",
    shadow: "Text inside this part of the page cannot be selected. Select the element instead.",
    private: "This text is private and cannot be noted.",
    field: "Text in a field cannot be noted. Select the field as an element instead.",
  },
};

/** The texts to change: every one that is left out stays English. */
export type PageNotesOverlayLabelOverrides = Partial<
  Omit<PageNotesOverlayLabels, "refusal">
> & { refusal?: Partial<PageNotesOverlayLabels["refusal"]> };

/** What the overlay needs to offer a picture of the selected area. Without it no picture is offered. */
export interface PageNotesPictureOptions extends PictureFileOptions {
  /** How many more images the item takes: `context.filesLeft` of the launcher's tool. `0` offers none. */
  room: number;
  /** How the frame is taken from the shared tab. The defaults suit a person; tests set them to zero. */
  frame?: FrameOptions;
}

export interface PageNotesOverlayProps {
  /**
   * Notes from an earlier visit, to show and edit. Each one that is on this page (same path) is looked for with
   * `findAnchor` when the overlay opens and gets its mark only where exactly one place on the page is it; the others are
   * listed with `labels.noMark`.
   */
  initial?: PageNotesData | null;
  /** How many characters the notes may take in the message: `context.textBudget` of the launcher's tool. */
  textBudget: number;
  /** Default 10. */
  maxNotes?: number;
  /** Default 500. */
  noteMaxLength?: number;
  /** The attribute the app puts test ids in. Default `data-testid`. */
  testIdAttribute?: string;
  /** The fixed words of the text that is sent: used to tell whether the notes fit. Default English. */
  words?: PageNotesWords;
  labels?: PageNotesOverlayLabelOverrides;
  /**
   * Offers a tick on each new note for a picture of the part of the page it is about. Only where the browser can crop a
   * screen capture to an element (Chromium) and `room` is more than the pictures already made here.
   */
  picture?: PageNotesPictureOptions;
  /**
   * The notes as they are, or `null` when the person cancelled. Called once. `pictures` are the files made in this
   * visit for the notes that were kept, in the order of the notes; each note names its own in `picture`.
   */
  onDone: (result: PageNotesData | null, pictures?: File[]) => void;
}

type LiveTarget =
  | { kind: "element"; element: Element }
  | { kind: "text"; range: Range }
  | { kind: "area"; scroller: Element | null; box: Box };

interface HeldNote {
  note: PageNote;
  /** Where it is on the page now; `null` for a note from an earlier visit. */
  live: LiveTarget | null;
  /** The picture made for it in this visit. A note from an earlier visit has none here: its picture is in the strip. */
  file?: File;
}

interface Draft {
  key: number;
  /** The index of the note whose words are being changed; `null` for a new note. */
  editing: number | null;
  anchor: PageAnchor;
  /** Where it is on the page; `null` for an old note being edited that has no place on the page. */
  live: LiveTarget | null;
  /** What the note is about, in words. */
  heading: string;
  text: string;
  /** The tick for a picture of the selected part. Never set on a note being edited. */
  picture: boolean;
  error: string;
  /** Where focus goes when the box closes. */
  returnTo: HTMLElement | null;
}

interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** What the page does not hear in Element and Area mode, besides the pointer events and the click that are handled. */
const BLOCKED_EVENTS = [
  "mousedown",
  "mouseup",
  "dblclick",
  "auxclick",
  "contextmenu",
  "dragstart",
  "selectstart",
] as const;

const BOX_WIDTH = 340;
const NARROW = 640;

/** The same one rectangle as the page shows it now, or `null` when the target is gone or has no size. */
/**
 * Where a note from an earlier visit is on this page now, or `null` when it is not on this page or cannot be found with
 * certainty: it then has no mark until the person points at it again. Nothing is guessed (see `findAnchor`).
 */
function liveOfNote(note: PageNote, options: DescribeOptions): LiveTarget | null {
  if (typeof window === "undefined" || note.url !== pathOf(window.location.href)) {
    return null;
  }
  const { anchor } = note;
  if (isAreaAnchor(anchor)) {
    const found = findAnchor(anchor, document, options);
    return found ? { kind: "area", scroller: found.scroller, box: anchor.box } : null;
  }
  if (isTextAnchor(anchor)) {
    const range = findAnchor(anchor, document, options);
    return range ? { kind: "text", range } : null;
  }
  const element = findAnchor(anchor, document, options);
  return element ? { kind: "element", element } : null;
}

function windowRectOf(live: LiveTarget): Rect | null {
  if (live.kind === "element") {
    if (!live.element.isConnected) return null;
    const rect = live.element.getBoundingClientRect();
    return rect.width > 0 || rect.height > 0
      ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height }
      : null;
  }
  if (live.kind === "text") {
    if (!live.range.startContainer.isConnected) return null;
    return unionRect(rangeRects(live.range));
  }
  if (live.scroller && !live.scroller.isConnected) return null;
  const box = toWindowBox(live.box, live.scroller);
  return { left: box.x, top: box.y, width: box.w, height: box.h };
}

interface PictureOffer {
  /** The part of the selection that is inside the window, in window coordinates. */
  box: Box;
  /** Only part of the selection is inside the window. */
  clipped: boolean;
  /** The scrolling region around it; `null` for the window. */
  scroller: Element | null;
}

/** What a picture of the selected part would show, or `null` when none of it is on the screen. */
function pictureOfferOf(live: LiveTarget | null): PictureOffer | null {
  if (!live) return null;
  const rect = windowRectOf(live);
  if (!rect) return null;
  const whole: Box = { x: rect.left, y: rect.top, w: rect.width, h: rect.height };
  let scroller: Element | null;
  if (live.kind === "element") {
    scroller = scrollContainerOf(live.element);
  } else if (live.kind === "text") {
    const node = live.range.commonAncestorContainer;
    const element = node instanceof Element ? node : node.parentElement;
    scroller = element ? scrollContainerOf(element, { includeSelf: true }) : null;
  } else {
    scroller = live.scroller;
  }
  const clipRect = scroller ? scroller.getBoundingClientRect() : null;
  const visible = visiblePart(
    whole,
    viewportSize(),
    clipRect && {
      x: clipRect.left,
      y: clipRect.top,
      w: clipRect.width,
      h: clipRect.height,
    }
  );
  if (!visible) return null;
  return {
    box: visible,
    clipped: visible.w < whole.w - 1 || visible.h < whole.h - 1,
    scroller,
  };
}

/** Two animation frames, so what was taken off the screen is no longer drawn when the picture is taken. */
function paint(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
}

function textRectsOf(live: LiveTarget): Rect[] {
  return live.kind === "text" ? rangeRects(live.range) : [];
}

function headingOf(
  anchor: PageAnchor,
  labels: PageNotesOverlayLabels
): string {
  if (isTextAnchor(anchor)) {
    const quote =
      anchor.quote.length > 60 ? `${anchor.quote.slice(0, 59)}…` : anchor.quote;
    return fillTemplate(labels.quote, quote);
  }
  if (isAreaAnchor(anchor)) {
    return fillTemplate(
      labels.areaSize,
      Math.round(anchor.windowBox.w),
      Math.round(anchor.windowBox.h)
    );
  }
  return anchor.name;
}

function viewportSize(): { w: number; h: number } {
  return { w: window.innerWidth, h: window.innerHeight };
}

const CURSOR_CSS = `
html, html * { cursor: crosshair !important; }
[${OVERLAY_ATTRIBUTE}], [${OVERLAY_ATTRIBUTE}] * { cursor: default !important; }
[${OVERLAY_ATTRIBUTE}] button, [${OVERLAY_ATTRIBUTE}] [role="radio"] { cursor: pointer !important; }
[${OVERLAY_ATTRIBUTE}] textarea { cursor: text !important; }
`;

/**
 * Notes on the live page: a bar on top with three ways to point (an element, a piece of text, an area), a box to write
 * the note in, and a numbered mark on the page for each note. It is not modal: the page stays where it is, and in Text
 * mode it stays live so the text can be selected.
 *
 * In Element and Area mode a click on the page is the tool's, not the page's: the page does not hear it. Scrolling, the
 * keyboard and the wheel still work as they always do.
 *
 * Mount it with `mountOverlay` (see `createSelectOnPageTool`). It calls `onDone` once, with the notes or with `null`.
 */
export function PageNotesOverlay({
  initial,
  textBudget,
  maxNotes = MAX_NOTES,
  noteMaxLength = NOTE_MAX_LENGTH,
  testIdAttribute,
  words = DEFAULT_PAGE_NOTES_WORDS,
  labels: labelOverrides,
  picture,
  onDone,
}: PageNotesOverlayProps) {
  const labels = React.useMemo(
    () => ({
      ...DEFAULT_PAGE_NOTES_OVERLAY_LABELS,
      ...labelOverrides,
      refusal: {
        ...DEFAULT_PAGE_NOTES_OVERLAY_LABELS.refusal,
        ...labelOverrides?.refusal,
      },
    }),
    [labelOverrides]
  );
  const [mode, setMode] = React.useState<PageNotesMode>("element");
  const [notes, setNotes] = React.useState<HeldNote[]>(() => {
    const options: DescribeOptions = { skip: isInOverlay, testIdAttribute };
    return (initial?.notes ?? []).map((note) => ({
      note,
      live: liveOfNote(note, options),
    }));
  });
  const [draft, setDraft] = React.useState<Draft | null>(null);
  const [pointed, setPointed] = React.useState<Element | null>(null);
  const [selection, setSelection] = React.useState<Range | null>(null);
  const [drag, setDrag] = React.useState<{
    start: { x: number; y: number };
    end: { x: number; y: number };
  } | null>(null);
  const [message, setMessage] = React.useState("");
  const [announcement, setAnnouncement] = React.useState("");
  const [listOpen, setListOpen] = React.useState(false);
  const [capturing, setCapturing] = React.useState(false);
  const [, setTick] = React.useState(0);
  // Whether this browser can take the picture at all; decided once, when the overlay opens.
  const [canCrop] = React.useState(
    () => picture !== undefined && isRegionCaptureSupported()
  );

  const barRef = React.useRef<HTMLDivElement>(null);
  const pickerRef = React.useRef<HTMLDivElement>(null);
  const pointerAt = React.useRef<{ x: number; y: number } | null>(null);
  const dragPointer = React.useRef<number | null>(null);
  const finished = React.useRef(false);
  const capturingRef = React.useRef(false);
  const streamRef = React.useRef<MediaStream | null>(null);
  const holderRef = React.useRef<CropTargetHolder | null>(null);
  const draftKey = React.useRef(0);
  const startPath = React.useRef(
    typeof window === "undefined" ? "" : window.location.pathname
  );
  const helpId = React.useId();
  const listId = React.useId();

  // The handlers below are registered once per mode and read the latest state through this.
  const latest = React.useRef({ mode, draft, drag, notes, pointed, selection });
  React.useEffect(() => {
    latest.current = { mode, draft, drag, notes, pointed, selection };
  });
  const onDoneRef = React.useRef(onDone);
  React.useEffect(() => {
    onDoneRef.current = onDone;
  });

  const pictureLeft =
    (picture?.room ?? 0) - notes.filter((held) => held.file !== undefined).length;
  const pictureAllowed = canCrop && pictureLeft > 0;

  const describeOptions = React.useMemo<DescribeOptions>(
    () => ({ skip: isInOverlay, testIdAttribute }),
    [testIdAttribute]
  );

  const say = React.useCallback((text: string) => setAnnouncement(text), []);

  const dataOf = React.useCallback(
    (held: HeldNote[]): PageNotesData => ({
      v: 1,
      page: describePage(),
      notes: held.map((entry, index) => ({ ...entry.note, n: index + 1 })),
    }),
    []
  );

  const finish = React.useCallback(
    (save: boolean) => {
      if (finished.current) return;
      finished.current = true;
      const held = latest.current.notes;
      onDoneRef.current(
        save ? dataOf(held) : null,
        save
          ? held.flatMap((entry) => (entry.file ? [entry.file] : []))
          : []
      );
    },
    [dataOf]
  );

  // ----- Opening the note box -----------------------------------------------------------------------------------------

  const activeInOverlay = (): HTMLElement | null => {
    const active = document.activeElement;
    return active instanceof HTMLElement && isInOverlay(active) ? active : null;
  };

  const openDraft = React.useCallback(
    (anchor: PageAnchor, live: LiveTarget) => {
      setMessage("");
      draftKey.current += 1;
      setDraft({
        key: draftKey.current,
        editing: null,
        anchor,
        live,
        heading: headingOf(anchor, labels),
        text: "",
        picture: false,
        error: "",
        returnTo: activeInOverlay(),
      });
    },
    [labels]
  );

  /** An element or a piece of text was chosen: describe it and open the note box. */
  const startDraft = React.useCallback(
    (live: Exclude<LiveTarget, { kind: "area" }>) => {
      if (live.kind === "element") {
        openDraft(describeElement(live.element, describeOptions), live);
        return;
      }
      const refusal = rangeRefusal(live.range);
      if (refusal) {
        setMessage(labels.refusal[refusal]);
        return;
      }
      const anchor = describeRange(live.range, describeOptions);
      if (!anchor) {
        setMessage(labels.refusal.empty);
        return;
      }
      openDraft(anchor, live);
    },
    [describeOptions, labels, openDraft]
  );

  /** An area was drawn, in window coordinates. */
  const startArea = React.useCallback(
    (box: Box) => {
      const anchor = describeArea(box, document, describeOptions);
      // The scroller is found the way `describeArea` finds it, so the box the mark follows is the box that is written down.
      const under = elementUnder(box.x + box.w / 2, box.y + box.h / 2);
      const scroller = under
        ? scrollContainerOf(under, { includeSelf: true })
        : null;
      openDraft(anchor, { kind: "area", scroller, box: anchor.box });
    },
    [describeOptions, openDraft]
  );

  const retarget = React.useCallback(
    (element: Element) => {
      setDraft((current) => {
        if (!current || current.live?.kind !== "element") return current;
        const anchor = describeElement(element, describeOptions);
        return {
          ...current,
          anchor,
          live: { kind: "element", element },
          heading: headingOf(anchor, labels),
        };
      });
      say(labelOfElement(element));
    },
    [describeOptions, labels, say]
  );

  const restoreFocus = React.useCallback((target: HTMLElement | null) => {
    window.setTimeout(() => {
      const fallback = barRef.current?.querySelector<HTMLElement>(
        '[role="radio"][data-state="on"]'
      );
      const place = target && target.isConnected ? target : fallback;
      place?.focus({ preventScroll: true });
    }, 0);
  }, []);

  const closeDraft = React.useCallback(() => {
    const returnTo = latest.current.draft?.returnTo ?? null;
    setDraft(null);
    setMessage("");
    restoreFocus(returnTo);
  }, [restoreFocus]);

  /**
   * Takes the picture of a selection and adds the note. The overlay is out of the way while it is taken; the stream is
   * the one `openScreenStream()` was called for in the click. A note is never lost to a picture that fails: it is added
   * without one and the person is told why.
   */
  const takePicture = React.useCallback(
    async (
      streamPromise: Promise<MediaStream | null>,
      live: LiveTarget,
      offer: PictureOffer,
      conclude: (file: File | null, problem: string) => void
    ) => {
      capturingRef.current = true;
      setCapturing(true);
      say(labels.pictureBusy);
      let file: File | null = null;
      let problem = "";
      try {
        const stream = await streamPromise;
        if (!stream) {
          problem = labels.pictureCancelled;
        } else {
          streamRef.current = stream;
          await paint();
          // An element is cropped to itself; anything else to a transparent block over the part that is on the screen.
          let target: Element;
          if (live.kind === "element" && live.element.isConnected) {
            target = live.element;
          } else {
            holderRef.current = placeCropTarget(offer.box, offer.scroller);
            target = holderRef.current.element;
          }
          const canvas = await frameOfElement(stream, target, picture?.frame);
          file = await pictureFile(canvas, picture);
        }
      } catch (error) {
        problem =
          error instanceof NotThisTabError
            ? labels.pictureNotThisTab
            : labels.pictureFailed;
      } finally {
        holderRef.current?.remove();
        holderRef.current = null;
        if (streamRef.current) stopStream(streamRef.current);
        streamRef.current = null;
        capturingRef.current = false;
        setCapturing(false);
      }
      // The tool ended while the picture was being taken (the page changed its address): nothing is added.
      if (finished.current) return;
      conclude(file, problem);
    },
    [labels, picture, say]
  );

  const commit = React.useCallback(() => {
    const current = latest.current.draft;
    if (!current || capturingRef.current) return;
    const words_ = current.text.trim();
    const fail = (error: string) =>
      setDraft((held) => (held ? { ...held, error } : held));
    if (!words_) return fail(labels.emptyNote);
    const held = latest.current.notes;
    if (current.editing !== null) {
      const editing = current.editing;
      const next = held.map((entry, index) =>
        index === editing
          ? { ...entry, note: { ...entry.note, note: words_ } }
          : entry
      );
      // Nothing is dropped to make the notes fit: when they do not, the note stays in its box to be shortened.
      if (!fitNotes(dataOf(next), textBudget, words)) return fail(labels.noRoom);
      setNotes(next);
      setDraft(null);
      setMessage("");
      say(fillTemplate(labels.saved, editing + 1));
      restoreFocus(current.returnTo);
      return;
    }
    if (held.length >= maxNotes) {
      return fail(fillTemplate(labels.tooMany, maxNotes));
    }
    // A new note always has a place on the page; only an old note being edited can lack one.
    const live = current.live;
    if (!live) return;
    const number = held.length + 1;
    const base: PageNote = {
      v: 1,
      n: number,
      note: words_,
      kind: live.kind,
      url: pathOf(window.location.href),
      anchor: current.anchor,
      at: new Date().toISOString(),
    };
    const make = (name: string | null, file?: File): HeldNote[] => [
      ...held,
      { note: name ? { ...base, picture: name } : base, live, file },
    ];
    const conclude = (file: File | null, problem: string) => {
      let next = make(file?.name ?? null, file ?? undefined);
      let said = problem;
      // The real name is no longer than the one that was tried, so this does not happen; if it did, the note stays.
      if (file && !fitNotes(dataOf(next), textBudget, words)) {
        next = make(null);
        said = labels.pictureFailed;
      }
      setNotes(next);
      setDraft(null);
      setMessage(said);
      say(
        fillTemplate(file && next[next.length - 1]?.file ? labels.pictureAdded : labels.added, number)
      );
      restoreFocus(current.returnTo);
    };

    const offer = current.picture && pictureAllowed ? pictureOfferOf(live) : null;
    // Ticked, but none of the selection is on the screen any more (the page was scrolled): the note is kept.
    if (current.picture && pictureAllowed && !offer) {
      if (!fitNotes(dataOf(make(null)), textBudget, words)) return fail(labels.noRoom);
      conclude(null, labels.pictureFailed);
      return;
    }
    if (!offer) {
      if (!fitNotes(dataOf(make(null)), textBudget, words)) return fail(labels.noRoom);
      conclude(null, "");
      return;
    }
    if (overlapsPrivateRegion(offer.box)) return fail(labels.picturePrivate);
    // The longest name a picture can get: if the note fits with it, it fits with the real one.
    const longest = `${picture?.fileNamePrefix ?? "screenshot"}-00000000-000000.webp`;
    if (!fitNotes(dataOf(make(longest)), textBudget, words)) return fail(labels.noRoom);
    // The browser opens its picker only in answer to a click, and only before the first await: so it is called here.
    void takePicture(openScreenStream(), live, offer, conclude);
  }, [
    dataOf,
    labels,
    maxNotes,
    picture,
    pictureAllowed,
    restoreFocus,
    say,
    takePicture,
    textBudget,
    words,
  ]);

  const editNote = (index: number) => {
    const held = notes[index];
    if (!held) return;
    draftKey.current += 1;
    setMessage("");
    setDraft({
      key: draftKey.current,
      editing: index,
      anchor: held.note.anchor,
      live: held.live,
      heading: headingOf(held.note.anchor, labels),
      text: held.note.note,
      picture: false,
      error: "",
      returnTo: activeInOverlay(),
    });
  };

  const removeNote = (index: number) => {
    // The rest are numbered again, so the marks and the text agree.
    const next = notes
      .filter((_, at) => at !== index)
      .map((entry, at) => ({ ...entry, note: { ...entry.note, n: at + 1 } }));
    setNotes(next);
    if (latest.current.draft?.editing === index) setDraft(null);
    say(fillTemplate(labels.removed, index + 1));
  };

  // ----- Mode -----------------------------------------------------------------------------------------------------------

  const changeMode = (next: PageNotesMode) => {
    if (next === mode) return;
    setMode(next);
    setPointed(null);
    setDrag(null);
    setDraft(null);
    setMessage("");
    say(
      `${fillTemplate(labels.modeChanged, labels[next])} ${
        next === "element"
          ? labels.elementHelp
          : next === "text"
            ? labels.textHelp
            : labels.areaHelp
      }`
    );
  };

  const finishWithNote = () => {
    const open = latest.current.draft;
    if (open && open.text.trim() !== "") {
      setMessage(labels.finishNote);
      return;
    }
    finish(true);
  };

  // ----- The page: what a click, a drag, a selection and a key do while the tool is open ---------------------------------

  // Element and Area: the page does not hear the click, so a button does not press and a link does not follow.
  React.useEffect(() => {
    if (mode === "text") return undefined;
    let frame = 0;

    const stopEvent = (event: Event) => {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
    };

    const onPointerDown = (event: PointerEvent) => {
      if (isOverlayEvent(event)) return;
      stopEvent(event);
      if (latest.current.mode !== "area") return;
      if (event.button !== 0 || !event.isPrimary) return;
      dragPointer.current = event.pointerId;
      try {
        document.documentElement.setPointerCapture(event.pointerId);
      } catch {
        // A pointer that cannot be captured still draws inside the window.
      }
      const point = { x: event.clientX, y: event.clientY };
      setDrag({ start: point, end: point });
    };

    const onPointerMove = (event: PointerEvent) => {
      if (dragPointer.current === event.pointerId) {
        setDrag((held) =>
          held ? { ...held, end: { x: event.clientX, y: event.clientY } } : held
        );
        return;
      }
      if (latest.current.mode !== "element") return;
      if (isOverlayEvent(event)) {
        pointerAt.current = null;
        setPointed(null);
        return;
      }
      pointerAt.current = { x: event.clientX, y: event.clientY };
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const at = pointerAt.current;
        setPointed(at ? pickableAt(at.x, at.y) : null);
      });
    };

    const endDrag = (event: PointerEvent, keep: boolean) => {
      if (dragPointer.current !== event.pointerId) return false;
      dragPointer.current = null;
      try {
        document.documentElement.releasePointerCapture(event.pointerId);
      } catch {
        // Nothing was captured.
      }
      const held = latest.current.drag;
      setDrag(null);
      if (!keep || !held) return true;
      const box = clampBox(
        boxFromPoints(held.start, { x: event.clientX, y: event.clientY }),
        viewportSize()
      );
      if (isArea(box)) startArea(box);
      return true;
    };

    const onPointerUp = (event: PointerEvent) => {
      if (isOverlayEvent(event)) return;
      stopEvent(event);
      endDrag(event, true);
    };

    const onPointerCancel = (event: PointerEvent) => {
      endDrag(event, false);
    };

    const onClick = (event: MouseEvent) => {
      if (isOverlayEvent(event)) return;
      stopEvent(event);
      if (latest.current.mode !== "element") return;
      // A click made by the keyboard (Enter on a control of the page) has no place: it is about the control.
      const element =
        event.detail === 0
          ? eventElement(event)
          : pickableAt(event.clientX, event.clientY);
      if (element && !isInOverlay(element)) {
        startDraft({ kind: "element", element });
      }
    };

    const onBlocked = (event: Event) => {
      if (isOverlayEvent(event)) return;
      stopEvent(event);
    };

    const capture = { capture: true } as const;
    window.addEventListener("pointerdown", onPointerDown, capture);
    window.addEventListener("pointermove", onPointerMove, capture);
    window.addEventListener("pointerup", onPointerUp, capture);
    window.addEventListener("pointercancel", onPointerCancel, capture);
    window.addEventListener("click", onClick, capture);
    for (const name of BLOCKED_EVENTS) {
      window.addEventListener(name, onBlocked, capture);
    }
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointerdown", onPointerDown, capture);
      window.removeEventListener("pointermove", onPointerMove, capture);
      window.removeEventListener("pointerup", onPointerUp, capture);
      window.removeEventListener("pointercancel", onPointerCancel, capture);
      window.removeEventListener("click", onClick, capture);
      for (const name of BLOCKED_EVENTS) {
        window.removeEventListener(name, onBlocked, capture);
      }
      dragPointer.current = null;
    };
  }, [mode, startArea, startDraft]);

  // Text: the page stays live so text can be selected, but a link is not followed. The selection is kept as a copy.
  React.useEffect(() => {
    if (mode !== "text") return undefined;
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setSelection(selectionCopy()));
    };
    const onClick = (event: MouseEvent) => {
      if (isOverlayEvent(event)) return;
      const link = eventElement(event)?.closest("a[href], area[href]");
      if (!link) return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
    };
    document.addEventListener("selectionchange", update);
    window.addEventListener("click", onClick, true);
    update();
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("selectionchange", update);
      window.removeEventListener("click", onClick, true);
      setSelection(null);
    };
  }, [mode]);

  // Escape: ends a drag, then closes the note box, then finishes. It works wherever focus is.
  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing) return;
      event.preventDefault();
      event.stopPropagation();
      // While the picture is being taken the overlay is out of sight: Escape in the browser's own picker is not ours.
      if (capturingRef.current) return;
      const held = latest.current;
      if (held.drag) {
        dragPointer.current = null;
        setDrag(null);
      } else if (held.draft) {
        closeDraft();
      } else {
        finishWithNote();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
    // finishWithNote only reads the latest state and the labels.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closeDraft]);

  // Marks follow the page: on scroll (in any scroller), on resize, and when the layout moves by itself.
  React.useEffect(() => {
    let frame = 0;
    const bump = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setTick((value) => value + 1));
    };
    document.addEventListener("scroll", bump, { capture: true, passive: true });
    window.addEventListener("resize", bump);
    const observer =
      typeof ResizeObserver === "function" ? new ResizeObserver(bump) : null;
    observer?.observe(document.documentElement);
    // A page that changes its own address ends the tool, and keeps what was saved.
    const timer = window.setInterval(() => {
      if (window.location.pathname !== startPath.current) {
        setDraft(null);
        finish(true);
        return;
      }
      bump();
    }, 400);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("scroll", bump, { capture: true });
      window.removeEventListener("resize", bump);
      observer?.disconnect();
      window.clearInterval(timer);
    };
  }, [finish]);

  // A picture that was being taken when the overlay went away: the share stops and the block comes out of the page.
  React.useEffect(
    () => () => {
      holderRef.current?.remove();
      holderRef.current = null;
      if (streamRef.current) stopStream(streamRef.current);
      streamRef.current = null;
    },
    []
  );

  // Focus goes to the bar when it appears: the panel that had it is gone.
  React.useEffect(() => {
    barRef.current
      ?.querySelector<HTMLElement>('[role="radio"][data-state="on"]')
      ?.focus({ preventScroll: true });
    say(`${labels.bar}. ${labels.elementHelp}`);
    // Once, when it appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ----- The keyboard picker --------------------------------------------------------------------------------------------

  const moveTo = (element: Element, list?: Element[]) => {
    setPointed(element);
    element.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    const at = list ? list.indexOf(element) : -1;
    const label = labelOfElement(element);
    say(
      at >= 0 && list
        ? fillTemplate(labels.position, label, at + 1, list.length)
        : label
    );
  };

  const onPickerKeyDown = (event: React.KeyboardEvent) => {
    const key = event.key;
    if (
      !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Enter", " "].includes(
        key
      )
    ) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (key === "Enter" || key === " ") {
      if (pointed) startDraft({ kind: "element", element: pointed });
      return;
    }
    if (key === "ArrowLeft" || key === "ArrowRight") {
      const list = focusablesOf();
      const next = pointed
        ? stepIn(list, pointed, key === "ArrowRight" ? 1 : -1)
        : firstInView(list, viewportSize());
      if (next) moveTo(next, list);
      else say(labels.noMore);
      return;
    }
    if (!pointed) {
      const first = firstInView(focusablesOf(), viewportSize());
      if (first) moveTo(first);
      return;
    }
    if (key === "ArrowUp") {
      const parent = parentPick(pointed);
      if (parent) moveTo(parent);
      else say(labels.noParent);
    } else {
      const child = childPick(pointed, pointerAt.current ?? undefined);
      if (child) moveTo(child);
      else say(labels.noChild);
    }
  };

  const onPickerFocus = () => {
    if (pointed && pointed.isConnected) return;
    const first = firstInView(focusablesOf(), viewportSize());
    if (first) moveTo(first);
  };

  // ----- Drawing ------------------------------------------------------------------------------------------------------------

  const draftRect = draft?.live ? windowRectOf(draft.live) : null;
  const pointedRect = pointed && pointed.isConnected ? pointed.getBoundingClientRect() : null;
  const dragBox = drag ? boxFromPoints(drag.start, drag.end) : null;
  const help =
    mode === "element"
      ? labels.elementHelp
      : mode === "text"
        ? labels.textHelp
        : labels.areaHelp;
  const countLabel = fillTemplate(labels.notes, notes.length);

  return (
    <div
      data-page-notes-overlay=""
      data-slot="page-notes-overlay"
      className={cn(
        "pointer-events-none fixed inset-0 z-[2147483000] text-sm",
        // Out of sight while the picture is taken, so it shows the page and not the tool.
        capturing && "invisible"
      )}
    >
      {mode !== "text" ? <style>{CURSOR_CSS}</style> : null}

      {/* Marks: one for each note that has a place on the page. They are for the eyes; the list is the text of them. */}
      <div aria-hidden className="absolute inset-0">
        {notes.map((held) => {
          const rect = held.live ? windowRectOf(held.live) : null;
          if (!held.live || !rect) return null;
          return (
            <Mark
              key={held.note.at + held.note.n}
              number={held.note.n}
              rect={rect}
              rects={textRectsOf(held.live)}
              kind={held.note.kind}
            />
          );
        })}
        {draft && draftRect ? (
          <Frame
            rect={draftRect}
            rects={draft.live ? textRectsOf(draft.live) : []}
            tone="draft"
          />
        ) : null}
        {mode === "element" && pointed && pointedRect && !draft ? (
          <Frame
            rect={pointedRect}
            tone="hover"
            label={labelOfElement(pointed)}
          />
        ) : null}
        {dragBox ? (
          <Frame
            rect={{
              left: dragBox.x,
              top: dragBox.y,
              width: dragBox.w,
              height: dragBox.h,
            }}
            tone="draft"
          />
        ) : null}
      </div>

      <div className="absolute inset-x-0 top-3 flex flex-col items-center gap-2 px-3">
        <div
          ref={barRef}
          className="bg-popover text-popover-foreground pointer-events-auto flex max-w-full flex-col gap-2 rounded-xl border p-2 shadow-lg"
        >
          <Toolbar.Root
            aria-label={labels.bar}
            className="flex flex-wrap items-center gap-1"
          >
            <Toolbar.ToggleGroup
              type="single"
              value={mode}
              // A click on the one that is on would clear the group: a mode is always chosen.
              onValueChange={(value) => {
                if (value) changeMode(value as PageNotesMode);
              }}
              aria-label={labels.modes}
              className="flex items-center gap-1"
            >
              <ModeItem value="element" label={labels.element}>
                <MousePointerClickIcon aria-hidden />
              </ModeItem>
              <ModeItem value="text" label={labels.text}>
                <TextSelectIcon aria-hidden />
              </ModeItem>
              <ModeItem value="area" label={labels.area}>
                <BoxSelectIcon aria-hidden />
              </ModeItem>
            </Toolbar.ToggleGroup>
            <Toolbar.Separator className="bg-border mx-1 h-5 w-px" />
            {mode === "text" ? (
              <>
                <Toolbar.Button
                  type="button"
                  // The selection must survive the press.
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => selection && startDraft({ kind: "text", range: selection })}
                  disabled={!selection || draft !== null}
                  className={buttonVariants({ variant: "secondary", size: "sm" })}
                >
                  {labels.noteOnSelection}
                </Toolbar.Button>
                <Toolbar.Separator className="bg-border mx-1 h-5 w-px" />
              </>
            ) : null}
            <Toolbar.Button
              type="button"
              aria-expanded={listOpen}
              aria-controls={listId}
              onClick={() => setListOpen((open) => !open)}
              className={buttonVariants({ variant: "ghost", size: "sm" })}
            >
              <ListIcon aria-hidden />
              {countLabel}
            </Toolbar.Button>
            <Toolbar.Button
              type="button"
              onClick={() => finish(false)}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <XIcon aria-hidden />
              {labels.cancel}
            </Toolbar.Button>
            <Toolbar.Button
              type="button"
              onClick={finishWithNote}
              className={buttonVariants({ variant: "default", size: "sm" })}
            >
              <CheckIcon aria-hidden />
              {labels.done}
            </Toolbar.Button>
          </Toolbar.Root>

          <div className="flex flex-wrap items-center gap-2">
            {mode === "element" ? (
              <div
                ref={pickerRef}
                role="application"
                tabIndex={0}
                aria-roledescription={labels.pickerRole}
                aria-label={labels.pickerName}
                aria-describedby={`${helpId}-picker`}
                onKeyDown={onPickerKeyDown}
                onFocus={onPickerFocus}
                className="border-input focus-visible:ring-ring/50 focus-visible:border-ring inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium outline-none focus-visible:ring-[3px]"
              >
                <MousePointerClickIcon aria-hidden className="size-3.5" />
                {labels.picker}
              </div>
            ) : null}
            <p id={helpId} className="text-muted-foreground text-xs">
              {help}
            </p>
            <span id={`${helpId}-picker`} className="sr-only">
              {labels.pickerHelp}
            </span>
          </div>

          {message ? (
            <p role="alert" className="text-destructive text-xs">
              {message}
            </p>
          ) : null}

          {listOpen ? (
            <section
              id={listId}
              aria-label={labels.notesList}
              className="border-t pt-2"
            >
              {notes.length === 0 ? (
                <p className="text-muted-foreground text-xs">{labels.noNotes}</p>
              ) : (
                <ol className="flex max-h-56 flex-col gap-1 overflow-y-auto">
                  {notes.map((held, index) => {
                    const rect = held.live ? windowRectOf(held.live) : null;
                    const state = !held.live
                      ? labels.noMark
                      : rect
                        ? ""
                        : labels.gone;
                    return (
                      <li
                        key={held.note.at + held.note.n}
                        className="flex items-start gap-2 text-xs"
                      >
                        <span className="bg-primary text-primary-foreground mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-medium">
                          {index + 1}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block break-words">{held.note.note}</span>
                          <span className="text-muted-foreground block truncate">
                            {headingOf(held.note.anchor, labels)}
                            {state ? ` · ${state}` : ""}
                          </span>
                        </span>
                        <button
                          type="button"
                          aria-label={fillTemplate(labels.edit, index + 1)}
                          onClick={() => editNote(index)}
                          className={buttonVariants({ variant: "ghost", size: "icon-xs" })}
                        >
                          <PencilIcon aria-hidden className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={fillTemplate(labels.remove, index + 1)}
                          onClick={() => removeNote(index)}
                          className={buttonVariants({ variant: "ghost", size: "icon-xs" })}
                        >
                          <Trash2Icon aria-hidden className="size-3.5" />
                        </button>
                      </li>
                    );
                  })}
                </ol>
              )}
            </section>
          ) : null}
        </div>
      </div>

      {mode === "text" && selection && !draft ? (
        <SelectionButton
          range={selection}
          label={labels.addNoteHere}
          onPress={() => startDraft({ kind: "text", range: selection })}
        />
      ) : null}

      {draft ? (
        <NoteBox
          key={draft.key}
          draft={draft}
          labels={labels}
          rect={draftRect}
          noteMaxLength={noteMaxLength}
          canRetarget={draft.editing === null && draft.live?.kind === "element"}
          pictureOffer={
            draft.editing === null && pictureAllowed
              ? pictureOfferOf(draft.live)
              : null
          }
          onPicture={(checked) =>
            setDraft((held) => (held ? { ...held, picture: checked, error: "" } : held))
          }
          onChange={(text) =>
            setDraft((held) => (held ? { ...held, text, error: "" } : held))
          }
          onParent={() => {
            const current = draft.live?.kind === "element" ? draft.live.element : null;
            const next = current ? parentPick(current) : null;
            if (next) retarget(next);
            else say(labels.noParent);
          }}
          onChild={() => {
            const current = draft.live?.kind === "element" ? draft.live.element : null;
            const next = current ? childPick(current) : null;
            if (next) retarget(next);
            else say(labels.noChild);
          }}
          onCommit={commit}
          onCancel={closeDraft}
        />
      ) : null}

      <div role="status" aria-live="polite" className="sr-only">
        {announcement}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Pieces
// ---------------------------------------------------------------------------------------------------------------------

function ModeItem({
  value,
  label,
  children,
}: {
  value: PageNotesMode;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <Toolbar.ToggleItem
      value={value}
      className={cn(
        buttonVariants({ variant: "ghost", size: "sm" }),
        "data-[state=on]:bg-accent data-[state=on]:text-accent-foreground"
      )}
    >
      {children}
      {label}
    </Toolbar.ToggleItem>
  );
}

function Frame({
  rect,
  rects,
  tone,
  label,
}: {
  rect: Rect;
  rects?: Rect[];
  tone: "hover" | "draft";
  label?: string;
}) {
  const size = viewportSize();
  return (
    <>
      {rects && rects.length > 0 ? (
        rects.map((part, index) => (
          <div
            key={index}
            className="bg-primary/20 absolute rounded-sm"
            style={{
              left: part.left,
              top: part.top,
              width: part.width,
              height: part.height,
            }}
          />
        ))
      ) : (
        <div
          className={cn(
            "absolute rounded-sm border-2",
            tone === "hover"
              ? "border-primary/70 bg-primary/5 border-dashed"
              : "border-primary bg-primary/10"
          )}
          style={{
            left: rect.left,
            top: rect.top,
            width: rect.width,
            height: rect.height,
          }}
        />
      )}
      {label ? (
        <div
          className="bg-primary text-primary-foreground absolute max-w-80 truncate rounded-sm px-1.5 py-0.5 text-[11px] font-medium"
          style={{
            left: Math.max(4, Math.min(rect.left, size.w - 200)),
            top:
              rect.top > 24
                ? rect.top - 22
                : Math.min(rect.top + rect.height + 4, size.h - 24),
          }}
        >
          {label}
        </div>
      ) : null}
    </>
  );
}

function Mark({
  number,
  rect,
  rects,
  kind,
}: {
  number: number;
  rect: Rect;
  rects: Rect[];
  kind: PageNote["kind"];
}) {
  return (
    <>
      {kind === "text" ? (
        rects.map((part, index) => (
          <div
            key={index}
            className="bg-primary/15 absolute rounded-sm"
            style={{
              left: part.left,
              top: part.top,
              width: part.width,
              height: part.height,
            }}
          />
        ))
      ) : (
        <div
          className="border-primary/70 absolute rounded-sm border"
          style={{
            left: rect.left,
            top: rect.top,
            width: rect.width,
            height: rect.height,
          }}
        />
      )}
      <div
        className="bg-primary text-primary-foreground absolute inline-flex size-5 items-center justify-center rounded-full text-[11px] font-medium shadow"
        style={{ left: rect.left - 10, top: rect.top - 10 }}
      >
        {number}
      </div>
    </>
  );
}

function SelectionButton({
  range,
  label,
  onPress,
}: {
  range: Range;
  label: string;
  onPress: () => void;
}) {
  const rect = unionRect(rangeRects(range));
  if (!rect) return null;
  const size = viewportSize();
  return (
    // For the pointer only: the bar has the same button for the keyboard and for assistive technology.
    <button
      type="button"
      aria-hidden
      tabIndex={-1}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onPress}
      className={cn(
        buttonVariants({ variant: "default", size: "sm" }),
        "pointer-events-auto absolute shadow-lg"
      )}
      style={{
        left: Math.max(8, Math.min(rect.left, size.w - 120)),
        top: Math.min(rect.top + rect.height + 6, size.h - 40),
      }}
    >
      {label}
    </button>
  );
}

function NoteBox({
  draft,
  labels,
  rect,
  noteMaxLength,
  canRetarget,
  pictureOffer,
  onPicture,
  onChange,
  onParent,
  onChild,
  onCommit,
  onCancel,
}: {
  draft: Draft;
  labels: PageNotesOverlayLabels;
  rect: Rect | null;
  noteMaxLength: number;
  canRetarget: boolean;
  /** Set where a picture of the selection can be offered: the tick is shown. */
  pictureOffer: PictureOffer | null;
  onPicture: (checked: boolean) => void;
  onChange: (text: string) => void;
  onParent: () => void;
  onChild: () => void;
  onCommit: () => void;
  onCancel: () => void;
}) {
  const boxRef = React.useRef<HTMLDivElement>(null);
  const areaRef = React.useRef<HTMLTextAreaElement>(null);
  const height = React.useRef(260);
  const [, redraw] = React.useReducer((value: number) => value + 1, 0);
  const titleId = React.useId();
  const errorId = React.useId();

  React.useEffect(() => {
    areaRef.current?.focus({ preventScroll: true });
  }, []);
  React.useLayoutEffect(() => {
    const measured = boxRef.current?.offsetHeight ?? 0;
    if (measured > 0 && Math.abs(measured - height.current) > 1) {
      height.current = measured;
      redraw();
    }
  });

  const size = viewportSize();
  const narrow = size.w < NARROW;
  const place = narrow
    ? null
    : placeNear(
        rect ?? { left: size.w / 2 - BOX_WIDTH / 2, top: size.h / 3, width: BOX_WIDTH, height: 0 },
        { w: BOX_WIDTH, h: height.current },
        size
      );

  return (
    <div
      ref={boxRef}
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
      className={cn(
        "bg-popover text-popover-foreground pointer-events-auto absolute flex flex-col gap-2 rounded-xl border p-3 shadow-lg",
        narrow ? "inset-x-2 bottom-2" : ""
      )}
      style={
        place ? { left: place.left, top: place.top, width: BOX_WIDTH } : undefined
      }
    >
      <p id={titleId} className="text-sm font-medium break-words">
        {fillTemplate(labels.noteOn, draft.heading)}
      </p>
      {canRetarget ? (
        <div className="flex gap-1">
          <button
            type="button"
            onClick={onParent}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <ArrowUpIcon aria-hidden />
            {labels.parent}
          </button>
          <button
            type="button"
            onClick={onChild}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <ArrowDownIcon aria-hidden />
            {labels.child}
          </button>
        </div>
      ) : null}
      <label className="flex flex-col gap-1 text-xs">
        <span className="font-medium">{labels.noteLabel}</span>
        <Textarea
          ref={areaRef}
          value={draft.text}
          maxLength={noteMaxLength}
          rows={3}
          aria-invalid={draft.error ? true : undefined}
          aria-describedby={draft.error ? errorId : undefined}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              (event.ctrlKey || event.metaKey) &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault();
              onCommit();
            }
          }}
        />
        <span className="text-muted-foreground self-end tabular-nums">
          {fillTemplate(labels.counter, draft.text.length, noteMaxLength)}
        </span>
      </label>
      {pictureOffer ? (
        <label className="flex items-start gap-2 text-xs">
          <Checkbox
            checked={draft.picture}
            onCheckedChange={(checked) => onPicture(checked === true)}
            className="mt-0.5"
          />
          <span className="flex flex-col gap-0.5">
            <span className="font-medium">{labels.addPicture}</span>
            {pictureOffer.clipped ? (
              <span className="text-muted-foreground">{labels.pictureClipped}</span>
            ) : null}
          </span>
        </label>
      ) : null}
      {draft.error ? (
        <p id={errorId} role="alert" className="text-destructive text-xs">
          {draft.error}
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          {labels.cancelNote}
        </button>
        <button
          type="button"
          onClick={onCommit}
          className={buttonVariants({ variant: "default", size: "sm" })}
        >
          {draft.editing !== null ? labels.saveNote : labels.addNote}
        </button>
      </div>
    </div>
  );
}
