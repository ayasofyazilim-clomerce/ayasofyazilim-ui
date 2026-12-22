"use client";

import { ChevronLeftIcon, ChevronRightIcon, XIcon } from "lucide-react";
import * as React from "react";

import { buttonVariants } from "@ayasofyazilim-clomerce/ui/components/button";
import {
  PageNotesMark,
  isMadeHere,
  liveOfNote,
  textRectsOf,
  visibleRectOf,
  windowRectOf,
  type LiveRect,
  type LiveTarget,
} from "@ayasofyazilim-clomerce/ui/custom/page-notes-marks";
import { fillTemplate } from "@ayasofyazilim-clomerce/ui/lib/fill-template";
import {
  scrollContainerOf,
  type DescribeOptions,
} from "@ayasofyazilim-clomerce/ui/lib/page-anchors";
import {
  NOTE_MAX_LENGTH,
  isPageNotesData,
  type PageNote,
} from "@ayasofyazilim-clomerce/ui/lib/page-notes";
import { isInOverlay } from "@ayasofyazilim-clomerce/ui/lib/page-picker";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";

/** The most notes the replay steps through; an item with more is not shown. */
export const MAX_REPLAY_NOTES = 50;

/** How long a note is looked for while the page is still loading, in milliseconds. */
export const DEFAULT_REPLAY_SEARCH_MS = 10_000;

/** The least time between two rounds of looking for notes again, so a busy page is not searched at every change. */
const PASS_GAP = 500;
/** How far the marks and the bar are checked against the page, in milliseconds. */
const WATCH_EVERY = 400;
/** A look for a note is followed by a pause of this many times what it cost, so searching a big page takes about a third of the time. */
const PAUSE_FACTOR = 2;
/** Where the pause after a look is not worth a timer: the next look waits for the next animation frame instead. */
const FRAME_MS = 16;
/** Once `searchFor` has run out, the shown note is looked for again after this long, then after twice that, up to the most. */
const RETRY_FIRST = 1_000;
const RETRY_MOST = 8_000;
/** The bar's distance from the edge of the window. */
const EDGE = 12;
/** What the bar is taken to be tall when it cannot be measured. */
const BAR_HEIGHT = 96;
/** The words of the path of another page are cut at this length. */
const PATH_SHOWN = 200;
/** How far from the edge of the window a note is brought when the page scrolls to it. */
const MARGIN = 80;

/** Every text of the replay. `{0}` and `{1}` are filled where a comment says so. */
export interface PageNotesReplayLabels {
  /** The bar's name, read by screen readers. */
  bar: string;
  /** The note being shown; `{0}` is its number and `{1}` how many notes there are. */
  position: string;
  previous: string;
  next: string;
  close: string;
  /** While the page is still being looked through for the note. */
  searching: string;
  /** For a note that is not on the page now. It points at the page map the item shows. */
  missing: string;
  /** For a note that was made on another page; `{0}` is that page's path. */
  elsewhere: string;
  /**
   * What a screen reader's announcement puts after a part of it (the position, the state, the sender's words) that does
   * not end as a sentence does, such as `。`; an empty text puts nothing.
   */
  sentenceEnd: string;
}

export const DEFAULT_PAGE_NOTES_REPLAY_LABELS: PageNotesReplayLabels = {
  bar: "Notes on the page",
  position: "Note {0} of {1}",
  previous: "Previous note",
  next: "Next note",
  close: "Close",
  searching: "Looking for it on the page…",
  missing: "This is not on the page now. The page map in the item shows where it was.",
  elsewhere: "Made on another page ({0}), so it is not shown here.",
  sentenceEnd: ".",
};

export type PageNotesReplayLabelOverrides = Partial<PageNotesReplayLabels>;

