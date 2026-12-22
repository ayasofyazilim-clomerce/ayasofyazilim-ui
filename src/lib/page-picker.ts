/**
 * What a picker of things on a live page needs, without any interface: which element is under a point, its parent and
 * its child, the next and the previous one a person would tab to, a rectangle from two corners, where a box goes next to
 * a target, and the text selection as a copy that outlives the selection.
 *
 * Everything here that offers an element offers only what is drawn: it asks `isHiddenElement` (with `aria: false`, so
 * that something hidden from assistive technology but drawn can still be pointed at) and leaves out the tool's own
 * interface, which carries `data-page-notes-overlay`. A keyboard walk through the tree therefore never lands on text or
 * an element that nobody saw.
 */
import {
  accessibleName,
  isHiddenElement,
  roleOf,
} from "@ayasofyazilim-clomerce/ui/lib/accessible-name";
import type { Box } from "@ayasofyazilim-clomerce/ui/lib/page-anchors";

/** Everything the overlay draws is inside an element with this attribute, so the page's own handling can skip it. */
export const OVERLAY_ATTRIBUTE = "data-page-notes-overlay";

/** An area smaller than this many pixels on a side is a click, not an area. */
export const MIN_AREA_SIZE = 8;

function asElement(node: Node | null | undefined): Element | null {
  if (!node) return null;
  return node.nodeType === 1 ? (node as Element) : node.parentElement;
}

/** Whether the node (or the element it is in) is part of the tool's own interface. */
export function isInOverlay(node: Node | null | undefined): boolean {
  const element = asElement(node);
  return element !== null && element.closest(`[${OVERLAY_ATTRIBUTE}]`) !== null;
}

/** Whether an event was aimed at the tool's own interface, looking through shadow trees. */
export function isOverlayEvent(event: Event): boolean {
  const path =
    typeof event.composedPath === "function" ? event.composedPath() : [];
  if (path.length > 0) {
    return path.some(
      (node) =>
        node instanceof Element && node.hasAttribute(OVERLAY_ATTRIBUTE)
    );
  }
  return event.target instanceof Node && isInOverlay(event.target);
}

/** What the event was aimed at, looking through shadow trees. */
export function eventElement(event: Event): Element | null {
  const first =
    typeof event.composedPath === "function" ? event.composedPath()[0] : null;
  const node = (first ?? event.target) as Node | null;
  return node instanceof Node ? asElement(node) : null;
}

/** An element a person can see: not `display: none`, `visibility: hidden`, `content-visibility: hidden` or inert. */
export function isDrawn(element: Element): boolean {
  return !isHiddenElement(element, { aria: false });
}

