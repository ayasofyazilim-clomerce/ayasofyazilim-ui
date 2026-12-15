import {
  formatHex,
  modeOklch,
  modeRgb,
  parse,
  useMode as registerColorMode,
} from "culori/fn";
import {
  chromeVars,
  contrastRatio,
  cssColorToHex,
  customBaseVars,
  customChartVars,
  customColorVars,
  normalizeHexColor,
} from "../lib/theme-custom-color";
import { BASE_COLORS, type BaseColorName } from "../lib/theme";
import { THEME_PALETTES } from "../lib/theme-palettes";

const toOklch = registerColorMode(modeOklch);
const toRgb = registerColorMode(modeRgb);

const COLOURS = [
  "#14213d",
  "#ffc300",
  "#ff0000",
  "#808080",
  "#ffffff",
  "#000000",
];
const BASES = THEME_PALETTES.filter((p) =>
  BASE_COLORS.includes(p.name as BaseColorName),
);
const HEX = /^#[0-9a-f]{6}$/;
/** A token that must exist (CssVars indexes may be undefined under strict settings). */
function token(vars: Readonly<Record<string, string>>, key: string): string {
  const value = vars[key];
  if (value === undefined) throw new Error(`missing token ${key}`);
  return value;
}

const NEUTRAL = { light: "oklch(1 0 0)", dark: "oklch(0.145 0 0)" };

function palette(name: string) {
  const found = THEME_PALETTES.find((candidate) => candidate.name === name);
  if (!found) throw new Error(`missing palette ${name}`);
  return found;
}

