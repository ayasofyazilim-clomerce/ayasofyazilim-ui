import {
  DEFAULT_THEME_CONFIG,
  type ThemeConfig,
  applyThemeCss,
  parseStoredTheme,
  themeBootScript,
  themeConfigToCss,
  toStoredTheme,
} from "../lib/theme";

const zincBlue: ThemeConfig = {
  ...DEFAULT_THEME_CONFIG,
  baseColor: "zinc",
  theme: "blue",
  radius: "large",
};

const tags = () => Array.from(document.head.querySelectorAll("#app-theme"));

afterEach(() => {
  document.head.innerHTML = "";
  localStorage.clear();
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

describe("stored theme", () => {
  it("round-trips a config with its css", () => {
    expect(parseStoredTheme(toStoredTheme(zincBlue))).toEqual({
      version: 1,
      config: zincBlue,
      css: themeConfigToCss(zincBlue),
    });
  });

  it.each([
    null,
    "",
    "{",
    "[]",
    "5",
    "null",
    '{"version":2,"css":"a{}"}',
    '{"version":1,"css":5}',
    '{"version":1}',
  ])("returns null for %p", (raw) => {
    expect(parseStoredTheme(raw)).toBeNull();
  });

  // A saved default theme stores `css: ""`; both rows read back the default config with the stored css.
  it.each([
    ['{"version":1,"css":""}', ""],
    ['{"version":1,"css":"a{}"}', "a{}"],
  ])("gives the default config for %s, which has no config", (raw, css) => {
    expect(parseStoredTheme(raw)).toEqual({
      version: 1,
      config: DEFAULT_THEME_CONFIG,
      css,
    });
  });

  it("runs the config through parseThemeConfig", () => {
    const stored = parseStoredTheme(
      '{"version":1,"config":{"baseColor":"nope"},"css":"a{}"}',
    );
    expect(stored).toEqual({
      version: 1,
      config: DEFAULT_THEME_CONFIG,
      css: "a{}",
    });
  });
});

describe("themeBootScript", () => {
  const run = (script: string) => new Function(script)();

  it("applies the stored css", () => {
    localStorage.setItem("k", toStoredTheme(zincBlue));
    run(themeBootScript("k"));
    expect(tags()).toHaveLength(1);
    expect(tags()[0]?.textContent).toBe(themeConfigToCss(zincBlue));
  });

  it("reuses an existing tag", () => {
    localStorage.setItem("k", toStoredTheme(zincBlue));
    run(themeBootScript("k"));
    run(themeBootScript("k"));
    expect(tags()).toHaveLength(1);
  });

  it.each([
    ["nothing stored", null],
    ["invalid json", "{"],
    ["css that is not a string", '{"css":5}'],
    ["another version", '{"version":2,"css":"a{}"}'],
    ["no version", '{"css":"a{}"}'],
    ["empty css", '{"version":1,"css":""}'],
    ["null", "null"],
  ])("does nothing for %s", (_name, value) => {
    if (value !== null) localStorage.setItem("k", value);
    expect(() => run(themeBootScript("k"))).not.toThrow();
    expect(tags()).toHaveLength(0);
  });

  it("does not throw when storage is unavailable", () => {
    const spy = jest
      .spyOn(Storage.prototype, "getItem")
      .mockImplementation(() => {
        throw new Error("denied");
      });
    try {
      expect(() => run(themeBootScript("k"))).not.toThrow();
    } finally {
      spy.mockRestore();
    }
  });

  it("puts the key in as a JSON string", () => {
    expect(themeBootScript('a"b')).toContain('"a\\"b"');
  });

  it("cannot be ended early by a key containing a closing script tag", () => {
    const script = themeBootScript("</script>");
    expect(script).not.toContain("</script>");
    localStorage.setItem("</script>", toStoredTheme(zincBlue));
    run(script);
    expect(tags()).toHaveLength(1);
  });

  it("uses the given style id", () => {
    localStorage.setItem("k", toStoredTheme(zincBlue));
    run(themeBootScript("k", "x"));
    expect(document.head.querySelector("#x")).not.toBeNull();
    expect(tags()).toHaveLength(0);
  });
});
