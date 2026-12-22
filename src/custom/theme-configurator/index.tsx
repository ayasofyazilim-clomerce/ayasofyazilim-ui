"use client";

import * as React from "react";
import { RotateCcw, Shuffle } from "lucide-react";
import { InlineColorPicker } from "@ayasofyazilim-clomerce/ui/aria/inline-color-picker";
import { Button } from "@ayasofyazilim-clomerce/ui/components/button";
import { Checkbox } from "@ayasofyazilim-clomerce/ui/components/checkbox";
import { Label } from "@ayasofyazilim-clomerce/ui/components/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@ayasofyazilim-clomerce/ui/components/select";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@ayasofyazilim-clomerce/ui/components/toggle-group";
import { CopyButton } from "@ayasofyazilim-clomerce/ui/custom/copy-button";
import {
  BASE_COLORS,
  CARD_SHADOWS,
  DEFAULT_THEME_CONFIG,
  type BaseColorName,
  type CardShadow,
  RADII,
  SIDEBAR_COLLAPSES,
  SIDEBAR_VARIANTS,
  type SidebarCollapse,
  type SidebarVariant,
  THEME_FONTS,
  parseThemeConfig,
  randomThemeConfig,
  themeColorsFor,
  themeConfigToCss,
  themeFontVariable,
  type RadiusName,
  type ThemeFontCategory,
  type ThemeFontName,
  type ThemeColorName,
  type ThemeConfig,
} from "@ayasofyazilim-clomerce/ui/lib/theme";
import { cssColorToHex } from "@ayasofyazilim-clomerce/ui/lib/theme-custom-color";
import { THEME_PALETTES } from "@ayasofyazilim-clomerce/ui/lib/theme-palettes";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";

export interface ThemeConfiguratorLabels {
  baseColor: string;
  customBaseColor: string;
  theme: string;
  custom: string;
  customColor: string;
  customColorArea: string;
  customColorHue: string;
  customColorHex: string;
  exactColor: string;
  exactColorHint: string;
  chartColor: string;
  chartDefault: string;
  radius: string;
  radiusDefault: string;
  radiusNone: string;
  radiusSmall: string;
  radiusMedium: string;
  radiusLarge: string;
  cardShadow: string;
  cardShadowNone: string;
  cardShadowSmall: string;
  cardShadowMedium: string;
  cardShadowLarge: string;
  cardBorder: string;
  cardBorderOn: string;
  cardBorderOff: string;
  sidebarCollapse: string;
  sidebarCollapseIcon: string;
  sidebarCollapseOffcanvas: string;
  sidebarCollapseNone: string;
  sidebarVariant: string;
  sidebarVariantSidebar: string;
  sidebarVariantFloating: string;
  sidebarVariantInset: string;
  sidebarSide: string;
  sidebarSideLeft: string;
  sidebarSideRight: string;
  menuColor: string;
  menuColorDefault: string;
  menuColorInverted: string;
  menuAppearance: string;
  menuSolid: string;
  menuTranslucent: string;
  menuAccent: string;
  menuSubtle: string;
  menuBold: string;
  chromeColor: string;
  chromeColorDefault: string;
  chromeColorPrimary: string;
  chromeHighlight: string;
  chromeHighlightDefault: string;
  chromeHighlightCustom: string;
  chromeHighlightColor: string;
  font: string;
  fontDefault: string;
  fontSans: string;
  fontMono: string;
  fontSerif: string;
  shuffle: string;
  reset: string;
  copyCss: string;
  copied: string;
}

