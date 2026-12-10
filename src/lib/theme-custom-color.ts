/**
 * Turns one hex colour into the theme tokens it drives (primary, its foreground, the sidebar pair, the link colour and
 * five chart shades), keeping each readable on the backgrounds it sits on. Pure: no React, no DOM, safe on the server.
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
import type { CssVars } from "./theme-palettes";

registerColorMode(modeRgb);
registerColorMode(modeLrgb);
const toOklch = registerColorMode(modeOklch);
const fitToRgb = toGamut("rgb", "oklch");

const HEX_COLOR = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** Chart lightness steps (shadcn's blue ramp) for chart-1 … chart-5. */
const CHART_LIGHTNESS = [0.809, 0.623, 0.546, 0.488, 0.424];

const NEAR_WHITE = "#fafafa";
const NEAR_BLACK = "#0a0a0a";

/**
 * The surface each mode's primary and link are measured against: the one they read worst on. `themeConfigToCss` passes
 * the base colour's light `--background` and the lighter of its dark `--background` and `--card`.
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