function hasBox(element: Element): boolean {
  const rect = element.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function isRootElement(element: Element): boolean {
  const doc = element.ownerDocument;
  return element === doc.documentElement || element === doc.body;
}

/** The elements at a point, front to back, as the browser would hit-test them. */
export function elementsAt(doc: Document, x: number, y: number): Element[] {
  if (typeof doc.elementsFromPoint === "function") {
    return doc.elementsFromPoint(x, y);
  }
  const one =
    typeof doc.elementFromPoint === "function" ? doc.elementFromPoint(x, y) : null;
  return one ? [one] : [];
}

/** Goes down through open shadow trees to the element at the point inside the host. */
function deepest(element: Element, x: number, y: number): Element {
  let current = element;
  for (let depth = 0; depth < 8; depth += 1) {
    const root = current.shadowRoot;
    if (!root || typeof root.elementsFromPoint !== "function") break;
    const inner = root
      .elementsFromPoint(x, y)
      .find((candidate) => candidate !== current && isDrawn(candidate));
    if (!inner) break;
    current = inner;
  }
  return current;
}

/**
 * The element a person sees at the point: the front-most one that is drawn and is neither the page itself (`html`,
 * `body`) nor the tool's own interface. `null` when there is none.
 */
export function pickableAt(
  x: number,
  y: number,
  doc: Document = document
): Element | null {
  for (const element of elementsAt(doc, x, y)) {
    if (isRootElement(element) || isInOverlay(element)) continue;
    if (!isDrawn(element)) continue;
    return deepest(element, x, y);
  }
  return null;
}

/**
 * The front-most element at a point that is not the tool's own interface, drawn or not: where an area was drawn, for the
 * scroller of an area. It follows the same rule as `describeArea`.
 */
export function elementUnder(
  x: number,
  y: number,
  doc: Document = document
): Element | null {
  return (
    elementsAt(doc, x, y).find((element) => !isInOverlay(element)) ?? null
  );
}

/** The element's parent in the composed tree (a shadow root's parent is its host). */
function composedParentElement(element: Element): Element | null {
  const parent = element.parentNode;
  if (!parent) return null;
  if (parent.nodeType === 11 && "host" in parent) {
    return (parent as ShadowRoot).host;
  }
  return parent.nodeType === 1 ? (parent as Element) : null;
}

/**
 * The nearest ancestor that is drawn and has a box, never `html` or `body`; `null` when there is none. An ancestor that
 * is not drawn, or has no box of its own (`display: contents`), is stepped over.
 */
export function parentPick(element: Element): Element | null {
  let current = composedParentElement(element);
  while (current && !isRootElement(current) && !isInOverlay(current)) {
    if (isDrawn(current) && hasBox(current)) return current;
    current = composedParentElement(current);
  }
  return null;
}

function childElements(element: Element): Element[] {
  const source = element.shadowRoot ?? element;
  return Array.from(source.children);
}

function containsPoint(element: Element, x: number, y: number): boolean {
  const rect = element.getBoundingClientRect();
  return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
}

/**
 * The first child that is drawn and has a box, or the one under `toward` when a point is given and a child is there.
 * `null` when there is none. A child with no box of its own is looked into, so a wrapper does not hide what is in it.
 */
export function childPick(
  element: Element,
  toward?: { x: number; y: number }
): Element | null {
  const found: Element[] = [];
  const collect = (parent: Element, depth: number) => {
    for (const child of childElements(parent)) {
      if (isInOverlay(child) || !isDrawn(child)) continue;
      if (hasBox(child)) found.push(child);
      else if (depth < 4) collect(child, depth + 1);
    }
  };
  collect(element, 0);
  if (found.length === 0) return null;
  if (toward) {
    const under = found.find((child) => containsPoint(child, toward.x, toward.y));
    if (under) return under;
  }
  return found[0] ?? null;
}

/** What a keyboard user steps through with Tab, and a few more that carry a role (a summary, a media control). */
const FOCUSABLE_SELECTOR = [
  "a[href]",
  "area[href]",
  "button",
  "input:not([type='hidden'])",
  "select",
  "textarea",
  "summary",
  "[tabindex]",
  "[contenteditable]:not([contenteditable='false'])",
  "audio[controls]",
  "video[controls]",
].join(",");

/**
 * The elements a person would step through with Tab, in document order: drawn, with a box, not the tool's own
 * interface, and not in a part of the page that is hidden from assistive technology (`aria-hidden`: what a dialog or a
 * drawer hides while it is open, so the keyboard walk stays in the layer the person is in). A disabled control is
 * included: it is still on the screen, and "this button is disabled" is a fair note.
 */
export function focusablesOf(doc: Document = document): Element[] {
  return Array.from(doc.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
    (element) =>
      !isInOverlay(element) &&
      element.closest('[aria-hidden="true"]') === null &&
      isDrawn(element) &&
      hasBox(element)
  );
}

/**
 * The element `delta` steps from `current` in `list` (document order). When `current` is not in the list, the first one
 * after it (going forward) or the last one before it (going back). `null` at the ends: the walk does not wrap.
 */
export function stepIn(
  list: readonly Element[],
  current: Element | null,
  delta: 1 | -1
): Element | null {
  if (list.length === 0) return null;
  if (!current) return delta === 1 ? list[0]! : list[list.length - 1]!;
  const at = list.indexOf(current);
  if (at >= 0) return list[at + delta] ?? null;
  const following = (candidate: Element) =>
    Boolean(current.compareDocumentPosition(candidate) & 4);
  if (delta === 1) return list.find(following) ?? null;
  for (let index = list.length - 1; index >= 0; index -= 1) {
    if (!following(list[index]!)) return list[index]!;
  }
  return null;
}

/** The first element of the list that is at least partly inside the window; the first one when none is. */
export function firstInView(
  list: readonly Element[],
  size: { w: number; h: number }
): Element | null {
  const visible = list.find((element) => {
    const rect = element.getBoundingClientRect();
    return (
      rect.bottom > 0 && rect.right > 0 && rect.top < size.h && rect.left < size.w
    );
  });
  return visible ?? list[0] ?? null;
}

/** `role "name"`, with the tag standing in for a missing role: what an outline is called. */
export function labelOfElement(element: Element, maxLength = 60): string {
  const role = roleOf(element) ?? element.localName;
  const name = accessibleName(element, { maxLength }).replace(/"/g, "'");
  return name ? `${role} "${name}"` : role;
}

/** The rectangle between two corners, whichever way it was dragged. */
export function boxFromPoints(
  a: { x: number; y: number },
  b: { x: number; y: number }
): Box {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) };
}

