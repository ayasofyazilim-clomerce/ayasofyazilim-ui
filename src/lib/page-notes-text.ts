/**
 * Reading the text of notes back. `formatNotes` (`lib/page-notes`) writes the notes of an item as plain text that is sent
 * with it; this module reads that text again, for a viewer that knows nothing of the sender's language or of the level of
 * detail the sender's room allowed.
 *
 * What is read is what no translation changes: the header's right side (the theme, the size of the window, the address),
 * and on each note's first line its number, its quoted words, its address when it differs, and the token
 * `[kind x,y wxh]`. Everything else is in the sender's words and is only kept: the lines under a note come back as they
 * were written. Nothing here knows the words of the block ("Notes", "covering" …), so an app may translate them.
 *
 * **The text is untrusted.** Anyone who can send feedback wrote it. This module only splits it into strings: it makes no
 * address, no selector and no HTML out of them, it never throws, every pattern is anchored, and its work is bounded by the
 * limits below: it refuses text, lines, quotes and notes of a size no real block has.
 */

export type ParsedNoteKind = "element" | "text" | "area";

/** Where a thing was in the sender's window, in CSS pixels: x and y from the top left, then the size. */
export interface ParsedNoteBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ParsedPageNote {
  /** The number on the note's mark, as written. */
  n: number;
  /**
   * The sender's words. The notes escape two characters, and only in the text they put in double quotes themselves: a
   * backslash is written `\\` and a double quote `\"`. Here both are read back (`\\` as `\`, `\"` as `"`); any other
   * backslash stays as it is. `lines` keep those escapes as written.
   */
  words: string;
  /** From the token: what kind of note it is. `null` for a note sent before the token existed. */
  kind: ParsedNoteKind | null;
  /**
   * The address the note was made on, when it is not the page of the block's first note (the header's `path`); `null`
   * when it is that page. Text as the sender wrote it, never a link.
   */
  path: string | null;
  /** Where the thing was in the window when the note was made; `null` when the token has no numbers or they are no box. */
  box: ParsedNoteBox | null;
  /**
   * The block's own lines for this note, word for word in the sender's language. The first says what the note points
   * at; the others say where it is and how to find it. At the shortest level a note has one line only, the text after
   * the token. An old block's note may have none.
   */
  lines: string[];
}

export interface ParsedPageNotes {
  /** The page title in the header; may be empty. */
  title: string;
  /** The address of the first note's page, as written in the header; may be empty. */
  path: string;
  /**
   * The size of the sender's window when the notes were sent; `null` when the header gives no size, or one no window has
   * (a side over 100,000 pixels, or one more than 20 times the other).
   */
  window: { w: number; h: number } | null;
  /** The theme of the sender's page, which only the most detailed level writes. */
  scheme: "light" | "dark" | null;
  notes: ParsedPageNote[];
  /** What the text says above the block (the sender's own words), with the white space at its end taken off. */
  before: string;
  /** The block itself, as sent, from its header to its last line. */
  block: string;
}

/** Text longer than this is not read: a real item is far shorter, and the reader should not be a way to make work. */
export const MAX_PARSED_TEXT_LENGTH = 60_000;

/** A block that says it has more notes than this is not read. The sender's tool allows 10. */
export const MAX_PARSED_NOTES = 50;

/** A line longer than this is not part of a block the sender's tool wrote (the words alone are at most 500). */
const MAX_LINE_LENGTH = 2000;

/** The words of the header, `Notes`, are at most this long; they are the sender's translation. */
const MAX_HEADER_WORD = 40;

/** A coordinate or a size larger than this is not a place in a window. */
const MAX_PIXELS = 100_000;

/** A window wider than this many times its height, or the other way round, is not one a person had: no window is drawn. */
const MAX_WINDOW_RATIO = 20;

/**
 * A note's first line with more quotes than this is not one the sender's tool wrote (the words are at most 500 characters
 * and a real note has a handful of quotes). It keeps the closing quote's search short.
 */
const MAX_QUOTES_PER_LINE = 100;

/** A note with more lines under it than this is not one the sender's tool wrote; the most detailed level writes a few. */
const MAX_LINES_PER_NOTE = 30;

const MIDDLE_DOT = "\u00b7";
const EM_DASH = "\u2014";
const SEPARATOR = ` ${MIDDLE_DOT} `;
const WHAT_SEPARATOR = ` ${EM_DASH} `;

const KINDS: readonly ParsedNoteKind[] = ["element", "text", "area"];

function isKind(value: string): value is ParsedNoteKind {
  return (KINDS as readonly string[]).includes(value);
}

// ---------------------------------------------------------------------------------------------------------------------
// The header
// ---------------------------------------------------------------------------------------------------------------------

interface Header {
  /** The number in the header's `Notes (3)`. */
  count: number;
  title: string;
  path: string;
  window: { w: number; h: number } | null;
  scheme: "light" | "dark" | null;
}

const HEADER_COUNT = /^(\d{1,3})\) \u00b7 /;
const WINDOW_SIZE = /^(\d{1,12})x(\d{1,12})$/;

