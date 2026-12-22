/**
 * A property test for `findAnchor`, on pages made from a seed.
 *
 * The page shapes are the ones real apps have, taken from an independent reviewer's generator: buttons, links, role
 * buttons, icon buttons named by `aria-labelledby`, labelled fields (wrapped, or with `for`), headings, images, list
 * items, summaries and cells; cards that repeat a template two to four times; tables with a caption or an aria-label;
 * sections with headings of every level; dialogs; forms; fieldsets; details; landmarks; `display: contents`; regions named
 * by `aria-labelledby`; shadow hosts with seven templates (plain slot, named slots, a heading in the shadow tree, a hidden
 * slot, fallback content); ids that are repeated on purpose; test ids and aria-labels from a small vocabulary.
 *
 * Each seed picks one thing (an element, or a quote), describes it, and then changes the page. The answer must follow:
 *
 *  i.   only the described thing (or the quote's block), or only something that holds it, is removed or is not drawn: an
 *       anchor that has no identifier gives `null`; one that has one gives `null` or what the identifier matches. The one
 *       exception is a `unique` quote: it was the only place that fitted when it was described, so it may be found where
 *       it now fits exactly once (a block moved, or the same words and the same words around them somewhere else); it is
 *       counted, and it is never found in what is not drawn;
 *  ii.  nothing changes: the answer is the element (or the quote in its block) or `null`, never another, and it is the
 *       element when there is evidence (an identifier or a name that was unique) and the element is drawn;
 *  iii. a lookalike is put anywhere (before the target, after it, in another container, under a heading of its own), with
 *       the target kept or removed: the answer is the element or `null`, never the lookalike. After the target is removed
 *       a lookalike in the place the anchor stored cannot be told from it by any rule (a name that was unique is the only
 *       evidence); it is counted, not failed. One in another place is a failure.
 *
 * Shapes that were added because a change of the library that loosened one rule passed without them: elements that share an
 * id (twins, and two fields under one label's `for`); a lookalike that keeps the id and the test id of the element (a
 * duplicated card), or has a test id of its own that the element never had; for a quote, the same words with other words
 * around them, and two places that fit it after its block went (one with the words around it closer than the other).
 * An id or a test id counts as an identifier only if it was on one element of the page that was described: that is
 * checked here, on the page, not taken from the anchor.
 *
 * "Identifier" is what the library calls one: an own test id that was on one element, an id that was on one element, or a
 * selector with a test id, an id, a name or an aria-label in it. Those may move. Nothing else may.
 *
 * A failing seed is printed with its page: paste both into a test of its own.
 *
 * The last test counts what the others met (at least five times each, twenty with `PROPERTY_DEEP=1`), so the file is run
 * whole: with `-t` on one test it fails for that reason. To see what a change to the library does to the answers, run the
 * other tests only: `-t '^(?!.*met every)'`.
 */
import {
  describeElement,
  describeRange,
  findAnchor,
  type ElementAnchor,
  type TextAnchor,
} from "@ayasofyazilim-clomerce/ui/lib/page-anchors";

// ---------------------------------------------------------------------------------------------------------------------
// A small seeded generator: no dependency, the same pages on every run.
// ---------------------------------------------------------------------------------------------------------------------

interface Rng {
  next(): number;
  int(below: number): number;
  chance(probability: number): boolean;
  pick<T>(items: readonly T[]): T;
}

function makeRng(seed: number): Rng {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x9e3779b9) | 0;
    let t = Math.imul(state ^ (state >>> 16), 0x85ebca6b);
    t = Math.imul(t ^ (t >>> 13), 0xc2b2ae35);
    return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (below) => Math.floor(next() * below),
    chance: (probability) => next() < probability,
    pick: (items) => items[Math.floor(next() * items.length)] as (typeof items)[number],
  };
}

const LETTERS = "abcdefghijklmnopqrstuvwxyz";

/** A letter triple that stays the same for the same number: ids and test ids that are not made of digits. */
function word(n: number): string {
  return `${LETTERS[n % 26]}${LETTERS[Math.floor(n / 26) % 26]}${LETTERS[Math.floor(n / 676) % 26]}`;
}

const NAMES = ["Edit", "Save", "Edit order", "Remove", "Open", "Details", "Edit"] as const;
const HEADS = ["Billing", "Shipping", "Profile", "Billing", "Orders", "Summary"] as const;
const LABELS = ["Billing", "Shipping", "Orders", "Filters", "Orders"] as const;
const TEST_IDS = ["orders", "panel", "card", "row", "item", "list"] as const;
const STATES = ["Pending", "Paid", "Open", "Pending"] as const;
const FIELDS = ["Name", "Email address", "Quantity", "Note", "Name"] as const;

/** The shadow trees of the hosts: a plain slot, a named slot beside a default one, a heading of its own, and so on. */
const SHADOWS = [
  "<div><slot></slot></div>",
  '<div><slot name="a"></slot><hr><slot></slot></div>',
  "<section><h4>Shadow heading</h4><slot></slot></section>",
  '<div style="display:contents"><slot></slot></div>',
  "<slot></slot>",
  '<div><slot name="a">FALLBACKA</slot><slot>FALLBACKD</slot></div>',
  '<div><slot></slot></div><div hidden><slot name="a"></slot></div>',
] as const;

// ---------------------------------------------------------------------------------------------------------------------
// Element pages
// ---------------------------------------------------------------------------------------------------------------------

