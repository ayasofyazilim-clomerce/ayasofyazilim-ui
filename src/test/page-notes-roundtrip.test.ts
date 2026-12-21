import { composeFeedbackText } from "../lib/feedback-compose";
import {
  DEFAULT_PAGE_NOTES_WORDS,
  fitNotes,
  formatNotes,
  type NotesLevel,
  type PageNote,
  type PageNotesData,
} from "../lib/page-notes";
import { parsePageNotesText } from "../lib/page-notes-text";

/**
 * What `formatNotes` writes, `parsePageNotesText` reads back: at each of the three levels, in another language, and inside
 * an item's text. The notes are built by hand, loosely typed, because their anchors grow fields from one release to the
 * next and this test is about the text, not the anchors.
 *
 * A block written before notes carried their place in the window has no token on a note's first line; one written since has
 * `[kind x,y wxh]`. The checks follow whichever the formatter of this version writes, so they hold on both sides of that
 * change: a note without a token must read as `kind: null` and `box: null`, one with it must read as the anchor says.
 */

/** An item that must exist: the tests index lists they have just checked. */
function at<T>(items: readonly T[], index: number): T {
  const item = items[index];
  if (item === undefined) throw new Error(`No item at ${index}`);
  return item;
}

const box = (x: number, y: number, w: number, h: number) => ({ x, y, w, h });

function note(
  n: number,
  words: string,
  kind: PageNote["kind"],
  anchor: Record<string, unknown>,
  extra: Record<string, unknown> = {}
): PageNote {
  return {
    v: 1,
    n,
    note: words,
    kind,
    url: "/en/orders",
    anchor,
    at: "2026-12-21T10:00:00.000Z",
    ...extra,
  } as unknown as PageNote;
}

const DATA: PageNotesData = {
  v: 1,
  page: {
    title: "Orders · Late",
    lang: "en",
    scheme: "dark",
    viewport: { w: 1440, h: 900, dpr: 1 },
  },
  notes: [
    note(
      1,
      'Press "Save" [now], the date looks wrong',
      "element",
      {
        name: 'cell "29 Dec 2026"',
        testId: { id: "order-due-date", inside: false, unique: true },
        id: null,
        selector: '[data-testid="order-due-date"]',
        text: "29 Dec 2026",
        box: box(24, 310, 118, 19),
        windowBox: box(612, 340, 118, 19),
        scroller: "main",
        nameUnique: true,
        context: {
          heading: "Open orders",
          landmark: "main",
          within: 'table "Orders"',
          column: "Due date",
        },
      }
    ),
    note(
      2,
      "Typo in the name?",
      "text",
      {
        quote: "Delivery address",
        prefix: "Ship to the customer's ",
        suffix: " for the order",
        block: null,
        box: box(120, 500, 210, 18),
        windowBox: box(120, 500, 210, 18),
        scroller: "window",
        unique: true,
      },
      { picture: "screenshot-20261219-101530.png" }
    ),
    note(
      3,
      "Too much space here",
      "area",
      {
        scroller: "window",
        box: box(434, 108, 490, 82),
        windowBox: box(434, 108, 490, 82),
        covers: ['article "Open"', 'article "Late"', 'article "Done"'],
      },
      { url: "/en/customers" }
    ),
  ],
};

const LEVELS: NotesLevel[] = ["detailed", "standard", "short"];

/** Whether the formatter of this version writes a token on each note's first line. */
function writesTokens(text: string): boolean {
  const tokens = text.match(/ \[(?:element|text|area)(?: [^\]]*)?\]/g) ?? [];
  return tokens.length === DATA.notes.length;
}

