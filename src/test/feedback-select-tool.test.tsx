import * as React from "react";

import type {
  FeedbackAttachmentContext,
  FeedbackToolResult,
} from "@ayasofyazilim-clomerce/ui/custom/feedback-launcher";
import { createSelectOnPageTool } from "@ayasofyazilim-clomerce/ui/custom/feedback-select-tool";
import {
  DEFAULT_PAGE_NOTES_WORDS,
  type PageNote,
  type PageNotesData,
} from "@ayasofyazilim-clomerce/ui/lib/page-notes";

// The overlay is replaced by a stub that records its props: the tool's job is what it hands over and what it returns.
let shown: React.ReactElement<Record<string, unknown>> | null = null;
let resolveShown: ((value: unknown) => void) | null = null;
const mountOverlayMock = jest.fn(
  (render: (done: (value: unknown) => void) => React.ReactElement) =>
    new Promise((resolve) => {
      resolveShown = resolve;
      shown = render(resolve) as React.ReactElement<Record<string, unknown>>;
    })
);

jest.mock("@ayasofyazilim-clomerce/ui/lib/mount-overlay", () => ({
  mountOverlay: (render: never) => mountOverlayMock(render),
}));
jest.mock("@ayasofyazilim-clomerce/ui/custom/page-notes-overlay", () => ({
  PageNotesOverlay: () => null,
}));

function note(n: number, words: string, extra: Partial<PageNote> = {}): PageNote {
  return {
    v: 1,
    n,
    note: words,
    kind: "area",
    url: "/en/orders",
    anchor: {
      scroller: "window",
      box: { x: 10, y: 20, w: 100, h: 50 },
      windowBox: { x: 10, y: 20, w: 100, h: 50 },
      covers: [],
    },
    at: "2026-12-21T09:00:00.000Z",
    ...extra,
  };
}

function data(...notes: PageNote[]): PageNotesData {
  return {
    v: 1,
    page: {
      title: "Orders",
      lang: "en",
      scheme: "light",
      viewport: { w: 1440, h: 900, dpr: 1 },
    },
    notes,
  };
}

function context(overrides: Partial<FeedbackAttachmentContext> = {}): FeedbackAttachmentContext {
  return {
    files: [],
    hidePanel: jest.fn(),
    showPanel: jest.fn(),
    filesLeft: 5,
    details: [],
    textBudget: 4000,
    ...overrides,
  };
}

/** Runs the tool, waits for the overlay to be shown, and ends it with `result`. */
async function runWith(
  options: Parameters<typeof createSelectOnPageTool>[0],
  result: { data: PageNotesData; pictures: File[] } | null,
  ctx = context()
) {
  const tool = createSelectOnPageTool(options);
  const running = tool.run(ctx) as Promise<FeedbackToolResult | File | File[] | null>;
  await new Promise((resolve) => setTimeout(resolve, 0));
  while (!shown) await new Promise((resolve) => setTimeout(resolve, 0));
  const props = shown.props as {
    onDone: (data: PageNotesData | null, pictures?: File[]) => void;
  };
  props.onDone(result?.data ?? null, result?.pictures);
  return { out: await running, props: shown.props, ctx };
}

beforeEach(() => {
  shown = null;
  resolveShown = null;
});

afterEach(() => {
  jest.clearAllMocks();
});

