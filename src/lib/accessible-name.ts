/**
 * The role and the accessible name of an element, small and without a dependency. It follows the platform's rules
 * (ARIA in HTML for the implicit roles, the accessible name computation for the name) as far as naming a thing for a
 * person or an agent needs, and no further.
 *
 * It is written for a tool that reads a live page for someone who chose to send what they point at, so it has three
 * rules the platform's own computation does not have:
 *
 * - **The value of a field is never read.** A text field, a text area, a select and a content-editable region are named
 *   by their label, and their text is left out of every other name and text. What is strictly inside a field (an image
 *   in an editable region, a span in a custom textbox) is part of its value: it has no name at all, so no `alt`, `title`
 *   or `aria-label` of it is read either.
 * - **A private region is hidden.** Inside an element that carries `data-feedback-private`, every name and text is
 *   "[hidden]"; the element is still named by its role by the callers. Both rules follow the composed tree: an element
 *   in a shadow tree inside a private region or a field counts as inside it, and so does a light child that a shadow
 *   tree slots into one.
 * - **Text is read in one place.** `textContent` and `innerText` are never used: a text area's default value is a text
 *   node, and a select's text is all of its options. Every function here and in `page-anchors` reads text through
 *   `visibleText`, which skips what must not be read, and what is not drawn: hidden elements, the body of a closed
 *   `details`, the fallback of a `canvas`, what is under `content-visibility: hidden`, the light children that a host
 *   with an open shadow tree has no slot for, and the fallback of a slot that has nodes assigned.
 */

/** The attribute an app puts on a region whose text must not leave the page. */
export const PRIVATE_ATTRIBUTE = "data-feedback-private";

/** What a private region's text is replaced by. */
export const HIDDEN_TEXT = "[hidden]";

/**
 * Elements and regions whose text is a value the person typed or chose. Native fields, content-editable regions, and
 * the roles a custom field takes. To find the fields in a subtree with `querySelectorAll`; to ask about one element use
 * `isValueHolderElement`, `isInValueHolder` or `isInsideValueHolder`, which also follow the composed tree.
 */
export const VALUE_HOLDER_SELECTOR = [
  "input",
  "textarea",
  "select",
  '[contenteditable]:not([contenteditable="false"])',
  '[role="textbox"]',
  '[role="searchbox"]',
  '[role="combobox"]',
  '[role="spinbutton"]',
].join(",");

const HOLDER_TAGS = new Set(["input", "textarea", "select"]);
const HOLDER_ROLES = new Set(["textbox", "searchbox", "combobox", "spinbutton"]);

/**
 * True when the element is a field itself: a native field, a content-editable region or a custom textbox, searchbox,
 * combobox or spinbutton. It is what `VALUE_HOLDER_SELECTOR` selects, and the role in any case and with more tokens too.
 */
export function isValueHolderElement(element: Element): boolean {
  if (HOLDER_TAGS.has(element.localName)) return true;
  const editable = element.getAttribute("contenteditable");
  if (editable !== null && editable !== "false") return true;
  const role = element.getAttribute("role");
  if (!role) return false;
  const first = role.trim().toLowerCase().split(/\s+/)[0] ?? "";
  return HOLDER_ROLES.has(first);
}

/**
 * The parent of a node in the composed tree, where it is drawn: the slot a light node is assigned to, else its parent,
 * else for the top of a shadow tree its host. `null` at the top.
 */
function composedParent(node: Node): Element | null {
  const slot = (node as Element | Text).assignedSlot;
  if (slot) return slot;
  const parent = node.parentNode;
  if (!parent) return null;
  if (parent.nodeType === 1) return parent as Element;
  return (parent as ShadowRoot).host ?? null;
}

/**
 * What one read of a page has already worked out about nodes: whether one is in a private region or a field, what its
 * role is and its computed style. See `reading`.
 */
interface ReadMemo {
  priv: WeakMap<Node, boolean>;
  holder: WeakMap<Node, boolean>;
  roles: WeakMap<Element, string | null>;
  styles: WeakMap<Element, CSSStyleDeclaration | null>;
  /** Whether something above an element, in the composed tree, keeps it from being drawn; with and without `aria-hidden`. */
  above: WeakMap<Element, boolean>;
  aboveQuote: WeakMap<Element, boolean>;
  /** For each tree (a document or a shadow root), the labels of every control in it, made in one pass. */
  labels: WeakMap<Node, Map<Element, Element[]>>;
}