describe("theme-custom-color", () => {
  it("normalises a hex colour or gives null", () => {
    expect(normalizeHexColor("#14213D")).toBe("#14213d");
    expect(normalizeHexColor("#abc")).toBe("#aabbcc");
    expect(normalizeHexColor(" #ffc300 ")).toBe("#ffc300");
    for (const bad of [
      "14213d",
      "#14213d80",
      "#12",
      "",
      0x14213d,
      undefined,
      null,
    ]) {
      expect(normalizeHexColor(bad)).toBeNull();
    }
  });

  it("customColorVars and customChartVars take #rgb like #rrggbb", () => {
    expect(customColorVars("#ABC", NEUTRAL)).toEqual(
      customColorVars("#aabbcc", NEUTRAL),
    );
    expect(customChartVars("#ABC")).toEqual(customChartVars("#aabbcc"));
  });

  it("customColorVars and customChartVars throw an Error for a non-hex colour", () => {
    for (const bad of ["red", "garbage", "#12"]) {
      expect(() => customColorVars(bad, NEUTRAL)).toThrow(Error);
      expect(() => customColorVars(bad, NEUTRAL)).toThrow(/#rrggbb/);
      expect(() => customChartVars(bad)).toThrow(Error);
      expect(() => customChartVars(bad)).toThrow(/#rrggbb/);
    }
  });

  it("turns any CSS colour into hex", () => {
    expect(cssColorToHex("oklch(1 0 0)")).toBe("#ffffff");
    expect(cssColorToHex("oklch(0.145 0 0)")).toBe("#0a0a0a");
    expect(cssColorToHex("#ABC")).toBe("#aabbcc");
    expect(cssColorToHex("not a colour")).toBeNull();
  });

  it("measures WCAG contrast", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBe(21);
    expect(contrastRatio("oklch(1 0 0)", "#000000")).toBeCloseTo(21, 5);
  });

  it("keeps every token readable for every colour on every base colour", () => {
    for (const colour of COLOURS) {
      for (const base of BASES) {
        const backgrounds = {
          light: token(base.light, "background"),
          dark: token(base.dark, "background"),
        };
        const vars = customColorVars(colour, backgrounds);
        expect(vars.light.primary).toBe(colour);
        for (const mode of ["light", "dark"] as const) {
          const v = vars[mode];
          for (const value of Object.values(v)) expect(value).toMatch(HEX);
          expect(v["sidebar-primary"]).toBe(v.primary);
          expect(v["sidebar-primary-foreground"]).toBe(v["primary-foreground"]);
          expect(
            contrastRatio(token(v, "primary-foreground"), token(v, "primary")),
          ).toBeGreaterThanOrEqual(4.5);
          expect(
            contrastRatio(token(v, "link"), backgrounds[mode]),
          ).toBeGreaterThanOrEqual(4.5);
        }
        expect(
          contrastRatio(token(vars.dark, "primary"), backgrounds.dark),
        ).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it("adjusts only where the exact colour can't be read", () => {
    const navy = customColorVars("#14213d", NEUTRAL);
    expect(navy.light).toMatchObject({
      primary: "#14213d",
      "primary-foreground": "#fafafa",
      link: "#14213d",
    });
    expect(navy.dark).toMatchObject({ primary: "#4d5e7e", link: "#68799a" });
    const yellow = customColorVars("#ffc300", NEUTRAL);
    expect(yellow.light).toMatchObject({
      primary: "#ffc300",
      "primary-foreground": "#0a0a0a",
      link: "#9a6f00",
    });
    expect(yellow.dark).toMatchObject({ primary: "#ffc300", link: "#ffc300" });
  });

  it("uses the exact colour everywhere when asked", () => {
    for (const colour of COLOURS) {
      const vars = customColorVars(colour, NEUTRAL, { exact: true });
      for (const mode of ["light", "dark"] as const) {
        const v = vars[mode];
        expect(v.primary).toBe(colour);
        expect(v["sidebar-primary"]).toBe(colour);
        expect(v.link).toBe(colour);
        expect(
          contrastRatio(token(v, "primary-foreground"), token(v, "primary")),
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("makes five chart shades from the colour, darker each step", () => {
    const navy = customChartVars("#14213d");
    expect(Object.keys(navy)).toEqual([
      "chart-1",
      "chart-2",
      "chart-3",
      "chart-4",
      "chart-5",
    ]);
    const lightness: number[] = Object.values(navy).map((v) => {
      expect(v).toMatch(HEX);
      return toOklch(parse(v)!)!.l ?? 0;
    });
    for (let i = 1; i < lightness.length; i++) {
      expect(lightness[i] ?? 0).toBeLessThan(lightness[i - 1] ?? 0);
    }
    for (const v of Object.values(customChartVars("#808080"))) {
      const { r, g, b } = toRgb(parse(v)!)!;
      expect(r).toBeCloseTo(g, 5);
      expect(g).toBeCloseTo(b, 5);
    }
  });

  describe("customBaseVars", () => {
    const PICKS = [
      "#172554",
      "#1e40af",
      "#ffc300",
      "#ffff00",
      "#0000ff",
      "#ff0000",
      "#808080",
      "#ffffff",
      "#000000",
    ];
    const neutral = palette("neutral");
    const surfaces: Record<string, string[]> = {
      foreground: [
        "background",
        "card",
        "popover",
        "muted",
        "secondary",
        "accent",
      ],
      "muted-foreground": [
        "background",
        "card",
        "popover",
        "muted",
        "secondary",
        "accent",
        "sidebar",
        "sidebar-accent",
      ],
      "card-foreground": ["card"],
      "popover-foreground": ["popover"],
      "primary-foreground": ["primary"],
      "secondary-foreground": ["secondary"],
      "accent-foreground": ["accent"],
      "sidebar-foreground": ["sidebar", "sidebar-accent"],
      "sidebar-primary-foreground": ["sidebar-primary"],
      "sidebar-accent-foreground": ["sidebar-accent"],
    };

    it("sets every colour token neutral sets, and no chart colours or radius", () => {
      const expected = (mode: "light" | "dark") =>
        Object.keys(neutral[mode])
          .filter((name) => name !== "radius" && !name.startsWith("chart-"))
          .sort();
      for (const pick of PICKS) {
        const vars = customBaseVars(pick);
        expect(Object.keys(vars.light).sort()).toEqual(expected("light"));
        expect(Object.keys(vars.dark).sort()).toEqual(expected("dark"));
      }
    });

    it("keeps neutral's coloured and see-through tokens as they are", () => {
      const vars = customBaseVars("#172554");
      for (const mode of ["light", "dark"] as const) {
        expect(vars[mode].destructive).toBe(
          token(neutral[mode], "destructive"),
        );
      }
      expect(vars.dark["sidebar-primary"]).toBe(
        token(neutral.dark, "sidebar-primary"),
      );
      expect(vars.dark.border).toBe("oklch(1 0 0 / 10%)");
      expect(vars.dark.input).toBe("oklch(1 0 0 / 15%)");
    });

    it.each(PICKS)(
      "keeps every text token at 4.5:1 on its surfaces for %s",
      (pick) => {
        const vars = customBaseVars(pick);
        for (const mode of ["light", "dark"] as const) {
          for (const [text, on] of Object.entries(surfaces)) {
            for (const surface of on) {
              expect(
                contrastRatio(
                  token(vars[mode], text),
                  token(vars[mode], surface),
                ),
              ).toBeGreaterThanOrEqual(4.5);
            }
          }
        }
      },
    );

    it("tints with the pick's hue, most at mid lightness, and keeps the page white", () => {
      const vars = customBaseVars("#172554");
      const hue = toOklch("#172554")!.h ?? 0;
      const lch = (value: string) => toOklch(parse(value)!)!;
      expect(vars.light.background).toBe("#ffffff");
      for (const name of ["muted-foreground", "border", "ring", "muted"]) {
        const { c, h } = lch(token(vars.light, name));
        expect(c).toBeGreaterThan(0.004);
        // A pale tint's hue moves a few degrees when it is rounded to a hex, so measure how far it sits off the pick's
        // hue line instead: under 0.003 in OKLab, about one 8-bit step (a 10° error at chroma 0.05 is 0.009).
        const off = c * Math.abs(Math.sin((((h ?? 0) - hue) * Math.PI) / 180));
        expect(off).toBeLessThan(0.003);
      }
      const { c: mid } = lch(token(vars.light, "muted-foreground"));
      const { c: pale } = lch(token(vars.light, "muted"));
      expect(mid).toBeGreaterThan(pale);
      expect(mid).toBeLessThanOrEqual(0.051);
      // The dark page is tinted too.
      expect(lch(token(vars.dark, "background")).c).toBeGreaterThan(0.01);
    });

    it("uses only the pick's hue and chroma: a navy and a pale blue of the same hue match", () => {
      const navy = toOklch("#172554")!;
      const pale = formatHex({ mode: "oklch", l: 0.8, c: navy.c, h: navy.h });
      expect(customBaseVars(pale)).toEqual(customBaseVars("#172554"));
    });

    it("gives neutral's grays for a grey, white or black pick", () => {
      for (const pick of ["#808080", "#ffffff", "#000000"]) {
        const vars = customBaseVars(pick);
        for (const mode of ["light", "dark"] as const) {
          for (const [name, value] of Object.entries(vars[mode])) {
            if (!HEX.test(value)) continue;
            const { r, g, b } = toRgb(parse(value)!)!;
            expect(r).toBeCloseTo(g, 2);
            expect(g).toBeCloseTo(b, 2);
            if (name === "muted-foreground") continue; // shaded past neutral's own 4.34:1
            expect(value).toBe(cssColorToHex(token(neutral[mode], name)));
          }
        }
      }
    });

    it("takes #rgb like #rrggbb and throws on anything else", () => {
      expect(customBaseVars("#ABC")).toEqual(customBaseVars("#aabbcc"));
      expect(() => customBaseVars("navy")).toThrow(/customBaseVars/);
    });
  });

  describe("chromeVars", () => {
    const NAVY = "#172554";
    const GOLD = "#eab308";

    it("fills with the colour, white-ish text, and a darker rail it reads on", () => {
      const vars = chromeVars(NAVY);
      expect(vars.chrome).toBe(NAVY);
      expect(
        contrastRatio(token(vars, "chrome-foreground"), NAVY),
      ).toBeGreaterThanOrEqual(4.5);
      const rail = toOklch(token(vars, "chrome-rail"))!;
      const fill = toOklch(NAVY)!;
      expect(rail.l).toBeCloseTo(fill.l * 0.75, 2);
      expect(Math.abs((rail.h ?? 0) - (fill.h ?? 0))).toBeLessThan(3);
      expect(
        contrastRatio(token(vars, "chrome-foreground"), token(vars, "chrome-rail")),
      ).toBeGreaterThan(contrastRatio(token(vars, "chrome-foreground"), NAVY));
      expect("chrome-highlight" in vars).toBe(false);
    });

    it("leaves the rail out for a light fill, where dark text would read worse on it", () => {
      const vars = chromeVars("#ffc300");
      expect(
        contrastRatio(token(vars, "chrome-foreground"), "#ffc300"),
      ).toBeGreaterThanOrEqual(4.5);
      expect("chrome-rail" in vars).toBe(false);
    });

    it("writes the highlight's text in the fill when it reads, else near-white or near-black", () => {
      const gold = chromeVars(NAVY, "#EAB308");
      expect(gold["chrome-highlight"]).toBe(GOLD);
      expect(gold["chrome-highlight-foreground"]).toBe(NAVY);
      expect(contrastRatio(NAVY, GOLD)).toBeGreaterThanOrEqual(4.5);

      const dark = chromeVars(NAVY, "#123456");
      expect(
        contrastRatio(token(dark, "chrome-highlight-foreground"), "#123456"),
      ).toBeGreaterThanOrEqual(4.5);
      expect(dark["chrome-highlight-foreground"]).not.toBe(NAVY);
    });

    it("takes any CSS colour as the fill, ignores a bad highlight and throws on a bad fill", () => {
      expect(chromeVars("oklch(0.205 0 0)").chrome).toBe(
        cssColorToHex("oklch(0.205 0 0)"),
      );
      expect("chrome-highlight" in chromeVars(NAVY, "gold")).toBe(false);
      expect(() => chromeVars("not a colour")).toThrow(/chromeVars/);
    });
  });
});