/**
 * `Notes (3) · Orders · /en/orders · 1440x900`, and `· dark` after the size at the most detailed level. It is read from
 * the right, because the title can hold ` · ` itself: the theme, then the size, then the address, and what is left is the
 * title. The address part is always there (empty when the first note had none).
 */
function parseHeader(line: string): Header | null {
  if (line.length === 0 || line.length > MAX_LINE_LENGTH) return null;
  if (line[0] === " " || line[0] === "\t") return null;
  const open = line.indexOf(" (");
  if (open < 1 || open > MAX_HEADER_WORD) return null;
  const counted = HEADER_COUNT.exec(line.slice(open + 2));
  if (!counted) return null;

  const parts = line.slice(open + 2 + counted[0].length).split(SEPARATOR);
  let scheme: "light" | "dark" | null = null;
  const last = parts[parts.length - 1];
  if (last === "light" || last === "dark") {
    scheme = last;
    parts.pop();
  }
  const size = WINDOW_SIZE.exec(parts[parts.length - 1] ?? "");
  if (!size) return null;
  parts.pop();
  const path = parts.pop();
  if (path === undefined) return null;

  const w = Number(size[1]);
  const h = Number(size[2]);
  const real =
    w > 0 &&
    h > 0 &&
    w <= MAX_PIXELS &&
    h <= MAX_PIXELS &&
    w / h <= MAX_WINDOW_RATIO &&
    h / w <= MAX_WINDOW_RATIO;
  return {
    count: Number(counted[1]),
    title: parts.join(SEPARATOR),
    path,
    window: real ? { w, h } : null,
    scheme,
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// A note
// ---------------------------------------------------------------------------------------------------------------------

/** The start of a note's first line. */
const NOTE_START = /^(\d{1,3})\. "/;

/** A line under a note: indented, a dash, a space, then the text, which is kept as it is. */
const DASH_LINE = /^[ \t]+- ([\s\S]*)$/;

/** `[element 89,241 118x19]`, `[text …]`, `[area …]`, or the kind alone. What is inside the brackets is read apart. */
const TOKEN = /^ \[(element|text|area)(?: ([^\]]*))?\]/;

const BOX =
  /^(-?\d{1,7}(?:\.\d{1,6})?),(-?\d{1,7}(?:\.\d{1,6})?) (\d{1,7}(?:\.\d{1,6})?)x(\d{1,7}(?:\.\d{1,6})?)$/;

const TOKEN_STARTS = [" [element", " [text", " [area"] as const;

function readBox(inner: string | undefined): ParsedNoteBox | null {
  if (inner === undefined) return null;
  const match = BOX.exec(inner);
  if (!match) return null;
  const [x, y, w, h] = [match[1], match[2], match[3], match[4]].map(Number);
  if (
    x === undefined ||
    y === undefined ||
    w === undefined ||
    h === undefined ||
    ![x, y, w, h].every(
      (value) => Number.isFinite(value) && Math.abs(value) <= MAX_PIXELS,
    )
  ) {
    return null;
  }
  return { x, y, w, h };
}

interface Tail {
  path: string | null;
  kind: ParsedNoteKind | null;
  box: ParsedNoteBox | null;
  what: string | null;
}

/**
 * What follows a note's closing quote: nothing, or the address (` · /other`), the token (` [area 1,2 3x4]`), and at the
 * shortest level ` — what it points at`, each only when it is there. Anything else means the quote was not the closing one.
 */
function parseTail(tail: string): Tail | null {
  let rest = tail;
  let path: string | null = null;
  if (rest.startsWith(SEPARATOR)) {
    // The address runs up to the token or the dash that follows it, whichever comes first.
    let end = rest.length;
    for (const start of [...TOKEN_STARTS, WHAT_SEPARATOR]) {
      const at = rest.indexOf(start, SEPARATOR.length);
      if (at !== -1 && at < end) end = at;
    }
    path = rest.slice(SEPARATOR.length, end);
    rest = rest.slice(end);
  }

  let kind: ParsedNoteKind | null = null;
  let box: ParsedNoteBox | null = null;
  const token = TOKEN.exec(rest);
  if (token) {
    const word = token[1] ?? "";
    kind = isKind(word) ? word : null;
    box = readBox(token[2]);
    rest = rest.slice(token[0].length);
  }

  let what: string | null = null;
  if (rest.startsWith(WHAT_SEPARATOR)) {
    what = rest.slice(WHAT_SEPARATOR.length);
    rest = "";
  }
  return rest === "" ? { path, kind, box, what } : null;
}

/**
 * The first line of a note: its number, its words in double quotes, and what follows them. The words can hold quotes
 * (written `\"`), backslashes (written `\\`), brackets and even something that looks like the token, so the closing
 * quote is looked for first among the quotes that are not escaped, that is, not after an odd number of backslashes; the
 * first of them that is followed by a tail this module knows is the one. In the words, `\\` reads as one backslash and
 * `\"` as a quote; any other backslash stays as it is.
 *
 * A sender's tool that did not yet escape a backslash (an item sent before that) wrote a note whose words end in one with
 * its closing quote like an escaped one. Only if no other quote fits are such quotes tried, and then the last that fits
 * is the closing one: the quotes in the words come before it. Such an old item can still be misread (for words that hold
 * a quote followed by something that looks like the rest of the line, and end in a backslash); a new one cannot.
 */
function parseNoteHead(line: string): ParsedPageNote | null {
  const start = NOTE_START.exec(line);
  if (!start) return null;
  const body = line.slice(start[0].length);

  const quotes: number[] = [];
  for (let at = body.indexOf('"'); at !== -1; at = body.indexOf('"', at + 1)) {
    if (quotes.length >= MAX_QUOTES_PER_LINE) return null;
    quotes.push(at);
  }
  // A quote is escaped when an odd number of backslashes come right before it.
  const escaped = (at: number) => {
    let backslashes = 0;
    for (let before = at - 1; before >= 0 && body[before] === "\\"; before--) backslashes++;
    return backslashes % 2 === 1;
  };

  let found: { at: number; tail: Tail } | null = null;
  for (const at of quotes) {
    if (escaped(at)) continue;
    const tail = parseTail(body.slice(at + 1));
    if (tail) {
      found = { at, tail };
      break;
    }
  }
  if (!found) {
    for (let index = quotes.length - 1; index >= 0; index--) {
      const at = quotes[index] ?? 0;
      if (!escaped(at)) continue;
      const tail = parseTail(body.slice(at + 1));
      if (tail) {
        found = { at, tail };
        break;
      }
    }
  }
  if (!found) return null;

  const { at, tail } = found;
  return {
    n: Number(start[1]),
    words: body.slice(0, at).replace(/\\([\\"])/g, "$1"),
    kind: tail.kind,
    path: tail.path,
    box: tail.box,
    lines: tail.what === null ? [] : [tail.what],
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// The block
// ---------------------------------------------------------------------------------------------------------------------

function isBlank(line: string | undefined): boolean {
  return line !== undefined && line.trim() === "";
}

function readBlock(text: string): ParsedPageNotes | null {
  const lines = text.split(/\r\n|\r|\n/);

  // The last block: a header that starts the text or follows a blank line, and then (after one blank line) the first note.
  for (let at = lines.length - 1; at >= 0; at--) {
    const header = parseHeader(lines[at] ?? "");
    if (!header) continue;
    if (at > 0 && !isBlank(lines[at - 1])) continue;
    let first = at + 1;
    if (isBlank(lines[first])) first++;
    if (!(lines[first] ?? "").startsWith('1. "')) continue;

    // From here on the block is the last one: either it reads, or the text is plain text.
    if (header.count < 1 || header.count > MAX_PARSED_NOTES) return null;
    const notes: ParsedPageNote[] = [];
    let end = first;
    for (; end < lines.length; end++) {
      const line = lines[end] ?? "";
      if (line.length > MAX_LINE_LENGTH) return null;
      if (NOTE_START.test(line)) {
        const note = parseNoteHead(line);
        if (!note || notes.length >= MAX_PARSED_NOTES) return null;
        // The tool numbers its notes 1, 2, 3 …; a number that does not rise is not a block it wrote, and would make two
        // cards answer to one number.
        const previous = notes[notes.length - 1];
        if (previous && note.n <= previous.n) return null;
        notes.push(note);
        continue;
      }
      const dash = DASH_LINE.exec(line);
      const current = notes[notes.length - 1];
      if (dash && current) {
        if (current.lines.length >= MAX_LINES_PER_NOTE) return null;
        current.lines.push(dash[1] ?? "");
        continue;
      }
      break;
    }
    if (notes.length !== header.count) return null;

    return {
      title: header.title,
      path: header.path,
      window: header.window,
      scheme: header.scheme,
      notes,
      before: lines.slice(0, at).join("\n").trimEnd(),
      block: lines.slice(at, end).join("\n"),
    };
  }
  return null;
}

/**
 * Reads the last block of notes out of the text of an item.
 *
 * - The block is the last header (`Notes (3) · Orders · /en/orders · 1440x900`, the first word being the sender's
 *   translation) that starts the text or follows a blank line and is followed by a line that starts `1. "`. It ends at the
 *   first line that is neither a note's first line nor a line under one.
 * - The header gives the title, the address of the first note's page, the size of the window and, at the most detailed
 *   level, the theme. A note gives its number, its words, its address when it differs, and its kind and place from the
 *   token. The lines under a note are kept word for word.
 * - An item sent before the token existed still reads: its notes have `kind: null` and `box: null`.
 * - The text before the block is returned as `before`: the sender's own words.
 *
 * It never throws. It returns `null` for text that holds no block, for a block it does not understand (a header that
 * says another number than the notes found, note numbers that do not rise, a line of a size no block has, a note with
 * more quotes or more lines under it than a block has, a note whose first line does not read) and for text over
 * `MAX_PARSED_TEXT_LENGTH` characters. Show such text as it is.
 */
export function parsePageNotesText(text: string): ParsedPageNotes | null {
  try {
    if (typeof text !== "string" || text === "") return null;
    if (text.length > MAX_PARSED_TEXT_LENGTH) return null;
    return readBlock(text);
  } catch {
    return null;
  }
}
