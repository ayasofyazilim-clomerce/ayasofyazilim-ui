/**
 * Turns one hex colour into the theme tokens it drives: as the primary (primary, its foreground, the sidebar pair, the
 * link colour and five chart shades), or as the base colour (the grays of every surface, its text, border and the
 * sidebar), keeping each readable on the backgrounds it sits on. Pure: no React, no DOM, safe on the server.
 */

import {
  formatHex,
  modeLrgb,
  modeOklch,
  modeRgb,
  parse,
  toGamut,
  useMode as registerColorMode,
  wcagContrast,
} from "culori/fn";
import { THEME_PALETTES, type CssVars } from "./theme-palettes";

registerColorMode(modeRgb);
registerColorMode(modeLrgb);
const toOklch = registerColorMode(modeOklch);
const fitToRgb = toGamut("rgb", "oklch");

const HEX_COLOR = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** Chart lightness steps (shadcn's blue ramp) for chart-1 … chart-5. */
const CHART_LIGHTNESS = [0.809, 0.623, 0.546, 0.488, 0.424];

/**
 * The base tint's chroma at mid lightness (0.5); it falls to 0 towards white and black. A pick with less chroma tints
 * less. 0.05 is about Tailwind's slate.
 */
const BASE_TINT_CHROMA = 0.05;

/** Each text token of a base palette and the surfaces it must reach 4.5:1 on, in both modes. */
const BASE_TEXT_PAIRS: readonly (readonly [string, readonly string[]])[] = [
  [
    "foreground",
    ["background", "card", "popover", "muted", "secondary", "accent"],
  ],
  ["card-foreground", ["card"]],
  ["popover-foreground", ["popover"]],
  [
    "muted-foreground",
    [
      "background",
      "card",
      "popover",
      "muted",
      "secondary",
      "accent",
      "sidebar",
      "sidebar-accent",
    ],
  ],
  ["primary-foreground", ["primary"]],
  ["secondary-foreground", ["secondary"]],
  ["accent-foreground", ["accent"]],
  ["sidebar-foreground", ["sidebar", "sidebar-accent"]],
  ["sidebar-primary-foreground", ["sidebar-primary"]],
  ["sidebar-accent-foreground", ["sidebar-accent"]],
];

const NEAR_WHITE = "#fafafa";
const NEAR_BLACK = "#0a0a0a";

/**
 * The surface each mode's primary and link are measured against. `themeConfigToCss` passes the base colour's light
 * `--background` and the lighter of its dark `--background` and `--card`; for `linkColor`, the dark one is the lightest
 * of those and `--muted`.
 */
export interface CustomColorBackgrounds {
  light: string;
  dark: string;
}

export interface CustomColorOptions {
  /** Use the colour as given for primary, sidebar-primary and link in both modes. */
  exact?: boolean;
}

/** A `#rgb` or `#rrggbb` string as lower-case `#rrggbb`; anything else is `null`. */
export function normalizeHexColor(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!HEX_COLOR.test(text)) return null;
  const digits = text.slice(1).toLowerCase();
  return digits.length === 3
    ? `#${digits[0]}${digits[0]}${digits[1]}${digits[1]}${digits[2]}${digits[2]}`
    : `#${digits}`;
}

/** Any CSS colour as `#rrggbb`, pulled into the sRGB gamut; `null` when it does not parse. */
export function cssColorToHex(value: string): string | null {
  const parsed = parse(value);
  if (!parsed) return null;
  return formatHex(fitToRgb(parsed));
}

/** WCAG 2 contrast ratio between two CSS colours. */
export function contrastRatio(a: string, b: string): number {
  return wcagContrast(a, b);
}

/** Near-white or near-black, whichever reads better on `background`; pure white or black if neither reaches 4.5:1. */
function readableForeground(background: string): string {
  const soft =
    contrastRatio(NEAR_WHITE, background) >=
    contrastRatio(NEAR_BLACK, background)
      ? NEAR_WHITE
      : NEAR_BLACK;
  if (contrastRatio(soft, background) >= 4.5) return soft;
  return contrastRatio("#ffffff", background) >=
    contrastRatio("#000000", background)
    ? "#ffffff"
    : "#000000";
}