let activeMemo: ReadMemo | null = null;

/**
 * Runs `read` and remembers, until it returns, what it learns about ancestors, roles and computed styles, so that a
 * thousand elements of one table do not each walk the same seven ancestors and ask the same questions again, and no
 * element's style is computed twice. It is for one synchronous read
 * of a page that does not change meanwhile (`describeElement`, `describeRange`): the answers are thrown away when `read`
 * returns, and a `reading` inside a `reading` shares the outer memory. Everything gives the same answers without it,
 * only slower.
 */
export function reading<T>(read: () => T): T {
  if (activeMemo) return read();
  activeMemo = {
    priv: new WeakMap(),
    holder: new WeakMap(),
    roles: new WeakMap(),
    styles: new WeakMap(),
    above: new WeakMap(),
    aboveQuote: new WeakMap(),
    labels: new WeakMap(),
  };
  try {
    return read();
  } finally {
    activeMemo = null;
  }
}

/** Whether a node, or an ancestor of it in the composed tree, has a property; each node is asked once per `reading`. */
function insideComposed(
  node: Node | null,
  test: (element: Element) => boolean,
  known: WeakMap<Node, boolean> | undefined
): boolean {
  const path: Node[] = [];
  let result = false;
  for (let current = node; current; current = composedParent(current)) {
    const remembered = known?.get(current);
    if (remembered !== undefined) {
      result = remembered;
      break;
    }
    path.push(current);
    if (current.nodeType === 1 && test(current as Element)) {
      result = true;
      break;
    }
  }
  if (known) for (const visited of path) known.set(visited, result);
  return result;
}

/**
 * True when the node is, or is inside, a region marked private. It walks the composed tree, so it holds for what is in a
 * shadow tree below a private element and for a light child that a shadow tree slots into a private element.
 */
export function isPrivate(node: Node | null): boolean {
  return insideComposed(node, hasPrivateMark, activeMemo?.priv);
}

function hasPrivateMark(element: Element): boolean {
  return element.hasAttribute(PRIVATE_ATTRIBUTE);
}

/**
 * True when the element is a field, or is inside one (in the composed tree): its text is a value and is never read.
 * `isInsideValueHolder` is the strict form.
 */
export function isInValueHolder(node: Node | null): boolean {
  return insideComposed(node, isValueHolderElement, activeMemo?.holder);
}

/**
 * True when the node is inside a field and is not the field itself: part of what the person typed or chose. Such a node
 * has no name, no test id and no selector.
 */
export function isInsideValueHolder(node: Node | null): boolean {
  if (!node) return false;
  const parent = composedParent(node);
  return parent !== null && isInValueHolder(parent);
}

/**
 * The computed style of an element, or `null` when there is none. Inside a `reading` an element's style is asked for once;
 * this is the only place that calls `getComputedStyle`.
 */
export function computedStyleOf(element: Element): CSSStyleDeclaration | null {
  const memo = activeMemo;
  if (memo) {
    const known = memo.styles.get(element);
    if (known !== undefined) return known;
  }
  let style: CSSStyleDeclaration | null = null;
  try {
    style = element.ownerDocument.defaultView?.getComputedStyle(element) ?? null;
  } catch {
    style = null;
  }
  memo?.styles.set(element, style);
  return style;
}

const styleOf = computedStyleOf;

/**
 * True when the element itself is hidden: the `hidden` attribute, `aria-hidden="true"` (unless `aria` is false),
 * `display: none` or, for the element's own computed style, `visibility: hidden`. It does not look at the ancestors;
 * `isHiddenElement` does.
 */
export function isHiddenSelf(
  element: Element,
  options: { aria?: boolean } = {}
): boolean {
  return hiddenSelf(element, options.aria ?? true, true);
}