function elementPage(rng: Rng, dupIds: boolean): string {
  let key = 0;
  let uniq = 0;
  let labelSeq = 0;
  const mark = (kind: string) => `data-k="${key++}" data-kind="${kind}"`;
  const uid = () => word(uniq++);
  const attrsFor = () => {
    const attrs: string[] = [];
    if (rng.chance(0.28)) attrs.push(`data-testid="${rng.chance(0.3) ? "action" : `act-${uid()}`}"`);
    if (rng.chance(dupIds ? 0.25 : 0.12)) attrs.push(`id="${dupIds && rng.chance(0.6) ? "dup" : `id-${uid()}`}"`);
    if (rng.chance(0.08)) attrs.push('aria-label="Edit order"');
    if (rng.chance(0.04)) attrs.push('title="Tip"');
    return attrs.join(" ");
  };

  const leaf = (): string => {
    // Elements that share an id (and a name): after one goes, the id is on the other, and it must not be taken for the one
    // that was described. A label's `for` reaches the first element with its id, so after the first goes it reaches the
    // second one, and the name moves with it.
    if (dupIds && rng.chance(0.07)) return `<button type="button" ${mark("button")} id="dup">Twin</button>`;
    if (dupIds && rng.chance(0.05)) {
      return `<label for="twin">Alias</label> <input type="text" ${mark("input")} id="twin" value="typedvalue"> <input type="text" ${mark("input")} id="twin" value="typedvalue">`;
    }
    const roll = rng.int(16);
    const name = rng.pick(NAMES);
    if (roll < 5) return `<button type="button" ${mark("button")} ${attrsFor()}>${name}</button>`;
    if (roll < 6) return `<a href="#x" ${mark("link")} ${attrsFor()}>${name}</a>`;
    if (roll < 7) return `<span role="button" tabindex="0" ${mark("rolebutton")} ${attrsFor()}>${name}</span>`;
    if (roll < 8) {
      return `<button type="button" ${mark("iconbutton")} ${attrsFor()}><svg width="10" height="10"></svg></button>`;
    }
    if (roll < 9) {
      const id = `lbl-${uid()}`;
      return `<span id="${id}">${name}</span> <button type="button" ${mark("lblbutton")} aria-labelledby="${id}">x</button>`;
    }
    if (roll < 11) {
      const id = `f-${uid()}`;
      const label = rng.pick(FIELDS);
      const kind = rng.pick(["text", "checkbox", "select", "textarea"] as const);
      const control =
        kind === "select"
          ? `<select id="${id}" ${mark("select")}><option>One</option><option>Two</option></select>`
          : kind === "textarea"
            ? `<textarea id="${id}" ${mark("textarea")}>typed</textarea>`
            : `<input id="${id}" type="${kind}" ${mark("input")} value="typedvalue">`;
      if (rng.chance(0.35)) return `<label>${label} ${control.replace(` id="${id}"`, "")}</label>`;
      return `<label for="${id}">${label}</label>${control}`;
    }
    if (roll < 12) {
      const level = 3 + rng.int(2);
      return `<h${level} ${mark("heading")} ${attrsFor()}>${rng.pick(HEADS)}</h${level}>`;
    }
    if (roll < 13) {
      return `<img alt="${rng.pick(["Logo", "Photo", "Logo"])}" ${mark("img")} src="data:image/gif;base64,R0lGODlhAQABAAAAACw=">`;
    }
    if (roll < 14) return `<p ${mark("para")}>${rng.pick(STATES)} item</p>`;
    return `<button type="button" ${mark("button")} ${attrsFor()}>${name}</button>`;
  };

  /** One card, repeated: the copies are the same in every way a rule could see, and so are their buttons. */
  const cardTemplate = () => {
    const title = rng.pick(HEADS);
    const button = rng.pick(NAMES);
    const state = rng.pick(STATES);
    const testId = rng.chance(0.5) ? ' data-testid="card"' : "";
    return () =>
      `<article${testId}><h3 ${mark("heading")}>${title}</h3><p ${mark("para")}>${state} here</p><button type="button" ${mark("button")}>${button}</button></article>`;
  };

  const table = (): string => {
    const rows = 2 + rng.int(4);
    const withButton = rng.chance(0.6);
    const body = Array.from(
      { length: rows },
      (_, row) =>
        `<tr${rng.chance(0.35) ? ' data-testid="row"' : ""}><td ${mark("cell")}>r${row}</td><td ${mark("cell")}>${rng.pick(STATES)}</td><td ${mark("cell")}>${rng.pick(STATES)}${withButton && rng.chance(0.6) ? ` ${leaf()}` : ""}</td></tr>`
    ).join("");
    const caption = rng.chance(0.5) ? `<caption>${rng.pick(LABELS)}</caption>` : "";
    const label = !caption && rng.chance(0.6) ? ` aria-label="${rng.pick(LABELS)}"` : "";
    return `<table${label}>${caption}<thead><tr><th>Id</th><th>Status</th><th>Payment</th></tr></thead><tbody>${body}</tbody></table>`;
  };

  const block = (depth: number): string => {
    const roll = rng.int(22);
    if (depth >= 3 || roll < 4) return leaf();
    const kids = () => Array.from({ length: 1 + rng.int(3) }, () => block(depth + 1)).join("");
    if (roll < 7) {
      const level = 1 + rng.int(4);
      const heading = rng.chance(0.75) ? `<h${level}>${rng.pick(HEADS)}</h${level}>` : "";
      const label = rng.chance(0.5) ? ` aria-label="${rng.pick(LABELS)}"` : "";
      return `<section${label}>${heading}${kids()}</section>`;
    }
    if (roll < 9) return `<div ${rng.chance(0.65) ? `data-testid="${rng.pick(TEST_IDS)}"` : ""}>${kids()}</div>`;
    if (roll < 11) {
      const items = Array.from(
        { length: 2 + rng.int(3) },
        () => `<li ${mark("li")}>${rng.chance(0.4) ? `${rng.pick(HEADS)} ` : ""}${block(depth + 1)}</li>`
      ).join("");
      const tag = rng.pick(["ul", "ol"] as const);
      const testId = rng.chance(0.5) ? ` data-testid="${rng.pick(TEST_IDS)}"` : "";
      const label = rng.chance(0.3) ? ` aria-label="${rng.pick(LABELS)}"` : "";
      return `<${tag}${testId}${label}>${items}</${tag}>`;
    }
    if (roll < 12) return table();
    if (roll < 13) {
      const id = `dlg-${uid()}`;
      if (rng.chance(0.5)) {
        return `<div role="dialog" aria-labelledby="${id}"><h2 id="${id}">${rng.pick(["Confirm", "Edit"])}</h2>${kids()}</div>`;
      }
      return `<dialog open aria-label="${rng.pick(["Confirm", "Edit"])}">${kids()}</dialog>`;
    }
    if (roll < 14) return `<form aria-label="${rng.pick(LABELS)}">${kids()}</form>`;
    if (roll < 15) return `<fieldset><legend>${rng.pick(["Delivery", "Billing"])}</legend>${kids()}</fieldset>`;
    if (roll < 16) {
      return `<details${rng.chance(0.5) ? " open" : ""}><summary ${mark("summary")}>${rng.pick(HEADS)}</summary>${kids()}</details>`;
    }
    if (roll < 17) {
      const tag = rng.pick(["nav", "aside", "header", "footer"] as const);
      return `<${tag} ${rng.chance(0.7) ? `aria-label="${rng.pick(LABELS)}"` : ""}>${kids()}</${tag}>`;
    }
    if (roll < 18) {
      const template = cardTemplate();
      return Array.from({ length: 2 + rng.int(3) }, template).join("");
    }
    if (roll < 19) return `<div style="display:contents">${kids()}</div>`;
    if (roll < 21) {
      const template = rng.int(SHADOWS.length);
      const children = Array.from({ length: rng.int(3) }, () => {
        const inner = block(depth + 1);
        return rng.chance(0.4) ? `<div slot="a">${inner}</div>` : inner;
      }).join("");
      return `<div data-host="${template}">${children}</div>`;
    }
    return `<div role="region" aria-labelledby="h-${labelSeq}"><h2 id="h-${labelSeq++}">${rng.pick(HEADS)}</h2>${kids()}</div>`;
  };

  const top = Array.from({ length: 2 + rng.int(3) }, () => block(0)).join("");
  const wrapper = rng.pick(["main", "main", "div"] as const);
  const before = rng.chance(0.4) ? `<h1>${rng.pick(HEADS)}</h1>` : "";
  return `${before}<${wrapper}>${top}</${wrapper}>`;
}

