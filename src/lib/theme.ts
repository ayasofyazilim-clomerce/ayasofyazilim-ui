/**
 * The theme configuration a tenant admin picks (base colour, theme, chart colour, radius, menu style), its option
 * lists, a forgiving parser and a shuffle. No React or DOM APIs, so it is safe to import on the server.
 */

export type BaseColorName =
  "neutral" | "stone" | "zinc" | "mauve" | "olive" | "mist" | "taupe";
export type AccentName =
  | "amber"
  | "blue"
  | "cyan"
  | "emerald"
  | "fuchsia"
  | "green"
  | "indigo"
  | "lime"
  | "orange"
  | "pink"
  | "purple"
  | "red"
  | "rose"
  | "sky"
  | "teal"
  | "violet"
  | "yellow";
export type ThemeColorName = BaseColorName | AccentName;
export type ChartColorName = "default" | ThemeColorName;
export type RadiusName = "default" | "none" | "small" | "medium" | "large";
export type MenuColor = "default" | "inverted";
export type MenuAppearance = "solid" | "translucent";
export type MenuAccent = "subtle" | "bold";

export interface ThemeConfig {
  version: 1;
  baseColor: BaseColorName;
  theme: ThemeColorName;
  chartColor: ChartColorName;
  radius: RadiusName;
  menuColor: MenuColor;
  menuAppearance: MenuAppearance;
  menuAccent: MenuAccent;
}

export const DEFAULT_THEME_CONFIG: ThemeConfig = {
  version: 1,
  baseColor: "neutral",
  theme: "neutral",
  chartColor: "default",
  radius: "default",
  menuColor: "default",
  menuAppearance: "solid",
  menuAccent: "subtle",
};

export const BASE_COLORS: readonly BaseColorName[] = [
  "neutral",
  "stone",
  "zinc",
  "mauve",
  "olive",
  "mist",
  "taupe",
];

export const ACCENTS: readonly AccentName[] = [
  "amber",
  "blue",
  "cyan",
  "emerald",
  "fuchsia",
  "green",
  "indigo",
  "lime",
  "orange",
  "pink",
  "purple",
  "red",
  "rose",
  "sky",
  "teal",
  "violet",
  "yellow",
];

/** `value` is the `--radius` value; `null` keeps the stylesheet's own. `none` is `0rem`: a unitless `0` breaks `calc()`. */
export const RADII: readonly { name: RadiusName; value: string | null }[] = [
  { name: "default", value: null },
  { name: "none", value: "0rem" },
  { name: "small", value: "0.45rem" },
  { name: "medium", value: "0.625rem" },
  { name: "large", value: "0.875rem" },
];

const MENU_COLORS: readonly MenuColor[] = ["default", "inverted"];
const MENU_APPEARANCES: readonly MenuAppearance[] = ["solid", "translucent"];
const MENU_ACCENTS: readonly MenuAccent[] = ["subtle", "bold"];

/** The themes a base colour offers: itself, then every accent (never another base colour). */
export function themeColorsFor(baseColor: BaseColorName): ThemeColorName[] {
  return [baseColor, ...ACCENTS];
}

/** Returns `value` when it is one of `options`, else `fallback`. */
function oneOf<T extends string>(
  options: readonly T[],
  value: unknown,
  fallback: T,
): T {
  return options.find((option) => option === value) ?? fallback;
}

/**
 * Parsing rules: accepts an object or a JSON string, anything else (or invalid JSON) gives the default.
 * Each field is validated on its own and an invalid or missing one takes its default (`version` is always 1).
 * `theme` and `chartColor` must come from `themeColorsFor(baseColor)` (`chartColor` may also be "default"); a
 * different base colour falls back to `baseColor`, an unknown chart colour to "default".
 */
export function parseThemeConfig(value: unknown): ThemeConfig {
  let source: unknown = value;
  if (typeof source === "string") {
    try {
      source = JSON.parse(source);
    } catch {
      return DEFAULT_THEME_CONFIG;
    }
  }
  if (typeof source !== "object" || source === null || Array.isArray(source)) {
    return DEFAULT_THEME_CONFIG;
  }
  const raw = source as Record<string, unknown>;
  const defaults = DEFAULT_THEME_CONFIG;

  const baseColor = oneOf(BASE_COLORS, raw.baseColor, defaults.baseColor);
  const colors = themeColorsFor(baseColor);
  const chartFallback: ChartColorName =
    typeof raw.chartColor === "string" &&
    BASE_COLORS.some((name) => name === raw.chartColor)
      ? baseColor
      : defaults.chartColor;

  return {
    version: 1,
    baseColor,
    theme: oneOf(colors, raw.theme, baseColor),
    chartColor: oneOf(colors, raw.chartColor, chartFallback),
    radius: oneOf(
      RADII.map((radius) => radius.name),
      raw.radius,
      defaults.radius,
    ),
    menuColor: oneOf(MENU_COLORS, raw.menuColor, defaults.menuColor),
    menuAppearance: oneOf(
      MENU_APPEARANCES,
      raw.menuAppearance,
      defaults.menuAppearance,
    ),
    menuAccent: oneOf(MENU_ACCENTS, raw.menuAccent, defaults.menuAccent),
  };
}

/** A random valid configuration; draws only combinations `parseThemeConfig` keeps. */
export function randomThemeConfig(
  random: () => number = Math.random,
): ThemeConfig {
  const pick = <T>(options: readonly T[]): T =>
    options[
      Math.min(options.length - 1, Math.floor(random() * options.length))
    ] as T;
  const baseColor = pick(BASE_COLORS);
  const colors = themeColorsFor(baseColor);
  return {
    version: 1,
    baseColor,
    theme: pick(colors),
    chartColor: pick<ChartColorName>(["default", ...colors]),
    radius: pick(RADII).name,
    menuColor: pick(MENU_COLORS),
    menuAppearance: pick(MENU_APPEARANCES),
    menuAccent: pick(MENU_ACCENTS),
  };
}
