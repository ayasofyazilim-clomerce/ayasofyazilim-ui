# ThemeConfigurator

`ThemeConfigurator` from `@ayasofyazilim-clomerce/ui/custom/theme-configurator` is the panel a tenant admin uses to
pick the app's look: base colour (one of seven grays, or a custom colour), theme (the accent, or a custom colour), chart colour, radius, card shadow and border, three menu options, the app shell's header and rail, the sidebar's collapse mode, style and side, and a body font, plus Shuffle, Reset
and Copy CSS. The helpers it works with live in `@ayasofyazilim-clomerce/ui/lib/theme`.

## When to use

- An Appearance or branding page where a change re-themes the whole real app at once.
- The panel is controlled and stores nothing: it calls `onChange` with the next `ThemeConfig`. The app holds the
  draft and renders it.
- The default config (`DEFAULT_THEME_CONFIG`) produces no CSS, so an app that keeps it looks as it does today.

## Minimal example

The app keeps one `ThemeConfig` (for example in a file committed to the repository). A client provider holds the draft
and renders the `<style>` tag; the panel edits that draft:

```tsx
"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { ThemeConfigurator } from "@ayasofyazilim-clomerce/ui/custom/theme-configurator";
import {
  THEME_STYLE_ID,
  themeConfigToCss,
  type ThemeConfig,
} from "@ayasofyazilim-clomerce/ui/lib/theme";

const DraftContext = createContext<
  [ThemeConfig, (next: ThemeConfig) => void] | null
>(null);

// A client provider in the root layout; the server renders it too, so the theme is in the first paint.
export function ThemeProvider({
  config,
  children,
}: {
  config: ThemeConfig;
  children: ReactNode;
}) {
  const [draft, setDraft] = useState(config);
  const css = themeConfigToCss(draft);
  return (
    <DraftContext.Provider value={[draft, setDraft]}>
      {css && <style id={THEME_STYLE_ID} dangerouslySetInnerHTML={{ __html: css }} />}
      {children}
    </DraftContext.Provider>
  );
}

export function AppearanceSettings({ config }: { config: ThemeConfig }) {
  const [draft, setDraft] = useContext(DraftContext)!;
  return (
    <div className="grid gap-4">
      <ThemeConfigurator value={draft} onChange={setDraft} />
      <button onClick={() => setDraft(config)}>Undo changes</button>
    </div>
  );
}
```

- The CSS comes only from allow-listed config values (`themeConfigToCss` runs the config through `parseThemeConfig`
  first), which is why inner HTML is safe there.
- The id is `THEME_STYLE_ID` (`"app-theme"`). React is the only writer of the tag, so the page repaints live while the
  admin edits the draft.
- To make a change permanent, copy the config (or its CSS with Copy CSS) into the app's repository and deploy. The
  library saves nothing.
- An app that cannot render the tag itself can call `applyThemeCss(themeConfigToCss(draft))` in an effect instead; it
  keeps one `<style id>` in `<head>` and removes it for an empty string. It does nothing on the server, so the first
  paint has no theme.
- Pass a config read from a file or an API through `parseThemeConfig` first.

Translated texts go in through `labels` and `colorLabels`:

```tsx
<ThemeConfigurator
  value={draft}
  onChange={setDraft}
  labels={{ baseColor: t("Base colour"), theme: t("Theme"), reset: t("Reset") }}
  colorLabels={{ zinc: t("Zinc"), blue: t("Blue") }}
/>
```

## Props

