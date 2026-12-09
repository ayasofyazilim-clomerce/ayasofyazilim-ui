# Theme configurator: design

Status: draft, waiting for approval. Spans two repositories: this library (the configurator) and core-web (the page
that uses it). The implementation plan follows this document once it is approved.

## Intent

A tenant admin picks the app's brand look the way shadcn's `/create` page lets you pick a design system: base colour,
accent, chart colours, radius and menu style. Every product built from the core-web template gets it.

**For now** the choice is saved in the admin's browser (`localStorage`). **Later** it becomes a tenant setting on
the backend, and the server renders it for every user of that tenant. The design keeps that later step small: the
saved value and the CSS it produces are the same in both phases. Only where the value is read from changes.

## Goals

- A configurator panel with the options that can change live (they are CSS variables, not component code):
  - **Base colour**: the gray family. Neutral, Stone, Zinc, Mauve, Olive, Mist, Taupe.
  - **Theme**: the accent. The chosen base itself, or one of Amber, Blue, Cyan, Emerald, Fuchsia, Green, Indigo, Lime,
    Orange, Pink, Purple, Red, Rose, Sky, Teal, Violet, Yellow.
  - **Chart colour**: Default (today's chart colours), then the same list as Theme.
  - **Radius**: Default (today's 0.625rem), None (0rem), Small (0.45rem), Medium (0.625rem), Large (0.875rem).
  - **Menu colour**: Default or Inverted. **Menu appearance**: Solid or Translucent.
  - **Menu accent**: Subtle (hover uses the accent gray) or Bold (hover uses the primary colour).
  - **Actions**: Shuffle (a random valid combination), Reset (back to the default), Copy CSS (everything `themeConfigToCss`
    returns: the `:root` and `.dark` blocks and the menu rules, to paste into an app's own `globals.css`).
- A change shows at once across the real app (sidebar, header, page, menus), in light and dark.
- A saved theme survives a reload, with no flash of the default theme first.
- The saved value is a small versioned JSON object that can move to a backend setting unchanged.
- Every library component follows the theme: no chrome keeps a fixed colour or a fixed corner radius that the
  configurator cannot reach (see "Library: components that ignore the theme").

## Non-goals (v1)

- shadcn's **Style** (Vega, Nova …) and **Icon library**: they change component markup and imports, so they cannot
  switch at run time.
- **A heading font**: one body font only (see "Amendment 2026-12-09"); shadcn's separate Heading picker is a later
  addition.
- **Backend storage and tenant-wide effect.** v1 shows the theme only in the browser it was saved in.
- **Per-user themes**, **custom brand colours** (a hex picker) and **lock buttons** per option.
- **A preview gallery inside the library** like `/create`'s sample cards. The real app is the preview; core-web's page
  adds a sample dashboard built from its own parts (see "Amendment 2026-12-09").
- **Signed-out pages** (login, register, reset password) keep the default theme: the tenant is not known until the
  user signs in. Branding them comes with the backend step.

## Anti-goals (failure even if it "works")

- Dark mode breaks, or the light/dark/system switch stops working.
- Every page load paints the default theme, then switches colours.
- Untouched settings change today's look. The default configuration must render exactly what apps show today.
- Tenant-specific code paths or hard-coded tenant ids.
- Hard-coded user-facing text, in the library or in core-web.

## Constraints

- **Library** (`AGENTS.md`): every module is its own subpath export (`pnpm exports`); every label is an optional prop
  with an English default; theme tokens only, no palette classes for chrome; a test for every behaviour; public MIT
  repository; releases go through a `chore(release)` PR and an owner-pushed `ui-v<version>` tag.
- **core-web** (`AGENTS.md`): the page sits under `(main)/(core)/`; texts in `language-data/core/*` for every locale
  (`en`, `tr` today); `data-testid` on every interactive element; the page checks its policy on the server with
  `isUnauthorized`; the library pin is bumped in both `apps/web` and `packages/ui`.
- The library's theme is one set of CSS variables in `src/styles/globals.css` (`:root` and `.dark`), wired to
  Tailwind through `@theme inline`, so a utility like `bg-popover` reads `var(--popover)` directly. Overriding a
  variable on `:root`, `.dark` or a single element re-colours everything that uses it.
- core-web has no Content-Security-Policy today, so an inline `<style>` and a small inline `<script>` are allowed. If
  one is added later, both need its nonce.

## Approaches considered

| | How | Trade-off |
|---|---|---|
| **A. Theme as data, CSS generated** (chosen) | The library holds the palettes as data and turns a saved choice into one `<style>` with `:root{…}` and `.dark{…}` | Small saved value; the server can render the same CSS later, with no flash; a custom brand colour later is a small addition. Needs a small pre-paint script while the value lives in `localStorage`. |
| B. Static preset CSS | Every preset ships as CSS, picked by attributes such as `<html data-base="zinc">` | Simplest script, no generated CSS. Every app downloads all presets (est. 30 to 50 KB); custom colours later mean a rework. |
| C. `style.setProperty` on `<html>` | Set each variable inline | Rejected: an inline style beats `.dark`, so dark mode breaks. |

The person chose **A** on 2026-12-08.

## Decided by the person

- Audience: **a tenant admin sets the tenant's brand**, not a per-user preference.
- Options: the **live-capable set** above (no Style or Icon library). On 2026-12-09, after trying the page, the person
  added a **body font** option with shadcn's 26 fonts (body font only, no heading font) and asked for a **sample
  dashboard** on the page (stat cards, charts, the core table, a small form) instead of the small sample card.
- Preview: **apply to the real app**, not a separate gallery.
- Where: the configurator lives in **this library**; core-web gets the page.
- Storage: **`localStorage` for now**.
- Components: **library components with a fixed colour, radius and the like are fixed to follow the theme** too.

## The design

### Saved value

```json
{ "version": 1, "baseColor": "zinc", "theme": "blue", "chartColor": "blue",
  "radius": "large", "menuColor": "default", "menuAppearance": "solid", "menuAccent": "subtle" }
```

Defaults: `baseColor: "neutral"`, `theme: "neutral"`, `chartColor: "default"`, `radius: "default"`,
`menuColor: "default"`, `menuAppearance: "solid"`, `menuAccent: "subtle"`. The library's `globals.css` is shadcn's
neutral palette apart from the chart colours, so these defaults are today's look.

`parseThemeConfig(value: unknown): ThemeConfig` accepts anything (a stored string, a backend payload) and returns a
valid config: unknown or missing fields fall back to their defaults, one field at a time. `theme` and `chartColor` must
be the base colour or an accent; another base gray is invalid (as on shadcn).

### Library: new modules

| Module | What |
|---|---|
| `lib/theme` | `ThemeConfig`, `DEFAULT_THEME_CONFIG`, the option lists (`BASE_COLORS`, `THEME_COLORS`, `RADII`, …), `parseThemeConfig`, `themeConfigToCss(config): string`, `randomThemeConfig()`. No React, server-safe. |
| `lib/theme-palettes` (or inside `lib/theme`) | The palette data: light and dark variables for the 7 base colours and 17 accents, copied from shadcn's `apps/v4/registry/themes.ts` at commit `c666d3cf934de461faf5ebfb24717cf06ab3bbd5` (MIT), with the source and licence in a header comment. Never typed from memory. |
| `custom/theme-configurator` | `<ThemeConfigurator value onChange labels? />`: the panel. Controlled: it never stores anything. Built from the library's primitives, with colour swatches next to each name. |
| `lib/theme` | `applyThemeCss(css, id = "app-theme")`: writes the CSS into one `<style id>` in `<head>` (creates it if missing, removes it for `""`); `toStoredTheme` and `parseStoredTheme`: the stored `{ version, config, css }` shape, shared by the writer and the script; `themeBootScript(storageKey)`: the inline pre-paint script's source (see below). |

`themeConfigToCss` rules:

- Base colour sets the gray variables; Theme overlays the accent's variables on top of them (as shadcn's `buildTheme`
  merges base colour and theme); Chart colour sets `--chart-1` … `--chart-5` from its palette; Radius sets `--radius`.
- A group still at its default emits nothing, so the default config produces an empty string and today's look stays
  exactly as the library's `globals.css` draws it. Today's chart colours differ from shadcn's neutral ones, so Chart
  colour has its own `default` value that keeps them.
- Clean-up in the same PR: `globals.css` declares `--radius` twice in `:root` (0.65rem, then 0.625rem, which wins).
  Keep the one value that is in effect today, 0.625rem.
- Menu colour, appearance and accent are rules on the menu surfaces, found by their `data-slot` attributes
  (`dropdown-menu-content`, `dropdown-menu-sub-content`, `select-content`, and the other popover-style surfaces the
  library has):
  - Inverted: the surface gets the other mode's whole colour palette (every colour variable except `--sidebar*`,
    `--chart-*` and `--radius`), so text, labels and highlights inside the menu stay readable. *Amendment (Part B
    review):* this replaces the original list of six (`--popover`, `--popover-foreground`, `--accent`,
    `--accent-foreground`, `--muted-foreground`, `--border`), which left command lists, labels, avatar initials,
    destructive items and Bold's highlight in the page's mode.
  - Translucent: a see-through `--popover` background (`color-mix`) with a backdrop blur.
  - Bold: `--accent` and `--accent-foreground` on the surface point at `--primary` and `--primary-foreground`.
- Output: one `:root{…}` block, one `.dark{…}` block, then the menu rules. Stable order, so tests can snapshot it.

### Library: components that ignore the theme

An audit of `src` on `origin/main` (`3d68c1be`, 0.5.1) found about 300 fixed palette classes (`bg-blue-500`,
`text-white` …) in about 60 files, a few fixed radii, and no fixed fonts outside the card brand logos. A theme only
reaches what reads the variables, so these are fixed in a PR of their own, before the configurator.

**New tokens** in `src/styles/globals.css`, light and dark, wired through `@theme inline` like the others. Their
default values are today's colours, so nothing changes until a theme sets them:

| Token | Default (today) | For |
|---|---|---|
| `--success`, `--success-foreground` | green-600 / white | success alerts and badges, the `constructive` buttons, `true` cells |
| `--warning`, `--warning-foreground` | amber-500 | warning alerts and badges, rating stars |
| `--info`, `--info-foreground` | blue-500 | info alerts and badges |
| `--link` | blue-500 | links in tables and grids (one value; `columns-by-row-data` used blue-700) |

`themeConfigToCss` sets `--link` to the chosen accent's primary when Theme is an accent, and leaves it blue when Theme
is the base gray, because a near-black link in the neutral theme loses its look of a link. The status tokens are not in
the configurator in v1; an app can still override them in CSS.

**Changes**, from the audit:

| Kind | Where | Becomes |
|---|---|---|
| Status colours | `alert` (success, info, warning), `button` (`constructive`, `constructive-outline`), `badge` (`destructive`, `warning`, `info`, `success`), `master-data-grid` `use-columns` (boolean cells), `tanstack-table` `faceted-boolean-options` | the new status tokens; `badge`'s `destructive` uses `--destructive` |
| Accent | `master-data-grid` `row-link`, `tanstack-table` `columns-by-row-data` (links), `awesome-not-found` (decorative gradients) | `--link`; `--primary` tints |
| Grays | `badge` `gray`, `date-tooltip`, `select-tabs`, `section-layout-v2` (skeleton bars), `tanstack-table` plain table and toolbar, `multi-select` (`text-black`) | `--muted`, `--border`, `--foreground`, `--muted-foreground`, `--popover` |
| White and black | `slider` thumb, `schema-form` `combobox` hover, `file-uploader` file tile, `charts` `chart-card` empty overlay, `server-filter-bar` remove hover, `button` `destructive` text | `--background`, `--accent`, `--destructive-foreground` |
| Invalid date | `date-picker` `calendar-rac` (`data-invalid:bg-red-100`) | `--destructive` tint |
| Radius | `checkbox` (`rounded-[4px]`); `rounded-xs` in `dialog`, `sheet`, `menubar`, `resizable`; `rounded-2xl` in `credit-card-preview` | `rounded-[min(4px,var(--radius))]` for the checkbox; `--radius-xs` and `--radius-2xl` added to `@theme inline` as `calc()` of `--radius`, so those steps follow it and reach 0 with Radius None |
| Charts | `charts` `bar-chart` (every series falls back to `--chart-1`), `radar-chart` (falls back to `--color-<index>`, which nothing defines) | series `n` falls back to `--chart-n` (cycling 1 to 5), so Chart colour reaches charts whose config sets no colour |

**Kept fixed on purpose:**

- **Data categories**: `badge`'s named hues (`purple`, `emerald`, `cyan`, `orange`, `lime`, `teal`, `blue`, `indigo`,
  `pink`, `rose`). An app picks "purple" to label a category, so it stays purple in every theme. They already have
  dark-mode variants.