function hiddenSelf(
  element: Element,
  ariaHidden: boolean,
  checkVisibility: boolean
): boolean {
  if (element.hasAttribute("hidden")) return true;
  if (ariaHidden && element.getAttribute("aria-hidden") === "true") return true;
  const style = styleOf(element);
  if (!style) return false;
  if (style.display === "none") return true;
  return (
    checkVisibility &&
    (style.visibility === "hidden" || style.visibility === "collapse")
  );
}

/**
 * True when the element is not drawn: it is hidden itself (see `isHiddenSelf`), or something above it in the **composed**
 * tree is hidden or does not draw it. The composed tree is the tree as it is drawn: an element that a shadow tree slots
 * somewhere is a child of that slot (and then of the slot's own ancestors, up through the shadow host), and the top of a
 * shadow tree is a child of its host. `display: none` is not inherited in computed style, so the ancestors are walked.
 * One walk answers every case: a hidden ancestor, the body of a closed `details`, the fallback of a `canvas` (and the
 * other elements whose content is never shown, see `skipsText`), what is under `content-visibility: hidden`, a light
 * child that a host with a shadow tree has no slot for, the fallback of a slot that has nodes assigned to it, and a
 * wrapper in a shadow tree that is itself hidden around the slot that draws the element. (`visibility` is inherited, so
 * the element's own computed style says it; the browser inherits it through the slot.) A closed shadow root cannot be
 * looked into: its host counts as drawing its light children.
 */
export function isHiddenElement(
  element: Element,
  options: { aria?: boolean } = {}
): boolean {
  const aria = options.aria ?? true;
  return hiddenSelf(element, aria, true) || hiddenAbove(element, aria);
}

/** Whether something above `node` in the composed tree hides it or does not draw it. Memoised per `reading`. */
function hiddenAbove(node: Element, aria: boolean): boolean {
  const known = aria ? activeMemo?.above : activeMemo?.aboveQuote;
  const path: Element[] = [];
  let result = false;
  for (let current: Element = node; ; ) {
    const remembered = known?.get(current);
    if (remembered !== undefined) {
      result = remembered;
      break;
    }
    path.push(current);
    const parent = composedParent(current);
    if (!parent) break;
    if (!drawnBy(parent, current) || hiddenSelf(parent, aria, false)) {
      result = true;
      break;
    }
    current = parent;
  }
  if (known) for (const visited of path) known.set(visited, result);
  return result;
}

/** Whether a text node, drawn by its composed parent, is not drawn: the parent hides it, or something above does. */
function textHidden(text: Text, aria: boolean): boolean {
  const parent = composedParent(text);
  return (
    parent !== null &&
    (!drawnBy(parent, text) ||
      hiddenSelf(parent, aria, true) ||
      hiddenAbove(parent, aria))
  );
}

/**
 * `isHiddenElement` for a node that may be text. For a node that a shadow tree slots somewhere it asks the slot and
 * everything above it; a node written in place was checked on the way down by whatever reads the page.
 */
export function isHiddenNode(node: Node, options: { aria?: boolean } = {}): boolean {
  const aria = options.aria ?? true;
  return node.nodeType === 3
    ? textHidden(node as Text, aria)
    : node.nodeType === 1 && isHiddenElement(node as Element, { aria });
}

/** The first `summary` child of a `details`: the one part of a closed `details` that is drawn. */
function firstSummary(details: Element): Element | undefined {
  return Array.from(details.children).find((child) => child.localName === "summary");
}

function contentVisibilityHidden(element: Element): boolean {
  const style = styleOf(element);
  return style !== null && style.getPropertyValue("content-visibility") === "hidden";
}

/** The nodes a slot draws instead of its own children, when it has any. */
function assignedTo(slot: Element): Node[] {
  return typeof (slot as HTMLSlotElement).assignedNodes === "function"
    ? (slot as HTMLSlotElement).assignedNodes()
    : [];
}

/**
 * Whether `parent` draws `child`, one hop of the composed tree: `parent` is where `child` is drawn (its parent, the slot
 * it is assigned to, or the host of the shadow tree it tops). The elements of `skipsText` (a `canvas`, a `template` …)
 * and `content-visibility: hidden` draw no child. For a child written in `parent`: a closed `details` draws only its
 * first `summary`; a host with an open shadow tree draws only the light children that a slot takes; a slot that has
 * nodes assigned draws those, not its own fallback children.
 */
