"use client";

import * as React from "react";

import {
  computedStyleOf,
  isHiddenElement,
  reading,
} from "@ayasofyazilim-clomerce/ui/lib/accessible-name";
import {
  findAnchor,
  isAreaAnchor,
  isTextAnchor,
  toWindowBox,
  type Box,
  type DescribeOptions,
} from "@ayasofyazilim-clomerce/ui/lib/page-anchors";
import { pathOf, type PageNote } from "@ayasofyazilim-clomerce/ui/lib/page-notes";
import { rangeRects, unionRect } from "@ayasofyazilim-clomerce/ui/lib/page-picker";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";

/**
 * What the select tool and the replay share: where a stored note is on the page now, and the numbered mark that is drawn
 * for it. A module of its own so the replay does not load the tool's overlay (and the tool does not load the replay).
 */

/** A rectangle in the window, as `getBoundingClientRect` gives it. */
export interface LiveRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** What a note points at on the page now. */
export type LiveTarget =
  | { kind: "element"; element: Element }
  | { kind: "text"; range: Range }
  | { kind: "area"; scroller: Element | null; box: Box };

/** Whether the note was made on the page that is open: its path is the page's path, locale segment and all. */
export function isMadeHere(note: PageNote): boolean {
  return typeof window !== "undefined" && note.url === pathOf(window.location.href);
}

/**
 * Where a note is on this page now, or `null` when it was made on another page or cannot be found with certainty: it then
 * has no mark. Nothing is guessed (see `findAnchor`), and the stored box of an element or a piece of text is never drawn
 * in its place.
 */