| Prop           | Type                                      | Default                             | Notes                                                                                                                                                                                       |
| -------------- | ----------------------------------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `value`        | `ThemeConfig`                             | required                            | The config the panel shows.                                                                                                                                                                 |
| `onChange`     | `(next: ThemeConfig) => void`             | required                            | Called with the whole next config, always valid. A new base colour moves a `theme` or `chartColor` it no longer offers to itself (see Custom base colour for a custom one).                 |
| `labels`       | `Partial<ThemeConfiguratorLabels>`        | `DEFAULT_THEME_CONFIGURATOR_LABELS` | Each key on its own; the defaults are below.                                                                                                                                                |
| `colorLabels`  | `Partial<Record<ThemeColorName, string>>` | the palette titles                  | Colour names in the base colour, theme and chart colour selects ("Zinc", "Blue" …).                                                                                                         |
| `fonts`        | `readonly ThemeFontName[]`                | none                                | The fonts the app loaded (see Fonts). The Font select shows only when this is given and not empty.                                                                                          |
| `testIdPrefix` | `string`                                  | `"theme-configurator"`              | Every control gets `data-testid="<prefix>-<part>"`: `base-color`, `custom-base-color-area`, `custom-base-color-hue` and `custom-base-color-hex` (while Base colour is Custom), `theme`, `custom-color-area`, `custom-color-hue`, `custom-color-hex` and `exact-color` (while Theme is Custom), `chart-color`, `radius`, `card-shadow`, `card-border`, `menu-color`, `menu-appearance`, `menu-accent`, `chrome-color`, `chrome-highlight` (while Header and rail is Primary), `chrome-highlight-color-area`, `chrome-highlight-color-hue` and `chrome-highlight-color-hex` (while Highlight is Custom), `sidebar-collapse`, `sidebar-variant`, `sidebar-side`, `font`, `shuffle`, `reset`, `copy-css`. |
| `className`    | `string`                                  |                                     | Applied to the panel.                                                                                                                                                                       |

### Labels

| Key                 | Default           | Key               | Default       |
| ------------------- | ----------------- | ----------------- | ------------- |
| `baseColor`         | `Base colour`     | `menuSolid`       | `Solid`       |
| `theme`             | `Theme`           | `menuTranslucent` | `Translucent` |
| `chartColor`        | `Chart colour`    | `menuAccent`      | `Menu accent` |
| `chartDefault`      | `Default`         | `menuSubtle`      | `Subtle`      |
| `radius`            | `Radius`          | `menuBold`        | `Bold`        |
| `radiusDefault`     | `Default`         | `font`            | `Font`        |
| `radiusNone`        | `None`            | `fontDefault`     | `Default`     |
| `radiusSmall`       | `Small`           | `fontSans`        | `Sans`        |
| `radiusMedium`      | `Medium`          | `fontMono`        | `Mono`        |
| `radiusLarge`       | `Large`           | `fontSerif`       | `Serif`       |
| `menuColor`         | `Menu colour`     | `shuffle`         | `Shuffle`     |
| `menuColorDefault`  | `Default`         | `reset`           | `Reset`       |
| `menuColorInverted` | `Inverted`        | `copyCss`         | `Copy CSS`    |
| `menuAppearance`    | `Menu appearance` | `copied`          | `Copied`      |
| `custom`            | `Custom`          | `customColorHex`  | `Hex`         |
| `customColor`       | `Custom colour`   | `exactColor`      | `Use the exact colour everywhere` |
| `customColorArea`   | `Saturation and brightness` | `exactColorHint` | `Dark mode and links may be hard to read.` |
| `customColorHue`    | `Hue`             | `customBaseColor` | `Custom base colour` |
| `chromeColor`       | `Header and rail` | `chromeHighlightDefault` | `Default` |
| `chromeColorDefault` | `Default`        | `chromeHighlightCustom` | `Custom` |
| `chromeColorPrimary` | `Primary`        | `chromeHighlightColor` | `Highlight colour` |
| `chromeHighlight`   | `Highlight`       | `cardBorder`      | `Card border` |
| `cardShadow`        | `Card shadow`     | `cardBorderOn`    | `On`          |
| `cardShadowNone`    | `None`            | `cardBorderOff`   | `Off`         |
| `cardShadowSmall`   | `Small`           | `sidebarVariant`  | `Sidebar style` |
| `cardShadowMedium`  | `Medium`          | `sidebarVariantSidebar` | `Sidebar` |
| `cardShadowLarge`   | `Large`           | `sidebarVariantFloating` | `Floating` |
| `sidebarCollapse`   | `Sidebar collapse` | `sidebarVariantInset` | `Inset` |
| `sidebarCollapseIcon` | `Icons`         | `sidebarSide`     | `Sidebar side` |
| `sidebarCollapseOffcanvas` | `Off screen` | `sidebarSideLeft` | `Left`      |
| `sidebarCollapseNone` | `None`          | `sidebarSideRight` | `Right`      |

