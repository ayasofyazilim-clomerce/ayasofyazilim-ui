import {
  buildFeedbackThread,
  feedbackFileKind,
  feedbackFileName,
  feedbackMessageText,
  feedbackModuleLabel,
  feedbackNotesPictures,
  feedbackStatusLook,
  isFeedbackTextFile,
  isSafeIssueLink,
  parseFeedbackIssueLink,
  readFeedbackNotes,
  type FeedbackItemDetail,
} from "@ayasofyazilim-clomerce/ui/lib/feedback-item";

describe("feedbackModuleLabel", () => {
  const options = [
    { value: "home", label: "Ana sayfa" },
    { value: "stock", label: "Stock" },
  ];

  it("names a module as the filter does", () => {
    for (const option of options) {
      expect(feedbackModuleLabel(options, option.value)).toBe(option.label);
    }
  });

  it("shows the raw value for a module that is not an option", () => {
    expect(feedbackModuleLabel(options, "retired-page")).toBe("retired-page");
    expect(feedbackModuleLabel([], "home")).toBe("home");
  });
});

describe("feedbackStatusLook", () => {
  it("gives each known status its badge", () => {
    expect(feedbackStatusLook("New").badge).toBe("info");
    expect(feedbackStatusLook("UnderReview").badge).toBe("warning");
    expect(feedbackStatusLook("Planned").badge).toBe("purple");
    expect(feedbackStatusLook("Done").badge).toBe("success");
    expect(feedbackStatusLook("Declined").badge).toBe("gray");
  });

  it("is gray for a status it does not know", () => {
    expect(feedbackStatusLook("OnHold").badge).toBe("gray");
    expect(feedbackStatusLook(undefined).badge).toBe("gray");
    expect(feedbackStatusLook("constructor")).toEqual({
      badge: "gray",
      tone: "muted",
    });
  });
});

const ME = "aaaaaaaa-0000-4000-8000-000000000001";
const OTHER = "aaaaaaaa-0000-4000-8000-000000000002";
const formatTime = (iso: string) => `at ${iso}`;