export interface PageNotesReplayProps {
  /**
   * The notes to step through, in the order to show them: what `replayableNotes` answers. At most `MAX_REPLAY_NOTES` are
   * used.
   */
  notes: PageNote[];
  /**
   * The number of the note to start at, as a card shows it (the note's `n`). The first one when it is not one of them. The
   * notes' own numbers are used only when they are exactly 1 to the number of notes, each once; otherwise the notes are
   * numbered 1, 2, 3 … in the order given.
   */
  start?: number;
  /** The attribute the app puts test ids in. Default `data-testid`. */
  testIdAttribute?: string;
  labels?: PageNotesReplayLabelOverrides;
  /** How long to keep looking for a note that is not there yet, in milliseconds. Default 10000. */
  searchFor?: number;
  /** Closes the replay when it is aborted. */
  signal?: AbortSignal;
  /** Called once, when the person closes the replay, the page changes its address, or `signal` is aborted. */
  onClose: () => void;
}

/**
 * What the replay shows of an item's notes, or `null` when there is nothing to show: the data is not notes, there are none,
 * there are more than `MAX_REPLAY_NOTES`, or none was made on the page that is open. Check it before mounting the replay.
 */
export function replayableNotes(data: unknown): PageNote[] | null {
  if (typeof window === "undefined" || !isPageNotesData(data)) return null;
  const { notes } = data;
  if (notes.length === 0 || notes.length > MAX_REPLAY_NOTES) return null;
  return notes.some((note) => isMadeHere(note)) ? notes : null;
}

interface Entry {
  note: PageNote;
  /** What the card and the mark say. */
  number: number;
  /** The sender's words, cut to the length a note may have. */
  words: string;
  /** Made on the page that is open now. */
  here: boolean;
  /** Where it is on the page now. */
  live: LiveTarget | null;
  /** Since when it has been looked for without being found (milliseconds since the epoch). */
  since: number;
  /** The words of a piece of text when it was found: a mark on words that have changed is not the note's. */
  quote: string | null;
  /** Since when it has been found but not shown by the page (hidden, or scrolled out of its list); `null` while it is shown. */
  unseen: number | null;
  /** When it was last looked for (milliseconds since the epoch; 0 for never), and how long to wait before the next look once `searchFor` is over. */
  lastTry: number;
  retry: number;
  /** It has been looked for at least once. A note is never called missing before that, however late the first look is. */
  tried: boolean;
  /** The bar has just stepped to it and the look for it has not been made yet: it is not missing until that is done. */
  pending: boolean;
}

type Status = "found" | "searching" | "missing" | "elsewhere";

/** The notes' own numbers when they are exactly 1 to N, each once (what the cards show), else 1, 2, 3 in the order given. */
function numbered(notes: PageNote[]): { note: PageNote; number: number }[] {
  const own = notes.map((note) => note.n);
  const usable =
    own.every((n) => Number.isInteger(n) && n >= 1 && n <= own.length) &&
    new Set(own).size === own.length;
  const list = notes.map((note, index) => ({
    note,
    number: usable ? note.n : index + 1,
  }));
  return usable ? list.sort((a, b) => a.number - b.number) : list;
}

function isAttached(live: LiveTarget): boolean {
  if (live.kind === "element") return live.element.isConnected;
  // A range whose text was taken out of the page closes up where it was.
  if (live.kind === "text") {
    return live.range.startContainer.isConnected && !live.range.collapsed;
  }
  return live.scroller === null || live.scroller.isConnected;
}

/** A piece of text whose words are no longer the ones that were found. */
function wordsChanged(entry: Entry): boolean {
  return entry.live?.kind === "text" && entry.live.range.toString() !== entry.quote;
}

function statusOf(entry: Entry, searchFor: number): Status {
  if (!entry.here) return "elsewhere";
  if (entry.live) {
    if (visibleRectOf(entry.live)) {
      entry.unseen = null;
      return "found";
    }
    // Found, but the page does not show it (a collapsed section, a list that has scrolled past it, a tab that is not open):
    // given the time to be shown, as a scroll or a late render takes some, and then said not to be there.
    entry.unseen ??= Date.now();
    return Date.now() - entry.unseen < searchFor ? "searching" : "missing";
  }
  return entry.pending || !entry.tried || Date.now() - entry.since < searchFor
    ? "searching"
    : "missing";
}