Copy CSS is an icon button: `copyCss` and `copied` are its `aria-label` and tooltip.

## The options

- **Base colour**: the gray family (Neutral, Stone, Zinc, Mauve, Olive, Mist, Taupe), or Custom (last), which shows a
  colour picker and draws the grays from that colour (see Custom base colour).
- **Theme**: the base colour itself, one of the 17 accents, or Custom (last). Another base colour is never offered. A
  custom base colour has no theme of its own: it offers the 17 accents and Custom. Choosing Custom starts from the current theme's light primary and shows the colour picker and the exact-colour box (see Custom colour).
- **Chart colour**: Default (the stylesheet's own chart colours), then the same list as Theme; Custom is listed only while Theme is Custom, and draws the five chart colours from the custom colour.
- **Radius**: Default (the stylesheet's own), None, Small, Medium, Large.
- **Card shadow** (None, Small, Medium, Large) and **Card border** (On or Off): the look of every `Card`. Small and On
  are the stylesheet's own. See Card style.
- **Menu colour** (Default or Inverted), **Menu appearance** (Solid or Translucent) and **Menu accent** (Subtle, or Bold
  with the primary colour on hover): rules on the dropdown, context menu, menubar and select surfaces, and on the
  comboboxes built from Popover + Command (`COMBOBOX_SURFACE`: a popover that holds a Command list, such as `Combobox`,
  `AsyncSelect`, `MultiSelect`, `Selectable`, `CountrySelector` and the table filters), and on the command palette
  (`COMMAND_DIALOG_SURFACE`: a dialog whose own child is a Command list, such as `AppShell`'s search). A plain popover
  (a date picker, an info popover) and any other dialog keep the stylesheet's look.
- **Header and rail**: Default (the stylesheet's colours), or Primary, which fills `AppShell`'s header and rail with
  the primary colour and shows **Highlight** (Default, or Custom with a colour picker). See Header and rail colour.
- **Sidebar collapse** (Icons, Off screen, None), **Sidebar style** (Sidebar, Floating, Inset) and **Sidebar side**
  (Left or Right): how `AppShell`'s sidebar behaves. Icons, Sidebar and Left are today's. While Right is chosen, Icons
  is disabled, and choosing Right switches Icons to Off screen. Choosing Left again keeps Off screen (the config does
  not remember the earlier mode); pick Icons to get the icon rail back. See Sidebar.
- **Font**: Default (the app's own font), then the `fonts` the app passes, grouped Sans, Mono and Serif, each name
  drawn in its own font. Font names are proper names and are not translated. See Fonts.
- **Shuffle** calls `onChange` with a random valid config (it keeps the chosen font, the header and rail with their highlight, the card style, the sidebar options, `linkColor`, a custom base colour with its `customBaseColor`, and a custom theme with its `customColor` and `exactColor`), **Reset** with `DEFAULT_THEME_CONFIG`, and **Copy CSS**
  copies `themeConfigToCss(value)` to paste into an app's own `globals.css` (disabled for the default config, which
  needs no CSS).

## Custom colour

Choosing Custom in Theme lets the admin pick any primary colour, for a brand that is not among the accents. One
colour is stored: `customColor`, a `"#rrggbb"` hex, in the config. The panel edits it with a picker (saturation and
brightness area, hue slider and a hex field).

```ts
{ ...DEFAULT_THEME_CONFIG, theme: "custom", customColor: "#14213d" }
// optionally: exactColor: true
```

From that one colour `themeConfigToCss` sets `--primary`, `--primary-foreground`, `--sidebar-primary`,
`--sidebar-primary-foreground` and `--link` in light and dark, plus `--chart-1` … `--chart-5` when Chart colour is
Custom. Readability rules adjust the colour unless `exactColor` is on (links can also take a colour of their own, see Link colour):

- In dark mode the primary is lightened until it reaches 3:1, and the link colour until it reaches 4.5:1, against the
  lighter of the dark page and the dark card, so both read on cards, popovers and the sidebar too.
- In light mode the link colour is darkened until it reaches 4.5:1 against the page. The light primary is the colour as
  picked.

The text on a primary button (and on the sidebar's primary) is near-white or near-black, whichever reads better (pure white or black when neither reaches 4.5:1), also with `exactColor` on.

`exactColor: true` (the box "Use the exact colour everywhere") turns the colour adjustments off: the primary, the sidebar
primary and the link are the colour as picked in both modes, and a dark or light brand colour may be hard to read. Only
the button text rule and the chart colours stay as they were.

The saved shape: `customColor` exists only while `theme` is `"custom"` and must be a valid `#rrggbb`; `exactColor` only
as `true`, and only while custom; `chartColor: "custom"` only with a custom theme. `parseThemeConfig` drops or repairs
anything else (a custom theme without a valid colour falls back to the base colour) and never throws.

Known limit: ten places colour text or small marks with `text-primary` instead of `link`: Button's `link` variant,
master-data-grid link cells, the link hover in `Empty`, `Field` and `Item`, the section-layout-v2 title, the radio dot,
select-tabs, the email-input highlight and the annotated-document-viewer outlines. They keep the exact colour, so a
light brand colour (a yellow) can be hard to read on a white page. Moving them to `link` is a follow-up.

## Custom base colour

Choosing Custom in Base colour lets the admin tint the grays (the page, cards, popovers, muted surfaces, borders,
inputs, rings and the sidebar, and their text) with any colour, for a brand whose neutrals are not among the seven. One
colour is stored: `customBaseColor`, a `"#rrggbb"` hex. The panel edits it with the same picker as the custom theme.

```ts
{ ...DEFAULT_THEME_CONFIG, baseColor: "custom", customBaseColor: "#172554", theme: "custom", customColor: "#172554" }
```

How the grays are drawn (`customBaseVars` in `@ayasofyazilim-clomerce/ui/lib/theme-custom-color`):

- Every token Neutral draws as a gray keeps Neutral's lightness and takes the colour's hue. The chroma peaks at mid
  lightness and falls to 0 towards white and black, capped at 0.05 (about Tailwind's slate), so the light page and
  cards stay white and the dark page is a deep tint. A colour with less chroma tints less: a gray, white or black gives
  Neutral's grays. Only the hue and chroma count, so a navy and a pale blue of the same hue give the same grays.
- Neutral's coloured and see-through tokens stay as they are: `destructive`, the dark `sidebar-primary`, and the dark
  borders and inputs (white at 10 and 15%).
- Every text token reaches 4.5:1 (WCAG AA) on each surface it sits on, in both modes: `foreground` and
  `muted-foreground` on the page, cards, popovers, muted, secondary, accent and the sidebar, and each `*-foreground` on
  its own surface. Where the tint costs contrast the text is shaded. In light mode `muted-foreground` is always a
  little darker than Neutral's, which reaches only 4.34:1 on `muted`.
- No chart colours and no radius: those come from Chart colour and Radius as usual.

With a custom base colour:

- **Theme** offers the 17 accents and Custom (`themeColorsFor("custom")` gives the accents). There is no "base colour
  itself" theme. When the panel switches to Custom from a named base whose own theme was chosen, the theme becomes
  Custom in that base's light primary, so the page does not jump. In a config, any theme a custom base does not offer
  (a base colour name, an unknown value, or Custom without a valid `customColor`) becomes Custom in the base colour
  itself: `customColor` = `customBaseColor`.
- **Chart colour** offers Default, the accents and, with a custom theme, Custom. A base colour name becomes Default.
- A custom primary is measured against the derived page and card, so the readability rules of Custom colour hold.
- Switching to Custom starts from the current base colour's swatch (its light `muted-foreground`), so the grays barely
  move until the admin picks a colour.

The saved shape: `customBaseColor` exists only while `baseColor` is `"custom"` and must be a valid `#rrggbb` (`#rgb` is
widened, upper case lowered). `parseThemeConfig` falls back to the default base colour when it is missing or invalid,
and drops it under a named base colour. A config without it renders exactly as before.

## Link colour

`linkColor`, an optional `"#rrggbb"` in the config, sets the colour of links (`--link`, so every `text-link` element) on
its own, whatever the theme is: Custom, Neutral or a named colour. Without it the link follows the theme (the custom
colour, the accent's primary, or the stylesheet's own blue). The panel has no control for it: put it in the config, and
the panel keeps it while the admin edits the rest (Reset drops it, as it drops everything).

```ts
{ ...DEFAULT_THEME_CONFIG, theme: "custom", customColor: "#14213d", linkColor: "#1d4ed8" }
```

**Use it when the brand colour is close to the text colour.** A very dark brand colour gives links that read well
against the page but look like the text around them: `#14213d` is far above 4.5:1 on white and close to the body text.
A good target is 3:1 between the link colour and `--foreground`, next to the 4.5:1 against the background. The library
does not fall back to blue on its own, since an app may want its links in the brand colour.

- In light mode it is darkened until it reaches 4.5:1 against the page. In dark mode it is lightened until it reaches
  4.5:1 against the lightest of the dark page, the dark card and the dark `muted`, so it also reads on hovered, selected
  and muted rows. `exactColor` is about the primary and does not switch this off.
- A `customColor`'s own link is measured in dark mode against the page and the card only, so it can fall to about 3.8:1
  on `muted`. Set `linkColor` (to the same colour, if you like) to avoid that.
- An inverted menu takes the other mode's link colour, so it reads on the menu's surface. Setting `linkColor` fixes the
  inverted menu for a Neutral or named theme, which without it keeps the page's link colour there (about 3.4:1 in light
  mode and 3.2:1 in dark mode with the stylesheet's own). A custom theme already brings the other mode's.
- Limits of the 4.5:1. In light mode it is measured on the page only, so a `linkColor` can fall below it on hovered,
  selected and muted rows (4.00:1 at worst), on an edited grid row (4.16:1) and on the sidebar (4.29:1). In dark mode an
  edited grid row (`bg-warning/10`) on a card can be lighter than `muted` (4.35:1 at worst).
- The filled header and rail have no link colour of their own: a `text-link` element placed there takes the page's.

The saved shape: `linkColor` exists only as a valid hex (`#rgb` is widened, upper case lowered); `parseThemeConfig`
drops anything else. A config without it renders exactly as before.

## Header and rail colour

Header and rail = Primary fills `AppShell`'s header and rail with the theme's primary colour, for a product whose frame
carries its brand. It sets `chromeColor: "primary"` in the config; the CSS then holds the filled chrome's tokens (see
AppShell, Filled chrome). The colours come from the theme, so a new theme or custom colour moves them too:

```ts
{ ...DEFAULT_THEME_CONFIG, theme: "custom", customColor: "#172554", chromeColor: "primary", chromeHighlight: "#eab308" }
```

- **The fill** (`--chrome`) is the light primary, in both modes: the header keeps the brand colour in dark mode too.
  Its text (`--chrome-foreground`) is near-white or near-black, whichever reads better. An app that wants another
  fill in dark mode sets `--chrome` and `--chrome-rail` in its own CSS, under a selector stronger than the theme's
  `:root:root`, such as `html.dark:root`.
- **The rail** (`--chrome-rail`) is the fill 25% darker. A light fill, where darker would read worse, leaves the rail
  on `--chrome`.
- **The highlight** (the line under the header, the current entry): Default keeps the stylesheet's light gray for the
  current entry, and draws the line (`--chrome-line`) as the fill at half strength over the page area, a soft edge.
  Custom stores `chromeHighlight`, a `"#rrggbb"`, which colours both; its text is the fill when that reaches 4.5:1 on
  it (navy on gold), else near-white or near-black.
- **The page area** (`--chrome-canvas`) is the base colour's `muted` in light mode, so cards stand out from it, and
  the page itself in dark mode.

The config does not switch the shell on its own: the app passes `chrome="filled"` to `AppShell` (or sets
`data-app-shell-chrome="filled"` on an element around it) when `config.chromeColor === "primary"`. It fills the header
and, in the rail layout, the rail; in the tree layout, the whole sidebar.

The saved shape: `chromeColor` exists only as `"primary"` (`parseThemeConfig` drops anything else), and
`chromeHighlight` only with it, as a valid hex (`#rgb` is widened, upper case lowered). A config without them renders
exactly as before.

## Card style

`Card` draws its shadow and border width from two tokens that `globals.css` defaults to the stylesheet's own look:
`--card-shadow` (Tailwind's `shadow-sm`) and `--card-border-width` (`1px`). The card's classes are
`shadow-(--card-shadow)` and `border-(length:--card-border-width)`.

| Option | Config | CSS (light block, both modes) |
| --- | --- | --- |
| Card shadow: None | `cardShadow: "none"` | `--card-shadow:0 0 #0000` |
| Card shadow: Small | (absent) | nothing |
| Card shadow: Medium | `cardShadow: "medium"` | `--card-shadow:` Tailwind's `shadow-md`, written out |
| Card shadow: Large | `cardShadow: "large"` | `--card-shadow:` Tailwind's `shadow-lg`, written out |
| Card border: On | (absent) | nothing |
| Card border: Off | `cardBorder: "off"` | `--card-border-width:0px` |

The shadows are written out rather than `var(--shadow-md)`, since an app's build may leave out a theme variable it
never uses. Both tokens go in the light block (`:root:root`); the dark block does not override them.

A card's own classes still win: tailwind-merge files the token classes with the shadows and border widths, so
`<Card className="shadow-none border-0">` drops them. A `print:` override, a `ring-*` and a border colour apply next to
them; the token shadow goes through `--tw-shadow`, so a ring still composes with it.

The saved shape: `cardShadow` exists only as `"none"`, `"medium"` or `"large"`, and `cardBorder` only as `"off"`
(`parseThemeConfig` drops anything else). A config without them renders exactly as before.

## Sidebar

The three sidebar options are layout, not colour: `themeConfigToCss` writes nothing for them. The app reads them from
the config and passes them to `AppShell`, as it does with `chromeColor`:

```tsx
<AppShell
  sidebarCollapse={config.sidebarCollapse}
  sidebarVariant={config.sidebarVariant}
  sidebarSide={config.sidebarSide}
  …
/>
```

| Option | Config | AppShell |
| --- | --- | --- |
| Sidebar collapse: Icons | (absent) | collapses to the icon rail, as today |
| Sidebar collapse: Off screen | `sidebarCollapse: "offcanvas"` | slides off the screen; the header button brings it back |
| Sidebar collapse: None | `sidebarCollapse: "none"` | always open on a desktop; the phone sheet stays |
| Sidebar style: Sidebar | (absent) | as today |
| Sidebar style: Floating | `sidebarVariant: "floating"` | a rounded, outlined panel (tree layout only) |
| Sidebar style: Inset | `sidebarVariant: "inset"` | the page sits in a rounded panel next to the sidebar (tree layout only) |
| Sidebar side: Left | (absent) | as today |
| Sidebar side: Right | `sidebarSide: "right"` | the sidebar on the right |

- **A right sidebar never uses the icon rail.** Its right edge stays put while it shrinks, so its icons could not stay
  still. `parseThemeConfig` turns a right sidebar without a collapse mode into `"offcanvas"`, and the configurator
  disables Icons while Right is chosen.
- **Style** applies to the tree layout only, and not with None. The rail layout and the None sidebar ignore it. The
  configurator shows it anyway, so a config can move between layouts.

The saved shape: `sidebarCollapse` exists only as `"offcanvas"` or `"none"`, `sidebarVariant` only as `"floating"` or
`"inset"`, and `sidebarSide` only as `"right"`. A config without them renders exactly as before.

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

- Expecting the panel to change the page. It only calls `onChange`; the app renders the draft with
  `themeConfigToCss`.
- Leaving an unsaved draft painted. When the admin discards or leaves the page, set the draft back to the app's
  config.
- Passing `fonts` for fonts the app did not load. Each name needs its `--font-<name>` variable declared, or the
  option shows in the surrounding font (and the page uses only the local or system fallback).
- Passing a config read from a file or an API straight in. Run it through `parseThemeConfig`, which fixes unknown values
  and a theme or chart colour that does not fit the base colour.