describe("buildFeedbackThread", () => {
  const item: FeedbackItemDetail = {
    creatorUserRef: OTHER,
    creatorDisplayName: "Sam",
    text: "The first line\nThe second line",
    creationTime: "2026-03-05T14:00:00Z",
    replies: [
      {
        id: "r1",
        authorUserRef: ME,
        authorDisplayName: "Alex",
        text: "We will look at it.",
        time: "2026-03-05T15:00:00Z",
      },
      {
        id: "r2",
        authorUserRef: OTHER,
        authorDisplayName: "Sam",
        text: "That helps.",
        time: "2026-03-05T17:00:00Z",
      },
    ],
    statusChanges: [
      {
        id: "s1",
        fromStatus: "New",
        toStatus: "UnderReview",
        userRef: ME,
        displayName: "Alex",
        time: "2026-03-05T15:00:00Z",
      },
      {
        id: "s2",
        fromStatus: "UnderReview",
        toStatus: "Done",
        userRef: "aaaaaaaa-0000-4000-8000-000000000003",
        displayName: "",
        time: "2026-03-05T16:00:00Z",
      },
    ],
  };
  const build = (
    more: Partial<Parameters<typeof buildFeedbackThread>[0]> = {}
  ) => buildFeedbackThread({ item, currentUserRef: ME, formatTime, ...more });

  it("starts with the message, worded for the reader", () => {
    const images = [{ id: "p", src: "/p", alt: "Picture" }];
    expect(build({ images }).message).toEqual({
      who: "Sam",
      time: "at 2026-03-05T14:00:00Z",
      dateTime: "2026-03-05T14:00:00Z",
      text: "The first line\nThe second line",
      images,
    });
  });

  it("puts replies and status changes in one thread, oldest first, a reply before a change of the same moment", () => {
    expect(build().entries.map((entry) => entry.id)).toEqual([
      "reply-r1",
      "status-s1",
      "status-s2",
      "reply-r2",
    ]);
  });

  it("says You for the reader's own entries, in any case of the id, and a general word without a name", () => {
    expect(build().entries.map((entry) => entry.who)).toEqual([
      "You",
      "You",
      "Unknown user",
      "Sam",
    ]);
    const shouting = build({ currentUserRef: ME.toUpperCase() });
    expect(shouting.entries[0]?.who).toBe("You");
  });

  it("says a name when nobody is signed in", () => {
    expect(build({ currentUserRef: null }).entries[0]?.who).toBe("Alex");
  });

  it("words a status change, with its tone", () => {
    expect(build().entries[1]).toMatchObject({
      kind: "event",
      action: "changed the status from New to Under review",
      tone: "warning",
    });
    expect(build().entries[2]).toMatchObject({ tone: "success" });
  });

  it("takes labels, and shows an unknown status by its raw name", () => {
    const { entries } = build({
      item: {
        statusChanges: [{ fromStatus: "New", toStatus: "OnHold" }],
      },
      labels: {
        unknownUser: "Bilinmiyor",
        statuses: { New: "Yeni {1}" },
        statusChanged: "{0} → {1}",
      },
    });
    expect(entries[0]).toMatchObject({
      who: "Bilinmiyor",
      action: "Yeni {1} → OnHold",
      tone: "muted",
    });
  });

  it("shows a raw status that is a name of every object", () => {
    const { entries } = build({
      item: {
        statusChanges: [{ fromStatus: "constructor", toStatus: "toString" }],
      },
    });
    expect(entries).toMatchObject([
      { action: "changed the status from constructor to toString" },
    ]);
  });

  it("puts entries without a readable time last, and the others in order", () => {
    const day = (n: number) => `2026-01-0${n}T00:00:00Z`;
    const { message, entries } = build({
      // An app's formatter that throws on what is not a time.
      formatTime: (iso) => new Date(iso).toISOString(),
      item: {
        creationTime: "soon",
        replies: [
          { id: "3", time: day(3) },
          {},
          { id: "1", time: day(1) },
          { time: "soon" },
          { id: "4", time: day(4) },
        ],
        statusChanges: [{ id: "none" }, { id: "2", time: day(2) }],
      },
    });
    expect(entries.map((entry) => entry.id)).toEqual([
      "reply-1",
      "status-2",
      "reply-3",
      "reply-4",
      "reply-at-1",
      "reply-at-3",
      "status-none",
    ]);
    expect(entries.slice(4).map((entry) => entry.time)).toEqual(["", "", ""]);
    expect(message.time).toBe("");
  });

  it("handles an item with no replies and no changes", () => {
    const { message, entries } = build({ item: { text: "Hello" } });
    expect(entries).toEqual([]);
    expect(message).toMatchObject({ text: "Hello", time: "" });
  });
});

describe("parseFeedbackIssueLink", () => {
  it("takes an empty field as removing the link", () => {
    expect(parseFeedbackIssueLink("")).toEqual({ ok: true, value: null });
    expect(parseFeedbackIssueLink("   ")).toEqual({ ok: true, value: null });
  });

  it("takes an absolute http or https address, trimmed", () => {
    expect(
      parseFeedbackIssueLink(" https://issues.example/issues/7 ")
    ).toEqual({ ok: true, value: "https://issues.example/issues/7" });
    expect(parseFeedbackIssueLink("http://issues.example/7").ok).toBe(true);
  });

  it.each([
    "issues.example/7",
    "/issues/7",
    "ftp://issues.example/7",
    "javascript:alert(1)",
    "https:/api/x",
    "https:issues.example/7",
    "http:\\\\issues.example\\7",
    "https://",
    "https://user:word@issues.example/7",
    "https://user@issues.example/7",
    "not a link",
  ])("refuses %s", (input) => {
    expect(parseFeedbackIssueLink(input)).toEqual({ ok: false });
    expect(isSafeIssueLink(input)).toBe(false);
  });

  it("lets only a valid stored link be a link", () => {
    expect(isSafeIssueLink("https://issues.example/7")).toBe(true);
    expect(isSafeIssueLink("")).toBe(false);
    expect(isSafeIssueLink(" ")).toBe(false);
    expect(isSafeIssueLink(null)).toBe(false);
  });
});