export const DEFAULT_THEME_CONFIGURATOR_LABELS: ThemeConfiguratorLabels = {
  baseColor: "Base colour",
  customBaseColor: "Custom base colour",
  theme: "Theme",
  custom: "Custom",
  customColor: "Custom colour",
  customColorArea: "Saturation and brightness",
  customColorHue: "Hue",
  customColorHex: "Hex",
  exactColor: "Use the exact colour everywhere",
  exactColorHint: "Dark mode and links may be hard to read.",
  chartColor: "Chart colour",
  chartDefault: "Default",
  radius: "Radius",
  radiusDefault: "Default",
  radiusNone: "None",
  radiusSmall: "Small",
  radiusMedium: "Medium",
  radiusLarge: "Large",
  cardShadow: "Card shadow",
  cardShadowNone: "None",
  cardShadowSmall: "Small",
  cardShadowMedium: "Medium",
  cardShadowLarge: "Large",
  cardBorder: "Card border",
  cardBorderOn: "On",
  cardBorderOff: "Off",
  sidebarCollapse: "Sidebar collapse",
  sidebarCollapseIcon: "Icons",
  sidebarCollapseOffcanvas: "Off screen",
  sidebarCollapseNone: "None",
  sidebarVariant: "Sidebar style",
  sidebarVariantSidebar: "Sidebar",
  sidebarVariantFloating: "Floating",
  sidebarVariantInset: "Inset",
  sidebarSide: "Sidebar side",
  sidebarSideLeft: "Left",
  sidebarSideRight: "Right",
  menuColor: "Menu colour",
  menuColorDefault: "Default",
  menuColorInverted: "Inverted",
  menuAppearance: "Menu appearance",
  menuSolid: "Solid",
  menuTranslucent: "Translucent",
  menuAccent: "Menu accent",
  menuSubtle: "Subtle",
  menuBold: "Bold",
  chromeColor: "Header and rail",
  chromeColorDefault: "Default",
  chromeColorPrimary: "Primary",
  chromeHighlight: "Highlight",
  chromeHighlightDefault: "Default",
  chromeHighlightCustom: "Custom",
  chromeHighlightColor: "Highlight colour",
  font: "Font",
  fontDefault: "Default",
  fontSans: "Sans",
  fontMono: "Mono",
  fontSerif: "Serif",
  shuffle: "Shuffle",
  reset: "Reset",
  copyCss: "Copy CSS",
  copied: "Copied",
};

export interface ThemeConfiguratorProps {
  value: ThemeConfig;
  onChange: (next: ThemeConfig) => void;
  labels?: Partial<ThemeConfiguratorLabels>;
  /** Colour names; each defaults to its palette's title ("Zinc", "Blue" …). */
  colorLabels?: Partial<Record<ThemeColorName, string>>;
  /**
   * The fonts the app loaded, each declared as the CSS variable `--font-<name>`. The Font select shows only when this
   * is given and not empty. The library loads no fonts.
   */
  fonts?: readonly ThemeFontName[];
  /** Prefix of every control's `data-testid`, e.g. `theme-configurator-base-color`. */
  testIdPrefix?: string;
  className?: string;
}

type Option = {
  value: string;
  label: string;
  swatch?: React.ReactNode;
  disabled?: boolean;
};

/** The stylesheet's own `--chrome-highlight` (`oklch(0.922 0 0)`), where a custom highlight starts. */
const DEFAULT_CHROME_HIGHLIGHT = "#e5e5e5";

const PALETTES = new Map(
  THEME_PALETTES.map((palette) => [palette.name, palette]),
);

/** Each key from `labels`, else its English default (a passed `undefined` keeps the default). */
function resolveLabels(
  labels: Partial<ThemeConfiguratorLabels> | undefined,
): ThemeConfiguratorLabels {
  const resolved = { ...DEFAULT_THEME_CONFIGURATOR_LABELS };
  for (const key of Object.keys(
    resolved,
  ) as (keyof ThemeConfiguratorLabels)[]) {
    resolved[key] = labels?.[key] ?? resolved[key];
  }
  return resolved;
}

/**
 * The swatch colour: an accent's light `primary`; a base colour's light `muted-foreground`, because its `foreground`
 * and `primary` are near black for all seven and its tint shows only at a mid lightness.
 */
function swatchColor(name: ThemeColorName): string | undefined {
  const light = PALETTES.get(name)?.light;
  return BASE_COLORS.some((base) => base === name)
    ? light?.["muted-foreground"]
    : light?.primary;
}

/** A colour sample; data, so it is an inline style. Without `color` it is an empty ring. */
function Swatch({ color }: { color?: string }) {
  return (
    <span
      aria-hidden="true"
      className="size-3.5 shrink-0 rounded-full border"
      style={color ? { backgroundColor: color } : undefined}
    />
  );
}