/** How far to scroll the window, or its scroller, to bring what is in `rect` to the middle of it. */
function centringDelta(rect: LiveRect, scroller: Element | null): number {
  const view = scroller
    ? scroller.getBoundingClientRect()
    : { top: 0, height: window.innerHeight };
  const gap = Math.max(MARGIN, (view.height - rect.height) / 2);
  return rect.top - view.top - gap;
}

/** Whether only a script can scroll what has this overflow. */
const isHeld = (overflow: string) => overflow === "hidden" || overflow === "clip";

/** The axes the page has taken the window's scroll away on, as it does behind a dialog. */
function heldWindow(): { x: boolean; y: boolean } {
  const root = window.getComputedStyle(document.documentElement);
  const body = window.getComputedStyle(document.body);
  // The window takes the overflow of `html`, or of `body` when `html` has none.
  const none = (value: string) => value === "" || value === "visible";
  const from = none(root.overflowX) && none(root.overflowY) ? body : root;
  return { x: isHeld(from.overflowX), y: isHeld(from.overflowY) };
}

/** Something around the target that scrolls, where it was, and the axes on which it must stay there. */
interface Held {
  box: Element;
  left: number;
  top: number;
  x: boolean;
  y: boolean;
}

/** What is around an element and has more in it than it shows, as the page is drawn (through slots), and the window. */
function boxesAround(element: Element): Held[] {
  const root = document.scrollingElement ?? document.documentElement;
  const held = (box: Element, axes: { x: boolean; y: boolean }): Held => ({
    box,
    left: box.scrollLeft,
    top: box.scrollTop,
    ...axes,
  });
  const boxes: Held[] = [];
  const above = (node: Element): Element | null => {
    if (node.assignedSlot) return node.assignedSlot;
    const parent = node.parentNode;
    return parent instanceof ShadowRoot ? parent.host : node.parentElement;
  };
  for (let node = above(element); node; node = above(node)) {
    if (node === root || node === document.documentElement) continue;
    if (node.scrollHeight <= node.clientHeight && node.scrollWidth <= node.clientWidth) continue;
    const style = window.getComputedStyle(node);
    boxes.push(held(node, { x: isHeld(style.overflowX), y: isHeld(style.overflowY) }));
  }
  boxes.push(held(root, heldWindow()));
  return boxes;
}

/**
 * Makes a box that hides its overflow one that does not scroll at all, for the browser to pass over: `clip` cuts the same
 * and is no scroller. What `hidden` also does to the layout is kept: it holds floats and margins in, and lets a flex or grid
 * item be smaller than what is in it. Returns the function that puts the box's own inline style back.
 */
function clipBox(box: HTMLElement | SVGElement): () => void {
  const { style } = box;
  const computed = window.getComputedStyle(box);
  const wanted: [string, string][] = [
    ["overflow-x", "clip"],
    ["overflow-y", "clip"],
  ];
  if (computed.display === "block") wanted.push(["display", "flow-root"]);
  if (computed.minWidth === "auto") wanted.push(["min-width", "0px"]);
  if (computed.minHeight === "auto") wanted.push(["min-height", "0px"]);
  const hadStyle = box.hasAttribute("style");
  const before = wanted.map(
    ([name]) => [name, style.getPropertyValue(name), style.getPropertyPriority(name)] as const
  );
  for (const [name, value] of wanted) style.setProperty(name, value, "important");
  return () => {
    for (const [name, value, priority] of before) {
      if (value) style.setProperty(name, value, priority);
      else style.removeProperty(name);
    }
    if (!hadStyle) box.removeAttribute("style");
  };
}

