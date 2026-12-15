import { THEME_PALETTES, type ThemePalette } from "../lib/theme-palettes";
import {
  chromeVars,
  contrastRatio,
  cssColorToHex,
  customBaseVars,
  customChartVars,
  customColorVars,
} from "../lib/theme-custom-color";
import {
  BASE_COLORS,
  CARD_SHADOWS,
  COMBOBOX_SURFACE,
  COMMAND_DIALOG_SURFACE,
  DEFAULT_THEME_CONFIG,
  MENU_SURFACES,
  type ThemeConfig,
  parseThemeConfig,
  themeColorsFor,
  themeConfigToCss,
} from "../lib/theme";

const LIGHT = ":root:root";
const DARK = ":root.dark";

const withConfig = (overrides: Partial<ThemeConfig>): ThemeConfig => ({
  ...DEFAULT_THEME_CONFIG,
  ...overrides,
});

const palette = (name: string): ThemePalette => {
  const found = THEME_PALETTES.find((p) => p.name === name);
  if (!found) throw new Error(`missing palette ${name}`);
  return found;
};

const surface = (slot: string) => `[data-slot="${slot}"]`;

interface Rule {
  selectors: string[];
  declarations: [string, string][];
}

/** The output's rules, one per line: the selector list and the declarations in order. */
function rules(css: string): Rule[] {
  return css.split("\n").map((line) => {
    const open = line.indexOf("{");
    return {
      selectors: line.slice(0, open).split(","),
      declarations: line
        .slice(open + 1, -1)
        .split(";")
        .map((declaration) => {
          const colon = declaration.indexOf(":");
          return [declaration.slice(0, colon), declaration.slice(colon + 1)];
        }),
    };
  });
}

/** The declarations of the rule whose whole selector is `selector` (empty when there is none). */
function block(css: string, selector: string): Map<string, string> {
  const found = rules(css).find(
    (rule) => rule.selectors.length === 1 && rule.selectors[0] === selector,
  );
  return new Map(found?.declarations);
}

/** The declarations of the inverted rule for one mode: its selector lists every menu surface under `prefix`. */
function invertedRule(css: string, prefix: string): Map<string, string> {
  const selectors = MENU_SURFACES.map((slot) => `${prefix} ${surface(slot)}`);
  const found = rules(css).find(
    (rule) => rule.selectors.join(",") === selectors.join(","),
  );
  return new Map(found?.declarations);
}

/**
 * What the cascade gives one menu surface in a mode: the declarations of every rule that matches it, in order (all of
 * them have the same specificity, so a later one wins). `:root:root` matches in both modes, `:root.dark` only in dark.
 */
function surfaceVars(
  css: string,
  mode: "light" | "dark",
  slot: string,
): Map<string, string> {
  return selectorVars(css, mode, surface(slot));
}

/** `surfaceVars` for a surface given by its whole selector. */
function selectorVars(
  css: string,
  mode: "light" | "dark",
  target: string,
): Map<string, string> {
  const matching = [`${LIGHT} ${target}`];
  if (mode === "dark") matching.push(`${DARK} ${target}`);
  const vars = new Map<string, string>();
  for (const rule of rules(css)) {
    if (!rule.selectors.some((selector) => matching.includes(selector))) {
      continue;
    }
    for (const [name, value] of rule.declarations) vars.set(name, value);
  }
  return vars;
}

/** A variable's value, following a `var(--x)` to `--x` among the same declarations. */
function resolve(vars: Map<string, string>, name: string): string | undefined {
  const value = vars.get(name);
  const reference = value?.match(/^var\((--[\w-]+)\)$/)?.[1];
  return reference ? vars.get(reference) : value;
}

/** A base and accent's effective colours for one mode as `--name` keys, without `sidebar*`, `chart-*` and `radius`. */
function menuPalette(
  baseColor: string,
  theme: string,
  mode: "light" | "dark",
): Record<string, string> {
  const accent = theme === baseColor ? {} : palette(theme)[mode];
  return Object.fromEntries(
    Object.entries({ ...palette(baseColor)[mode], ...accent })
      .filter(
        ([name]) =>
          name !== "radius" &&
          !name.startsWith("chart-") &&
          !name.startsWith("sidebar"),
      )
      .map(([name, value]) => [`--${name}`, value]),
  );
}

const allBaseAndThemeConfigs = (overrides: Partial<ThemeConfig>) =>
  BASE_COLORS.flatMap((baseColor) =>
    themeColorsFor(baseColor).map((theme) =>
      withConfig({ baseColor, theme, chartColor: theme, ...overrides }),
    ),
  );

