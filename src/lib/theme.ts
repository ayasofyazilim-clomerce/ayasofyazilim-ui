/**
 * The theme configuration a tenant admin picks (base colour, theme, chart colour, radius, menu style, body font), its option
 * lists, a forgiving parser, a shuffle and the CSS it turns into, and applying and storing it. No React, and DOM access
 * only inside `applyThemeCss` (guarded), so it is safe to import on the server.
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

export type ThemeFontCategory = "sans" | "mono" | "serif";
export type ThemeFontName =
  | "geist"
  | "inter"
  | "noto-sans"
  | "nunito-sans"
  | "figtree"
  | "roboto"
  | "raleway"
  | "dm-sans"
  | "public-sans"
  | "outfit"
  | "oxanium"
  | "manrope"
  | "space-grotesk"
  | "montserrat"
  | "ibm-plex-sans"
  | "source-sans-3"
  | "instrument-sans"
  | "geist-mono"
  | "jetbrains-mono"
  | "noto-serif"
  | "roboto-slab"
  | "merriweather"
  | "lora"
  | "playfair-display"
  | "eb-garamond"
  | "instrument-serif";
/** "default" is the app's own font and emits no CSS. */
export type FontName = "default" | ThemeFontName;

export interface ThemeConfig {
  version: 1;
  baseColor: BaseColorName;
  theme: ThemeColorName;
  chartColor: ChartColorName;
  radius: RadiusName;
  menuColor: MenuColor;
  menuAppearance: MenuAppearance;
  menuAccent: MenuAccent;
  font: FontName;
}

/** Frozen: `parseThemeConfig` hands it out as is, so changing it would change the default for the whole app. */
export const DEFAULT_THEME_CONFIG: Readonly<ThemeConfig> = Object.freeze({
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

/** shadcn's fonts in its order. The library ships no font files: the app loads each one it offers (see `themeFontVariable`). */
export const THEME_FONTS: readonly {
  name: ThemeFontName;
  label: string;
  category: ThemeFontCategory;
}[] = [
  { name: "geist", label: "Geist", category: "sans" },
  { name: "inter", label: "Inter", category: "sans" },
  { name: "noto-sans", label: "Noto Sans", category: "sans" },
  { name: "nunito-sans", label: "Nunito Sans", category: "sans" },
  { name: "figtree", label: "Figtree", category: "sans" },
  { name: "roboto", label: "Roboto", category: "sans" },
  { name: "raleway", label: "Raleway", category: "sans" },
  { name: "dm-sans", label: "DM Sans", category: "sans" },
  { name: "public-sans", label: "Public Sans", category: "sans" },
  { name: "outfit", label: "Outfit", category: "sans" },
  { name: "oxanium", label: "Oxanium", category: "sans" },
  { name: "manrope", label: "Manrope", category: "sans" },
  { name: "space-grotesk", label: "Space Grotesk", category: "sans" },
  { name: "montserrat", label: "Montserrat", category: "sans" },
  { name: "ibm-plex-sans", label: "IBM Plex Sans", category: "sans" },
  { name: "source-sans-3", label: "Source Sans 3", category: "sans" },
  { name: "instrument-sans", label: "Instrument Sans", category: "sans" },
  { name: "geist-mono", label: "Geist Mono", category: "mono" },
  { name: "jetbrains-mono", label: "JetBrains Mono", category: "mono" },
  { name: "noto-serif", label: "Noto Serif", category: "serif" },
  { name: "roboto-slab", label: "Roboto Slab", category: "serif" },
  { name: "merriweather", label: "Merriweather", category: "serif" },
  { name: "lora", label: "Lora", category: "serif" },
  { name: "playfair-display", label: "Playfair Display", category: "serif" },
  { name: "eb-garamond", label: "EB Garamond", category: "serif" },
  { name: "instrument-serif", label: "Instrument Serif", category: "serif" },
];

const FONT_FALLBACKS: Record<ThemeFontCategory, string> = {
  sans: "ui-sans-serif,system-ui,sans-serif",
  mono: "ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace",
  serif: 'ui-serif,Georgia,Cambria,"Times New Roman",Times,serif',
};

const FONT_NAMES: readonly FontName[] = [
  "default",
  ...THEME_FONTS.map((font) => font.name),
];

/** The CSS variable the app declares on `<body>` (or above) for a font it loaded, e.g. `--font-inter`. */
export function themeFontVariable(name: ThemeFontName): string {
  return `--font-${name}`;
}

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
    font: oneOf(FONT_NAMES, raw.font, defaults.font),
  };
}

/**
 * A random valid configuration; draws only combinations `parseThemeConfig` keeps. A `random` outside [0, 1) is
 * clamped: a value below 0 or not finite picks the first option, 1 or more the last.
 */