function drawnBy(parent: Element, child: Node): boolean {
  if (skipsText(parent) || contentVisibilityHidden(parent)) return false;
  if (child.parentNode !== parent) return true;
  if (parent.localName === "details" && !parent.hasAttribute("open")) {
    return child === firstSummary(parent);
  }
  if (parent.shadowRoot && (child as Element | Text).assignedSlot == null) return false;
  if (parent.localName === "slot" && assignedTo(parent).length > 0) return false;
  return true;
}

// ---------------------------------------------------------------------------------------------------------------------
// Roles
// ---------------------------------------------------------------------------------------------------------------------

const HEADING = /^h[1-6]$/;
const SCOPING_ANCESTORS = "article, aside, main, nav, section";

const INPUT_ROLES: Record<string, string | null> = {
  "": "textbox",
  text: "textbox",
  email: "textbox",
  tel: "textbox",
  url: "textbox",
  password: "textbox",
  search: "searchbox",
  number: "spinbutton",
  checkbox: "checkbox",
  radio: "radio",
  range: "slider",
  button: "button",
  submit: "button",
  reset: "button",
  image: "button",
  hidden: null,
};

const TAG_ROLES: Record<string, string> = {
  button: "button",
  textarea: "textbox",
  nav: "navigation",
  main: "main",
  aside: "complementary",
  table: "table",
  tr: "row",
  li: "listitem",
  ul: "list",
  ol: "list",
  menu: "list",
  dialog: "dialog",
  form: "form",
  article: "article",
  figure: "figure",
  p: "paragraph",
  hr: "separator",
  progress: "progressbar",
  meter: "meter",
  output: "status",
  fieldset: "group",
  details: "group",
  optgroup: "group",
  option: "option",
  datalist: "listbox",
  thead: "rowgroup",
  tbody: "rowgroup",
  tfoot: "rowgroup",
  caption: "caption",
  dt: "term",
  dd: "definition",
  search: "search",
  // Not an ARIA role (the HTML mapping gives a summary none), but it names the thing better than the tag would.
  summary: "summary",
};

function hasNameAttribute(element: Element): boolean {
  return (
    (element.getAttribute("aria-label") ?? "").trim() !== "" ||
    (element.getAttribute("aria-labelledby") ?? "").trim() !== "" ||
    (element.getAttribute("title") ?? "").trim() !== ""
  );
}

/** A cell of a grid is a gridcell, a cell of a table a cell: by the nearest table or grid around it. */
function cellRole(element: Element): string {
  for (
    let current = element.parentElement;
    current;
    current = current.parentElement
  ) {
    const role = current.getAttribute("role");
    if (current.localName === "table") {
      const first = role?.trim().split(/\s+/)[0];
      return first === "grid" || first === "treegrid" ? "gridcell" : "cell";
    }
    if (role === "grid" || role === "treegrid") return "gridcell";
    if (role === "table") return "cell";
  }
  return "cell";
}

function headerCellRole(element: Element): string {
  const scope = element.getAttribute("scope");
  if (scope === "row" || scope === "rowgroup") return "rowheader";
  if (scope === "col" || scope === "colgroup") return "columnheader";
  if (element.closest("thead")) return "columnheader";
  const row = element.closest("tr");
  const cells = row ? Array.from(row.children) : [];
  const table = element.closest("table");
  const firstRow = table?.querySelector("tr") ?? null;
  // In the first row a header names a column; after the first cell of a later row it names the row.
  if (row && row !== firstRow && cells[0] === element) return "rowheader";
  return "columnheader";
}

/**
 * The role of an element: the first token of an explicit `role`, else the implicit role for the common elements.
 * `null` when it has none (a plain `div`, a link without an address).
 */
export function roleOf(element: Element): string | null {
  const memo = activeMemo;
  if (!memo) return computeRole(element);
  if (memo.roles.has(element)) return memo.roles.get(element) ?? null;
  const role = computeRole(element);
  memo.roles.set(element, role);
  return role;
}

