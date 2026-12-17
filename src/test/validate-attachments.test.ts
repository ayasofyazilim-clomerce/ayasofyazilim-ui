import {
  matchesAcceptedType,
  validateAttachments,
  type AttachmentRules,
} from "../lib/validate-attachments";

/** A file of `size` bytes without allocating them: `size` is read-only on File, so it is redefined. */
function file(name: string, type: string, size = 100): File {
  const f = new File(["x"], name, { type });
  Object.defineProperty(f, "size", { value: size });
  return f;
}

const rules: AttachmentRules = {
  maxFiles: 3,
  maxBytes: 1000,
  accept: ["image/*"],
};

describe("matchesAcceptedType", () => {
  it("matches a family, an exact type and the any-type patterns", () => {
    expect(matchesAcceptedType("image/png", ["image/*"])).toBe(true);
    expect(matchesAcceptedType("IMAGE/PNG", ["image/png"])).toBe(true);
    expect(matchesAcceptedType("application/pdf", ["image/*"])).toBe(false);
    expect(matchesAcceptedType("image/gif", ["image/png", "image/jpeg"])).toBe(
      false
    );
    expect(matchesAcceptedType("application/pdf", ["*/*"])).toBe(true);
    expect(matchesAcceptedType("application/pdf", ["*"])).toBe(true);
  });

  it("accepts a file with no type only through an any-type pattern", () => {
    expect(matchesAcceptedType("", ["image/*"])).toBe(false);
    expect(matchesAcceptedType("", ["*/*"])).toBe(true);
  });
});

describe("validateAttachments", () => {
  it("accepts files that pass every rule, in order", () => {
    const a = file("a.png", "image/png");
    const b = file("b.jpg", "image/jpeg");
    const result = validateAttachments([], [a, b], rules);
    expect(result.accepted).toEqual([a, b]);
    expect(result.rejected).toEqual([]);
  });

  it("rejects a wrong type, an oversize file and a file past the count, with the reason", () => {
    const pdf = file("a.pdf", "application/pdf");
    const big = file("big.png", "image/png", 1001);
    const edge = file("edge.png", "image/png", 1000);
    const one = file("one.png", "image/png");
    const two = file("two.png", "image/png");
    const result = validateAttachments([one, two], [pdf, big, edge, one], rules);
    expect(result.accepted).toEqual([edge]);
    expect(result.rejected).toEqual([
      { file: pdf, reason: "type" },
      { file: big, reason: "size" },
      { file: one, reason: "count" },
    ]);
  });

  it("reports the type before the size, and the size before the count", () => {
    const full = [file("1.png", "image/png"), file("2.png", "image/png"), file("3.png", "image/png")];
    const bigPdf = file("a.pdf", "application/pdf", 5000);
    const bigPng = file("a.png", "image/png", 5000);
    const small = file("s.png", "image/png");
    const result = validateAttachments(full, [bigPdf, bigPng, small], rules);
    expect(result.rejected.map((r) => r.reason)).toEqual([
      "type",
      "size",
      "count",
    ]);
  });

  it("fills only the room that is left", () => {
    const current = [file("1.png", "image/png")];
    const incoming = [
      file("2.png", "image/png"),
      file("3.png", "image/png"),
      file("4.png", "image/png"),
    ];
    const result = validateAttachments(current, incoming, rules);
    expect(result.accepted).toEqual(incoming.slice(0, 2));
    expect(result.rejected).toEqual([{ file: incoming[2], reason: "count" }]);
  });

  describe("replacing a file", () => {
    const original = file("shot.png", "image/png");
    const current = [
      file("1.png", "image/png"),
      file("2.png", "image/png"),
      original,
    ];

    it("does not count the replaced file, so a full list still takes the edit", () => {
      const edited = file("shot-edited.png", "image/png");
      const result = validateAttachments(current, [edited], rules, {
        replacing: original,
      });
      expect(result.accepted).toEqual([edited]);
      expect(result.rejected).toEqual([]);
    });

    it("still checks the size of the edit", () => {
      const edited = file("shot-edited.png", "image/png", 1001);
      const result = validateAttachments(current, [edited], rules, {
        replacing: original,
      });
      expect(result.accepted).toEqual([]);
      expect(result.rejected).toEqual([{ file: edited, reason: "size" }]);
    });

    it("still checks the type of the edit", () => {
      const edited = file("shot.pdf", "application/pdf");
      const result = validateAttachments(current, [edited], rules, {
        replacing: original,
      });
      expect(result.rejected).toEqual([{ file: edited, reason: "type" }]);
    });

    it("makes room for only one file when a list is full and an edit gives two", () => {
      const a = file("a.png", "image/png");
      const b = file("b.png", "image/png");
      const result = validateAttachments(current, [a, b], rules, {
        replacing: original,
      });
      expect(result.accepted).toEqual([a]);
      expect(result.rejected).toEqual([{ file: b, reason: "count" }]);
    });
  });

  it("changes neither list", () => {
    const current = [file("1.png", "image/png")];
    const incoming = [file("2.png", "image/png")];
    validateAttachments(current, incoming, rules);
    expect(current).toHaveLength(1);
    expect(incoming).toHaveLength(1);
  });
});
