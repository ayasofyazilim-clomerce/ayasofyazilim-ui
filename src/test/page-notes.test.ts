import {
  DEFAULT_PAGE_NOTES_WORDS,
  MAX_NOTES,
  NOTE_MAX_LENGTH,
  describePage,
  fitNotes,
  formatNotes,
  isPageNotesData,
  pathOf,
  type PageNote,
  type PageNotesData,
  type PageNotesWords,
} from "@ayasofyazilim-clomerce/ui/lib/page-notes";
import {
  describeArea,
  describeElement,
  describeRange,
  type AreaAnchor,
  type ElementAnchor,
  type TextAnchor,
} from "@ayasofyazilim-clomerce/ui/lib/page-anchors";

const ELEMENT: ElementAnchor = {
  name: 'cell "29 Dec 2026"',
  testId: { id: "order-due-date", inside: false, unique: true },
  id: null,
  selector: '[data-testid="order-due-date"]',
  text: "29 Dec 2026",
  box: { x: 300, y: 200, w: 120, h: 24 },
  windowBox: { x: 300, y: 76, w: 120, h: 24 },
  scroller: '[data-testid="content"]',
  context: {
    heading: "Open orders",
    landmark: "main",
    within: 'table "Orders"',
    column: "Due date",
  },
};

const TEXT: TextAnchor = {
  quote: "Delivery address",
  prefix: "Valid ",
  suffix: "Can",
  block: "#para",
  box: { x: 20, y: 460, w: 140, h: 20 },
  windowBox: { x: 20, y: 380, w: 140, h: 20 },
  scroller: "window",
};

const AREA: AreaAnchor = {
  scroller: '[data-testid="content"]',
  box: { x: 434, y: 348, w: 490, h: 82 },
  windowBox: { x: 434, y: 108, w: 490, h: 82 },
  covers: ['card "Open"', 'card "Late"', 'card "Done"'],
};

function note(partial: Partial<PageNote> & Pick<PageNote, "n" | "kind" | "anchor" | "note">): PageNote {
  return {
    v: 1,
    url: "/en/orders",
    at: "2026-12-19T10:15:30.000Z",
    ...partial,
  };
}

const PAGE = {
  title: "Orders",
  lang: "en",
  scheme: "light" as const,
  viewport: { w: 1440, h: 900, dpr: 2 },
};

const DATA: PageNotesData = {
  v: 1,
  page: PAGE,
  notes: [
    note({ n: 1, kind: "element", note: "Date looks wrong", anchor: ELEMENT }),
    note({
      n: 2,
      kind: "text",
      note: "Typo in the name?",
      anchor: TEXT,
      picture: "screenshot-20261219-101530.png",
    }),
    note({ n: 3, kind: "area", note: "Too much space here", anchor: AREA }),
  ],
};

describe("constants", () => {
  it("are 10 notes of 500 characters; enforcing them is the interface's job", () => {
    expect(MAX_NOTES).toBe(10);
    expect(NOTE_MAX_LENGTH).toBe(500);
  });
});

