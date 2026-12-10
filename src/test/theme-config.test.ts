import { THEME_PALETTES } from "../lib/theme-palettes";
import {
  ACCENTS,
  BASE_COLORS,
  DEFAULT_THEME_CONFIG,
  RADII,
  THEME_FONTS,
  parseThemeConfig,
  themeFontVariable,
  randomThemeConfig,
  themeColorsFor,
  themeConfigToCss,
  type ThemeConfig,
} from "../lib/theme";

/** A small seeded PRNG (mulberry32) so the shuffle test is reproducible. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("theme config", () => {
  it("has the documented default", () => {
    expect(DEFAULT_THEME_CONFIG).toEqual({
      version: 1,
      baseColor: "neutral",
      theme: "neutral",
      chartColor: "default",
      radius: "default",
      menuColor: "default",
      menuAppearance: "solid",
      menuAccent: "subtle",
      font: "default",
    });
  });

  it("lists 26 fonts: 17 sans, 2 mono, 7 serif, names unique", () => {
    const count = (category: string) =>
      THEME_FONTS.filter((font) => font.category === category).length;
    expect(THEME_FONTS).toHaveLength(26);
    expect([count("sans"), count("mono"), count("serif")]).toEqual([17, 2, 7]);
    expect(new Set(THEME_FONTS.map((font) => font.name)).size).toBe(26);
    expect(THEME_FONTS[0]).toEqual({
      name: "geist",
      label: "Geist",
      category: "sans",
    });
    expect(THEME_FONTS[25]).toEqual({
      name: "instrument-serif",
      label: "Instrument Serif",
      category: "serif",
    });
  });

  it("names a font's CSS variable", () => {
    expect(themeFontVariable("source-sans-3")).toBe("--font-source-sans-3");
  });

  it("lists the base colours and accents in the palette order", () => {
    const names = THEME_PALETTES.map((palette) => palette.name);
    expect([...BASE_COLORS, ...ACCENTS]).toEqual(names);
  });

  it("maps radii to rem values, with a unit on none", () => {
    expect(Object.fromEntries(RADII.map((r) => [r.name, r.value]))).toEqual({
      default: null,
      none: "0rem",
      small: "0.45rem",
      medium: "0.625rem",
      large: "0.875rem",
    });
  });

  it("offers the base colour plus the accents as themes", () => {
    const colors = themeColorsFor("zinc");
    expect(colors[0]).toBe("zinc");
    expect(colors).toHaveLength(18);
    const others = BASE_COLORS.filter((name) => name !== "zinc");
    expect(
      colors.some((name) => (others as readonly string[]).includes(name)),
    ).toBe(false);
  });

  describe("parseThemeConfig", () => {
    it.each([undefined, "garbage", 42, null, "[1]", "null"])(
      "returns the default for %p",
      (value) => {
        expect(parseThemeConfig(value)).toEqual(DEFAULT_THEME_CONFIG);
      },
    );

    it("reads a JSON string", () => {
      expect(parseThemeConfig('{"baseColor":"zinc","theme":"blue"}')).toEqual({
        ...DEFAULT_THEME_CONFIG,
        baseColor: "zinc",
        theme: "blue",
      });
    });

    it("validates each field on its own", () => {
      expect(parseThemeConfig({ baseColor: "zinc", radius: "huge" })).toEqual({
        ...DEFAULT_THEME_CONFIG,
        baseColor: "zinc",
        theme: "zinc",
        radius: "default",
      });
    });

    it("falls back to the base colour for another base colour", () => {
      const parsed = parseThemeConfig({
        baseColor: "zinc",
        theme: "stone",
        chartColor: "stone",
      });
      expect(parsed.theme).toBe("zinc");
      expect(parsed.chartColor).toBe("zinc");
    });

    it("falls back to default for an unknown chart colour", () => {
      expect(parseThemeConfig({ chartColor: "nope" }).chartColor).toBe(
        "default",
      );
    });

    it("reads font, with default for a missing or unknown one", () => {
      expect(parseThemeConfig({}).font).toBe("default");
      expect(parseThemeConfig({ font: "lora" }).font).toBe("lora");
      expect(parseThemeConfig({ font: "comic-sans" }).font).toBe("default");
      expect(parseThemeConfig({ font: 7 }).font).toBe("default");
    });

    it("always reports version 1", () => {
      expect(parseThemeConfig({ version: 7 }).version).toBe(1);
    });
  });

  describe("custom colour", () => {
    const custom = { ...DEFAULT_THEME_CONFIG, theme: "custom", customColor: "#14213D" };

    it("keeps a custom theme with a valid colour, normalised", () => {
      expect(parseThemeConfig(custom)).toEqual({
        ...DEFAULT_THEME_CONFIG,
        theme: "custom",
        customColor: "#14213d",
      });
    });

    it.each(["14213d", "#14213d80", 42, undefined])(
      "falls back to the base colour for custom without a valid colour (%p)",
      (customColor) => {
        const result = parseThemeConfig({
          baseColor: "zinc",
          theme: "custom",
          customColor,
        });
        expect(result.theme).toBe("zinc");
        expect(result).not.toHaveProperty("customColor");
      },
    );

    it("drops customColor and exactColor when the theme isn't custom", () => {
      expect(
        parseThemeConfig({
          theme: "blue",
          customColor: "#14213d",
          exactColor: true,
        }),
      ).toEqual({ ...DEFAULT_THEME_CONFIG, theme: "blue" });
    });

    it("keeps exactColor only as true, only with custom", () => {
      expect(parseThemeConfig({ ...custom, exactColor: true }).exactColor).toBe(
        true,
      );
      for (const exactColor of [false, "true", 1]) {
        expect(parseThemeConfig({ ...custom, exactColor })).not.toHaveProperty(
          "exactColor",
        );
      }
    });

    it("allows Chart colour Custom only with a custom theme", () => {
      expect(parseThemeConfig({ ...custom, chartColor: "custom" }).chartColor).toBe(
        "custom",
      );
      expect(
        parseThemeConfig({
          theme: "blue",
          customColor: "#14213d",
          chartColor: "custom",
        }).chartColor,
      ).toBe("default");
    });

    it("keeps custom on every base colour", () => {
      for (const baseColor of BASE_COLORS) {
        const parsed = parseThemeConfig({ ...custom, baseColor });
        expect(parsed.baseColor).toBe(baseColor);
        expect(parsed.theme).toBe("custom");
        expect(parsed.customColor).toBe("#14213d");
      }
    });

    it("parses a JSON string with a custom theme", () => {
      expect(
        parseThemeConfig(
          '{"theme":"custom","customColor":"#ABC","exactColor":true,"chartColor":"custom"}',
        ),
      ).toEqual({
        ...DEFAULT_THEME_CONFIG,
        theme: "custom",
        customColor: "#aabbcc",
        exactColor: true,
        chartColor: "custom",
      });
    });

    it("is idempotent for custom configs", () => {
      const input = {
        ...custom,
        baseColor: "stone",
        exactColor: true,
        chartColor: "custom",
      };
      expect(parseThemeConfig(parseThemeConfig(input))).toEqual(
        parseThemeConfig(input),
      );
    });

    it("never draws custom in a shuffle", () => {
      const random = seeded(7);
      for (let i = 0; i < 200; i += 1) {
        const draw = randomThemeConfig(random);
        expect(draw.theme).not.toBe("custom");
        expect(draw.chartColor).not.toBe("custom");
      }
    });
  });

  it("only draws combinations parseThemeConfig keeps", () => {
    const random = seeded(42);
    for (let i = 0; i < 200; i += 1) {
      const draw = randomThemeConfig(random);
      expect(parseThemeConfig(draw)).toEqual(draw);
      expect(draw.font).toBe("default");
    }
  });

  it.each([
    ["-1", () => -1],
    ["NaN", () => Number.NaN],
    ["1", () => 1],
  ])("draws a valid config from a random that gives %s", (_name, random) => {
    const draw = randomThemeConfig(random);

    expect(Object.values(draw)).not.toContain(undefined);
    expect(parseThemeConfig(draw)).toEqual(draw);
  });

  // Last in the file: before the freeze, the assignment below changed the shared default for every later test.
  it("freezes the default, so no consumer can change it for the whole app", () => {
    expect(Object.isFrozen(DEFAULT_THEME_CONFIG)).toBe(true);
    expect(() => {
      (DEFAULT_THEME_CONFIG as ThemeConfig).radius = "large";
    }).toThrow(TypeError);
    expect(DEFAULT_THEME_CONFIG.radius).toBe("default");
    expect(themeConfigToCss(parseThemeConfig(undefined))).toBe("");
  });
});