function SelectField({
  label,
  value,
  options,
  onValueChange,
  testId,
}: {
  label: string;
  value: string;
  options: Option[];
  onValueChange: (next: string) => void;
  testId: string;
}) {
  const id = React.useId();
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value} onValueChange={onValueChange}>
        <SelectTrigger id={id} data-testid={testId} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem
              key={option.value}
              value={option.value}
              disabled={option.disabled}
            >
              {option.swatch}
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function ExactColorField({
  label,
  hint,
  checked,
  onCheckedChange,
  testId,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onCheckedChange: (next: boolean) => void;
  testId: string;
}) {
  const id = React.useId();
  const hintId = `${id}-hint`;
  return (
    <div className="flex items-start gap-2">
      <Checkbox
        id={id}
        checked={checked}
        // Only `true` is ticked; Radix may also pass "indeterminate".
        onCheckedChange={(next) => onCheckedChange(next === true)}
        aria-describedby={hintId}
        data-testid={testId}
        className="mt-0.5"
      />
      <div className="grid gap-1">
        <Label htmlFor={id}>{label}</Label>
        <p id={hintId} className="text-muted-foreground text-sm">
          {hint}
        </p>
      </div>
    </div>
  );
}

function FontField({
  label,
  value,
  fonts,
  groupLabels,
  defaultLabel,
  onValueChange,
  testId,
}: {
  label: string;
  value: string;
  fonts: readonly ThemeFontName[];
  groupLabels: Record<ThemeFontCategory, string>;
  defaultLabel: string;
  onValueChange: (next: string) => void;
  testId: string;
}) {
  const id = React.useId();
  // The shown font is always listed, so the select never has a blank value.
  const offered = THEME_FONTS.filter(
    (font) => fonts.includes(font.name) || font.name === value,
  );
  const categories: ThemeFontCategory[] = ["sans", "mono", "serif"];
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value} onValueChange={onValueChange}>
        <SelectTrigger id={id} data-testid={testId} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="default">{defaultLabel}</SelectItem>
          {categories.map((category) => {
            const group = offered.filter((font) => font.category === category);
            if (group.length === 0) return null;
            return (
              <SelectGroup key={category}>
                <SelectLabel>{groupLabels[category]}</SelectLabel>
                {group.map((font) => (
                  <SelectItem key={font.name} value={font.name}>
                    {/* Each name drawn in its own font; data, so an inline style. */}
                    <span
                      style={{
                        fontFamily: `var(${themeFontVariable(font.name)})`,
                      }}
                    >
                      {font.label}
                    </span>
                  </SelectItem>
                ))}
              </SelectGroup>
            );
          })}
        </SelectContent>
      </Select>
    </div>
  );
}