// ---------------------------------------------------------------------------------------------------------------------
// Text pages
// ---------------------------------------------------------------------------------------------------------------------

const WORDS = ["amber", "birch", "cedar", "dune", "elm", "fir", "glen", "hazel"] as const;

/** Phrases that repeat (some phrases are in several blocks), inline elements inside blocks, lists, cells, sections. */
function textPage(rng: Rng): string {
  let key = 0;
  let uniq = 0;
  const pool: string[] = [];
  const phrase = (): string => {
    if (pool.length > 0 && rng.chance(0.35)) return rng.pick(pool);
    const text = Array.from({ length: 2 + rng.int(5) }, () => `${rng.pick(WORDS)}${rng.chance(0.3) ? uniq++ : ""}`).join(" ");
    pool.push(text);
    return text;
  };
  const inline = (): string =>
    Array.from({ length: 1 + rng.int(3) }, () => {
      const text = phrase();
      const roll = rng.int(8);
      if (roll === 0) return `<b>${text}</b>`;
      if (roll === 1) return `<a href="#x">${text}</a>`;
      if (roll === 2) return `<span>${text}</span>`;
      if (roll === 3) return `${text}<br>${phrase()}`;
      return text;
    }).join(rng.chance(0.5) ? " " : "");
  const attrs = () =>
    [
      rng.chance(0.15) ? `id="b-${word(uniq++)}"` : "",
      rng.chance(0.15) ? `data-testid="${rng.chance(0.5) ? "note" : `note-${word(uniq++)}`}"` : "",
    ].join(" ");
  const mk = () => `data-k="${key++}" data-kind="blk"`;
  const blk = (): string => {
    const roll = rng.int(8);
    if (roll < 4) return `<p ${mk()} ${attrs()}>${inline()}</p>`;
    if (roll < 5) return `<h2 ${mk()} ${attrs()}>${inline()}</h2>`;
    if (roll < 6) return `<blockquote ${mk()}>${inline()}</blockquote>`;
    if (roll < 7) return `<div ${mk()} ${attrs()}>${inline()}<p ${mk()}>${inline()}</p>${phrase()}</div>`;
    return `<p ${mk()}>${inline()}</p>`;
  };
  const container = (depth: number): string => {
    const roll = rng.int(10);
    const kids = () => Array.from({ length: 1 + rng.int(3) }, () => container(depth + 1)).join("");
    if (depth >= 3 || roll < 4) return blk();
    if (roll < 6) {
      const label = rng.chance(0.5) ? ` aria-label="${rng.pick(["A", "B", "A"])}"` : "";
      const heading = rng.chance(0.6) ? `<h3>${rng.pick(["One", "Two"])}</h3>` : "";
      return `<section${label}>${heading}${kids()}</section>`;
    }
    if (roll < 7) {
      const items = Array.from(
        { length: 2 + rng.int(2) },
        () => `<li ${mk()}>${inline()}${rng.chance(0.3) ? `<ul><li ${mk()}>${inline()}</li></ul>` : ""}</li>`
      ).join("");
      return `<ul>${items}</ul>`;
    }
    if (roll < 8) {
      const rows = Array.from(
        { length: 2 + rng.int(2) },
        () => `<tr><td ${mk()}>${inline()}</td><td ${mk()}>${inline()}</td></tr>`
      ).join("");
      return `<table><tbody>${rows}</tbody></table>`;
    }
    if (roll < 9) {
      return Array.from(
        { length: 2 },
        () => `<article${rng.chance(0.5) ? ' data-testid="card"' : ""}>${blk()}</article>`
      ).join("");
    }
    return `<div data-host="0">${kids()}</div>`;
  };
  const top = Array.from({ length: 2 + rng.int(3) }, () => container(0)).join("");
  return `<main>${top}</main>`;
}

function setUp(html: string) {
  document.body.innerHTML = html;
  for (const host of Array.from(document.querySelectorAll("[data-host]"))) {
    host.attachShadow({ mode: "open" }).innerHTML = SHADOWS[Number(host.getAttribute("data-host"))] ?? "";
  }
}

const byKey = (key: string) => document.querySelector(`[data-k="${key}"]`);

// ---------------------------------------------------------------------------------------------------------------------
// What the library calls an identifier, and the changes
// ---------------------------------------------------------------------------------------------------------------------

/** The last compound of a selector (after the last combinator), with quoted values blanked: the target itself. */
function lastHop(selector: string): string {
  const bare = selector.replace(/"(?:\\.|[^"\\])*"/g, '""');
  return bare.split(/\s*[>+~\s]\s*/).filter(Boolean).pop() ?? "";
}