describe("themeConfigToCss", () => {
  it("gives an empty string for the default config", () => {
    expect(themeConfigToCss(DEFAULT_THEME_CONFIG)).toBe("");
  });

  it("parses its input, so an unknown colour gives the fallback's css instead of throwing", () => {
    const unknownBase = {
      ...DEFAULT_THEME_CONFIG,
      baseColor: "nope",
    } as unknown as ThemeConfig;
    const unknownTheme = {
      ...DEFAULT_THEME_CONFIG,
      baseColor: "zinc",
      theme: "nope",
    } as unknown as ThemeConfig;

    expect(themeConfigToCss(unknownBase)).toBe("");
    expect(themeConfigToCss(unknownTheme)).toBe(
      themeConfigToCss(withConfig({ baseColor: "zinc", theme: "zinc" })),
    );
    expect(themeConfigToCss(unknownTheme)).toBe(
      themeConfigToCss(parseThemeConfig(unknownTheme)),
    );
  });

  it("emits a non-neutral base colour as both blocks, without charts, radius or link", () => {
    const css = themeConfigToCss(
      withConfig({ baseColor: "zinc", theme: "zinc" }),
    );

    expect(css).toContain(`${LIGHT}{`);
    expect(css).toContain(`${DARK}{`);
    expect(block(css, LIGHT).get("--background")).toBe(
      palette("zinc").light.background,
    );
    expect(block(css, DARK).get("--background")).toBe(
      palette("zinc").dark.background,
    );
    expect(css).not.toContain("--chart-1:");
    expect(css).not.toContain("--radius:");
    expect(css).not.toContain("--link:");
  });

  it("lays an accent over the base colour and points the link at it", () => {
    const css = themeConfigToCss(
      withConfig({ baseColor: "neutral", theme: "blue" }),
    );
    const light = block(css, LIGHT);

    expect(light.get("--primary")).toBe(palette("blue").light.primary);
    expect(light.get("--background")).toBe(palette("neutral").light.background);
    expect(block(css, DARK).get("--primary")).toBe(
      palette("blue").dark.primary,
    );
    expect(css).toContain("--link:var(--primary)");
    expect(css).not.toContain("--chart-1:");
  });

  /** A variable set in the light block but not the dark one would beat the stylesheet's `.dark` value in dark mode. */
  const lightOnly = (config: ThemeConfig) => {
    const css = themeConfigToCss(config);
    const dark = block(css, DARK);
    return [...block(css, LIGHT).keys()].filter(
      (name) => name !== "--radius" && name !== "--link" && !dark.has(name),
    );
  };

  it("sets every light variable in the dark block too", () => {
    expect(
      lightOnly(
        withConfig({
          baseColor: "zinc",
          theme: "blue",
          chartColor: "amber",
          radius: "large",
        }),
      ),
    ).toEqual([]);
  });

  it("sets every light variable in the dark block too, for every base colour and theme", () => {
    const configs = BASE_COLORS.flatMap((baseColor) =>
      themeColorsFor(baseColor).map((theme) =>
        withConfig({ baseColor, theme, chartColor: theme }),
      ),
    );
    configs.push(
      ...BASE_COLORS.map((baseColor) =>
        withConfig({
          baseColor,
          theme: "custom",
          customColor: "#14213d",
          chartColor: "custom",
        }),
      ),
    );

    for (const config of configs) {
      expect({ ...config, lightOnly: lightOnly(config) }).toEqual({
        ...config,
        lightOnly: [],
      });
    }
  });

  it("takes the chart colours from the chart colour's palette in both blocks", () => {
    const css = themeConfigToCss(withConfig({ chartColor: "amber" }));

    expect(css).toContain(`${LIGHT}{--chart-1:oklch(0.879 0.169 91.605)`);
    expect(block(css, DARK).get("--chart-1")).toBe("oklch(0.879 0.169 91.605)");
    expect(block(css, LIGHT).get("--chart-5")).toBe(
      palette("amber").light["chart-5"],
    );
  });

  describe("custom colour", () => {
    const COLOUR = "#14213d";
    // Light mode measures against the page, dark mode against the card: the lighter dark surface in every base colour.
    const backgroundsOf = (name: string) => ({
      light: palette(name).light.background!,
      dark: palette(name).dark.card!,
    });
    const tokens = [
      "primary",
      "primary-foreground",
      "sidebar-primary",
      "sidebar-primary-foreground",
      "link",
    ];

    const expectTokens = (
      overrides: Partial<ThemeConfig>,
      base: string,
      exact = false,
    ) => {
      const css = themeConfigToCss(
        withConfig({ theme: "custom", customColor: COLOUR, ...overrides }),
      );
      const vars = customColorVars(COLOUR, backgroundsOf(base), { exact });
      for (const [mode, selector] of [
        ["light", LIGHT],
        ["dark", DARK],
      ] as const) {
        const declared = block(css, selector);
        for (const token of tokens) {
          expect(declared.get(`--${token}`)).toBe(vars[mode][token]);
        }
      }
      expect(css).not.toContain("link:var(--primary)");
      return css;
    };

    it("sets the custom colour's tokens in both blocks", () => {
      expectTokens({}, "neutral");
    });

    it("measures the custom colour against the base colour's light page and dark card", () => {
      expectTokens({ baseColor: "zinc" }, "zinc");
    });

    it("uses the exact colour in dark mode and for links when exactColor is on", () => {
      const css = expectTokens({ exactColor: true }, "neutral", true);

      expect(block(css, DARK).get("--primary")).toBe(COLOUR);
      expect(block(css, LIGHT).get("--link")).toBe(COLOUR);
      expect(block(css, DARK).get("--link")).toBe(COLOUR);
    });

    it("takes the chart colours from the custom colour when Chart colour is Custom", () => {
      const css = themeConfigToCss(
        withConfig({
          theme: "custom",
          customColor: COLOUR,
          chartColor: "custom",
        }),
      );

      for (const selector of [LIGHT, DARK]) {
        const declared = block(css, selector);
        for (const [name, value] of Object.entries(customChartVars(COLOUR))) {
          expect(declared.get(`--${name}`)).toBe(value);
        }
      }
    });

    it("lightens navy in dark mode until it reads on the card", () => {
      const dark = block(
        themeConfigToCss(withConfig({ theme: "custom", customColor: COLOUR })),
        DARK,
      );

      expect(dark.get("--primary")).toBe("#536484");
      expect(dark.get("--link")).toBe("#6f80a2");
    });

    it("keeps the dark primary and link readable on the dark card, popover and sidebar", () => {
      for (const baseColor of BASE_COLORS) {
        for (const customColor of [COLOUR, "#7b1e1e", "#1b5e20", "#5b2c83"]) {
          const dark = block(
            themeConfigToCss(
              withConfig({ baseColor, theme: "custom", customColor }),
            ),
            DARK,
          );
          for (const name of ["background", "card", "popover", "sidebar"]) {
            const surfaceColour = palette(baseColor).dark[name]!;
            expect(
              contrastRatio(dark.get("--primary")!, surfaceColour),
            ).toBeGreaterThanOrEqual(3);
            expect(
              contrastRatio(dark.get("--link")!, surfaceColour),
            ).toBeGreaterThanOrEqual(4.5);
          }
        }
      }
    });

    it("gives an inverted menu the other mode's custom tokens", () => {
      const css = themeConfigToCss(
        withConfig({
          theme: "custom",
          customColor: COLOUR,
          menuColor: "inverted",
        }),
      );
      const dark = customColorVars(COLOUR, backgroundsOf("neutral")).dark;

      expect(invertedRule(css, LIGHT).get("--primary")).toBe(dark.primary);
      expect(invertedRule(css, LIGHT).get("--link")).toBe(dark.link);
    });
  });

  describe("custom base colour", () => {
    const NAVY = "#172554";
    const derived = customBaseVars(NAVY);
    const customBase = (overrides: Partial<ThemeConfig>): ThemeConfig =>
      withConfig({
        baseColor: "custom",
        customBaseColor: NAVY,
        ...overrides,
      });
    const grays = (vars: Record<string, string>) =>
      Object.entries(vars).filter(
        ([name]) => !name.includes("primary") && name !== "link",
      );

    it("emits the derived grays in both blocks, under an accent", () => {
      const css = themeConfigToCss(customBase({ theme: "teal" }));
      const light = block(css, LIGHT);
      const dark = block(css, DARK);
      for (const [name, value] of grays(derived.light)) {
        if (palette("teal").light[name] !== undefined) continue;
        expect(light.get(`--${name}`)).toBe(value);
      }
      for (const [name, value] of grays(derived.dark)) {
        if (palette("teal").dark[name] !== undefined) continue;
        expect(dark.get(`--${name}`)).toBe(value);
      }
      expect(light.get("--primary")).toBe(palette("teal").light.primary);
      expect(light.get("--link")).toBe("var(--primary)");
      expect(light.has("--chart-1")).toBe(false);
    });

    it("gives no theme of its own: an unknown theme is a custom one in the base colour", () => {
      const css = themeConfigToCss(customBase({ theme: "zinc" }));
      expect(block(css, LIGHT).get("--primary")).toBe(NAVY);
      expect(block(css, LIGHT).get("--background")).toBe(derived.light.background);
    });

    it("measures a custom primary against the derived page and card", () => {
      const css = themeConfigToCss(
        customBase({ theme: "custom", customColor: NAVY }),
      );
      const dark = block(css, DARK);
      const page = derived.dark.background!;
      const card = derived.dark.card!;
      for (const surface of [page, card]) {
        expect(
          contrastRatio(dark.get("--primary")!, surface),
        ).toBeGreaterThanOrEqual(3);
        expect(contrastRatio(dark.get("--link")!, surface)).toBeGreaterThanOrEqual(
          4.5,
        );
      }
      expect(
        contrastRatio(block(css, LIGHT).get("--link")!, derived.light.background!),
      ).toBeGreaterThanOrEqual(4.5);
    });

    it("gives inverted menus the other mode's derived grays", () => {
      const css = themeConfigToCss(
        customBase({ theme: "teal", menuColor: "inverted" }),
      );
      const lightMenu = surfaceVars(css, "light", "dropdown-menu-content");
      expect(lightMenu.get("--background")).toBe(derived.dark.background);
      expect(lightMenu.get("--muted")).toBe(derived.dark.muted);
      expect(lightMenu.has("--sidebar")).toBe(false);
    });

    it("never reads a palette called custom", () => {
      for (const theme of ["custom", "teal", "neutral", "nope"] as const) {
        for (const chartColor of ["default", "custom", "teal", "zinc"] as const) {
          expect(() =>
            themeConfigToCss(
              customBase({
                theme: theme as ThemeConfig["theme"],
                chartColor: chartColor as ThemeConfig["chartColor"],
              }),
            ),
          ).not.toThrow();
        }
      }
    });
  });

  describe("header and rail colour", () => {
    const NAVY = "#172554";
    const navy = withConfig({
      baseColor: "zinc",
      theme: "custom",
      customColor: NAVY,
      chromeColor: "primary",
    });

    it("fills the chrome with the light primary in the light block, which holds in dark mode", () => {
      const css = themeConfigToCss(navy);
      const light = block(css, LIGHT);
      for (const [name, value] of Object.entries(chromeVars(NAVY))) {
        expect(light.get(`--${name}`)).toBe(value);
      }
      expect(light.get("--chrome-canvas")).toBe(palette("zinc").light.muted);
      const dark = block(css, DARK);
      expect(dark.has("--chrome")).toBe(false);
      expect(dark.has("--chrome-rail")).toBe(false);
      expect(dark.get("--chrome-canvas")).toBe(palette("zinc").dark.background);
    });

    it("takes the canvas from a custom base's derived grays", () => {
      const css = themeConfigToCss({
        ...navy,
        baseColor: "custom",
        customBaseColor: NAVY,
      });
      const derived = customBaseVars(NAVY);
      expect(block(css, LIGHT).get("--chrome-canvas")).toBe(derived.light.muted);
      expect(block(css, DARK).get("--chrome-canvas")).toBe(
        derived.dark.background,
      );
    });

    it("sets the highlight and its text from chromeHighlight", () => {
      const css = themeConfigToCss({ ...navy, chromeHighlight: "#eab308" });
      const light = block(css, LIGHT);
      expect(light.get("--chrome-highlight")).toBe("#eab308");
      expect(light.get("--chrome-highlight-foreground")).toBe(NAVY);
    });

    it("draws the line under the header from the fill and the page area without a highlight", () => {
      const css = themeConfigToCss(navy);
      expect(block(css, LIGHT).get("--chrome-line")).toBe(
        "color-mix(in oklab,var(--chrome) 50%,var(--chrome-canvas))",
      );
      // One declaration on the root: the dark block's canvas changes it in dark mode.
      expect(block(css, DARK).has("--chrome-line")).toBe(false);
    });

    it("leaves the line to the highlight when chromeHighlight is set", () => {
      const css = themeConfigToCss({ ...navy, chromeHighlight: "#eab308" });
      expect(css).not.toContain("--chrome-line");
    });

    it("fills with an accent's light primary, and with the base's own on neutral", () => {
      expect(
        block(
          themeConfigToCss(withConfig({ theme: "blue", chromeColor: "primary" })),
          LIGHT,
        ).get("--chrome"),
      ).toBe(cssColorToHex(palette("blue").light.primary!));
      const neutral = themeConfigToCss(withConfig({ chromeColor: "primary" }));
      expect(neutral).not.toBe("");
      expect(block(neutral, LIGHT).get("--chrome")).toBe(
        cssColorToHex(palette("neutral").light.primary!),
      );
    });

    it("emits no chrome token without chromeColor", () => {
      const css = themeConfigToCss(withConfig({ baseColor: "zinc", theme: "blue" }));
      expect(css).not.toContain("--chrome");
    });
  });

  it("sets the radius in the light block only", () => {
    expect(themeConfigToCss(withConfig({ radius: "large" }))).toBe(
      `${LIGHT}{--radius:0.875rem}`,
    );
    expect(themeConfigToCss(withConfig({ radius: "none" }))).toBe(
      `${LIGHT}{--radius:0rem}`,
    );
  });

  it("gives every menu surface the other mode's whole palette when inverted", () => {
    const css = themeConfigToCss(withConfig({ menuColor: "inverted" }));
    const light = invertedRule(css, LIGHT);
    const dark = invertedRule(css, DARK);

    expect(MENU_SURFACES).toEqual([
      "dropdown-menu-content",
      "dropdown-menu-sub-content",
      "context-menu-content",
      "context-menu-sub-content",
      "menubar-content",
      "menubar-sub-content",
      "select-content",
    ]);
    for (const name of [
      "popover",
      "foreground",
      "muted",
      "primary",
      "primary-foreground",
      "destructive",
    ]) {
      expect(light.get(`--${name}`)).toBe(palette("neutral").dark[name]);
      expect(dark.get(`--${name}`)).toBe(palette("neutral").light[name]);
    }
    expect(
      [...light.keys(), ...dark.keys()].filter(
        (name) =>
          name.startsWith("--sidebar") ||
          name.startsWith("--chart-") ||
          name === "--radius",
      ),
    ).toEqual([]);
    for (const slot of MENU_SURFACES) {
      expect(surfaceVars(css, "light", slot).get("--popover")).toBe(
        "oklch(0.205 0 0)",
      );
      // Same specificity, and `:root:root` matches in dark mode too: the dark rule has to come later.
      expect(surfaceVars(css, "dark", slot).get("--popover")).toBe(
        "oklch(1 0 0)",
      );
    }
  });

  it("inverts the accent laid over the base colour too", () => {
    const css = themeConfigToCss(
      withConfig({ baseColor: "zinc", theme: "blue", menuColor: "inverted" }),
    );

    expect(Object.fromEntries(invertedRule(css, LIGHT))).toEqual(
      menuPalette("zinc", "blue", "dark"),
    );
    expect(Object.fromEntries(invertedRule(css, DARK))).toEqual(
      menuPalette("zinc", "blue", "light"),
    );
  });

  it("leaves nothing of an inverted light-mode menu in dark mode, for every base colour and theme", () => {
    for (const config of allBaseAndThemeConfigs({ menuColor: "inverted" })) {
      const css = themeConfigToCss(config);
      const dark = Object.fromEntries(invertedRule(css, DARK));

      expect(Object.keys(dark).length).toBeGreaterThan(0);
      for (const slot of MENU_SURFACES) {
        expect({
          ...config,
          slot,
          vars: Object.fromEntries(surfaceVars(css, "dark", slot)),
        }).toEqual({ ...config, slot, vars: dark });
      }
    }
  });

  it.each(BASE_COLORS)(
    "keeps the bold highlight visible on an inverted %s menu whose theme is the base colour",
    (baseColor) => {
      const css = themeConfigToCss(
        withConfig({
          baseColor,
          theme: baseColor,
          menuColor: "inverted",
          menuAccent: "bold",
        }),
      );

      for (const [mode, other] of [
        ["light", "dark"],
        ["dark", "light"],
      ] as const) {
        for (const slot of MENU_SURFACES) {
          const vars = surfaceVars(css, mode, slot);

          expect(vars.get("--accent")).toBe("var(--primary)");
          expect(resolve(vars, "--accent")).toBe(
            palette(baseColor)[other].primary,
          );
          expect(resolve(vars, "--accent")).not.toBe(vars.get("--popover"));
        }
      }
    },
  );

  it("makes the menu surfaces see-through when translucent, with the blur on a pseudo-element", () => {
    const css = themeConfigToCss(withConfig({ menuAppearance: "translucent" }));

    for (const slot of MENU_SURFACES) {
      // A backdrop-filter on the surface would make it the containing block of the fixed sub-menus inside it (they
      // have no portal), and the surface's overflow would clip them.
      const bare = rules(css).filter((rule) =>
        rule.selectors.includes(surface(slot)),
      );
      expect(
        bare.flatMap((rule) =>
          rule.declarations.filter(([name]) =>
            name.includes("backdrop-filter"),
          ),
        ),
      ).toEqual([]);
      expect(Object.fromEntries(block(css, surface(slot)))).toEqual({
        position: "relative",
        "background-color":
          "color-mix(in oklch,var(--popover) 80%,transparent)",
        animation: "none",
      });
      expect(
        Object.fromEntries(block(css, `${surface(slot)}::before`)),
      ).toEqual({
        content: '""',
        position: "absolute",
        inset: "0",
        "z-index": "-1",
        "border-radius": "inherit",
        "backdrop-filter": "blur(12px)",
        "pointer-events": "none",
      });
    }
  });

  it("points the menu accent at the primary colour when bold", () => {
    const css = themeConfigToCss(withConfig({ menuAccent: "bold" }));

    expect(css).toContain("--accent:var(--primary)");
    for (const slot of MENU_SURFACES) {
      expect(css).toContain(
        `${LIGHT} ${surface(slot)},${DARK} ${surface(slot)}{--accent:var(--primary);--accent-foreground:var(--primary-foreground)}`,
      );
    }
  });

  it("lets bold win over inverted", () => {
    const css = themeConfigToCss(
      withConfig({ menuColor: "inverted", menuAccent: "bold" }),
    );
    const selector = `${LIGHT} ${surface("dropdown-menu-content")}`;
    const accents = rules(css)
      .filter((rule) => rule.selectors.includes(selector))
      .flatMap((rule) =>
        rule.declarations.filter(([name]) => name === "--accent"),
      );

    expect(accents.length).toBeGreaterThan(1);
    expect(accents.at(-1)).toEqual(["--accent", "var(--primary)"]);
  });

  describe("the combobox surface", () => {
    // Every combobox rule has the same specificity (`:has()` adds the same to each), so as on the menus, order decides.
    it.each<Partial<ThemeConfig>>([
      { menuColor: "inverted" },
      { menuAccent: "bold" },
      { menuColor: "inverted", menuAccent: "bold" },
    ])(
      "gets what the select gets, in light and dark, for every base colour and theme: %o",
      (options) => {
        for (const config of allBaseAndThemeConfigs(options)) {
          const css = themeConfigToCss(config);
          for (const mode of ["light", "dark"] as const) {
            const select = Object.fromEntries(
              surfaceVars(css, mode, "select-content"),
            );

            expect(Object.keys(select).length).toBeGreaterThan(0);
            expect({
              ...config,
              mode,
              vars: Object.fromEntries(
                selectorVars(css, mode, COMBOBOX_SURFACE),
              ),
            }).toEqual({ ...config, mode, vars: select });
          }
        }
      },
    );

    it("takes the other mode's palette when inverted", () => {
      const css = themeConfigToCss(withConfig({ menuColor: "inverted" }));

      expect(selectorVars(css, "light", COMBOBOX_SURFACE).get("--popover")).toBe(
        palette("neutral").dark.popover,
      );
      expect(selectorVars(css, "dark", COMBOBOX_SURFACE).get("--popover")).toBe(
        palette("neutral").light.popover,
      );
    });

    it("is see-through when translucent, with its Command's own background cleared", () => {
      const css = themeConfigToCss(
        withConfig({ menuAppearance: "translucent" }),
      );
      const select = surface("select-content");

      expect(block(css, COMBOBOX_SURFACE).size).toBeGreaterThan(0);
      expect(block(css, COMBOBOX_SURFACE)).toEqual(block(css, select));
      expect(block(css, `${COMBOBOX_SURFACE}::before`)).toEqual(
        block(css, `${select}::before`),
      );
      expect(
        Object.fromEntries(
          block(css, `${COMBOBOX_SURFACE} [data-slot="command"]`),
        ),
      ).toEqual({ "background-color": "transparent" });
    });

    it("keeps its :has() selector out of the menus' rules", () => {
      // A browser that can't parse `:has()` drops a whole rule; it must not take the menus along.
      const css = themeConfigToCss(
        withConfig({
          menuColor: "inverted",
          menuAppearance: "translucent",
          menuAccent: "bold",
        }),
      );
      // The palette's `:has()` rules are checked in its own block below.
      const withHas = rules(css).filter((rule) =>
        rule.selectors.some(
          (selector) =>
            selector.includes(":has(") &&
            !selector.includes(COMMAND_DIALOG_SURFACE),
        ),
      );

      expect(withHas.length).toBeGreaterThan(0);
      for (const rule of withHas) {
        expect(rule.selectors).toEqual(
          rule.selectors.filter((selector) =>
            selector.includes(COMBOBOX_SURFACE),
          ),
        );
      }
    });
  });

  describe("the command palette surface", () => {
    // Every palette rule has the same specificity (`:has()` adds the same to each), so as on the menus, order decides.
    it.each<Partial<ThemeConfig>>([
      { menuColor: "inverted" },
      { menuAccent: "bold" },
      { menuColor: "inverted", menuAccent: "bold" },
    ])(
      "gets what the select gets, in light and dark, for every base colour and theme: %o",
      (options) => {
        for (const config of allBaseAndThemeConfigs(options)) {
          const css = themeConfigToCss(config);
          for (const mode of ["light", "dark"] as const) {
            const select = Object.fromEntries(
              surfaceVars(css, mode, "select-content"),
            );

            expect(Object.keys(select).length).toBeGreaterThan(0);
            expect({
              ...config,
              mode,
              vars: Object.fromEntries(
                selectorVars(css, mode, COMMAND_DIALOG_SURFACE),
              ),
            }).toEqual({ ...config, mode, vars: select });
          }
        }
      },
    );

    it("takes the other mode's palette when inverted", () => {
      const css = themeConfigToCss(withConfig({ menuColor: "inverted" }));

      expect(
        selectorVars(css, "light", COMMAND_DIALOG_SURFACE).get("--popover"),
      ).toBe(palette("neutral").dark.popover);
      expect(
        selectorVars(css, "dark", COMMAND_DIALOG_SURFACE).get("--popover"),
      ).toBe(palette("neutral").light.popover);
    });

    it("is see-through when translucent, keeps its fixed position and clears its Command's own background", () => {
      const css = themeConfigToCss(
        withConfig({ menuAppearance: "translucent" }),
      );
      const select = surface("select-content");
      const { position, ...seeThrough } = Object.fromEntries(block(css, select));

      expect(position).toBe("relative");
      // `relative` would take the fixed, centred dialog out of its place.
      expect(Object.fromEntries(block(css, COMMAND_DIALOG_SURFACE))).toEqual(
        seeThrough,
      );
      expect(block(css, `${COMMAND_DIALOG_SURFACE}::before`)).toEqual(
        block(css, `${select}::before`),
      );
      expect(
        Object.fromEntries(
          block(css, `${COMMAND_DIALOG_SURFACE} [data-slot="command"]`),
        ),
      ).toEqual({ "background-color": "transparent" });
    });

    it("has rules of its own, apart from the menus' and the combobox's", () => {
      // A browser that can't parse one of the `:has()` selectors drops its whole rule; it must take nothing else along.
      const css = themeConfigToCss(
        withConfig({
          menuColor: "inverted",
          menuAppearance: "translucent",
          menuAccent: "bold",
        }),
      );
      const withPalette = rules(css).filter((rule) =>
        rule.selectors.some((selector) =>
          selector.includes(COMMAND_DIALOG_SURFACE),
        ),
      );

      expect(withPalette.length).toBeGreaterThan(0);
      for (const rule of withPalette) {
        expect(rule.selectors).toEqual(
          rule.selectors.filter((selector) =>
            selector.includes(COMMAND_DIALOG_SURFACE),
          ),
        );
      }
    });
  });

  it("gives the same string for the same config", () => {
    const config = withConfig({
      baseColor: "zinc",
      theme: "blue",
      chartColor: "amber",
      radius: "large",
      menuColor: "inverted",
      menuAppearance: "translucent",
      menuAccent: "bold",
    });

    expect(themeConfigToCss({ ...config })).toBe(themeConfigToCss(config));
    expect(themeConfigToCss(config)).toMatchInlineSnapshot(`
":root:root{--background:oklch(1 0 0);--foreground:oklch(0.141 0.005 285.823);--card:oklch(1 0 0);--card-foreground:oklch(0.141 0.005 285.823);--popover:oklch(1 0 0);--popover-foreground:oklch(0.141 0.005 285.823);--primary:oklch(0.488 0.243 264.376);--primary-foreground:oklch(0.97 0.014 254.604);--secondary:oklch(0.967 0.001 286.375);--secondary-foreground:oklch(0.21 0.006 285.885);--muted:oklch(0.967 0.001 286.375);--muted-foreground:oklch(0.552 0.016 285.938);--accent:oklch(0.967 0.001 286.375);--accent-foreground:oklch(0.21 0.006 285.885);--destructive:oklch(0.577 0.245 27.325);--border:oklch(0.92 0.004 286.32);--input:oklch(0.92 0.004 286.32);--ring:oklch(0.705 0.015 286.067);--sidebar:oklch(0.985 0 0);--sidebar-foreground:oklch(0.141 0.005 285.823);--sidebar-primary:oklch(0.546 0.245 262.881);--sidebar-primary-foreground:oklch(0.97 0.014 254.604);--sidebar-accent:oklch(0.967 0.001 286.375);--sidebar-accent-foreground:oklch(0.21 0.006 285.885);--sidebar-border:oklch(0.92 0.004 286.32);--sidebar-ring:oklch(0.705 0.015 286.067);--chart-1:oklch(0.879 0.169 91.605);--chart-2:oklch(0.769 0.188 70.08);--chart-3:oklch(0.666 0.179 58.318);--chart-4:oklch(0.555 0.163 48.998);--chart-5:oklch(0.473 0.137 46.201);--radius:0.875rem;--link:var(--primary)}
:root.dark{--background:oklch(0.141 0.005 285.823);--foreground:oklch(0.985 0 0);--card:oklch(0.21 0.006 285.885);--card-foreground:oklch(0.985 0 0);--popover:oklch(0.21 0.006 285.885);--popover-foreground:oklch(0.985 0 0);--primary:oklch(0.424 0.199 265.638);--primary-foreground:oklch(0.97 0.014 254.604);--secondary:oklch(0.274 0.006 286.033);--secondary-foreground:oklch(0.985 0 0);--muted:oklch(0.274 0.006 286.033);--muted-foreground:oklch(0.705 0.015 286.067);--accent:oklch(0.274 0.006 286.033);--accent-foreground:oklch(0.985 0 0);--destructive:oklch(0.704 0.191 22.216);--border:oklch(1 0 0 / 10%);--input:oklch(1 0 0 / 15%);--ring:oklch(0.552 0.016 285.938);--sidebar:oklch(0.21 0.006 285.885);--sidebar-foreground:oklch(0.985 0 0);--sidebar-primary:oklch(0.623 0.214 259.815);--sidebar-primary-foreground:oklch(0.97 0.014 254.604);--sidebar-accent:oklch(0.274 0.006 286.033);--sidebar-accent-foreground:oklch(0.985 0 0);--sidebar-border:oklch(1 0 0 / 10%);--sidebar-ring:oklch(0.552 0.016 285.938);--chart-1:oklch(0.879 0.169 91.605);--chart-2:oklch(0.769 0.188 70.08);--chart-3:oklch(0.666 0.179 58.318);--chart-4:oklch(0.555 0.163 48.998);--chart-5:oklch(0.473 0.137 46.201)}
:root:root [data-slot="dropdown-menu-content"],:root:root [data-slot="dropdown-menu-sub-content"],:root:root [data-slot="context-menu-content"],:root:root [data-slot="context-menu-sub-content"],:root:root [data-slot="menubar-content"],:root:root [data-slot="menubar-sub-content"],:root:root [data-slot="select-content"]{--background:oklch(0.141 0.005 285.823);--foreground:oklch(0.985 0 0);--card:oklch(0.21 0.006 285.885);--card-foreground:oklch(0.985 0 0);--popover:oklch(0.21 0.006 285.885);--popover-foreground:oklch(0.985 0 0);--primary:oklch(0.424 0.199 265.638);--primary-foreground:oklch(0.97 0.014 254.604);--secondary:oklch(0.274 0.006 286.033);--secondary-foreground:oklch(0.985 0 0);--muted:oklch(0.274 0.006 286.033);--muted-foreground:oklch(0.705 0.015 286.067);--accent:oklch(0.274 0.006 286.033);--accent-foreground:oklch(0.985 0 0);--destructive:oklch(0.704 0.191 22.216);--border:oklch(1 0 0 / 10%);--input:oklch(1 0 0 / 15%);--ring:oklch(0.552 0.016 285.938)}
:root.dark [data-slot="dropdown-menu-content"],:root.dark [data-slot="dropdown-menu-sub-content"],:root.dark [data-slot="context-menu-content"],:root.dark [data-slot="context-menu-sub-content"],:root.dark [data-slot="menubar-content"],:root.dark [data-slot="menubar-sub-content"],:root.dark [data-slot="select-content"]{--background:oklch(1 0 0);--foreground:oklch(0.141 0.005 285.823);--card:oklch(1 0 0);--card-foreground:oklch(0.141 0.005 285.823);--popover:oklch(1 0 0);--popover-foreground:oklch(0.141 0.005 285.823);--primary:oklch(0.488 0.243 264.376);--primary-foreground:oklch(0.97 0.014 254.604);--secondary:oklch(0.967 0.001 286.375);--secondary-foreground:oklch(0.21 0.006 285.885);--muted:oklch(0.967 0.001 286.375);--muted-foreground:oklch(0.552 0.016 285.938);--accent:oklch(0.967 0.001 286.375);--accent-foreground:oklch(0.21 0.006 285.885);--destructive:oklch(0.577 0.245 27.325);--border:oklch(0.92 0.004 286.32);--input:oklch(0.92 0.004 286.32);--ring:oklch(0.705 0.015 286.067)}
:root:root [data-slot="popover-content"]:has([data-slot="command-list"]){--background:oklch(0.141 0.005 285.823);--foreground:oklch(0.985 0 0);--card:oklch(0.21 0.006 285.885);--card-foreground:oklch(0.985 0 0);--popover:oklch(0.21 0.006 285.885);--popover-foreground:oklch(0.985 0 0);--primary:oklch(0.424 0.199 265.638);--primary-foreground:oklch(0.97 0.014 254.604);--secondary:oklch(0.274 0.006 286.033);--secondary-foreground:oklch(0.985 0 0);--muted:oklch(0.274 0.006 286.033);--muted-foreground:oklch(0.705 0.015 286.067);--accent:oklch(0.274 0.006 286.033);--accent-foreground:oklch(0.985 0 0);--destructive:oklch(0.704 0.191 22.216);--border:oklch(1 0 0 / 10%);--input:oklch(1 0 0 / 15%);--ring:oklch(0.552 0.016 285.938)}
:root.dark [data-slot="popover-content"]:has([data-slot="command-list"]){--background:oklch(1 0 0);--foreground:oklch(0.141 0.005 285.823);--card:oklch(1 0 0);--card-foreground:oklch(0.141 0.005 285.823);--popover:oklch(1 0 0);--popover-foreground:oklch(0.141 0.005 285.823);--primary:oklch(0.488 0.243 264.376);--primary-foreground:oklch(0.97 0.014 254.604);--secondary:oklch(0.967 0.001 286.375);--secondary-foreground:oklch(0.21 0.006 285.885);--muted:oklch(0.967 0.001 286.375);--muted-foreground:oklch(0.552 0.016 285.938);--accent:oklch(0.967 0.001 286.375);--accent-foreground:oklch(0.21 0.006 285.885);--destructive:oklch(0.577 0.245 27.325);--border:oklch(0.92 0.004 286.32);--input:oklch(0.92 0.004 286.32);--ring:oklch(0.705 0.015 286.067)}
:root:root [data-slot="dialog-content"]:has(> [data-slot="command"] [data-slot="command-list"]){--background:oklch(0.141 0.005 285.823);--foreground:oklch(0.985 0 0);--card:oklch(0.21 0.006 285.885);--card-foreground:oklch(0.985 0 0);--popover:oklch(0.21 0.006 285.885);--popover-foreground:oklch(0.985 0 0);--primary:oklch(0.424 0.199 265.638);--primary-foreground:oklch(0.97 0.014 254.604);--secondary:oklch(0.274 0.006 286.033);--secondary-foreground:oklch(0.985 0 0);--muted:oklch(0.274 0.006 286.033);--muted-foreground:oklch(0.705 0.015 286.067);--accent:oklch(0.274 0.006 286.033);--accent-foreground:oklch(0.985 0 0);--destructive:oklch(0.704 0.191 22.216);--border:oklch(1 0 0 / 10%);--input:oklch(1 0 0 / 15%);--ring:oklch(0.552 0.016 285.938)}
:root.dark [data-slot="dialog-content"]:has(> [data-slot="command"] [data-slot="command-list"]){--background:oklch(1 0 0);--foreground:oklch(0.141 0.005 285.823);--card:oklch(1 0 0);--card-foreground:oklch(0.141 0.005 285.823);--popover:oklch(1 0 0);--popover-foreground:oklch(0.141 0.005 285.823);--primary:oklch(0.488 0.243 264.376);--primary-foreground:oklch(0.97 0.014 254.604);--secondary:oklch(0.967 0.001 286.375);--secondary-foreground:oklch(0.21 0.006 285.885);--muted:oklch(0.967 0.001 286.375);--muted-foreground:oklch(0.552 0.016 285.938);--accent:oklch(0.967 0.001 286.375);--accent-foreground:oklch(0.21 0.006 285.885);--destructive:oklch(0.577 0.245 27.325);--border:oklch(0.92 0.004 286.32);--input:oklch(0.92 0.004 286.32);--ring:oklch(0.705 0.015 286.067)}
[data-slot="dropdown-menu-content"]{position:relative;background-color:color-mix(in oklch,var(--popover) 80%,transparent);animation:none}
[data-slot="dropdown-menu-content"]::before{content:"";position:absolute;inset:0;z-index:-1;border-radius:inherit;backdrop-filter:blur(12px);pointer-events:none}
[data-slot="dropdown-menu-sub-content"]{position:relative;background-color:color-mix(in oklch,var(--popover) 80%,transparent);animation:none}
[data-slot="dropdown-menu-sub-content"]::before{content:"";position:absolute;inset:0;z-index:-1;border-radius:inherit;backdrop-filter:blur(12px);pointer-events:none}
[data-slot="context-menu-content"]{position:relative;background-color:color-mix(in oklch,var(--popover) 80%,transparent);animation:none}
[data-slot="context-menu-content"]::before{content:"";position:absolute;inset:0;z-index:-1;border-radius:inherit;backdrop-filter:blur(12px);pointer-events:none}
[data-slot="context-menu-sub-content"]{position:relative;background-color:color-mix(in oklch,var(--popover) 80%,transparent);animation:none}
[data-slot="context-menu-sub-content"]::before{content:"";position:absolute;inset:0;z-index:-1;border-radius:inherit;backdrop-filter:blur(12px);pointer-events:none}
[data-slot="menubar-content"]{position:relative;background-color:color-mix(in oklch,var(--popover) 80%,transparent);animation:none}
[data-slot="menubar-content"]::before{content:"";position:absolute;inset:0;z-index:-1;border-radius:inherit;backdrop-filter:blur(12px);pointer-events:none}
[data-slot="menubar-sub-content"]{position:relative;background-color:color-mix(in oklch,var(--popover) 80%,transparent);animation:none}
[data-slot="menubar-sub-content"]::before{content:"";position:absolute;inset:0;z-index:-1;border-radius:inherit;backdrop-filter:blur(12px);pointer-events:none}
[data-slot="select-content"]{position:relative;background-color:color-mix(in oklch,var(--popover) 80%,transparent);animation:none}
[data-slot="select-content"]::before{content:"";position:absolute;inset:0;z-index:-1;border-radius:inherit;backdrop-filter:blur(12px);pointer-events:none}
[data-slot="popover-content"]:has([data-slot="command-list"]){position:relative;background-color:color-mix(in oklch,var(--popover) 80%,transparent);animation:none}
[data-slot="popover-content"]:has([data-slot="command-list"])::before{content:"";position:absolute;inset:0;z-index:-1;border-radius:inherit;backdrop-filter:blur(12px);pointer-events:none}
[data-slot="dialog-content"]:has(> [data-slot="command"] [data-slot="command-list"]){background-color:color-mix(in oklch,var(--popover) 80%,transparent);animation:none}
[data-slot="dialog-content"]:has(> [data-slot="command"] [data-slot="command-list"])::before{content:"";position:absolute;inset:0;z-index:-1;border-radius:inherit;backdrop-filter:blur(12px);pointer-events:none}
[data-slot="popover-content"]:has([data-slot="command-list"]) [data-slot="command"]{background-color:transparent}
[data-slot="dialog-content"]:has(> [data-slot="command"] [data-slot="command-list"]) [data-slot="command"]{background-color:transparent}
:root:root [data-slot="dropdown-menu-content"],:root.dark [data-slot="dropdown-menu-content"]{--accent:var(--primary);--accent-foreground:var(--primary-foreground)}
:root:root [data-slot="dropdown-menu-sub-content"],:root.dark [data-slot="dropdown-menu-sub-content"]{--accent:var(--primary);--accent-foreground:var(--primary-foreground)}
:root:root [data-slot="context-menu-content"],:root.dark [data-slot="context-menu-content"]{--accent:var(--primary);--accent-foreground:var(--primary-foreground)}
:root:root [data-slot="context-menu-sub-content"],:root.dark [data-slot="context-menu-sub-content"]{--accent:var(--primary);--accent-foreground:var(--primary-foreground)}
:root:root [data-slot="menubar-content"],:root.dark [data-slot="menubar-content"]{--accent:var(--primary);--accent-foreground:var(--primary-foreground)}
:root:root [data-slot="menubar-sub-content"],:root.dark [data-slot="menubar-sub-content"]{--accent:var(--primary);--accent-foreground:var(--primary-foreground)}
:root:root [data-slot="select-content"],:root.dark [data-slot="select-content"]{--accent:var(--primary);--accent-foreground:var(--primary-foreground)}
:root:root [data-slot="popover-content"]:has([data-slot="command-list"]),:root.dark [data-slot="popover-content"]:has([data-slot="command-list"]){--accent:var(--primary);--accent-foreground:var(--primary-foreground)}
:root:root [data-slot="dialog-content"]:has(> [data-slot="command"] [data-slot="command-list"]),:root.dark [data-slot="dialog-content"]:has(> [data-slot="command"] [data-slot="command-list"]){--accent:var(--primary);--accent-foreground:var(--primary-foreground)}"
`);
  });

  describe("font", () => {
    it("emits the body rule for a chosen font", () => {
      expect(themeConfigToCss({ ...DEFAULT_THEME_CONFIG, font: "inter" })).toBe(
        ':root:root body{--font-sans:var(--font-inter,"Inter"),ui-sans-serif,system-ui,sans-serif;font-family:var(--font-sans)}',
      );
    });

    it("ends in the category's fallback", () => {
      expect(
        themeConfigToCss({ ...DEFAULT_THEME_CONFIG, font: "lora" }),
      ).toContain(
        'var(--font-lora,"Lora"),ui-serif,Georgia,Cambria,"Times New Roman",Times,serif;',
      );
      expect(
        themeConfigToCss({ ...DEFAULT_THEME_CONFIG, font: "jetbrains-mono" }),
      ).toContain(
        'var(--font-jetbrains-mono,"JetBrains Mono"),ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;',
      );
    });

    it("puts the one body rule after the colour blocks", () => {
      const colours = themeConfigToCss({
        ...DEFAULT_THEME_CONFIG,
        theme: "blue",
      });
      const css = themeConfigToCss({
        ...DEFAULT_THEME_CONFIG,
        theme: "blue",
        font: "inter",
      });

      expect(colours).not.toBe("");
      expect(css.startsWith(colours)).toBe(true);
      expect(css.match(/ body\{/g)).toHaveLength(1);
      expect(css.endsWith("font-family:var(--font-sans)}")).toBe(true);
    });
  });
});

describe("themeConfigToCss: card style", () => {
  it("writes each shadow but small as a literal --card-shadow, in the light block only", () => {
    expect(CARD_SHADOWS.map(({ name }) => name)).toEqual([
      "none",
      "small",
      "medium",
      "large",
    ]);
    for (const { name, value } of CARD_SHADOWS) {
      const css = themeConfigToCss(
        parseThemeConfig({ ...DEFAULT_THEME_CONFIG, cardShadow: name }),
      );
      // The light block (`:root:root`) holds it in both modes; the dark one does not override it.
      expect(css).toBe(value ? `:root:root{--card-shadow:${value}}` : "");
      expect(css).not.toContain("var(--shadow");
    }
  });

  it("sets the border width to 0px for an off border", () => {
    expect(
      themeConfigToCss(
        parseThemeConfig({ ...DEFAULT_THEME_CONFIG, cardBorder: "off" }),
      ),
    ).toBe(":root:root{--card-border-width:0px}");
  });

  it("adds the card tokens after a palette's colours in the light block", () => {
    const css = themeConfigToCss(
      parseThemeConfig({
        ...DEFAULT_THEME_CONFIG,
        theme: "blue",
        cardShadow: "none",
        cardBorder: "off",
      }),
    );
    const light = css.slice(0, css.indexOf("}") + 1);
    expect(light).toContain("--primary:");
    expect(light).toContain("--card-shadow:0 0 #0000;--card-border-width:0px");
    const dark = css.slice(light.length);
    expect(dark).toContain("--primary:");
    expect(dark).not.toContain("--card-shadow");
    expect(dark).not.toContain("--card-border-width");
  });
});