function computeRole(element: Element): string | null {
  const explicit = element
    .getAttribute("role")
    ?.trim()
    .toLowerCase()
    .split(/\s+/)[0];
  if (explicit) return explicit;

  const tag = element.localName;
  if (HEADING.test(tag)) return "heading";
  if (tag === "a" || tag === "area") {
    return element.hasAttribute("href") ? "link" : null;
  }
  if (tag === "input") {
    const type = (element.getAttribute("type") ?? "").trim().toLowerCase();
    const role = type in INPUT_ROLES ? INPUT_ROLES[type] : null;
    if (
      (role === "textbox" || role === "searchbox") &&
      element.hasAttribute("list")
    ) {
      return "combobox";
    }
    return role ?? null;
  }
  if (tag === "select") {
    const size = Number(element.getAttribute("size") ?? 0);
    return element.hasAttribute("multiple") || size > 1
      ? "listbox"
      : "combobox";
  }
  if (tag === "td") return cellRole(element);
  if (tag === "th") return headerCellRole(element);
  if (tag === "section") return hasNameAttribute(element) ? "region" : null;
  if (tag === "header" || tag === "footer") {
    const scoped = element.parentElement?.closest(SCOPING_ANCESTORS);
    if (scoped) return null;
    return tag === "header" ? "banner" : "contentinfo";
  }
  if (tag === "img") {
    const alt = element.getAttribute("alt");
    return alt !== null && alt.trim() === "" ? "presentation" : "img";
  }
  return TAG_ROLES[tag] ?? null;
}

// ---------------------------------------------------------------------------------------------------------------------
// Text
// ---------------------------------------------------------------------------------------------------------------------

/**
 * The embeddings, overrides and isolates of the Unicode bidirectional algorithm. They can make text read in another order
 * than it is written (a name that looks like one thing and says another), so no text taken from a page keeps them. The
 * left-to-right and right-to-left marks stay, and so does right-to-left text.
 */
const BIDI_CONTROLS = /[\u202a-\u202e\u2066-\u2069]/g;

/** `text` without its bidirectional embeddings, overrides and isolates (the two marks are kept). */
export function stripBidiControls(text: string): string {
  return text.replace(BIDI_CONTROLS, "");
}

/** One space for every run of white space, no space at either end, no bidirectional controls. */
export function collapseWhitespace(text: string): string {
  return stripBidiControls(text).replace(/\s+/g, " ").trim();
}

/** At most this many characters are read from one text node; a megabyte of text in one node is not a name or a quote. */
export const TEXT_NODE_LIMIT = 10_000;

/** How many characters are read from a text node: all of them up to `TEXT_NODE_LIMIT`, and never half a surrogate pair. */
export function readableLength(data: string): number {
  if (data.length <= TEXT_NODE_LIMIT) return data.length;
  const last = data.charCodeAt(TEXT_NODE_LIMIT - 1);
  return last >= 0xd800 && last <= 0xdbff ? TEXT_NODE_LIMIT - 1 : TEXT_NODE_LIMIT;
}

/** At most `max` characters, the last one an ellipsis when it was cut. Never leaves half a surrogate pair. */
export function truncateText(text: string, max: number): string {
  if (text.length <= max) return text;
  let end = Math.max(0, max - 1);
  const last = text.charCodeAt(end - 1);
  if (last >= 0xd800 && last <= 0xdbff) end -= 1;
  return `${text.slice(0, end).trimEnd()}…`;
}

const SKIPPED_TAGS = new Set([
  "script",
  "style",
  "template",
  "noscript",
  "head",
  "title",
  "meta",
  "link",
  "datalist",
  // What a canvas holds is the fallback for a browser that cannot draw it: it is not shown.
  "canvas",
]);

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

/**
 * True for an element whose content is never shown as text: scripts, styles, templates, the fallback of a canvas, an SVG
 * `<title>` and `<desc>` (the title is the SVG's name, read as a name, not as text). Every reader of page text uses it,
 * so `visibleText` and the text of an anchor agree.
 */
export function skipsText(element: Element): boolean {
  if (SKIPPED_TAGS.has(element.localName)) return true;
  return element.localName === "desc" && element.namespaceURI === SVG_NAMESPACE;
}

/**
 * The child nodes of an element that are drawn, in the order they are drawn. A closed `details` shows only its summary, a
 * `canvas` none, an element with `content-visibility: hidden` none; a host with an open shadow tree shows the light
 * children that a slot takes (and nothing else of its light tree); a slot with nodes assigned shows those, not its
 * fallback. Everything that reads text goes through it, with `isHiddenElement` for the elements above.
 */
