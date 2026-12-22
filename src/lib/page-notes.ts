/**
 * Notes on a live page, as data and as the plain text that is sent with them. The data (`PageNotesData`) is versioned
 * and goes into the draft; the text is made from it at one of three levels of detail, and the richest level that fits
 * the room left is the one used.
 *
 * The text is for three kinds of reader: an agent that gets it pasted, a person who reads it in a list, and a developer
 * who must reproduce what was meant. It is plain text with a numbered list and dashes, not Markdown, because it is
 * shown unrendered. The fixed words in it ("Notes", "area", "covering" …) are in `DEFAULT_PAGE_NOTES_WORDS`, so an app
 * can translate them.
 */
import {
  idSelector,
  looksGenerated,
  looksPersonal,
  type AreaAnchor,
  type Box,
  type ElementAnchor,
  type TextAnchor,
} from "@ayasofyazilim-clomerce/ui/lib/page-anchors";
import {
  HIDDEN_TEXT,
  collapseWhitespace,
  truncateText,
} from "@ayasofyazilim-clomerce/ui/lib/accessible-name";

/** At most this many notes in one item. The interface enforces it; this module only states it. */
export const MAX_NOTES = 10;

/** At most this many characters in the person's words in one note. The interface enforces it. */
export const NOTE_MAX_LENGTH = 500;

export type NotesLevel = "short" | "standard" | "detailed";

export interface PageNote {
  v: 1;
  /** The number on its mark. */
  n: number;
  /** The person's words. */
  note: string;
  kind: "element" | "text" | "area";
  /**
   * The path only: no query, no hash. Set it with `pathOf(location.href)`, which also writes a segment that looks
   * personal or made up as `:id`; the data keeps what it is given.
   */
  url: string;
  anchor: ElementAnchor | TextAnchor | AreaAnchor;
  /** The name of the image file made for this note, when there is one. */
  picture?: string;
  /** ISO time. */
  at: string;
}

export interface PageInfo {
  title: string;
  lang: string;
  scheme: "light" | "dark";
  viewport: { w: number; h: number; dpr: number };
}

export interface PageNotesData {
  v: 1;
  page: PageInfo;
  notes: PageNote[];
}

/** The fixed words of the text. Every one can be replaced; `plural` makes a role's plural. */
export interface PageNotesWords {
  notes: string;
  theText: string;
  area: string;
  at: string;
  covering: string;
  the: string;
  and: string;
  plural: (role: string) => string;
  column: string;
  /** Before a container: `in the table "Orders"`. */
  inThe: string;
  /** Before a scroller or a block: `in main`. */
  in: string;
  picture: string;
  box: string;
  selector: string;
  text: string;
  /** Before a test id that belongs to a container the element is inside. */
  inside: string;
  underHeading: string;
  between: string;
  after: string;
  before: string;
  /** The attribute test ids are written in. */
  testIdAttribute: string;
  /**
   * What stands for text that was left out because it is private. The data holds `[hidden]` always, so that it can be
   * read by anyone; the text puts this word in its place.
   */
  hidden: string;
}

/** The English plural of a role name: textbox → textboxes, summary → summaries, button → buttons. */
function pluralOf(role: string): string {
  if (/(x|s|ch|sh)$/.test(role)) return `${role}es`;
  if (/[^aeiou]y$/.test(role)) return `${role.slice(0, -1)}ies`;
  return `${role}s`;
}

export const DEFAULT_PAGE_NOTES_WORDS: PageNotesWords = {
  notes: "Notes",
  theText: "the text",
  area: "area",
  at: "at",
  covering: "covering",
  the: "the",
  and: "and",
  plural: pluralOf,
  column: "column",
  inThe: "in the",
  in: "in",
  picture: "picture",
  box: "box",
  selector: "selector",
  text: "text",
  inside: "inside",
  underHeading: "under the heading",
  between: "between",
  after: "after",
  before: "before",
  testIdAttribute: "data-testid",
  hidden: HIDDEN_TEXT,
};

