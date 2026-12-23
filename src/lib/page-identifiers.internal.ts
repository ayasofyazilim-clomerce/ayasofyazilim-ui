/**
 * Which ids and test ids may go into an anchor or a selector, how they are written as a selector, and which elements
 * carry one. `page-anchors` describes and finds with it and `page-control.internal` chooses with it, so that "usable" and
 * "on this element only" mean the same in both.
 */
import { stripBidiControls } from "@ayasofyazilim-clomerce/ui/lib/accessible-name";

export const DEFAULT_TEST_ID = "data-testid";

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

export function attribute(name: string, value: string): string {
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
export function usable(value: string): boolean {
  return !looksPersonal(value) && stripBidiControls(value) === value;
}

/** A test id that may go into an anchor or a selector: usable, and not one that a framework or a database made up. */
export function usableTestId(value: string): boolean {
  return usable(value) && !looksGenerated(value);
}

export function queryAll(scope: Document | Element, selector: string): Element[] {
  try {
    return Array.from(scope.querySelectorAll(selector));
  } catch {
    return [];
  }
}

/** The elements of `scope` that carry this test id, without those `skip` leaves out (the tool's own). */
export function testIdHolders(
  scope: Document | Element,
  attributeName: string,
  value: string,
  skip?: (element: Element) => boolean
): Element[] {
  return queryAll(scope, attribute(attributeName, value)).filter(
    (holder) => !skip?.(holder)
  );
}
