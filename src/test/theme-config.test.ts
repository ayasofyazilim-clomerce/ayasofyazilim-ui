import { THEME_PALETTES } from "../lib/theme-palettes";
import {
  ACCENTS,
  BASE_COLORS,
  DEFAULT_THEME_CONFIG,
  RADII,
  parseThemeConfig,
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
    });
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

    it("always reports version 1", () => {
      expect(parseThemeConfig({ version: 7 }).version).toBe(1);
    });
  });

  it("only draws combinations parseThemeConfig keeps", () => {
    const random = seeded(42);
    for (let i = 0; i < 200; i += 1) {
      const draw = randomThemeConfig(random);
      expect(parseThemeConfig(draw)).toEqual(draw);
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
