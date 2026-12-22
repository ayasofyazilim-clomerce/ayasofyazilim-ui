/**
 * What a note on a live page points at. There are three anchors, one for each way a person points: an element, a piece
 * of text, an area. Each is plain data (it goes into a note, which goes into a message) made by `describeElement`,
 * `describeRange` and `describeArea`.
 *
 * Positions are stored **relative to the scroll container's content**, not the window: in many apps the window does not
 * scroll and one inner element does, so a window position is wrong as soon as that content moves. A box carries the
 * `scroller` it is relative to (a selector, or `"window"`), and `toWindowBox` works the window box out from where the
 * scroller is now.
 *
 * What is read stays small and safe, by the rules of `accessible-name`: the value of a field is never read, a region
 * marked `data-feedback-private` is "[hidden]", and a selection that touches either is refused. Inside a private region,
 * and strictly inside a field, a name, an id and a selector use no attribute values (they may carry personal data): only
 * the role. An id or a test id that looks like personal data (an address with an `@`, a run of seven digits, written
 * with separators or not) or that looks generated is not written down anywhere either, and neither is an id that was on
 * more than one element, since it says nothing about which one.
 *
 * `findAnchor` turns an anchor back into the element, the range or the box on the same page, or on the page after a
 * change, or says it cannot (`null`). **It answers only when it is sure, and `null` costs nothing.** One rule for every
 * path: take the candidates that the stored evidence allows, remove those that a veto refuses, and answer only if exactly
 * one is left. The place (container, landmark, column, heading, the words around a quote) may veto a candidate; it never
 * picks one. There is no scoring and no tie-break: two candidates, or none, is `null`.
 */
import {
  HIDDEN_TEXT,
  VALUE_HOLDER_SELECTOR,
  accessibleName,
  computedStyleOf,
  isHiddenElement,
  isHiddenNode,
  isHiddenSelf,
  isInValueHolder,
  isInsideValueHolder,
  isPrivate,
  isValueHolderElement,
  PRIVATE_ATTRIBUTE,
  readableLength,
  reading,
  roleOf,
  shownChildren,
  skipsText,
  stripBidiControls,
  visibleText,
} from "@ayasofyazilim-clomerce/ui/lib/accessible-name";

/** A rectangle: `x` and `y` are the top-left corner. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Where an element sits on the page, in words, for a person and for an agent. */
export interface ElementContext {
  /** The nearest heading above it (or around it), by its name. */
  heading: string | null;
  /** The nearest landmark around it: `navigation "Primary"`, `main`. */
  landmark: string | null;
  /** The nearest named container around it: `table "Orders"`, `form "Delivery"`, `dialog "Edit"`. */
  within: string | null;
  /**
   * For a table cell: the name of its column; `null` when its header is private, inside a field, not drawn or hidden
   * from assistive technology (`aria-hidden`).
   */
  column: string | null;
}

export interface ElementAnchor {
  /** Its role and its accessible name: `button "Save"`; the tag stands in for a missing role. */
  name: string;
  /**
   * Its own test id, or the nearest ancestor's within three levels (`inside: true`). `unique` says the test id was on
   * one element only when it was described.
   */
  testId: { id: string; inside: boolean; unique: boolean } | null;
  /**
   * Its `id`, unless it looks generated or looks like personal data, or is on another element too: a repeated id says
   * nothing about which element it is.
   */
  id: string | null;
  /** A selector of at most four hops that matches only this element, never made of utility classes; `null` if none. */
  selector: string | null;
  /**
   * Nothing else had its role and name (and its text, for a name with no name part) when it was described: in the one
   * element that carries its ancestor's test id when that was on one element (`testId.inside` and `testId.unique`), else
   * on the whole page. Only then is it found again by its role and name, and then only in the place that was stored. Never
   * set for a control that a `label` names (a clone put in front of it takes the name), for an element inside another with the
   * same role (the outer name may be made of this one's text), for a name that holds
   * `[hidden]`, for an id that is on another element too, or for what is private or inside a field. A missing field counts
   * as not unique.
   */
  nameUnique?: true;
  /** Its visible text, at most 120 characters. */
  text: string;
  /** Where it was, relative to the content of `scroller`. */
  box: Box;
  /**
   * Where it was in the window when it was described, for a sketch of the page. Missing in data made before it was added,
   * so a reader must cope without it.
   */
  windowBox?: Box;
  /**
   * The nearest scrolling ancestor: a selector or `role "name"` that names it, or `"window"`. One that is not drawn is its
   * role or its tag alone.
   */
  scroller: string;
  context: ElementContext;
}

export interface TextAnchor {
  /** The selected text, white space collapsed, at most 300 characters. */
  quote: string;
  /** The quote was cut to 300 characters. */
  truncated?: true;
  /** Up to 32 characters before the quote, from the same block. */
  prefix: string;
  /** Up to 32 characters after the quote, from the same block. */
  suffix: string;
  /** The nearest block element around it: a selector, or `null` when none matches only that element. */
  block: string | null;
  /**
   * The place was **alone on the page** when it was described: no other place with the same words agreed with the words
   * around it on either side. Only then is the quote found outside its block, and only when its block selector matches
   * nothing now (or the anchor has none) and exactly one place agrees on a side now, and it agrees on both. A missing field
   * counts as not alone.
   */
  unique?: true;
  /**
   * The place was alone in its own block (`block`) when it was described, in the same sense. Only then is the quote found in
   * the block again, and then only where it is alone in the block now. A block with a second place for the same words, or
   * one that agrees on a side, gives no answer: after an edit the other place would be the only one left.
   */
  uniqueInBlock?: true;
  box: Box;
  /** Where the text was in the window when it was described. Missing in older data: see `ElementAnchor.windowBox`. */
  windowBox?: Box;
  scroller: string;
}

export interface AreaAnchor {
  /** The nearest scrolling ancestor of where the area was drawn: a selector or `role "name"`, or `"window"`. */
  scroller: string;
  /** The area, relative to the content of `scroller`. */
  box: Box;
  /** The area as it was in the window when it was drawn. */
  windowBox: Box;
  /** Up to five named elements that are mostly inside the area, largest first: `button "Save"`. */
  covers: string[];
}

export type PageAnchor = ElementAnchor | TextAnchor | AreaAnchor;

export interface DescribeOptions {
  /** Where selectors and ids are checked for being unique: the document (default) or an element in it. */
  root?: Document | Element;
  /** The attribute apps put test ids in. Default `data-testid`. */
  testIdAttribute?: string;
  /** Elements to ignore, such as the tool's own overlay. */
  skip?: (element: Element) => boolean;
}

export function isTextAnchor(anchor: PageAnchor): anchor is TextAnchor {
  return "quote" in anchor;
}

export function isAreaAnchor(anchor: PageAnchor): anchor is AreaAnchor {
  return "covers" in anchor;
}

const DEFAULT_TEST_ID = "data-testid";
const MAX_TEXT = 120;
const MAX_QUOTE = 300;
const MAX_NEIGHBOUR = 32;
const MAX_COVERS = 5;
const COVER_SHARE = 0.6;
/**
 * More than this many elements of one role are too many to read the names of: the name is not taken as unique (describe
 * side), and a search by role and name gives up with `null` (find side). Reading a name is the costly step.
 */
const MAX_SAME_ROLE = 5000;

function round(value: number): number {
  return Math.round(value) || 0;
}

function asElement(node: Node | null): Element | null {
  if (!node) return null;
  return node.nodeType === 1 ? (node as Element) : node.parentElement;
}

function documentOf(root: Document | Element): Document {
  return root.nodeType === 9
    ? (root as Document)
    : (root as Element).ownerDocument;
}

function isInShadowTree(node: Node): boolean {
  const root = node.getRootNode();
  return root !== node.ownerDocument && "host" in root;
}

// ---------------------------------------------------------------------------------------------------------------------
// Geometry: one pair of functions between window boxes and scroller-content boxes
// ---------------------------------------------------------------------------------------------------------------------