export function shownChildren(element: Element): Node[] {
  if (element.localName === "canvas" || contentVisibilityHidden(element)) return [];
  if (element.localName === "details" && !element.hasAttribute("open")) {
    const summary = firstSummary(element);
    return summary ? [summary] : [];
  }
  if (element.localName === "slot") {
    const assigned = assignedTo(element);
    if (assigned.length > 0) return assigned;
  }
  const children = Array.from(element.childNodes);
  return element.shadowRoot
    ? children.filter((child) => (child as Element | Text).assignedSlot != null)
    : children;
}

interface WalkState {
  out: string[];
  size: number;
  limit: number;
}

function push(state: WalkState, text: string) {
  state.out.push(text);
  state.size += text.length;
}

const HIDDEN_RUN = ` ${HIDDEN_TEXT} `;

function pushHidden(state: WalkState, once = false) {
  if (once && state.out[state.out.length - 1] === HIDDEN_RUN) return;
  push(state, HIDDEN_RUN);
}

function isBlockish(element: Element): boolean {
  const style = styleOf(element);
  if (!style) return false;
  const display = style.display;
  return display !== "" && !display.startsWith("inline") && display !== "contents";
}

function walk(node: Node, state: WalkState) {
  if (state.size > state.limit) return;
  if (node.nodeType === 3) {
    const text = node as Text;
    // A text node that a shadow tree slots into a private region or a field is that region's, wherever it is written.
    if (text.assignedSlot) {
      if (isPrivate(text)) {
        pushHidden(state, true);
        return;
      }
      if (isInValueHolder(text) || textHidden(text, true)) return;
    }
    push(state, text.data.slice(0, readableLength(text.data)));
    return;
  }
  if (node.nodeType !== 1) return;
  const element = node as Element;
  if (skipsText(element)) return;
  const slotted = element.assignedSlot !== null;
  if (element.hasAttribute(PRIVATE_ATTRIBUTE)) {
    pushHidden(state);
    return;
  }
  if (slotted && isPrivate(element)) {
    pushHidden(state, true);
    return;
  }
  if (hiddenSelf(element, true, true)) return;
  if (isValueHolderElement(element)) return;
  if (slotted && (isInValueHolder(element) || hiddenAbove(element, true))) return;
  if (element.localName === "br") {
    push(state, " ");
    return;
  }

  // An embedded element with a text alternative of its own gives that, not its content.
  const label = (element.getAttribute("aria-label") ?? "").trim();
  const alt =
    element.localName === "img" || element.localName === "area"
      ? (element.getAttribute("alt") ?? "").trim()
      : "";
  if (label || alt) {
    push(state, ` ${label || alt} `);
    return;
  }

  const block = isBlockish(element);
  if (block) push(state, " ");
  for (const child of shownChildren(element)) {
    walk(child, state);
  }
  if (block) push(state, " ");
}

/**
 * The text content of an element, read in the safe way: the text of fields and of content-editable regions left out,
 * every private region as "[hidden]", hidden subtrees left out, block elements separated by a space. White space is
 * not collapsed; callers do that. `includeHidden` reads the element itself even when it is hidden (what
 * `aria-labelledby` points at, the title of an SVG).
 */
function contentText(
  element: Element,
  limit: number,
  includeHidden = false
): string {
  if (isPrivate(element)) return HIDDEN_TEXT;
  if (isInValueHolder(element)) return "";
  if (!includeHidden && hiddenSelf(element, true, true)) return "";
  return childrenText(element, limit);
}

/** The text of an element's children, for an element that is known not to be private, a field or inside one. */
function childrenText(element: Element, limit: number): string {
  const state: WalkState = { out: [], size: 0, limit };
  for (const child of shownChildren(element)) walk(child, state);
  return state.out.join("");
}

/**
 * The text a person sees in an element, on one line: at most `maxLength` characters (default 120), "[hidden]" inside a
 * private region, nothing from a field, nothing from hidden elements.
 */
