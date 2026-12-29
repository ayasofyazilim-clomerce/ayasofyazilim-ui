/**
 * The theme configuration a tenant admin picks (base colour or a custom base colour, theme or a custom primary colour,
 * chart colour, radius, card shadow and border, menu style, the app shell's header and rail, body font), its option lists, a forgiving parser, a shuffle and the CSS it turns
 * into, and applying and storing it. No React, and DOM access only inside `applyThemeCss` (guarded), so it is safe to
 * import on the server.
 */

import {
  chromeVars,
  contrastRatio,
  customBaseVars,
  customChartVars,
  customColorVars,
  normalizeHexColor,
} from "./theme-custom-color";
import {
  THEME_PALETTES,
  type CssVars,
  type ThemePalette,
} from "./theme-palettes";

export type BaseColorName =
  "neutral" | "stone" | "zinc" | "mauve" | "olive" | "mist" | "taupe";
/** A base colour name, or "custom": the grays come from `ThemeConfig.customBaseColor`. */
export type BaseName = BaseColorName | "custom";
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
/** A palette name, or "custom": the primary colour comes from `ThemeConfig.customColor`. */
export type ThemeName = ThemeColorName | "custom";
export type ChartColorName = "default" | ThemeColorName | "custom";
export type RadiusName = "default" | "none" | "small" | "medium" | "large";
export type MenuColor = "default" | "inverted";
export type MenuAppearance = "solid" | "translucent";
export type MenuAccent = "subtle" | "bold";
/** AppShell's header and rail: the stylesheet's colours, or filled with the primary colour (`chrome="filled"`). */
export type ChromeColor = "default" | "primary";
/** A card's shadow; "small" is the stylesheet's own (Tailwind's `shadow-sm`). */
export type CardShadow = "none" | "small" | "medium" | "large";
/** A card's border; "on" is the stylesheet's own 1px line. */
export type CardBorder = "on" | "off";
/** How AppShell's sidebar collapses: to the icon rail (the default), off the screen, or not at all. */
export type SidebarCollapse = "icon" | "offcanvas" | "none";
/** The tree layout's sidebar style (the sidebar's `variant`); the rail layout ignores it. */
export type SidebarVariant = "sidebar" | "floating" | "inset";
/** The side of the screen AppShell's sidebar is on. */
export type SidebarSide = "left" | "right";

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
  baseColor: BaseName;
  /** "#rrggbb"; present only while baseColor is "custom". */
  customBaseColor?: string;
  theme: ThemeName;
  /** "#rrggbb"; present only while theme is "custom". */
  customColor?: string;
  /** Skip the readability adjustment; present (as true) only while theme is "custom". */
  exactColor?: boolean;
  chartColor: ChartColorName;
  radius: RadiusName;
  menuColor: MenuColor;
  menuAppearance: MenuAppearance;
  menuAccent: MenuAccent;
  /**
   * "primary" fills AppShell's header and rail (the tree layout's sidebar) with the light primary colour, in both modes
   * (`chromeVars`). The app turns the filled chrome on from it (`chrome="filled"`). Present only as "primary".
   */
  chromeColor?: ChromeColor;
  /** "#rrggbb": the filled chrome's highlight (the line under the header, the current entry). Only with "primary". */
  chromeHighlight?: string;
  /**
   * "#rrggbb": the colour of links (`--link`) in both modes, whatever `theme` is, shaded to 4.5:1 on the page (light)
   * and on the lightest of the page, the card and `muted` (dark), so it also reads on hovered, selected and muted
   * rows. Without it the link follows the theme.
   */
  linkColor?: string;
  /** The `Card` shadow; present only when it is not "small", the stylesheet's own. */
  cardShadow?: CardShadow;
  /** The `Card` border; present only as "off". */
  cardBorder?: CardBorder;
  /**
   * How AppShell's sidebar collapses (its `sidebarCollapse`); present only when it is not "icon". Never "icon" with a
   * right sidebar, whose icons could not stay put while it shrinks.
   */
  sidebarCollapse?: SidebarCollapse;
  /** The tree layout's sidebar style (AppShell's `sidebarVariant`); present only when it is not "sidebar". */
  sidebarVariant?: SidebarVariant;
  /** AppShell's `sidebarSide`; present only as "right". */
  sidebarSide?: SidebarSide;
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