/**
 * `hex` itself when it already reaches `min` against `background`, otherwise the nearest lightness in `direction` with
 * the same hue and chroma that does. The rounded hex is what is checked, so the result always meets `min`.
 */
function shade(
  hex: string,
  background: string,
  min: number,
  direction: "lighter" | "darker",
): string {
  if (contrastRatio(hex, background) >= min) return hex;
  const { l, c, h } = toOklch(hex)!;
  const at = (lightness: number) =>
    formatHex(fitToRgb({ mode: "oklch", l: lightness, c, h: h ?? 0 }));
  let lo = l;
  let hi = direction === "lighter" ? 1 : 0;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (contrastRatio(at(mid), background) >= min) hi = mid;
    else lo = mid;
  }
  return at(hi);
}

function modeVars(primary: string, link: string): CssVars {
  const foreground = readableForeground(primary);
  return {
    primary,
    "primary-foreground": foreground,
    "sidebar-primary": primary,
    "sidebar-primary-foreground": foreground,
    link,
  };
}

function requireHex(hex: string, fn: string): string {
  const normalized = normalizeHexColor(hex);
  if (!normalized) {
    throw new Error(
      `${fn}: expected a hex colour as "#rrggbb" (or "#rgb"), got ${JSON.stringify(hex)}`,
    );
  }
  return normalized;
}

/**
 * Per mode: primary, primary-foreground, sidebar-primary, sidebar-primary-foreground, link. `hex` is `#rrggbb` or
 * `#rgb`; anything else throws an `Error`.
 */
export function customColorVars(
  hex: string,
  backgrounds: CustomColorBackgrounds,
  options: CustomColorOptions = {},
): { light: CssVars; dark: CssVars } {
  const color = requireHex(hex, "customColorVars");
  if (options.exact) {
    return { light: modeVars(color, color), dark: modeVars(color, color) };
  }
  return {
    light: modeVars(color, shade(color, backgrounds.light, 4.5, "darker")),
    dark: modeVars(
      shade(color, backgrounds.dark, 3, "lighter"),
      shade(color, backgrounds.dark, 4.5, "lighter"),
    ),
  };
}

/** chart-1 … chart-5, the same for both modes. `hex` is `#rrggbb` or `#rgb`; anything else throws an `Error`. */
export function customChartVars(hex: string): CssVars {
  const { c, h } = toOklch(requireHex(hex, "customChartVars"))!;
  const vars: Record<string, string> = {};
  CHART_LIGHTNESS.forEach((l, i) => {
    vars[`chart-${i + 1}`] = formatHex(
      fitToRgb({ mode: "oklch", l, c, h: h ?? 0 }),
    );
  });
  return vars;
}

/** Neutral's colours for one mode: the lightness every token of a custom base takes. */
function neutralVars(mode: "light" | "dark"): CssVars {
  const neutral = THEME_PALETTES.find((palette) => palette.name === "neutral");
  if (!neutral) throw new Error('Missing the "neutral" theme palette');
  return neutral[mode];
}

/** Shades each text token in `tokens`, where needed, until it reaches 4.5:1 on every surface it sits on. */
function readableText(tokens: Record<string, string>): void {
  for (const [text, surfaces] of BASE_TEXT_PAIRS) {
    let colour = tokens[text];
    const first = tokens[surfaces[0]!];
    if (!colour || !first) continue;
    const direction =
      contrastRatio(colour, "#000000") > contrastRatio(first, "#000000")
        ? "lighter"
        : "darker";
    for (const surface of surfaces) {
      const background = tokens[surface];
      if (background) colour = shade(colour, background, 4.5, direction);
    }
    tokens[text] = colour;
  }
}