describe("pathOf", () => {
  it.each([
    ["/en/orders", "/en/orders"],
    ["/en/orders?x=1", "/en/orders"],
    ["/en/orders#top", "/en/orders"],
    ["/en/orders?x=1#top", "/en/orders"],
    ["https://app.example.test/en/orders?x=1#top", "/en/orders"],
    ["http://app.example.test:3000/en/orders/12", "/en/orders/12"],
    ["https://app.example.test", "/"],
    ["https://app.example.test?x=1", "/"],
    ["//app.example.test/en/orders?x=1", "/en/orders"],
    ["/", "/"],
    ["", ""],
  ])("%s is %s", (url, path) => {
    expect(pathOf(url)).toBe(path);
  });

  it("never keeps a query or a hash", () => {
    expect(pathOf("/a?token=secret#frag")).not.toMatch(/secret|frag|\?|#/);
  });
});

describe("describePage", () => {
  afterEach(() => {
    document.title = "";
    document.documentElement.removeAttribute("lang");
    document.documentElement.className = "";
    document.documentElement.removeAttribute("data-theme");
    document.documentElement.style.removeProperty("color-scheme");
    delete (window as unknown as Record<string, unknown>).matchMedia;
  });

  it("gives the title, the language and the size of the window", () => {
    document.title = "Orders";
    document.documentElement.lang = "tr";
    Object.defineProperty(window, "innerWidth", { value: 1440.4, configurable: true });
    Object.defineProperty(window, "innerHeight", { value: 900, configurable: true });
    Object.defineProperty(window, "devicePixelRatio", { value: 2, configurable: true });
    expect(describePage()).toEqual({
      title: "Orders",
      lang: "tr",
      scheme: "light",
      viewport: { w: 1440, h: 900, dpr: 2 },
    });
  });

  it("reads the theme from the class on <html> first, then data-theme", () => {
    document.documentElement.classList.add("dark");
    expect(describePage().scheme).toBe("dark");
    document.documentElement.className = "";
    document.documentElement.setAttribute("data-theme", "dark");
    expect(describePage().scheme).toBe("dark");
    document.documentElement.setAttribute("data-theme", "light");
    expect(describePage().scheme).toBe("light");
  });

  it("follows the system only when the page says it does, and does not fail without matchMedia", () => {
    document.documentElement.style.setProperty("color-scheme", "light dark");
    expect(describePage().scheme).toBe("light");
    window.matchMedia = ((query: string) => ({
      matches: query.includes("dark"),
    })) as typeof window.matchMedia;
    expect(describePage().scheme).toBe("dark");
    document.documentElement.style.setProperty("color-scheme", "dark");
    delete (window as unknown as Record<string, unknown>).matchMedia;
    expect(describePage().scheme).toBe("dark");
  });

  it("is light when nothing says otherwise", () => {
    expect(describePage().scheme).toBe("light");
  });
});

describe("formatNotes", () => {
  it("writes the short level: one line for each note", () => {
    expect(formatNotes(DATA, "short")).toBe(
      [
        "Notes (3) · Orders · /en/orders · 1440x900",
        "",
        '1. "Date looks wrong" [element 300,76 120x24] — cell "29 Dec 2026"',
        '2. "Typo in the name?" [text 20,380 140x20] — the text "Delivery address" · picture: screenshot-20261219-101530.png',
        '3. "Too much space here" [area 434,108 490x82] — area 490x82 at 434,108',
      ].join("\n")
    );
  });

  it("writes the standard level: what each points at, and how to find it", () => {
    expect(formatNotes(DATA, "standard")).toBe(
      [
        "Notes (3) · Orders · /en/orders · 1440x900",
        "",
        '1. "Date looks wrong" [element 300,76 120x24]',
        '   - cell "29 Dec 2026", column "Due date", in the table "Orders"',
        '   - [data-testid="order-due-date"]',
        '2. "Typo in the name?" [text 20,380 140x20]',
        '   - the text "Delivery address"',
        "   - picture: screenshot-20261219-101530.png",
        '3. "Too much space here" [area 434,108 490x82]',
        '   - area 490x82 at 434,108, covering the cards "Open", "Late", "Done"',
      ].join("\n")
    );
  });

  it("writes the detailed level: also the box, the selector, the quote's neighbours, the heading and the theme", () => {
    const data: PageNotesData = {
      ...DATA,
      notes: [
        note({
          n: 1,
          kind: "element",
          note: "Date looks wrong",
          anchor: { ...ELEMENT, selector: 'table[data-testid="orders-table"] td:last-child' },
        }),
        ...DATA.notes.slice(1),
      ],
    };
    expect(formatNotes(data, "detailed")).toBe(
      [
        "Notes (3) · Orders · /en/orders · 1440x900 · light",
        "",
        '1. "Date looks wrong" [element 300,76 120x24]',
        '   - cell "29 Dec 2026", column "Due date", in the table "Orders"',
        '   - [data-testid="order-due-date"]',
        '   - selector: table[data-testid="orders-table"] td:last-child',
        '   - box 120x24 at 300,200 in [data-testid="content"]',
        '   - under the heading "Open orders"',
        "   - in the main",
        '2. "Typo in the name?" [text 20,380 140x20]',
        '   - the text "Delivery address"',
        "   - between “…Valid” and “Can…”",
        "   - in #para",
        "   - box 140x20 at 20,460",
        "   - picture: screenshot-20261219-101530.png",
        '3. "Too much space here" [area 434,108 490x82]',
        '   - area 490x82 at 434,108, covering the cards "Open", "Late", "Done"',
        '   - box 490x82 at 434,348 in [data-testid="content"]',
      ].join("\n")
    );
  });

  it("ends the first line of each note with its kind and its place in the window, at every level, in no language", () => {
    const words = { ...DEFAULT_PAGE_NOTES_WORDS, notes: "Notlar", theText: "metin", area: "alan", at: "konum" };
    for (const level of ["short", "standard", "detailed"] as const) {
      const lines = formatNotes(DATA, level, words).split("\n");
      const heads = lines.filter((line) => /^\d+\. /.test(line));
      expect(heads.map((line) => /\[[^\]]*\]/.exec(line)?.[0])).toEqual([
        "[element 300,76 120x24]",
        "[text 20,380 140x20]",
        "[area 434,108 490x82]",
      ]);
    }
  });

  it("puts the token after the quoted words and the address, whatever the words hold, and the short line goes on after it", () => {
    const words = 'He wrote [area 1,1 2x2] and "this"';
    const data: PageNotesData = {
      ...DATA,
      notes: [
        note({ n: 1, kind: "element", note: words, anchor: ELEMENT }),
        note({ n: 2, kind: "text", note: "other page", url: "/en/other", anchor: TEXT }),
      ],
    };
    const quotedWords = '"He wrote [area 1,1 2x2] and \\"this\\""';
    for (const level of ["short", "standard", "detailed"] as const) {
      const heads = formatNotes(data, level).split("\n").filter((line) => /^\d+\. /.test(line));
      const [first = "", second = ""] = heads;
      expect(first.startsWith(`1. ${quotedWords} [element 300,76 120x24]`)).toBe(true);
      expect(second.startsWith('2. "other page" · /en/other [text 20,380 140x20]')).toBe(true);
      // Short: the rest of what the note points at follows on the same line, after a dash; the others end at the token.
      if (level === "short") expect(first).toMatch(/\] — /);
      else expect(first.endsWith("[element 300,76 120x24]")).toBe(true);
    }
  });

  it("writes only the kind when a note has no place in the window (data from before it was kept)", () => {
    const { windowBox: _element, ...element } = ELEMENT;
    const { windowBox: _text, ...text } = TEXT;
    void _element;
    void _text;
    const data: PageNotesData = {
      ...DATA,
      notes: [
        note({ n: 1, kind: "element", note: "a", anchor: element }),
        note({ n: 2, kind: "text", note: "b", anchor: text }),
      ],
    };
    const heads = formatNotes(data, "short").split("\n").filter((line) => /^\d+\. /.test(line));
    expect(heads[0]).toContain('1. "a" [element] — ');
    expect(heads[1]).toContain('2. "b" [text] — ');
  });

  it("does not repeat the selector when the test id line already is it", () => {
    const detailed = formatNotes(DATA, "detailed");
    expect(detailed.match(/order-due-date/g)).toHaveLength(1);
  });

  it("puts the dark theme in the detailed header, and only there", () => {
    const dark = { ...DATA, page: { ...PAGE, scheme: "dark" as const } };
    expect(formatNotes(dark, "detailed").split("\n")[0]).toBe(
      "Notes (3) · Orders · /en/orders · 1440x900 · dark"
    );
    expect(formatNotes(dark, "standard")).not.toMatch(/dark/);
    expect(formatNotes(dark, "short")).not.toMatch(/dark/);
  });

  it("leaves out the title when there is none, and counts the notes in the header", () => {
    const data = { ...DATA, page: { ...PAGE, title: "" }, notes: DATA.notes.slice(0, 1) };
    expect(formatNotes(data, "short").split("\n")[0]).toBe(
      "Notes (1) · /en/orders · 1440x900"
    );
  });

  it("uses the path of the first note in the header, never a query or a hash", () => {
    const data: PageNotesData = {
      ...DATA,
      notes: DATA.notes.map((entry) => ({ ...entry, url: "/en/orders?token=secret#top" })),
    };
    const text = formatNotes(data, "standard");
    expect(text.split("\n")[0]).toBe("Notes (3) · Orders · /en/orders · 1440x900");
    expect(text).not.toMatch(/secret|#top/);
  });

  it("adds its address to a note made on another page, at every level", () => {
    const data: PageNotesData = {
      ...DATA,
      notes: [
        DATA.notes[0] as PageNote,
        { ...(DATA.notes[1] as PageNote), url: "/en/invoices?tab=1" },
        { ...(DATA.notes[2] as PageNote), url: "https://app.example.test/en/orders#x" },
      ],
    };
    expect(formatNotes(data, "short")).toContain(
      '2. "Typo in the name?" · /en/invoices [text 20,380 140x20] — the text'
    );
    expect(formatNotes(data, "standard")).toContain('2. "Typo in the name?" · /en/invoices [text 20,380 140x20]\n');
    expect(formatNotes(data, "detailed")).toContain('2. "Typo in the name?" · /en/invoices [text 20,380 140x20]\n');
    for (const level of ["short", "standard", "detailed"] as const) {
      const text = formatNotes(data, level);
      // The first note, and a note on the same page, carry no address of their own.
      expect(text).toContain('1. "Date looks wrong"');
      expect(text).not.toMatch(/1\. "Date looks wrong" ·/);
      expect(text).not.toMatch(/3\. "Too much space here" ·/);
    }
  });

  it("turns a line break in a note into a space, and trims", () => {
    const data: PageNotesData = {
      ...DATA,
      notes: [
        note({
          n: 1,
          kind: "area",
          note: "  first line\r\n  second line\n\n\nthird  \n",
          anchor: AREA,
        }),
      ],
    };
    const text = formatNotes(data, "standard");
    expect(text).toContain('1. "first line second line third" [area 434,108 490x82]\n');
    expect(text.split("\n")).toHaveLength(4);
  });

  it("keeps the text of the page from breaking the lines either", () => {
    const anchor: ElementAnchor = {
      ...ELEMENT,
      name: 'button "Save\nand close"',
      selector: null,
      testId: null,
      context: { heading: "Two\nlines", landmark: null, within: null, column: null },
    };
    const data: PageNotesData = {
      ...DATA,
      notes: [note({ n: 1, kind: "element", note: "x", anchor })],
    };
    const text = formatNotes(data, "detailed");
    expect(text).toContain('button "Save and close"');
    expect(text).toContain('under the heading "Two lines"');
  });

  it("names an element by its text when its name says nothing", () => {
    const anchor: ElementAnchor = {
      ...ELEMENT,
      name: "div",
      text: "Total 12",
      context: { heading: null, landmark: null, within: null, column: null },
    };
    const data: PageNotesData = {
      ...DATA,
      notes: [note({ n: 1, kind: "element", note: "x", anchor })],
    };
    expect(formatNotes(data, "short")).toContain('1. "x" [element 300,76 120x24] — div "Total 12"');
  });

  it("falls back to the selector, then an inside test id, then the id, for the line that finds it", () => {
    const base: ElementAnchor = {
      ...ELEMENT,
      testId: null,
      context: { heading: null, landmark: null, within: null, column: null },
    };
    const line = (anchor: ElementAnchor) =>
      formatNotes(
        { ...DATA, notes: [note({ n: 1, kind: "element", note: "x", anchor })] },
        "standard"
      ).split("\n")[4];
    expect(line({ ...base, selector: "form > button" })).toBe("   - form > button");
    expect(
      line({ ...base, selector: null, testId: { id: "card-open", inside: true, unique: true } })
    ).toBe('   - inside [data-testid="card-open"]');
    expect(line({ ...base, selector: null, id: "save" })).toBe("   - #save");
    expect(
      line({ ...base, selector: "span", testId: { id: "card-open", inside: true, unique: true } })
    ).toBe("   - span");
  });

  it("cuts a long quote at 40 characters in the short level and 120 in the standard, and gives it all in the detailed", () => {
    const quote = "word ".repeat(60).trim();
    const anchor: TextAnchor = { ...TEXT, quote, prefix: "", suffix: "" };
    const data: PageNotesData = {
      ...DATA,
      notes: [note({ n: 1, kind: "text", note: "x", anchor })],
    };
    const lengthOf = (level: "short" | "standard" | "detailed") => {
      const match = /the text "([^"]*)"/.exec(formatNotes(data, level));
      return (match?.[1] ?? "").length;
    };
    expect(lengthOf("short")).toBe(40);
    expect(lengthOf("standard")).toBe(120);
    expect(lengthOf("detailed")).toBe(quote.length);
  });

  it("marks a quote that was cut when it was taken", () => {
    const anchor: TextAnchor = { ...TEXT, quote: "a".repeat(300), truncated: true };
    const data: PageNotesData = {
      ...DATA,
      notes: [note({ n: 1, kind: "text", note: "x", anchor })],
    };
    expect(formatNotes(data, "detailed")).toContain(`"${"a".repeat(300)}…"`);
  });

  it("says what is on one side of a quote when the other side is empty", () => {
    const text = (prefix: string, suffix: string) =>
      formatNotes(
        {
          ...DATA,
          notes: [note({ n: 1, kind: "text", note: "x", anchor: { ...TEXT, prefix, suffix } })],
        },
        "detailed"
      );
    expect(text("Valid ", "")).toContain("after “…Valid”");
    expect(text("", "Can be")).toContain("before “Can be…”");
    expect(text("", "")).not.toMatch(/between|after|before/);
  });

  it("groups what an area covers by role, and makes the plural", () => {
    const covers = ['button "Save"', 'card "Open"', 'card "Late"', 'link "Help"'];
    const text = formatNotes(
      { ...DATA, notes: [note({ n: 1, kind: "area", note: "x", anchor: { ...AREA, covers } })] },
      "standard"
    );
    expect(text).toContain(
      'covering the button "Save", the cards "Open", "Late" and the link "Help"'
    );
  });

  it("makes the plural of a role the way English does", () => {
    const plural = DEFAULT_PAGE_NOTES_WORDS.plural;
    expect(plural("button")).toBe("buttons");
    expect(plural("textbox")).toBe("textboxes");
    expect(plural("checkbox")).toBe("checkboxes");
    expect(plural("combobox")).toBe("comboboxes");
    expect(plural("listbox")).toBe("listboxes");
    expect(plural("progressbar")).toBe("progressbars");
    expect(plural("summary")).toBe("summaries");
    expect(plural("complementary")).toBe("complementaries");
    expect(plural("display")).toBe("displays");
    expect(plural("status")).toBe("statuses");
    expect(plural("search")).toBe("searches");
    const text = formatNotes(
      {
        ...DATA,
        notes: [
          note({
            n: 1,
            kind: "area",
            note: "x",
            anchor: { ...AREA, covers: ['textbox "A"', 'textbox "B"'] },
          }),
        ],
      },
      "standard"
    );
    expect(text).toContain('the textboxes "A", "B"');
  });

  it("writes an area that covers nothing without the covering clause", () => {
    const text = formatNotes(
      { ...DATA, notes: [note({ n: 1, kind: "area", note: "x", anchor: { ...AREA, covers: [] } })] },
      "standard"
    );
    expect(text).toContain("   - area 490x82 at 434,108\n".trimEnd());
    expect(text).not.toMatch(/covering/);
  });

  it("is an empty string when there are no notes", () => {
    for (const level of ["short", "standard", "detailed"] as const) {
      expect(formatNotes({ ...DATA, notes: [] }, level)).toBe("");
    }
  });

  it("takes every fixed word from the words given", () => {
    const rich: PageNotesData = {
      ...DATA,
      notes: [
        ...DATA.notes,
        note({
          n: 4,
          kind: "element",
          note: "a",
          anchor: {
            ...ELEMENT,
            name: 'region "Summary"',
            text: "Open 3 Late 1",
            selector: null,
            testId: { id: "card-open", inside: true, unique: true },
          },
        }),
        note({ n: 5, kind: "text", note: "b", anchor: { ...TEXT, suffix: "" } }),
        note({ n: 6, kind: "text", note: "c", anchor: { ...TEXT, prefix: "" } }),
        note({
          n: 7,
          kind: "element",
          note: "d",
          anchor: { ...ELEMENT, name: 'button "[hidden]"', text: "[hidden]" },
        }),
      ],
    };
    const words: PageNotesWords = {
      ...Object.fromEntries(
        Object.entries(DEFAULT_PAGE_NOTES_WORDS).map(([key, value]) => [
          key,
          typeof value === "string" ? `<${key}>` : value,
        ])
      ),
      plural: (role: string) => `<plural ${role}>`,
    } as PageNotesWords;
    const text = formatNotes(rich, "detailed", words);
    for (const key of Object.keys(DEFAULT_PAGE_NOTES_WORDS)) {
      if (key !== "plural") expect(text).toContain(`<${key}>`);
    }
    expect(text).toContain("<plural card>");
    // No English fixed word is left once the words given are taken out.
    const rest = text.replace(/<[^>]*>/g, "");
    for (const english of ["Notes", "covering", "column", "picture", " at ", "between", "heading"]) {
      expect(rest).not.toContain(english);
    }
  });

  it("uses another test id attribute in the words", () => {
    const text = formatNotes(DATA, "standard", {
      ...DEFAULT_PAGE_NOTES_WORDS,
      testIdAttribute: "data-qa",
    });
    expect(text).toContain('[data-qa="order-due-date"]');
  });
});

