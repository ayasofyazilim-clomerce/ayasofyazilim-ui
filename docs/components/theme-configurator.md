# ThemeConfigurator

`ThemeConfigurator` from `@ayasofyazilim-clomerce/ui/custom/theme-configurator` is the panel a tenant admin uses to
pick the app's look: base colour, theme (the accent), chart colour, radius, three menu options and a body font, plus Shuffle, Reset
and Copy CSS. The helpers it works with live in `@ayasofyazilim-clomerce/ui/lib/theme`.

## When to use

- An Appearance or branding page where a change re-themes the whole real app at once.
- The panel is controlled and stores nothing: it calls `onChange` with the next `ThemeConfig`. The app holds the
  draft, applies it with `applyThemeCss(themeConfigToCss(draft))` and saves it with `toStoredTheme(draft)`.
- The default config (`DEFAULT_THEME_CONFIG`) produces no CSS, so an app that never saves a theme looks as it does
  today.

## Minimal example

```tsx
"use client";

import { useEffect, useState } from "react";
import { Button } from "@ayasofyazilim-clomerce/ui/components/button";
import { ThemeConfigurator } from "@ayasofyazilim-clomerce/ui/custom/theme-configurator";
import {
  DEFAULT_THEME_CONFIG,
  applyThemeCss,
  parseStoredTheme,
  themeConfigToCss,
  toStoredTheme,
  type ThemeConfig,
} from "@ayasofyazilim-clomerce/ui/lib/theme";

const STORAGE_KEY = "app-theme";

function savedConfig(): ThemeConfig {
  if (typeof localStorage === "undefined") return DEFAULT_THEME_CONFIG;
  return (
    parseStoredTheme(localStorage.getItem(STORAGE_KEY))?.config ??
    DEFAULT_THEME_CONFIG
  );
}

export function AppearanceSettings() {
  const [saved, setSaved] = useState(savedConfig);
  const [draft, setDraft] = useState(saved);

  // Every change re-themes the whole app at once; leaving the page goes back to the saved theme.
  useEffect(() => {
    applyThemeCss(themeConfigToCss(draft));
    return () => applyThemeCss(themeConfigToCss(saved));
  }, [draft, saved]);

  function save() {
    localStorage.setItem(STORAGE_KEY, toStoredTheme(draft));
    setSaved(draft);
  }

  return (
    <div className="grid gap-4">
      <ThemeConfigurator value={draft} onChange={setDraft} />
      <div className="flex gap-2">
        <Button onClick={save}>Save</Button>
        <Button variant="outline" onClick={() => setDraft(saved)}>
          Discard
        </Button>
      </div>
    </div>
  );
}
```

`savedConfig` reads `localStorage`, so render this component in the browser only (for example through `next/dynamic`
with `ssr: false`, from a client component). Prerendered on the server, it would show the default config, and the
selects would not match after hydration.

Translated texts go in through `labels` and `colorLabels`:

```tsx
<ThemeConfigurator
  value={draft}
  onChange={setDraft}
  labels={{ baseColor: t("Base colour"), theme: t("Theme"), reset: t("Reset") }}
  colorLabels={{ zinc: t("Zinc"), blue: t("Blue") }}
/>
```

## The stored value

`toStoredTheme(config)` returns the JSON string to store; `parseStoredTheme(raw)` reads it back (or gives `null` for
anything else). The shape is versioned, so it can later move to a backend setting unchanged:

```json
{
  "version": 1,
  "config": {
    "version": 1,
    "baseColor": "zinc",
    "theme": "blue",
    "chartColor": "blue",
    "radius": "large",
    "menuColor": "default",
    "menuAppearance": "solid",
    "menuAccent": "subtle",
    "font": "default"
  },
  "css": ":root:root{--background:…}\n:root.dark{--background:…}"
}
```

`css` is what `themeConfigToCss(config)` returned when it was saved: a light block (`:root:root`), a dark block
(`:root.dark`), the menu rules and, for a chosen font, one body rule. Both blocks beat the stylesheet's own `:root` and `.dark`, so light, dark and the
theme switch keep working.

## The pre-paint script

While the theme lives in `localStorage`, the server cannot render it. `themeBootScript(storageKey)` returns the
source of a tiny inline script that copies the stored `css` into `<style id="app-theme">` before the first paint, so a
reload does not flash the default theme:

```tsx
// app/layout.tsx
import { themeBootScript } from "@ayasofyazilim-clomerce/ui/lib/theme";

<head>
  <script dangerouslySetInnerHTML={{ __html: themeBootScript("app-theme") }} />
</head>;
```

- The script reads the stored `css` and does not generate it, so it stays tiny and holds no palettes. It writes only a
  stored value with `version` 1 and a non-empty `css`, and never throws.
- The style tag's id is `THEME_STYLE_ID` (`"app-theme"`); `applyThemeCss` and `themeBootScript` take another id as
  their last argument.
- After hydration, regenerate the CSS from the stored config (`applyThemeCss(themeConfigToCss(config))`) and store it
  again (`toStoredTheme(config)`), so a palette change in a newer library version reaches themes saved before it.
- With a Content-Security-Policy, the inline script needs its nonce.

## Props