/**
 * A whole base palette (the grays) for light and dark, tinted with `hex`'s hue: every token neutral draws as a gray
 * (`oklch(L 0 0)`) takes its lightness and the pick's hue, with a chroma that peaks at mid lightness and falls to 0
 * towards white and black, capped at `BASE_TINT_CHROMA`. The pick's own lightness is not used, so a navy and a pale
 * blue give the same palette. Tokens neutral draws in colour (`destructive`, the dark `sidebar-primary`) or with alpha
 * (the dark borders and inputs) are neutral's own. Then every text token is shaded, where needed, to 4.5:1 on each
 * surface it sits on (`muted-foreground` on `muted` is the one neutral itself misses). No `chart-*` and no `radius`:
 * those come from Chart colour and Radius. A grey, white or black pick gives neutral's grays. `hex` is `#rrggbb` or
 * `#rgb`; anything else throws an `Error`.
 */
export function customBaseVars(hex: string): { light: CssVars; dark: CssVars } {
  const { c, h } = toOklch(requireHex(hex, "customBaseVars"))!;
  const chroma = Math.min(c ?? 0, BASE_TINT_CHROMA);
  const tint = (l: number) =>
    formatHex(
      fitToRgb({ mode: "oklch", l, c: chroma * 4 * l * (1 - l), h: h ?? 0 }),
    );
  const build = (mode: "light" | "dark"): CssVars => {
    const tokens: Record<string, string> = {};
    for (const [name, value] of Object.entries(neutralVars(mode))) {
      if (name === "radius" || name.startsWith("chart-")) continue;
      const parsed = toOklch(parse(value));
      const isGray =
        parsed !== undefined &&
        parsed.alpha === undefined &&
        (parsed.c ?? 0) < 1e-6;
      tokens[name] = isGray ? tint(parsed.l) : value;
    }
    readableText(tokens);
    return tokens;
  };
  return { light: build("light"), dark: build("dark") };
}

/** The rail's share of black in the filled chrome: the chrome mixed 25% towards black, as `color-mix(in oklab, …)`. */
const RAIL_DARKEN = 0.25;

/**
 * The tokens of AppShell's filled chrome for a fill colour (any CSS colour; the theme passes its light primary):
 * `chrome` (the fill as `#rrggbb`), `chrome-foreground` (near-white or near-black, whichever reads better), and
 * `chrome-rail`: the fill mixed 25% towards black in OKLab, left out when the foreground would read worse on it (a
 * light fill). With a `highlight` hex also `chrome-highlight` and `chrome-highlight-foreground`: the fill when it reaches
 * 4.5:1 on the highlight (navy on gold), else near-white or near-black. Without one the stylesheet's highlight stays. A
 * fill that does not parse throws an `Error`; an invalid highlight is ignored.
 */
export function chromeVars(fill: string, highlight?: string | null): CssVars {
  const chrome = cssColorToHex(fill);
  if (!chrome) {
    throw new Error(
      `chromeVars: expected a CSS colour, got ${JSON.stringify(fill)}`,
    );
  }
  const foreground = readableForeground(chrome);
  const { l, c, h } = toOklch(chrome)!;
  const rail = formatHex(
    fitToRgb({
      mode: "oklch",
      l: l * (1 - RAIL_DARKEN),
      c: (c ?? 0) * (1 - RAIL_DARKEN),
      h: h ?? 0,
    }),
  );
  const vars: Record<string, string> = {
    chrome,
    "chrome-foreground": foreground,
  };
  if (contrastRatio(foreground, rail) >= contrastRatio(foreground, chrome)) {
    vars["chrome-rail"] = rail;
  }
  const accent = normalizeHexColor(highlight);
  if (accent) {
    vars["chrome-highlight"] = accent;
    vars["chrome-highlight-foreground"] =
      contrastRatio(chrome, accent) >= 4.5
        ? chrome
        : readableForeground(accent);
  }
  return vars;
}