describe("createSelectOnPageTool", () => {
  it("is a button that works without room in the strip", () => {
    const tool = createSelectOnPageTool();
    expect(tool.id).toBe("select-on-page");
    expect(tool.label).toBe("Select on page");
    expect(tool.needsFileRoom).toBe(false);
  });

  it("takes the panel away before it loads anything, and does not mount the overlay at import", () => {
    createSelectOnPageTool();
    expect(mountOverlayMock).not.toHaveBeenCalled();
  });

  it("hides the panel and hands the overlay the budget, the limits and the room in the strip", async () => {
    const ctx = context({ textBudget: 1234, filesLeft: 2 });
    const { props } = await runWith(
      {
        maxNotes: 4,
        noteMaxLength: 200,
        testIdAttribute: "data-qa",
        types: ["image/png"],
        maxBytes: 999,
        fileNamePrefix: "area",
        frame: { settleMs: 0 },
      },
      null,
      ctx
    );
    expect(ctx.hidePanel).toHaveBeenCalledTimes(1);
    expect(props).toMatchObject({
      initial: null,
      textBudget: 1234,
      maxNotes: 4,
      noteMaxLength: 200,
      testIdAttribute: "data-qa",
      picture: {
        room: 2,
        types: ["image/png"],
        maxBytes: 999,
        fileNamePrefix: "area",
        frame: { settleMs: 0 },
      },
    });
    expect((props as { words: unknown }).words).toEqual(DEFAULT_PAGE_NOTES_WORDS);
  });

  it("offers no picture when it is switched off", async () => {
    const { props } = await runWith({ offerPicture: false }, null);
    expect((props as { picture?: unknown }).picture).toBeUndefined();
  });

  it("answers null when the person cancels", async () => {
    const { out } = await runWith({}, null);
    expect(out).toBeNull();
  });

  it("answers no details, which takes the chip away, when no note is left", async () => {
    const { out } = await runWith({}, { data: data(), pictures: [] });
    expect(out).toEqual({ details: [] });
  });

  it("answers one detail with the text and the data, and a chip text from the count", async () => {
    const result = data(note(1, "first"), note(2, "second"));
    const { out } = await runWith({}, { data: result, pictures: [] });
    const details = (out as FeedbackToolResult).details ?? [];
    expect(details).toHaveLength(1);
    expect(details[0]).toMatchObject({ id: "page-notes", label: "2 notes on the page", data: result });
    expect(details[0]?.text).toContain("Notes (2)");
    expect(details[0]?.text).toContain('1. "first"');
    expect((out as FeedbackToolResult).files).toBeUndefined();
  });

  it("says '1 note' for one note, and takes a chip text and an id from the options", async () => {
    const one = await runWith({}, { data: data(note(1, "only")), pictures: [] });
    expect((one.out as FeedbackToolResult).details?.[0]?.label).toBe("1 note on the page");
    shown = null;
    const custom = await runWith(
      { id: "mine", detailId: "mine-notes", chipLabel: (count) => `${count} Notiz` },
      { data: data(note(1, "only")), pictures: [] }
    );
    expect((custom.out as FeedbackToolResult).details?.[0]).toMatchObject({
      id: "mine-notes",
      label: "1 Notiz",
    });
  });

  it("returns the pictures made for the notes as files, next to the details", async () => {
    const picture = new File(["x"], "screenshot-20261221-101500.png", { type: "image/png" });
    const result = data(note(1, "with a picture", { picture: picture.name }));
    const { out } = await runWith({}, { data: result, pictures: [picture] });
    expect((out as FeedbackToolResult).files).toEqual([picture]);
    expect((out as FeedbackToolResult).details?.[0]?.text).toContain(`picture: ${picture.name}`);
  });

  it("gives the notes of an earlier visit back to the overlay when the chip is edited", async () => {
    const earlier = data(note(1, "from before"));
    const ctx = context({
      details: [{ id: "page-notes", label: "1 note on the page", text: "x", data: earlier }],
    });
    const { props } = await runWith({}, null, ctx);
    expect((props as { initial: unknown }).initial).toEqual(earlier);
  });

  it("ignores a detail of its own that is not notes", async () => {
    const ctx = context({
      details: [{ id: "page-notes", label: "x", text: "x", data: { nonsense: true } }],
    });
    const { props } = await runWith({}, null, ctx);
    expect((props as { initial: unknown }).initial).toBeNull();
  });

  it("uses the words it is given, and English for the rest", async () => {
    const { props } = await runWith({ words: { notes: "Notlar" } }, null);
    expect((props as { words: Record<string, string> }).words).toEqual({
      ...DEFAULT_PAGE_NOTES_WORDS,
      notes: "Notlar",
    });
  });

  it("throws when the overlay hands back notes that do not fit, which it should never do", async () => {
    const tool = createSelectOnPageTool();
    const ctx = context({ textBudget: 10 });
    const running = tool.run(ctx);
    // Unhandled until it is awaited below.
    const outcome = running.then(
      () => "done",
      (error: Error) => error.message
    );
    while (!shown) await new Promise((resolve) => setTimeout(resolve, 0));
    (shown.props as { onDone: (data: PageNotesData) => void }).onDone(
      data(note(1, "a note that will not fit in ten characters"))
    );
    await expect(outcome).resolves.toBe("The notes do not fit in the message.");
    expect(resolveShown).not.toBeNull();
  });
});
