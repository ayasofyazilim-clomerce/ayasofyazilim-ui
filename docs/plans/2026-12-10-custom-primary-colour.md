# Custom primary colour Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Theme gets a Custom option: one picked hex colour becomes every token an accent sets, adjusted for
readability unless the person asks for the exact colour everywhere.

**Architecture:** A pure module (`src/lib/theme-custom-color.ts`, culori) turns a hex colour into per-mode tokens.
`src/lib/theme.ts` gains the `customColor` and `exactColor` fields, parses them and feeds the tokens into
`themeConfigToCss`. A reusable `InlineColorPicker` (React Aria's colour components, no popover) is shown inline in the
theme configurator while Theme is Custom.

**Tech Stack:** TypeScript, React 19, culori 4 (`culori/fn`), react-aria-components 1.22, Jest + Testing Library.

**Spec:** `docs/plans/2026-12-10-custom-primary-colour-design.md` (with its amendment "exact colour on request").

## Global Constraints

- Focused test runs use `pnpm exec jest <path>`: `pnpm test` also runs the native package's tests and passes
  extra arguments to them, not to Jest.

- Dependencies: `culori` `^4.0.2` in `dependencies`; `@types/culori` `^4.0.1` in `devDependencies`. Import only from
  `culori/fn`, registering `modeRgb`, `modeLrgb` and `modeOklch` (`wcagContrast` throws without `lrgb`: checked).
  No culori type in any exported signature.
- Every colour the library writes or emits is `#rrggbb`, lower case.
- `version` stays `1`; `customColor` and `exactColor` are additive and appear in a parsed config only while
  `theme === "custom"` (`exactColor` only as `true`).
- Contrast is WCAG 2 (`contrastRatio`). Unless `exactColor`: `primary-foreground` ≥ 4.5 against `primary`; dark
  `primary` ≥ 3 against the dark background; `link` ≥ 4.5 against each mode's background. With `exactColor`, only the
  foreground rule applies.
- Near-white `#fafafa`, near-black `#0a0a0a`; when the better of the two is under 4.5:1, the better of `#ffffff` and
  `#000000`.
- Chart lightness steps (shadcn's blue ramp): `[0.809, 0.623, 0.546, 0.488, 0.424]` for `chart-1` … `chart-5`.
- `theme.ts` and `theme-custom-color.ts` stay free of React and the DOM (they run on the server).
- Every label and aria text is an optional prop with an English default. UI chrome uses theme tokens only; the
  colour samples are data and may be inline styles.
- Every interactive element has a `data-testid` built from the component's `testIdPrefix`.
- After adding a module: `pnpm exports`, and commit the `package.json` change.
- Public repository: no customer, person or host names. Conventional Commits, lower-case subject, trailer
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Never `--no-verify`.

## Review Focus

- A hand-edited `theme.config.ts`: `customColor` without `#`, upper case, three digits, eight digits, a number;
  `exactColor: "true"`; `theme: "custom"` with no colour. Each normalises or falls back and never throws (Task 2).
- Grey, white and black have no hue in OKLCH. No token may come out `NaN` or as a non-hex string (Task 1).
- Dragging the colour area through black while the parent echoes the hex back must keep the hue: a plain
  hex round trip resets it to 0 (Task 3).
- Typing an incomplete hex (`#12`) and leaving the field must emit nothing and keep the current colour (Task 3).
- Changing Base colour, Radius or a menu option while Custom keeps `theme`, `customColor` and `exactColor` (Task 4).

---

### Task 1: Colour maths

**Files:**
- Modify: `package.json`, `pnpm-lock.yaml` (`pnpm add -w culori@^4.0.2`, `pnpm add -w -D @types/culori@^4.0.1`: the library is the workspace root, so
  pnpm needs `-w`)
- Modify: `jest.config.ts` (add `culori` to the `transformIgnorePatterns` alternation; `culori/fn` is ESM only)
- Create: `src/lib/theme-custom-color.ts`
- Test: `src/test/theme-custom-color.test.ts`

**Interfaces:**
- Consumes: `CssVars` from `src/lib/theme-palettes.ts`.
- Produces:
  ```ts
  export function normalizeHexColor(value: unknown): string | null;
  export function cssColorToHex(value: string): string | null;
  export function contrastRatio(a: string, b: string): number;
  export interface CustomColorBackgrounds { light: string; dark: string }
  export interface CustomColorOptions { exact?: boolean }
  /** Per mode: primary, primary-foreground, sidebar-primary, sidebar-primary-foreground, link. */
  export function customColorVars(
    hex: string,
    backgrounds: CustomColorBackgrounds,
    options?: CustomColorOptions,
  ): { light: CssVars; dark: CssVars };
  /** chart-1 … chart-5, the same for both modes. */
  export function customChartVars(hex: string): CssVars;
  ```

- [ ] **Step 1: Write the failing tests** in `src/test/theme-custom-color.test.ts`:

  ```ts
  const COLOURS = ["#14213d", "#ffc300", "#ff0000", "#808080", "#ffffff", "#000000"];
  const BASES = THEME_PALETTES.filter((p) => BASE_COLORS.includes(p.name as BaseColorName));
  const HEX = /^#[0-9a-f]{6}$/;

  it("normalises a hex colour or gives null", () => {
    expect(normalizeHexColor("#14213D")).toBe("#14213d");
    expect(normalizeHexColor("#abc")).toBe("#aabbcc");
    expect(normalizeHexColor(" #ffc300 ")).toBe("#ffc300");
    for (const bad of ["14213d", "#14213d80", "#12", "", 0x14213d, undefined, null]) {
      expect(normalizeHexColor(bad)).toBeNull();
    }
  });
  it("turns any CSS colour into hex", () => {
    expect(cssColorToHex("oklch(1 0 0)")).toBe("#ffffff");
    expect(cssColorToHex("oklch(0.145 0 0)")).toBe("#0a0a0a");
    expect(cssColorToHex("#ABC")).toBe("#aabbcc");
    expect(cssColorToHex("not a colour")).toBeNull();
  });
  it("measures WCAG contrast", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBe(21);
    expect(contrastRatio("oklch(1 0 0)", "#000000")).toBeCloseTo(21, 5);
  });
  it("keeps every token readable for every colour on every base colour", () => {
    // for each COLOURS × BASES (backgrounds = { light: base.light.background, dark: base.dark.background }):
    //   light.primary === colour; every value matches HEX;
    //   sidebar-primary === primary and sidebar-primary-foreground === primary-foreground, per mode;
    //   contrastRatio(primary-foreground, primary) >= 4.5, per mode;
    //   contrastRatio(dark.primary, backgrounds.dark) >= 3;
    //   contrastRatio(link, backgrounds[mode]) >= 4.5, per mode.
  });
  it("adjusts only where the exact colour can't be read", () => {
    const neutral = { light: "oklch(1 0 0)", dark: "oklch(0.145 0 0)" };
    const navy = customColorVars("#14213d", neutral);
    expect(navy.light).toMatchObject({ primary: "#14213d", "primary-foreground": "#fafafa", link: "#14213d" });
    expect(navy.dark).toMatchObject({ primary: "#4d5e7e", link: "#68799a" });
    const yellow = customColorVars("#ffc300", neutral);
    expect(yellow.light).toMatchObject({ primary: "#ffc300", "primary-foreground": "#0a0a0a", link: "#9a6f00" });
    expect(yellow.dark).toMatchObject({ primary: "#ffc300", link: "#ffc300" });
  });
  it("uses the exact colour everywhere when asked", () => {
    // for each COLOURS on the neutral backgrounds with { exact: true }:
    //   primary, sidebar-primary and link === colour in both modes; foreground still >= 4.5 against primary.
  });
  it("makes five chart shades from the colour, darker each step", () => {
    // customChartVars("#14213d"): keys exactly chart-1 … chart-5, all HEX, OKLCH lightness strictly decreasing.
    // customChartVars("#808080"): every shade a grey (r === g === b).
  });
  ```

  The pinned values in "adjusts only where …" follow from the search in Step 3 (checked with a prototype).

- [ ] **Step 2: Run them to see them fail**

  Run: `pnpm exec jest src/test/theme-custom-color.test.ts`
  Expected: FAIL, cannot find module `../lib/theme-custom-color`.

- [ ] **Step 3: Implement `src/lib/theme-custom-color.ts`**

  - `normalizeHexColor`: a string, trimmed, matching `/^#([0-9a-f]{3}|[0-9a-f]{6})$/i`, expanded to six digits,
    lower case; anything else `null`.
  - `cssColorToHex`: culori `parse`, then `toGamut("rgb", "oklch")`, then `formatHex`; `null` when `parse` fails.
  - `contrastRatio`: `wcagContrast`.
  - Foreground: as Global Constraints.
  - The shade search, used for dark `primary` (min 3, lighter), light `link` (min 4.5, darker) and dark `link`
    (min 4.5, lighter). It keeps the colour's own hue and chroma and checks the rounded hex, so the result always
    meets the minimum:

    ```ts
    function shade(hex: string, background: string, min: number, direction: "lighter" | "darker"): string {
      if (contrastRatio(hex, background) >= min) return hex;
      const { l, c, h } = oklch(hex);                  // grey, white, black have no h: use h ?? 0
      const at = (lightness: number) => formatHex(toRgb({ mode: "oklch", l: lightness, c, h: h ?? 0 }));
      let lo = l, hi = direction === "lighter" ? 1 : 0;  // hi always passes: white or black
      for (let i = 0; i < 24; i++) {
        const mid = (lo + hi) / 2;
        if (contrastRatio(at(mid), background) >= min) hi = mid; else lo = mid;
      }
      return at(hi);
    }
    ```

  - `exact: true`: `primary`, `sidebar-primary` and `link` are the colour itself in both modes.
  - `customChartVars`: the colour's hue and chroma at each lightness step, gamut-mapped, `formatHex`.

- [ ] **Step 4: Run them to see them pass**

  Run: `pnpm exec jest src/test/theme-custom-color.test.ts`
  Expected: PASS.

- [ ] **Step 5: Regenerate the exports, type-check, commit**

  Run: `pnpm exports && pnpm type-check`
  Expected: `./lib/theme-custom-color` is added to both exports maps; no errors.

  ```bash
  git add package.json pnpm-lock.yaml jest.config.ts src/lib/theme-custom-color.ts src/test/theme-custom-color.test.ts
  git commit -m "feat(theme): turn one hex colour into readable theme tokens"
  ```

### Task 2: Config fields and CSS

**Files:**
- Modify: `src/lib/theme.ts`
- Test: `src/test/theme-config.test.ts`, `src/test/theme-css.test.ts`

**Interfaces:**
- Consumes: `normalizeHexColor`, `customColorVars`, `customChartVars` (Task 1).
- Produces:
  ```ts
  export type ThemeName = ThemeColorName | "custom";
  export type ChartColorName = "default" | ThemeColorName | "custom";
  export interface ThemeConfig {
    // … existing fields; theme widens to ThemeName
    theme: ThemeName;
    /** "#rrggbb"; present only while theme is "custom". */
    customColor?: string;
    /** Skip the readability adjustment; present (as true) only while theme is "custom". */
    exactColor?: boolean;
  }
  ```
  `themeColorsFor`, `randomThemeConfig` and `DEFAULT_THEME_CONFIG` keep their signatures and values.

- [ ] **Step 1: Write the failing tests**

  In `theme-config.test.ts`, `describe("custom colour", …)`:
  - `"keeps a custom theme with a valid colour, normalised"`: `{ ...DEFAULT_THEME_CONFIG, theme: "custom",
    customColor: "#14213D" }` → `{ ...DEFAULT_THEME_CONFIG, theme: "custom", customColor: "#14213d" }`.
  - `"falls back to the base colour for custom without a valid colour"`: for `customColor` in `["14213d",
    "#14213d80", 42, undefined]` with `baseColor: "zinc"` → `theme: "zinc"` and
    `expect(result).not.toHaveProperty("customColor")`.
  - `"drops customColor and exactColor when the theme isn't custom"`: `{ theme: "blue", customColor: "#14213d",
    exactColor: true }` → exactly `{ ...DEFAULT_THEME_CONFIG, theme: "blue" }`.
  - `"keeps exactColor only as true, only with custom"`: `true` kept; `false`, `"true"`, `1` → no `exactColor` key.
  - `"allows Chart colour Custom only with a custom theme"`: with custom → `"custom"`; with `theme: "blue"` →
    `"default"`.
  - `"keeps custom on every base colour"` (all of `BASE_COLORS`).
  - `"parses a JSON string with a custom theme"`.
  - `"is idempotent for custom configs"`: `parseThemeConfig(parseThemeConfig(x))` equals `parseThemeConfig(x)`.
  - `"never draws custom in a shuffle"`: 200 draws with a seeded `random`, none has `theme` or `chartColor` `"custom"`.

  In `theme-css.test.ts`:
  - `"sets the custom colour's tokens in both blocks"`: `withConfig({ theme: "custom", customColor: "#14213d" })`:
    for each mode, the block holds `primary`, `primary-foreground`, `sidebar-primary`, `sidebar-primary-foreground`
    and `link` with the values of `customColorVars("#14213d", { light: palette("neutral").light.background, dark:
    palette("neutral").dark.background })[mode]`; the CSS has no `link:var(--primary)`.
  - `"measures the custom colour against the base colour's backgrounds"`: same with `baseColor: "zinc"` and zinc's
    backgrounds.
  - `"uses the exact colour in dark mode and for links when exactColor is on"`: dark `primary` and both `link`s are
    `#14213d`.
  - `"takes the chart colours from the custom colour when Chart colour is Custom"`: both blocks equal
    `customChartVars("#14213d")`.
  - `"gives an inverted menu the other mode's custom tokens"`: the light-mode menu rule holds the dark `primary`.
  - Extend `"sets every light variable in the dark block too, for every base colour and theme"` with
    `{ baseColor, theme: "custom", customColor: "#14213d", chartColor: "custom" }` for each base colour.

- [ ] **Step 2: Run them to see them fail**

  Run: `pnpm exec jest src/test/theme-config.test.ts src/test/theme-css.test.ts`
  Expected: FAIL on the new tests (custom falls back to the base colour); the existing tests pass.

- [ ] **Step 3: Implement in `src/lib/theme.ts`**

  - `parseThemeConfig`: `customColor = normalizeHexColor(raw.customColor)`; `theme` is `"custom"` when
    `raw.theme === "custom"` and `customColor` is not null, else today's rule; `chartColor` `"custom"` only with a
    custom theme, else `"default"`; add `customColor` and (when `raw.exactColor === true`) `exactColor: true` only
    to a custom result. Update the doc comment's parsing rules.
  - `effectiveVars`: for a custom theme, the base colour's vars plus `customColorVars(customColor, base
    backgrounds, { exact: exactColor })[mode]` (link included, so both blocks and the inverted menus get it).
    `palette()` is only called with a `ThemeColorName`.
  - `modeDeclarations`: chart vars from `customChartVars(customColor)` when `chartColor === "custom"`.
  - File header comment: mention the custom colour.

- [ ] **Step 4: Run all theme tests to see them pass**

  Run: `pnpm exec jest src/test/theme`
  Expected: PASS, the existing ones included.

- [ ] **Step 5: Type-check and commit**

  Run: `pnpm type-check` → no errors.

  ```bash
  git add src/lib/theme.ts src/test/theme-config.test.ts src/test/theme-css.test.ts
  git commit -m "feat(theme): add a custom primary colour to the theme config"
  ```

### Task 3: InlineColorPicker

The design calls the module `src/aria/color-picker.tsx`; it is `inline-color-picker.tsx` here so it isn't confused
with React Aria's own `ColorPicker`, which `aria/index` re-exports.

**Files:**
- Create: `src/aria/inline-color-picker.tsx`
- Create: `docs/components/inline-color-picker.md`; Modify: `README.md` (Component docs list)
- Test: `src/test/inline-color-picker.test.tsx`

**Interfaces:**
- Produces:
  ```ts
  export interface InlineColorPickerLabels { label: string; area: string; hue: string; hex: string }
  export const DEFAULT_INLINE_COLOR_PICKER_LABELS: InlineColorPickerLabels =
    { label: "Colour", area: "Saturation and brightness", hue: "Hue", hex: "Hex" };
  export interface InlineColorPickerProps {
    /** "#rrggbb" */
    value: string;
    /** Always "#rrggbb", lower case. */
    onChange: (hex: string) => void;
    labels?: Partial<InlineColorPickerLabels>;
    /** Default "color-picker": `-area`, `-hue`, `-hex`. */
    testIdPrefix?: string;
    className?: string;
  }
  export function InlineColorPicker(props: InlineColorPickerProps): React.JSX.Element;
  ```

- [ ] **Step 1: Write the failing tests** in `src/test/inline-color-picker.test.tsx` (copy the pointer-capture
  `beforeAll` from `theme-configurator.test.tsx`):
  - `"labels the group, the area, the hue slider and the hex field in English"`: `getByRole("group", { name:
    "Colour" })`; `getByRole("textbox", { name: "Hex" })`; test ids `color-picker-area`, `color-picker-hue`,
    `color-picker-hex` exist.
  - `"typing a hex and leaving the field emits it in lower case"`: value `#14213d`; clear the hex field, type
    `#FF0000`, Tab → `onChange` called with `"#ff0000"`.
  - `"an incomplete hex emits nothing and shows the colour again"`: type `#12`, Tab → `onChange` not called; field
    value matches `/^#14213d$/i`.
  - `"the hue slider moves with the arrow keys"`: value `#ff0000`; focus the slider inside `color-picker-hue`,
    PageUp → `onChange` called once with a hex other than `#ff0000`. (From a dark colour one 1° step can round to
    the same hex.)
  - `"emits nothing when the hex doesn't change"`: value `#14213d`; clear the hex field, type `#14213D`, Tab →
    `onChange` not called.
  - `"keeps the hue when the colour passes through black"`: a controlled wrapper (`useState`) starting at `#14213d`
    (hue ≈ 221°); PageDown on the area's brightness slider until the value is `#000000`; the hue slider's
    `aria-valuenow` (or input value) is still above 200.
  - `"shows labels passed in"` and `"prefixes the test ids with testIdPrefix"`.

- [ ] **Step 2: Run them to see them fail**

  Run: `pnpm exec jest src/test/inline-color-picker.test.tsx`
  Expected: FAIL, module not found.

- [ ] **Step 3: Implement `src/aria/inline-color-picker.tsx`**

  From `react-aria-components`: `ColorPicker`, `ColorArea` (`colorSpace="hsb"`, `xChannel="saturation"`,
  `yChannel="brightness"`) with `ColorThumb`, `ColorSlider` (`colorSpace="hsb"`, `channel="hue"`) with `SliderTrack`
  and `ColorThumb`, and `ColorField` with `Label` and `Input`, inside a `role="group"` labelled by `labels.label`.
  Everything in place, no popover (the configurator panel is a Radix modal sheet on phones). Keep React Aria's
  `Color` in local state and replace it only when `value` differs from that colour's hex, so the hue survives
  black and greys. Emit `color.toString("hex").toLowerCase()`, and only when it differs from the last emitted
  value (or `value`), so a drag that doesn't change the hex doesn't re-render the panel. Theme tokens for borders, rings and text.

- [ ] **Step 4: Run them to see them pass**

  Run: `pnpm exec jest src/test/inline-color-picker.test.tsx`
  Expected: PASS.

- [ ] **Step 5: Docs, exports, commit**

  `docs/components/inline-color-picker.md` in the shape of the other pages (When to use, Minimal example, Props,
  Labels, Notes: hex in and out; React Aria words its channel names itself, from the app's `I18nProvider` locale).
  Add it to the README's Component docs list. Run `pnpm exports && pnpm type-check`.

  ```bash
  git add src/aria/inline-color-picker.tsx src/test/inline-color-picker.test.tsx docs/components/inline-color-picker.md README.md package.json
  git commit -m "feat(inline-color-picker): add an inline colour picker on react aria"
  ```

### Task 4: The configurator panel

**Files:**
- Modify: `src/custom/theme-configurator/index.tsx`
- Modify: `docs/components/theme-configurator.md`, `CHANGELOG.md`
- Test: `src/test/theme-configurator.test.tsx`

**Interfaces:**
- Consumes: `ThemeName`, the config fields (Task 2); `cssColorToHex` (Task 1); `InlineColorPicker` (Task 3);
  `Checkbox` from `components/checkbox`.
- Produces: new `ThemeConfiguratorLabels` keys with these English defaults:
  `custom: "Custom"`, `customColor: "Custom colour"`, `customColorArea: "Saturation and brightness"`,
  `customColorHue: "Hue"`, `customColorHex: "Hex"`, `exactColor: "Use the exact colour everywhere"`,
  `exactColorHint: "Dark mode and links may be hard to read."`. Test ids: `<prefix>-custom-color-area`,
  `-custom-color-hue`, `-custom-color-hex`, `<prefix>-exact-color`.

- [ ] **Step 1: Write the failing tests** in `theme-configurator.test.tsx`:
  - `"lists Custom last in Theme"`: 19 options for zinc, the last named "Custom".
  - `"choosing Custom starts from the current theme's light primary"`: from `theme: "blue"` → `onChange` with
    `{ ...value, theme: "custom", customColor: cssColorToHex(lightVar("blue", "primary")) }`.
  - `"shows the picker and the exact-colour box only while Theme is Custom"`.
  - `"typing a hex in the picker sets customColor"`: custom `#14213d`, type `#ffc300` + Tab → `customColor:
    "#ffc300"`, everything else unchanged.
  - `"ticking the box sets exactColor; unticking removes it"`.
  - `"lists Custom in Chart colour only while Theme is Custom"`.
  - `"changing the base colour keeps the custom colour"`: custom + `exactColor` → choose Zinc → `theme`,
    `customColor`, `exactColor` unchanged.
  - `"changing the radius keeps the custom colour"`: the same with Radius Large.
  - `"shuffle keeps a custom theme, its colour and exactColor"`.
  - Extend `"shows labels passed in instead of the English ones"` and `"labels every control"` with the new keys.

- [ ] **Step 2: Run them to see them fail**

  Run: `pnpm exec jest src/test/theme-configurator.test.tsx`
  Expected: FAIL on the new tests.

- [ ] **Step 3: Implement**

  - Theme options: `themeColorsFor(base)`, then Custom (its swatch is `customColor`, or an empty ring).
  - Choosing Custom: `onChange(parseThemeConfig({ ...value, theme: "custom", customColor:
    cssColorToHex(<the current theme's light primary>) }))`.
  - While Custom, under the Theme select: `InlineColorPicker` (labels from the new keys, `testIdPrefix`
    `<prefix>-custom-color`), then the checkbox with its hint. Both go through `parseThemeConfig`.
  - Chart colour: Default, the colours, then Custom only while Theme is Custom.
  - Shuffle: a random config that keeps `font` and, when custom, `theme`, `customColor` and `exactColor`.

- [ ] **Step 4: Run all tests**

  Run: `pnpm test`
  Expected: PASS.

- [ ] **Step 5: Docs, CHANGELOG, commit**

  `theme-configurator.md`: the new label keys in the table; Theme, Chart colour and Shuffle in The options; a
  "Custom colour" section (one hex in `customColor`, the tokens it sets and the readability rules, `exactColor`, the
  saved shape) and the design's known limit (the ten `text-primary` uses).
  `CHANGELOG.md` under Unreleased: **Added**: the custom primary colour and `exactColor`, `lib/theme-custom-color`,
  `aria/inline-color-picker`, the `culori` dependency (why). **Changed**: `ThemeConfig.theme` widens to `ThemeName`
  and `ChartColorName` gains `"custom"`, so code that passes `config.theme` where a `ThemeColorName` is expected
  must handle `"custom"`.

  ```bash
  git add src/custom/theme-configurator/index.tsx src/test/theme-configurator.test.tsx docs/components/theme-configurator.md CHANGELOG.md
  git commit -m "feat(theme): pick a custom primary colour in the theme configurator"
  ```

## After the tasks

1. **Checks** (AGENTS.md): `pnpm install --frozen-lockfile && pnpm lint && pnpm type-check && pnpm test && pnpm build`,
   then `gitleaks git --redact --no-banner .`.
2. **Real flow**: `pnpm pack`, pin the tarball in a core-web worktree (never committed), open Management ›
   Appearance: navy `#14213d` and yellow `#ffc300`, light and dark, exact colour off and on, the sample dashboard in
   light mode with yellow (the known limit), the picker by keyboard and inside the 375 px phone sheet. In the same
   worktree, make `theme-config-file.ts` write `customColor` and `exactColor`, then Copy config, paste over
   `theme.config.ts`, reload, and check the colour is in the first HTML; keep that change uncommitted for step 4.
   Screenshots for the PR.
3. **PR** (with the person's OK of the text), review, merge; then the `chore(release): 0.7.0` PR (it also carries
   #1145's combobox change) and the `ui-v0.7.0` tag by an owner.
4. **core-web PR** after the release: bump to 0.7.0 in `apps/web/package.json` and `packages/ui/package.json`; the
   new `ThemeConfigurator.*` keys in `en.json` and `tr.json`; `theme-config-file.ts` writes `customColor` and
   `exactColor` when set (already tried in step 2), with a test; then the same paste-and-reload check on the
   released version.