- **Overlay scrims**: `bg-black/50` behind `dialog`, `sheet`, `drawer`, `alert-dialog`, and the `tour` mask. Every
  shadcn theme keeps these.
- **On camera images**: `camera-stream`, `webcam`, the scanners and `credit-card-preview` draw over live video or a
  card picture, where theme colours would not read.
- **Brand marks**: `card-brand-icon` (card network logos, their own colours and fonts).
- **Document paper**: the white page behind a PDF in `document-viewer`.
- **Circles**: `rounded-full` on avatars, switches, slider thumbs, stepper dots and spinners. They stay round when
  Radius is None, as in shadcn.
- **Small shadows** (`shadow-black/5`) and the 2px chart and map legend swatches.

**Keeping it that way:** a Jest test scans `src` for palette classes and colour literals, with the kept-fixed files
above as an explicit allowlist, so a new fixed colour fails CI instead of quietly ignoring the theme.

### core-web

| Piece | Where | What |
|---|---|---|
| Library bump | `apps/web/package.json`, `packages/ui/package.json` | The release that ships the modules above. |
| Brand theme provider | `apps/web/src/providers/brand-theme.tsx` | Client. Holds the saved config and a draft config; applies the draft live with `applyThemeCss(themeConfigToCss(draft))`; `save()` writes `{ version, config, css }` to `localStorage`; `discard()` returns to the saved one. |
| Pre-paint script | `apps/web/src/app/[lang]/(main)/layout.tsx` | An inline `<script>` before the app frame, built by `themeBootScript(key)`. It reads the stored `css` string and writes it into `<style id="app-theme">` before the page paints. It stores the generated CSS rather than generating it, so the script stays tiny and holds no palettes. After hydration the provider regenerates the CSS from the config and rewrites the stored `css`, so a library update to a palette still reaches stored themes. The cost: on the first load after such an update, the old colours paint and then switch once. The backend step removes this, because the server renders the CSS. |
| Storage key | same layout | `app-theme:<tenant id>`, or `app-theme:host` for the host, from the application configuration the layout already loads. A theme saved in one tenant does not show in another tenant on the same browser, matching how the later backend setting behaves. |
| Page | `apps/web/src/app/[lang]/(main)/(core)/management/appearance/page.tsx` | Server: `isUnauthorized({ requiredPolicies: ["SettingManagement.TimeZone"], lang })`. Client part: `ThemeConfigurator`, Save and Discard buttons, a note that the theme shows only in this browser for now, and a small sample card (primary button, badge, input, a five-bar chart) so the chart colours and radius are visible. |
| Menu entry | `apps/web/src/components/app-shell/menu.ts` | `management/appearance` under Management, `policies: ["SettingManagement.TimeZone"]`, icon `Palette`, keywords such as theme, brand, colour. |
| Texts | `language-data/core/Default` and `AbpUiNavigation`, `en.json` and `tr.json` | Page title, note, Save, Discard, the panel's labels (passed to the library component), the menu entry. |

