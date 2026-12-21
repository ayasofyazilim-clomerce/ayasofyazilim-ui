import {
  composeFeedbackText,
  DETAIL_SEPARATOR,
  detailsLength,
} from "@ayasofyazilim-clomerce/ui/lib/feedback-compose";

describe("composeFeedbackText", () => {
  it("is the text as it is when there are no details", () => {
    expect(composeFeedbackText({ text: "The dates look wrong" })).toBe(
      "The dates look wrong"
    );
    expect(composeFeedbackText({ text: "Hello", details: [] })).toBe("Hello");
  });

  it("puts each detail under the words, a blank line apart", () => {
    expect(
      composeFeedbackText({
        text: "The dates look wrong",
        details: [{ text: "Notes (1)\n\n1. a" }, { text: "Other detail" }],
      })
    ).toBe("The dates look wrong\n\nNotes (1)\n\n1. a\n\nOther detail");
  });

  it("leaves out a detail with no text and trims the others", () => {
    expect(
      composeFeedbackText({
        text: "Hi",
        details: [{ text: "  " }, { text: "\n kept \n" }],
      })
    ).toBe("Hi\n\nkept");
  });

  it("never trims the person's own words: white space and new lines around them stay as they were typed", () => {
    const typed = "  \n\n  Line one\n  Line two  \n\n  ";
    // Without details: the text is returned unchanged, character for character.
    expect(composeFeedbackText({ text: typed })).toBe(typed);
    expect(composeFeedbackText({ text: typed, details: [] })).toBe(typed);
    // A detail with no text is left out, so nothing is added, not even a separator.
    expect(composeFeedbackText({ text: typed, details: [{ text: "  " }] })).toBe(typed);
    // With details: the person's text comes first, exactly as typed, then the separator, then the trimmed detail.
    const composed = composeFeedbackText({ text: typed, details: [{ text: "\n kept \n" }] });
    expect(composed.startsWith(typed + DETAIL_SEPARATOR)).toBe(true);
    expect(composed).toBe(`${typed}${DETAIL_SEPARATOR}kept`);
    // And a person's text that is only white space is not dropped either.
    expect(composeFeedbackText({ text: "  \n ", details: [{ text: "kept" }] })).toBe(`  \n ${DETAIL_SEPARATOR}kept`);
  });
});

describe("detailsLength", () => {
  it("is 0 for none", () => {
    expect(detailsLength(undefined)).toBe(0);
    expect(detailsLength([])).toBe(0);
  });

  it("counts every detail with its separator, so it matches the composed text", () => {
    const details = [{ text: "abc" }, { text: " de " }, { text: "" }];
    const draft = { text: "Hello", details };
    expect(detailsLength(details)).toBe(2 * DETAIL_SEPARATOR.length + 3 + 2);
    expect(composeFeedbackText(draft).length).toBe(
      draft.text.length + detailsLength(details)
    );
  });
});
