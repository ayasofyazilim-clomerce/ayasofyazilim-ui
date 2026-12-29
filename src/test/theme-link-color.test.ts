import {
  contrastRatio,
  cssColorToHex,
  customBaseVars,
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
    // `muted`: lighter than the dark page and card in every base colour.
    dark: palette(base).dark.muted!,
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
      contrastRatio(link(css, DARK)!, neutral.dark.muted!),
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
      for (const surface of ["popover", "muted"] as const) {
        expect(
          contrastRatio(want.dark, palette("neutral").dark[surface]!),
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});

/** `top` at `alpha` over `bottom`, mixed in sRGB as the browser composites it. */
function over(top: string, bottom: string, alpha: number): string {
  const channels = (colour: string) => {
    const hex = cssColorToHex(colour)!;
    return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  };
  const under = channels(bottom);
  return `#${channels(top)
    .map((value, i) =>
      Math.round(value * alpha + under[i]! * (1 - alpha))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

describe("themeConfigToCss: a dark linkColor on table rows and other surfaces", () => {
  const CUSTOM_BASE = "#172554";
  const bases: [string, Partial<ThemeConfig>, Record<string, string>][] = [
    ...THEME_PALETTES.filter((candidate) => candidate.dark.background).map(
      ({ name, dark }): [string, Partial<ThemeConfig>, Record<string, string>] => [
        name,
        {
          baseColor: name as ThemeConfig["baseColor"],
          theme: name as ThemeConfig["theme"],
        },
        dark as Record<string, string>,
      ],
    ),
    [
      "custom",
      { baseColor: "custom", customBaseColor: CUSTOM_BASE },
      customBaseVars(CUSTOM_BASE).dark as Record<string, string>,
    ],
  ];

  it("covers the seven named bases and a custom one", () => {
    expect(bases).toHaveLength(8);
  });

  it.each(bases)("reaches 4.5:1 with the %s base", (_name, config, dark) => {
    const surfaces = {
      background: dark.background!,
      card: dark.card!,
      popover: dark.popover!,
      muted: dark.muted!,
      accent: dark.accent!,
      sidebar: dark.sidebar!,
      "sidebar-accent": dark["sidebar-accent"]!,
      // A table row's `hover:bg-muted/50`; a selected one is `muted` itself.
      "hovered row on the page": over(dark.muted!, dark.background!, 0.5),
      "hovered row on a card": over(dark.muted!, dark.card!, 0.5),
    };
    for (const linkColor of [BRAND, "#155dfc", "#eab308", "#14213d"]) {
      const css = themeConfigToCss(withConfig({ ...config, linkColor }));
      const value = link(css, DARK)!;
      for (const [surface, colour] of Object.entries(surfaces)) {
        expect([linkColor, surface, contrastRatio(value, colour) >= 4.5]).toEqual(
          [linkColor, surface, true],
        );
      }
    }
  });

  it("leaves a custom theme's own dark link on the page and the card", () => {
    const { background, card } = palette("neutral").dark;
    const css = themeConfigToCss(
      withConfig({ theme: "custom", customColor: "#155dfc" }),
    );
    const want = customColorVars("#155dfc", {
      light: palette("neutral").light.background!,
      dark: card!,
    });
    expect(contrastRatio(card!, "#000000")).toBeGreaterThan(
      contrastRatio(background!, "#000000"),
    );
    expect(link(css, DARK)).toBe(want.dark.link);
  });
});