describe("the files of an item", () => {
  it("names the kind of every known type, and only text can be read", () => {
    const types = {
      "text/markdown": ["markdown", true],
      "application/json": ["json", true],
      "text/plain": ["text", true],
      "text/x-log": ["log", true],
      "text/csv": ["csv", true],
      "application/pdf": ["pdf", false],
    };
    for (const [type, [kind, isText]] of Object.entries(types)) {
      expect(feedbackFileKind(type)).toBe(kind);
      expect(isFeedbackTextFile(type)).toBe(isText);
    }
  });

  it.each(["application/zip", "text/html", "constructor", "", null, undefined])(
    "is a plain file that is not read for the type %s",
    (type) => {
      expect(feedbackFileKind(type)).toBe("other");
      expect(isFeedbackTextFile(type)).toBe(false);
    }
  );

  it("gives a file's name, or null when there is nothing to read", () => {
    expect(feedbackFileName({ fileName: "  Report (1).pdf " })).toBe(
      "Report (1).pdf"
    );
    for (const fileName of [undefined, null, "", "   ", "\u202E\u2066"]) {
      expect(feedbackFileName({ fileName })).toBeNull();
    }
  });

  it("drops the characters that could hide a name's real ending", () => {
    expect(feedbackFileName({ fileName: "photo\u202Egnp.exe" })).toBe(
      "photognp.exe"
    );
    expect(feedbackFileName({ fileName: "a\u0000b\nc\u200Fd" })).toBe("abcd");
  });
});

describe("the notes of an item", () => {
  const WORDS = "The buttons are hard to use.";
  const TEXT = [
    WORDS,
    "",
    "Notes (2) · Orders · /en/orders · 1440x900",
    '1. "Too small" [element 40,60 80x24] — button "Print"',
    '2. "<b>Odd</b> title" [area 20,10 600x48] — covering the heading "Orders"',
  ].join("\n");

  it("reads the notes and the sender's own words above them", () => {
    const notes = readFeedbackNotes(TEXT);
    expect(notes?.before).toBe(WORDS);
    expect(notes?.window).toEqual({ w: 1440, h: 900 });
    expect(notes?.notes).toMatchObject([
      {
        n: 1,
        words: "Too small",
        kind: "element",
        box: { x: 40, y: 60, w: 80, h: 24 },
      },
      { n: 2, words: "<b>Odd</b> title", kind: "area" },
    ]);
  });

  it.each([
    undefined,
    null,
    "",
    "Only words.\nNo notes.",
    "Notes (0) · Orders · /en/orders · 1440x900",
    "Notes (3) · broken",
  ])("gives null for a text without notes: %s", (text) => {
    expect(readFeedbackNotes(text)).toBeNull();
  });

  it("never throws on hostile text", () => {
    expect(() =>
      readFeedbackNotes(`${"\\".repeat(50_000)}"\n${"1. ".repeat(20_000)}`)
    ).not.toThrow();
    expect(() => readFeedbackNotes("\u0000".repeat(70_000))).not.toThrow();
  });

  it("gives the message without the notes, or as it is when there are none", () => {
    expect(feedbackMessageText(TEXT, readFeedbackNotes(TEXT))).toBe(WORDS);
    expect(feedbackMessageText("A message", null)).toBe("A message");
    expect(feedbackMessageText(undefined, null)).toBe("");
  });

  const image = (id: string, fileName: string | null, mimeType: string | null) => ({
    id,
    fileName,
    mimeType,
  });
  const pictures = (
    images: Parameters<typeof feedbackNotesPictures>[0]["images"],
    canView = true
  ) =>
    feedbackNotesPictures({ images, canView, imageHref: (id) => `/images/${id}` });

  it("gives each raster picture by its exact name, with the app's address", () => {
    expect(
      pictures([
        image("1", "page 1.png", "image/png"),
        image("2", "second.JPG", "IMAGE/JPEG"),
        image("3", "a.webp", "image/webp"),
        image("4", "b.gif", "image/gif"),
      ])
    ).toEqual([
      { name: "page 1.png", src: "/images/1" },
      { name: "second.JPG", src: "/images/2" },
      { name: "a.webp", src: "/images/3" },
      { name: "b.gif", src: "/images/4" },
    ]);
  });

  it("leaves out an SVG or any other type, and a picture with no name or no id", () => {
    expect(
      pictures([
        image("1", "x.svg", "image/svg+xml"),
        image("2", "y.html", "text/html"),
        image("3", "z.png", null),
        image("4", null, "image/png"),
        image("5", "", "image/png"),
        { fileName: "w.png", mimeType: "image/png" },
      ])
    ).toEqual([]);
  });

  it("gives none to a user who may not see them, or without pictures", () => {
    expect(pictures([image("1", "a.png", "image/png")], false)).toEqual([]);
    expect(pictures(undefined)).toEqual([]);
    expect(pictures(null)).toEqual([]);
  });
});
