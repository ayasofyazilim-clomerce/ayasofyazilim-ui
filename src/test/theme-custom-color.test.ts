import { modeOklch, modeRgb, parse, useMode as registerColorMode } from "culori/fn";
import {
  contrastRatio,
  cssColorToHex,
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
});