/**
 * The browser's own `scrollIntoView`, without what it does to a box with `overflow: hidden` or a page whose scroll is taken
 * away: it scrolls those too, which shifts the page's layout, and the person cannot move it back. Such a box is no scroller
 * during the call (see `clipBox`), so the ones around it are scrolled for where the target really is. The call is instant:
 * where each scroller ends is read, all are put back, and each then goes there with `behavior`, except on an axis that is
 * held. Nothing is painted in between.
 */
function scrollIntoViewByHand(
  element: Element,
  { behavior, ...where }: ScrollIntoViewOptions
) {
  const boxes = boxesAround(element);
  const undo: (() => void)[] = [];
  try {
    for (const { box, left, top, x, y } of boxes) {
      const styled = box instanceof HTMLElement || box instanceof SVGElement;
      // One that a script has scrolled would lose its place as `clip`, and show the target elsewhere: it is only put back.
      if (x && y && left === 0 && top === 0 && styled && box !== document.scrollingElement) {
        undo.push(clipBox(box));
      }
    }
    element.scrollIntoView?.({ ...where, behavior: "instant" });
  } finally {
    for (const put of undo) put();
  }
  const putBack = ({ box, left, top }: Pick<Held, "box" | "left" | "top">) => {
    if (box.scrollLeft !== left || box.scrollTop !== top) {
      box.scrollTo?.({ left, top, behavior: "instant" });
    }
  };
  for (const { box, left, top, x, y } of boxes) {
    putBack({ box, left: x ? left : box.scrollLeft, top: y ? top : box.scrollTop });
  }
  const ends = boxes.map(({ box }) => ({ box, left: box.scrollLeft, top: box.scrollTop }));
  // The outermost box that hides its overflow, the window aside.
  const hides = boxes.slice(0, -1).filter(({ x, y }) => x && y).pop();
  const outOfSight = hides && !visibleRectOf({ kind: "element", element });
  boxes.forEach(putBack);
  if (outOfSight) {
    // No scroll by hand shows the target: the page goes to the box that hides it, not to where it would be.
    scrollIntoViewByHand(hides.box, { block: "nearest", inline: "nearest", behavior });
    return;
  }
  boxes.forEach(({ box, left, top }, at) => {
    const end = ends[at];
    if (!end || (end.left === left && end.top === top)) return;
    box.scrollTo?.({ left: end.left, top: end.top, behavior });
  });
}

/** Brings the target into view, moving every scroller around it that the person can scroll, and the window. */
function bringIntoView(live: LiveTarget) {
  const reduced =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const behavior: ScrollBehavior = reduced ? "instant" : "smooth";
  if (live.kind === "element") {
    scrollIntoViewByHand(live.element, { block: "center", inline: "nearest", behavior });
    return;
  }
  const rect = windowRectOf(live);
  if (!rect) return;
  let scroller: Element | null;
  if (live.kind === "text") {
    const node = live.range.startContainer;
    const element = node instanceof Element ? node : node.parentElement;
    scroller = element ? scrollContainerOf(element, { includeSelf: true }) : null;
  } else {
    scroller = live.scroller;
  }
  // Measured before either scroll starts: how far the target is from the middle of its scroller does not change when the
  // window scrolls, so it is right whether the scrolls are smooth or at once.
  const by = centringDelta(rect, scroller);
  // The scroller itself first, when it is not in view.
  if (scroller) {
    scrollIntoViewByHand(scroller, { block: "nearest", inline: "nearest", behavior });
  }
  if (Math.abs(by) < 1) return;
  if (!scroller) {
    if (!heldWindow().y) window.scrollBy?.({ top: by, behavior });
  } else if (!isHeld(window.getComputedStyle(scroller).overflowY)) {
    scroller.scrollBy?.({ top: by, behavior });
  }
}

