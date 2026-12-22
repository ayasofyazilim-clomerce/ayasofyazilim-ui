import {
  MAX_PARSED_NOTES,
  MAX_PARSED_TEXT_LENGTH,
  parsePageNotesText,
  type ParsedPageNote,
} from "../lib/page-notes-text";

/**
 * `parsePageNotesText` reads what `formatNotes` writes. The fixtures are the three levels of the same three notes as the
 * formatter writes them (the round trip with the formatter itself is in `page-notes-roundtrip.test.ts`), then the cases a
 * real item can hold, and then text that somebody wrote to break a reader.
 */

/** An item that must exist: the tests index lists they have just checked. */
function at<T>(items: readonly T[], index: number): T {
  const item = items[index];
  if (item === undefined) throw new Error(`No item at ${index}`);
  return item;
}

const STANDARD = [
  "Notes (3) · Orders · /en/orders · 1440x900",
  "",
  '1. "Date looks wrong" [element 612,340 118x19]',
  '   - cell "29 Dec 2026", column "Due date", in the table "Orders"',
  '   - [data-testid="order-due-date"]',
  '2. "Typo in the name?" [text 120,500 210x18]',
  '   - the text "Delivery address"',
  "   - picture: screenshot-20261219-101530.png",
  '3. "Too much space here" [area 434,108 490x82]',
  '   - area 490x82 at 434,108, covering the cards "Open", "Late" and "Done"',
].join("\n");

const DETAILED = [
  "Notes (2) · Orders · /en/orders · 1440x900 · dark",
  "",
  '1. "Date looks wrong" [element 612,340 118x19]',
  '   - cell "29 Dec 2026", column "Due date", in the table "Orders"',
  '   - [data-testid="order-due-date"]',
  "   - box 118x19 at 24,310 in main",
  '   - under the heading "Open orders"',
  '2. "Typo in the name?" [text 120,500 210x18]',
  '   - the text "Delivery address"',
  "   - between “…Ship to” and “for the customer…”",
  "   - box 210x18 at 120,500 in main",
].join("\n");

const SHORT = [
  "Notes (3) · Orders · /en/orders · 1440x900",
  "",
  '1. "Date looks wrong" [element 612,340 118x19] — cell "29 Dec 2026"',
  '2. "Typo in the name?" [text 120,500 210x18] — the text "Delivery address" · picture: screenshot-1.png',
  '3. "Too much space here" [area 434,108 490x82] — area 490x82 at 434,108',
].join("\n");