describe("fitNotes", () => {
  const lengths = {
    detailed: formatNotes(DATA, "detailed").length,
    standard: formatNotes(DATA, "standard").length,
    short: formatNotes(DATA, "short").length,
  };

  it("has three levels of different sizes, the richest the longest", () => {
    expect(lengths.short).toBeLessThan(lengths.standard);
    expect(lengths.standard).toBeLessThan(lengths.detailed);
  });

  it("picks the richest level that fits", () => {
    expect(fitNotes(DATA, 100000)?.level).toBe("detailed");
    expect(fitNotes(DATA, lengths.detailed)?.level).toBe("detailed");
    expect(fitNotes(DATA, lengths.detailed - 1)?.level).toBe("standard");
    expect(fitNotes(DATA, lengths.standard)?.level).toBe("standard");
    expect(fitNotes(DATA, lengths.standard - 1)?.level).toBe("short");
    expect(fitNotes(DATA, lengths.short)?.level).toBe("short");
  });

  it("gives the text of that level", () => {
    const fitted = fitNotes(DATA, lengths.standard);
    expect(fitted?.text).toBe(formatNotes(DATA, "standard"));
    expect((fitted?.text.length ?? Infinity) <= lengths.standard).toBe(true);
  });

  it("is null when not even the short level fits, so the caller can refuse to send", () => {
    expect(fitNotes(DATA, lengths.short - 1)).toBeNull();
    expect(fitNotes(DATA, 0)).toBeNull();
    expect(fitNotes(DATA, -5)).toBeNull();
  });

  it("never drops a note: every level that fits holds all of them", () => {
    for (const budget of [lengths.short, lengths.standard, lengths.detailed]) {
      const text = fitNotes(DATA, budget)?.text ?? "";
      for (const entry of DATA.notes) {
        expect(text).toContain(`${entry.n}. "${entry.note}"`);
      }
      expect(text).toContain("Notes (3)");
    }
  });

  it("holds ten long notes at the short level when only that fits, and says null when it cannot", () => {
    const notes = Array.from({ length: MAX_NOTES }, (_, index) =>
      note({
        n: index + 1,
        kind: "element",
        note: "x".repeat(NOTE_MAX_LENGTH),
        anchor: ELEMENT,
      })
    );
    const data: PageNotesData = { ...DATA, notes };
    const short = formatNotes(data, "short").length;
    expect(fitNotes(data, short)?.level).toBe("short");
    expect(fitNotes(data, short - 1)).toBeNull();
    expect(short).toBeGreaterThan(4000 - 1000);
  });

  it("is an empty text for no notes", () => {
    expect(fitNotes({ ...DATA, notes: [] }, 0)).toEqual({ text: "", level: "detailed" });
  });

  it("takes the words along", () => {
    const words = { ...DEFAULT_PAGE_NOTES_WORDS, notes: "Notlar" };
    expect(fitNotes(DATA, 100000, words)?.text.startsWith("Notlar (3)")).toBe(true);
  });
});