/** A box cut to the window, so a drag that leaves the window ends at its edge. */
export function clampBox(box: Box, size: { w: number; h: number }): Box {
  const left = Math.min(Math.max(box.x, 0), size.w);
  const top = Math.min(Math.max(box.y, 0), size.h);
  const right = Math.min(Math.max(box.x + box.w, 0), size.w);
  const bottom = Math.min(Math.max(box.y + box.h, 0), size.h);
  return { x: left, y: top, w: right - left, h: bottom - top };
}

export function isArea(box: Box): boolean {
  return box.w >= MIN_AREA_SIZE && box.h >= MIN_AREA_SIZE;
}

interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Where a box of `size` goes next to a target: under it when there is room, otherwise over it, otherwise at the side that
 * has more room; always inside the window, `gap` pixels from the target and `margin` from the edge.
 */
export function placeNear(
  target: Rect,
  size: { w: number; h: number },
  window: { w: number; h: number },
  gap = 8,
  margin = 8
): { left: number; top: number } {
  const inside = (value: number, length: number, limit: number) =>
    Math.max(margin, Math.min(value, limit - length - margin));
  const left = inside(target.left, size.w, window.w);
  const below = target.top + target.height + gap;
  if (below + size.h + margin <= window.h) return { left, top: below };
  const above = target.top - gap - size.h;
  if (above >= margin) return { left, top: above };
  // Neither fits: beside the target, on the side with more room, vertically inside the window.
  const roomRight = window.w - (target.left + target.width);
  const side =
    roomRight >= target.left
      ? target.left + target.width + gap
      : target.left - gap - size.w;
  return {
    left: inside(side, size.w, window.w),
    top: inside(target.top, size.h, window.h),
  };
}

/** The smallest rectangle around all of them; `null` when there are none. */
export function unionRect(rects: readonly Rect[]): Rect | null {
  const used = rects.filter((rect) => rect.width > 0 || rect.height > 0);
  if (used.length === 0) return null;
  const left = Math.min(...used.map((rect) => rect.left));
  const top = Math.min(...used.map((rect) => rect.top));
  const right = Math.max(...used.map((rect) => rect.left + rect.width));
  const bottom = Math.max(...used.map((rect) => rect.top + rect.height));
  return { left, top, width: right - left, height: bottom - top };
}

/**
 * The lines of a range, as rectangles in the window. A rectangle with no width is left out: a range that ends at the
 * start of the next block (a triple click does) reports an empty one there, which is not text anybody selected.
 */
export function rangeRects(range: Range): Rect[] {
  return Array.from(range.getClientRects())
    .filter((rect) => rect.width > 0 && rect.height > 0)
    .map((rect) => ({
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
    }));
}

/**
 * A copy of the page's text selection, or `null` when there is none or it is inside the tool's own interface. It is a
 * copy because focusing a text box (the note's) replaces the selection, and the copy is what the note is made from.
 */
export function selectionCopy(doc: Document = document): Range | null {
  const selection = doc.getSelection();
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
    return null;
  }
  const range = selection.getRangeAt(0);
  if (isInOverlay(range.commonAncestorContainer)) return null;
  return endAfterText(range);
}

/**
 * The same range as a copy, ending after the last text it covers. A triple click ends its range at the start of the
 * next block (an element and offset 0, not text), and the browser then reports the boxes of whatever starts there: an
 * icon or a badge of the next entry. The text a person selected ends earlier, and a mark or a button drawn from the
 * boxes would land on the wrong line.
 */
export function endAfterText(range: Range): Range {
  const copy = range.cloneRange();
  if (range.endContainer.nodeType === 3 && range.endOffset > 0) return copy;
  const root = range.commonAncestorContainer;
  const doc = root.ownerDocument;
  const scope = root.nodeType === 1 ? root : root.parentNode;
  if (!doc || !scope) return copy;
  const walker = doc.createTreeWalker(scope, 4 /* NodeFilter.SHOW_TEXT */);
  let last: { node: Text; to: number } | null = null;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node as Text;
    if (!range.intersectsNode(text)) continue;
    const from = text === range.startContainer ? range.startOffset : 0;
    const to = text === range.endContainer ? range.endOffset : text.data.length;
    if (to <= from || text.data.slice(from, to).trim() === "") continue;
    const parent = text.parentElement;
    if (!parent || isInOverlay(parent) || !isDrawn(parent)) continue;
    last = { node: text, to };
  }
  if (last) copy.setEnd(last.node, last.to);
  return copy;
}