Interim permission: `SettingManagement.TimeZone`, an existing ABP settings permission that can be granted inside a
tenant, so v1 needs no backend change. The person chose it on 2026-12-08 after confirming that
`AbpAccount.SettingManagement` (used on core-web's host screens) is host-only, which would lock tenant admins out. Not
`SettingManagement` either: in `policies.json` that is a permission group's name, which ABP never grants.
**Follow-up:** the backend team adds a dedicated permission (for example `SettingManagement.Appearance`), which the
later backend setting needs anyway; then the page and the menu entry switch to it (one line each) after `init`
regenerates `policies.json`.

### What happens, step by step

1. A tenant admin opens Management › Appearance. The page checks `SettingManagement.TimeZone` on the server.
2. They pick Zinc, Blue, Large. Each change regenerates the CSS and rewrites `<style id="app-theme">`; the sidebar,
   header, page and menus change at once, in the current light or dark mode.
3. They press Save. `{ version: 1, config, css }` goes to `localStorage` under `app-theme:<tenant id>`.
4. On the next load, the inline script copies the stored CSS into the style tag before the first paint, so there is
   no flash. After hydration the provider takes over.
5. Discard, or leaving without saving, returns to the saved theme.

### Later: the backend step (not in v1)

The config moves to a tenant setting. `(main)/layout.tsx` reads it on the server and renders
`<style id="app-theme">{themeConfigToCss(config)}</style>` directly; the inline script and the `localStorage` code
go away; Save calls a server action. The library modules do not change.

## Amendment 2026-12-09: body font and sample dashboard

The person tried the page and asked for a font option and a richer sample. Choices made with them: shadcn's 26 fonts,
body font only, a dashboard of real parts.

**Fonts (library).**

- `ThemeConfig` gains `font: "default" | ThemeFontName`. `"default"` is the app's own font and emits nothing, so
  `themeConfigToCss(DEFAULT_THEME_CONFIG) === ""` still holds. A stored config without `font` parses to `"default"`,
  so `version` stays 1.
- `THEME_FONTS` lists shadcn `/create`'s fonts in its order, each `{ name, label, category }`:
  - sans: Geist, Inter, Noto Sans, Nunito Sans, Figtree, Roboto, Raleway, DM Sans, Public Sans, Outfit, Oxanium,
    Manrope, Space Grotesk, Montserrat, IBM Plex Sans, Source Sans 3, Instrument Sans;
  - mono: Geist Mono, JetBrains Mono;
  - serif: Noto Serif, Roboto Slab, Merriweather, Lora, Playfair Display, EB Garamond, Instrument Serif.
  The `name` is the label in kebab case (`source-sans-3`, `eb-garamond`).
- **The library ships no font files.** The app loads each font it offers and declares it as the CSS variable
  `--font-<name>` on `<body>` or above (with Next.js: `next/font` with `variable: "--font-<name>"`).
- A chosen font emits one rule, unlayered like the rest:
  `:root:root body{--font-sans:var(--font-<name>,"<label>"),<category fallback>;font-family:var(--font-sans)}`.
  The selector beats a `next/font` variable class on `<body>`; text inherits the font, and `font-sans` utilities read
  the overridden variable. Fallbacks: sans `ui-sans-serif, system-ui, sans-serif`; mono `ui-monospace, SFMono-Regular,
  Menlo, Monaco, Consolas, monospace`; serif `ui-serif, Georgia, Cambria, "Times New Roman", Times, serif`. If the app
  did not load the font, the page falls back to a locally installed copy, then the category's system font.
- `ThemeConfigurator` takes `fonts?: readonly ThemeFontName[]`, the fonts the app loaded. The Font select shows only
  when it is given: "Default" first, then the fonts grouped Sans, Mono, Serif, each name drawn in its own font. An app
  that loads no fonts sees no font option. Its labels (`font`, `fontDefault`, `fontSans`, `fontMono`, `fontSerif`) are
  props with English defaults; font names are proper names and are not translated.
- `randomThemeConfig` always draws `font: "default"`; the panel's Shuffle keeps the chosen font. Reset goes back to
  `"default"`.

**Fonts (core-web).** One module declares the 26 fonts with `next/font/google` (`subsets: ["latin", "latin-ext"]` for
Turkish, `display: "swap"`, `preload: false`, a `weight` list only for fonts that are not variable); Geist reuses the
local `GeistVariable.woff2` the app already ships. Their variable classes go on `<body>`. `next/font/google` downloads
the files at build time and serves them from the app, so browsers never contact Google; the build needs to reach Google
Fonts. A browser downloads only the font in use.

**Sample dashboard (core-web).** The Appearance page's preview column shows three stat cards, an area chart and a
chart that uses all five chart colours (the library's chart cards, series coloured `var(--chart-1)` … `var(--chart-5)`),
the core table with five sample rows, status badges and a row menu, and a small form (input, select, switch, buttons).
Sample data only; every label is a text in `en` and `tr`. Save and Discard sit in the page header, so they stay in
view however tall the preview grows.

## Tests and checks

- Library (Jest): `parseThemeConfig` (valid, partial, garbage, a base gray as theme); `themeConfigToCss` (the default
  config gives an empty string; base and theme give both blocks; chart and radius; each menu option; stable output);
  `ThemeConfigurator` (each picker calls `onChange` with the new config; Shuffle gives a valid config; Reset gives the
  default; labels passed in replace the English ones); `applyThemeCss` (creates the tag once, then updates it).
- Library (Jest), component fixes: the palette-class guard above; for each changed component, a test that it renders
  the token class (for example `badge` `success` has `bg-success`), not a palette class; `bar-chart` and
  `radar-chart` give series two `var(--chart-2)` when its config has no colour.
- Library, by eye: today's look is unchanged with the default theme (light and dark, before and after screenshots of
  the changed components in core-web), and with a non-default theme every changed component follows it.
- Library (Jest): stored-theme parsing with a corrupt or old entry, and the pre-paint script with each.
- core-web (Vitest): the storage key for host and tenant.
- Real flow in core-web, signed in by the person: a tenant admin and a user without `SettingManagement.TimeZone`; light and dark;
  `en` and `tr`; reload with no flash; a second tenant on the same browser keeps the default.

## Release order

1. Library PR `fix(theme): make components follow the theme tokens`: the new tokens, the component changes and the
   guard test. One topic, reviewable on its own, and useful even without the configurator.
2. Library PR `feat(theme-configurator): …` with this document and the plan.
3. Library release PR `chore(release): 0.6.0` (a new feature on 0.x), then an owner pushes the `ui-v0.6.0` tag.
4. core-web PR: bump both pins to 0.6.0, add the provider, script, page, menu entry and texts.

## Left to the builder

- The panel's layout and which primitives carry each picker (a select with swatches, a dropdown, toggle groups for
  the two-choice options).