/**
 * `value` is the `--card-shadow` value; `null` keeps the stylesheet's own (`shadow-sm`). Literal shadows, as Tailwind
 * writes `shadow-md` and `shadow-lg`, not `var(--shadow-md)`: an app's build may leave out a theme variable it never
 * uses. `none` is Tailwind's `shadow-none`.
 */
export const CARD_SHADOWS: readonly { name: CardShadow; value: string | null }[] = [
  { name: "none", value: "0 0 #0000" },
  { name: "small", value: null },
  {
    name: "medium",
    value: "0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)",
  },
  {
    name: "large",
    value: "0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)",
  },
];

export const CARD_BORDERS: readonly CardBorder[] = ["on", "off"];

export const SIDEBAR_COLLAPSES: readonly SidebarCollapse[] = ["icon", "offcanvas", "none"];
export const SIDEBAR_VARIANTS: readonly SidebarVariant[] = ["sidebar", "floating", "inset"];
export const SIDEBAR_SIDES: readonly SidebarSide[] = ["left", "right"];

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

/**
 * The themes a base colour offers: itself, then every accent (never another base colour). A custom base offers the
 * accents only; its own colour is a custom theme (`theme: "custom"`), which the configurator lists separately.
 */
export function themeColorsFor(baseColor: BaseName): ThemeColorName[] {
  return baseColor === "custom" ? [...ACCENTS] : [baseColor, ...ACCENTS];
}

