"use client";

import * as React from "react";
import { RotateCcw, Shuffle } from "lucide-react";
import { Button } from "@ayasofyazilim-clomerce/ui/components/button";
import { Label } from "@ayasofyazilim-clomerce/ui/components/label";
import {
  Select,
  SelectContent,
  SelectItem,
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
  DEFAULT_THEME_CONFIG,
  RADII,
  parseThemeConfig,
  randomThemeConfig,
  themeColorsFor,
  themeConfigToCss,
  type RadiusName,
  type ThemeColorName,
  type ThemeConfig,
} from "@ayasofyazilim-clomerce/ui/lib/theme";
import { THEME_PALETTES } from "@ayasofyazilim-clomerce/ui/lib/theme-palettes";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";

export interface ThemeConfiguratorLabels {
  baseColor: string;
  theme: string;
  chartColor: string;
  chartDefault: string;
  radius: string;
  radiusDefault: string;
  radiusNone: string;
  radiusSmall: string;
  radiusMedium: string;
  radiusLarge: string;
  menuColor: string;
  menuColorDefault: string;
  menuColorInverted: string;
  menuAppearance: string;
  menuSolid: string;
  menuTranslucent: string;
  menuAccent: string;
  menuSubtle: string;
  menuBold: string;
  shuffle: string;
  reset: string;
  copyCss: string;
  copied: string;
}

export const DEFAULT_THEME_CONFIGURATOR_LABELS: ThemeConfiguratorLabels = {
  baseColor: "Base colour",
  theme: "Theme",
  chartColor: "Chart colour",
  chartDefault: "Default",
  radius: "Radius",
  radiusDefault: "Default",
  radiusNone: "None",
  radiusSmall: "Small",
  radiusMedium: "Medium",
  radiusLarge: "Large",
  menuColor: "Menu colour",
  menuColorDefault: "Default",
  menuColorInverted: "Inverted",
  menuAppearance: "Menu appearance",
  menuSolid: "Solid",
  menuTranslucent: "Translucent",
  menuAccent: "Menu accent",
  menuSubtle: "Subtle",
  menuBold: "Bold",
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
  /** Prefix of every control's `data-testid`, e.g. `theme-configurator-base-color`. */
  testIdPrefix?: string;
  className?: string;
}

type Option = { value: string; label: string; swatch?: React.ReactNode };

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
            <SelectItem key={option.value} value={option.value}>
              {option.swatch}
              {option.label}
            </SelectItem>
          ))}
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
 * The theme options a tenant admin picks: base colour, theme, chart colour, radius and the three menu options, plus
 * Shuffle, Reset and Copy CSS. Controlled: it calls `onChange` with the next config and stores or applies nothing; the
 * app applies it (`applyThemeCss(themeConfigToCss(value))`) and saves it (`toStoredTheme`).
 */
export function ThemeConfigurator({
  value,
  onChange,
  labels,
  colorLabels,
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
  const radiusLabels: Record<RadiusName, string> = {
    default: text.radiusDefault,
    none: text.radiusNone,
    small: text.radiusSmall,
    medium: text.radiusMedium,
    large: text.radiusLarge,
  };

  return (
    <div className={cn("grid gap-4", className)}>
      <SelectField
        label={text.baseColor}
        value={value.baseColor}
        options={BASE_COLORS.map(colorOption)}
        onValueChange={(next) => change("baseColor", next)}
        testId={testId("base-color")}
      />
      <SelectField
        label={text.theme}
        value={value.theme}
        options={themeOptions}
        onValueChange={(next) => change("theme", next)}
        testId={testId("theme")}
      />
      <SelectField
        label={text.chartColor}
        value={value.chartColor}
        options={[
          { value: "default", label: text.chartDefault, swatch: <Swatch /> },
          ...themeOptions,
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
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onChange(randomThemeConfig())}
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
