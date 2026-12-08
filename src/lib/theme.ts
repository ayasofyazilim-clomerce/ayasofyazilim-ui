/**
 * The theme configuration a tenant admin picks (base colour, theme, chart colour, radius, menu style), its option
 * lists, a forgiving parser, a shuffle and the CSS it turns into. No React or DOM APIs, so it is safe to import on the
 * server.
 */

import {
  THEME_PALETTES,
  type CssVars,
  type ThemePalette,
} from "./theme-palettes";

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

/** The `data-slot` values of the menu surfaces the menu options restyle. */
export const MENU_SURFACES: readonly string[] = [
  "dropdown-menu-content",
  "dropdown-menu-sub-content",
  "context-menu-content",
  "context-menu-sub-content",
  "menubar-content",
  "menubar-sub-content",
  "select-content",
];

type Mode = "light" | "dark";

/**
 * Specificity (0,2,0) beats the library's own `:root` and `.dark` (0,1,0) whatever order the stylesheets load in.
 * `:root:root` also matches in dark mode, so every dark rule comes after its light one (same specificity, later wins).
 */
const MODES: readonly { mode: Mode; other: Mode; selector: string }[] = [
  { mode: "light", other: "dark", selector: ":root:root" },
  { mode: "dark", other: "light", selector: ":root.dark" },
];

/** What an inverted menu takes from the other mode. */
const INVERTED_VARS = [
  "popover",
  "popover-foreground",
  "accent",
  "accent-foreground",
  "muted-foreground",
  "border",
];

type Declarations = [name: string, value: string][];

function palette(name: ThemeColorName): ThemePalette {
  const found = THEME_PALETTES.find((candidate) => candidate.name === name);
  if (!found) throw new Error(`Unknown theme palette "${name}"`);
  return found;
}

const isChartVar = (name: string) => name.startsWith("chart-");

/** A palette's colours for one mode, without `radius` and `chart-*`: those come only from Radius and Chart colour. */
function colourVars(vars: CssVars): CssVars {
  return Object.fromEntries(
    Object.entries(vars).filter(
      ([name]) => name !== "radius" && !isChartVar(name),
    ),
  );
}

/** The base colour's variables, then the accent's on top when Theme is not the base colour (as shadcn's `buildTheme`). */
function effectiveVars(config: ThemeConfig, mode: Mode): CssVars {
  const accent =
    config.theme === config.baseColor ? {} : palette(config.theme)[mode];
  return {
    ...colourVars(palette(config.baseColor)[mode]),
    ...colourVars(accent),
  };
}

/** `selector{--name:value;…}`, or `""` when there is nothing to set. */
function rule(selector: string, declarations: Declarations): string {
  if (declarations.length === 0) return "";
  const body = declarations
    .map(([name, value]) => `--${name}:${value}`)
    .join(";");
  return `${selector}{${body}}`;
}

function modeDeclarations(
  config: ThemeConfig,
  mode: Mode,
  colours: CssVars,
): Declarations {
  const declarations: Declarations = [];
  // Skipped only for neutral on neutral (the stylesheet's own look): another base colour as its own Theme still sets its grays.
  if (config.baseColor !== "neutral" || config.theme !== "neutral") {
    declarations.push(...Object.entries(colours));
  }
  if (config.chartColor !== "default") {
    declarations.push(
      ...Object.entries(palette(config.chartColor)[mode]).filter(([name]) =>
        isChartVar(name),
      ),
    );
  }
  if (mode === "light") {
    const radius = RADII.find((option) => option.name === config.radius)?.value;
    if (radius) declarations.push(["radius", radius]);
    if (ACCENTS.some((accent) => accent === config.theme)) {
      declarations.push(["link", "var(--primary)"]);
    }
  }
  return declarations;
}

function menuRules(
  config: ThemeConfig,
  colours: Record<Mode, CssVars>,
): string[] {
  const surfaces = MENU_SURFACES.map((slot) => `[data-slot="${slot}"]`);
  const rules: string[] = [];
  if (config.menuColor === "inverted") {
    for (const { other, selector } of MODES) {
      for (const surface of surfaces) {
        rules.push(
          rule(
            `${selector} ${surface}`,
            INVERTED_VARS.flatMap((name): Declarations => {
              const value = colours[other][name];
              return value === undefined ? [] : [[name, value]];
            }),
          ),
        );
      }
    }
  }
  if (config.menuAppearance === "translucent") {
    for (const surface of surfaces) {
      rules.push(
        `${surface}{background-color:color-mix(in oklch,var(--popover) 80%,transparent);backdrop-filter:blur(12px)}`,
      );
    }
  }
  // After the inverted rules: same specificity, so with both on, Bold's accent wins.
  if (config.menuAccent === "bold") {
    for (const surface of surfaces) {
      rules.push(
        rule(MODES.map(({ selector }) => `${selector} ${surface}`).join(","), [
          ["accent", "var(--primary)"],
          ["accent-foreground", "var(--primary-foreground)"],
        ]),
      );
    }
  }
  return rules;
}

/**
 * The CSS for a config: a light block (`:root:root`), a dark block (`:root.dark`), then the menu rules, one rule per
 * line. A group at its default emits nothing, so the default config gives `""` and the stylesheet's own look.
 */
export function themeConfigToCss(config: ThemeConfig): string {
  const colours: Record<Mode, CssVars> = {
    light: effectiveVars(config, "light"),
    dark: effectiveVars(config, "dark"),
  };
  return [
    ...MODES.map(({ mode, selector }) =>
      rule(selector, modeDeclarations(config, mode, colours[mode])),
    ),
    ...menuRules(config, colours),
  ]
    .filter(Boolean)
    .join("\n");
}
