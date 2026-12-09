# Theme configurator: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A tenant admin picks the app's theme (base colour, accent, chart colours, radius, menu style) on a core-web
page, saved in the browser for now, and every library component follows it.

**Architecture:** The library holds shadcn's palettes as data and turns a small `ThemeConfig` into one CSS string
(`:root:root{…}` and `:root.dark{…}` plus menu rules), written into one `<style id="app-theme">`. Components that used
fixed colours or radii move to theme tokens first. core-web stores `{ version, config, css }` per tenant in
`localStorage`, paints it before first render with a tiny inline script, and offers the page.

**Tech stack:** React 19, Next.js 16 App Router, Tailwind CSS v4, shadcn/ui primitives, Jest + Testing Library
(library), Vitest (core-web).

**Spec:** [`docs/plans/2026-12-08-theme-configurator-design.md`](2026-12-08-theme-configurator-design.md). Read it
before any task.

**Amended 2026-12-09:** core-web keeps one theme per app in a committed `theme.config.ts` (the design's last
amendment). Order from here: B8 → C7 → B6 (with the refreshed PR 2 text) → C1 → C2 → C5. C3's storage key, provider
state and pre-paint script are replaced by C7.

Review focus for B8 and C7 (not covered by unit tests; check in review or the browser):
- Server and client render the same `<style>`: no hydration warning on any page.
- A hand-edited `theme.config.ts` with a value that does not fit (a theme colour the base does not offer): CI fails on
  the parse test, and the provider still renders the parsed, fixed theme.
- Leaving the designer mid-edit, by link or browser back: the committed theme is back.
- Signed-out pages (login, register): the theme is in their server HTML.
- No clipboard (an `http` host that is not localhost): Copy config shows the failure toast instead of throwing.

**Three parts, one PR each:**