| Prop           | Type                                      | Default                             | Notes                                                                                                                                                                                       |
| -------------- | ----------------------------------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `value`        | `ThemeConfig`                             | required                            | The config the panel shows.                                                                                                                                                                 |
| `onChange`     | `(next: ThemeConfig) => void`             | required                            | Called with the whole next config, always valid. A new base colour moves a `theme` or `chartColor` it no longer offers to itself.                                                           |
| `labels`       | `Partial<ThemeConfiguratorLabels>`        | `DEFAULT_THEME_CONFIGURATOR_LABELS` | Each key on its own; the defaults are below.                                                                                                                                                |
| `colorLabels`  | `Partial<Record<ThemeColorName, string>>` | the palette titles                  | Colour names in the base colour, theme and chart colour selects ("Zinc", "Blue" …).                                                                                                         |
| `fonts`        | `readonly ThemeFontName[]`                | none                                | The fonts the app loaded (see Fonts). The Font select shows only when this is given and not empty.                                                                                          |
| `testIdPrefix` | `string`                                  | `"theme-configurator"`              | Every control gets `data-testid="<prefix>-<part>"`: `base-color`, `theme`, `chart-color`, `radius`, `menu-color`, `menu-appearance`, `menu-accent`, `font`, `shuffle`, `reset`, `copy-css`. |
| `className`    | `string`                                  |                                     | Applied to the panel.                                                                                                                                                                       |

### Labels

| Key                 | Default        | Key               | Default           |
| ------------------- | -------------- | ----------------- | ----------------- |
| `baseColor`         | `Base colour`  | `menuAppearance`  | `Menu appearance` |
| `theme`             | `Theme`        | `menuSolid`       | `Solid`           |
| `chartColor`        | `Chart colour` | `menuTranslucent` | `Translucent`     |
| `chartDefault`      | `Default`      | `menuAccent`      | `Menu accent`     |
| `radius`            | `Radius`       | `menuSubtle`      | `Subtle`          |
| `radiusDefault`     | `Default`      | `menuBold`        | `Bold`            |
| `radiusNone`        | `None`         | `shuffle`         | `Shuffle`         |
| `radiusSmall`       | `Small`        | `reset`           | `Reset`           |
| `radiusMedium`      | `Medium`       | `copyCss`         | `Copy CSS`        |
| `radiusLarge`       | `Large`        | `copied`          | `Copied`          |
| `menuColor`         | `Menu colour`  |                   |                   |
| `menuColorDefault`  | `Default`      |                   |                   |
| `menuColorInverted` | `Inverted`     | `font`            | `Font`            |
|                     |                | `fontDefault`     | `Default`         |
|                     |                | `fontSans`        | `Sans`            |
|                     |                | `fontMono`        | `Mono`            |
|                     |                | `fontSerif`       | `Serif`           |

Copy CSS is an icon button: `copyCss` and `copied` are its `aria-label` and tooltip.

## The options

- **Base colour**: the gray family (Neutral, Stone, Zinc, Mauve, Olive, Mist, Taupe).
- **Theme**: the base colour itself or one of the 17 accents. Another base colour is never offered.
- **Chart colour**: Default (the stylesheet's own chart colours), then the same list as Theme.
- **Radius**: Default (the stylesheet's own), None, Small, Medium, Large.
- **Menu colour** (Default or Inverted), **Menu appearance** (Solid or Translucent) and **Menu accent** (Subtle, or Bold
  with the primary colour on hover): rules on the dropdown, context menu, menubar and select surfaces.
- **Font**: Default (the app's own font), then the `fonts` the app passes, grouped Sans, Mono and Serif, each name
  drawn in its own font. Font names are proper names and are not translated. See Fonts.
- **Shuffle** calls `onChange` with a random valid config (it keeps the chosen font), **Reset** with `DEFAULT_THEME_CONFIG`, and **Copy CSS**
  copies `themeConfigToCss(value)` to paste into an app's own `globals.css` (disabled for the default config, which
  needs no CSS).

## Fonts

The library ships no font files and loads nothing. The app loads each font it offers and declares it as the CSS
variable `--font-<name>` on `<body>` or above, where `<name>` is the kebab-case name from `THEME_FONTS` (`inter`,
`source-sans-3`, `eb-garamond` …; `themeFontVariable(name)` gives the variable). Then it passes the names as `fonts`.
With Next.js and `next/font`:

```tsx
// app/fonts.ts
import { Inter, Lora } from "next/font/google";

const inter = Inter({
  subsets: ["latin", "latin-ext"],
  variable: "--font-inter",
  display: "swap",
  preload: false,
});
const lora = Lora({
  subsets: ["latin", "latin-ext"],
  variable: "--font-lora",
  display: "swap",
  preload: false,
});

export const fontClasses = `${inter.variable} ${lora.variable}`;
```

```tsx
// app/layout.tsx: <body className={fontClasses}>

<ThemeConfigurator
  value={draft}
  onChange={setDraft}
  fonts={["inter", "lora"]}
/>
```

A chosen font adds one unlayered rule after the colour and menu rules, for example for Inter:

```css
:root:root body {
  --font-sans: var(--font-inter, "Inter"), ui-sans-serif, system-ui, sans-serif;
  font-family: var(--font-sans);
}
```

It beats a `next/font` variable class on `<body>`; text inherits the font and `font-sans` utilities read the
overridden variable. If the variable is missing, the page falls back to a locally installed copy of the font, then to
the category's system font (sans, mono or serif). `"default"` emits nothing.

An app that passes no `fonts` (or an empty list) shows no Font select. A `value.font` that is not in `fonts` is still
listed, so the select never shows a blank value.

## Common mistakes

- Expecting the panel to change the page. It only calls `onChange`; the app applies the draft with `applyThemeCss`.
- Storing only the config. The pre-paint script needs the `css` too: store `toStoredTheme(config)`.
- Leaving an unsaved draft painted. When the admin discards or leaves the page, apply the saved theme again (the
  example's effect cleanup does this).
- Passing `fonts` for fonts the app did not load. Each name needs its `--font-<name>` variable declared, or the
  option shows (and the page uses) only the local or system fallback.
- Passing a config read from storage or an API straight in. Run it through `parseThemeConfig` (or read it with
  `parseStoredTheme`), which fixes unknown values and a theme or chart colour that does not fit the base colour.