describe("parsePageNotesText: a block as the formatter writes it", () => {
  it("reads the header from its right side, the notes and the lines under them", () => {
    const parsed = parsePageNotesText(STANDARD);
    expect(parsed).not.toBeNull();
    if (!parsed) return;
    expect(parsed.title).toBe("Orders");
    expect(parsed.path).toBe("/en/orders");
    expect(parsed.window).toEqual({ w: 1440, h: 900 });
    expect(parsed.scheme).toBeNull();
    expect(parsed.before).toBe("");
    expect(parsed.block).toBe(STANDARD);
    expect(parsed.notes).toHaveLength(3);

    expect(at(parsed.notes, 0)).toEqual<ParsedPageNote>({
      n: 1,
      words: "Date looks wrong",
      kind: "element",
      path: null,
      box: { x: 612, y: 340, w: 118, h: 19 },
      lines: [
        'cell "29 Dec 2026", column "Due date", in the table "Orders"',
        '[data-testid="order-due-date"]',
      ],
    });
    expect(at(parsed.notes, 1)).toMatchObject({
      n: 2,
      words: "Typo in the name?",
      kind: "text",
      box: { x: 120, y: 500, w: 210, h: 18 },
      lines: [
        'the text "Delivery address"',
        "picture: screenshot-20261219-101530.png",
      ],
    });
    expect(at(parsed.notes, 2)).toMatchObject({
      n: 3,
      kind: "area",
      box: { x: 434, y: 108, w: 490, h: 82 },
    });
  });

  it("reads the theme that only the detailed level writes, and keeps every line under a note", () => {
    const parsed = parsePageNotesText(DETAILED);
    expect(parsed?.scheme).toBe("dark");
    expect(parsed?.window).toEqual({ w: 1440, h: 900 });
    expect(parsed?.path).toBe("/en/orders");
    expect(parsed?.title).toBe("Orders");
    expect(at(parsed?.notes ?? [], 0).lines).toHaveLength(4);
    expect(at(parsed?.notes ?? [], 1).lines).toEqual([
      'the text "Delivery address"',
      "between “…Ship to” and “for the customer…”",
      "box 210x18 at 120,500 in main",
    ]);
  });

  it("gives a note of the shortest level one line, the text after the token", () => {
    const parsed = parsePageNotesText(SHORT);
    expect(parsed?.notes).toHaveLength(3);
    expect(at(parsed?.notes ?? [], 0)).toMatchObject({
      words: "Date looks wrong",
      kind: "element",
      box: { x: 612, y: 340, w: 118, h: 19 },
      lines: ['cell "29 Dec 2026"'],
    });
    // The picture is a part of the same line: its word is the sender's, so it cannot be told apart.
    expect(at(parsed?.notes ?? [], 1).lines).toEqual([
      'the text "Delivery address" · picture: screenshot-1.png',
    ]);
  });

  it("returns the sender's own words above the block, and reads the last block only", () => {
    const text = `The dates look wrong.\nIt happens every time.\n\n${STANDARD}`;
    const parsed = parsePageNotesText(text);
    expect(parsed?.before).toBe(
      "The dates look wrong.\nIt happens every time.",
    );
    expect(parsed?.block).toBe(STANDARD);
    expect(parsed?.notes).toHaveLength(3);
  });

  it("reads a text with Windows line breaks", () => {
    const parsed = parsePageNotesText(
      `Words\r\n\r\n${STANDARD.replace(/\n/g, "\r\n")}`,
    );
    expect(parsed?.before).toBe("Words");
    expect(parsed?.notes).toHaveLength(3);
    expect(at(parsed?.notes ?? [], 0).lines[1]).toBe(
      '[data-testid="order-due-date"]',
    );
  });

  it("reads a header whose title holds the separator, is empty, or whose address is empty", () => {
    const both = (header: string) =>
      parsePageNotesText(
        `${header}\n\n1. "x" [area 1,2 3x4]\n   - area 3x4 at 1,2`,
      );
    expect(both("Notes (1) · Orders · Late · /orders · 800x600")).toMatchObject(
      {
        title: "Orders · Late",
        path: "/orders",
        window: { w: 800, h: 600 },
      },
    );
    expect(both("Notes (1) · /orders · 800x600")).toMatchObject({
      title: "",
      path: "/orders",
    });
    expect(both("Notes (1) · Orders ·  · 800x600")).toMatchObject({
      title: "Orders",
      path: "",
    });
    expect(both("Notes (1) ·  · 800x600")).toMatchObject({
      title: "",
      path: "",
    });
  });

  it("takes the first word of the header as the sender's translation", () => {
    const parsed = parsePageNotesText(
      'Notlar (1) · Siparişler · /tr/siparisler · 1280x720\n\n1. "Tarih yanlış" [element 1,2 3x4]\n   - düğme "Kaydet"',
    );
    expect(parsed?.title).toBe("Siparişler");
    expect(at(parsed?.notes ?? [], 0).lines).toEqual(['düğme "Kaydet"']);
  });

  it("gives a note made on another page its address, and leaves the others without one", () => {
    const parsed = parsePageNotesText(
      [
        "Notes (3) · Orders · /en/orders · 1440x900",
        "",
        '1. "One" [element 1,2 3x4]',
        '2. "Two" · /en/customers [area 10,20 30x40]',
        '3. "Three" · /en/customers/:id [element 5,6 7x8] — the button "Save"',
      ].join("\n"),
    );
    expect(parsed?.notes.map((note) => note.path)).toEqual([
      null,
      "/en/customers",
      "/en/customers/:id",
    ]);
    expect(at(parsed?.notes ?? [], 1)).toMatchObject({
      kind: "area",
      box: { x: 10, y: 20, w: 30, h: 40 },
    });
    expect(at(parsed?.notes ?? [], 2).lines).toEqual(['the button "Save"']);
  });

  it("reads negative and fractional places, and no box for a token without numbers", () => {
    const parsed = parsePageNotesText(
      [
        "Notes (3) · T · /p · 100x100",
        "",
        '1. "a" [element -12,-4 30.5x20]',
        '2. "b" [text]',
        '3. "c" [area 1,2 0x0]',
      ].join("\n"),
    );
    expect(at(parsed?.notes ?? [], 0).box).toEqual({
      x: -12,
      y: -4,
      w: 30.5,
      h: 20,
    });
    expect(at(parsed?.notes ?? [], 1)).toMatchObject({
      kind: "text",
      box: null,
    });
    expect(at(parsed?.notes ?? [], 2)).toMatchObject({
      kind: "area",
      box: { x: 1, y: 2, w: 0, h: 0 },
    });
  });
});

