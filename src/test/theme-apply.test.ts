import { applyThemeCss } from "../lib/theme";

const tags = () => Array.from(document.head.querySelectorAll("#app-theme"));

afterEach(() => {
  document.head.innerHTML = "";
});

describe("applyThemeCss", () => {
  it("keeps one style tag and removes it for an empty string", () => {
    applyThemeCss("a{}");
    applyThemeCss("a{}");
    expect(tags()).toHaveLength(1);
    expect(tags()[0]?.textContent).toBe("a{}");
    applyThemeCss("b{}");
    expect(tags()[0]?.textContent).toBe("b{}");
    applyThemeCss("");
    expect(tags()).toHaveLength(0);
  });

  it("supports a custom id", () => {
    applyThemeCss("a{}", "x");
    expect(document.head.querySelector("#x")).not.toBeNull();
  });
});