export function visibleText(
  element: Element,
  options: { maxLength?: number } = {}
): string {
  const maxLength = options.maxLength ?? 120;
  return reading(() =>
    truncateText(
      collapseWhitespace(contentText(element, maxLength * 3 + 200)),
      maxLength
    )
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Names
// ---------------------------------------------------------------------------------------------------------------------

const CONTENT_ROLES = new Set([
  "button",
  "cell",
  "checkbox",
  "columnheader",
  "gridcell",
  "heading",
  "link",
  "listitem",
  "menuitem",
  "menuitemcheckbox",
  "menuitemradio",
  "option",
  "radio",
  "row",
  "rowheader",
  "switch",
  "tab",
  "term",
  "definition",
  "caption",
  "tooltip",
  "treeitem",
]);

const CONTENT_TAGS = new Set([
  "label",
  "legend",
  "caption",
  "figcaption",
  "summary",
]);

const LABELABLE = new Set([
  "input",
  "textarea",
  "select",
  "button",
  "meter",
  "output",
  "progress",
]);

const PLACEHOLDER_TYPES = new Set([
  "",
  "text",
  "email",
  "tel",
  "url",
  "search",
  "password",
  "number",
]);

function namesFromContent(element: Element): boolean {
  if (CONTENT_TAGS.has(element.localName)) return true;
  const role = roleOf(element);
  return role !== null && CONTENT_ROLES.has(role);
}

/** The same set as `LABELABLE`, as a selector (an `input` of type `hidden` is not labelled). */
const LABELABLE_SELECTOR = Array.from(LABELABLE, (tag) =>
  tag === "input" ? "input:not([type=hidden])" : tag
).join(", ");

/** The control a `label` labels: the element its `for` names, else its first labelable descendant. */
function controlOf(label: Element, root: Document | ShadowRoot): Element | null {
  const target = label.getAttribute("for");
  if (target !== null) {
    const control = root.getElementById(target);
    return control && control.matches(LABELABLE_SELECTOR) ? control : null;
  }
  return label.querySelector(LABELABLE_SELECTOR);
}

/**
 * Every control of a tree with the labels that label it, in tree order. One pass over the labels: asking each control for
 * `labels` makes the browser look through the tree for every one of them, which is quadratic on a page of thousands.
 */
function labelsByControl(root: Document | ShadowRoot): Map<Element, Element[]> {
  const map = new Map<Element, Element[]>();
  for (const label of Array.from(root.querySelectorAll("label"))) {
    const control = controlOf(label, root);
    if (!control) continue;
    const known = map.get(control);
    if (known) known.push(label);
    else map.set(control, [label]);
  }
  return map;
}

function elementsLabelling(element: Element): Element[] {
  // Only a label around it, or one with `for` naming its id, can label it: with neither there is nothing to look for, and
  // no walk through the page to find that out.
  if (!element.hasAttribute("id") && !element.closest("label")) return [];
  const root = element.getRootNode();
  if (activeMemo && typeof (root as Document).getElementById === "function") {
    let map = activeMemo.labels.get(root);
    if (!map) {
      map = labelsByControl(root as Document | ShadowRoot);
      activeMemo.labels.set(root, map);
    }
    return map.get(element) ?? [];
  }
  const labels = (element as HTMLInputElement).labels;
  if (labels) return Array.from(labels);
  const wrapping = element.closest("label");
  return wrapping ? [wrapping] : [];
}

function firstChild(element: Element, tag: string): Element | null {
  for (const child of Array.from(element.children)) {
    if (child.localName === tag) return child;
  }
  return null;
}

function referenced(element: Element, id: string): Element | null {
  const root = element.getRootNode() as Document | ShadowRoot;
  return typeof root.getElementById === "function"
    ? root.getElementById(id)
    : element.ownerDocument.getElementById(id);
}

/**
 * The text of a label, a legend, a caption or a figcaption that names an element. One that is not drawn, or is hidden from
 * assistive technology (`aria-hidden`), names nothing, whether it is hidden itself or something above it is (the
 * browser's own name does without it as well); `aria-labelledby`
 * is the one way to name an element by something hidden, and it does not come here. The `title` of an SVG is never drawn
 * and is the SVG's name all the same, so it is read as it is.
 */
function partText(part: Element, limit: number): string {
  if (part.localName !== "title" && isHiddenElement(part)) return "";
  return contentText(part, limit, true);
}

function nameFrom(element: Element, limit: number): string {
  // 1. aria-labelledby. Its targets are read even when hidden; never a field's value.
  const ids = (element.getAttribute("aria-labelledby") ?? "")
    .split(/\s+/)
    .filter(Boolean);
  if (ids.length > 0) {
    const parts: string[] = [];
    for (const id of ids) {
      const target = referenced(element, id);
      if (!target) continue;
      if (isPrivate(target)) {
        parts.push(HIDDEN_TEXT);
        continue;
      }
      // What is inside a field is part of its value: it names nothing.
      if (isInsideValueHolder(target)) continue;
      const label = (target.getAttribute("aria-label") ?? "").trim();
      parts.push(label || contentText(target, limit, true));
    }
    const text = collapseWhitespace(parts.join(" "));
    if (text) return text;
  }

  // 2. aria-label.
  const ariaLabel = collapseWhitespace(element.getAttribute("aria-label") ?? "");
  if (ariaLabel) return ariaLabel;

  // 3. The element's own native source.
  const tag = element.localName;
  const type =
    tag === "input" ? (element.getAttribute("type") ?? "").trim().toLowerCase() : "";
  if (LABELABLE.has(tag) && !(tag === "input" && type === "hidden")) {
    const labelled = collapseWhitespace(
      elementsLabelling(element)
        .map((label) => partText(label, limit))
        .join(" ")
    );
    if (labelled) return labelled;
  }
  if (tag === "input") {
    if (type === "button" || type === "submit" || type === "reset") {
      // The value of these three is the button's text, not something typed.
      const value = collapseWhitespace(element.getAttribute("value") ?? "");
      if (value) return value;
    }
    if (type === "image") {
      const alt = collapseWhitespace(element.getAttribute("alt") ?? "");
      if (alt) return alt;
    }
  }
  if (tag === "img" || tag === "area") {
    const alt = collapseWhitespace(element.getAttribute("alt") ?? "");
    if (alt) return alt;
  }
  const part =
    tag === "fieldset"
      ? firstChild(element, "legend")
      : tag === "table"
        ? firstChild(element, "caption")
        : tag === "figure"
          ? firstChild(element, "figcaption")
          : tag === "svg"
            ? firstChild(element, "title")
            : null;
  if (part) {
    const text = collapseWhitespace(partText(part, limit));
    if (text) return text;
  }

  // 4. Content, for the roles that are named by it. `accessibleName` has seen that it is not private and not inside a
  // field; it may be a field itself (a button input), and a field's content is not read.
  if (namesFromContent(element) && !isValueHolderElement(element)) {
    const text = collapseWhitespace(childrenText(element, limit));
    if (text) return text;
  }

  // 5. The tooltip, then the placeholder. A placeholder is the author's hint, not the typed value.
  const title = collapseWhitespace(element.getAttribute("title") ?? "");
  if (title) return title;
  if (
    tag === "textarea" ||
    (tag === "input" && PLACEHOLDER_TYPES.has(type))
  ) {
    return collapseWhitespace(element.getAttribute("placeholder") ?? "");
  }
  return "";
}

/**
 * The accessible name of an element, on one line, at most `maxLength` characters (default 80) with an ellipsis when
 * cut. Order: `aria-labelledby`, `aria-label`, the native source (an associated label, the value of a button, `alt`, a
 * legend or caption), the content for the roles named by it, then `title` and `placeholder`. A label, legend, caption or
 * figcaption that is not drawn is not read; only what `aria-labelledby` points at is read hidden.
 *
 * Never the value of a text field, text area, select or content-editable region: those are named by their label.
 * Strictly inside one of them nothing has a name (`""`). Inside a `data-feedback-private` region the name is "[hidden]".
 */
export function accessibleName(
  element: Element,
  options: { maxLength?: number } = {}
): string {
  return reading(() => {
    if (isPrivate(element)) return HIDDEN_TEXT;
    if (isInsideValueHolder(element)) return "";
    const maxLength = options.maxLength ?? 80;
    return truncateText(nameFrom(element, maxLength * 3 + 200), maxLength);
  });
}
