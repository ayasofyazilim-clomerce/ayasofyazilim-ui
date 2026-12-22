import {
  contrastRatio,
  customColorVars,
} from "../lib/theme-custom-color";
import {
  DEFAULT_THEME_CONFIG,
  type ThemeConfig,
  parseThemeConfig,
  themeConfigToCss,
} from "../lib/theme";
import { THEME_PALETTES } from "../lib/theme-palettes";

const LIGHT = ":root:root";
const DARK = ":root.dark";
const BRAND = "#1d4ed8";

const withConfig = (overrides: Partial<ThemeConfig>): ThemeConfig => ({
  ...DEFAULT_THEME_CONFIG,
  ...overrides,
});

const palette = (name: string) =>
  THEME_PALETTES.find((candidate) => candidate.name === name)!;

/** The last value of `--link` in the rule whose selector list starts with `selector`, as the cascade reads it. */
function link(css: string, selector: string): string | undefined {
  const line = css
    .split("\n")
    .find((rule) => rule.startsWith(`${selector}{`) || rule.startsWith(`${selector},`));
  const found = [...(line ?? "").matchAll(/[{;]--link:([^;}]+)/g)];
  expect(found.length).toBeLessThanOrEqual(1);
  return found[0]?.[1];
}

const expected = (base: string, colour: string) => {
  const vars = customColorVars(colour, {
    light: palette(base).light.background!,
    // The card: the lighter dark surface in every base colour.
    dark: palette(base).dark.card!,
  });
  return { light: vars.light.link!, dark: vars.dark.link! };
};

describe("parseThemeConfig: linkColor", () => {
  it("normalises it", () => {
    expect(parseThemeConfig({ linkColor: " #AbC " }).linkColor).toBe("#aabbcc");
    expect(parseThemeConfig('{"linkColor":"#1D4ED8"}').linkColor).toBe(BRAND);
  });

  it("drops an invalid one", () => {
    for (const linkColor of ["blue", "#12", 5, null, "#1d4ed8;}body{x:y"]) {
      expect("linkColor" in parseThemeConfig({ linkColor })).toBe(false);
    }
  });
});

describe("themeConfigToCss: linkColor", () => {
  const configs: [string, Partial<ThemeConfig>][] = [
    ["the default config", {}],
    ["a named base", { baseColor: "zinc", theme: "zinc" }],
    ["an accent theme", { theme: "rose" }],
    ["a custom theme", { theme: "custom", customColor: "#14213d" }],
    [
      "a custom theme with the exact colour",
      { theme: "custom", customColor: "#14213d", exactColor: true },
    ],
    ["the filled chrome", { theme: "teal", chromeColor: "primary" }],
  ];

  it.each(configs)("drives --link in both modes for %s", (_name, config) => {
    const css = themeConfigToCss(withConfig({ ...config, linkColor: BRAND }));
    const want = expected(config.baseColor ?? "neutral", BRAND);
    expect(link(css, LIGHT)).toBe(want.light);
    expect(link(css, DARK)).toBe(want.dark);
  });

  it.each(configs)(
    "changes nothing but --link for %s",
    (_name, config) => {
      const without = themeConfigToCss(withConfig(config));
      const css = themeConfigToCss(withConfig({ ...config, linkColor: BRAND }));
      const strip = (text: string) =>
        text
          .replace(/;?--link:[^;}]+/g, "")
          .replace(/\{;/g, "{")
          .split("\n")
          .filter((rule) => !/^:root(:root|\.dark)\{\}$/.test(rule))
          .join("\n");
      expect(strip(css)).toBe(strip(without));
    },
  );

  it.each(configs)("an invalid one leaves %s as it was", (_name, config) => {
    expect(
      themeConfigToCss(withConfig({ ...config, linkColor: "nope" })),
    ).toBe(themeConfigToCss(withConfig(config)));
  });

  it("is shaded to 4.5:1 even with exactColor, which is about the primary", () => {
    const css = themeConfigToCss(
      withConfig({
        theme: "custom",
        customColor: "#eab308",
        exactColor: true,
        linkColor: "#eab308",
      }),
    );
    const neutral = palette("neutral");
    expect(
      contrastRatio(link(css, LIGHT)!, neutral.light.background!),
    ).toBeGreaterThanOrEqual(4.5);
    expect(
      contrastRatio(link(css, DARK)!, neutral.dark.card!),
    ).toBeGreaterThanOrEqual(4.5);
  });

  it("gives an inverted menu the link of the surface it is on", () => {
    for (const theme of ["neutral", "rose"] as const) {
      const css = themeConfigToCss(
        withConfig({ theme, linkColor: BRAND, menuColor: "inverted" }),
      );
      const want = expected("neutral", BRAND);
      const menu = '[data-slot="dropdown-menu-content"]';
      expect(link(css, `${LIGHT} ${menu}`)).toBe(want.dark);
      expect(link(css, `${DARK} ${menu}`)).toBe(want.light);
      expect(
        contrastRatio(want.dark, palette("neutral").dark.popover!),
      ).toBeGreaterThanOrEqual(4.5);
    }
  });
});