describe("parsePageNotesText: an item that has less than today's block", () => {
  it("gives cards without a kind and without a place for a block sent before the token", () => {
    const parsed = parsePageNotesText(
      [
        "Notes (2) · Orders · /en/orders · 1440x900",
        "",
        '1. "Date looks wrong"',
        '   - cell "29 Dec 2026", column "Due date"',
        '2. "Typo" · /en/customers',
        '   - the text "Delivery address"',
      ].join("\n"),
    );
    expect(parsed?.window).toEqual({ w: 1440, h: 900 });
    expect(parsed?.notes).toEqual<ParsedPageNote[]>([
      {
        n: 1,
        words: "Date looks wrong",
        kind: null,
        path: null,
        box: null,
        lines: ['cell "29 Dec 2026", column "Due date"'],
      },
      {
        n: 2,
        words: "Typo",
        kind: null,
        path: "/en/customers",
        box: null,
        lines: ['the text "Delivery address"'],
      },
    ]);
  });

  it("reads the shortest level of a block sent before the token", () => {
    const parsed = parsePageNotesText(
      'Notes (1) · Orders · /en/orders · 1440x900\n\n1. "Date looks wrong" — cell "29 Dec 2026"',
    );
    expect(at(parsed?.notes ?? [], 0)).toMatchObject({
      kind: null,
      box: null,
      lines: ['cell "29 Dec 2026"'],
    });
  });

  it("gives a note with no dash lines an empty list", () => {
    const parsed = parsePageNotesText(
      'Notes (1) · T · /p · 1x1\n\n1. "x" [element 0,0 1x1]',
    );
    expect(at(parsed?.notes ?? [], 0).lines).toEqual([]);
  });

  it("gives no window for a size of zero, and still reads the notes", () => {
    const parsed = parsePageNotesText(
      'Notes (1) · T · /p · 0x0\n\n1. "x" [element 0,0 1x1]',
    );
    expect(parsed?.window).toBeNull();
    expect(parsed?.notes).toHaveLength(1);
  });
});

describe("parsePageNotesText: the words of a note", () => {
  const one = (head: string, header = "Notes (1) · T · /p · 800x600") =>
    parsePageNotesText(`${header}\n\n${head}\n   - area 3x4 at 1,2`);

  it("reads back a quote inside the words, which the formatter writes as backslash and quote", () => {
    const parsed = one('1. "Press \\"Save\\" now" [element 1,2 3x4]');
    expect(at(parsed?.notes ?? [], 0)).toMatchObject({
      words: 'Press "Save" now',
      kind: "element",
      box: { x: 1, y: 2, w: 3, h: 4 },
    });
  });

  it("is not fooled by brackets, a dash or a middle dot in the words, or by a token that is part of them", () => {
    const words =
      'see [area 9,9 9x9] — and · /elsewhere [text] then \\"[element 1,1 1x1]\\"';
    const parsed = one(`1. "${words}" [area 10,20 30x40]`);
    expect(at(parsed?.notes ?? [], 0)).toMatchObject({
      words:
        'see [area 9,9 9x9] — and · /elsewhere [text] then "[element 1,1 1x1]"',
      kind: "area",
      path: null,
      box: { x: 10, y: 20, w: 30, h: 40 },
    });
  });

  it("reads the words of a note that ends in a backslash", () => {
    const parsed = one('1. "the folder is C:\\Users\\" [text 1,2 3x4]');
    expect(at(parsed?.notes ?? [], 0)).toMatchObject({
      words: "the folder is C:\\Users\\",
      kind: "text",
      box: { x: 1, y: 2, w: 3, h: 4 },
    });
  });

  it("keeps the words of the shortest level apart from the text that follows", () => {
    const parsed = one(
      '1. "Say \\"hi\\"" [text 1,2 3x4] — the text "Hello \\"world\\""',
    );
    expect(at(parsed?.notes ?? [], 0)).toMatchObject({
      words: 'Say "hi"',
      lines: ['the text "Hello \\"world\\""', "area 3x4 at 1,2"],
    });
  });

  it("keeps words in any script as they are", () => {
    const parsed = one(
      '1. "Tarih yanlış, 日付が違う, تاريخ" [element 1,2 3x4]',
    );
    expect(at(parsed?.notes ?? [], 0).words).toBe(
      "Tarih yanlış, 日付が違う, تاريخ",
    );
  });
});