describe.each(LEVELS)("a block written at the %s level", (level) => {
  const text = formatNotes(DATA, level);

  it("reads back with its header, its notes and where each was made", () => {
    const parsed = parsePageNotesText(text);
    expect(parsed).not.toBeNull();
    if (!parsed) return;
    expect(parsed.title).toBe("Orders · Late");
    expect(parsed.path).toBe("/en/orders");
    expect(parsed.window).toEqual({ w: 1440, h: 900 });
    expect(parsed.scheme).toBe(level === "detailed" ? "dark" : null);
    expect(parsed.notes.map((read) => read.n)).toEqual([1, 2, 3]);
    expect(parsed.notes.map((read) => read.words)).toEqual(
      DATA.notes.map((source) => source.note)
    );
    expect(parsed.notes.map((read) => read.path)).toEqual([null, null, "/en/customers"]);
    expect(parsed.before).toBe("");
    expect(parsed.block).toBe(text);
  });

  it("reads each note's kind and place from the token, when this version writes one", () => {
    const parsed = parsePageNotesText(text);
    const tokens = writesTokens(text);
    expect(parsed?.notes.map((read) => read.kind)).toEqual(
      tokens ? ["element", "text", "area"] : [null, null, null]
    );
    expect(parsed?.notes.map((read) => read.box)).toEqual(
      tokens
        ? [box(612, 340, 118, 19), box(120, 500, 210, 18), box(434, 108, 490, 82)]
        : [null, null, null]
    );
  });

  it("keeps the lines under each note, one at the shortest level and several at the others", () => {
    const parsed = parsePageNotesText(text);
    const counts = parsed?.notes.map((read) => read.lines.length) ?? [];
    if (level === "short") {
      expect(counts).toEqual([1, 1, 1]);
      expect(at(parsed?.notes ?? [], 1).lines[0]).toContain("Delivery address");
      expect(at(parsed?.notes ?? [], 1).lines[0]).toContain("screenshot-20261219-101530.png");
    } else {
      expect(counts.every((count) => count >= 1)).toBe(true);
      expect(at(parsed?.notes ?? [], 1).lines.join("\n")).toContain("Delivery address");
      expect(at(parsed?.notes ?? [], 1).lines.at(-1)).toBe("picture: screenshot-20261219-101530.png");
      expect(at(parsed?.notes ?? [], 2).lines.join("\n")).toContain("Open");
    }
    // The lines are the formatter's own, word for word.
    for (const read of parsed?.notes ?? []) {
      for (const line of read.lines) expect(text).toContain(line);
    }
  });

  it("reads the same inside the text of an item, after the sender's own words", () => {
    const item = composeFeedbackText({
      text: "The dates look wrong.\nIt happens every time.",
      details: [{ text }],
    });
    const parsed = parsePageNotesText(item);
    expect(parsed?.before).toBe("The dates look wrong.\nIt happens every time.");
    expect(parsed?.block).toBe(text);
    expect(parsed?.notes).toHaveLength(3);
  });

  it("reads a block whose fixed words are in another language", () => {
    const words = {
      ...DEFAULT_PAGE_NOTES_WORDS,
      notes: "Notlar",
      theText: "metin",
      area: "alan",
      at: "konum",
      covering: "kapsıyor",
      the: "",
      and: "ve",
      picture: "resim",
      underHeading: "başlık altında",
    };
    const turkish = formatNotes(DATA, level, words);
    expect(turkish).not.toBe(text);
    const parsed = parsePageNotesText(turkish);
    expect(parsed?.notes).toHaveLength(3);
    expect(parsed?.title).toBe("Orders · Late");
    expect(parsed?.window).toEqual({ w: 1440, h: 900 });
    expect(parsed?.notes.map((read) => read.words)).toEqual(
      DATA.notes.map((source) => source.note)
    );
    expect(parsed?.notes.map((read) => read.kind)).toEqual(
      parsePageNotesText(text)?.notes.map((read) => read.kind)
    );
  });
});

describe("a block as the launcher fits it to its room", () => {
  it("reads whatever level the room allowed", () => {
    for (const budget of [100_000, 1_200, 700, 450]) {
      const fitted = fitNotes(DATA, budget);
      if (!fitted) continue;
      const parsed = parsePageNotesText(fitted.text);
      expect(parsed?.notes).toHaveLength(3);
      expect(parsed?.window).toEqual({ w: 1440, h: 900 });
    }
  });

  it("reads each of the three levels when the room is exactly what that level needs", () => {
    // A room as long as a level's text gives that level (the longer ones do not fit), so this reaches the shortest one
    // whatever the words of the notes are.
    for (const level of LEVELS) {
      const fitted = fitNotes(DATA, formatNotes(DATA, level).length);
      expect(fitted?.level).toBe(level);
      const parsed = parsePageNotesText(fitted?.text ?? "");
      expect(parsed?.notes).toHaveLength(3);
      expect(parsed?.notes.map((read) => read.words)).toEqual(DATA.notes.map((source) => source.note));
    }
  });
});

describe("a block with hidden or odd text in it", () => {
  it("reads a note made on a page whose title and address are empty", () => {
    const empty: PageNotesData = {
      ...DATA,
      page: { ...DATA.page, title: "" },
      notes: [note(1, "x", "area", at(DATA.notes, 2).anchor as unknown as Record<string, unknown>, { url: "" })],
    };
    for (const level of LEVELS) {
      const parsed = parsePageNotesText(formatNotes(empty, level));
      expect(parsed).toMatchObject({ title: "", path: "", window: { w: 1440, h: 900 } });
      expect(parsed?.notes).toHaveLength(1);
    }
  });

  it("reads words that run over several lines as one line, as the formatter writes them", () => {
    const multi: PageNotesData = {
      ...DATA,
      notes: [note(1, "first line\nsecond line", "area", at(DATA.notes, 2).anchor as unknown as Record<string, unknown>)],
    };
    const parsed = parsePageNotesText(formatNotes(multi, "standard"));
    expect(at(parsed?.notes ?? [], 0).words).toBe("first line second line");
  });
});

describe.each(LEVELS)("words with backslashes, written at the %s level", (level) => {
  const WORDS = [
    "Copy it to C:\\data\\x now",
    "The folder is C:\\data\\",
    'a\\"b and "c" \\',
    "ends with two \\\\",
    "\\\\server\\share · /elsewhere [text 1,2 3x4]\\",
  ];

  it("reads every note's words back exactly", () => {
    const area = at(DATA.notes, 2).anchor as unknown as Record<string, unknown>;
    const data: PageNotesData = {
      ...DATA,
      notes: WORDS.map((words, index) => note(index + 1, words, "area", area)),
    };
    const parsed = parsePageNotesText(formatNotes(data, level));
    expect(parsed?.notes.map((read) => read.words)).toEqual(WORDS);
    expect(parsed?.notes.map((read) => read.n)).toEqual([1, 2, 3, 4, 5]);
    for (const read of parsed?.notes ?? []) {
      expect(read.kind).toBe("area");
      expect(read.path).toBeNull();
    }
  });
});
