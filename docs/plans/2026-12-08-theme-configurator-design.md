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
  - **Radius**: Default (today's 0.625rem), None (0), Small (0.45rem), Medium (0.625rem), Large (0.875rem).
  - **Menu colour**: Default or Inverted. **Menu appearance**: Solid or Translucent.
  - **Menu accent**: Subtle (hover uses the accent gray) or Bold (hover uses the primary colour).
  - **Actions**: Shuffle (a random valid combination), Reset (back to the default), Copy CSS (everything `themeConfigToCss`
    returns: the `:root` and `.dark` blocks and the menu rules, to paste into an app's own `globals.css`).
- A change shows at once across the real app (sidebar, header, page, menus), in light and dark.
- A saved theme survives a reload, with no flash of the default theme first.
- The saved value is a small versioned JSON object that can move to a backend setting unchanged.

## Non-goals (v1)

- shadcn's **Style** (Vega, Nova …) and **Icon library**: they change component markup and imports, so they cannot
  switch at run time.
- **Fonts**: every font would have to ship with the app. A later addition.
- **Backend storage and tenant-wide effect.** v1 shows the theme only in the browser it was saved in.
- **Per-user themes**, **custom brand colours** (a hex picker) and **lock buttons** per option.
- **A preview gallery** like `/create`'s sample cards. The real app is the preview, plus a small sample card on the page.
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
- Options: the **live-capable set** above (no Style, Icon library or fonts).
- Preview: **apply to the real app**, not a separate gallery.
- Where: the configurator lives in **this library**; core-web gets the page.
- Storage: **`localStorage` for now**.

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
| `lib/theme-palettes` (or inside `lib/theme`) | The palette data: light and dark variables for the 7 base colours and 18 accents, copied from shadcn's `apps/v4/registry/themes.ts` at commit `c666d3cf934de461faf5ebfb24717cf06ab3bbd5` (MIT), with the source and licence in a header comment. Never typed from memory. |
| `custom/theme-configurator` | `<ThemeConfigurator value onChange labels? />`: the panel. Controlled: it never stores anything. Built from the library's primitives, with colour swatches next to each name. |
| `custom/theme-configurator` (or `lib/theme`) | `applyThemeCss(css, id = "app-theme")`: writes the CSS into one `<style id>` in `<head>` (creates it if missing); `themeBootScript(storageKey)`: the inline pre-paint script's source (see below). |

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
  - Inverted: the surface gets the other mode's `--popover`, `--popover-foreground`, `--accent`,
    `--accent-foreground`, `--muted-foreground` and `--border`.
  - Translucent: a see-through `--popover` background (`color-mix`) with a backdrop blur.
  - Bold: `--accent` and `--accent-foreground` on the surface point at `--primary` and `--primary-foreground`.
- Output: one `:root{…}` block, one `.dark{…}` block, then the menu rules. Stable order, so tests can snapshot it.

### core-web

| Piece | Where | What |
|---|---|---|
| Library bump | `apps/web/package.json`, `packages/ui/package.json` | The release that ships the modules above. |
| Brand theme provider | `apps/web/src/providers/brand-theme.tsx` | Client. Holds the saved config and a draft config; applies the draft live with `applyThemeCss(themeConfigToCss(draft))`; `save()` writes `{ version, config, css }` to `localStorage`; `discard()` returns to the saved one. |
| Pre-paint script | `apps/web/src/app/[lang]/(main)/layout.tsx` | An inline `<script>` before the app frame, built by `themeBootScript(key)`. It reads the stored `css` string and writes it into `<style id="app-theme">` before the page paints. It stores the generated CSS rather than generating it, so the script stays tiny and holds no palettes. After hydration the provider regenerates the CSS from the config and rewrites the stored `css`, so a library update to a palette still reaches stored themes. The cost: on the first load after such an update, the old colours paint and then switch once. The backend step removes this, because the server renders the CSS. |
| Storage key | same layout | `app-theme:<tenant id>`, or `app-theme:host` for the host, from the application configuration the layout already loads. A theme saved in one tenant does not show in another tenant on the same browser, matching how the later backend setting behaves. |
| Page | `apps/web/src/app/[lang]/(main)/(core)/management/appearance/page.tsx` | Server: `isUnauthorized({ requiredPolicies: ["AbpAccount.SettingManagement"], lang })`. Client part: `ThemeConfigurator`, Save and Discard buttons, a note that the theme shows only in this browser for now, and a small sample card (primary button, badge, input, a five-bar chart) so the chart colours and radius are visible. |
| Menu entry | `apps/web/src/components/app-shell/menu.ts` | `management/appearance` under Management, `policies: ["AbpAccount.SettingManagement"]`, icon `Palette`, keywords such as theme, brand, colour. |
| Texts | `language-data/core/Default` and `AbpUiNavigation`, `en.json` and `tr.json` | Page title, note, Save, Discard, the panel's labels (passed to the library component), the menu entry. |

`AbpAccount.SettingManagement` is an existing ABP permission that core-web already uses for admin-only screens (the
role, edition and tenant layouts), granted to admins in the host and in each tenant, so v1 needs no backend change.
Not `SettingManagement`: in `policies.json` that is a permission group's name, which ABP never grants, so every user
would be refused. A dedicated permission (for example `SettingManagement.Appearance`) can replace it when the backend
setting arrives.

### What happens, step by step

1. A tenant admin opens Management › Appearance. The page checks `AbpAccount.SettingManagement` on the server.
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

## Tests and checks

- Library (Jest): `parseThemeConfig` (valid, partial, garbage, a base gray as theme); `themeConfigToCss` (the default
  config gives an empty string; base and theme give both blocks; chart and radius; each menu option; stable output);
  `ThemeConfigurator` (each picker calls `onChange` with the new config; Shuffle gives a valid config; Reset gives the
  default; labels passed in replace the English ones); `applyThemeCss` (creates the tag once, then updates it).
- core-web (Vitest): storage read and write with a corrupt or old entry; the storage key for host and tenant.
- Real flow in core-web, signed in by the person: an admin and a user without `AbpAccount.SettingManagement`; light and dark;
  `en` and `tr`; reload with no flash; a second tenant on the same browser keeps the default.

## Release order

1. Library PR `feat(theme-configurator): …` with this document and the plan.
2. Library release PR `chore(release): 0.6.0` (a new feature on 0.x), then an owner pushes the `ui-v0.6.0` tag.
3. core-web PR: bump both pins to 0.6.0, add the provider, script, page, menu entry and texts.

## Left to the builder

- The panel's layout and which primitives carry each picker (a select with swatches, a dropdown, toggle groups for
  the two-choice options).
- The exact list of menu surfaces that get the menu rules, read from the library's components.
- How the panel takes its `data-testid`s (a prefix prop, so core-web's ESLint rule is satisfied).
- Whether the palette data is one module or two.