describe("what a private region and a field leave out reaches the text as it was described", () => {
  it("shows [hidden], never the value or the name inside a private region", () => {
    document.body.innerHTML = `
      <main>
        <h2>Customers</h2>
        <div data-feedback-private>
          <button id="call" aria-label="Call Sample Customer" data-testid="call">Sample Customer</button>
        </div>
        <label for="addr">Address</label><input id="addr" value="1 Secret Road" data-testid="addr">
      </main>`;
    const call = describeElement(document.getElementById("call") as Element);
    const addr = describeElement(document.getElementById("addr") as Element);
    const data: PageNotesData = {
      ...DATA,
      notes: [
        note({ n: 1, kind: "element", note: "Wrong person", anchor: call }),
        note({ n: 2, kind: "element", note: "Wrong address", anchor: addr }),
        note({
          n: 3,
          kind: "area",
          note: "x",
          anchor: describeArea({ x: 0, y: 0, w: 10, h: 10 }, document),
        }),
      ],
    };
    for (const level of ["short", "standard", "detailed"] as const) {
      const text = formatNotes(data, level);
      expect(text).not.toMatch(/Sample|Secret/);
      expect(text).toContain('button "[hidden]"');
      expect(text).toContain('textbox "Address"');
    }
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// Verifier findings
// ---------------------------------------------------------------------------------------------------------------------

/** True when a string has a high surrogate without a low one after it, or a low one without a high one before it. */
function hasLoneSurrogate(text: string): boolean {
  for (let index = 0; index < text.length; index++) {
    const unit = text.charCodeAt(index);
    if (unit >= 0xd800 && unit <= 0xdbff) {
      const next = text.charCodeAt(index + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return true;
      index++;
    } else if (unit >= 0xdc00 && unit <= 0xdfff) {
      return true;
    }
  }
  return false;
}

describe("the words around a quote are cut at a whole character", () => {
  const EMOJIS = "😀".repeat(20);
  const anchor: TextAnchor = {
    ...TEXT,
    quote: "TARGET",
    prefix: `${EMOJIS}a`,
    suffix: `b${EMOJIS}`,
  };
  const data: PageNotesData = {
    ...DATA,
    notes: [note({ n: 1, kind: "text", note: "x", anchor })],
  };

  it.each(["short", "standard", "detailed"] as const)(
    "leaves no half of a surrogate pair at the %s level",
    (level) => {
      const text = formatNotes(data, level);
      expect(hasLoneSurrogate(text)).toBe(false);
      expect(text).toContain("TARGET");
    }
  );

  it("keeps something of the words on both sides in the detailed text", () => {
    const text = formatNotes(data, "detailed");
    expect(text).toMatch(/between “…\p{Extended_Pictographic}+a” and “b\p{Extended_Pictographic}+…”/u);
    expect(JSON.stringify(text)).not.toMatch(/\\ud[89a-f][0-9a-f]{2}/i);
  });
});

describe("[hidden] is a word that can be translated", () => {
  const hiddenElement: ElementAnchor = {
    ...ELEMENT,
    name: 'button "[hidden]"',
    text: "[hidden]",
    testId: null,
    selector: null,
    scroller: 'region "[hidden]"',
    context: {
      heading: "[hidden]",
      landmark: 'region "[hidden]"',
      within: 'group "[hidden]"',
      column: "[hidden]",
    },
  };
  const hiddenText: TextAnchor = {
    ...TEXT,
    quote: "Pay [hidden] now",
    prefix: "Total ",
    suffix: " later",
    block: 'region "[hidden]"',
    scroller: 'region "[hidden]"',
  };
  const hiddenArea: AreaAnchor = {
    ...AREA,
    scroller: 'region "[hidden]"',
    covers: ['button "[hidden]"', 'cell "[hidden]"'],
  };
  const data: PageNotesData = {
    ...DATA,
    notes: [
      note({ n: 1, kind: "element", note: "The [hidden] label is odd", anchor: hiddenElement }),
      note({ n: 2, kind: "text", note: "y", anchor: hiddenText }),
      note({ n: 3, kind: "area", note: "z", anchor: hiddenArea }),
    ],
  };
  const turkish: PageNotesWords = { ...DEFAULT_PAGE_NOTES_WORDS, hidden: "[gizli]" };

  it("has an English default word", () => {
    expect(DEFAULT_PAGE_NOTES_WORDS.hidden).toBe("[hidden]");
  });

  it.each(["short", "standard", "detailed"] as const)(
    "puts the word given in every anchor-derived string at the %s level, and keeps the person's words",
    (level) => {
      const text = formatNotes(data, level, turkish);
      expect(text).toContain("[gizli]");
      // The only [hidden] left is in the words the person wrote.
      const rest = text.replace('"The [hidden] label is odd"', "");
      expect(rest).not.toContain("[hidden]");
    }
  );

  it("changes nothing with the default words", () => {
    for (const level of ["short", "standard", "detailed"] as const) {
      expect(formatNotes(data, level)).toBe(formatNotes(data, level, DEFAULT_PAGE_NOTES_WORDS));
      expect(formatNotes(data, level)).toContain("[hidden]");
    }
  });

  it("translates in the detailed text everything an anchor holds: name, text, quote, covers, context, scroller, block", () => {
    const text = formatNotes(data, "detailed", turkish);
    expect(text).toContain('button "[gizli]"');
    expect(text).toContain('under the heading "[gizli]"');
    expect(text).toContain('column "[gizli]"');
    expect(text).toContain('in region "[gizli]"');
    expect(text).toContain("Pay [gizli] now");
    expect(text).toContain('covering the button "[gizli]" and the cell "[gizli]"');
  });
});

describe("a quote inside a quote", () => {
  it("escapes an inner double quote, and leaves a text without one as it was", () => {
    const anchor: TextAnchor = { ...TEXT, quote: 'He said "go" twice', prefix: "", suffix: "" };
    const data: PageNotesData = {
      ...DATA,
      notes: [note({ n: 1, kind: "text", note: 'Say "go" again', anchor })],
    };
    const lines = formatNotes(data, "standard").split("\n");
    expect(lines[2]).toBe('1. "Say \\"go\\" again" [text 20,380 140x20]');
    expect(lines[3]).toBe('   - the text "He said \\"go\\" twice"');
    expect(formatNotes(data, "short")).toContain('1. "Say \\"go\\" again" [text 20,380 140x20] — the text "He said \\"go\\" twice"');
  });

  it("escapes a backslash too, so words that end in one do not write a closing quote like an escaped one", () => {
    const anchor: TextAnchor = { ...TEXT, quote: "the folder C:\\data\\", prefix: "", suffix: "" };
    const data: PageNotesData = {
      ...DATA,
      notes: [note({ n: 1, kind: "text", note: "Copy it to C:\\data\\", anchor })],
    };
    for (const level of ["short", "standard", "detailed"] as const) {
      const first = formatNotes(data, level)
        .split("\n")
        .find((line) => line.startsWith("1. "));
      // Every backslash is doubled, so the quote after the last one is the closing quote and no `\"` is left over.
      expect(first?.startsWith('1. "Copy it to C:\\\\data\\\\" [text 20,380 140x20]')).toBe(true);
    }
    expect(formatNotes(data, "standard")).toContain('the text "the folder C:\\\\data\\\\"');
  });

  it("escapes a backslash once in the covering clause, not twice", () => {
    const covers = ['button "C:\\data\\"', 'card "a\\b"'];
    const area = formatNotes(
      { ...DATA, notes: [note({ n: 1, kind: "area", note: "x", anchor: { ...AREA, covers } })] },
      "detailed"
    );
    expect(area).toContain('the button "C:\\\\data\\\\"');
    expect(area).toContain('the card "a\\\\b"');
    expect(area).not.toContain("\\\\\\\\");
  });

  it("escapes a backslash before a quote with both marks, so `\\\"` in the words reads back as a backslash and a quote", () => {
    const anchor: TextAnchor = { ...TEXT, quote: "x", prefix: "", suffix: "" };
    const data: PageNotesData = { ...DATA, notes: [note({ n: 1, kind: "text", note: 'a\\"b', anchor })] };
    expect(formatNotes(data, "standard")).toContain('1. "a\\\\\\"b" [text 20,380 140x20]');
  });
});

describe("the id line", () => {
  it("writes an id that is not a plain identifier as an attribute selector, and a plain one with #", () => {
    const base: ElementAnchor = {
      ...ELEMENT,
      testId: null,
      selector: null,
      context: { heading: null, landmark: null, within: null, column: null },
    };
    const line = (id: string) =>
      formatNotes(
        { ...DATA, notes: [note({ n: 1, kind: "element", note: "x", anchor: { ...base, id } })] },
        "standard"
      ).split("\n")[4];
    expect(line("save")).toBe("   - #save");
    expect(line("9 lives")).toBe('   - [id="9 lives"]');
    expect(line("a.b")).toBe('   - [id="a.b"]');
  });
});

describe("a programmatic range inside a surrogate pair reaches no note as half a character", () => {
  it.each([
    [2, 5],
    [2, 4],
    [3, 5],
  ])("from %i to %i, at every level and when fitted", (from, to) => {
    document.body.innerHTML = "<p>a😀b😀c</p>";
    const text = document.querySelector("p")!.firstChild as Text;
    const range = document.createRange();
    range.setStart(text, from);
    range.setEnd(text, to);
    const anchor = describeRange(range) as TextAnchor;
    const data: PageNotesData = {
      ...DATA,
      notes: [note({ n: 1, kind: "text", note: "x", anchor })],
    };
    for (const level of ["short", "standard", "detailed"] as const) {
      expect(hasLoneSurrogate(formatNotes(data, level))).toBe(false);
    }
    for (const budget of [150, 300, 600]) {
      const fitted = fitNotes(data, budget);
      if (fitted) expect(hasLoneSurrogate(fitted.text)).toBe(false);
    }
    expect(JSON.stringify(data)).not.toMatch(/\\ud[89a-f][0-9a-f]{2}/i);
  });
});

describe("the page title is capped (7)", () => {
  const LONG = `${"Order ".repeat(700)}end`;

  afterEach(() => {
    document.title = "";
  });

  it("is cut by describePage to 120 characters, on one line, without direction controls", () => {
    document.title = `${LONG}`;
    const title = describePage().title;
    expect(title.length).toBeLessThanOrEqual(120);
    expect(title.endsWith("…")).toBe(true);
    document.title = "Pay\u202e now\u2066 \n today";
    expect(describePage().title).toBe("Pay now today");
  });

  it("is cut again when the text is made, so that stored data cannot fill the room", () => {
    const data: PageNotesData = {
      ...DATA,
      page: { ...PAGE, title: LONG },
      notes: [note({ n: 1, kind: "text", note: "x", anchor: TEXT })],
    };
    expect(LONG.length).toBeGreaterThan(4000);
    for (const level of ["short", "standard", "detailed"] as const) {
      expect(formatNotes(data, level).length).toBeLessThan(600);
    }
    expect(fitNotes(data, 4000)).not.toBeNull();
  });
});

describe("pathOf keeps personal and generated path segments out (7)", () => {
  it.each([
    ["/customers/some-name/1000123", "/customers/some-name/:id"],
    ["/users/someone%40example.test/edit", "/users/:id/edit"],
    ["/users/someone@example.test/edit", "/users/:id/edit"],
    ["/reset/9f86d081884c7d659a2feaa0c55ad015", "/reset/:id"],
    ["/files/3f2504e0-4f89-11d3-9a0c-0305e82c3301/view", "/files/:id/view"],
    ["/pay/4111-1111-1111-1111", "/pay/:id"],
    ["https://app.example.test/en/orders/1000123?x=1#top", "/en/orders/:id"],
    ["/customers/:id/edit", "/customers/:id/edit"],
    ["/en/orders/12", "/en/orders/12"],
    ["/en/orders/2026", "/en/orders/2026"],
    ["/en/reports/summary", "/en/reports/summary"],
  ])("%s is %s", (url, path) => {
    expect(pathOf(url)).toBe(path);
  });

  it("reaches the text of the notes", () => {
    const data: PageNotesData = {
      ...DATA,
      notes: [note({ n: 1, kind: "text", note: "x", anchor: TEXT, url: "/customers/some-name/1000123?tab=1" })],
    };
    const text = formatNotes(data, "standard");
    expect(text).toContain("/customers/some-name/:id");
    expect(text).not.toContain("1000123");
  });
});

describe("pathOf masks a segment longer than 128 characters (round 4: F9)", () => {
  it("writes :id for it, whatever it holds, and keeps a segment of 128", () => {
    expect(pathOf(`/files/${"a".repeat(129)}/view`)).toBe("/files/:id/view");
    expect(pathOf(`/files/${"eyJ".repeat(34000)}/view`)).toBe("/files/:id/view");
    expect(pathOf(`/files/${"a".repeat(128)}/view`)).toBe(`/files/${"a".repeat(128)}/view`);
  });
});

describe("isPageNotesData", () => {
  it("accepts notes this module wrote, and older ones that have no place in the window", () => {
    expect(isPageNotesData(DATA)).toBe(true);
    const { windowBox: _element, ...element } = ELEMENT;
    void _element;
    const older = {
      ...DATA,
      notes: [note({ n: 1, kind: "element", note: "a", anchor: element })],
    };
    expect(isPageNotesData(older)).toBe(true);
    expect(isPageNotesData(JSON.parse(JSON.stringify(DATA)))).toBe(true);
  });

  it("refuses what is not notes: another version, no list, a note that lacks a part, or no object at all", () => {
    expect(isPageNotesData(null)).toBe(false);
    expect(isPageNotesData("notes")).toBe(false);
    expect(isPageNotesData([])).toBe(false);
    expect(isPageNotesData({ ...DATA, v: 2 })).toBe(false);
    expect(isPageNotesData({ ...DATA, notes: "none" })).toBe(false);
    expect(isPageNotesData({ ...DATA, page: null })).toBe(false);
    const first = DATA.notes[0] as PageNote;
    expect(isPageNotesData({ ...DATA, notes: [{ ...first, kind: "box" }] })).toBe(false);
    expect(isPageNotesData({ ...DATA, notes: [{ ...first, anchor: null }] })).toBe(false);
    expect(isPageNotesData({ ...DATA, notes: [{ ...first, n: "1" }] })).toBe(false);
    expect(isPageNotesData({ ...DATA, notes: [{ ...first, v: 2 }] })).toBe(false);
  });
});