- The exact list of menu surfaces that get the menu rules, read from the library's components.
- How the panel takes its `data-testid`s (a prefix prop, so core-web's ESLint rule is satisfied).
- Whether the palette data is one module or two.

## Amendment 2026-12-09: one theme per app, kept in the repository

Supersedes the storage parts above (`localStorage`, the per-tenant key, the pre-paint script and "Later: the backend
step"). The person decided this after trying the page.

**Intent.** Each app made from core-web has one theme, chosen by its team and shipped with every deploy. No tenant or
host variants, no backend, and nothing saved while the app runs. It must survive deployments without anyone redoing it.

**Approaches.** The app is a Docker image that is rebuilt and replaced on every deploy, so the theme has to live outside
what the running app writes.

| Approach | Trade-off |
|---|---|
| File on a Coolify persistent volume, written by Save | Changes apply without a deploy, but needs a volume and a variable per environment, and only fits one container. |
| `APP_THEME` variable in Coolify | No commit, but not in git and set once per environment. |
| **`theme.config.ts` in the repository** (chosen) | Reviewed in PRs, nothing to set up; each change needs a commit and a deploy. |

**Design.**

- core-web `apps/web/src/theme.config.ts` exports `themeConfig: ThemeConfig`. In the template it is
  `DEFAULT_THEME_CONFIG`, so the template keeps the stock look; each product repo edits its own copy.
- The root layout `apps/web/src/app/[lang]/layout.tsx` wraps the app in `BrandThemeProvider config={themeConfig}`, a
  client provider that renders `<style id="app-theme">` with `themeConfigToCss` of its draft. The server renders it
  too, so every user gets the theme in the first paint, signed-out pages included, with no script.
- Management › Appearance becomes a designer. Its draft lives in that provider and starts from `themeConfig`, so the
  app repaints live and React stays the only writer of the tag. "Copy config" copies the whole `theme.config.ts` file text to paste over that file; "Undo changes"
  returns to the app's theme (the panel's own Reset still means the stock theme); leaving the page does the same. The page states where the theme lives. The side-panel layout
  stays. The permission stays `SettingManagement.TimeZone` for now.
- core-web drops the `localStorage` provider state, `brand-theme-key.ts`, `brand-theme-script.tsx` and the boot script
  in `(main)/layout.tsx`.
- Library (PR 2, not opened yet): drop `StoredTheme`, `toStoredTheme`, `parseStoredTheme` and `themeBootScript` with
  their tests and docs. Nothing uses them, and once 0.6.0 is published, removing them would be a breaking change. Keep
  `themeConfigToCss`, `parseThemeConfig`, `THEME_STYLE_ID` and `applyThemeCss` (for apps that cannot render the tag
  themselves); the docs show the server-rendered pattern.

**Non-goals.** Per-tenant themes; changing the theme without a deploy.

**Checks.** core-web: the committed config parses to itself; the copied file text has the expected form and
round-trips. Browser: the committed theme shows on the login page and signed in, with no flash; the designer previews,
copies and resets.