| Part | Repository, branch | Ends with |
|---|---|---|
| A. Components follow the theme | library, `fix/theme-tokens` (from this branch's doc commits) | PR `fix(theme): make components follow the theme tokens` |
| B. The configurator | library, `feat/theme-configurator` (fast-forwarded to the tip of A, PR based on A until A merges) | PR `feat(theme-configurator): add a theme configurator` |
| C. Release and core-web | library release PR, then core-web `feat/theme-configurator` | `chore(release): 0.6.0`; core-web PR `feat(appearance): add the tenant theme page` |

## Global constraints

- Library: every module under `src/{aria,components,custom,hooks,lib}` is its own subpath export; run `pnpm exports`
  after adding one and commit `package.json`.
- Library: every user-facing label is an optional prop with an English default. Theme tokens only for chrome; no
  palette classes (`bg-blue-500`), hex or `rgb()` outside the kept-fixed allowlist (spec, "Kept fixed on purpose").
- Library: a test for every behaviour, Jest, in `src/test/`. Public MIT repository: no customer names, hosts or real
  data.
- Library checks before every push: `pnpm lint`, `pnpm type-check`, `pnpm test`, `pnpm build`,
  `gitleaks git --redact --no-banner .`
- core-web: the page lives under `apps/web/src/app/[lang]/(main)/(core)/`; texts in `language-data/core/*` for `en`
  and `tr`; `data-testid` on every interactive element; the library pin changes in `apps/web/package.json` and
  `packages/ui/package.json` together.
- core-web: never commit the `packages/utils` submodule pointer; the main checkout has it modified, so work in a fresh
  worktree from `origin/main`.
- Conventional Commits, lower-case subject, ending with
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- The default `ThemeConfig` renders today's look: `themeConfigToCss(DEFAULT_THEME_CONFIG) === ""`.
- Palette values come from shadcn `apps/v4/registry/themes.ts` at commit
  `c666d3cf934de461faf5ebfb24717cf06ab3bbd5` (MIT), never typed by hand.
- Permission for the page and menu entry: `SettingManagement.TimeZone` (interim, until the backend adds a dedicated
  one; `AbpAccount.SettingManagement` is host-only).

## Review focus

1. **Dark mode with a partial theme.** A variable written in `:root:root` but not in `:root.dark` would beat the
   library's `.dark` value. Expected: dark mode keeps working for every config. Test in Task B3.
2. **A corrupt or old stored entry** (not JSON, `version: 2`, no `css`, `css` not a string). Expected: the boot script
   does nothing and throws nothing; the provider falls back to the default. Tests in Task B4.
3. **A stored theme naming another base gray** (`baseColor: "zinc", theme: "stone"`). Expected: `parseThemeConfig`
   falls back `theme` to the base colour. Test in Task B2.
4. **Shuffle** must never produce a config that `parseThemeConfig` would change. Test in Task B2 (200 draws).
5. **Same browser, two tenants or the host.** Expected: each has its own key, so one tenant's theme never shows in
   another. Test in Task C3.

---

## Part A: components follow the theme (library)

Start: `git switch -c fix/theme-tokens` in the library worktree (`ayasofyazilim-ui-theme-configurator`), from
`feat/theme-configurator`'s doc commits.

### Task A1: Status, link and radius tokens in `globals.css`

**Files:**
- Modify: `src/styles/globals.css` (`:root`, `.dark`, `@theme inline`)
- Test: `src/test/globals-css-tokens.test.ts` (extend)

**Interfaces:**
- Produces: CSS variables `--success`, `--success-foreground`, `--warning`, `--warning-foreground`, `--info`,
  `--info-foreground`, `--link`; Tailwind colours `success`, `success-foreground`, `warning`, `warning-foreground`,
  `info`, `info-foreground`, `link` (so `bg-success`, `text-link` … exist); radius steps `rounded-xs` and
  `rounded-2xl` tied to `--radius`.

- [ ] **Step 1: Write the failing tests** in `globals-css-tokens.test.ts`, using its `block()` helper:
  - `it("defines the status and link tokens in :root and .dark")`: for each of the seven names, both blocks contain
    `--<name>:`.
  - `it("maps the new tokens to tailwind colours")`: the `@theme inline` block contains `--color-success: var(--success);`
    and the same for the other six.
  - `it("ties rounded-xs and rounded-2xl to --radius")`: `@theme inline` contains
    `--radius-xs: calc(var(--radius) - 8px);` and `--radius-2xl: calc(var(--radius) + 6px);`
  - `it("declares --radius once in :root")`: `(rootBlock.match(/--radius:/g) ?? []).length === 1` and the value is
    `0.625rem`.
- [ ] **Step 2: Run** `pnpm jest src/test/globals-css-tokens.test.ts`. Expected: the four new tests FAIL.
- [ ] **Step 3: Add the tokens.** Same value in `:root` and `.dark` (today's colours do not change by mode):
  `--success: oklch(62.7% 0.194 149.214)` (green-600), `--warning: oklch(76.9% 0.188 70.08)` (amber-500),
  `--info: oklch(62.3% 0.214 259.815)` (blue-500), `--link: oklch(62.3% 0.214 259.815)` (blue-500), the three
  `-foreground`s `oklch(0.985 0 0)`. Remove the first `--radius: 0.65rem;` line (the later `0.625rem` is the one in
  effect). The `-8px` and `+6px` give exactly today's 2px and 16px at `0.625rem`.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `fix(theme): add status, link and radius step tokens`.

### Task A2: Status colours use the tokens

**Files:**
- Modify: `src/components/alert.tsx` (variants `success`, `information`, `warning`), `src/components/button.tsx`
  (`constructive`, `constructive-outline`, and `destructive`'s `text-white`), `src/components/badge.tsx` (`destructive`,
  `warning`, `info`, `success`), `src/custom/master-data-grid/hooks/use-columns.tsx` (the `constructive` cell class),
  `src/custom/tanstack-table/utils/faceted-boolean-options.tsx`, `src/custom/star-rating.tsx`,
  `src/custom/date-picker/calendar-rac.tsx` (`data-invalid:bg-red-100`)
- Test: `src/test/theme-status-tokens.test.tsx` (new)

**Interfaces:**
- Consumes: the Tailwind colours from Task A1.

- [ ] **Step 1: Write the failing tests**, one `it` per component, asserting on rendered class names (jsdom has no
  CSS):
  - `render(<Alert variant="success" />)`: class contains `text-success` and `border-success/50`, and does not match
    `/green-/`. Same for `information` → `info`, `warning` → `warning`.
  - `render(<Button variant="constructive" />)`: contains `bg-success` and `text-success-foreground`, no `/green-/`;
    `constructive-outline`: `border-success` and `text-success`; `destructive`: `text-destructive-foreground`, no
    `text-white`.
  - `render(<Badge variant="success" />)`: contains `bg-success/10`, `text-success`, `border-success/30`, no `/green-/`;
    the same pattern for `warning`, `info`, and `destructive` → `destructive`. `variant="purple"` still contains
    `purple-` (data categories stay fixed).
  - `BooleanOptions` (`faceted-boolean-options.tsx`): the "Yes" option's `iconClassName` is `text-success`, the "No"
    option's is `text-destructive`.
- [ ] **Step 2: Run** `pnpm jest src/test/theme-status-tokens.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Replace the classes.** Pattern per status `s`: `bg-s/10 text-s border-s/30 dark:bg-s/20
  dark:border-s/40 [a&]:hover:bg-s/20 focus-visible:ring-s/20` for badges; `border-s/50 text-s dark:border-s
  [&>svg]:text-s` for alerts; the button keeps its structure with `green-600` → `success` and `text-white` →
  `text-success-foreground`. `use-columns`: `text-success focus:text-success focus:bg-success/10 [&_svg]:!text-success`
  (drop the `dark:` green variants). `star-rating`: `text-warning`. `calendar-rac`: `data-invalid:bg-destructive/10`.
- [ ] **Step 4: Run** the test, then `pnpm test`. Expected: PASS, and no other test broke (update an existing test
  only if it asserted the old palette class).
- [ ] **Step 5: Commit** `fix(theme): status colours follow the theme tokens`.

### Task A3: Links, grays, white and black use the tokens

**Files:**
- Modify (class → token):
  - `src/custom/master-data-grid/components/helpers/row-link.tsx` `text-blue-500` → `text-link`
  - `src/custom/tanstack-table/utils/columns-by-row-data.tsx` `text-blue-700` (2×) → `text-link`
  - `src/custom/tree.tsx` `bg-blue-400/20` → `bg-primary/10`
  - `src/custom/awesome-not-found.tsx` the two gradients → `from-primary/20 to-primary/5` and
    `from-primary/10 to-primary/5`; the radial `rgba(99,102,241,0.1)` → `color-mix(in_oklch,var(--primary)_10%,transparent)`
  - `src/components/badge.tsx` `gray` → `border-border bg-muted text-muted-foreground dark:bg-muted/60`
  - `src/custom/date-tooltip.tsx` → `bg-popover text-popover-foreground border-border fill-popover`
  - `src/custom/select-tabs.tsx` → `border-border text-muted-foreground`
  - `src/custom/section-layout-v2.tsx` `bg-gray-200` (8×) → `bg-muted`
  - `src/custom/tanstack-table/fields/tanstack-table-plain-table.tsx` `border-gray-200` → `border-border`,
    `border-black` → `border-foreground`
  - `src/custom/tanstack-table/fields/tanstack-table-toolbar.tsx` `text-slate-600` → `text-muted-foreground`
  - `src/custom/multi-select.tsx` `text-black` → `text-foreground`
  - `src/components/slider.tsx` thumb `bg-white` → `bg-background`
  - `src/custom/schema-form/widgets/combobox.tsx` `hover:bg-white` → `hover:bg-accent`
  - `src/custom/file-uploader.tsx` `AvatarFallback` `bg-white` → `bg-background`
  - `src/custom/charts/chart-card.tsx` `bg-white/50` → `bg-background/50`
  - `src/custom/master-data-grid/components/filters/server-filter-bar.tsx` `hover:text-white` →
    `hover:text-destructive-foreground`
- Test: `src/test/theme-neutral-tokens.test.tsx` (new)

- [ ] **Step 1: Write the failing tests**: render `RowLink` (named export), `Badge variant="gray"`, `Slider`, and the
  default exports `DateTooltip` and `SelectTabs` with minimal props and assert the new token class is present and
  `/(gray|slate|blue|white|black)-?/` palette classes are absent from the element that carried them.
- [ ] **Step 2: Run** `pnpm jest src/test/theme-neutral-tokens.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Make the replacements** listed above.
- [ ] **Step 4: Run** the test, then `pnpm test`. Expected: PASS.
- [ ] **Step 5: Commit** `fix(theme): links, grays and white surfaces follow the theme tokens`.

### Task A4: Fixed radii follow `--radius`

**Files:**
- Modify: `src/components/checkbox.tsx` (`rounded-[4px]` → `rounded-[min(4px,var(--radius))]`)
- Test: `src/test/checkbox-indeterminate.test.tsx` (extend) or `src/test/theme-radius.test.tsx` (new)

`rounded-xs` (dialog, sheet, menubar, resizable) and `rounded-2xl` (credit-card-preview) already follow `--radius`
after Task A1; no change in those files.

- [ ] **Step 1: Write the failing test** `it("rounds the checkbox with the theme radius, at most 4px")`: the checkbox
  element's class contains `rounded-[min(4px,var(--radius))]` and not `rounded-[4px]`.
- [ ] **Step 2: Run** it. Expected: FAIL.
- [ ] **Step 3: Change the class.**
- [ ] **Step 4: Run** it. Expected: PASS.
- [ ] **Step 5: Commit** `fix(checkbox): follow the theme radius`.

### Task A5: Chart series fall back to the chart colours

**Files:**
- Create: `src/lib/chart-series-color.ts`
- Modify: `src/custom/charts/bar-chart.tsx` (lines with `var(--chart-1)`), `src/custom/charts/radar-chart.tsx`
  (`var(--color-${idx})`), `src/custom/charts/area-chart.tsx` (`var(--color-${key})`)
- Test: `src/test/chart-series-color.test.ts` (new)

**Interfaces:**
- Produces: `chartSeriesColor(color: string | undefined, key: string, index: number): string`

- [ ] **Step 1: Write the failing tests:**
  - `chartSeriesColor("red", "sales", 0)` → `"red"`
  - `chartSeriesColor(undefined, "sales", 0)` → `"var(--color-sales, var(--chart-1))"`
  - `chartSeriesColor(undefined, "x", 1)` → `"var(--color-x, var(--chart-2))"`
  - `chartSeriesColor(undefined, "x", 5)` → `"var(--color-x, var(--chart-1))"` (cycles 1 to 5)
- [ ] **Step 2: Run** `pnpm jest src/test/chart-series-color.test.ts`. Expected: FAIL (module not found).
- [ ] **Step 3: Implement it** and use it for `fill`/`stroke` in the three charts, with each series' index in its
  `map`.
- [ ] **Step 4: Run** the test and `pnpm test`. Expected: PASS.
- [ ] **Step 5:** `pnpm exports`, then commit `fix(charts): series without a colour use the theme's chart colours`
  (include `package.json`).

### Task A6: Guard against new fixed colours

**Files:**
- Create: `src/test/theme-fixed-colours.test.ts`

**Interfaces:**
- Produces: an allowlist other PRs extend on purpose, shaped
  `const ALLOWED: { file: RegExp; classes: RegExp }[]`.

- [ ] **Step 1: Write the test.** Read every `src/**/*.{ts,tsx}` outside `src/test/`. Flag
  `/\b(bg|text|border|ring|fill|stroke|from|to|via|outline|divide|shadow|accent|caret|decoration|placeholder)-(slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|black|white)(-\d{2,3})?(\/\d+)?\b/`
  and `/-\[(#|rgba?\(|hsla?\()/` (arbitrary colour values) unless an `ALLOWED` entry matches both file and class.
  The allowlist is the spec's "Kept fixed on purpose": `badge.tsx` with the ten category hues; `bg-black/50` in
  `dialog`, `sheet`, `drawer`, `alert-dialog`; `fill-black` in `tour`; everything in `camera-stream/`, `webcam`,
  `mrz-camera-scanner/`, `barcode-camera-scanner/`, `credit-card-scanner/`, `credit-card-preview`,
  `document-scanner/`, `draw-pad/`, `tscanify/`, `card-brand-icon`; `bg-white` in `document-viewer/renderers/pdf`;
  `shadow-black/5` anywhere. `it` fails with the list of `file:line class` offenders.
- [ ] **Step 2: Run** `pnpm jest src/test/theme-fixed-colours.test.ts`. Expected: PASS after A2 to A5. If it lists
  an offender the spec did not mention, fix it with a token (same pattern as A3) rather than allowing it, unless it
  draws over a camera image or a brand mark.
- [ ] **Step 3: Prove it bites:** temporarily add `className="bg-blue-500"` to `src/components/card.tsx`, run, see
  FAIL naming that line, revert.
- [ ] **Step 4: Commit** `test(theme): fail on fixed colours outside the allowlist`.

### Task A7: Check, look, open PR 1

- [ ] **Step 1:** run the library checks (Global constraints). Expected: all green.
- [ ] **Step 2: Look in a real app.** `pnpm build && pnpm pack` in the library; in a throwaway core-web worktree,
  install the tarball in `apps/web` and `packages/ui` (do not commit it), `pnpm dev`, and, with the person signed in,
  screenshot before and after: an alert of each status, the badges, a constructive button, a grid with a link and a
  boolean column, a chart, light and dark. Expected: the same look, except the known shifts below.
- [ ] **Step 3:** open the PR with the screenshots and these known shifts: success alert and badge text goes from
  green-500 to green-600; status badge backgrounds become a 10 % tint of the token instead of the 100 shade; table
  links in `columns-by-row-data` go from blue-700 to blue-500.

---

## Part B: the configurator (library)

Start: `git switch feat/theme-configurator && git merge --ff-only fix/theme-tokens`. The PR targets
`fix/theme-tokens` until PR 1 merges, then `main`.

### Task B1: Palette data

**Files:**
- Create: `src/lib/theme-palettes.ts`
- Test: `src/test/theme-palettes.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type CssVars = Readonly<Record<string, string>>;
  export interface ThemePalette { name: string; title: string; light: CssVars; dark: CssVars }
  export const THEME_PALETTES: readonly ThemePalette[]; // 7 base colours then 17 accents, shadcn's order
  export const THEME_PALETTES_SOURCE = "shadcn-ui/ui@c666d3cf934de461faf5ebfb24717cf06ab3bbd5 apps/v4/registry/themes.ts";
  ```

- [ ] **Step 1: Write the failing tests:** 24 palettes; names in order `neutral, stone, zinc, mauve, olive, mist, taupe,
  amber, blue, cyan, emerald, fuchsia, green, indigo, lime, orange, pink, purple, red, rose, sky, teal, violet, yellow`;
  `neutral.light.primary === "oklch(0.205 0 0)"`; `neutral.dark["sidebar-primary"] === "oklch(0.488 0.243 264.376)"`;
  `amber.light.primary === "oklch(0.555 0.163 48.998)"`; every palette's `light` and `dark` have the same keys; every
  accent has `chart-1` … `chart-5`.
- [ ] **Step 2: Run** it. Expected: FAIL (module not found).
- [ ] **Step 3: Generate the module** from the source, never by hand:
  `gh api "repos/shadcn-ui/ui/contents/apps/v4/registry/themes.ts?ref=c666d3cf934de461faf5ebfb24717cf06ab3bbd5" -H "Accept: application/vnd.github.raw"`.
  Keep `name`, `title`, `cssVars.light` → `light`, `cssVars.dark` → `dark`; drop `type` and the `shadcn/schema` import.
  Header comment: source, commit, MIT licence and copyright line from shadcn's `LICENSE.md`.
- [ ] **Step 4: Run** it. Expected: PASS.
- [ ] **Step 5:** `pnpm exports`; commit `feat(theme): add shadcn's theme palettes as data`.

### Task B2: Config type, options, parsing, shuffle

**Files:**
- Create: `src/lib/theme.ts`
- Test: `src/test/theme-config.test.ts`

**Interfaces:**
- Consumes: `THEME_PALETTES` (B1).
- Produces:
  ```ts
  export type BaseColorName = "neutral" | "stone" | "zinc" | "mauve" | "olive" | "mist" | "taupe";
  export type AccentName = "amber" | "blue" | "cyan" | "emerald" | "fuchsia" | "green" | "indigo" | "lime" | "orange"
    | "pink" | "purple" | "red" | "rose" | "sky" | "teal" | "violet" | "yellow";
  export type ThemeColorName = BaseColorName | AccentName;
  export type ChartColorName = "default" | ThemeColorName;
  export type RadiusName = "default" | "none" | "small" | "medium" | "large";
  export type MenuColor = "default" | "inverted";
  export type MenuAppearance = "solid" | "translucent";
  export type MenuAccent = "subtle" | "bold";
  export interface ThemeConfig { version: 1; baseColor: BaseColorName; theme: ThemeColorName;
    chartColor: ChartColorName; radius: RadiusName; menuColor: MenuColor; menuAppearance: MenuAppearance;
    menuAccent: MenuAccent }
  export const DEFAULT_THEME_CONFIG: Readonly<ThemeConfig>; // frozen: parseThemeConfig hands it out as is
  export const BASE_COLORS: readonly BaseColorName[];
  export const ACCENTS: readonly AccentName[];
  export const RADII: readonly { name: RadiusName; value: string | null }[];
  export function themeColorsFor(baseColor: BaseColorName): ThemeColorName[]; // [baseColor, ...ACCENTS]
  export function parseThemeConfig(value: unknown): ThemeConfig;
  export function randomThemeConfig(random?: () => number): ThemeConfig; // a random outside [0, 1) is clamped
  ```

- [ ] **Step 1: Write the failing tests:**
  - `DEFAULT_THEME_CONFIG` equals `{ version: 1, baseColor: "neutral", theme: "neutral", chartColor: "default",
    radius: "default", menuColor: "default", menuAppearance: "solid", menuAccent: "subtle" }`.
  - `RADII` values: `default` → `null`, `none` → `"0rem"` (a unitless `0` would make every `calc()` and `min()` on
    `--radius` invalid), `small` → `"0.45rem"`, `medium` → `"0.625rem"`,
    `large` → `"0.875rem"`.
  - `parseThemeConfig(undefined)`, `("garbage")`, `(42)`, `(null)` → the default.
  - `parseThemeConfig('{"baseColor":"zinc","theme":"blue"}')` (a JSON string) → zinc, blue, the rest default.
  - `parseThemeConfig({ baseColor: "zinc", radius: "huge" })` → zinc, radius `default` (one field at a time).
  - Review focus 3: `parseThemeConfig({ baseColor: "zinc", theme: "stone", chartColor: "stone" })` → theme `zinc`,
    chartColor `zinc`.
  - `themeColorsFor("zinc")` starts with `"zinc"`, has 19 entries, contains no other base colour.
  - Review focus 4: for 200 draws with a seeded `random`, `parseThemeConfig(randomThemeConfig(r))` deep-equals the
    draw.
- [ ] **Step 2: Run** `pnpm jest src/test/theme-config.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** in `src/lib/theme.ts`. No React imports; server-safe.
- [ ] **Step 4: Run** it. Expected: PASS.
- [ ] **Step 5:** `pnpm exports`; commit `feat(theme): add the theme config, its options and parsing`.

### Task B3: Config to CSS

**Files:**
- Modify: `src/lib/theme.ts`
- Test: `src/test/theme-css.test.ts`

**Interfaces:**
- Produces: `export function themeConfigToCss(config: ThemeConfig): string;` (it runs `config` through
  `parseThemeConfig` first, so an unknown value gives its fallback's CSS instead of throwing) and
  `export const MENU_SURFACES: readonly string[]` = the `data-slot` values `dropdown-menu-content`,
  `dropdown-menu-sub-content`, `context-menu-content`, `context-menu-sub-content`, `menubar-content`,
  `menubar-sub-content`, `select-content`.

Rules (spec, "Library: new modules"): selectors are `:root:root` for light and `:root.dark` for dark. That
specificity beats the library's own `:root` and `.dark` whatever order the stylesheets load in. Base colour vars, then
the accent's vars on top when `theme !== baseColor`, never their `chart-*` or `radius` keys; skipped when base and theme
are both `neutral`. `chart-1` … `chart-5` from `chartColor`'s palette unless `default`. `--radius` in the light block
unless `default`. `--link: var(--primary)` in the light block when `theme` is an accent. Menu rules use the effective
palette (neutral when untouched):
- inverted: one rule per mode whose selector lists every surface: `:root:root [data-slot="x"],…` gets the dark values
  and `:root.dark [data-slot="x"],…` the light values of the whole effective palette except `sidebar*` (never
  `chart-*` or `radius`). *Amended by the Part B review (I1):* the plan first listed only `popover`,
  `popover-foreground`, `accent`, `accent-foreground`, `muted-foreground`, `border`, which left text, labels and
  Bold's highlight in the page's mode;
- translucent: `[data-slot="x"]{position:relative;background-color:color-mix(in oklch,var(--popover) 80%,transparent);animation:none}`
  and `[data-slot="x"]::before{content:"";position:absolute;inset:0;z-index:-1;border-radius:inherit;backdrop-filter:blur(12px);pointer-events:none}`
  (shadcn's `transform-menu` pattern; no open animation, because a fading surface hides the pseudo-element's blur).
  *Amended by the Part B review (C1):* the plan first put `backdrop-filter:blur(12px)` on the surface itself, which
  makes it the containing block of the `position: fixed` sub-menus rendered inside it without a portal, so the
  surface's overflow clipped them;
- bold: `:root:root [data-slot="x"],:root.dark [data-slot="x"]{--accent:var(--primary);--accent-foreground:var(--primary-foreground)}`,
  emitted after the inverted rules, so with both on, Bold wins (same specificity, later rule).

Output: the light block, the dark block, then menu rules, one rule per line, keys in palette order.

- [ ] **Step 1: Write the failing tests:**
  - `themeConfigToCss(DEFAULT_THEME_CONFIG) === ""`.
  - zinc/zinc: contains `:root:root{` and `:root.dark{`, the light block contains zinc's `--background:` value from
    `THEME_PALETTES`, no `--chart-1:`, no `--radius:`, no `--link:`.
  - neutral/blue: the light block contains blue's `--primary:`, and `--link:var(--primary)`.
  - Review focus 1: for zinc/blue/amber charts/large, every `--name:` in the light block except `--radius` and
    `--link` also appears in the dark block.
  - `chartColor: "amber"` → both blocks contain `--chart-1:oklch(0.879 0.169 91.605)`.
  - `radius: "large"` → `--radius:0.875rem`; `radius: "none"` → `--radius:0rem`.
  - `menuColor: "inverted"` → the rule whose selector lists `:root:root [data-slot="…"]` for every `MENU_SURFACES`
    entry has `--popover:oklch(0.205 0 0)` (neutral dark) and the dark `--foreground`, `--muted`, `--primary`,
    `--primary-foreground` and `--destructive`, and the `:root.dark` rule the light ones; neither has a `--sidebar*`,
    `--chart-*` or `--radius`; in dark mode nothing of the light-mode rule is left (every base colour and theme).
  - Inverted and Bold, for every base colour with Theme equal to it: the surface's `--accent` resolves to its flipped
    `--primary`, which differs from its `--popover`, in both modes.
  - `menuAppearance: "translucent"` → the bare surface rule has no `backdrop-filter`, and has `position:relative` and
    `animation:none`; the `::before` rule carries `backdrop-filter:blur(12px)`, `z-index:-1` and
    `pointer-events:none`. `menuAccent: "bold"` → contains `--accent:var(--primary)`.
  - Inverted and Bold together: the last rule that sets `--accent` for `:root:root [data-slot="dropdown-menu-content"]`
    sets it to `var(--primary)`.
  - The same config twice gives the same string; one inline snapshot for zinc/blue/amber/large/inverted/translucent/bold.
- [ ] **Step 2: Run** `pnpm jest src/test/theme-css.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `themeConfigToCss`.
- [ ] **Step 4: Run** it. Expected: PASS.
- [ ] **Step 5: Commit** `feat(theme): turn a theme config into css`.

### Task B4: Applying, storing and the pre-paint script

**Files:**
- Modify: `src/lib/theme.ts`
- Test: `src/test/theme-apply.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export const THEME_STYLE_ID = "app-theme";
  export interface StoredTheme { version: 1; config: ThemeConfig; css: string }
  export function applyThemeCss(css: string, id?: string): void;          // "" removes the tag
  export function toStoredTheme(config: ThemeConfig): string;             // JSON of StoredTheme
  export function parseStoredTheme(raw: string | null): StoredTheme | null;
  export function themeBootScript(storageKey: string, id?: string): string; // inline script source
  ```
  The script reads `localStorage[storageKey]`, and if it parses to an object whose `css` is a non-empty string, writes
  it into `<style id>` in `<head>` (creating it). Everything inside `try {} catch {}`. The key goes in through
  `JSON.stringify`, so no quote in it can break out of the string.

- [ ] **Step 1: Write the failing tests** (jsdom):
  - `applyThemeCss("a{}")` twice → exactly one `#app-theme` in `document.head` with text `a{}`; `applyThemeCss("")` →
    none.
  - `parseStoredTheme(toStoredTheme(cfg))` returns `{ version: 1, config: cfg, css: themeConfigToCss(cfg) }`.
  - Review focus 2: `parseStoredTheme` returns `null` for `null`, `"{"`, `'{"version":2,"css":"a{}"}'`,
    `'{"version":1,"css":5}'`, and runs the config through `parseThemeConfig`.
  - Run the script with `new Function(themeBootScript("k"))()`: with `localStorage.k = toStoredTheme(zincBlue)` →
    `#app-theme` holds that CSS; with `localStorage.k = "{"` or `'{"css":5}'` or nothing → no tag, no throw.
  - `themeBootScript('a"b')` contains `"a\"b"`.
- [ ] **Step 2: Run** `pnpm jest src/test/theme-apply.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the four functions. `applyThemeCss` returns early when `document` is undefined.
- [ ] **Step 4: Run** it. Expected: PASS.
- [ ] **Step 5: Commit** `feat(theme): apply, store and pre-paint a theme`.

### Task B5: The `ThemeConfigurator` panel

**Files:**
- Create: `src/custom/theme-configurator/index.tsx`, `docs/components/theme-configurator.md`
- Modify: `README.md` (link the new doc where the other component docs are linked)
- Test: `src/test/theme-configurator.test.tsx`

**Interfaces:**
- Consumes: B2's types, options and `randomThemeConfig`, B3's `themeConfigToCss`, B1's palettes (for swatches);
  primitives `components/select`, `components/toggle-group`, `components/button`, `components/label`,
  `custom/copy-button`.
- Produces:
  ```tsx
  export interface ThemeConfiguratorLabels { baseColor: string; theme: string; chartColor: string;
    chartDefault: string; radius: string; radiusDefault: string; radiusNone: string; radiusSmall: string;
    radiusMedium: string; radiusLarge: string; menuColor: string; menuColorDefault: string; menuColorInverted: string;
    menuAppearance: string; menuSolid: string; menuTranslucent: string; menuAccent: string; menuSubtle: string;
    menuBold: string; shuffle: string; reset: string; copyCss: string; copied: string }
  export const DEFAULT_THEME_CONFIGURATOR_LABELS: ThemeConfiguratorLabels; // the English words above, sentence case
  export interface ThemeConfiguratorProps { value: ThemeConfig; onChange: (next: ThemeConfig) => void;
    labels?: Partial<ThemeConfiguratorLabels>; colorLabels?: Partial<Record<ThemeColorName, string>>;
    testIdPrefix?: string; /* default "theme-configurator" */ className?: string }
  export function ThemeConfigurator(props: ThemeConfiguratorProps): JSX.Element;
  ```
  Controlled; stores nothing. Selects for base colour, theme (options from `themeColorsFor(value.baseColor)`), chart
  colour and radius, each option with a swatch drawn from the palette's light `primary` (base colours: their
  `foreground`) through an inline `background-color` style. Toggle groups for the three two-choice menu options.
  Changing the base colour keeps `theme` and `chartColor` valid by passing the result through `parseThemeConfig`.
  Colour names default to the palettes' `title`. Every control has `data-testid={`${testIdPrefix}-<part>`}` with parts
  `base-color`, `theme`, `chart-color`, `radius`, `menu-color`, `menu-appearance`, `menu-accent`, `shuffle`, `reset`,
  `copy-css`.

- [ ] **Step 1: Write the failing tests** (follow `language-switcher-select.test.tsx` for opening a Radix select in
  jsdom):
  - choosing "Zinc" in `base-color` calls `onChange` once with `{ ...value, baseColor: "zinc" }`;
  - with `value.theme === "neutral"`, switching base to zinc gives `theme: "zinc"` (stays valid);
  - the `theme` select lists 19 options for `baseColor: "zinc"` and none of the other base colours;
  - choosing "Inverted" in `menu-color` → `onChange` with `menuColor: "inverted"`;
  - `reset` → `onChange(DEFAULT_THEME_CONFIG)`; `shuffle` → `onChange` with a value `parseThemeConfig` leaves unchanged;
  - `labels={{ baseColor: "Temel renk" }}` shows "Temel renk" and no "Base colour"; `colorLabels={{ zinc: "Çinko" }}`
    shows "Çinko";
  - `copy-css` puts `themeConfigToCss(value)` on the clipboard (mock `navigator.clipboard.writeText`).
- [ ] **Step 2: Run** `pnpm jest src/test/theme-configurator.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement** the component and write `docs/components/theme-configurator.md` (props table, the stored
  shape, the pre-paint script, a usage example with `applyThemeCss`).
- [ ] **Step 4: Run** it. Expected: PASS.
- [ ] **Step 5:** `pnpm exports`; commit `feat(theme-configurator): add the theme configurator panel`.

### Task B7: Body font option (added 2026-12-09, runs before B6)

Spec: the design's "Amendment 2026-12-09", **Fonts (library)**.

**Files:**
- Modify: `src/lib/theme.ts`, `src/custom/theme-configurator/index.tsx`, `docs/components/theme-configurator.md`,
  `docs/plans/2026-12-08-theme-configurator-design.md` only if the code has to differ from it (say why)
- Test: `src/test/theme-config.test.ts`, `src/test/theme-css.test.ts`, `src/test/theme-configurator.test.tsx`

**Interfaces:**
- Consumes: B2's `ThemeConfig`, `parseThemeConfig`, `randomThemeConfig`; B3's `themeConfigToCss`; B5's panel.
- Produces:
  ```ts
  export type ThemeFontCategory = "sans" | "mono" | "serif";
  export type ThemeFontName = "geist" | "inter" | "noto-sans" | "nunito-sans" | "figtree" | "roboto" | "raleway"
    | "dm-sans" | "public-sans" | "outfit" | "oxanium" | "manrope" | "space-grotesk" | "montserrat"
    | "ibm-plex-sans" | "source-sans-3" | "instrument-sans" | "geist-mono" | "jetbrains-mono" | "noto-serif"
    | "roboto-slab" | "merriweather" | "lora" | "playfair-display" | "eb-garamond" | "instrument-serif";
  export type FontName = "default" | ThemeFontName;
  export const THEME_FONTS: readonly { name: ThemeFontName; label: string; category: ThemeFontCategory }[];
  // in the order above; labels "Geist", "Inter", "Noto Sans", … "Source Sans 3", "EB Garamond", "Instrument Serif"
  export function themeFontVariable(name: ThemeFontName): string; // "--font-" + name
  // ThemeConfig gains `font: FontName`; DEFAULT_THEME_CONFIG.font === "default"
  // ThemeConfiguratorLabels gains font: "Font", fontDefault: "Default", fontSans: "Sans", fontMono: "Mono",
  //   fontSerif: "Serif"
  // ThemeConfiguratorProps gains fonts?: readonly ThemeFontName[]
  ```

- [ ] **Step 1: Write the failing tests:**
  - `THEME_FONTS` has 26 entries: 17 `sans`, 2 `mono`, 7 `serif`, names unique; `themeFontVariable("source-sans-3")`
    is `"--font-source-sans-3"`.
  - `DEFAULT_THEME_CONFIG` deep-equals the B2 shape plus `font: "default"`; `parseThemeConfig({})` gives
    `font: "default"`; `{ font: "lora" }` keeps `"lora"`; `{ font: "comic-sans" }` and `{ font: 7 }` give `"default"`.
  - The 200-draw round trip still holds, and every draw has `font: "default"`.
  - `themeConfigToCss(DEFAULT_THEME_CONFIG) === ""` still holds.
  - `themeConfigToCss({ ...DEFAULT_THEME_CONFIG, font: "inter" })` is exactly
    `:root:root body{--font-sans:var(--font-inter,"Inter"),ui-sans-serif,system-ui,sans-serif;font-family:var(--font-sans)}`
    (adjust only the whitespace to the module's existing `rule()` style, and say so); `"lora"` ends in the serif
    fallback, `"jetbrains-mono"` in the mono fallback; a config with a colour and a font contains both the colour
    blocks and the one body rule.
  - Panel without `fonts`: no `${prefix}-font` control. With `fonts={["inter", "lora"]}`: the select lists
    "Default", "Inter", "Lora" under their group labels; choosing "Lora" calls `onChange` with `font: "lora"`; each
    font option's text has `style.fontFamily` `var(--font-lora)` (and so on). A `value.font` missing from `fonts` is
    still listed, so the select never shows a blank value.
  - Shuffle with `value.font === "lora"` calls `onChange` with `font: "lora"`; Reset gives `font: "default"`.
  - `labels={{ font: "Yazı tipi" }}` shows "Yazı tipi".
- [ ] **Step 2: Run** `pnpm jest src/test/theme-config.test.ts src/test/theme-css.test.ts
  src/test/theme-configurator.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement.** The font rule comes after the colour and menu rules. `data-testid` part `font`. Update
  `docs/components/theme-configurator.md`: the `fonts` prop, the `--font-<name>` contract, a `next/font` example for
  two fonts, and that an app passing no `fonts` shows no font option.
- [ ] **Step 4: Run** the three test files, then the library checks. Expected: green.
- [ ] **Step 5: Commit** `feat(theme-configurator): add a body font option`.

### Task B8: Drop the stored-theme and pre-paint helpers (added 2026-12-09, runs before B6)

Spec: the design's "Amendment 2026-12-09: one theme per app", **Library** bullet.

**Files:**
- Modify: `src/lib/theme.ts` (delete `StoredTheme`, `toStoredTheme`, `parseStoredTheme`, `themeBootScript`; keep
  `applyThemeCss` and `THEME_STYLE_ID`), `src/test/theme-apply.test.ts` (delete the `stored theme` and
  `themeBootScript` describes; keep `applyThemeCss`), `src/custom/theme-configurator/index.tsx` (the doc comment at
  ~298 that says the app saves with `toStoredTheme`), `docs/components/theme-configurator.md`

**Interfaces:**
- Produces: `lib/theme` without the four names. Nothing else in the library imports them.

- [ ] **Step 1: Remove** the four exports and their tests.
- [ ] **Step 2: Docs.** In `docs/components/theme-configurator.md`, replace the storage and pre-paint parts (the
  usage example, the stored-theme section, the pre-paint section, the two "common mistakes" about storing) with the
  server-rendered pattern: the app keeps a `ThemeConfig` (for example in a committed file), a client provider holds
  the draft and renders `<style id={THEME_STYLE_ID}>` with `themeConfigToCss(draft)` (the server renders it too, so
  the theme is in the first paint), and the panel edits that draft. Mention `applyThemeCss` for apps that cannot render
  the tag. Keep the rest of the page.
- [ ] **Step 3: Run** `git grep -n -E "StoredTheme|toStoredTheme|parseStoredTheme|themeBootScript" -- src docs/components README.md CHANGELOG.md`.
  Expected: no output.
- [ ] **Step 4: Run** the library checks (Global constraints). Expected: green; the test count drops by the removed
  tests only.
- [ ] **Step 5: Commit** `refactor(theme): drop the stored-theme and pre-paint helpers`.

### Task B6: Check, open PR 2

> Amended 2026-12-09: before opening, refresh the PR 2 text for B8 and C7 (no stored theme or pre-paint script; the
> real flow is C7's), re-run the checks for the new counts, and get the person's OK on the exact text.

- [ ] **Step 1:** run the library checks. Expected: all green, including `theme-fixed-colours` (the panel's swatches
  use inline styles from palette data, not palette classes).
- [ ] **Step 2:** open the PR (base `fix/theme-tokens`) with a screenshot of the panel in light and dark and the
  "Refs" line for the design document.

---

## Part C: release and core-web

### Task C1: Release 0.6.0

- [ ] **Step 1:** after PR 1 and PR 2 merge, branch `chore/release-0.6.0` from `main`, set `version` to `0.6.0` in
  `package.json`, and add a `CHANGELOG.md` entry: **Added** the theme configurator, theme utilities, palettes, status
  and link tokens; **Fixed** the components that ignored the theme (with the known shifts from Task A7).
- [ ] **Step 2:** checks green; open `chore(release): 0.6.0`.
- [ ] **Step 3 (a library owner):** after merge, push the tag `ui-v0.6.0` on that commit. Wait until the `Publish`
  workflow is green and `0.6.0` is on GitHub Packages before Task C2.

### Task C2: core-web worktree and the bump

**Files:**
- Modify: `apps/web/package.json`, `packages/ui/package.json` (`"@ayasofyazilim-clomerce/ui": "0.6.0"`),
  `pnpm-lock.yaml`

- [ ] **Step 1:** in core-web, `git fetch origin && git worktree add ../core-web-theme-configurator -b
  feat/theme-configurator origin/main`, then `git submodule update --init` there.
- [ ] **Step 2:** set both pins to `0.6.0`, `pnpm install`. Run `pnpm lint`, `pnpm test`, `pnpm build`,
  `pnpm type-check`. Expected: green (the components' look was checked in Task A7).
- [ ] **Step 3: Commit** `chore(deps): bump @ayasofyazilim-clomerce/ui to 0.6.0`.

### Task C3: Storage key, provider, pre-paint script

**Files:**
- Create: `apps/web/src/providers/brand-theme-key.ts`, `apps/web/src/providers/brand-theme.tsx`
- Modify: `apps/web/src/app/[lang]/(main)/layout.tsx`
- Test: `apps/web/test/brand-theme-key.test.ts`

**Interfaces:**
- Consumes: `themeConfigToCss`, `parseStoredTheme`, `toStoredTheme`, `applyThemeCss`, `themeBootScript`,
  `DEFAULT_THEME_CONFIG`, `ThemeConfig` from `@ayasofyazilim-clomerce/ui/lib/theme`; `ApplicationConfigurationTenant`
  (`{ id: string | null; isHost: boolean; … }`) from `@repo/utils/app-config`.
- Produces:
  ```ts
  export function brandThemeKey(tenant: { id: string | null; isHost: boolean }): string; // brand-theme-key.ts
  export function BrandThemeProvider(props: { storageKey: string; children: React.ReactNode }): JSX.Element;
  export function useBrandTheme(): { saved: ThemeConfig; draft: ThemeConfig; setDraft(next: ThemeConfig): void;
    save(): void; discard(): void; isDirty: boolean };
  ```

- [ ] **Step 1: Write the failing test** (Review focus 5): `brandThemeKey({ id: null, isHost: true })` →
  `"app-theme:host"`; `({ id: "00000000-0000-0000-0000-000000000000", isHost: true })` → `"app-theme:host"`;
  `({ id: "3f2a…", isHost: false })` → `"app-theme:3f2a…"`; two different tenant ids give two different keys.
- [ ] **Step 2: Run** `pnpm --filter web test`. Expected: FAIL.
- [ ] **Step 3: Implement** `brandThemeKey`, then the provider. The boot script has already painted the stored theme,
  so the provider must not touch the style tag until it has read storage:
  - `saved` and `draft` start as `null`; the apply effect does nothing while `draft` is `null`. (Starting at the
    default would call `applyThemeCss("")` on mount, remove the painted theme and flash the default on every load.)
  - In a `useLayoutEffect` keyed on `storageKey`: read `parseStoredTheme(localStorage[storageKey])`, set `saved` and
    `draft` (the default when `null`), and when the stored `css` differs from `themeConfigToCss(saved)`, rewrite the
    entry with `toStoredTheme` (palette updates reach stored themes). Keyed on the key, so a tenant switch without a
    reload re-reads.
  - In a `useLayoutEffect` on `draft`: `applyThemeCss(themeConfigToCss(draft))`.
  - On unmount: `applyThemeCss("")`, so a client navigation to the signed-out pages leaves the default theme.
  - `save()` writes `toStoredTheme(draft)` and sets `saved`; `discard()` sets `draft` back to `saved`; `isDirty` is
    `false` while either is `null`.
- [ ] **Step 4: Wire the layout:** compute `brandThemeKey(appConfig.tenant)`; render
  `<script dangerouslySetInnerHTML={{ __html: themeBootScript(key) }} />` as the first child inside `<Providers>`;
  wrap `<AppFrame>` in `<BrandThemeProvider storageKey={key}>`.
- [ ] **Step 5: Run** `pnpm --filter web test`, `pnpm lint`. Expected: PASS.
- [ ] **Step 6: Commit** `feat(appearance): apply the tenant theme before the first paint`.

### Task C4: The Appearance page, menu entry and texts

**Files:**
- Create: `apps/web/src/app/[lang]/(main)/(core)/management/appearance/page.tsx`,
  `apps/web/src/app/[lang]/(main)/(core)/management/appearance/_components/appearance-form.tsx`
- Modify: `apps/web/src/components/app-shell/menu.ts`,
  `apps/web/src/language-data/core/AbpUiNavigation/resources/{en,tr}.json`,
  `apps/web/src/language-data/core/Default/resources/{en,tr}.json`

**Interfaces:**
- Consumes: `useBrandTheme` (C3); `ThemeConfigurator`, `DEFAULT_THEME_CONFIGURATOR_LABELS` type (B5).

- [ ] **Step 1: Page (server).** Follow `management/logs/entity-changes/page.tsx`: `await isUnauthorized({
  requiredPolicies: ["SettingManagement.TimeZone"], lang })`, then render `<AppearanceForm />`.
- [ ] **Step 2: Form (client).** Title, description, the local-only note, `ThemeConfigurator` with
  `value={draft} onChange={setDraft} labels={…from t.Default} testIdPrefix="appearance"`, Save
  (`data-testid="appearance-save"`, disabled when `!isDirty`, `toast.success(t.Default["Appearance.Saved"])`) and
  Discard (`data-testid="appearance-discard"`). Call `discard()` on unmount, so leaving without saving restores the
  saved theme. A sample card: a primary button, a `success` badge, an input and five bars with `bg-chart-1` …
  `bg-chart-5`, so chart colours and radius show.
- [ ] **Step 3: Menu.** Under `management`, after `management/logs`:
  `{ key: "management/appearance", displayName: "Appearance", href: "management/appearance", icon: "Palette",
  policies: ["SettingManagement.TimeZone"], keywords: ["theme", "brand", "colour", "color", "tema", "renk"] }`.
- [ ] **Step 4: Texts**, both files of each resource:

  | Key | en | tr |
  |---|---|---|
  | `AbpUiNavigation.Appearance` | Appearance | Görünüm |
  | `Default.Appearance.Title` | Appearance | Görünüm |
  | `Default.Appearance.Description` | Choose the colours, corners and menu style for this tenant. | Bu kiracının renklerini, köşelerini ve menü stilini seçin. |
  | `Default.Appearance.LocalNote` | For now the theme is saved in this browser only. | Tema şimdilik yalnızca bu tarayıcıda saklanır. |
  | `Default.Appearance.Save` | Save | Kaydet |
  | `Default.Appearance.Discard` | Discard | Vazgeç |
  | `Default.Appearance.Saved` | Theme saved | Tema kaydedildi |
  | `Default.Appearance.Sample` | Sample | Örnek |
  | `Default.ThemeConfigurator.<label>` for each `ThemeConfiguratorLabels` key | the library's English default | Temel renk, Tema, Grafik rengi, Varsayılan, Köşe yuvarlaklığı, Varsayılan, Yok, Küçük, Orta, Büyük, Menü rengi, Varsayılan, Ters, Menü görünümü, Opak, Yarı saydam, Menü vurgusu, Sade, Belirgin, Karıştır, Sıfırla, CSS'i kopyala, Kopyalandı (in the interface's key order) |

  Colour names stay the library's defaults (shadcn's names) in both languages.
- [ ] **Step 5: Run** `pnpm lint` (the `data-testid` rule), `pnpm test`, `pnpm --filter web run init`,
  `pnpm type-check`, `pnpm build`. Expected: green.
- [ ] **Step 6: Commit** `feat(appearance): add the tenant appearance page`.

### Task C6: Fonts and the sample dashboard (added 2026-12-09, runs before C5)

Spec: the design's "Amendment 2026-12-09", **Fonts (core-web)** and **Sample dashboard (core-web)**.

**Files:**
- Create: `apps/web/src/fonts.ts`,
  `apps/web/src/app/[lang]/(main)/(core)/management/appearance/_components/appearance-preview.tsx`,
  `apps/web/test/theme-fonts.test.ts`
- Modify: `apps/web/src/app/[lang]/layout.tsx`, `…/appearance/_components/appearance-form.tsx`,
  `apps/web/src/language-data/core/Default/resources/{en,tr}.json`, `apps/web/test/appearance.test.ts`

**Interfaces:**
- Consumes: B7's `THEME_FONTS`, `themeFontVariable`, `ThemeFontName`, the panel's `fonts` prop and font labels;
  library `custom/charts/*`, `custom/master-data-grid`, `components/{card,badge,button,input,select,switch}`.
- Produces: `fonts.ts` exports `themeFontClassName: string` (every font's `.variable`, space-separated) and
  `THEME_FONT_NAMES: readonly ThemeFontName[]` (all 26, in `THEME_FONTS` order).

- [ ] **Step 1: Write the failing tests** (Vitest runs in node and cannot import `next/font`):
  - `theme-fonts.test.ts` reads `src/fonts.ts` as text: for every `THEME_FONTS` entry there is exactly one
    `variable: "--font-<name>"` literal, and there are no others; every `next/font/google` call lists
    `subsets: ["latin", "latin-ext"]`.
  - `appearance.test.ts`: every new `Default.Appearance.Preview.*` and `Default.ThemeConfigurator.font*` key exists in
    both `en` and `tr`.
- [ ] **Step 2: Run** `pnpm --filter web test`. Expected: FAIL.
- [ ] **Step 3: Fonts.** `fonts.ts` per the spec; `next/font` needs literal options, so write the 26 calls out. Geist
  is `localFont` on `../../public/GeistVariable.woff2` (path relative to the new file) with `variable: "--font-geist"`.
  For a font that is not variable, `weight: ["400", "500", "600", "700"]` (only those it has). Add
  `themeFontClassName` to `<body>`'s classes in `[lang]/layout.tsx`. Check the `Dockerfile` and
  `.github/workflows/*` for a build without network and report what you find (`next/font/google` downloads at build).
- [ ] **Step 4: Page.** In `appearance-form.tsx`: `fonts={THEME_FONT_NAMES}`; Save and Discard move into the header
  row, right of the title (same test ids, same behaviour); the panel column is sticky on wide screens; the left column
  renders `<AppearancePreview />` instead of the sample card. Remove the `Appearance.Sample*` texts if nothing uses
  them any more.
- [ ] **Step 5: Preview.** `appearance-preview.tsx` per the spec, composed from the library's parts. Read
  `docs/components/master-data-grid.md` (in the library) first: if MasterDataGrid writes paging or filters to the URL
  or needs server paging, use `components/table` for the sample table instead and say why. Chart series colours are
  `var(--chart-1)` … `var(--chart-5)`. The row menu opens a dropdown, so the menu options show. Every label comes from
  `t.Default["Appearance.Preview.…"]` (en and tr); sample values (names, amounts, dates) are obviously made up, with
  `example.com` addresses. `data-testid` on every interactive element.
- [ ] **Step 6: Run** `pnpm --filter web test`, `pnpm lint`, `pnpm --filter web run init`, `pnpm type-check`,
  `pnpm build`. Expected: green, or name the check that cannot run and why.
- [ ] **Step 7: Commit** `feat(appearance): add the font option and a sample dashboard`.

### Task C7: One theme per app in `theme.config.ts` (added 2026-12-09, runs before C5)

Spec: the design's "Amendment 2026-12-09: one theme per app".

**Files** (all under `apps/web/`):
- Create: `src/theme.config.ts`,
  `src/app/[lang]/(main)/(core)/management/appearance/_components/theme-config-file.ts`,
  `test/theme-config.test.ts`
- Modify: `src/providers/brand-theme.tsx`, `src/app/[lang]/layout.tsx`, `src/app/[lang]/(main)/layout.tsx`,
  `…/appearance/_components/appearance-form.tsx`, `src/language-data/core/Default/resources/{en,tr}.json`,
  `test/appearance.test.ts`
- Delete: `src/providers/brand-theme-key.ts`, `src/providers/brand-theme-script.tsx`, `test/brand-theme-key.test.ts`

**Interfaces:**
- Consumes: library `ThemeConfig`, `DEFAULT_THEME_CONFIG`, `parseThemeConfig`, `themeConfigToCss`, `THEME_STYLE_ID`
  (all in the pinned tarball already).
- Produces:
  - `theme.config.ts`: `export const themeConfig: ThemeConfig`, an object literal with all nine keys in `ThemeConfig`
    order, holding `DEFAULT_THEME_CONFIG`'s values, under a doc comment saying it is rendered into every page and
    changed by pasting from Management › Appearance › Copy config.
  - `themeConfigFile(config: ThemeConfig): string`: the full text of `theme.config.ts` for `parseThemeConfig(config)`:
    the same import and doc comment, then `export const themeConfig: ThemeConfig = {`, one `  key: value,` line per
    key in `ThemeConfig` order (`version: 1,`; strings with `JSON.stringify`), `};` and a final newline. Prettier
    leaves it unchanged.
  - `BrandThemeProvider({ config, children })` (client): draft state starting from `parseThemeConfig(config)`; renders
    `<style id={THEME_STYLE_ID} dangerouslySetInnerHTML={{ __html: css }} />` before `children` when `css` (from
    `themeConfigToCss(draft)`) is non-empty. The CSS comes only from allow-listed values, which is why the inner HTML
    is safe; say so in a comment. `useBrandTheme()` gives `{ draft, setDraft, reset, isDirty }`; `isDirty` is
    `themeConfigToCss(draft) !== themeConfigToCss(config)`.

- [ ] **Step 1: Write the failing tests.**
  - `theme-config.test.ts`: `parseThemeConfig(themeConfig)` equals `themeConfig`; `themeConfigFile` of
    `{ version: 1, baseColor: "mauve", theme: "blue", chartColor: "fuchsia", radius: "small", menuColor: "inverted",
    menuAppearance: "translucent", menuAccent: "bold", font: "figtree" }` equals the exact expected text (write it out
    in the test); `themeConfigFile` of a config with an unknown value writes the parsed (fixed) value.
  - `appearance.test.ts`: the page texts are `Title`, `Description`, `ConfigNote`, `CopyConfig`, `Copied`,
    `CopyFailed`, `UndoChanges`, `TogglePanel` in `en` and `tr`; `Save`, `Saved`, `Discard` and `LocalNote` are gone
    from both.
- [ ] **Step 2: Run** `pnpm --filter web test`. Expected: FAIL.
- [ ] **Step 3: Theme file and provider.** Create `theme.config.ts` and `theme-config-file.ts`; rewrite
  `brand-theme.tsx` per Interfaces (no `localStorage`, no `applyThemeCss`). In `[lang]/layout.tsx` wrap the body's
  content (outside the `Suspense`) in `<BrandThemeProvider config={themeConfig}>`. In `(main)/layout.tsx` remove the
  boot script, the provider and the key. Delete the key and script files and the key test.
- [ ] **Step 4: Page.** In `appearance-form.tsx`: the draft comes from `useBrandTheme()`; leaving the page calls
  `reset()` (keep the ref pattern). Header buttons: the panel toggle; **Copy config**
  (`data-testid="appearance-copy-config"`, primary, always enabled) writes `themeConfigFile(draft)` with
  `navigator.clipboard.writeText`, then `toast.success(Appearance.Copied)`, or `toast.error(Appearance.CopyFailed)` if
  it rejects or the clipboard is missing; **Undo changes** (`data-testid="appearance-undo"`, outline, disabled unless
  `isDirty`) calls `reset()`. The note under the description is `Appearance.ConfigNote`.
- [ ] **Step 5: Texts** in `Default` `en` / `tr`, replacing `LocalNote`, `Save`, `Saved`, `Discard`:
  - `Appearance.Description`: "Choose the colours, corners, menu style and font for this app." / "Bu uygulamanın
    renklerini, köşelerini, menü stilini ve yazı tipini seçin."
  - `Appearance.ConfigNote`: "The app's theme lives in apps/web/src/theme.config.ts. Copy the config, paste it over
    that file and deploy." / "Uygulamanın teması apps/web/src/theme.config.ts dosyasındadır. Yapılandırmayı
    kopyalayın, bu dosyanın yerine yapıştırın ve yayınlayın."
  - `Appearance.CopyConfig`: "Copy config" / "Yapılandırmayı kopyala"
  - `Appearance.Copied`: "Config copied" / "Yapılandırma kopyalandı"
  - `Appearance.CopyFailed`: "Couldn't copy the config" / "Yapılandırma kopyalanamadı"
  - `Appearance.UndoChanges`: "Undo changes" / "Değişiklikleri geri al"
- [ ] **Step 6: Run** `pnpm --filter web test`, `pnpm lint`, `pnpm --filter web run init`, `pnpm type-check`,
  `pnpm build`. Expected: green, or name the check that cannot run and why.
- [ ] **Step 7: Browser** (controller, in the person's signed-in tab; never sign out). With `theme.config.ts`
  temporarily set to a sample theme (not committed): the server HTML of a signed-in page and of `/en/login` fetched
  with `credentials: "omit"` both contain `<style id="app-theme">`; no hydration warning in the console; the designer
  previews, Copy config puts the expected text on the clipboard, Undo changes and leaving the page bring the file's
  theme back. Then restore the default file.
- [ ] **Step 8: Commit** `feat(appearance): keep one theme per app in theme.config.ts`.

### Task C5: Real flow, open the core-web PR

- [ ] **Step 1:** `pnpm dev`. The person signs in; you check, with screenshots:
  - as an admin, Management › Appearance opens (with `SettingManagement.TimeZone` granted to
    that tenant's admin role); picking Zinc, Blue, Large changes the sidebar, header, page and menus
    at once, in light and dark;
  - reload: the committed theme is in the server HTML (no flash); change something and open another page without
    copying: the committed theme is back (amended 2026-12-09);
  - fonts: every `--font-<name>` from `THEME_FONTS` is non-empty on `getComputedStyle(document.body)`; picking a font
    changes the computed `font-family` of body text, an element with its own `font-sans` class, an `input` and an
    open (portaled) menu, and the value names next/font's self-hosted family, not the bare font name; the sample
    dashboard's charts follow Chart colour;
  - `tr`: every label is Turkish except colour names;
  - a user without `SettingManagement.TimeZone`: no menu entry, and the URL goes to `/[lang]/unauthorized`;
- [ ] **Step 2:** open the PR with the screenshots and what could not be checked.