describe("parsePageNotesText: text that is not a block", () => {
  it.each([
    ["an empty text", ""],
    ["plain words", "The dates look wrong.\nIt happens every time."],
    ["a header with no notes", "Notes (1) · T · /p · 800x600"],
    [
      "a header with a blank line and no notes",
      "Notes (1) · T · /p · 800x600\n\n",
    ],
    ["a header with no size", '\nNotes (1) · T · /p\n\n1. "x" [area 1,2 3x4]'],
    [
      "a header with a size that is not one",
      'Notes (1) · T · /p · wide\n\n1. "x" [area 1,2 3x4]',
    ],
    ["notes without a header", '1. "x" [area 1,2 3x4]\n   - area 3x4 at 1,2'],
    [
      "an indented header",
      '  Notes (1) · T · /p · 800x600\n\n1. "x" [area 1,2 3x4]',
    ],
    [
      "a header that does not follow a blank line",
      'Words\nNotes (1) · T · /p · 800x600\n\n1. "x" [area 1,2 3x4]',
    ],
    [
      "a block that starts at note 2",
      'Notes (1) · T · /p · 800x600\n\n2. "x" [area 1,2 3x4]',
    ],
    [
      "note numbers that repeat",
      'Notes (2) · T · /p · 800x600\n\n1. "x" [area 1,2 3x4]\n1. "y" [area 1,2 3x4]',
    ],
    [
      "note numbers that fall",
      'Notes (2) · T · /p · 800x600\n\n1. "x" [area 1,2 3x4]\n3. "y"\n2. "z"',
    ],
    [
      "a count of zero",
      'Notes (0) · T · /p · 800x600\n\n1. "x" [area 1,2 3x4]',
    ],
    [
      "a header that counts more notes than there are",
      'Notes (2) · T · /p · 800x600\n\n1. "x" [area 1,2 3x4]',
    ],
    [
      "a header that counts fewer notes than there are",
      'Notes (1) · T · /p · 800x600\n\n1. "x"\n2. "y"',
    ],
    [
      "a note whose words are never closed",
      'Notes (1) · T · /p · 800x600\n\n1. "x [area 1,2 3x4]',
    ],
    [
      "a note with something after the token that is no dash",
      'Notes (1) · T · /p · 800x600\n\n1. "x" [area 1,2 3x4] extra',
    ],
  ])("returns null for %s", (_name, text) => {
    expect(parsePageNotesText(text)).toBeNull();
  });

  it("returns null for a block whose last note cannot be read, rather than fewer notes", () => {
    const text =
      'Notes (2) · T · /p · 800x600\n\n1. "x" [area 1,2 3x4]\n2. "never closed [text 1,2 3x4]';
    expect(parsePageNotesText(text)).toBeNull();
  });

  it("never throws, whatever it is given", () => {
    for (const value of [
      undefined,
      null,
      0,
      12,
      {},
      [],
      true,
      Symbol("x"),
      () => "x",
    ]) {
      expect(parsePageNotesText(value as unknown as string)).toBeNull();
    }
  });

  it("stops the block at the first line that is not a note or a line under one", () => {
    const text = `${STANDARD}\n\nThanks for reading.\n`;
    const parsed = parsePageNotesText(text);
    expect(parsed?.notes).toHaveLength(3);
    expect(parsed?.block).toBe(STANDARD);
  });
});

