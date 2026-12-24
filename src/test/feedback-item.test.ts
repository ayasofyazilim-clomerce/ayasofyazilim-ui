import {
  feedbackModuleLabel,
  feedbackStatusLook,
} from "@ayasofyazilim-clomerce/ui/lib/feedback-item";

describe("feedbackModuleLabel", () => {
  const options = [
    { value: "home", label: "Ana sayfa" },
    { value: "crew", label: "Crew" },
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
  });
});