/**
 * A bar and numbered marks over the live page, to read an item's notes where they were made. Read only: the page stays
 * as it is and keeps its clicks. The bar says which note it is on ("Note 3 of 5"), shows the sender's words for it, and
 * steps to the next or the previous; Escape or Close ends it.
 *
 * Every note is looked for again with `findAnchor` as the page loads (for `searchFor` milliseconds), and again when what
 * was found leaves the page. A note that is not found says so: the stored box is never drawn in its place. A note that
 * was made on another page says that, and has no mark.
 *
 * It is not modal. Mount it with `mountOverlay(…, { shield: true })` (see `showPageNotes`). The words of the notes are
 * written as text, never as HTML.
 */
export function PageNotesReplay({
  notes,
  start,
  testIdAttribute,
  labels: labelOverrides,
  searchFor = DEFAULT_REPLAY_SEARCH_MS,
  signal,
  onClose,
}: PageNotesReplayProps) {
  const labels = React.useMemo(
    () => ({ ...DEFAULT_PAGE_NOTES_REPLAY_LABELS, ...labelOverrides }),
    [labelOverrides]
  );
  const describeOptions = React.useMemo<DescribeOptions>(
    () => ({ skip: isInOverlay, testIdAttribute }),
    [testIdAttribute]
  );
  const [entries] = React.useState<Entry[]>(() => {
    const since = Date.now();
    return numbered(notes.slice(0, MAX_REPLAY_NOTES)).map(({ note, number }) => ({
      note,
      number,
      words: note.note.slice(0, NOTE_MAX_LENGTH),
      here: isMadeHere(note),
      live: null,
      since,
      quote: null,
      unseen: null,
      lastTry: 0,
      retry: RETRY_FIRST,
      tried: false,
      pending: false,
    }));
  });
  const [index, setIndex] = React.useState(() => {
    const at = entries.findIndex((entry) => entry.number === start);
    return at >= 0 ? at : 0;
  });
  const [placement, setPlacement] = React.useState<"top" | "bottom">("top");
  const [announcement, setAnnouncement] = React.useState("");
  const [tick, setTick] = React.useState(0);

  const positionId = React.useId();
  const rootRef = React.useRef<HTMLDivElement>(null);
  const barRef = React.useRef<HTMLDivElement>(null);
  const firstRef = React.useRef<HTMLButtonElement>(null);
  const finished = React.useRef(false);
  const returnTo = React.useRef<HTMLElement | null>(null);
  const startPath = React.useRef(
    typeof window === "undefined" ? "" : window.location.pathname
  );
  const indexRef = React.useRef(index);
  const lookNow = React.useRef<() => void>(() => undefined);
  const announcedIndex = React.useRef(-1);
  const broughtFor = React.useRef(-1);
  const onCloseRef = React.useRef(onClose);
  React.useEffect(() => {
    onCloseRef.current = onClose;
    indexRef.current = index;
  });

  const finish = React.useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    const back = returnTo.current;
    if (back?.isConnected) back.focus({ preventScroll: true });
    onCloseRef.current();
  }, []);

  const current = entries[index];
  const status: Status = current ? statusOf(current, searchFor) : "missing";
  const total = entries.length;
  const position = current ? fillTemplate(labels.position, current.number, total) : "";
  const statusText =
    status === "searching"
      ? labels.searching
      : status === "missing"
        ? labels.missing
        : status === "elsewhere"
          ? fillTemplate(labels.elsewhere, current?.note.url.slice(0, PATH_SHOWN) ?? "")
          : "";

  // Looking for the notes: the one that is shown first, then the others, one at a time, so a page with many notes is not
  // stopped while they are found. A look can cost much on a big page, so each is followed by a pause of twice that (the
  // search takes about a third of the time). It starts at once, when the page changes (at most every PASS_GAP, or four times
  // what a look cost) and when the bar steps. When `searchFor` is over only the shown note is looked for again, ever more
  // rarely, and only when the page changes.
  React.useEffect(() => {
    let step = 0;
    let timer = 0;
    let wait = 0;
    let queue: number[] = [];
    let lastPass = 0;
    let cost = 0;

    const wanted = (entry: Entry, at: number) => {
      if (!entry.here || entry.live) return false;
      const young = Date.now() - entry.since < searchFor;
      // The others stop with `searchFor`, however many were not looked at yet (on a big page a look is slow): they are looked
      // for when the bar steps to them. The shown note is always looked for once, then now and then.
      if (at !== indexRef.current) return young;
      return !entry.tried || young || Date.now() - entry.lastTry >= entry.retry;
    };

    const schedule = () => {
      const pause = Math.round(PAUSE_FACTOR * cost);
      if (pause < FRAME_MS) {
        step = requestAnimationFrame(lookAt);
        return;
      }
      timer = window.setTimeout(() => {
        timer = 0;
        step = requestAnimationFrame(lookAt);
      }, pause);
    };

    function lookAt() {
      step = 0;
      const at = queue.shift();
      if (at === undefined) return;
      const entry = entries[at];
      if (entry && wanted(entry, at)) {
        const started = performance.now();
        const overdue = entry.tried && Date.now() - entry.since >= searchFor;
        entry.live = liveOfNote(entry.note, describeOptions);
        entry.quote =
          entry.live?.kind === "text" ? entry.live.range.toString() : null;
        entry.tried = true;
        entry.lastTry = Date.now();
        if (!entry.live && overdue) entry.retry = Math.min(RETRY_MOST, entry.retry * 2);
        cost = performance.now() - started;
      }
      if (entry) entry.pending = false;
      setTick((value) => value + 1);
      if (queue.length > 0) schedule();
    }

    const pass = () => {
      lastPass = Date.now();
      // What was found and has left the page is looked for again, from now.
      for (const entry of entries) {
        if (entry.live && (!isAttached(entry.live) || wordsChanged(entry))) {
          entry.live = null;
          entry.quote = null;
          entry.unseen = null;
          entry.since = Date.now();
        }
      }
      // The shown note, then the others, the one looked for longest ago first: a pass that starts again before the last
      // one was through goes on where that stopped, and does not start over with the same few.
      const others = entries
        .map((_, at) => at)
        .filter((at) => at !== indexRef.current)
        .sort((x, y) => (entries[x]?.lastTry ?? 0) - (entries[y]?.lastTry ?? 0));
      queue = [indexRef.current, ...others].filter((at) => {
        const entry = entries[at];
        return entry ? wanted(entry, at) : false;
      });
      // What is not going to be looked for is not waited for either.
      for (const [at, entry] of entries.entries()) {
        if (!queue.includes(at)) entry.pending = false;
      }
      if (queue.length > 0 && step === 0 && timer === 0) schedule();
    };

    const later = () => {
      if (wait !== 0) return;
      const gap = Math.max(PASS_GAP, 4 * cost);
      wait = window.setTimeout(
        () => {
          wait = 0;
          pass();
        },
        Math.max(0, gap - (Date.now() - lastPass))
      );
    };

    lookNow.current = pass;
    pass();

    // The page changes by itself while it loads, and shows what was hidden by changing a class or a style. What the replay
    // draws itself does not count.
    const observer =
      typeof MutationObserver === "function"
        ? new MutationObserver((records) => {
            if (records.some((record) => !isInOverlay(record.target))) later();
          })
        : null;
    observer?.observe(document.documentElement, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["class", "style", "hidden", "open", "inert", "aria-hidden"],
    });
    return () => {
      cancelAnimationFrame(step);
      window.clearTimeout(timer);
      window.clearTimeout(wait);
      observer?.disconnect();
      lookNow.current = () => undefined;
    };
  }, [entries, describeOptions, searchFor]);

  // Marks follow the page: on scroll (in any scroller), on resize, and when the layout moves by itself. A page that
  // changes its own address, or takes the replay out of the page, ends it. Looking for notes is not done here: that is
  // paced by what it costs (see above).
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
    const pathChanged = () => {
      if (window.location.pathname === startPath.current) return false;
      finish();
      return true;
    };
    // Where the browser says so, at once; the timer below is for the rest.
    window.addEventListener("popstate", pathChanged);
    const navigation = (window as Window & { navigation?: EventTarget }).navigation;
    navigation?.addEventListener("currententrychange", pathChanged);
    const timer = window.setInterval(() => {
      if (pathChanged()) return;
      if (rootRef.current && !rootRef.current.isConnected) {
        finish();
        return;
      }
      bump();
    }, WATCH_EVERY);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("scroll", bump, { capture: true });
      window.removeEventListener("resize", bump);
      window.removeEventListener("popstate", pathChanged);
      navigation?.removeEventListener("currententrychange", pathChanged);
      observer?.disconnect();
      window.clearInterval(timer);
    };
  }, [finish]);

  // Escape ends it, wherever focus is; the page does not hear that key.
  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing) return;
      event.preventDefault();
      event.stopPropagation();
      finish();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [finish]);

  React.useEffect(() => {
    if (!signal) return;
    if (signal.aborted) {
      finish();
      return;
    }
    signal.addEventListener("abort", finish, { once: true });
    return () => signal.removeEventListener("abort", finish);
  }, [signal, finish]);

  // Focus goes to the bar when it appears, and back to where it was when the replay ends.
  React.useEffect(() => {
    const active = document.activeElement;
    // Kept from the first run: a second run (React's strict mode) finds focus in the bar already.
    returnTo.current ??=
      active instanceof HTMLElement && active !== document.body && !isInOverlay(active)
        ? active
        : null;
    firstRef.current?.focus({ preventScroll: true });
  }, []);

  // The note that is shown is looked for first, and brought into view once it is there.
  React.useEffect(() => {
    lookNow.current();
  }, [index]);
  const currentLive = current?.live ?? null;
  React.useEffect(() => {
    // Once for each note the bar steps to, when it is first found: a page that draws the target again every moment does not
    // pull the reader back to it after they have scrolled away.
    if (broughtFor.current === index || !currentLive || !isAttached(currentLive)) return;
    broughtFor.current = index;
    bringIntoView(currentLive);
  }, [currentLive, index]);

  // What a screen reader hears: the note's number and words when it changes, and that it is not there when it is not.
  React.useEffect(() => {
    if (!current) return;
    if (announcedIndex.current !== index) {
      announcedIndex.current = index;
      const now = statusOf(current, searchFor);
      const said =
        now === "searching"
          ? labels.searching
          : now === "missing"
            ? labels.missing
            : now === "elsewhere"
              ? fillTemplate(labels.elsewhere, current.note.url.slice(0, PATH_SHOWN))
              : "";
      // Each part is a sentence of its own, whatever it ends with.
      setAnnouncement(
        [position, said, current.words]
          .filter(Boolean)
          .map((part) =>
            /[.!?…]$/.test(part) || part.endsWith(labels.sentenceEnd)
              ? part
              : `${part}${labels.sentenceEnd}`
          )
          .join(" ")
      );
    } else if (status === "missing") {
      setAnnouncement(statusText);
    }
    // The position and words follow the index; the announcement is not made again when they are redrawn.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, status]);

  // The bar is at the top, and moves to the bottom while the shown note's mark would sit under it. Where it is does not
  // change where those places are, so there is no back and forth.
  React.useLayoutEffect(() => {
    const live = current?.live;
    const rect = live ? visibleRectOf(live) : null;
    if (!rect) {
      setPlacement("top");
      return;
    }
    const zone = (barRef.current?.offsetHeight || BAR_HEIGHT) + 2 * EDGE;
    const height = window.innerHeight;
    // The number sits above the box's corner.
    const top = rect.top - 12;
    const bottom = rect.top + rect.height;
    const underTop = top < zone && bottom > 0;
    const underBottom = bottom > height - zone && top < height;
    setPlacement(underTop && !underBottom ? "bottom" : "top");
    // After every redraw of the page: the mark may have moved. `tick` counts them.
  }, [current, tick]);

  const go = (delta: number) => {
    const next = Math.min(total - 1, Math.max(0, index + delta));
    const entry = entries[next];
    // The note it steps to is looked for first: until that is done it is not said to be missing.
    if (entry && entry.here && !entry.live) {
      entry.pending = true;
      entry.retry = RETRY_FIRST;
    }
    // Another note is another visit: the one it was on before is brought into view again when the bar steps back to it, also
    // when the one between had no place on the page.
    if (next !== index) broughtFor.current = -1;
    setIndex(next);
  };
  const atFirst = index <= 0;
  const atLast = index >= total - 1;

  return (
    <div
      ref={rootRef}
      data-page-notes-overlay=""
      data-slot="page-notes-replay"
      className="pointer-events-none fixed inset-0 z-[2147483000] text-sm"
    >
      {/* Marks: one for each note that is on the page now. They are for the eyes; the bar has the words. */}
      <div aria-hidden className="absolute inset-0">
        {entries.map((entry, at) => {
          const rect = entry.live ? visibleRectOf(entry.live) : null;
          if (!entry.live || !rect) return null;
          return (
            <PageNotesMark
              key={entry.number}
              number={entry.number}
              rect={rect}
              rects={textRectsOf(entry.live)}
              kind={entry.note.kind}
              tone={at === index ? "current" : "other"}
            />
          );
        })}
      </div>

      <div
        className={cn(
          "absolute inset-x-0 flex justify-center px-3",
          placement === "top" ? "top-3" : "bottom-3"
        )}
      >
        <div
          ref={barRef}
          role="group"
          aria-label={labels.bar}
          data-placement={placement}
          onKeyDown={(event) => {
            if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
            event.preventDefault();
            event.stopPropagation();
            go(event.key === "ArrowRight" ? 1 : -1);
          }}
          className="bg-popover text-popover-foreground pointer-events-auto flex w-full max-w-xl flex-col gap-1.5 rounded-xl border p-2 shadow-lg"
        >
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label={labels.previous}
              aria-disabled={atFirst}
              onClick={() => {
                if (!atFirst) go(-1);
              }}
              className={cn(
                buttonVariants({ variant: "ghost", size: "icon-sm" }),
                atFirst && "opacity-50"
              )}
            >
              <ChevronLeftIcon aria-hidden />
            </button>
            <p
              id={positionId}
              data-slot="page-notes-replay-position"
              className="flex-1 text-center font-medium"
            >
              {position}
            </p>
            <button
              ref={firstRef}
              type="button"
              aria-label={labels.next}
              aria-disabled={atLast}
              onClick={() => {
                if (!atLast) go(1);
              }}
              className={cn(
                buttonVariants({ variant: "ghost", size: "icon-sm" }),
                atLast && "opacity-50"
              )}
            >
              <ChevronRightIcon aria-hidden />
            </button>
            <button
              type="button"
              aria-label={labels.close}
              onClick={finish}
              className={buttonVariants({ variant: "ghost", size: "icon-sm" })}
            >
              <XIcon aria-hidden />
            </button>
          </div>
          {current?.words ? (
            // It scrolls when the words are long, and not every browser lets the keyboard reach a scroller by itself
            // (Safari does not): so it takes focus. Its name is the note's position.
            <div
              data-slot="page-notes-replay-words"
              role="group"
              aria-labelledby={positionId}
              tabIndex={0}
              className="focus-visible:ring-ring/50 max-h-28 overflow-y-auto rounded-sm break-words whitespace-pre-line outline-none focus-visible:ring-[3px]"
            >
              {current.words}
            </div>
          ) : null}
          {statusText ? (
            <p
              data-slot="page-notes-replay-status"
              data-status={status}
              className="text-muted-foreground text-xs"
            >
              {statusText}
            </p>
          ) : null}
        </div>
      </div>

      <div role="status" aria-live="polite" className="sr-only">
        {announcement}
      </div>
    </div>
  );
}