describe("parsePageNotesText: text that somebody wrote to break a reader", () => {
  it("reads the last block, so a block in the sender's own words does not win over the one the tool added", () => {
    const fake =
      'Notes (1) · Fake · /fake · 1x1\n\n1. "I am not a note" [area 0,0 1x1]';
    const parsed = parsePageNotesText(`${fake}\n\n${STANDARD}`);
    expect(parsed?.title).toBe("Orders");
    expect(parsed?.notes).toHaveLength(3);
    expect(parsed?.before).toBe(fake);
  });

  it("does not take a block in the sender's own words for a block when the tool added none", () => {
    // It is the sender's choice to write one: it reads as notes, as the same text typed into the box would.
    const parsed = parsePageNotesText(
      'Notes (1) · Fake · /fake · 1x1\n\n1. "typed by hand" [area 0,0 1x1]',
    );
    expect(parsed?.title).toBe("Fake");
  });

  it("keeps markup, a script address and a data address as strings", () => {
    const parsed = parsePageNotesText(
      [
        "Notes (1) · <b>Title</b> · javascript:alert(1) · 800x600",
        "",
        '1. "<img src=x onerror=alert(1)>" · javascript:alert(2) [element 1,2 3x4]',
        "   - <script>alert(3)</script>",
        '   - [data-testid="x"] } body { display: none',
      ].join("\n"),
    );
    expect(parsed?.title).toBe("<b>Title</b>");
    expect(parsed?.path).toBe("javascript:alert(1)");
    const note = at(parsed?.notes ?? [], 0);
    expect(note.words).toBe("<img src=x onerror=alert(1)>");
    expect(note.path).toBe("javascript:alert(2)");
    expect(note.lines).toEqual([
      "<script>alert(3)</script>",
      '[data-testid="x"] } body { display: none',
    ]);
  });

  it("gives no box for numbers that are not a place", () => {
    const boxOf = (token: string) =>
      parsePageNotesText(`Notes (1) · T · /p · 800x600\n\n1. "x" ${token}`)
        ?.notes[0]?.box;
    expect(boxOf("[area 1,2 3x4]")).toEqual({ x: 1, y: 2, w: 3, h: 4 });
    expect(boxOf("[area NaN,NaN NaNxNaN]")).toBeNull();
    expect(boxOf("[area Infinity,0 1x1]")).toBeNull();
    expect(boxOf("[area 99999999999,0 1x1]")).toBeNull();
    expect(boxOf("[area 1,2 -3x4]")).toBeNull();
    expect(boxOf("[area 1e3,2 3x4]")).toBeNull();
    expect(boxOf("[area 1,2 3x4 5]")).toBeNull();
  });

  it("gives no window for a size that is not a window, and still reads the notes", () => {
    const parsed = parsePageNotesText(
      'Notes (1) · T · /p · 999999999x1\n\n1. "x" [area 1,2 3x4]',
    );
    expect(parsed?.window).toBeNull();
    expect(parsed?.notes).toHaveLength(1);
  });

  it("refuses text over the limit, and a block of more notes than a tool makes", () => {
    expect(
      parsePageNotesText("x".repeat(MAX_PARSED_TEXT_LENGTH + 1)),
    ).toBeNull();
    const many = (count: number) =>
      [`Notes (${count}) · T · /p · 800x600`, ""]
        .concat(
          Array.from(
            { length: count },
            (_value, index) => `${index + 1}. "n" [area 1,2 3x4]`,
          ),
        )
        .join("\n");
    expect(parsePageNotesText(many(MAX_PARSED_NOTES))?.notes).toHaveLength(
      MAX_PARSED_NOTES,
    );
    expect(parsePageNotesText(many(MAX_PARSED_NOTES + 1))).toBeNull();
  });

  it("refuses a line no block has, and does so quickly", () => {
    const long = `Notes (1) · T · /p · 800x600\n\n1. "${'" · '.repeat(15_000)}" [area 1,2 3x4]`;
    const started = Date.now();
    expect(parsePageNotesText(long)).toBeNull();
    expect(Date.now() - started).toBeLessThan(1000);
  });

  describe("each of its limits, on both sides of the line", () => {
    const header = "Notes (1) · T · /p · 800x600";
    const block = (note: string, rest: string[] = []) =>
      [header, "", note, ...rest].join("\n");

    it("reads a text just under the length limit and refuses one just over it, whatever the length is made of", () => {
      const under = `${"a".repeat(MAX_PARSED_TEXT_LENGTH - STANDARD.length - 2)}\n\n${STANDARD}`;
      expect(under).toHaveLength(MAX_PARSED_TEXT_LENGTH);
      expect(parsePageNotesText(under)?.notes).toHaveLength(3);
      expect(parsePageNotesText(`a${under}`)).toBeNull();
    });

    it("reads a note line of 2000 characters and refuses one of 2001, the same for a line under it", () => {
      const line = (length: number, prefix: string, suffix: string) =>
        `${prefix}${"w".repeat(length - prefix.length - suffix.length)}${suffix}`;

      expect(
        parsePageNotesText(block(line(2000, '1. "', '" [area 1,2 3x4]')))
          ?.notes,
      ).toHaveLength(1);
      expect(
        parsePageNotesText(block(line(2001, '1. "', '" [area 1,2 3x4]'))),
      ).toBeNull();

      const note = '1. "x" [area 1,2 3x4]';
      expect(
        parsePageNotesText(block(note, [line(2000, "   - ", "")]))?.notes[0]
          ?.lines,
      ).toHaveLength(1);
      expect(
        parsePageNotesText(block(note, [line(2001, "   - ", "")])),
      ).toBeNull();
    });

    it("reads a header line of 2000 characters and refuses one of 2001", () => {
      const withTitle = (length: number) => {
        const fixed = "Notes (1) ·  · /p · 800x600";
        return `Notes (1) · ${"t".repeat(length - fixed.length)} · /p · 800x600`;
      };
      expect(withTitle(2000)).toHaveLength(2000);
      expect(
        parsePageNotesText(`${withTitle(2000)}\n\n1. "x" [area 1,2 3x4]`)
          ?.notes,
      ).toHaveLength(1);
      expect(
        parsePageNotesText(`${withTitle(2001)}\n\n1. "x" [area 1,2 3x4]`),
      ).toBeNull();
    });

    it("reads a header word of 40 characters, a translation, and refuses one of 41", () => {
      const tail = ' (1) · T · /p · 800x600\n\n1. "x" [area 1,2 3x4]';
      expect(
        parsePageNotesText(`${"N".repeat(40)}${tail}`)?.notes,
      ).toHaveLength(1);
      expect(parsePageNotesText(`${"N".repeat(41)}${tail}`)).toBeNull();
    });

    it("gives a box up to 100,000 pixels from the corner and no box beyond it", () => {
      const boxOf = (token: string) =>
        parsePageNotesText(block(`1. "x" ${token}`))?.notes[0]?.box;
      expect(boxOf("[area 100000,0 1x1]")).toEqual({
        x: 100000,
        y: 0,
        w: 1,
        h: 1,
      });
      expect(boxOf("[area -100000,0 1x1]")).toEqual({
        x: -100000,
        y: 0,
        w: 1,
        h: 1,
      });
      expect(boxOf("[area 100001,0 1x1]")).toBeNull();
      expect(boxOf("[area 5000000,0 1x1]")).toBeNull();
      expect(boxOf("[area 0,0 1x100001]")).toBeNull();
    });

    it("gives a window up to 20 times as wide as it is tall, or the other way round, and none beyond it", () => {
      const windowOf = (size: string) =>
        parsePageNotesText(
          `Notes (1) · T · /p · ${size}\n\n1. "x" [area 1,2 3x4]`,
        )?.window;
      expect(windowOf("1440x900")).toEqual({ w: 1440, h: 900 });
      expect(windowOf("2000x100")).toEqual({ w: 2000, h: 100 });
      expect(windowOf("100x2000")).toEqual({ w: 100, h: 2000 });
      expect(windowOf("2001x100")).toBeNull();
      expect(windowOf("100x2001")).toBeNull();
      expect(windowOf("1x100000")).toBeNull();
      expect(windowOf("100000x100000")).toEqual({ w: 100000, h: 100000 });
    });

    it("reads a note whose first line has 100 quotes and refuses one with 101", () => {
      const quotes = (escaped: number) =>
        `1. "${'\\"'.repeat(escaped)}" [element 1,2 3x4]`;
      // Each escaped quote in the words is one candidate, and so is the closing quote.
      expect(parsePageNotesText(block(quotes(99)))?.notes[0]?.words).toBe(
        '"'.repeat(99),
      );
      expect(parsePageNotesText(block(quotes(100)))).toBeNull();
    });

    it("reads 30 lines under a note and refuses 31", () => {
      const lines = (count: number) =>
        Array.from({ length: count }, (_value, index) => `   - line ${index}`);
      const note = '1. "x" [area 1,2 3x4]';
      expect(
        parsePageNotesText(block(note, lines(30)))?.notes[0]?.lines,
      ).toHaveLength(30);
      expect(parsePageNotesText(block(note, lines(31)))).toBeNull();
    });
  });

  describe("words with backslashes, which the formatter escapes as two", () => {
    const one = (head: string) =>
      parsePageNotesText(
        `Notes (1) · T · /p · 800x600\n\n${head}\n   - area 3x4 at 1,2`,
      );

    it("reads two backslashes as one, and a quote after an odd number of them as part of the words", () => {
      // The words `C:\data\x now` are written with each backslash doubled.
      expect(one('1. "C:\\\\data\\\\x now" [text 1,2 3x4]')?.notes[0]).toMatchObject({
        words: "C:\\data\\x now",
        kind: "text",
      });
      // `a\"b` (a, backslash, quote, b) is written `a\\\"b`: three backslashes before the quote.
      expect(one('1. "a\\\\\\"b" [text 1,2 3x4]')?.notes[0]).toMatchObject({
        words: 'a\\"b',
      });
    });

    it("finds the closing quote after words that end in a backslash, at the shortest level too", () => {
      expect(one('1. "the folder is C:\\\\data\\\\" [text 1,2 3x4]')?.notes[0]).toMatchObject({
        words: "the folder is C:\\data\\",
        kind: "text",
        box: { x: 1, y: 2, w: 3, h: 4 },
      });
      // Words that end in a backslash and hold a quote followed by what looks like the rest of the line.
      expect(
        one('1. "x\\" · y\\\\" [element 1,2 3x4] — the text "q"')?.notes[0],
      ).toMatchObject({
        words: 'x" · y\\',
        path: null,
        kind: "element",
        lines: ['the text "q"', "area 3x4 at 1,2"],
      });
    });

    it("leaves a backslash that does not stand before a backslash or a quote as it is", () => {
      expect(one('1. "C:\\Users\\bob \\n" [text 1,2 3x4]')?.notes[0]?.words).toBe(
        "C:\\Users\\bob \\n",
      );
    });
  });

  describe("words that end in a backslash, which an older formatter did not escape", () => {
    const one = (head: string) =>
      parsePageNotesText(
        `Notes (1) · T · /p · 800x600\n\n${head}\n   - area 3x4 at 1,2`,
      );

    it("closes the note at the last quote that fits, when its closing quote is written like an escaped one", () => {
      // The words `x" · y\` are written `x\" · y\` and then the closing quote: two quotes look escaped, and the first
      // is followed by what looks like an address and a token. The last one is the closing quote.
      expect(one('1. "x\\" · y\\" [element 1,2 3x4]')?.notes[0]).toMatchObject({
        words: 'x" · y\\',
        path: null,
        kind: "element",
        box: { x: 1, y: 2, w: 3, h: 4 },
      });
      expect(one('1. "a\\" — b\\" [text 1,2 3x4]')?.notes[0]).toMatchObject({
        words: 'a" — b\\',
        kind: "text",
        lines: ["area 3x4 at 1,2"],
      });
    });

    it("prefers a closing quote that is not written like an escaped one, so ordinary words are read as before", () => {
      expect(
        one('1. "say \\"hi\\" — then \\"bye\\"" [area 1,2 3x4]')?.notes[0],
      ).toMatchObject({
        words: 'say "hi" — then "bye"',
        kind: "area",
      });
    });
  });

  it("is quick on a big text of header-like lines, quotes and white space", () => {
    const started = Date.now();
    const headers = Array.from(
      { length: 2000 },
      () => "Notes (1) · T · /p · 800x600",
    ).join("\n\n");
    expect(parsePageNotesText(headers)).toBeNull();
    expect(parsePageNotesText(`${" ".repeat(50_000)}x`)).toBeNull();
    expect(
      parsePageNotesText(`\n\n${"\t ".repeat(20_000)}\n${STANDARD}`)?.notes,
    ).toHaveLength(3);
    expect(parsePageNotesText(`${'1. "'.repeat(10_000)}`)).toBeNull();
    expect(Date.now() - started).toBeLessThan(2000);
  });
});