const isBaseColorName = (value: unknown): value is BaseColorName =>
  BASE_COLORS.some((name) => name === value);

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
 * `theme: "custom"` needs a valid `customColor` (`#rgb` or `#rrggbb`, kept as lower-case `#rrggbb`); without one the
 * theme falls back to `baseColor`. `chartColor: "custom"` is kept only with a custom theme, else it becomes "default".
 * `customColor` and `exactColor` (kept only as `true`) are dropped unless the theme is "custom".
 * `baseColor: "custom"` needs a valid `customBaseColor` (normalised like `customColor`); without one the base colour
 * falls back to the default. `customBaseColor` is dropped unless the base colour is "custom". A custom base offers the
 * accents and a custom theme (`themeColorsFor`); any other theme (a base colour name, or "custom" without a valid
 * `customColor`) becomes a custom theme in the base colour itself (`customColor` = `customBaseColor`). Its chart colour
 * is "default", an accent, or "custom" with a custom theme; anything else becomes "default".
 * `chromeColor` is kept only as "primary" (anything else is the default and is left out); `chromeHighlight` only with
 * it, and only as a valid hex (normalised like `customColor`).
 * `linkColor` is kept only as a valid hex (normalised like `customColor`), with any theme.
 * `cardShadow` is kept only as "none", "medium" or "large", and `cardBorder` only as "off": "small" and "on" are the
 * stylesheet's own and are left out.
 * `sidebarCollapse` is kept only as "offcanvas" or "none", `sidebarVariant` only as "floating" or "inset", and
 * `sidebarSide` only as "right". A right sidebar never uses the icon rail: without a collapse mode (or with "icon") it
 * becomes "offcanvas".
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

  const customBaseColor = normalizeHexColor(raw.customBaseColor);
  const isCustomBase = raw.baseColor === "custom" && customBaseColor !== null;
  const baseColor: BaseName = isCustomBase
    ? "custom"
    : oneOf(BASE_COLORS, raw.baseColor, defaults.baseColor);
  const colors = themeColorsFor(baseColor);

  const rawCustomColor = normalizeHexColor(raw.customColor);
  const keepsCustom = raw.theme === "custom" && rawCustomColor !== null;
  const offered = colors.some((name) => name === raw.theme);
  // A custom base has no theme of its own: anything it does not offer becomes a custom theme in the base colour.
  const isCustom = keepsCustom || (isCustomBase && !offered);
  const customColor = keepsCustom ? rawCustomColor : customBaseColor;

  const isPrimaryChrome = raw.chromeColor === "primary";
  const cardShadow = oneOf<CardShadow>(
    CARD_SHADOWS.map((shadow) => shadow.name),
    raw.cardShadow,
    "small",
  );
  const chromeHighlight = normalizeHexColor(raw.chromeHighlight);
  const linkColor = normalizeHexColor(raw.linkColor);
  const sidebarSide: SidebarSide = raw.sidebarSide === "right" ? "right" : "left";
  const collapse = oneOf<SidebarCollapse>(SIDEBAR_COLLAPSES, raw.sidebarCollapse, "icon");
  // A right sidebar's icons cannot stay put while it shrinks, so it never collapses to the icon rail.
  const sidebarCollapse = sidebarSide === "right" && collapse === "icon" ? "offcanvas" : collapse;
  const sidebarVariant = oneOf<SidebarVariant>(SIDEBAR_VARIANTS, raw.sidebarVariant, "sidebar");

  // "default" is no colour name, so an unknown chart colour (and "default" itself) takes the fallback.
  const chartFallback: ChartColorName =
    baseColor !== "custom" && isBaseColorName(raw.chartColor)
      ? baseColor
      : defaults.chartColor;

  return {
    version: 1,
    baseColor,
    ...(isCustomBase ? { customBaseColor } : {}),
    theme: isCustom
      ? "custom"
      : oneOf(colors, raw.theme, baseColor as BaseColorName),
    chartColor: oneOf<ChartColorName>(
      isCustom ? [...colors, "custom"] : colors,
      raw.chartColor,
      chartFallback,
    ),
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
    ...(isPrimaryChrome
      ? {
          chromeColor: "primary" as const,
          ...(chromeHighlight ? { chromeHighlight } : {}),
        }
      : {}),
    ...(linkColor ? { linkColor } : {}),
    ...(cardShadow !== "small" ? { cardShadow } : {}),
    ...(raw.cardBorder === "off" ? { cardBorder: "off" as const } : {}),
    ...(sidebarCollapse !== "icon" ? { sidebarCollapse } : {}),
    ...(sidebarVariant !== "sidebar" ? { sidebarVariant } : {}),
    ...(sidebarSide === "right" ? { sidebarSide } : {}),
    font: oneOf(FONT_NAMES, raw.font, defaults.font),
    ...(isCustom && customColor
      ? {
          customColor,
          ...(raw.exactColor === true ? { exactColor: true } : {}),
        }
      : {}),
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

/** The `data-slot` values of the menu surfaces the menu options restyle; `COMBOBOX_SURFACE` is restyled too. */
export const MENU_SURFACES: readonly string[] = [
  "dropdown-menu-content",
  "dropdown-menu-sub-content",
  "context-menu-content",
  "context-menu-sub-content",
  "menubar-content",
  "menubar-sub-content",
  "select-content",
];

/**
 * The comboboxes built from Popover + Command (`Combobox`, `AsyncSelect`, `MultiSelect`, `Selectable`, the country
 * selector, the table filters …): a popover that holds a Command list. A plain popover (a date picker, an info popover)
 * has no list, so it keeps the stylesheet's look.
 */
export const COMBOBOX_SURFACE =
  '[data-slot="popover-content"]:has([data-slot="command-list"])';

/**
 * The command palette (`CommandDialog`, the AppShell's search): a dialog whose own child is a Command list. A dialog
 * that holds a list further down, such as a form with an inline Command, keeps the stylesheet's look. The dialog is
 * `position: fixed`, so the see-through rule leaves its position alone.
 */
export const COMMAND_DIALOG_SURFACE =
  '[data-slot="dialog-content"]:has(> [data-slot="command"] [data-slot="command-list"])';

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

type ModeVars = Record<Mode, CssVars>;

/** The base colour's variables per mode: its palette, or the grays drawn from `customBaseColor` for a custom base. */
function baseVars(config: ThemeConfig): ModeVars {
  if (config.baseColor === "custom") {
    if (!config.customBaseColor) {
      throw new Error('A "custom" base colour needs a customBaseColor');
    }
    return customBaseVars(config.customBaseColor);
  }
  return palette(config.baseColor);
}

/** The base colour's variables, then the accent's on top when Theme is not the base colour (as shadcn's `buildTheme`). */
function effectiveVars(
  config: ThemeConfig,
  mode: Mode,
  base: ModeVars,
  custom: ModeVars | null,
): CssVars {
  const accent = custom
    ? custom[mode]
    : config.theme === config.baseColor || config.theme === "custom"
      ? {}
      : palette(config.theme)[mode];
  return {
    ...colourVars(base[mode]),
    ...colourVars(accent),
  };
}

/** The lighter of two CSS colours: the one with more contrast against black. */
function lighterColour(a: string, b: string): string {
  return contrastRatio(b, "#000000") > contrastRatio(a, "#000000") ? b : a;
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
  linkShade: string | undefined,
): Declarations {
  const declarations: Declarations = [];
  // Skipped only for neutral on neutral (the stylesheet's own look): another base colour as its own Theme still sets its grays.
  if (config.baseColor !== "neutral" || config.theme !== "neutral") {
    declarations.push(...Object.entries(colours));
  }
  if (config.chartColor === "custom" && config.customColor) {
    declarations.push(...Object.entries(customChartVars(config.customColor)));
  } else if (config.chartColor !== "default" && config.chartColor !== "custom") {
    declarations.push(
      ...Object.entries(palette(config.chartColor)[mode]).filter(([name]) =>
        isChartVar(name),
      ),
    );
  }
  if (mode === "light") {
    const radius = RADII.find((option) => option.name === config.radius)?.value;
    if (radius) declarations.push(["radius", radius]);
    // The card's look is the same in both modes, so it goes in the light block, which the dark one does not override.
    const shadow = CARD_SHADOWS.find(
      (option) => option.name === config.cardShadow,
    )?.value;
    if (shadow) declarations.push(["card-shadow", shadow]);
    if (config.cardBorder === "off") {
      declarations.push(["card-border-width", "0px"]);
    }
    if (ACCENTS.some((accent) => accent === config.theme)) {
      declarations.push(["link", "var(--primary)"]);
    }
  }
  if (config.chromeColor === "primary") {
    declarations.push(...chromeDeclarations(config, mode, colours));
  }
  if (linkShade) {
    // One `--link` per block: it replaces the custom colour's own, which `colours` may have brought.
    return [
      ...declarations.filter(([name]) => name !== "link"),
      ["link", linkShade],
    ];
  }
  return declarations;
}

/**
 * The filled chrome's tokens. The light block (`:root:root`, which beats the stylesheet's `.dark` in both modes) holds
 * the fill, its text, the rail and the highlight, so the header keeps the light primary in dark mode too. The pages sit
 * on the base's light `muted` in light mode; in dark mode the dark block points the canvas back at the dark page.
 */
/** The line under a filled header when the config has no highlight of its own. */
const CHROME_LINE = "color-mix(in oklab,var(--chrome) 50%,var(--chrome-canvas))";

function chromeDeclarations(
  config: ThemeConfig,
  mode: Mode,
  colours: CssVars,
): Declarations {
  if (mode === "dark") {
    return colours.background ? [["chrome-canvas", colours.background]] : [];
  }
  const fill = colours.primary;
  if (!fill) return [];
  const declarations: Declarations = Object.entries(
    chromeVars(fill, config.chromeHighlight),
  );
  if (colours.muted) {
    declarations.push(["chrome-canvas", colours.muted]);
    // Without a highlight of its own, the line under the header is the fill at half strength over the page area
    // (a soft edge), not the stylesheet's light gray. Opaque, as the header is sticky and the page scrolls under it.
    // Through `var()`, so it follows an app's own `--chrome` and the dark block's canvas.
    if (!config.chromeHighlight) declarations.push(["chrome-line", CHROME_LINE]);
  }
  return declarations;
}

function menuRules(
  config: ThemeConfig,
  colours: Record<Mode, CssVars>,
): string[] {
  const menus = MENU_SURFACES.map((slot) => `[data-slot="${slot}"]`);
  // The menus and the combobox sit in Radix's positioned popper wrapper; the palette is a fixed dialog.
  const popups = [...menus, COMBOBOX_SURFACE];
  const surfaces = [...popups, COMMAND_DIALOG_SURFACE];
  const rules: string[] = [];
  // The whole palette, so text, labels and highlights inside the menu stay readable (and Bold's `var(--primary)`
  // resolves to the flipped primary). One rule per mode, its selector listing every menu surface. The combobox and the
  // palette get rules of their own: a browser that can't parse `:has()` drops the whole rule, and it must not take the
  // menus along.
  if (config.menuColor === "inverted") {
    for (const group of [menus, [COMBOBOX_SURFACE], [COMMAND_DIALOG_SURFACE]]) {
      for (const { other, selector } of MODES) {
        rules.push(
          rule(
            group.map((surface) => `${selector} ${surface}`).join(","),
            Object.entries(colours[other]).filter(
              ([name]) => !isSidebarVar(name),
            ),
          ),
        );
      }
    }
  }
  // The blur sits on `::before` (as shadcn's `transform-menu`): a `backdrop-filter` on the surface would make it the
  // containing block of the `position: fixed` sub-menus rendered inside it without a portal, and its overflow would
  // clip them. No open animation: while the surface fades in, its opacity hides the pseudo-element's blur.
  if (config.menuAppearance === "translucent") {
    for (const surface of surfaces) {
      // A fixed dialog already anchors the pseudo-element; `relative` would take the palette out of its centred place.
      const position = popups.includes(surface) ? "position:relative;" : "";
      rules.push(
        `${surface}{${position}background-color:color-mix(in oklch,var(--popover) 80%,transparent);animation:none}`,
        `${surface}::before{content:"";position:absolute;inset:0;z-index:-1;border-radius:inherit;backdrop-filter:blur(12px);pointer-events:none}`,
      );
    }
    // The combobox's and the palette's Command paint their own `bg-popover` over the whole surface, which would hide
    // the see-through one. One rule each, for the same `:has()` reason.
    for (const surface of [COMBOBOX_SURFACE, COMMAND_DIALOG_SURFACE]) {
      rules.push(`${surface} [data-slot="command"]{background-color:transparent}`);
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
  const base = baseVars(parsed);
  // One shade search per call, not one per mode. Light mode measures against the page; dark mode against the lighter
  // of the page and the card (popovers and the sidebar share the card's colour), where the colours read worst.
  // `linkColor` alone also measures dark against `muted`: hovered, selected and muted rows.
  const backgrounds = () => ({
    light: base.light.background!,
    dark: lighterColour(base.dark.background!, base.dark.card!),
  });
  const custom =
    parsed.theme === "custom" && parsed.customColor
      ? customColorVars(parsed.customColor, backgrounds(), {
          exact: parsed.exactColor,
        })
      : null;
  const colours: ModeVars = {
    light: effectiveVars(parsed, "light", base, custom),
    dark: effectiveVars(parsed, "dark", base, custom),
  };
  // The link colour of its own, shaded as a custom colour's link is (on more surfaces in dark); `exactColor` is about
  // the primary, so not passed.
  const links = parsed.linkColor
    ? customColorVars(parsed.linkColor, {
        light: backgrounds().light,
        dark: lighterColour(backgrounds().dark, base.dark.muted!),
      })
    : null;
  if (links) {
    // In `colours` too, so an inverted menu takes the other mode's link with the rest of its palette.
    for (const { mode } of MODES) {
      colours[mode] = { ...colours[mode], link: links[mode].link! };
    }
  }
  return [
    ...MODES.map(({ mode, selector }) =>
      rule(
        selector,
        modeDeclarations(parsed, mode, colours[mode], links?.[mode].link),
      ),
    ),
    ...menuRules(parsed, colours),
    fontRule(parsed),
  ]
    .filter(Boolean)
    .join("\n");
}

/** The `id` of the `<style>` tag the theme CSS lives in. */
export const THEME_STYLE_ID = "app-theme";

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