const LEVELS: NotesLevel[] = ["detailed", "standard", "short"];
const SHORT_QUOTE = 40;
const STANDARD_QUOTE = 120;
const NEIGHBOUR = 24;

// ---------------------------------------------------------------------------------------------------------------------
// The page
// ---------------------------------------------------------------------------------------------------------------------

function schemeOf(doc: Document, win: Window): "light" | "dark" {
  const marks = [doc.documentElement, doc.body].filter(
    (element): element is HTMLElement => Boolean(element)
  );
  const says = (value: string) =>
    marks.some(
      (element) =>
        element.classList.contains(value) ||
        element.getAttribute("data-theme") === value ||
        element.getAttribute("data-mode") === value
    );
  if (says("dark")) return "dark";
  if (says("light")) return "light";
  let declared = "";
  try {
    declared = win
      .getComputedStyle(doc.documentElement)
      .getPropertyValue("color-scheme");
  } catch {
    declared = "";
  }
  if (declared.includes("dark")) {
    // Declared dark alone is dark; declared light and dark follows the system.
    if (!declared.includes("light")) return "dark";
    if (typeof win.matchMedia === "function") {
      return win.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light";
    }
  }
  return "light";
}

/** At most this many characters of the page title go into the data and the text. */
export const PAGE_TITLE_MAX = 120;

/** A title on one line, without direction controls, at most `PAGE_TITLE_MAX` characters. */
function titleOf(title: string): string {
  return truncateText(collapseWhitespace(title), PAGE_TITLE_MAX);
}

/** What is needed to understand a note about the page it was made on: title, language, theme, window size. */
export function describePage(
  doc: Document = document,
  win: Window = window
): PageInfo {
  return {
    title: titleOf(doc.title ?? ""),
    lang: doc.documentElement.lang ?? "",
    scheme: schemeOf(doc, win),
    viewport: {
      w: Math.round(win.innerWidth),
      h: Math.round(win.innerHeight),
      dpr: win.devicePixelRatio || 1,
    },
  };
}

/**
 * A path segment that names no page but one thing, and may name a person: it looks like personal data (an address, a
 * long number) or like an identifier that was made up (a UUID, a hash, a token). A plain number such as `12` stays.
 */
function isIdentifierSegment(segment: string): boolean {
  return looksPersonal(segment) || (looksGenerated(segment) && !/^\d+$/.test(segment));
}

/**
 * The address without the host, the query or the hash: `https://host/en/orders?x=1#top` is `/en/orders`. A segment that
 * looks like personal data or a made-up identifier is written `:id` (`/customers/1000123` is `/customers/:id`); a name in
 * words (`/customers/some-name`) cannot be told by a pattern, so keep such addresses out of the page, or the page's
 * content out of the notes with `data-feedback-private`.
 */