interface Rectish {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Where the scroller's content starts, in window coordinates, at the scroll position it has now. */
function contentOrigin(
  scroller: Element | null,
  doc: Document
): { left: number; top: number } {
  if (!scroller) {
    const view = doc.defaultView;
    return { left: -(view?.scrollX ?? 0), top: -(view?.scrollY ?? 0) };
  }
  const rect = scroller.getBoundingClientRect();
  return {
    left: rect.left + scroller.clientLeft - scroller.scrollLeft,
    top: rect.top + scroller.clientTop - scroller.scrollTop,
  };
}

/**
 * A rectangle in the window (what `getBoundingClientRect` gives) as a box relative to the content of `scroller`, scroll
 * offset added. `null` for the scroller is the window.
 */
export function toScrollerBox(
  rect: Rectish,
  scroller: Element | null,
  doc: Document = document
): Box {
  const origin = contentOrigin(scroller, doc);
  return {
    x: round(rect.left - origin.left),
    y: round(rect.top - origin.top),
    w: round(rect.width),
    h: round(rect.height),
  };
}

/** The inverse of `toScrollerBox`: a box relative to the scroller's content, as it is in the window now. */
export function toWindowBox(
  box: Box,
  scroller: Element | null,
  doc: Document = document
): Box {
  const origin = contentOrigin(scroller, doc);
  return {
    x: round(box.x + origin.left),
    y: round(box.y + origin.top),
    w: round(box.w),
    h: round(box.h),
  };
}

function boxOfRect(rect: Rectish): Rectish {
  return {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
  };
}

/** A rectangle in the window (what `getBoundingClientRect` gives) as a whole-number box. */
function toWindowRect(rect: Rectish): Box {
  return {
    x: round(rect.left),
    y: round(rect.top),
    w: round(rect.width),
    h: round(rect.height),
  };
}

const SCROLLING = new Set(["auto", "scroll", "overlay"]);

function overflowAxes(element: Element): { x: string; y: string } {
  const style = computedStyleOf(element);
  if (!style) return { x: "", y: "" };
  const parts = (style.overflow || "").split(/\s+/);
  return {
    x: style.overflowX || parts[0] || "",
    y: style.overflowY || parts[1] || parts[0] || "",
  };
}

/**
 * The nearest ancestor that scrolls: its overflow is auto, scroll or overlay and its content is bigger than its box.
 * `null` means the window (the `html` and `body` elements count as the window). `includeSelf` starts at the element.
 */
export function scrollContainerOf(
  element: Element,
  options: { includeSelf?: boolean } = {}
): Element | null {
  const doc = element.ownerDocument;
  let current = options.includeSelf ? element : element.parentElement;
  while (current && current !== doc.body && current !== doc.documentElement) {
    const axes = overflowAxes(current);
    const scrollsY =
      SCROLLING.has(axes.y) && current.scrollHeight > current.clientHeight;
    const scrollsX =
      SCROLLING.has(axes.x) && current.scrollWidth > current.clientWidth;
    if (scrollsX || scrollsY) return current;
    current = current.parentElement;
  }
  return null;
}

// ---------------------------------------------------------------------------------------------------------------------
// Names, ids and selectors
// ---------------------------------------------------------------------------------------------------------------------

/** `role "name"`, with the tag standing in for a missing role. Double quotes in the name become single quotes. */
function labelOf(element: Element, maxLength = 80): string {
  const role = roleOf(element) ?? element.localName;
  const name = accessibleName(element, { maxLength }).replace(/"/g, "'");
  return name ? `${role} "${name}"` : role;
}

/**
 * Ids, test ids and path segments of more than this many characters are not written down and not looked into: no
 * expression runs on a longer value, so the time it takes does not depend on what an app put in it.
 */
export const MAX_IDENTIFIER_LENGTH = 128;

/**
 * True for an id that a framework made up and that changes from one render or build to the next: React's `:r1:`,
 * `«r1»`, `_r_1_`, `_R_2_` (with or without a prefix), digits only, a UUID, a long run of hex digits.
 */
export function looksGenerated(id: string): boolean {
  // Nothing a person typed or an app named is this long: it is not read any further.
  if (id.length > MAX_IDENTIFIER_LENGTH) return true;
  if (/[:«»]/.test(id)) return true;
  if (/(^|[^a-zA-Z0-9])[rR]_[0-9a-zA-Z]+_$/.test(id)) return true;
  if (/^\d+$/.test(id)) return true;
  if (
    /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.test(id)
  ) {
    return true;
  }
  return id
    .split(/[-_.]/)
    .some(
      (part) =>
        part.length >= 8 && /^[0-9a-f]+$/i.test(part) && /\d/.test(part)
    );
}

function cssString(value: string): string {
  return `"${value
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\n/g, "\\a ")
    .replace(/\r/g, "\\d ")
    .replace(/\f/g, "\\c ")}"`;
}

function attribute(name: string, value: string): string {
  return `[${name}=${cssString(value)}]`;
}

/** An id as a selector: `#save`, or `[id="9 lives"]` when it is not a plain identifier. */
export function idSelector(id: string): string {
  return /^[A-Za-z][\w-]*$/.test(id) ? `#${id}` : attribute("id", id);
}

const BASE64_URL = /[A-Za-z0-9_-]/;

/**
 * Whether `text` holds a JSON web token: `eyJ` and at least six more base64url characters, a dot, and at least six more
 * base64url characters (what comes before `eyJ` in the same part does not matter). One pass over each part, no
 * backtracking: the time is linear in the length.
 */
function holdsToken(text: string): boolean {
  const parts = text.split(".");
  for (let index = 0; index + 1 < parts.length; index++) {
    const head = parts[index] as string;
    let tailStart = head.length;
    while (tailStart > 0 && BASE64_URL.test(head.charAt(tailStart - 1))) tailStart--;
    const at = head.indexOf("eyJ", tailStart);
    if (at === -1 || head.length - at < 9) continue;
    const next = parts[index + 1] as string;
    let run = 0;
    while (run < next.length && run < 6 && BASE64_URL.test(next.charAt(run))) run++;
    if (run === 6) return true;
  }
  return false;
}

/**
 * What a phone, card or account number may be written with between its digits, besides white space: any punctuation or
 * symbol (dots, commas, slashes, dashes, brackets, quotes, `; : | * + ~ = & # \ ' $ % ^ ! ? < >`, the bullets, the dots
 * and the slashes of other scripts, the minus sign), any other separator, a combining mark (a compatibility fold writes a
 * dot above as a space and a combining dot), and every character that is not drawn (the zero-width ones, the joiners, the
 * direction marks, the soft hyphen, the word joiner, the Mongolian vowel separator and the Arabic letter mark). One
 * class, so the strip is linear in the length. A letter is not in it: digits with a letter between them are two numbers.
 */
const DIGIT_SEPARATORS = /[\s\p{P}\p{S}\p{Z}\p{M}\p{Cf}]+/gu;

function looksPersonalAsWritten(text: string): boolean {
  // Compatibility folding turns a fullwidth or small `@` into `@` and fullwidth digits into plain ones.
  const folded = text.normalize("NFKC");
  if (folded.includes("@") || /%40/i.test(folded)) return true;
  // Digits of any script, with what phone, card and account numbers are written with between them taken out.
  if (/\p{Nd}{7,}/u.test(folded.replace(DIGIT_SEPARATORS, ""))) return true;
  return holdsToken(folded);
}

/** A character given by number, if it is one: `&#64;` and `&#x40;` give `@`; what is not a code point stays as written. */
function fromNumber(whole: string, digits: string, radix: number): string {
  const code = parseInt(digits, radix);
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
}

/**
 * One layer of writing taken off: the `%XX` runs decoded one run at a time (a run that is not valid UTF-8 keeps its plain
 * characters), the numeric character references of HTML (`&#64;`, `&#x40;`), `&commat;`, and the `\uNNNN` escapes of a
 * script. Every pattern is bounded, so the time is linear in the length.
 */
function decodeOnce(text: string): string {
  return text
    .replace(/(?:%[0-9a-fA-F]{2})+/g, (run) => {
      try {
        return decodeURIComponent(run);
      } catch {
        return run.replace(/%([0-7][0-9a-fA-F])/g, (_, hex: string) =>
          String.fromCharCode(parseInt(hex, 16))
        );
      }
    })
    .replace(/&#(\d{1,7});/g, (whole, digits: string) => fromNumber(whole, digits, 10))
    .replace(/&#[xX]([0-9a-fA-F]{1,6});/g, (whole, digits: string) => fromNumber(whole, digits, 16))
    .replace(/&commat;/gi, "@")
    .replace(/\\u([0-9a-fA-F]{4})/g, (whole, digits: string) => fromNumber(whole, digits, 16));
}

/**
 * True for a value that looks like personal data: it holds an `@` (an address, written as it is, as `%40`, as `&#64;`,
 * `&#x40;`, `&commat;` or `\u0040`, or fullwidth), a run of seven or more digits of any script once what phone, card and
 * account numbers are written with between the digits is taken out (white space, any punctuation or symbol, and every
 * character that is not drawn: a number with or without a leading `+`, grouped or not), or a token (the three parts of a
 * JSON web token). It is looked at as written and with one layer of writing taken off up to three times (`%40`, `%2540`,
 * `&#37;40`), and a part that does not decode is looked at as it is. An address spelled with words (`name [at] host`, `name at host`) is not caught: it cannot be told
 * from a sentence by a pattern. A value of more than `MAX_IDENTIFIER_LENGTH` characters counts as
 * personal without being read: it is not written down. An app that names things after people does it in ids, test ids
 * and labels; none of these is written down in an id, a test id, a selector or a block. A name written in words
 * (`user-john-smith`) cannot be told by a pattern: put `data-feedback-private` on what carries it. A date written with
 * dashes in an id has eight digits and counts.
 */
export function looksPersonal(value: string): boolean {
  if (value.length > MAX_IDENTIFIER_LENGTH) return true;
  let current = value;
  for (let round = 0; round < 4; round++) {
    if (looksPersonalAsWritten(current)) return true;
    const decoded = decodeOnce(current);
    if (decoded === current) return false;
    current = decoded;
  }
  return false;
}

/** An id, test id or attribute value that may go into an anchor or a selector. */
function usable(value: string): boolean {
  return !looksPersonal(value) && stripBidiControls(value) === value;
}

/** A test id that may go into an anchor or a selector: usable, and not one that a framework or a database made up. */
function usableTestId(value: string): boolean {
  return usable(value) && !looksGenerated(value);
}

function ownTestId(element: Element, testId: string): string | null {
  const value = element.getAttribute(testId);
  return value && usableTestId(value) ? value : null;
}

/**
 * Its id, unless it looks generated or personal, no attribute of it may be used (`bare`), or it is on another element of
 * `scope` too: a repeated id says nothing about which element it was.
 */
function stableId(
  element: Element,
  bare: boolean,
  scope: Document | Element
): string | null {
  const id = element.getAttribute("id");
  if (bare || !id || looksGenerated(id) || !usable(id)) return null;
  return queryAll(scope, idSelector(id)).length === 1 ? id : null;
}

/** The attributes a selector may use besides the test id and the id, in the order they are tried. */
function selectorAttributes(element: Element, priv: boolean): string[] {
  const names = priv ? ["role"] : ["name", "aria-label", "role", "type"];
  const parts: string[] = [];
  for (const name of names) {
    const value = element.getAttribute(name);
    if (value && value.length <= 60 && !/[\r\n]/.test(value) && usable(value)) {
      parts.push(attribute(name, value));
    }
  }
  return parts;
}

/** The ways to write one element as a single compound selector, the shortest and least brittle first. */
function compoundSelectors(
  element: Element,
  testId: string,
  scope: Document | Element
): string[] {
  const priv = isPrivate(element);
  const out: string[] = [];
  const test = ownTestId(element, testId);
  if (test) out.push(attribute(testId, test));
  const id = stableId(element, priv, scope);
  if (id) out.push(idSelector(id));
  const tag = element.localName;
  const attributes = selectorAttributes(element, priv);
  const subsets: string[][] = [[]];
  for (let mask = 1; mask < 1 << attributes.length; mask++) {
    subsets.push(attributes.filter((_, index) => mask & (1 << index)));
  }
  subsets.sort((a, b) => a.length - b.length);
  for (const subset of subsets) out.push(tag + subset.join(""));
  return out;
}

/**
 * Whether an ancestor is not drawn although something below it is (it is `visibility: hidden` and a descendant sets
 * `visibility: visible` again). What it holds in its attributes is not on the screen, so no anchor takes a test id, an
 * id, an attribute or a name from it.
 */
function notDrawn(ancestor: Element): boolean {
  return isHiddenElement(ancestor, { aria: false });
}

/** An element as one hop of a chain: the most it can say. */
function hopOf(
  element: Element,
  testId: string,
  scope: Document | Element
): string {
  const candidates = compoundSelectors(element, testId, scope);
  const strong = candidates.find(
    (candidate) => candidate.startsWith("[") || candidate.startsWith("#")
  );
  return strong ?? candidates[candidates.length - 1] ?? element.localName;
}

/** An attribute that identifies the element by itself: its test id or its stable id. */
function strongSelector(
  element: Element,
  testId: string,
  scope: Document | Element
): string | null {
  const test = ownTestId(element, testId);
  if (test) return attribute(testId, test);
  const id = stableId(element, isPrivate(element), scope);
  return id ? idSelector(id) : null;
}

function matchesOnly(
  scope: Document | Element,
  selector: string,
  element: Element
): boolean {
  try {
    const found = scope.querySelectorAll(selector);
    return found.length === 1 && found[0] === element;
  } catch {
    return false;
  }
}

/**
 * A selector that matches this element and nothing else inside `scope`, in at most four hops, or `null`. It is made of
 * the tag, `data-testid`, a stable id, the role, `name`, `type` and `aria-label`, never classes and never positions
 * (`:nth-child` breaks when a sibling is added). Tried in this order: the element alone; under the nearest ancestor
 * that has a test id or a stable id; then a chain of parents.
 */
function uniqueSelector(
  element: Element,
  scope: Document | Element,
  testId: string
): string | null {
  // A test id is written by the app and can carry data (a row named after a person), so inside a private region, and
  // inside a field, there is no selector at all, like there is no name.
  if (
    isInShadowTree(element) ||
    isPrivate(element) ||
    isInsideValueHolder(element)
  ) {
    return null;
  }
  const own = compoundSelectors(element, testId, scope);
  for (const candidate of own) {
    if (matchesOnly(scope, candidate, element)) return candidate;
  }

  const body = element.ownerDocument.body;
  let ancestor = element.parentElement;
  for (let depth = 0; ancestor && ancestor !== body && depth < 5; depth++) {
    const strong = notDrawn(ancestor) ? null : strongSelector(ancestor, testId, scope);
    if (strong) {
      for (const candidate of own) {
        const selector = `${strong} ${candidate}`;
        if (matchesOnly(scope, selector, element)) return selector;
      }
    }
    ancestor = ancestor.parentElement;
  }

  const chain = [hopOf(element, testId, scope)];
  let current: Element | null = element;
  for (let hops = 1; hops < 4; hops++) {
    current = current.parentElement;
    if (!current || current === body || current === element.ownerDocument.documentElement) break;
    chain.unshift(notDrawn(current) ? current.localName : hopOf(current, testId, scope));
    const selector = chain.join(" > ");
    if (matchesOnly(scope, selector, element)) return selector;
  }
  return null;
}

function queryAll(scope: Document | Element, selector: string): Element[] {
  try {
    return Array.from(scope.querySelectorAll(selector));
  } catch {
    return [];
  }
}

/**
 * How a scroller is written down: a selector that matches only it, else `role "name"`, else `"window"`. A scroller that is
 * not drawn (something above it hides it, or it is `visibility: hidden` around what is drawn again) has no name and no
 * attribute to give: it is its role or its tag, and the box stays relative to it. The scroller above it is another
 * element and does not stand in for it.
 */
function describeScroller(
  scroller: Element | null,
  scope: Document | Element,
  testId: string
): string {
  if (!scroller) return "window";
  if (isHiddenElement(scroller, { aria: false })) {
    return roleOf(scroller) ?? scroller.localName;
  }
  const selector = uniqueSelector(scroller, scope, testId);
  if (selector) return selector;
  const label = labelOf(scroller);
  if (!partsOfName(label).named) return label;
  // `role "name"` is written only when no other element at all has it: a twin that does not scroll today may scroll tomorrow,
  // and with this one gone the box would be measured against it. Without a name part, the role or the tag alone cannot be
  // found again.
  const twins = sameNamed(scope, { name: label, text: "" }, (element) => element !== scroller);
  return twins !== null && twins.length === 0 ? label : (roleOf(scroller) ?? scroller.localName);
}

function scrollingElements(scope: Document | Element): Element[] {
  return queryAll(scope, "*").filter((element) => {
    const axes = overflowAxes(element);
    return SCROLLING.has(axes.x) || SCROLLING.has(axes.y);
  });
}

/**
 * The scroller an anchor was relative to, only when exactly one element is it: `"window"`; a selector that names it (a
 * test id, an id, a name or an aria-label) and matches one element; a selector of tags only (it says where, not which), only
 * when it matches one element that is drawn and scrolls now; or `role "name"` with exactly one scrolling element that has it.
 * `undefined` for anything else, so that the box is not measured against another element.
 */
function resolveScroller(
  description: string,
  scope: Document | Element,
  testId: string
): Element | "window" | undefined {
  if (description === "window") return "window";
  const found = queryAll(scope, description);
  const [only] = found;
  if (found.length === 1 && only) {
    if (!isWeakSelector(description, testId)) return only;
    const axes = overflowAxes(only);
    const scrolls = SCROLLING.has(axes.x) || SCROLLING.has(axes.y);
    return scrolls && !isHiddenElement(only, { aria: false }) ? only : undefined;
  }
  if (found.length > 1 || !partsOfName(description).named) return undefined;
  const named = scrollingElements(scope).filter(
    (element) => labelOf(element) === description && !isHiddenElement(element, { aria: false })
  );
  return named.length === 1 ? named[0] : undefined;
}

// ---------------------------------------------------------------------------------------------------------------------
// Context
// ---------------------------------------------------------------------------------------------------------------------

const LANDMARK_ROLES = new Set([
  "banner",
  "complementary",
  "contentinfo",
  "form",
  "main",
  "navigation",
  "region",
  "search",
]);

const CONTAINER_ROLES = new Set([
  ...LANDMARK_ROLES,
  "table",
  "grid",
  "treegrid",
  "list",
  "listbox",
  "menu",
  "menubar",
  "tree",
  "tablist",
  "toolbar",
  "dialog",
  "alertdialog",
  "group",
  "radiogroup",
  "article",
  "figure",
]);

/**
 * What one call of `describeElement` has worked out already, so no element is read twice and no table or heading list is
 * built twice. A cache lives for one call and is thrown away.
 */
interface ContextCache {
  containers: Map<Element, { landmark: string | null; within: string | null }>;
  /** The names of containers, which a thousand cells of one table share. */
  containerLabels: Map<Element, string>;
  headingNames: Map<Element, string | null>;
  /** The rows of each table that hold column headers, found as far as they were needed. */
  tables: Map<Element, TableHeaders>;
  headerNames: Map<Element, string | null>;
}

interface HeaderRow {
  row: Element;
  columns: { cell: Element; start: number; span: number }[];
}

/** The rows of a table, how many were looked at, and the ones among them that hold column headers. */
interface TableHeaders {
  rows: Element[];
  looked: number;
  found: HeaderRow[];
}

function newCache(): ContextCache {
  return {
    containers: new Map(),
    containerLabels: new Map(),
    headingNames: new Map(),
    tables: new Map(),
    headerNames: new Map(),
  };
}

/**
 * True for an element that names nothing around it: it is private, inside a field, not drawn, or hidden from assistive
 * technology (`aria-hidden`: it is drawn, but the browser's accessibility tree has no name for it either).
 */
function namesNothing(element: Element): boolean {
  return isPrivate(element) || isInsideValueHolder(element) || isHiddenElement(element);
}

function headingName(heading: Element, cache: ContextCache): string | null {
  if (cache.headingNames.has(heading)) return cache.headingNames.get(heading) ?? null;
  const name = namesNothing(heading)
    ? null
    : accessibleName(heading, { maxLength: 60 }) || null;
  cache.headingNames.set(heading, name);
  return name;
}

/** How many nodes back from an element the walk for its heading goes. */
const HEADING_WALK = 3000;

/**
 * The nearest heading before an element in the document, or the heading around it: a walk back through the page, at most
 * `HEADING_WALK` nodes. It is read for one element at a time: the one that is described.
 */
function nearestHeading(element: Element, cache: ContextCache): string | null {
  const doc = element.ownerDocument;
  const walker = doc.createTreeWalker(doc.body ?? doc.documentElement, 1);
  walker.currentNode = element;
  for (let steps = 0; steps < HEADING_WALK; steps++) {
    const previous = walker.previousNode() as Element | null;
    if (!previous) return null;
    if (roleOf(previous) === "heading") {
      const name = headingName(previous, cache);
      if (name) return name;
    }
  }
  return null;
}

const ROW = 'tr, [role="row"]';
const TABLE = 'table, [role="table"], [role="grid"], [role="treegrid"]';

function columnSpan(cell: Element): number {
  return (cell as HTMLTableCellElement).colSpan || 1;
}

function isCell(element: Element): boolean {
  const tag = element.localName;
  if (tag === "td" || tag === "th") return true;
  const role = element.getAttribute("role");
  return role === "cell" || role === "gridcell";
}

function cellsOf(row: Element): Element[] {
  return Array.from(row.children).filter(isCell);
}

function columnsOf(cells: Element[]): HeaderRow["columns"] {
  let start = 0;
  return cells.map((cell) => {
    const span = columnSpan(cell);
    const column = { cell, start, span };
    start += span;
    return column;
  });
}

function isColumnHeader(cell: Element): boolean {
  return (
    (cell.localName === "th" || cell.hasAttribute("role")) &&
    roleOf(cell) === "columnheader"
  );
}

/**
 * The first row of a table that holds column headers and is not `row` itself: the header row of a cell in `row`. Rows are
 * looked at one by one, and only as far as needed: a table with a header row at the top is not read to its end.
 */
function headerRowFor(
  table: Element,
  row: Element,
  cache: ContextCache
): HeaderRow | null {
  let headers = cache.tables.get(table);
  if (!headers) {
    headers = { rows: queryAll(table, ROW), looked: 0, found: [] };
    cache.tables.set(table, headers);
  }
  for (let index = 0; ; index++) {
    while (headers.found.length <= index && headers.looked < headers.rows.length) {
      const candidate = headers.rows[headers.looked++] as Element;
      const cells = cellsOf(candidate);
      if (cells.some(isColumnHeader)) {
        headers.found.push({ row: candidate, columns: columnsOf(cells) });
      }
    }
    const header = headers.found[index];
    if (!header) return null;
    if (header.row !== row) return header;
  }
}

/** The name of a column header, or `null` when it is not read: another header is never its stand-in. */
function headerName(cell: Element, cache: ContextCache): string | null {
  if (cache.headerNames.has(cell)) return cache.headerNames.get(cell) ?? null;
  const name = namesNothing(cell) ? null : accessibleName(cell, { maxLength: 40 }) || null;
  cache.headerNames.set(cell, name);
  return name;
}

function columnOf(element: Element, cache: ContextCache): string | null {
  const role = roleOf(element);
  if (role !== "cell" && role !== "gridcell") return null;
  const headers = (element.getAttribute("headers") ?? "")
    .split(/\s+/)
    .filter(Boolean);
  const doc = element.ownerDocument;
  for (const id of headers) {
    const header = doc.getElementById(id);
    if (!header) continue;
    // The header the cell names is the one it has. If that one is not read, the column has no name: no other header, one
    // that the next id names or the one at the same position, stands in for it.
    if (namesNothing(header)) return null;
    const name = accessibleName(header, { maxLength: 40 });
    if (name) return name;
  }
  const row = element.closest(ROW);
  const table = element.closest(TABLE);
  if (!row || !table) return null;
  const index = columnsOf(cellsOf(row)).find((column) => column.cell === element)
    ?.start;
  if (index === undefined) return null;
  const headerRow = headerRowFor(table, row, cache);
  const column = headerRow?.columns.find(
    (candidate) => candidate.start <= index && index < candidate.start + candidate.span
  );
  return column ? headerName(column.cell, cache) : null;
}

/** The nearest landmark and the nearest named container around an element, as `role "name"`. */
function containersOf(
  element: Element,
  cache: ContextCache
): {
  landmark: string | null;
  within: string | null;
} {
  const known = cache.containers.get(element);
  if (known) return known;
  const found = findContainers(element, cache);
  cache.containers.set(element, found);
  return found;
}

function findContainers(
  element: Element,
  cache: ContextCache
): {
  landmark: string | null;
  within: string | null;
} {
  let landmark: string | null = null;
  let within: string | null = null;
  const body = element.ownerDocument.body;
  for (
    let current = element.parentElement;
    current && current !== body && !(landmark && within);
    current = current.parentElement
  ) {
    const role = roleOf(current);
    if (!role || !CONTAINER_ROLES.has(role)) continue;
    // What is private, and what is inside a field, names no place.
    if (isPrivate(current) || isInsideValueHolder(current) || notDrawn(current)) continue;
    let named = cache.containerLabels.get(current);
    if (named === undefined) {
      named = labelOf(current, 60);
      cache.containerLabels.set(current, named);
    }
    if (!landmark && LANDMARK_ROLES.has(role)) landmark = named;
    if (!within && named !== role) within = named;
  }
  return { landmark, within };
}

function contextOf(element: Element): ElementContext {
  const cache = newCache();
  return {
    heading: nearestHeading(element, cache),
    ...containersOf(element, cache),
    column: columnOf(element, cache),
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Element
// ---------------------------------------------------------------------------------------------------------------------

/**
 * Its own test id, or the nearest one on an ancestor up to three levels up. One that looks like personal data does not
 * count, and the search goes on above it. `unique`: the test id is on this one element only, in `scope`.
 */
function testIdOf(
  element: Element,
  attributeName: string,
  scope: Document | Element,
  skip?: (element: Element) => boolean
): { id: string; inside: boolean; unique: boolean; holder: Element } | null {
  let current: Element | null = element;
  for (let level = 0; level <= 3 && current; level++) {
    const value = level > 0 && notDrawn(current) ? null : current.getAttribute(attributeName);
    if (value && usableTestId(value)) {
      const holders = queryAll(scope, attribute(attributeName, value)).filter(
        (holder) => !skip?.(holder)
      );
      return { id: value, inside: level > 0, unique: holders.length === 1, holder: current };
    }
    current = current.parentElement;
  }
  return null;
}

/** The role (or tag) in a stored name, and whether the name has a name part: `button "Save"` or `button`. */
function partsOfName(name: string): { role: string; named: boolean } {
  const at = name.indexOf(' "');
  return at === -1
    ? { role: name, named: false }
    : { role: name.slice(0, at), named: true };
}

function sameRole(element: Element, role: string): boolean {
  return (roleOf(element) ?? element.localName) === role;
}

/** The id of the element is on another element of the same tree too (a `label for` or an `aria-labelledby` may reach it). */
function hasRepeatedId(element: Element): boolean {
  const id = element.getAttribute("id");
  if (!id) return false;
  const root = element.getRootNode() as Document | Element;
  return typeof root.querySelectorAll === "function" && queryAll(root, idSelector(id)).length > 1;
}

/**
 * A control that a `label` names (around it, or `for` its id) and that has no aria name of its own. A label names the first
 * control that it reaches, so a clone put in front of it (or a second element with the same id) takes the name and the
 * original loses it: such a name says nothing about which control it was.
 */
function namedByLabel(element: Element): boolean {
  if (element.hasAttribute("aria-label") || element.hasAttribute("aria-labelledby")) return false;
  const labels = (element as HTMLInputElement).labels;
  return labels ? labels.length > 0 : false;
}

/** An ancestor with the same role: its name may be made of the text of this element, and take that name when it goes. */
function insideSameRole(element: Element, role: string): boolean {
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    if (sameRole(parent, role)) return true;
  }
  return false;
}

/** A name that holds the `[hidden]` marker, or one with no name part and no text, says nothing about which element it was. */
function saysNothing(anchor: Pick<ElementAnchor, "name" | "text">): boolean {
  return (
    anchor.name.includes(HIDDEN_TEXT) ||
    (!partsOfName(anchor.name).named && anchor.text === "")
  );
}

/**
 * The elements under `root` that have the stored role and name (and the stored text, when the name has no name part), in
 * `root`'s order. `null` when there are too many of the role to read their names.
 */
function sameNamed(
  root: Document | Element,
  anchor: Pick<ElementAnchor, "name" | "text">,
  allowed: (element: Element) => boolean
): Element[] | null {
  const { role, named } = partsOfName(anchor.name);
  const ofRole = queryAll(root, "*").filter(
    (element) => sameRole(element, role) && allowed(element)
  );
  if (ofRole.length > MAX_SAME_ROLE) return null;
  return ofRole.filter(
    (element) =>
      labelOf(element) === anchor.name &&
      (named || visibleText(element, { maxLength: MAX_TEXT }) === anchor.text)
  );
}

/**
 * Whether the described element was the only one with its role and name where the anchor will look for it again (the one
 * element that carries its ancestor's test id, when that was on one element, else the whole page). The same `sameNamed` that
 * finds it again is run on the page as it is now, so "alone when described" and "alone later" agree.
 */
function isNameUnique(
  element: Element,
  anchor: Pick<ElementAnchor, "name" | "text">,
  holder: Element | null,
  scope: Document | Element,
  skip?: (element: Element) => boolean
): boolean {
  if (
    saysNothing(anchor) ||
    hasRepeatedId(element) ||
    namedByLabel(element) ||
    insideSameRole(element, partsOfName(anchor.name).role)
  ) {
    return false;
  }
  const same = sameNamed(holder ?? scope, anchor, (candidate) => !skip?.(candidate));
  return same !== null && same.length === 1 && same[0] === element;
}

/** Makes the anchor for an element the person pointed at. */
export function describeElement(
  element: Element,
  options: DescribeOptions = {}
): ElementAnchor {
  return reading(() => describeElementOf(element, options));
}

function describeElementOf(
  element: Element,
  options: DescribeOptions
): ElementAnchor {
  const doc = element.ownerDocument;
  const scope = options.root ?? doc;
  const testId = options.testIdAttribute ?? DEFAULT_TEST_ID;
  const scroller = scrollContainerOf(element);
  // Of what is private, and of what is inside a field, no attribute is read: only the role.
  const bare = isPrivate(element) || isInsideValueHolder(element);
  const found = bare ? null : testIdOf(element, testId, scope, options.skip);
  const rect = boxOfRect(element.getBoundingClientRect());
  const anchor: ElementAnchor = {
    name: labelOf(element),
    testId: found && { id: found.id, inside: found.inside, unique: found.unique },
    id: isInShadowTree(element) ? null : stableId(element, bare, scope),
    selector: uniqueSelector(element, scope, testId),
    text: visibleText(element, { maxLength: MAX_TEXT }),
    box: toScrollerBox(rect, scroller, doc),
    windowBox: toWindowRect(rect),
    scroller: describeScroller(scroller, scope, testId),
    context: contextOf(element),
  };
  if (!bare) {
    // What the search by structure will need to know: whether nothing else shared its role and name, in the place the anchor
    // says to look (the one element that carries its ancestor's test id when that was on one element).
    const holder = found && found.inside && found.unique ? found.holder : null;
    if (isNameUnique(element, anchor, holder, scope, options.skip)) anchor.nameUnique = true;
  }
  return anchor;
}

// ---------------------------------------------------------------------------------------------------------------------
// Text
// ---------------------------------------------------------------------------------------------------------------------

const BLOCK_TAGS = new Set([
  "address",
  "article",
  "aside",
  "blockquote",
  "body",
  "br",
  "caption",
  "dd",
  "details",
  "dialog",
  "div",
  "dl",
  "dt",
  "fieldset",
  "figcaption",
  "figure",
  "footer",
  "form",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "header",
  "hr",
  "li",
  "main",
  "nav",
  "ol",
  "p",
  "pre",
  "section",
  "summary",
  "table",
  "tbody",
  "td",
  "tfoot",
  "th",
  "thead",
  "tr",
  "ul",
]);

/** The nearest block element around a node, by tag, so it does not depend on styles that a rename could change. */
function blockOf(node: Node): Element {
  let current: Element | null = asElement(node);
  while (current) {
    if (BLOCK_TAGS.has(current.localName)) return current;
    current = current.parentElement;
  }
  const doc = node.ownerDocument as Document;
  return doc.body ?? doc.documentElement;
}

/**
 * The text of a block as one string, white space collapsed, with where each character came from. A boundary between
 * blocks is one space with no block. Hidden elements, private regions and fields are not in it, so a quote taken from it
 * can never hold what must not be read.
 */
interface TextModel {
  text: string;
  nodes: Text[];
  offsets: number[];
  blocks: (Element | null)[];
  /** Text nodes that were longer than the limit: how many of their characters are in the model. */
  capped: Map<Text, number>;
}

function isBidiControl(code: number): boolean {
  return (code >= 0x202a && code <= 0x202e) || (code >= 0x2066 && code <= 0x2069);
}

/** True for a node that a shadow tree draws inside a private region or a field, wherever it is written. */
function slottedAway(node: Node): boolean {
  return (
    (node as Element | Text).assignedSlot != null &&
    (isPrivate(node) || isInValueHolder(node))
  );
}

function buildModel(
  scope: Element,
  skip?: (element: Element) => boolean
): TextModel {
  const text: string[] = [];
  const nodes: Text[] = [];
  const offsets: number[] = [];
  const blocks: (Element | null)[] = [];
  const capped = new Map<Text, number>();
  let pendingBreak = false;
  let lastSpace = true;

  const emit = (
    char: string,
    node: Text,
    offset: number,
    block: Element | null
  ) => {
    text.push(char);
    nodes.push(node);
    offsets.push(offset);
    blocks.push(block);
  };

  const visit = (node: Node) => {
    if (node.nodeType === 3) {
      const textNode = node as Text;
      if (slottedAway(textNode) || (textNode.assignedSlot && isHiddenNode(textNode, { aria: false }))) {
        pendingBreak = true;
        return;
      }
      const block = blockOf(textNode);
      const length = readableLength(textNode.data);
      if (length < textNode.data.length) capped.set(textNode, length);
      for (let index = 0; index < length; index++) {
        const char = textNode.data.charAt(index);
        // Text that would be read in another order than it is written is left out, like it is in every name.
        if (isBidiControl(textNode.data.charCodeAt(index))) continue;
        if (/\s/.test(char)) {
          if (lastSpace) continue;
          emit(" ", textNode, index, pendingBreak ? null : block);
          lastSpace = true;
          pendingBreak = false;
          continue;
        }
        if (pendingBreak) {
          if (!lastSpace) emit(" ", textNode, index, null);
          pendingBreak = false;
        }
        emit(char, textNode, index, block);
        lastSpace = false;
      }
      return;
    }
    if (node.nodeType !== 1) return;
    const element = node as Element;
    if (skipsText(element)) return;
    if (
      element.hasAttribute(PRIVATE_ATTRIBUTE) ||
      isValueHolderElement(element) ||
      isHiddenSelf(element, { aria: false }) ||
      slottedAway(element) ||
      (element.assignedSlot && isHiddenNode(element, { aria: false })) ||
      skip?.(element)
    ) {
      pendingBreak = true;
      return;
    }
    const block = BLOCK_TAGS.has(element.localName);
    if (block) pendingBreak = true;
    for (const child of shownChildren(element)) visit(child);
    if (block) pendingBreak = true;
  };

  for (const child of shownChildren(scope)) visit(child);
  return { text: text.join(""), nodes, offsets, blocks, capped };
}

/** The index of the first character at or after a boundary point. */
function indexAtOrAfter(
  model: TextModel,
  container: Node,
  offset: number
): number {
  const doc = (container.ownerDocument ?? container) as Document;
  const boundary = doc.createRange();
  boundary.setStart(container, offset);
  boundary.collapse(true);
  let low = 0;
  let high = model.nodes.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    const node = model.nodes[middle];
    const nodeOffset = model.offsets[middle];
    let before = false;
    if (node && nodeOffset !== undefined) {
      try {
        before = boundary.comparePoint(node, nodeOffset) < 0;
      } catch {
        before = false;
      }
    }
    if (before) low = middle + 1;
    else high = middle;
  }
  return low;
}

/** The characters next to a quote, up to 32 on each side, never across a block boundary. */
function neighbours(
  model: TextModel,
  start: number,
  end: number
): { prefix: string; suffix: string } {
  const startBlock = model.blocks[start];
  let from = start;
  while (
    from > 0 &&
    start - from < MAX_NEIGHBOUR &&
    model.blocks[from - 1] === startBlock
  ) {
    from--;
  }
  const endBlock = model.blocks[end - 1];
  let to = end;
  while (
    to < model.text.length &&
    to - end < MAX_NEIGHBOUR &&
    model.blocks[to] === endBlock
  ) {
    to++;
  }
  // A cut that lands inside a surrogate pair backs off one unit, so neither side starts or ends with half a character.
  if (from < start && isLowSurrogate(model.text.charCodeAt(from))) from++;
  if (to > end && isHighSurrogate(model.text.charCodeAt(to - 1))) to--;
  return {
    prefix: model.text.slice(from, start),
    suffix: model.text.slice(end, to),
  };
}

function isHighSurrogate(code: number): boolean {
  return code >= 0xd800 && code <= 0xdbff;
}

function isLowSurrogate(code: number): boolean {
  return code >= 0xdc00 && code <= 0xdfff;
}

export type RangeRefusal = "empty" | "shadow" | "private" | "field";

/**
 * Why a selection cannot be described, or `null` when it can: it is collapsed (`empty`), inside a shadow tree (`shadow`,
 * where a selection is unreliable), touches a private region (`private`) or touches a field or content-editable region
 * (`field`). Touching means either end is inside one, or one lies between the two ends.
 */
export function rangeRefusal(range: Range): RangeRefusal | null {
  if (range.collapsed) return "empty";
  const ends = [
    range.startContainer,
    range.endContainer,
    range.commonAncestorContainer,
  ];
  if (ends.some(isInShadowTree)) return "shadow";
  const common = asElement(range.commonAncestorContainer);
  // What is between the ends counts too. A light child that a shadow tree slots into a private region or a field is not
  // under it in the light tree, so a selector does not reach it: it is told by being slotted.
  const between = (
    selector: string,
    wanted: (element: Element) => boolean
  ): boolean =>
    common !== null &&
    queryAll(common, selector).some(
      (element) => wanted(element) && range.intersectsNode(element)
    );
  const slotted = (inside: (node: Node) => boolean): boolean =>
    common !== null &&
    queryAll(common, "*").some(
      (element) =>
        element.assignedSlot !== null &&
        inside(element) &&
        range.intersectsNode(element)
    );
  if (
    ends.some(isPrivate) ||
    between(`[${PRIVATE_ATTRIBUTE}]`, () => true) ||
    slotted(isPrivate)
  ) {
    return "private";
  }
  if (
    ends.some(isInValueHolder) ||
    between(`${VALUE_HOLDER_SELECTOR}, [role]`, isValueHolderElement) ||
    slotted(isInValueHolder)
  ) {
    return "field";
  }
  return null;
}

/** True when the range covers text of a node beyond the characters that were read from it (`TEXT_NODE_LIMIT`). */
function reachesPastLimit(model: TextModel, range: Range): boolean {
  for (const [node, limit] of model.capped) {
    if (!range.intersectsNode(node)) continue;
    const from = node === range.startContainer ? range.startOffset : 0;
    const to = node === range.endContainer ? range.endOffset : node.data.length;
    if (to > limit && from < node.data.length) return true;
  }
  return false;
}

function rangeBox(range: Range, fallback: Element): Rectish {
  if (typeof range.getBoundingClientRect === "function") {
    const rect = range.getBoundingClientRect();
    if (rect.width > 0 || rect.height > 0) return boxOfRect(rect);
  }
  return boxOfRect(fallback.getBoundingClientRect());
}

/**
 * Makes the anchor for a piece of selected text, or `null` when it cannot be described: see `rangeRefusal`, when the
 * selection holds no visible text, or when its block is not drawn (whatever is drawn again inside it). The quote is read
 * from the page's text with white space collapsed; the words around it (the prefix and the suffix) say which of several
 * repeats of it was meant.
 */
export function describeRange(
  range: Range,
  options: DescribeOptions = {}
): TextAnchor | null {
  return reading(() => describeRangeOf(range, options));
}

function describeRangeOf(
  range: Range,
  options: DescribeOptions
): TextAnchor | null {
  if (rangeRefusal(range)) return null;
  const common = asElement(range.commonAncestorContainer);
  if (!common) return null;
  const doc = common.ownerDocument;
  const scope = options.root ?? doc;
  const testId = options.testIdAttribute ?? DEFAULT_TEST_ID;
  const block = blockOf(common);
  // A block that is not drawn holds no text that a person saw, whatever is drawn again inside it: nothing is read from it.
  if (isHiddenElement(block, { aria: false })) return null;
  const model = buildModel(block, options.skip);

  let start = indexAtOrAfter(model, range.startContainer, range.startOffset);
  let end = indexAtOrAfter(model, range.endContainer, range.endOffset);
  while (start < end && model.text[start] === " ") start++;
  while (end > start && model.text[end - 1] === " ") end--;
  if (start >= end) return null;
  if (reachesPastLimit(model, range)) return null;
  // A range made by a program may start or end between the two halves of a surrogate pair: the quote takes the whole
  // character, so that no half of one reaches a note.
  if (
    start > 0 &&
    isLowSurrogate(model.text.charCodeAt(start)) &&
    isHighSurrogate(model.text.charCodeAt(start - 1)) &&
    model.nodes[start - 1] === model.nodes[start]
  ) {
    start--;
  }
  if (
    end < model.text.length &&
    isHighSurrogate(model.text.charCodeAt(end - 1)) &&
    isLowSurrogate(model.text.charCodeAt(end)) &&
    model.nodes[end - 1] === model.nodes[end]
  ) {
    end++;
  }

  let truncated = false;
  if (end - start > MAX_QUOTE) {
    end = start + MAX_QUOTE;
    const last = model.text.charCodeAt(end - 1);
    if (last >= 0xd800 && last <= 0xdbff) end--;
    while (end > start && model.text[end - 1] === " ") end--;
    truncated = true;
  }

  const scroller = scrollContainerOf(common, { includeSelf: true });
  const { prefix, suffix } = neighbours(model, start, end);
  // The block of the quote itself, not of the range: a triple click on a paragraph ends at the start of the next one, so
  // the range's common ancestor is the section around both, but the quote is the paragraph.
  const startBlock = model.blocks[start];
  const own = startBlock && startBlock === model.blocks[end - 1] ? startBlock : block;
  const selector =
    own === doc.body || own === doc.documentElement
      ? null
      : uniqueSelector(own, scope, testId);
  const where = rangeBox(range, own);
  const anchor: TextAnchor = {
    quote: model.text.slice(start, end),
    prefix,
    suffix,
    // A selector with no identifier in it (`p`, `main > p`) says where, not which: it is not kept.
    block: selector && !isWeakSelector(selector, testId) ? selector : null,
    box: toScrollerBox(where, scroller, doc),
    windowBox: toWindowRect(where),
    scroller: describeScroller(scroller, scope, testId),
  };
  if (truncated) anchor.truncated = true;
  // A quote is found again only if its place is the one place that agrees with it on a side (what `findQuote` asks, now, with
  // this very text), in its block, and outside it too: say so now, while the rest of the page can be looked at.
  const alone = (where: TextModel): boolean => {
    const near = nearHits(where, anchor);
    const [only] = near;
    return (
      near.length === 1 &&
      only !== undefined &&
      where.nodes[only] === model.nodes[start] &&
      where.offsets[only] === model.offsets[start]
    );
  };
  if (anchor.block && (own === block ? alone(model) : alone(buildModel(own, options.skip)))) {
    anchor.uniqueInBlock = true;
  }
  const root = scope.nodeType === 9 ? (doc.body ?? doc.documentElement) : (scope as Element);
  if (alone(buildModel(root, options.skip))) anchor.unique = true;
  return anchor;
}

// ---------------------------------------------------------------------------------------------------------------------
// Area
// ---------------------------------------------------------------------------------------------------------------------

const UNCOVERABLE_ROLES = new Set([
  "presentation",
  "none",
  "paragraph",
  "row",
  "rowgroup",
  "separator",
]);

function topElementAt(
  doc: Document,
  x: number,
  y: number,
  skip?: (element: Element) => boolean
): Element | null {
  const stack: (Element | null)[] =
    typeof doc.elementsFromPoint === "function"
      ? doc.elementsFromPoint(x, y)
      : typeof doc.elementFromPoint === "function"
        ? [doc.elementFromPoint(x, y)]
        : [];
  return stack.find((element) => element && !skip?.(element)) ?? null;
}

function insideShare(inner: Rectish, area: Box): number {
  const { left, top, width, height } = inner;
  if (width <= 0 || height <= 0) return 0;
  const overlapX = Math.min(left + width, area.x + area.w) - Math.max(left, area.x);
  const overlapY = Math.min(top + height, area.y + area.h) - Math.max(top, area.y);
  if (overlapX <= 0 || overlapY <= 0) return 0;
  return (overlapX * overlapY) / (width * height);
}

function coversOf(
  area: Box,
  scope: Document | Element,
  options: DescribeOptions
): string[] {
  const candidates: { element: Element; size: number }[] = [];
  // Every element is looked at, in one pass of cheap box reads: a cap on how many would leave the lower part of a long
  // page with nothing to cover.
  for (const element of queryAll(scope, "*")) {
    if (options.skip?.(element)) continue;
    const role = roleOf(element);
    if (!role || UNCOVERABLE_ROLES.has(role)) continue;
    const rect = element.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) continue;
    if (insideShare(rect, area) < COVER_SHARE) continue;
    candidates.push({ element, size: rect.width * rect.height });
  }
  candidates.sort((a, b) => b.size - a.size);

  const picked: Element[] = [];
  const labels: string[] = [];
  for (const { element } of candidates) {
    if (labels.length >= MAX_COVERS) break;
    if (picked.some((taken) => taken.contains(element))) continue;
    if (isPrivate(element) || isInsideValueHolder(element)) continue;
    if (isHiddenElement(element)) continue;
    if (!accessibleName(element, { maxLength: 40 })) continue;
    const label = labelOf(element, 40);
    if (labels.includes(label)) continue;
    picked.push(element);
    labels.push(label);
  }
  return labels;
}

/**
 * Makes the anchor for a rectangle drawn on the page. `box` is in window coordinates, as it was drawn. The scroller is
 * the nearest scrolling ancestor of the element under the middle of the area.
 */
export function describeArea(
  box: Box,
  root: Document | Element = document,
  options: DescribeOptions = {}
): AreaAnchor {
  return reading(() => describeAreaOf(box, root, options));
}

function describeAreaOf(
  box: Box,
  root: Document | Element,
  options: DescribeOptions
): AreaAnchor {
  const doc = documentOf(root);
  const testId = options.testIdAttribute ?? DEFAULT_TEST_ID;
  const windowBox: Box = {
    x: round(box.x),
    y: round(box.y),
    w: round(box.w),
    h: round(box.h),
  };
  const under = topElementAt(
    doc,
    box.x + box.w / 2,
    box.y + box.h / 2,
    options.skip
  );
  const scroller = under ? scrollContainerOf(under, { includeSelf: true }) : null;
  return {
    scroller: describeScroller(scroller, root, testId),
    box: toScrollerBox(
      { left: box.x, top: box.y, width: box.w, height: box.h },
      scroller,
      doc
    ),
    windowBox,
    covers: coversOf(box, root, options),
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Selectors
// ---------------------------------------------------------------------------------------------------------------------

/**
 * A selector that names nothing of its own: none of its hops has a test id, an id, a `name` or an `aria-label`. What such
 * a selector matches is "a button in a form", which says where, not which: it is structural evidence.
 */
function isWeakSelector(selector: string, testIdAttribute: string): boolean {
  // Quoted values come out first, so that a `#` or a `[name=` inside one is not taken for a hop of its own.
  const bare = selector.replace(/"(?:\\.|[^"\\])*"/g, '""');
  const named = new RegExp(
    `\\[(?:${testIdAttribute.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}|id|name|aria-label)=`
  );
  return !bare.includes("#") && !named.test(bare);
}

// ---------------------------------------------------------------------------------------------------------------------
// Finding an anchor again
// ---------------------------------------------------------------------------------------------------------------------

function commonSuffixLength(a: string, b: string): number {
  let length = 0;
  while (
    length < a.length &&
    length < b.length &&
    a[a.length - 1 - length] === b[b.length - 1 - length]
  ) {
    length++;
  }
  return length;
}

function commonPrefixLength(a: string, b: string): number {
  let length = 0;
  while (length < a.length && length < b.length && a[length] === b[length]) {
    length++;
  }
  return length;
}

/** How many characters of a side that was cut at the limit must still be the stored ones. */
const NEIGHBOUR_AGREEMENT = 8;

/**
 * Whether the words on one side of a quote are the stored ones. A side stored empty means the quote was at the edge of its
 * block, so the candidate must be at that edge too. A side stored shorter than the limit means the block ended there, so the
 * candidate's side must be exactly that text. A side that was cut at the limit needs its nearest characters to agree.
 */
function sideAgrees(stored: string, candidate: string, fromEnd: boolean): boolean {
  if (stored === "") return candidate === "";
  if (stored.length < MAX_NEIGHBOUR - 1) return candidate === stored;
  const common = fromEnd
    ? commonSuffixLength(candidate, stored)
    : commonPrefixLength(candidate, stored);
  return common >= NEIGHBOUR_AGREEMENT;
}

/**
 * Whether the quote at `at` is the place the anchor describes: **both** sides agree. One side is not enough: the same
 * words in another sentence of the same block, with the same words before them and other words after them, are another piece
 * of text.
 */
function fits(
  model: TextModel,
  at: number,
  anchor: Pick<TextAnchor, "quote" | "prefix" | "suffix">
): boolean {
  const around = neighbours(model, at, at + anchor.quote.length);
  return (
    sideAgrees(anchor.prefix, around.prefix, true) &&
    sideAgrees(anchor.suffix, around.suffix, false)
  );
}

/** Whether the quote at `at` has the stored words on at least one side. */
function agreesOnASide(
  model: TextModel,
  at: number,
  anchor: Pick<TextAnchor, "quote" | "prefix" | "suffix">
): boolean {
  const around = neighbours(model, at, at + anchor.quote.length);
  return (
    sideAgrees(anchor.prefix, around.prefix, true) ||
    sideAgrees(anchor.suffix, around.suffix, false)
  );
}

function hitsOf(model: TextModel, quote: string): number[] {
  const hits: number[] = [];
  for (
    let at = model.text.indexOf(quote);
    at !== -1;
    at = model.text.indexOf(quote, at + 1)
  ) {
    hits.push(at);
  }
  return hits;
}

/**
 * Where in the text the quote is, in a place that agrees with the anchor on at least one side. One function for both
 * `describeRange` and `findQuote`: a place that agrees on one side only is a lookalike (or the place itself, with the words
 * on its other side changed), and it must not leave another place as the only one.
 */
function nearHits(
  model: TextModel,
  anchor: Pick<TextAnchor, "quote" | "prefix" | "suffix">
): number[] {
  if (!anchor.quote) return [];
  return hitsOf(model, anchor.quote).filter((at) => agreesOnASide(model, at, anchor));
}

/**
 * The one place in `scope` that agrees with the anchor on a side, when it agrees on both, as a range. Two such places, a
 * second one that agrees on a side only, or none, is `null`: nothing is scored or compared. What is not drawn, private or a
 * field now is not found, and neither is a range with such content between its ends.
 */
function findQuote(
  anchor: TextAnchor,
  scope: Element,
  skip: ((element: Element) => boolean) | undefined
): Range | null {
  if (
    skip?.(scope) ||
    isPrivate(scope) ||
    isInValueHolder(scope) ||
    isHiddenElement(scope, { aria: false })
  ) {
    return null;
  }
  const model = buildModel(scope, skip);
  const hits = nearHits(model, anchor);
  const [chosen] = hits;
  if (hits.length !== 1 || chosen === undefined || !fits(model, chosen, anchor)) return null;
  const last = chosen + anchor.quote.length - 1;
  const startNode = model.nodes[chosen];
  const startOffset = model.offsets[chosen];
  const endNode = model.nodes[last];
  const endOffset = model.offsets[last];
  if (!startNode || !endNode || startOffset === undefined || endOffset === undefined) {
    return null;
  }
  const range = scope.ownerDocument.createRange();
  range.setStart(startNode, startOffset);
  range.setEnd(endNode, endOffset + 1);
  // The model reads across what it skips (a private region, a field), so the words may have been matched over one that was put
  // between them: such a range holds what the describe side never reads.
  return rangeRefusal(range) ? null : range;
}

/**
 * The block of the anchor is found by its selector. When it matches exactly one element the answer is in that block or
 * nowhere: the quote is found only if its place was alone in it when it was described (`uniqueInBlock`) and is alone in it
 * now. Otherwise (the block is gone, or the anchor has none) a quote is found on the page only when its place was alone on
 * the page when it was described (`unique`) and is alone now. A block that is hidden or private, or a quote repeated, is
 * `null`.
 */
function findText(
  anchor: TextAnchor,
  scope: Document | Element,
  options: DescribeOptions
): Range | null {
  const doc = documentOf(scope);
  const root = scope.nodeType === 9 ? (doc.body ?? doc.documentElement) : (scope as Element);
  if (anchor.block) {
    const blocks = queryAll(scope, anchor.block).filter((block) => !options.skip?.(block));
    const [block] = blocks;
    // A block that is still there is where the words are or are not: another copy of them elsewhere is not the place.
    if (blocks.length === 1 && block) {
      return anchor.uniqueInBlock === true ? findQuote(anchor, block, options.skip) : null;
    }
  }
  if (anchor.unique !== true) return null;
  return findQuote(anchor, root, options.skip);
}

/** The test id that the element itself had when it was described, `null` when it had none or it came from an ancestor. */
function ownTestIdOf(anchor: ElementAnchor): string | null {
  return anchor.testId && !anchor.testId.inside ? anchor.testId.id : null;
}

/**
 * The last hop of a selector (after the last space, `>`, `+` or `~` outside quotes and brackets): the compound that is
 * the target itself. A selector names the target only when this hop does (a test id, an id, `name` or `aria-label`): in
 * `section[aria-label="Filters"] > div` the label names the section, and the `div` is anything.
 */
function lastHopOf(selector: string): string {
  let hop = "";
  let last = "";
  let quote = "";
  let depth = 0;
  for (let index = 0; index < selector.length; index++) {
    const char = selector.charAt(index);
    if (quote) {
      hop += char;
      if (char === "\\" && index + 1 < selector.length) hop += selector.charAt(++index);
      else if (char === quote) quote = "";
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      hop += char;
      continue;
    }
    if (char === "[") depth++;
    else if (char === "]") depth = Math.max(0, depth - 1);
    if (depth === 0 && /[\s>+~]/.test(char)) {
      if (hop) {
        last = hop;
        hop = "";
      }
      continue;
    }
    hop += char;
  }
  return hop || last;
}

function selectorNamesTarget(selector: string, testIdAttribute: string): boolean {
  return !isWeakSelector(lastHopOf(selector), testIdAttribute);
}

/** The element has a test id of its own and the described element had another one of its own: it is another element. */
function hasOtherTestId(
  element: Element,
  anchor: ElementAnchor,
  testIdAttribute: string
): boolean {
  const own = ownTestIdOf(anchor);
  const now = element.getAttribute(testIdAttribute);
  return own !== null && now !== null && now !== "" && now !== own;
}

/** The container and the landmark are the stored ones, **a stored `null` included**: an element that was in none is not in one now. */
function containersHold(element: Element, anchor: ElementAnchor): boolean {
  const now = contextOf(element);
  return now.landmark === anchor.context.landmark && now.within === anchor.context.within;
}

/**
 * Whether an element is in the place that was described. The place only vetoes: the container and the landmark are the stored
 * ones, and the column and the heading are the stored ones when the anchor stored them (none stored is no claim).
 */
function placeHolds(element: Element, anchor: ElementAnchor): boolean {
  const now = contextOf(element);
  const was = anchor.context;
  return (
    now.landmark === was.landmark &&
    now.within === was.within &&
    (was.column === null || now.column === was.column) &&
    (was.heading === null || now.heading === was.heading)
  );
}

/**
 * Whether an element is still what the anchor described, for a candidate that an identifier or a unique name led to: the
 * stored role and name (with no name part, the stored text), no test id of its own that is another one, and the place.
 */
function stillIs(
  element: Element,
  anchor: ElementAnchor,
  testIdAttribute: string
): boolean {
  if (labelOf(element) !== anchor.name) return false;
  if (
    !partsOfName(anchor.name).named &&
    visibleText(element, { maxLength: MAX_TEXT }) !== anchor.text
  ) {
    return false;
  }
  return !hasOtherTestId(element, anchor, testIdAttribute) && placeHolds(element, anchor);
}

/**
 * The search by structure: the name that was unique when the element was described (`nameUnique`) is the only evidence, and
 * the place only vetoes. There must be exactly one element with that role and name now (in the one element that carries the
 * ancestor's test id, when that is where the name was unique); two or more is `null`, whatever tells them apart.
 */
function findByStructure(
  anchor: ElementAnchor,
  scope: Document | Element,
  allowed: (element: Element) => boolean,
  testIdAttribute: string
): Element | null {
  if (!anchor.nameUnique || saysNothing(anchor)) return null;
  let root: Document | Element = scope;
  if (anchor.testId?.inside && anchor.testId.unique) {
    const holders = queryAll(scope, attribute(testIdAttribute, anchor.testId.id)).filter(allowed);
    const [holder] = holders;
    if (holders.length !== 1 || !holder) return null;
    root = holder;
  }
  const same = sameNamed(root, anchor, allowed);
  const [only] = same ?? [];
  if (!same || same.length !== 1 || !only) return null;
  return stillIs(only, anchor, testIdAttribute) ? only : null;
}

function findElementIn(
  anchor: ElementAnchor,
  scope: Document | Element,
  options: DescribeOptions
): Element | null {
  const testId = options.testIdAttribute ?? DEFAULT_TEST_ID;
  const allowed = (element: Element) => !options.skip?.(element);
  const { role } = partsOfName(anchor.name);

  // An identifier says which element it is, so it may have moved; each needs exactly one element, and that one is then
  // checked: two or more are not told apart, and one that fails the check is not the element. None goes on to the next.
  const own = ownTestIdOf(anchor);
  if (own !== null && anchor.testId?.unique) {
    const holders = queryAll(scope, attribute(testId, own)).filter(allowed);
    const [only] = holders;
    // On one element now too: it is the element, even when what it says has changed (a status cell, a toggle, a counter).
    // The name is not checked (documented); the kind of element and the container must still be the stored ones.
    if (holders.length === 1 && only) {
      return sameRole(only, role) && containersHold(only, anchor) ? only : null;
    }
  }
  if (anchor.id) {
    const found = queryAll(scope, idSelector(anchor.id)).filter(allowed);
    const [only] = found;
    if (found.length === 1 && only) return stillIs(only, anchor, testId) ? only : null;
  }
  // A selector says which element it is only when its last hop names it; one of tags and attributes of containers says where.
  if (anchor.selector && selectorNamesTarget(anchor.selector, testId)) {
    const found = queryAll(scope, anchor.selector).filter(allowed);
    const [only] = found;
    if (found.length === 1 && only) return stillIs(only, anchor, testId) ? only : null;
  }
  return findByStructure(anchor, scope, allowed, testId);
}

function findElement(
  anchor: ElementAnchor,
  scope: Document | Element,
  options: DescribeOptions
): Element | null {
  const found = findElementIn(anchor, scope, options);
  // Whatever found it, it is what is drawn now: not hidden by anything above it, and not in a private region.
  return found && !isHiddenElement(found, { aria: false }) && !isPrivate(found)
    ? found
    : null;
}

function findArea(
  anchor: AreaAnchor,
  scope: Document | Element,
  options: DescribeOptions
): { box: Box; scroller: Element | null } | null {
  const resolved = resolveScroller(
    anchor.scroller,
    scope,
    options.testIdAttribute ?? DEFAULT_TEST_ID
  );
  if (resolved === undefined) return null;
  const scroller = resolved === "window" ? null : resolved;
  return { box: toWindowBox(anchor.box, scroller, documentOf(scope)), scroller };
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;
const isString = (value: unknown): value is string => typeof value === "string";
const isStringOrNull = (value: unknown): boolean => value === null || isString(value);
const isBoxLike = (value: unknown): boolean =>
  isObject(value) &&
  [value.x, value.y, value.w, value.h].every(
    (part) => typeof part === "number" && Number.isFinite(part)
  );

/**
 * The most characters a stored selector may have. The describe side writes at most four hops, each a test id or an id (at
 * most `MAX_IDENTIFIER_LENGTH` characters), or a tag with up to four attributes of at most 60 characters, escaped: about
 * 3,100 characters at the very most.
 */
const MAX_STORED_SELECTOR = 4096;

/** One compound of a stored selector: a tag and then ids and attributes with quoted values, or ids and attributes alone. */
const STORED_ID = "#[A-Za-z][\\w-]*";
const STORED_ATTRIBUTE = '\\[[A-Za-z_][\\w-]*="(?:[^"\\\\\\n\\r\\f]|\\\\[\\\\"]|\\\\[adc] )*"\\]';
const STORED_COMPOUND = `(?:[A-Za-z][\\w\\u0080-\\uFFFF-]*(?:${STORED_ID}|${STORED_ATTRIBUTE})*|(?:${STORED_ID}|${STORED_ATTRIBUTE})+)`;
/**
 * What the describe side writes (see `uniqueSelector`): one compound; a compound under an ancestor's test id or id
 * (`strong candidate`); or a chain of at most four hops joined by ` > `.
 */
const STORED_SELECTOR = new RegExp(
  `^${STORED_COMPOUND}(?: ${STORED_COMPOUND}| > ${STORED_COMPOUND}(?: > ${STORED_COMPOUND}){0,2})?$`
);
/** A scroller written as `role "name"` (see `describeScroller`). It is never a valid selector, so it matches nothing. */
const STORED_ROLE_NAME = /^[A-Za-z][\w-]* "[^"]*"$/;

/**
 * Whether a stored selector is one the describe side can write: tags, ids and attributes with quoted values, in at most
 * four hops, and not longer than that makes. Notes can come from another person's file and a selector runs on the reader's
 * page, so one that is longer or of another shape (`:has()`, `*`, a long chain of combinators) is not run: its anchor is
 * not found.
 */
function isStoredSelector(value: unknown): boolean {
  return isString(value) && value.length <= MAX_STORED_SELECTOR && STORED_SELECTOR.test(value);
}

/** A stored scroller: `"window"`, a selector the describe side writes, or `role "name"`. */
function isStoredScroller(value: unknown): boolean {
  return (
    value === "window" ||
    isStoredSelector(value) ||
    (isString(value) && value.length <= MAX_STORED_SELECTOR && STORED_ROLE_NAME.test(value))
  );
}

/** A stored id or test id: the describe side writes none longer than `MAX_IDENTIFIER_LENGTH`. */
const isStoredIdentifier = (value: unknown): boolean =>
  isString(value) && value.length <= MAX_IDENTIFIER_LENGTH;

/**
 * Whether stored data has the shape of an anchor of its kind: the strings, the boxes and the context that `findAnchor` reads.
 * What is looked up on the page (an element's selector, id and test id, a text's block, an area's scroller) must be what the
 * describe side writes (see `isStoredSelector`); the rest is checked by type, and what it says by what the search does
 * with it.
 */
function isWellFormed(anchor: unknown): anchor is PageAnchor {
  if (!isObject(anchor)) return false;
  if ("covers" in anchor) return isStoredScroller(anchor.scroller) && isBoxLike(anchor.box);
  if ("quote" in anchor) {
    return (
      isString(anchor.quote) &&
      isString(anchor.prefix) &&
      isString(anchor.suffix) &&
      (anchor.block === null || isStoredSelector(anchor.block)) &&
      isString(anchor.scroller) &&
      isBoxLike(anchor.box)
    );
  }
  const { context, testId } = anchor;
  return (
    isString(anchor.name) &&
    isString(anchor.text) &&
    (anchor.id === null || isStoredIdentifier(anchor.id)) &&
    (anchor.selector === null || isStoredSelector(anchor.selector)) &&
    isObject(context) &&
    isStringOrNull(context.heading) &&
    isStringOrNull(context.landmark) &&
    isStringOrNull(context.within) &&
    isStringOrNull(context.column) &&
    (testId === null || testId === undefined || (isObject(testId) && isStoredIdentifier(testId.id)))
  );
}

/**
 * Finds what an anchor pointed at on a page, which may have changed since. **It answers only when it is sure; `null` is the
 * answer to doubt**, and for every path exactly one candidate must be left after the checks:
 *
 * - an element anchor gives the element: by its test id when that was on this one element (its role and container must still
 *   be the stored ones, what it says may have changed), by an id that was on one element, by a selector whose last hop names
 *   the element, or by its role and name when nothing else had them (`nameUnique`). The last three need the stored role and
 *   name, the stored place and no test id of its own that is another one;
 * - a text anchor gives a `Range`: the quote in its block (found by its selector, which must match one element) when the
 *   words on **both** sides of it still agree, else only as the one place on the page that fits it when it was that when it
 *   was described (`unique`);
 * - an area anchor gives `{ box, scroller }`: the area in the window as it is now, worked out from where its scroller is, and
 *   that scroller (`null` for the window); `null` when the scroller is not exactly one element.
 */
export function findAnchor(
  anchor: ElementAnchor,
  root: Document | Element,
  options?: DescribeOptions
): Element | null;
export function findAnchor(
  anchor: TextAnchor,
  root: Document | Element,
  options?: DescribeOptions
): Range | null;
export function findAnchor(
  anchor: AreaAnchor,
  root: Document | Element,
  options?: DescribeOptions
): { box: Box; scroller: Element | null } | null;
export function findAnchor(
  anchor: PageAnchor,
  root: Document | Element,
  options?: DescribeOptions
): Element | Range | { box: Box; scroller: Element | null } | null;
export function findAnchor(
  anchor: PageAnchor,
  root: Document | Element,
  options: DescribeOptions = {}
): Element | Range | { box: Box; scroller: Element | null } | null {
  // An anchor is data that came from outside (a stored note): one that is not well formed is not found, it does not throw.
  // Nothing below is wrapped in a `try`: a bug in the search is a throw, and is seen.
  if (!isWellFormed(anchor)) return null;
  return reading(() => {
    if (isAreaAnchor(anchor)) return findArea(anchor, root, options);
    if (isTextAnchor(anchor)) return findText(anchor, root, options);
    return findElement(anchor, root, options);
  });
}