/** A selector says which element it is only when its last hop names it: a container's label says where, not which. */
function strongSelector(selector: string): boolean {
  const hop = lastHop(selector);
  return hop.includes("#") || /\[(?:data-testid|id|name|aria-label)=/.test(hop);
}

/**
 * An id or a test id says which element it is only if it was on one element of the page that was described: the check
 * is made here, on the page, and not taken from the anchor. An anchor that stores a repeated id has no identifier.
 */
function onOneElement(attribute: "id" | "data-testid", value: string): boolean {
  return document.querySelectorAll(`[${attribute}="${value}"]`).length === 1;
}

/** The ids and test ids of the anchor that were on one element of the page when it was described (set per seed). */
let onceOnTheDescribedPage = new Set<string>();

function hasIdentifier(anchor: ElementAnchor): boolean {
  return (
    Boolean(anchor.testId && !anchor.testId.inside && anchor.testId.unique && onOneElement("data-testid", anchor.testId.id)) ||
    Boolean(anchor.id && onOneElement("id", anchor.id)) ||
    Boolean(anchor.selector && strongSelector(anchor.selector))
  );
}

function matchesIdentifier(found: Element, anchor: ElementAnchor): boolean {
  if (anchor.id && onceOnTheDescribedPage.has(`id=${anchor.id}`) && found.id === anchor.id) return true;
  if (
    anchor.testId &&
    !anchor.testId.inside &&
    onceOnTheDescribedPage.has(`data-testid=${anchor.testId.id}`) &&
    found.getAttribute("data-testid") === anchor.testId.id
  ) {
    return true;
  }
  if (anchor.selector && strongSelector(anchor.selector)) {
    try {
      return found.matches(anchor.selector);
    } catch {
      return false;
    }
  }
  return false;
}

/** Whether an element is drawn, worked out from the page's shapes alone (not from the library): the composed tree. */
function drawn(element: Element): boolean {
  let node: Node | null = element;
  while (node) {
    if (node.nodeType === 1) {
      const current = node as HTMLElement;
      if (current.hasAttribute("hidden") || current.style.display === "none") return false;
      if (current.style.visibility === "hidden" || current.style.contentVisibility === "hidden") return false;
      const parent = current.parentElement;
      if (parent && parent.localName === "details" && !(parent as HTMLDetailsElement).open) {
        const first = Array.from(parent.children).find((child) => child.localName === "summary");
        if (current !== first) return false;
      }
    }
    const slot: HTMLSlotElement | null = (node as Element | Text).assignedSlot;
    if (slot) {
      node = slot;
      continue;
    }
    const parent: Node | null = node.parentNode;
    if (parent && parent.nodeType === 11) {
      node = (parent as ShadowRoot).host;
      continue;
    }
    // A light child of a host that no slot takes is not drawn.
    if (parent && parent.nodeType === 1 && (parent as Element).shadowRoot && node.nodeType === 1) return false;
    node = parent;
  }
  return true;
}

const STRUCTURE = new Set(["TD", "TH", "TR", "TBODY", "THEAD", "LI", "CAPTION", "OPTION", "SUMMARY", "LEGEND"]);

const HIDES = [
  "hidden",
  "none",
  "visibility",
  "cvhidden",
  "details",
  "shadowHidden",
  "shadowNone",
  "shadowDetails",
  "private",
] as const;
type Hide = (typeof HIDES)[number];

/** `element` is not drawn (or is private) from now on. Returns how it was done. */
function hide(element: Element, how: Hide): Hide {
  let used = how;
  if ((used.startsWith("shadow") || used === "details") && STRUCTURE.has(element.tagName)) used = "hidden";
  const style = (element as HTMLElement).style;
  if (used === "hidden") element.setAttribute("hidden", "");
  else if (used === "none") style.display = "none";
  else if (used === "visibility") style.visibility = "hidden";
  else if (used === "cvhidden") style.setProperty("content-visibility", "hidden");
  else if (used === "private") element.setAttribute("data-feedback-private", "");
  else if (used === "details") {
    const details = document.createElement("details");
    details.innerHTML = "<summary>More</summary>";
    element.replaceWith(details);
    details.append(element);
  } else {
    const host = document.createElement("div");
    element.replaceWith(host);
    const inner =
      used === "shadowHidden"
        ? "<div hidden><slot></slot></div>"
        : used === "shadowNone"
          ? '<div style="display:none"><slot></slot></div>'
          : "<details><slot></slot></details>";
    host.attachShadow({ mode: "open" }).innerHTML = inner;
    host.append(element);
  }
  return used;
}

function chain(element: Element): Element[] {
  const result: Element[] = [];
  for (let current: Element | null = element; current && current !== document.body; current = current.parentElement) {
    result.push(current);
  }
  return result;
}

/** A copy with what could name it taken off (ids, test ids, keys). */
function lookalikeOf(element: Element, keepMarks = false): Element {
  const clone = element.cloneNode(true) as Element;
  for (const node of [clone, ...Array.from(clone.querySelectorAll("*"))]) {
    // A duplicated card keeps the id and the test id of what it was copied from, on the copy itself.
    if (!(keepMarks && node === clone)) {
      node.removeAttribute("id");
      node.removeAttribute("data-testid");
    }
    node.removeAttribute("data-k");
  }
  clone.setAttribute("data-k", "clone");
  return clone;
}

const NOT_A_PLACE = new Set(["OPTION", "TR", "TD", "TH", "TBODY", "THEAD", "LI", "SUMMARY", "LEGEND", "CAPTION", "HEAD"]);

/** Where a lookalike goes: before or after any element that does not hold the target. */
function putLookalike(rng: Rng, target: Element, clone: Element): "before target" | "after target" | "elsewhere" | "under a heading" {
  const roll = rng.int(4);
  // A second field inside the label of the first would take the label (a label names its first control): that moves a
  // name, and is not a lookalike of the page that was described. Beside such a target, the copy goes elsewhere.
  const beside = !NOT_A_PLACE.has(target.tagName) && target.parentElement?.localName !== "label";
  if (roll === 0 && beside) {
    target.before(clone);
    return "before target";
  }
  if (roll === 1 && beside) {
    target.after(clone);
    return "after target";
  }
  const places = Array.from(document.body.querySelectorAll("*")).filter(
    (candidate) => !target.contains(candidate) && !NOT_A_PLACE.has(candidate.tagName) && candidate.localName !== "slot"
  );
  const place = places.length > 0 ? rng.pick(places) : target;
  if (roll === 3 && place !== target) {
    // A container with a heading of its own, as a lookalike of what is described has when it is somewhere else.
    const section = document.createElement("section");
    section.innerHTML = "<h2>Archive</h2>";
    section.append(clone);
    if (rng.chance(0.5)) place.before(section);
    else place.after(section);
    return "under a heading";
  }
  if (rng.chance(0.5)) place.before(clone);
  else place.after(clone);
  return "elsewhere";
}

// ---------------------------------------------------------------------------------------------------------------------
// The seeds
// ---------------------------------------------------------------------------------------------------------------------

/** The kinds of target, in the order the seeds ask for them. */
const KINDS = [
  "button",
  "link",
  "rolebutton",
  "iconbutton",
  "lblbutton",
  "input",
  "lblbutton",
  "select",
  "textarea",
  "heading",
  "img",
  "li",
  "summary",
  "cell",
  "para",
  "select",
  "textarea",
  "summary",
  "button",
  "cell",
  "select",
  "textarea",
  "summary",
  "rolebutton",
  "iconbutton",
  "lblbutton",
  "link",
  "textarea",
  "textarea",
  "img",
  "img",
  "select",
  "select",
  "summary",
] as const;

// The default run is about two minutes. `PROPERTY_DEEP=1` runs the pages a reviewer's run was made of (640 and 300 seeds, about
// five minutes), where every shape is met at least twenty times: run it after a change to a rule of `findAnchor`.
const DEEP = process.env.PROPERTY_DEEP === "1";
const ELEMENT_SEEDS = DEEP ? 640 : 240;
const TEXT_SEEDS = DEEP ? 300 : 120;
const FLOOR = DEEP ? 20 : 5;
const CHUNKS = 3;

/** How often each risky configuration came up: a property that never meets one proves nothing. */
const seen: Record<string, number> = {};
const count = (what: string) => (seen[what] = (seen[what] ?? 0) + 1);

function failure(seed: number, html: string, what: string, detail: string): Error {
  return new Error(`seed ${seed}: ${what}\n${detail}\npage: ${html}`);
}

const text = (node: Element | Range | null) => (node ? (node as Range | Element).toString().slice(0, 120) : "nothing");
const outer = (node: Element | null) => (node ? node.outerHTML.slice(0, 200) : "nothing");

function checkElementSeed(seed: number) {
  const html = elementPage(makeRng(seed), seed % 2 === 0);
  const rng = makeRng(seed * 7919 + 13);
  setUp(html);
  // Each seed asks for one kind of target in turn, so that the rare kinds (a select, an icon button) are met as often as the
  // common ones; a page without that kind gives any other target.
  const wanted = KINDS[seed % KINDS.length];
  const everything = Array.from(document.querySelectorAll("[data-k]"));
  const ofKind = everything.filter((element) => element.getAttribute("data-kind") === wanted);
  const targets = ofKind.length > 0 ? ofKind : everything.filter((element) => element.getAttribute("data-kind") !== "para");
  if (targets.length === 0) return;
  // Elements whose id is on another element too (a twin, or the two fields of one label): the ids that are not identifiers.
  const twins = everything.filter((element) => element.id === "dup" || element.id === "twin");
  // Elements with a test id of their own: a copy with another one of its own is made of them below.
  const owning = everything.filter((element) => element.hasAttribute("data-testid") && element.getAttribute("data-kind") !== "para");
  const chosen =
    twins.length > 1 && rng.chance(0.4)
      ? rng.pick(twins)
      : owning.length > 0 && rng.chance(0.2)
        ? rng.pick(owning)
        : rng.pick(targets);
  const key = chosen.getAttribute("data-k") as string;
  const kind = chosen.getAttribute("data-kind") as string;
  const anchor = describeElement(chosen);
  onceOnTheDescribedPage = new Set<string>();
  if (anchor.id && onOneElement("id", anchor.id)) onceOnTheDescribedPage.add(`id=${anchor.id}`);
  if (anchor.testId && onOneElement("data-testid", anchor.testId.id)) onceOnTheDescribedPage.add(`data-testid=${anchor.testId.id}`);
  const identified = hasIdentifier(anchor);
  const flagged = anchor.nameUnique === true;
  const evidence = identified || flagged;
  const target = () => byKey(key) as Element;
  const fail = (what: string, detail = "") =>
    failure(seed, html, `${what} (target ${key}, ${kind})`, `${detail}\nanchor: ${JSON.stringify(anchor)}`);

  count(`kind ${kind}`);
  if (twins.includes(chosen)) count("target shares its id with another element");
  if (!evidence) count("no evidence");
  if (flagged && !identified) count("name unique, no identifier");
  if (identified) count("identifier");
  if (anchor.id) count("id kept");
  if (flagged && anchor.testId?.inside && anchor.testId.unique) count("name unique inside a holder");
  if (anchor.testId?.inside && !flagged) count("ancestor test id, name not unique");
  if (!flagged && !identified && document.querySelectorAll("[data-kind=button]").length > 0) {
    // Another element with the same role and name, in a place that tells them apart by heading or by container.
    count("same name elsewhere");
  }
  if (document.querySelectorAll('[id="dup"]').length > 1) count("repeated id on the page");
  if (target().closest("[data-host]")) count("in a shadow host");
  if (target().closest("article")) count("in a repeated card");

  // ii. Nothing changes: the element when there is evidence and it is drawn, else nothing; never another element.
  {
    const found = findAnchor(anchor, document);
    const expected = evidence && drawn(target()) ? target() : null;
    if (found !== expected) {
      throw fail("unchanged page", `expected ${expected ? "the element" : "nothing"}, got ${outer(found)}`);
    }
    if (found) count("found on the unchanged page");
  }

  // i. Only the target goes, or an element that holds it.
  for (const how of ["target", "ancestor"] as const) {
    setUp(html);
    const above = chain(target());
    const victim = how === "target" ? target() : (above[Math.min(above.length - 1, 1 + rng.int(Math.max(1, above.length - 1)))] as Element);
    if (victim === document.body) continue;
    victim.remove();
    const found = findAnchor(anchor, document);
    if (found && !(identified && matchesIdentifier(found, anchor))) {
      throw fail(`removed ${how} (${victim.tagName})`, `found ${outer(found)}`);
    }
    count(`removed ${how}${evidence ? "" : ", no evidence"}${flagged && !identified ? ", name unique" : ""}`);
  }

  // i. It, or something above it, is not drawn or private. Every seed tries three of the nine ways.
  for (const offset of [0, 3, 6]) {
    setUp(html);
    const above = chain(target());
    const level = above[rng.int(above.length)] as Element;
    const way = HIDES[(seed + offset) % HIDES.length] as Hide;
    // `content-visibility: hidden` on the element itself skips its content, not its box: the element is still there.
    const done = hide(level, level === target() && way === "cvhidden" ? "hidden" : way);
    const found = findAnchor(anchor, document);
    if (found === target()) throw fail(`hidden (${done}, level ${above.indexOf(level)})`, `found the element: ${outer(found)}`);
    if (found && !(identified && matchesIdentifier(found, anchor))) {
      throw fail(`hidden (${done}, level ${above.indexOf(level)})`, `found another element: ${outer(found)}`);
    }
    count(`hidden ${done}`);
  }

  // iii. A lookalike, anywhere, with the target kept and with the target removed.
  for (const mode of ["keep", "remove"] as const) {
    setUp(html);
    // One time in three the lookalike is a copy that keeps the id and the test id of the element: two elements with the
    // same mark. The mark then says nothing, with the target kept; with it removed the copy is the one element with it.
    // (Not for a field: a label's `for` reaches the first element with the id, so a copy put before it takes the name.)
    const field = ["input", "select", "textarea"].includes(kind);
    const twin = rng.chance(1 / 3) && !field && (target().id !== "" || target().hasAttribute("data-testid"));
    const clone = lookalikeOf(target(), twin);
    // Half of the time, for an element that had a test id of its own, the copy has another test id of its own: it is not the
    // element, whatever the name and the place say (an element with no test id at all is not known to be another one).
    const marked = !twin && anchor.testId !== null && !anchor.testId.inside && rng.chance(1 / 2);
    if (marked) clone.setAttribute("data-testid", "other-mark");
    const where = putLookalike(rng, target(), clone);
    if (mode === "remove") target().remove();
    const found = findAnchor(anchor, document);
    if (mode === "keep" && twin && found === clone) {
      throw fail(`lookalike ${where}, target kept, with the same marks`, `found the copy, which has the same id or test id: ${outer(found)}`);
    }
    if (twin) count(`copy with the same marks, target ${mode === "keep" ? "kept" : "removed"}`);
    if (marked) count(`copy with a test id of its own, target ${mode === "keep" ? "kept" : "removed"}`);
    const isIdentified = found !== null && identified && matchesIdentifier(found, anchor);
    if (marked && found === clone && !isIdentified) {
      throw fail(`lookalike ${where}, target ${mode === "keep" ? "kept" : "removed"}, with a test id of its own`, `found the copy: ${outer(found)}`);
    }
    if (mode === "keep" && found && found !== target() && !isIdentified) {
      throw fail(`lookalike ${where}, target kept`, `found ${found === clone ? "the lookalike" : "another element"}: ${outer(found)}`);
    }
    if (mode === "remove" && found && !isIdentified) {
      let samePlace = false;
      if (found === clone) {
        const around = describeElement(clone).context;
        const stored = anchor.context;
        samePlace =
          around.within === stored.within &&
          around.landmark === stored.landmark &&
          (stored.column === null || around.column === stored.column) &&
          (stored.heading === null || around.heading === stored.heading);
      }
      if (!samePlace || !flagged) {
        throw fail(
          `lookalike ${where}, target removed`,
          `found ${found === clone ? "the lookalike (in another place than the anchor says)" : "another element"}: ${outer(found)}`
        );
      }
      count("lookalike in the stored place, target removed: not told apart by any rule");
    }
    count(`lookalike ${where}, target ${mode === "keep" ? "kept" : "removed"}`);
    if (mode === "remove" && flagged && !identified && where === "under a heading") count("lookalike under another heading, name unique");
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Text
// ---------------------------------------------------------------------------------------------------------------------

function textNodesOf(root: Element): Text[] {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const result: Text[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if ((node as Text).data.trim()) result.push(node as Text);
  }
  return result;
}

function blockOf(node: Node): Element | null {
  let element: Element | null = node.nodeType === 1 ? (node as Element) : node.parentElement;
  while (element && element.getAttribute("data-kind") !== "blk") element = element.parentElement;
  return element;
}

const RANGES = ["within", "word", "inline", "contents", "triple", "tripleElement", "tripleParent", "twoBlocks"] as const;
type RangeKind = (typeof RANGES)[number];

function makeRange(rng: Rng, kind: RangeKind, block: Element): Range | null {
  const nodes = textNodesOf(block);
  const first = nodes[0];
  const last = nodes[nodes.length - 1];
  if (!first || !last) return null;
  const range = document.createRange();
  const own = nodes.filter((node) => blockOf(node) === block);
  const pickNode = (list: Text[]) => rng.pick(list.length > 0 ? list : nodes);
  if (kind === "within") {
    const node = pickNode(own);
    const length = node.data.length;
    const from = rng.int(length);
    range.setStart(node, from);
    range.setEnd(node, Math.min(length, from + 1 + rng.int(length - from)));
  } else if (kind === "word") {
    const node = pickNode(own);
    const words = Array.from(node.data.matchAll(/\S+/g));
    const one = words.length > 0 ? rng.pick(words) : null;
    if (!one) return null;
    range.setStart(node, one.index);
    range.setEnd(node, one.index + one[0].length);
  } else if (kind === "inline") {
    range.setStart(first, rng.int(first.data.length));
    range.setEnd(last, 1 + rng.int(last.data.length));
  } else if (kind === "contents") {
    range.selectNodeContents(block);
  } else if (kind === "twoBlocks") {
    const all = Array.from(document.querySelectorAll("[data-kind=blk]"));
    const other = all[all.indexOf(block) + 1];
    if (!other) return null;
    const otherNodes = textNodesOf(other);
    if (otherNodes.length === 0) return null;
    const a = pickNode(own);
    const b = rng.pick(otherNodes);
    range.setStart(a, rng.int(a.data.length));
    range.setEnd(b, 1 + rng.int(b.data.length));
  } else {
    // A triple click: from the start of the block to the start of whatever comes next.
    range.setStart(first, 0);
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let next: Text | null = null;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const position = block.compareDocumentPosition(node);
      if ((node as Text).data.trim() && !(position & Node.DOCUMENT_POSITION_CONTAINED_BY) && position & Node.DOCUMENT_POSITION_FOLLOWING) {
        next = node as Text;
        break;
      }
    }
    if (!next) range.setEnd(last, last.data.length);
    else if (kind === "triple") range.setEnd(next, 0);
    else if (kind === "tripleElement") range.setEnd(blockOf(next) ?? (next.parentElement as Element), 0);
    else {
      const parent = block.parentNode as Node;
      range.setEnd(parent, Array.prototype.indexOf.call(parent.childNodes, block) + 1);
    }
  }
  return range;
}

const squeezed = (value: string) => value.replace(/\s+/g, "");

/**
 * Whether the words on one side of a quote are the stored ones, written here from the rules in the plan and not taken from
 * the library: a side stored empty means the edge of the block; one shorter than the limit means the block ended there, so
 * the candidate's side is the same text; one cut at the limit needs its nearest eight characters to agree.
 */
function sideIs(stored: string, candidate: string, fromEnd: boolean): boolean {
  if (stored === "") return candidate === "";
  if (stored.length < 31) return candidate === stored;
  const eight = Math.min(8, stored.length, candidate.length);
  if (eight < 8) return false;
  return fromEnd ? candidate.slice(-8) === stored.slice(-8) : candidate.slice(0, 8) === stored.slice(0, 8);
}

/**
 * Whether the page that was described had another drawn place that fits the quote, worked out here from the page's text
 * alone and not taken from the anchor: a leaf block, not the block of the quote and not one that holds it or is held by
 * it, with the quote in it and the words on **both** sides the stored ones (see `sideIs`). An anchor that says `unique`
 * while this is true is wrong, whatever else the page does afterwards.
 */
function hadTwin(anchor: TextAnchor, own: Element | null): boolean {
  // White space is collapsed, not removed: "elm dune" and "elmdune" are not the same words.
  const flat = (value: string) => value.replace(/\s+/g, " ");
  const quote = flat(anchor.quote);
  for (const block of Array.from(document.querySelectorAll("[data-kind=blk]"))) {
    if (block === own || (own && (own.contains(block) || block.contains(own)))) continue;
    if (block.querySelector("[data-kind=blk]") || !drawn(block)) continue;
    // A line break ends what comes before and after a quote, as a block does.
    const copy = block.cloneNode(true) as Element;
    copy.querySelectorAll("br").forEach((lineBreak) => lineBreak.replaceWith("¦"));
    const content = flat(copy.textContent ?? "").trim();
    for (let at = content.indexOf(quote); at !== -1; at = content.indexOf(quote, at + 1)) {
      const left = content.slice(Math.max(0, at - 32), at);
      const right = content.slice(at + quote.length, at + quote.length + 32);
      const before = left.includes("¦") ? left.slice(left.lastIndexOf("¦") + 1) : left;
      const after = right.includes("¦") ? right.slice(0, right.indexOf("¦")) : right;
      if (sideIs(anchor.prefix, before, true) && sideIs(anchor.suffix, after, false)) return true;
    }
  }
  return false;
}

function checkTextSeed(seed: number) {
  const html = textPage(makeRng(seed + 555));
  const rng = makeRng(seed * 104729 + 7);
  setUp(html);
  const blocks = Array.from(document.querySelectorAll("[data-kind=blk]"));
  if (blocks.length === 0) return;
  for (let round = 0; round < 2; round++) {
    setUp(html);
    const block = rng.pick(Array.from(document.querySelectorAll("[data-kind=blk]")));
    const key = block.getAttribute("data-k") as string;
    const kind = rng.pick(RANGES);
    const range = makeRange(rng, kind, block);
    if (!range) continue;
    const anchor = describeRange(range) as TextAnchor | null;
    if (!anchor) {
      count("quote refused");
      continue;
    }
    const startBlock = blockOf(range.startContainer);
    const startKey = startBlock?.getAttribute("data-k") ?? key;
    const whole = !anchor.prefix && !anchor.suffix;
    const fail = (what: string, detail = "") =>
      failure(seed, html, `${what} (block ${key}, ${kind}, ${whole ? "whole block" : "partial"})`, `${detail}\nanchor: ${JSON.stringify(anchor)}`);
    count(whole ? "whole block" : "partial quote");
    if (anchor.block !== null) count("block selector");
    if (anchor.unique) count(whole ? "unique whole block" : "unique partial quote");
    if (!anchor.unique && anchor.block === null) count("no selector, not unique");
    if (!anchor.unique && !whole) count("partial quote that fitted another place");
    if (block.closest("[data-host]")) count("quote in a shadow host");
    const start = () => byKey(startKey) as Element;
    const twin = hadTwin(anchor, startBlock);
    if (twin) count("a twin was drawn when the quote was described");

    // ii. Nothing changes: the quote in its own block, or nothing; with `unique` it is found.
    {
      const found = findAnchor(anchor, document) as Range | null;
      if (found) {
        if (squeezed(found.toString()) !== squeezed(anchor.quote)) throw fail("unchanged page", `found other text: "${text(found)}"`);
        const foundBlock = blockOf(found.startContainer);
        if (startBlock && foundBlock !== startBlock && !startBlock.contains(found.startContainer) && !(foundBlock && foundBlock.contains(startBlock))) {
          throw fail("unchanged page", `found the quote in another block: "${text(found)}"`);
        }
        count("quote found on the unchanged page");
      } else if (anchor.unique) {
        throw fail("unchanged page", "a unique quote was not found");
      }
    }

    // i. Its block goes: the same words in another block are another piece of text, with or without an identifier.
    {
      setUp(html);
      start().remove();
      const found = findAnchor(anchor, document) as Range | null;
      // Only a quote that was the one place on the page may be found where it now fits: nothing else was ever a candidate.
      if (found && !anchor.unique) throw fail("block removed", `found "${text(found)}"`);
      if (found && twin) throw fail("block removed, and the quote had a twin when it was described", `found "${text(found)}"`);
      if (found) count("unique quote fits one other place after its block went");
      count("block removed");
    }

    // i. Its block, or something above it, is not drawn or private.
    for (const offset of [0, 4]) {
      setUp(html);
      const above = chain(start());
      const level = above[rng.int(above.length)] as Element;
      const done = hide(level, HIDES[(seed + offset) % HIDES.length] as Hide);
      const found = findAnchor(anchor, document) as Range | null;
      // What is not drawn is never found. A unique quote may fit one other place now (counted, like the lookalike).
      if (found && (!anchor.unique || level.contains(found.startContainer))) throw fail(`hidden (${done})`, `found "${text(found)}"`);
      if (found && twin) throw fail(`hidden (${done}), and the quote had a twin when it was described`, `found "${text(found)}"`);
      if (found) count("unique quote fits one other place after its block was hidden");
      count(`text hidden ${done}`);
    }

    // iii. A copy of its block elsewhere, with the block kept and with the block removed.
    for (const mode of ["keep", "remove"] as const) {
      setUp(html);
      const clone = lookalikeOf(start());
      const places = Array.from(document.body.querySelectorAll("p, h2, blockquote, li, section, article")).filter(
        (candidate) => !start().contains(candidate) && !candidate.closest("table")
      );
      const place = places.length > 0 ? rng.pick(places) : null;
      if (!place) continue;
      if (rng.chance(0.5)) place.before(clone);
      else place.after(clone);
      if (mode === "remove") start().remove();
      const found = findAnchor(anchor, document) as Range | null;
      if (found && clone.contains(found.startContainer)) {
        // Two blocks read as one quote only while they are neighbours: a copy put between them breaks the original's
        // quote, and the copy and the block after it are then the one place that reads like it.
        if (mode === "keep" && !(kind === "twoBlocks" && anchor.unique)) {
          throw fail("copy elsewhere, block kept", `found the copy: "${text(found)}"`);
        }
        if (mode === "keep") count("a quote across two blocks now reads in the copy: it is unique");
        // The block is gone, and a copy is the one place that fits: it is the quote only for a unique quote (the copy
        // carries no identifier, but a block selector made of tags and an aria-label can still match it).
        const byBlock = anchor.block !== null && clone.matches(anchor.block);
        if (!anchor.unique && !byBlock) throw fail("copy elsewhere, block removed", `found the copy: "${text(found)}"`);
        if (twin && !byBlock) throw fail("copy elsewhere, block removed, and the quote had a twin when it was described", `found the copy: "${text(found)}"`);
        count("copy found after the block went: unique quote or the block's selector");
      }
      count(`text copy elsewhere, block ${mode === "keep" ? "kept" : "removed"}`);
    }

    // iii. The same words with other words around them are another piece of text, with the block kept and with it removed.
    for (const mode of ["keep", "remove"] as const) {
      setUp(html);
      const place = rng.pick(
        Array.from(document.body.querySelectorAll("p, h2, blockquote, li, section, article")).filter(
          (candidate) => !start().contains(candidate) && !candidate.closest("table")
        ).concat(document.body)
      );
      const other = document.createElement("p");
      other.setAttribute("data-k", "other");
      other.textContent = `§1 ${anchor.quote} §2`;
      if (place === document.body || rng.chance(0.5)) {
        if (place === document.body) place.append(other);
        else place.before(other);
      } else {
        place.after(other);
      }
      if (mode === "remove") start().remove();
      const found = findAnchor(anchor, document) as Range | null;
      if (found && other.contains(found.startContainer)) {
        throw fail(`the quote in other words, block ${mode === "keep" ? "kept" : "removed"}`, `found "${text(found)}"`);
      }
      count(`quote in other words, block ${mode === "keep" ? "kept" : "removed"}`);
    }

    // iii. Its block goes and two places fit it: a copy of the block, and a block that has the words on one side of the quote
    // only (so that the words around it would favour the copy). No rule tells them apart, so the answer is nothing (or the
    // one that the block's own selector names).
    {
      setUp(html);
      const places = Array.from(document.body.querySelectorAll("p, h2, blockquote, li, section, article")).filter(
        (candidate) => !start().contains(candidate) && !candidate.closest("table")
      );
      // (A quote across two blocks reads again where a copy of the first block is put before the second one.)
      if (places.length > 1 && kind !== "twoBlocks") {
        const partner = document.createElement("p");
        partner.setAttribute("data-k", "other");
        partner.textContent = whole
          ? anchor.quote
          : anchor.prefix
            ? `§ ${anchor.prefix.slice(-8)}${anchor.quote} §`
            : `${anchor.quote}${anchor.suffix.slice(0, 8)}`;
        const copies = [lookalikeOf(start()), whole ? lookalikeOf(start()) : partner];
        const [first, second] = [rng.pick(places), rng.pick(places)];
        first.before(copies[0] as Element);
        second.after(copies[1] as Element);
        start().remove();
        const found = findAnchor(anchor, document) as Range | null;
        const named = anchor.block !== null && copies.some((copy) => copy.matches(anchor.block as string));
        if (found && !named && copies.some((copy) => copy.contains(found.startContainer))) {
          // Two whole blocks both fit: nothing tells them apart. A partial quote has the partner with the words on one side
          // only, and both sides must agree, so the copy of the block is the one place that fits: a unique quote is found
          // there, as it is where a block moved (counted).
          if (whole || !anchor.unique || !copies[0]?.contains(found.startContainer)) {
            throw fail("two copies, block removed", `found "${text(found)}"`);
          }
          count("unique partial quote fits the one copy, the partner has one side only");
        }
        count("two copies, block removed");
      }
    }
  }
}

function runChunk(seeds: number, chunk: number, check: (seed: number) => void) {
  const per = Math.ceil(seeds / CHUNKS);
  for (let seed = chunk * per + 1; seed <= Math.min(seeds, (chunk + 1) * per); seed++) check(seed);
}

afterEach(() => {
  document.body.innerHTML = "";
});

describe("findAnchor on pages made from a seed", () => {
  jest.setTimeout(300_000);

  for (let chunk = 0; chunk < CHUNKS; chunk++) {
    it(`finds the element it described or nothing, never another, and nothing that is not drawn (elements, chunk ${chunk + 1} of ${CHUNKS})`, () => {
      runChunk(ELEMENT_SEEDS, chunk, checkElementSeed);
    });
  }

  for (let chunk = 0; chunk < CHUNKS; chunk++) {
    it(`finds the quote in its own block or where it was the only place, or nothing, and nothing that is not drawn (text, chunk ${chunk + 1} of ${CHUNKS})`, () => {
      runChunk(TEXT_SEEDS, chunk, checkTextSeed);
    });
  }

  it("met every risky configuration often enough", () => {
    // The chunks above ran first, in this file's order: what they met is counted here.
    const needed = [
      "kind button",
      "kind link",
      "kind rolebutton",
      "kind iconbutton",
      "kind lblbutton",
      "kind input",
      "kind select",
      "kind textarea",
      "kind heading",
      "kind img",
      "kind li",
      "kind summary",
      "kind cell",
      "no evidence",
      "name unique, no identifier",
      "identifier",
      "id kept",
      "name unique inside a holder",
      "ancestor test id, name not unique",
      "repeated id on the page",
      "target shares its id with another element",
      "copy with the same marks, target kept",
      "copy with the same marks, target removed",
      "copy with a test id of its own, target kept",
      "copy with a test id of its own, target removed",
      "in a shadow host",
      "in a repeated card",
      "found on the unchanged page",
      "removed target, no evidence",
      "removed target, name unique",
      "removed ancestor, no evidence",
      "removed ancestor, name unique",
      ...HIDES.map((how) => `hidden ${how}`),
      "lookalike before target, target kept",
      "lookalike after target, target kept",
      "lookalike elsewhere, target kept",
      "lookalike under a heading, target kept",
      "lookalike before target, target removed",
      "lookalike elsewhere, target removed",
      "lookalike under a heading, target removed",
      "lookalike under another heading, name unique",
      "whole block",
      "partial quote",
      "block selector",
      "unique whole block",
      "unique partial quote",
      "no selector, not unique",
      "partial quote that fitted another place",
      "quote in a shadow host",
      "quote found on the unchanged page",
      "block removed",
      "text hidden shadowHidden",
      "text hidden cvhidden",
      "text copy elsewhere, block kept",
      "text copy elsewhere, block removed",
      "a twin was drawn when the quote was described",
      "quote in other words, block kept",
      "quote in other words, block removed",
      "two copies, block removed",
    ];
    const short = needed.filter((what) => (seen[what] ?? 0) < FLOOR).map((what) => `${what}: ${seen[what] ?? 0}`);
    if (process.env.PROPERTY_COUNTS) process.stdout.write(`${JSON.stringify(seen, null, 1)}\n`);
    expect(short).toEqual([]);
  });
});