function ToggleField({
  label,
  value,
  options,
  onValueChange,
  testId,
}: {
  label: string;
  value: string;
  options: Option[];
  onValueChange: (next: string) => void;
  testId: string;
}) {
  const labelId = React.useId();
  return (
    <div className="grid gap-2">
      <Label id={labelId}>{label}</Label>
      <ToggleGroup
        type="single"
        variant="outline"
        value={value}
        // Radix sends "" when the pressed item is pressed again; the selection never clears.
        onValueChange={(next) => {
          if (next) onValueChange(next);
        }}
        aria-labelledby={labelId}
        data-testid={testId}
        className="w-full"
      >
        {options.map((option) => (
          <ToggleGroupItem
            key={option.value}
            value={option.value}
            disabled={option.disabled}
            className="flex-1"
          >
            {option.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}

/**
 * The theme options a tenant admin picks: base colour, theme, chart colour, radius, the card style, the three menu
 * options, the app shell's header and rail and sidebar and, when the app passes `fonts`, the body font, plus Shuffle, Reset and Copy CSS. Controlled: it calls `onChange` with the
 * next config and stores or applies nothing; the app renders it (`themeConfigToCss(value)` in a `<style>` tag, or
 * `applyThemeCss`) and keeps the config it wants to ship.
 */
export function ThemeConfigurator({
  value,
  onChange,
  labels,
  colorLabels,
  fonts,
  testIdPrefix = "theme-configurator",
  className,
}: ThemeConfiguratorProps) {
  const text = resolveLabels(labels);
  const testId = (part: string) => `${testIdPrefix}-${part}`;
  const css = themeConfigToCss(value);

  // Through `parseThemeConfig`, so a new base colour moves a `theme` or `chartColor` it no longer offers to itself.
  const change = (key: keyof ThemeConfig, next: string) =>
    onChange(parseThemeConfig({ ...value, [key]: next }));

  const colorOption = (name: ThemeColorName): Option => ({
    value: name,
    label: colorLabels?.[name] ?? PALETTES.get(name)?.title ?? name,
    swatch: <Swatch color={swatchColor(name)} />,
  });
  const themeOptions = themeColorsFor(value.baseColor).map(colorOption);
  const isCustom = value.theme === "custom";
  const customOption: Option = {
    value: "custom",
    label: text.custom,
    swatch: <Swatch color={isCustom ? value.customColor : undefined} />,
  };
  const isCustomBase = value.baseColor === "custom";
  const customBaseOption: Option = {
    value: "custom",
    label: text.custom,
    swatch: (
      <Swatch color={isCustomBase ? value.customBaseColor : undefined} />
    ),
  };

  const changeBaseColor = (next: string) => {
    if (next !== "custom" || value.baseColor === "custom") {
      return change("baseColor", next);
    }
    // A custom base starts from the current base colour's swatch, so the grays barely move. Its own theme (the near
    // black primary) is not offered on a custom base, so it becomes a custom theme in that same colour.
    const current = value.baseColor as BaseColorName;
    const primary = PALETTES.get(current)?.light.primary;
    const swatch = swatchColor(current);
    onChange(
      parseThemeConfig({
        ...value,
        baseColor: "custom",
        customBaseColor: (swatch && cssColorToHex(swatch)) ?? undefined,
        ...(value.theme === current
          ? {
              theme: "custom",
              customColor: (primary && cssColorToHex(primary)) ?? undefined,
            }
          : {}),
      }),
    );
  };
  const changeCustomBaseColor = (hex: string) =>
    onChange(parseThemeConfig({ ...value, customBaseColor: hex }));

  const isPrimaryChrome = value.chromeColor === "primary";
  const changeChromeColor = (next: string) => {
    const config: ThemeConfig = { ...value };
    delete config.chromeHighlight;
    if (next === "primary") config.chromeColor = "primary";
    else delete config.chromeColor;
    onChange(parseThemeConfig(config));
  };
  const changeChromeHighlight = (next: string) => {
    const config: ThemeConfig = { ...value };
    // Custom starts from the stylesheet's own highlight, a light gray.
    if (next === "custom") config.chromeHighlight = DEFAULT_CHROME_HIGHLIGHT;
    else delete config.chromeHighlight;
    onChange(parseThemeConfig(config));
  };
  const changeChromeHighlightColor = (hex: string) =>
    onChange(parseThemeConfig({ ...value, chromeHighlight: hex }));

  const changeTheme = (next: string) => {
    if (next !== "custom") return change("theme", next);
    // Custom starts from the colour the current theme shows in light mode.
    const current = PALETTES.get(value.theme)?.light.primary;
    onChange(
      parseThemeConfig({
        ...value,
        theme: "custom",
        customColor: (current && cssColorToHex(current)) ?? undefined,
      }),
    );
  };
  const changeCustomColor = (hex: string) =>
    onChange(parseThemeConfig({ ...value, customColor: hex }));
  const changeExactColor = (exact: boolean) => {
    const next: ThemeConfig = { ...value };
    if (exact) next.exactColor = true;
    else delete next.exactColor;
    onChange(parseThemeConfig(next));
  };
  const shuffle = () => {
    // The font, the header and rail, the card style, the sidebar and the link colour stay: the app chose them.
    const next: ThemeConfig = {
      ...randomThemeConfig(),
      font: value.font,
      ...(value.linkColor ? { linkColor: value.linkColor } : {}),
      ...(value.cardShadow ? { cardShadow: value.cardShadow } : {}),
      ...(value.cardBorder ? { cardBorder: value.cardBorder } : {}),
      ...(value.sidebarCollapse
        ? { sidebarCollapse: value.sidebarCollapse }
        : {}),
      ...(value.sidebarVariant ? { sidebarVariant: value.sidebarVariant } : {}),
      ...(value.sidebarSide ? { sidebarSide: value.sidebarSide } : {}),
      ...(isPrimaryChrome
        ? {
            chromeColor: value.chromeColor,
            chromeHighlight: value.chromeHighlight,
          }
        : {}),
    };
    if (isCustomBase) {
      next.baseColor = "custom";
      next.customBaseColor = value.customBaseColor;
    }
    onChange(
      isCustom
        ? parseThemeConfig({
            ...next,
            theme: "custom",
            customColor: value.customColor,
            exactColor: value.exactColor,
          })
        : parseThemeConfig(next),
    );
  };
  const radiusLabels: Record<RadiusName, string> = {
    default: text.radiusDefault,
    none: text.radiusNone,
    small: text.radiusSmall,
    medium: text.radiusMedium,
    large: text.radiusLarge,
  };
  const sidebarCollapseLabels: Record<SidebarCollapse, string> = {
    icon: text.sidebarCollapseIcon,
    offcanvas: text.sidebarCollapseOffcanvas,
    none: text.sidebarCollapseNone,
  };
  const sidebarVariantLabels: Record<SidebarVariant, string> = {
    sidebar: text.sidebarVariantSidebar,
    floating: text.sidebarVariantFloating,
    inset: text.sidebarVariantInset,
  };
  const isRightSidebar = value.sidebarSide === "right";
  const cardShadowLabels: Record<CardShadow, string> = {
    none: text.cardShadowNone,
    small: text.cardShadowSmall,
    medium: text.cardShadowMedium,
    large: text.cardShadowLarge,
  };

  return (
    <div className={cn("grid gap-4", className)}>
      <SelectField
        label={text.baseColor}
        value={value.baseColor}
        options={[...BASE_COLORS.map(colorOption), customBaseOption]}
        onValueChange={changeBaseColor}
        testId={testId("base-color")}
      />
      {isCustomBase && value.customBaseColor ? (
        <InlineColorPicker
          value={value.customBaseColor}
          onChange={changeCustomBaseColor}
          labels={{
            label: text.customBaseColor,
            area: text.customColorArea,
            hue: text.customColorHue,
            hex: text.customColorHex,
          }}
          testIdPrefix={testId("custom-base-color")}
        />
      ) : null}
      <SelectField
        label={text.theme}
        value={value.theme}
        options={[...themeOptions, customOption]}
        onValueChange={changeTheme}
        testId={testId("theme")}
      />
      {isCustom && value.customColor ? (
        <>
          <InlineColorPicker
            value={value.customColor}
            onChange={changeCustomColor}
            labels={{
              label: text.customColor,
              area: text.customColorArea,
              hue: text.customColorHue,
              hex: text.customColorHex,
            }}
            testIdPrefix={testId("custom-color")}
          />
          <ExactColorField
            label={text.exactColor}
            hint={text.exactColorHint}
            checked={value.exactColor === true}
            onCheckedChange={changeExactColor}
            testId={testId("exact-color")}
          />
        </>
      ) : null}
      <SelectField
        label={text.chartColor}
        value={value.chartColor}
        options={[
          { value: "default", label: text.chartDefault, swatch: <Swatch /> },
          ...themeOptions,
          ...(isCustom ? [customOption] : []),
        ]}
        onValueChange={(next) => change("chartColor", next)}
        testId={testId("chart-color")}
      />
      <SelectField
        label={text.radius}
        value={value.radius}
        options={RADII.map(({ name }) => ({
          value: name,
          label: radiusLabels[name],
        }))}
        onValueChange={(next) => change("radius", next)}
        testId={testId("radius")}
      />
      {/* Absent means the stylesheet's own: a small shadow and a border. */}
      <SelectField
        label={text.cardShadow}
        value={value.cardShadow ?? "small"}
        options={CARD_SHADOWS.map(({ name }) => ({
          value: name,
          label: cardShadowLabels[name],
        }))}
        onValueChange={(next) => change("cardShadow", next)}
        testId={testId("card-shadow")}
      />
      <ToggleField
        label={text.cardBorder}
        value={value.cardBorder ?? "on"}
        options={[
          { value: "on", label: text.cardBorderOn },
          { value: "off", label: text.cardBorderOff },
        ]}
        onValueChange={(next) => change("cardBorder", next)}
        testId={testId("card-border")}
      />
      <ToggleField
        label={text.menuColor}
        value={value.menuColor}
        options={[
          { value: "default", label: text.menuColorDefault },
          { value: "inverted", label: text.menuColorInverted },
        ]}
        onValueChange={(next) => change("menuColor", next)}
        testId={testId("menu-color")}
      />
      <ToggleField
        label={text.menuAppearance}
        value={value.menuAppearance}
        options={[
          { value: "solid", label: text.menuSolid },
          { value: "translucent", label: text.menuTranslucent },
        ]}
        onValueChange={(next) => change("menuAppearance", next)}
        testId={testId("menu-appearance")}
      />
      <ToggleField
        label={text.menuAccent}
        value={value.menuAccent}
        options={[
          { value: "subtle", label: text.menuSubtle },
          { value: "bold", label: text.menuBold },
        ]}
        onValueChange={(next) => change("menuAccent", next)}
        testId={testId("menu-accent")}
      />
      <ToggleField
        label={text.chromeColor}
        value={isPrimaryChrome ? "primary" : "default"}
        options={[
          { value: "default", label: text.chromeColorDefault },
          { value: "primary", label: text.chromeColorPrimary },
        ]}
        onValueChange={changeChromeColor}
        testId={testId("chrome-color")}
      />
      {isPrimaryChrome ? (
        <>
          <ToggleField
            label={text.chromeHighlight}
            value={value.chromeHighlight ? "custom" : "default"}
            options={[
              { value: "default", label: text.chromeHighlightDefault },
              { value: "custom", label: text.chromeHighlightCustom },
            ]}
            onValueChange={changeChromeHighlight}
            testId={testId("chrome-highlight")}
          />
          {value.chromeHighlight ? (
            <InlineColorPicker
              value={value.chromeHighlight}
              onChange={changeChromeHighlightColor}
              labels={{
                label: text.chromeHighlightColor,
                area: text.customColorArea,
                hue: text.customColorHue,
                hex: text.customColorHex,
              }}
              testIdPrefix={testId("chrome-highlight-color")}
            />
          ) : null}
        </>
      ) : null}
      {/* A right sidebar never uses the icon rail, so Icons is disabled there (the parser makes it Off screen). */}
      <SelectField
        label={text.sidebarCollapse}
        value={value.sidebarCollapse ?? "icon"}
        options={SIDEBAR_COLLAPSES.map((name) => ({
          value: name,
          label: sidebarCollapseLabels[name],
          disabled: isRightSidebar && name === "icon",
        }))}
        onValueChange={(next) => change("sidebarCollapse", next)}
        testId={testId("sidebar-collapse")}
      />
      <SelectField
        label={text.sidebarVariant}
        value={value.sidebarVariant ?? "sidebar"}
        options={SIDEBAR_VARIANTS.map((name) => ({
          value: name,
          label: sidebarVariantLabels[name],
        }))}
        onValueChange={(next) => change("sidebarVariant", next)}
        testId={testId("sidebar-variant")}
      />
      <ToggleField
        label={text.sidebarSide}
        value={value.sidebarSide ?? "left"}
        options={[
          { value: "left", label: text.sidebarSideLeft },
          { value: "right", label: text.sidebarSideRight },
        ]}
        onValueChange={(next) => change("sidebarSide", next)}
        testId={testId("sidebar-side")}
      />
      {fonts && fonts.length > 0 ? (
        <FontField
          label={text.font}
          value={value.font}
          fonts={fonts}
          groupLabels={{
            sans: text.fontSans,
            mono: text.fontMono,
            serif: text.fontSerif,
          }}
          defaultLabel={text.fontDefault}
          onValueChange={(next) => change("font", next)}
          testId={testId("font")}
        />
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={shuffle}
          data-testid={testId("shuffle")}
        >
          <Shuffle aria-hidden="true" />
          {text.shuffle}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onChange(DEFAULT_THEME_CONFIG)}
          data-testid={testId("reset")}
        >
          <RotateCcw aria-hidden="true" />
          {text.reset}
        </Button>
        {/* The default config needs no CSS: nothing to copy. */}
        <CopyButton
          value={css}
          disabled={css === ""}
          labels={{ copy: text.copyCss, copied: text.copied }}
          variant="outline"
          size="icon-sm"
          data-testid={testId("copy-css")}
        />
      </div>
    </div>
  );
}