export function randomThemeConfig(
  random: () => number = Math.random,
): ThemeConfig {
  const pick = <T>(options: readonly T[]): T => {
    const draw = random();
    const index = Number.isFinite(draw) ? Math.floor(draw * options.length) : 0;
    return options[Math.min(options.length - 1, Math.max(0, index))] as T;
  };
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
    // Which fonts exist is the app's choice, so a shuffle never draws one.
    font: "default",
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

/** An inverted menu takes the other mode's whole effective palette except the sidebar's own colours. */
const isSidebarVar = (name: string) =>
  name === "sidebar" || name.startsWith("sidebar-");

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
  // The whole palette, so text, labels and highlights inside the menu stay readable (and Bold's `var(--primary)`
  // resolves to the flipped primary). One rule per mode, its selector listing every surface.
  if (config.menuColor === "inverted") {
    for (const { other, selector } of MODES) {
      rules.push(
        rule(
          surfaces.map((surface) => `${selector} ${surface}`).join(","),
          Object.entries(colours[other]).filter(
            ([name]) => !isSidebarVar(name),
          ),
        ),
      );
    }
  }
  // The blur sits on `::before` (as shadcn's `transform-menu`): a `backdrop-filter` on the surface would make it the
  // containing block of the `position: fixed` sub-menus rendered inside it without a portal, and its overflow would
  // clip them. No open animation: while the surface fades in, its opacity hides the pseudo-element's blur.
  if (config.menuAppearance === "translucent") {
    for (const surface of surfaces) {
      rules.push(
        `${surface}{position:relative;background-color:color-mix(in oklch,var(--popover) 80%,transparent);animation:none}`,
        `${surface}::before{content:"";position:absolute;inset:0;z-index:-1;border-radius:inherit;backdrop-filter:blur(12px);pointer-events:none}`,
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
 * One unlayered body rule: `:root:root body` beats a `next/font` variable class on `<body>`, text inherits the font and
 * `font-sans` utilities read the overridden variable. Without the loaded font it falls back to a locally installed
 * copy, then the category's system font. Empty for "default".
 */
function fontRule(config: ThemeConfig): string {
  const font = THEME_FONTS.find((candidate) => candidate.name === config.font);
  if (!font) return "";
  const stack = `var(${themeFontVariable(font.name)},"${font.label}"),${FONT_FALLBACKS[font.category]}`;
  return `:root:root body{--font-sans:${stack};font-family:var(--font-sans)}`;
}

/**
 * The CSS for a config: a light block (`:root:root`), a dark block (`:root.dark`), the menu rules, then the body font
 * rule, one rule per line. A group at its default emits nothing, so the default config gives `""` and the
 * stylesheet's own look. The config goes through `parseThemeConfig` first, so an unknown value gives the CSS of its
 * fallback instead of throwing.
 */
export function themeConfigToCss(config: ThemeConfig): string {
  const parsed = parseThemeConfig(config);
  const colours: Record<Mode, CssVars> = {
    light: effectiveVars(parsed, "light"),
    dark: effectiveVars(parsed, "dark"),
  };
  return [
    ...MODES.map(({ mode, selector }) =>
      rule(selector, modeDeclarations(parsed, mode, colours[mode])),
    ),
    ...menuRules(parsed, colours),
    fontRule(parsed),
  ]
    .filter(Boolean)
    .join("\n");
}

/** The `id` of the `<style>` tag the theme CSS lives in. */
export const THEME_STYLE_ID = "app-theme";

/** What an app stores for a theme: the config the admin picked and the CSS it produced. */
export interface StoredTheme {
  version: 1;
  config: ThemeConfig;
  css: string;
}

/** Writes `css` into `<style id>` in `<head>` (created on first use); an empty string removes the tag. No-op on the server. */
export function applyThemeCss(css: string, id: string = THEME_STYLE_ID): void {
  if (typeof document === "undefined") return;
  let tag = document.getElementById(id);
  if (!css) {
    tag?.remove();
    return;
  }
  if (!tag) {
    tag = document.createElement("style");
    tag.id = id;
    document.head.appendChild(tag);
  }
  tag.textContent = css;
}

/** The JSON to store for a config (`StoredTheme`, with the CSS the config produces). */
export function toStoredTheme(config: ThemeConfig): string {
  const stored: StoredTheme = {
    version: 1,
    config,
    css: themeConfigToCss(config),
  };
  return JSON.stringify(stored);
}

/**
 * Reads what `toStoredTheme` wrote. Gives `null` for anything else: no value, invalid JSON, another `version` or a
 * `css` that is not a string. The config is run through `parseThemeConfig`. Never throws.
 */
export function parseStoredTheme(raw: string | null): StoredTheme | null {
  if (!raw) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null) return null;
  const stored = value as Record<string, unknown>;
  if (stored.version !== 1 || typeof stored.css !== "string") return null;
  return {
    version: 1,
    config: parseThemeConfig(stored.config),
    css: stored.css,
  };
}

/**
 * The source of a tiny inline script for `<head>` that paints the stored theme before React hydrates:
 * `<script dangerouslySetInnerHTML={{ __html: themeBootScript(key) }} />`. It reads `localStorage[storageKey]` and,
 * for a stored theme with `version` 1 and non-empty `css`, writes the CSS as is into `<style id>`. It cannot import
 * library code, so it is plain ES5 inside `try {}` and never throws. The key and id go in as JSON strings with `<`
 * escaped, so neither can end the script early.
 */
export function themeBootScript(
  storageKey: string,
  id: string = THEME_STYLE_ID,
): string {
  const literal = (value: string) =>
    JSON.stringify(value).replace(/</g, "\\u003c");
  return (
    `try{var s=localStorage.getItem(${literal(storageKey)}),t=s&&JSON.parse(s);` +
    `if(t&&t.version===1&&typeof t.css==="string"&&t.css){` +
    `var d=document,i=${literal(id)},n=d.getElementById(i);` +
    `if(!n){n=d.createElement("style");n.id=i;d.head.appendChild(n)}` +
    `n.textContent=t.css}}catch(x){}`
  );
}