export function liveOfNote(note: PageNote, options: DescribeOptions): LiveTarget | null {
  if (!isMadeHere(note)) return null;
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

/**
 * Whether the element hides what overflows it, on each axis. `display: contents` has no box and an inline box does not
 * clip, so neither does.
 */
function clipOf(style: CSSStyleDeclaration): { x: boolean; y: boolean } {
  if (style.display === "contents" || style.display === "inline") {
    return { x: false, y: false };
  }
  const [first = "", second = first] = (style.overflow || "").split(/\s+/);
  const clips = (value: string) => value !== "" && value !== "visible";
  return { x: clips(style.overflowX || first), y: clips(style.overflowY || second) };
}

/** Whether a box inside this element, placed with `position: absolute`, is placed against it. */
function isContainingBlock(style: CSSStyleDeclaration): boolean {
  const set = (value: string | undefined) => !!value && value !== "none";
  return (
    style.position !== "static" ||
    set(style.transform) ||
    set(style.perspective) ||
    set(style.filter) ||
    /paint|layout|strict|content/.test(style.contain || "")
  );
}

/**
 * The part of `rect` that the page shows: what is left after every ancestor that hides what overflows it (a collapsed
 * section, a list that has scrolled past it) has cut it. `null` when nothing is left. `inside` is the element the rectangle
 * is in, and `self` says that this element cuts it too. The window's own scroll (`html`, `body`) cuts nothing: a mark
 * outside the window is harmless. A box with `position: fixed` is cut by no ancestor, and an absolute one only by the ones
 * it is placed against.
 */
function clipped(rect: LiveRect, inside: Element, self: boolean): LiveRect | null {
  const doc = inside.ownerDocument;
  const view = doc.defaultView;
  if (!view) return rect;
  let left = rect.left;
  let top = rect.top;
  let right = rect.left + rect.width;
  let bottom = rect.top + rect.height;
  let position = self ? "static" : view.getComputedStyle(inside).position;
  for (
    let node: Element | null = self ? inside : inside.parentElement;
    node && node !== doc.body && node !== doc.documentElement;
    node = node.parentElement
  ) {
    if (position === "fixed") break;
    const style = view.getComputedStyle(node);
    if (style.display === "contents") continue;
    if (position === "absolute" && !isContainingBlock(style)) continue;
    const clip = clipOf(style);
    if (clip.x || clip.y) {
      const box = node.getBoundingClientRect();
      if (clip.x) {
        left = Math.max(left, box.left);
        right = Math.min(right, box.left + box.width);
        if (right <= left) return null;
      }
      if (clip.y) {
        top = Math.max(top, box.top);
        bottom = Math.min(bottom, box.top + box.height);
        if (bottom <= top) return null;
      }
    }
    position = style.position;
  }
  return { left, top, width: right - left, height: bottom - top };
}

/** The start of a piece of text, as an element: what its lines sit in. */
function textParent(range: Range): Element | null {
  const node = range.startContainer;
  return node instanceof Element ? node : node.parentElement;
}

/**
 * Where the target is in the window now (one rectangle, whatever the page hides), or `null` when it is gone or has no
 * size. It is where to scroll to: to draw a mark use `visibleRectOf`.
 */
export function windowRectOf(live: LiveTarget): LiveRect | null {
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
  if (live.scroller) {
    // A scroller with no box (it, or a tab around it, is not shown) has no place to measure the stored box against.
    if (!live.scroller.isConnected) return null;
    const own = live.scroller.getBoundingClientRect();
    if (own.width === 0 && own.height === 0) return null;
  }
  const box = toWindowBox(live.box, live.scroller);
  return { left: box.x, top: box.y, width: box.w, height: box.h };
}

/**
 * Whether the page draws what is at this element: `visibility: hidden`, `content-visibility: hidden` and the like take no
 * room away, so a rectangle alone does not say. It is what `findAnchor` asks before it answers. Opacity does not count, on
 * purpose: something at `opacity: 0` is there, and is about to fade in or shows when it is pointed at (the buttons of a row).
 * `content-visibility: auto` does not count either: the browser draws that when it is scrolled to.
 */
function isDrawn(element: Element): boolean {
  return !isHiddenElement(element, { aria: false });
}

/**
 * How long the answer of a search in a hidden pane is kept, in milliseconds. Less than the time at which the replay and the
 * select tool redraw a page where nothing happens (400 ms), so a mark is at most one redraw late.
 */
const SEARCH_KEPT_MS = 200;

/** For a pane that is not drawn itself: whether something in it is, and when that was found out (`performance.now()`). */
const searched = new WeakMap<Element, { drawn: boolean; at: number }>();

/**
 * Whether the page draws a scroller or anything in it. `visibility: hidden` on the scroller alone does not say: what is in it
 * can be visible again (a pane that shows only its scrollbar when it is pointed at). That search reads the style of every
 * element in the pane, and is asked for by each mark on each redraw, so its answer is kept for a moment.
 */
function drawsAny(scroller: Element): boolean {
  return reading(() => {
    // Its box is drawn, but nothing in it.
    if (computedStyleOf(scroller)?.getPropertyValue("content-visibility") === "hidden") return false;
    if (isDrawn(scroller)) return true;
    const known = searched.get(scroller);
    if (known && performance.now() - known.at < SEARCH_KEPT_MS) return known.drawn;
    const drawn = Array.from(scroller.querySelectorAll("*")).some(isDrawn);
    searched.set(scroller, { drawn, at: performance.now() });
    return drawn;
  });
}

/**
 * What of the target the page shows now: `windowRectOf`, cut by every ancestor that hides what overflows it. `null` when the
 * target is gone, has no size, or is hidden (by its own style or an ancestor's, in a collapsed section, or in a list that has
 * scrolled past it). This is the rectangle to draw a mark for.
 */
export function visibleRectOf(live: LiveTarget): LiveRect | null {
  if (live.kind === "text") return unionRect(textRectsOf(live));
  const rect = windowRectOf(live);
  if (!rect) return null;
  if (live.kind === "element") {
    return isDrawn(live.element) ? clipped(rect, live.element, false) : null;
  }
  if (!live.scroller) return rect;
  return drawsAny(live.scroller) ? clipped(rect, live.scroller, true) : null;
}

/** The lines of a piece of text that the page shows, one rectangle each; empty for an element or an area. */
export function textRectsOf(live: LiveTarget): LiveRect[] {
  if (live.kind !== "text") return [];
  const parent = textParent(live.range);
  const lines = rangeRects(live.range);
  if (!parent) return lines;
  if (lines.length === 0 || !isDrawn(parent)) return [];
  return lines.flatMap((line) => {
    const shown = clipped(line, parent, true);
    return shown ? [shown] : [];
  });
}

/**
 * How a mark is drawn: `normal` is the select tool's; `current` is the note the replay is on, and `other` the rest of
 * them.
 */
export type PageNotesMarkTone = "normal" | "current" | "other";

/**
 * A numbered mark on the page: a frame (or a tint on each line of a piece of text) and a dot with the note's number. It
 * is drawn with `absolute` in the window, so put it in a `fixed inset-0` layer. It is for the eyes only: give the layer
 * `aria-hidden` and put the same words somewhere a screen reader can read.
 */
export function PageNotesMark({
  number,
  rect,
  rects,
  kind,
  tone = "normal",
}: {
  number: number;
  rect: LiveRect;
  rects: LiveRect[];
  kind: PageNote["kind"];
  tone?: PageNotesMarkTone;
}) {
  return (
    <>
      {kind === "text" ? (
        rects.map((part, index) => (
          <div
            key={index}
            className={cn(
              "absolute rounded-sm",
              tone === "current"
                ? "bg-primary/30"
                : tone === "other"
                  ? "bg-primary/10"
                  : "bg-primary/15"
            )}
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
            "absolute rounded-sm",
            tone === "current"
              ? "border-primary bg-primary/10 border-2"
              : tone === "other"
                ? "border-primary/40 border"
                : "border-primary/70 border"
          )}
          style={{
            left: rect.left,
            top: rect.top,
            width: rect.width,
            height: rect.height,
          }}
        />
      )}
      <div
        data-slot="page-notes-mark-number"
        data-tone={tone}
        className={cn(
          "bg-primary text-primary-foreground absolute inline-flex size-5 items-center justify-center rounded-full text-[11px] font-medium shadow",
          tone === "current" && "ring-background ring-2",
          tone === "other" && "opacity-70"
        )}
        style={{ left: rect.left - 10, top: rect.top - 10 }}
      >
        {number}
      </div>
    </>
  );
}
