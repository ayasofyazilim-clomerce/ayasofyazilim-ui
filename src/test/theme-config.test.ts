import { THEME_PALETTES } from "../lib/theme-palettes";
import {
  ACCENTS,
  BASE_COLORS,
  CARD_SHADOWS,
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

  describe("custom base colour", () => {
    const NAVY = "#172554";
    const customBase = (overrides: Record<string, unknown>) =>
      parseThemeConfig({
        ...DEFAULT_THEME_CONFIG,
        baseColor: "custom",
        customBaseColor: NAVY,
        ...overrides,
      });

    it("offers the accents only", () => {
      expect(themeColorsFor("custom")).toEqual([...ACCENTS]);
    });

    it("keeps a valid customBaseColor as lower-case #rrggbb", () => {
      expect(customBase({ customBaseColor: "#172554", theme: "blue" })).toEqual(
        {
          ...DEFAULT_THEME_CONFIG,
          baseColor: "custom",
          customBaseColor: NAVY,
          theme: "blue",
        },
      );
      expect(
        customBase({ customBaseColor: "#abc", theme: "blue" }).customBaseColor,
      ).toBe("#aabbcc");
    });

    it.each([undefined, "", "navy", "#17255", 0x172554])(
      "falls back to the default base colour without a valid customBaseColor (%p)",
      (customBaseColor) => {
        const parsed = customBase({ customBaseColor, theme: "blue" });
        expect(parsed.baseColor).toBe(DEFAULT_THEME_CONFIG.baseColor);
        expect("customBaseColor" in parsed).toBe(false);
        expect(parsed.theme).toBe("blue");
      },
    );

    it("drops customBaseColor unless the base colour is custom", () => {
      const parsed = parseThemeConfig({
        ...DEFAULT_THEME_CONFIG,
        baseColor: "zinc",
        customBaseColor: NAVY,
      });
      expect("customBaseColor" in parsed).toBe(false);
      expect(parsed.baseColor).toBe("zinc");
    });

    it("keeps an accent and a custom theme with its own colour", () => {
      expect(customBase({ theme: "amber" }).theme).toBe("amber");
      expect(
        customBase({
          theme: "custom",
          customColor: "#EAB308",
          exactColor: true,
        }),
      ).toMatchObject({
        theme: "custom",
        customColor: "#eab308",
        exactColor: true,
      });
    });

    it.each([
      ["a base colour name", { theme: "zinc" }],
      ["an unknown theme", { theme: "navy" }],
      ["no theme", { theme: undefined }],
      [
        "a custom theme without a colour",
        { theme: "custom", customColor: "x" },
      ],
    ])(
      "turns %s into a custom theme in the base colour",
      (_name, overrides) => {
        const parsed = customBase({
          ...overrides,
          customColor: (overrides as { customColor?: string }).customColor,
        });
        expect(parsed.theme).toBe("custom");
        expect(parsed.customColor).toBe(NAVY);
      },
    );

    it("takes a chart colour from the accents, or custom with a custom theme, else default", () => {
      expect(customBase({ theme: "blue", chartColor: "teal" }).chartColor).toBe(
        "teal",
      );
      expect(customBase({ theme: "blue", chartColor: "zinc" }).chartColor).toBe(
        "default",
      );
      expect(
        customBase({ theme: "blue", chartColor: "custom" }).chartColor,
      ).toBe("default");
      expect(
        customBase({ theme: "blue", chartColor: "default" }).chartColor,
      ).toBe("default");
      expect(
        customBase({ theme: "custom", customColor: NAVY, chartColor: "custom" })
          .chartColor,
      ).toBe("custom");
    });

    it("leaves every config it returns unchanged on a second parse", () => {
      const random = seeded(7);
      const pick = <T>(options: readonly T[]): T =>
        options[Math.floor(random() * options.length)] as T;
      const names = [
        ...BASE_COLORS,
        ...ACCENTS,
        "custom",
        "default",
        "x",
        undefined,
      ];
      const hexes = [NAVY, "#ABC", "#fff", "nope", undefined];
      for (let i = 0; i < 500; i += 1) {
        const raw = {
          version: 1,
          baseColor: pick([...BASE_COLORS, "custom", "custom", "x"]),
          customBaseColor: pick(hexes),
          theme: pick(names),
          customColor: pick(hexes),
          exactColor: pick([true, false, undefined]),
          chartColor: pick(names),
          radius: "default",
          menuColor: "default",
          menuAppearance: "solid",
          menuAccent: "subtle",
          chromeColor: pick(["primary", "default", "x", undefined]),
          chromeHighlight: pick(hexes),
          font: "default",
        };
        const once = parseThemeConfig(raw);
        expect(parseThemeConfig(once)).toEqual(once);
        expect(() =>
          themeConfigToCss(raw as unknown as ThemeConfig),
        ).not.toThrow();
        if (once.baseColor === "custom") {
          expect(
            once.theme === "custom" || ACCENTS.some((a) => a === once.theme),
          ).toBe(true);
        }
        if (once.chartColor === "custom") expect(once.theme).toBe("custom");
        if (once.theme === "custom")
          expect(once.customColor).toMatch(/^#[0-9a-f]{6}$/);
      }
    });
  });

  describe("header and rail colour", () => {
    it("keeps chromeColor only as primary, and leaves the default out", () => {
      expect(
        parseThemeConfig({ ...DEFAULT_THEME_CONFIG, chromeColor: "primary" })
          .chromeColor,
      ).toBe("primary");
      for (const chromeColor of ["default", "filled", 1, undefined]) {
        const parsed = parseThemeConfig({ ...DEFAULT_THEME_CONFIG, chromeColor });
        expect("chromeColor" in parsed).toBe(false);
      }
      expect(parseThemeConfig(DEFAULT_THEME_CONFIG)).toEqual(DEFAULT_THEME_CONFIG);
    });

    it("keeps a valid chromeHighlight, lower-case, only with a primary chrome", () => {
      expect(
        parseThemeConfig({
          ...DEFAULT_THEME_CONFIG,
          chromeColor: "primary",
          chromeHighlight: "#EAB308",
        }),
      ).toEqual({
        ...DEFAULT_THEME_CONFIG,
        chromeColor: "primary",
        chromeHighlight: "#eab308",
      });
      expect(
        "chromeHighlight" in
          parseThemeConfig({
            ...DEFAULT_THEME_CONFIG,
            chromeHighlight: "#eab308",
          }),
      ).toBe(false);
      expect(
        "chromeHighlight" in
          parseThemeConfig({
            ...DEFAULT_THEME_CONFIG,
            chromeColor: "primary",
            chromeHighlight: "gold",
          }),
      ).toBe(false);
    });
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

describe("card style", () => {
  it("keeps a shadow other than small and an off border, as a fixed point", () => {
    for (const { name } of CARD_SHADOWS.filter(({ name }) => name !== "small")) {
      const parsed = parseThemeConfig({
        ...DEFAULT_THEME_CONFIG,
        cardShadow: name,
        cardBorder: "off",
      });
      expect(parsed.cardShadow).toBe(name);
      expect(parsed.cardBorder).toBe("off");
      expect(parseThemeConfig(parsed)).toEqual(parsed);
    }
  });

  it("leaves out the stylesheet's own small shadow and border, and unknown values", () => {
    for (const raw of [
      { cardShadow: "small", cardBorder: "on" },
      { cardShadow: "huge", cardBorder: false },
      { cardShadow: 3, cardBorder: "none" },
    ]) {
      const parsed = parseThemeConfig({ ...DEFAULT_THEME_CONFIG, ...raw });
      expect("cardShadow" in parsed).toBe(false);
      expect("cardBorder" in parsed).toBe(false);
    }
  });

  it("is not in the default config, and a shuffle never draws it", () => {
    expect("cardShadow" in DEFAULT_THEME_CONFIG).toBe(false);
    expect("cardBorder" in DEFAULT_THEME_CONFIG).toBe(false);
    for (const draw of [0, 0.5, 0.999]) {
      const shuffled = randomThemeConfig(() => draw);
      expect("cardShadow" in shuffled).toBe(false);
      expect("cardBorder" in shuffled).toBe(false);
    }
  });
});

describe("sidebar options", () => {
  it("keeps a collapse mode other than icon, a style other than sidebar and a right side, as a fixed point", () => {
    for (const sidebarCollapse of ["offcanvas", "none"] as const) {
      for (const sidebarVariant of ["floating", "inset"] as const) {
        for (const sidebarSide of [undefined, "right"] as const) {
          const parsed = parseThemeConfig({
            ...DEFAULT_THEME_CONFIG,
            sidebarCollapse,
            sidebarVariant,
            ...(sidebarSide ? { sidebarSide } : {}),
          });
          expect(parsed.sidebarCollapse).toBe(sidebarCollapse);
          expect(parsed.sidebarVariant).toBe(sidebarVariant);
          expect(parsed.sidebarSide).toBe(sidebarSide);
          expect(parseThemeConfig(parsed)).toEqual(parsed);
        }
      }
    }
  });

  it("leaves out the defaults (icon, sidebar, left) and unknown values", () => {
    for (const raw of [
      { sidebarCollapse: "icon", sidebarVariant: "sidebar", sidebarSide: "left" },
      { sidebarCollapse: "hidden", sidebarVariant: "card", sidebarSide: "top" },
      { sidebarCollapse: 1, sidebarVariant: null, sidebarSide: true },
    ]) {
      const parsed = parseThemeConfig({ ...DEFAULT_THEME_CONFIG, ...raw });
      expect("sidebarCollapse" in parsed).toBe(false);
      expect("sidebarVariant" in parsed).toBe(false);
      expect("sidebarSide" in parsed).toBe(false);
    }
  });

  it("never collapses a right sidebar to the icon rail", () => {
    for (const sidebarCollapse of [undefined, "icon", "unknown"]) {
      const parsed = parseThemeConfig({
        ...DEFAULT_THEME_CONFIG,
        sidebarSide: "right",
        ...(sidebarCollapse ? { sidebarCollapse } : {}),
      });
      expect(parsed.sidebarSide).toBe("right");
      expect(parsed.sidebarCollapse).toBe("offcanvas");
      expect(parseThemeConfig(parsed)).toEqual(parsed);
    }
    expect(
      parseThemeConfig({ ...DEFAULT_THEME_CONFIG, sidebarSide: "right", sidebarCollapse: "none" })
        .sidebarCollapse,
    ).toBe("none");
    // A left sidebar keeps the icon rail (left out), whatever a right one would need.
    expect("sidebarCollapse" in parseThemeConfig({ ...DEFAULT_THEME_CONFIG, sidebarSide: "left" })).toBe(false);
  });

  it("keeps the style with no collapse (AppShell ignores it there)", () => {
    const parsed = parseThemeConfig({
      ...DEFAULT_THEME_CONFIG,
      sidebarCollapse: "none",
      sidebarVariant: "inset",
    });
    expect(parsed.sidebarVariant).toBe("inset");
  });

  it("is not in the default config, and a shuffle never draws it", () => {
    for (const key of ["sidebarCollapse", "sidebarVariant", "sidebarSide"]) {
      expect(key in DEFAULT_THEME_CONFIG).toBe(false);
      for (const draw of [0, 0.5, 0.999]) {
        expect(key in randomThemeConfig(() => draw)).toBe(false);
      }
    }
  });

  it("writes no CSS: AppShell takes them as props", () => {
    const css = themeConfigToCss(
      parseThemeConfig({
        ...DEFAULT_THEME_CONFIG,
        sidebarCollapse: "none",
        sidebarVariant: "inset",
        sidebarSide: "right",
      }),
    );
    expect(css).toBe(themeConfigToCss(DEFAULT_THEME_CONFIG));
  });
});