export function pathOf(url: string): string {
  const stripped = url.trim().replace(/[?#][\s\S]*$/, "");
  if (stripped === "") return "";
  const withoutHost = stripped
    .replace(/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\/[^/]*/, "")
    .replace(/^\/\/[^/]*/, "");
  if (withoutHost === "") return "/";
  return withoutHost
    .split("/")
    .map((segment) => (isIdentifierSegment(segment) ? ":id" : segment))
    .join("/");
}

// ---------------------------------------------------------------------------------------------------------------------
// The text
// ---------------------------------------------------------------------------------------------------------------------

/** One line: a line break, with the white space around it, becomes one space. */
function oneLine(text: string): string {
  return text.replace(/\s*[\r\n\u2028\u2029]+\s*/g, " ").trim();
}

/**
 * In double quotes, on one line; a backslash inside is written `\\` and a double quote `\"`, so a reader can tell the
 * closing quote of words that end in a backslash from an escaped one.
 */
function quoted(text: string): string {
  return `"${oneLine(text).replace(/[\\"]/g, "\\$&")}"`;
}

function isHighSurrogate(code: number): boolean {
  return code >= 0xd800 && code <= 0xdbff;
}

function isLowSurrogate(code: number): boolean {
  return code >= 0xdc00 && code <= 0xdfff;
}

/** The last `count` characters of a text, without half a surrogate pair at the start. */
function tail(text: string, count: number): string {
  if (text.length <= count) return text;
  let from = text.length - count;
  if (isLowSurrogate(text.charCodeAt(from))) from++;
  return text.slice(from);
}

/** The first `count` characters of a text, without half a surrogate pair at the end. */
function head(text: string, count: number): string {
  if (text.length <= count) return text;
  let to = count;
  if (isHighSurrogate(text.charCodeAt(to - 1))) to--;
  return text.slice(0, to);
}

/** What an element is, in words: its name, or its name and visible text when the name says nothing. */
function elementWhat(anchor: ElementAnchor): string {
  const name = oneLine(anchor.name);
  const text = oneLine(anchor.text);
  return name.includes(' "') || !text ? name : `${name} ${quoted(text)}`;
}

/** `card "Open", "Late"` grouped under their role: `the cards "Open", "Late" and the button "Save"`. */
function coversText(covers: string[], words: PageNotesWords): string {
  const groups = new Map<string, string[]>();
  for (const cover of covers) {
    const match = /^(\S+) "([\s\S]*)"$/.exec(oneLine(cover));
    const role = match?.[1] ?? "";
    const name = match?.[2] ?? oneLine(cover);
    groups.set(role, [...(groups.get(role) ?? []), name]);
  }
  const parts = Array.from(groups, ([role, names]) => {
    const list = names.map((name) => quoted(name)).join(", ");
    if (role === "") return list;
    const noun = names.length > 1 ? words.plural(role) : role;
    return `${words.the} ${noun} ${list}`;
  });
  if (parts.length < 2) return parts.join("");
  return `${parts.slice(0, -1).join(", ")} ${words.and} ${parts[parts.length - 1]}`;
}

function boxText(
  box: { x: number; y: number; w: number; h: number },
  words: PageNotesWords
): string {
  return `${box.w}x${box.h} ${words.at} ${box.x},${box.y}`;
}

function scrolledBox(
  box: { x: number; y: number; w: number; h: number },
  scroller: string,
  words: PageNotesWords
): string {
  const where = scroller === "window" ? "" : ` ${words.in} ${oneLine(scroller)}`;
  return `${words.box} ${boxText(box, words)}${where}`;
}

function testIdLine(anchor: ElementAnchor, words: PageNotesWords): string | null {
  if (anchor.testId && !anchor.testId.inside) {
    return `[${words.testIdAttribute}=${quoted(anchor.testId.id)}]`;
  }
  if (anchor.selector) return oneLine(anchor.selector);
  if (anchor.testId) {
    return `${words.inside} [${words.testIdAttribute}=${quoted(anchor.testId.id)}]`;
  }
  return anchor.id ? idSelector(oneLine(anchor.id)) : null;
}

interface Rendered {
  /** The one thing it points at, for the first line (short) and the first dash (standard, detailed). */
  what: string;
  /** More dashes at the standard level. */
  standard: string[];
  /** More dashes at the detailed level, after the standard ones. */
  detailed: string[];
  /** At the detailed level, this takes the place of the first standard dash. */
  detailedFirst?: string;
}

function renderElement(anchor: ElementAnchor, words: PageNotesWords): Rendered {
  const what = elementWhat(anchor);
  const { column, within, heading, landmark } = anchor.context;
  let full = what;
  if (column) full += `, ${words.column} ${quoted(column)}`;
  if (within) full += `, ${words.inThe} ${oneLine(within)}`;
  const id = testIdLine(anchor, words);

  const detailed: string[] = [];
  const selector = anchor.selector ? oneLine(anchor.selector) : null;
  if (selector && selector !== id) {
    detailed.push(`${words.selector}: ${selector}`);
  }
  const text = oneLine(anchor.text);
  if (text && !oneLine(anchor.name).includes(text)) {
    detailed.push(`${words.text} ${quoted(text)}`);
  }
  detailed.push(scrolledBox(anchor.box, anchor.scroller, words));
  if (heading) detailed.push(`${words.underHeading} ${quoted(heading)}`);
  if (landmark && landmark !== within) {
    detailed.push(`${words.inThe} ${oneLine(landmark)}`);
  }
  return { what, standard: id ? [full, id] : [full], detailed };
}

function neighboursText(anchor: TextAnchor, words: PageNotesWords): string | null {
  const before = tail(oneLine(anchor.prefix), NEIGHBOUR).trim();
  const after = head(oneLine(anchor.suffix), NEIGHBOUR).trim();
  if (before && after) {
    return `${words.between} “…${before}” ${words.and} “${after}…”`;
  }
  if (before) return `${words.after} “…${before}”`;
  if (after) return `${words.before} “${after}…”`;
  return null;
}

function renderText(anchor: TextAnchor, words: PageNotesWords): Rendered {
  const quote = oneLine(anchor.quote);
  const detailedQuote = anchor.truncated ? `${quote}…` : quote;
  const detailed: string[] = [];
  const neighbours = neighboursText(anchor, words);
  if (neighbours) detailed.push(neighbours);
  if (anchor.block) detailed.push(`${words.in} ${oneLine(anchor.block)}`);
  detailed.push(scrolledBox(anchor.box, anchor.scroller, words));
  return {
    what: `${words.theText} ${quoted(truncateText(quote, SHORT_QUOTE))}`,
    standard: [`${words.theText} ${quoted(truncateText(quote, STANDARD_QUOTE))}`],
    detailedFirst: `${words.theText} ${quoted(detailedQuote)}`,
    detailed,
  };
}

function renderArea(anchor: AreaAnchor, words: PageNotesWords): Rendered {
  const where = `${words.area} ${boxText(anchor.windowBox, words)}`;
  const covers = coversText(anchor.covers, words);
  return {
    what: where,
    standard: [covers ? `${where}, ${words.covering} ${covers}` : where],
    detailed: [scrolledBox(anchor.box, anchor.scroller, words)],
  };
}

/** Puts the word for `[hidden]` in the strings of an anchor that are read by a person: not the selector, id or test id. */
function showHidden(text: string, words: PageNotesWords): string {
  return words.hidden === HIDDEN_TEXT ? text : text.split(HIDDEN_TEXT).join(words.hidden);
}

function localiseElement(anchor: ElementAnchor, words: PageNotesWords): ElementAnchor {
  const show = (text: string) => showHidden(text, words);
  const orNull = (text: string | null) => (text === null ? null : show(text));
  return {
    ...anchor,
    name: show(anchor.name),
    text: show(anchor.text),
    scroller: show(anchor.scroller),
    context: {
      heading: orNull(anchor.context.heading),
      landmark: orNull(anchor.context.landmark),
      within: orNull(anchor.context.within),
      column: orNull(anchor.context.column),
    },
  };
}

function localiseText(anchor: TextAnchor, words: PageNotesWords): TextAnchor {
  return {
    ...anchor,
    quote: showHidden(anchor.quote, words),
    block: anchor.block === null ? null : showHidden(anchor.block, words),
    scroller: showHidden(anchor.scroller, words),
  };
}

function localiseArea(anchor: AreaAnchor, words: PageNotesWords): AreaAnchor {
  return {
    ...anchor,
    scroller: showHidden(anchor.scroller, words),
    covers: anchor.covers.map((cover) => showHidden(cover, words)),
  };
}

function render(note: PageNote, words: PageNotesWords): Rendered {
  switch (note.kind) {
    case "text":
      return renderText(localiseText(note.anchor as TextAnchor, words), words);
    case "area":
      return renderArea(localiseArea(note.anchor as AreaAnchor, words), words);
    default:
      return renderElement(localiseElement(note.anchor as ElementAnchor, words), words);
  }
}

/**
 * The token that follows a note's words (and its address, when that differs): `[element 89,241 118x19]`, `[text …]` or
 * `[area …]`, with where the thing was in the window (x,y then width x height). At the short level ` — what it points at`
 * follows it on the same line, so it is the end of the head, not always the end of the line. It is not translated and it
 * is the same at every level, so a reader that knows nothing of the words around it (the sender's language, the level)
 * can still place the note. The words can hold brackets and `\"` themselves: read the quoted words first.
 */
function markOf(note: PageNote): string {
  const box = (note.anchor as { windowBox?: Box }).windowBox;
  return box
    ? ` [${note.kind} ${box.x},${box.y} ${box.w}x${box.h}]`
    : ` [${note.kind}]`;
}

function headerOf(
  data: PageNotesData,
  level: NotesLevel,
  words: PageNotesWords
): string {
  const first = data.notes[0];
  const parts = [`${words.notes} (${data.notes.length})`];
  const title = titleOf(data.page.title);
  if (title) parts.push(title);
  if (first) parts.push(pathOf(first.url));
  parts.push(`${data.page.viewport.w}x${data.page.viewport.h}`);
  if (level === "detailed") parts.push(data.page.scheme);
  return parts.join(" · ");
}

/**
 * The text of the notes at a level of detail:
 *
 * - `short`: one line per note, the words and what they point at;
 * - `standard`: the words, then dashes for what they point at and how to find it;
 * - `detailed`: also the selector, the box, the words around a quote, the heading it sits under, and the theme.
 *
 * An empty string when there are no notes. A note made on another address than the first adds its address to its line.
 */
export function formatNotes(
  data: PageNotesData,
  level: NotesLevel,
  words: PageNotesWords = DEFAULT_PAGE_NOTES_WORDS
): string {
  const first = data.notes[0];
  if (!first) return "";
  const firstPath = pathOf(first.url);
  const lines: string[] = [headerOf(data, level, words), ""];

  for (const note of data.notes) {
    const rendered = render(note, words);
    const path = pathOf(note.url);
    const address = path !== firstPath ? ` · ${path}` : "";
    const picture = note.picture
      ? `${words.picture}: ${oneLine(note.picture)}`
      : null;
    const head = `${note.n}. ${quoted(note.note)}${address}${markOf(note)}`;

    if (level === "short") {
      lines.push(
        `${head} — ${rendered.what}${picture ? ` · ${picture}` : ""}`
      );
      continue;
    }
    lines.push(head);
    const dashes = [...rendered.standard];
    if (level === "detailed") {
      if (rendered.detailedFirst) dashes[0] = rendered.detailedFirst;
      dashes.push(...rendered.detailed);
    }
    if (picture) dashes.push(picture);
    for (const dash of dashes) lines.push(`   - ${dash}`);
  }
  return lines.join("\n");
}

/**
 * The richest level whose text is at most `budget` characters, with that text; `null` when even the short level does not
 * fit, so the caller can refuse to send. It never drops a note to make it fit.
 */
export function fitNotes(
  data: PageNotesData,
  budget: number,
  words: PageNotesWords = DEFAULT_PAGE_NOTES_WORDS
): { text: string; level: NotesLevel } | null {
  if (data.notes.length === 0) return { text: "", level: "detailed" };
  for (const level of LEVELS) {
    const text = formatNotes(data, level, words);
    if (text.length <= budget) return { text, level };
  }
  return null;
}

// ---------------------------------------------------------------------------------------------------------------------
// Reading notes back
// ---------------------------------------------------------------------------------------------------------------------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Whether a value that was kept in a draft (`FeedbackDetail.data`) is notes this module wrote: the version, a page and a
 * list of notes with their words, kind, address, anchor and time. It checks the shape the interface needs to show them
 * again, not every field of every anchor.
 */
export function isPageNotesData(value: unknown): value is PageNotesData {
  if (!isRecord(value) || value.v !== 1) return false;
  if (!isRecord(value.page) || !Array.isArray(value.notes)) return false;
  return value.notes.every(
    (note) =>
      isRecord(note) &&
      note.v === 1 &&
      typeof note.n === "number" &&
      typeof note.note === "string" &&
      (note.kind === "element" || note.kind === "text" || note.kind === "area") &&
      typeof note.url === "string" &&
      isRecord(note.anchor) &&
      typeof note.at === "string"
  );
}
