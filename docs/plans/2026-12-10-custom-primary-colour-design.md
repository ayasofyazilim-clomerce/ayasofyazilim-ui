# Custom primary colour: design

Extends `docs/plans/2026-12-08-theme-configurator-design.md`. Status: approved 2026-12-10, with the amendments at the end.

## Intent

The theme configurator offers 17 accent colours (shadcn's). A product's brand colour, taken from its logo or brand
guide, is often none of them. An app should be able to use its exact brand colour as the primary colour, and stay
readable in light and dark mode.

## Goals

- Theme gets a **Custom** option; choosing it shows a colour picker (hex field, colour area, hue slider).
- From one hex colour the library makes every token an accent palette sets today, for both modes.
- **Adjust where needed** (decided by the person): the exact colour stays on light-mode buttons; a darker or lighter
  shade is used only where the exact one can't be read.
- Chart colour can follow the custom colour as a five-shade set.
- The colour is saved in the app's `theme.config.ts` like every other option, and rendered on the server.

## Non-goals

- Custom gray base colours. Base colour stays one of the 7.
- Picking light and dark colours separately.
- Colour from an uploaded logo (an eyedropper or image sampling).
- Changing how the 17 shadcn accents behave.

## Anti-goals

- Unreadable button text, or unreadable text drawn with the `link` token, with any colour a person can pick.
- A config an older library version can't read. It must fall back, not break.
- A picked colour that silently goes missing from the copied `theme.config.ts`.

## Known limit

Ten places colour text or small marks with `text-primary` instead of `link`: Button's `link` variant, master-data-grid
link cells, the link hover in `Empty`, `Field` and `Item`, the section-layout-v2 title, the radio dot, select-tabs, the
email-input highlight and the annotated-document-viewer outlines. They keep the exact colour, as they already do with
shadcn's yellow accent, so a light brand colour (a yellow) makes them hard to read on a white page. Moving them to a
readable token changes the default look of every app, so it is a follow-up, not part of this change.

## Approaches considered

| | Approach | Outcome |
|---|---|---|
| A | culori (MIT) computes the tokens in OKLCH; React Aria's `ColorPicker` (already a dependency) is the picker | **Chosen** by the person |
| B | Hand-written colour maths (about 100 lines), React Aria picker | No new dependency, but custom maths to keep; against the OSS-first rule |
| C | CSS relative colours (`oklch(from …)`, `color-mix()`) at runtime | CSS can't choose readable text or guarantee contrast, so "adjust where needed" is impossible |

## The design

### Saved value

`theme: "custom"` plus `customColor: "#rrggbb"` (six-digit hex, lower case). `version` stays 1: the change is additive.

- `parseThemeConfig` keeps `theme: "custom"` only with a valid `customColor` (3- or 6-digit hex, normalised to six,
  lower case); otherwise `theme` falls back to the base colour and `customColor` is dropped. `customColor` is dropped
  whenever `theme` isn't `"custom"`.
- `chartColor: "custom"` is valid only while `theme` is `"custom"`; otherwise it falls back to `"default"`.
- An older library reads `theme: "custom"` as unknown and falls back to the base colour (its existing rule), and
  ignores `customColor`.

### Tokens made from the colour

`C` is the picked colour; contrast is WCAG 2 contrast; "background" is the base colour's own `--background` for that
mode (in dark mode the lighter of `--background` and `--card`: see the second amendment).

| Token | Light | Dark |
|---|---|---|
| `primary` | `C` exactly | `C`, made lighter (same hue and chroma, gamut-mapped) until it has 3:1 against the background; `C` itself if it already has |
| `primary-foreground` | near-white or near-black, whichever contrasts more with `primary`; pure white or black if that one is under 4.5:1 | same rule |
| `sidebar-primary`, `sidebar-primary-foreground` | as `primary` and `primary-foreground` | as `primary` and `primary-foreground` |
| `link` | `primary` if it has 4.5:1 against the background; else darkened until it has | `primary` if it has 4.5:1; else lightened until it has |
| `chart-1` … `chart-5` (only with Chart colour Custom) | the hue and chroma of `C` at the lightness steps of the shadcn ramps (about 0.81, 0.62, 0.55, 0.49, 0.42), gamut-mapped | same as light |

Secondary, ring and everything else come from the base colour, as with an accent. A grey, black or white `C` (no hue)
works and gives greys. Inverted menus and the Bold accent need nothing new: they already read the effective palette
and `var(--primary)`.

### Library

- `src/lib/theme-custom-color.ts`: the token maths above, on `culori/fn` with only the rgb and oklch modes registered.
  Pure functions, no DOM, so `themeConfigToCss` keeps working on the server.
- `src/lib/theme.ts`: the new field and parse rules; `themeConfigToCss` uses the made tokens for a custom theme.
  `randomThemeConfig` never draws Custom, and the panel's Shuffle keeps a custom theme and its colour (a brand
  decision, like the font).
- `src/aria/color-picker.tsx`: a reusable inline picker built on React Aria's `ColorPicker`: a `ColorArea`, a hue
  `ColorSlider` and a hex `ColorField`, laid out in place with no popover. On a phone the configurator panel is a
  Radix modal sheet, and a React Aria popover portalled to `body` would sit outside its focus trap; inline avoids that.
  Theme tokens only; every label is a prop with an English default. Documented in `docs/components/`.
- The theme configurator panel: Custom at the end of the Theme list; the picker shown inline under it while Custom is
  chosen, starting from the current theme's light primary. Chart colour lists Custom while Theme is Custom. New labels
  are props.
- `culori` becomes a dependency (reason in the PR), and joins Jest's list of ESM packages to transform. Its types come
  from `@types/culori` (4.0.1, covers `culori/fn`) as a dev dependency; no culori type appears in an exported
  signature, so consumers never need it.
- CHANGELOG entry under Unreleased.

### core-web (separate PR, after the release)

- Bump to the release, and pass the new labels in English and Turkish.
- Copy config: `theme-config-file.ts` writes a fixed list of nine keys, so it must also write `customColor` when the
  config has one, with a test. Without it the picked colour is lost from the pasted file.

## Tests and checks

- Parse: the round trip, a bad or missing hex, Custom on an older shape, `chartColor: "custom"` without Custom.
- Tokens, over a set of colours (navy `#14213d`, yellow `#ffc300`, pure red, mid grey, white, black) on every base
  colour: light `primary` is exactly `C`; `primary-foreground` has 4.5:1 or more in both modes; dark `primary` has 3:1
  or more against the background; `link` has 4.5:1 or more in both modes; every chart shade is in the sRGB gamut.
- The picker: keyboard use and the hex field, light and dark, and inside the 375 px phone sheet.
- The library's usual checks; then the real flow in core-web: pick Custom, Copy config, paste over
  `theme.config.ts`, reload, and the colour is in the first HTML of every page. Also yellow `#ffc300` on the sample
  dashboard in light mode, to see the known limit.

## Release order

Library PR → release 0.7.0 (it also carries the combobox change from #1145) → core-web PR with the bump and labels.

## Left to the builder

- The exact lightness steps and the search method for the lighter or darker shades, within the rules above.
- The near-white and near-black values (the stylesheet's own ones are the starting point).
- The picker's layout inside the panel.

## Amendment 2026-12-10: exact colour on request

Decided by the person after approving the design: the readability adjustment can be turned off.

- The panel shows a checkbox **Use the exact colour everywhere** under the picker while Theme is Custom, off by
  default, with a hint that dark mode and links may then be hard to read.
- Saved as `exactColor: true`, only while Theme is Custom and only when ticked; `parseThemeConfig` drops it otherwise
  and keeps only the boolean `true`.
- When on, `primary` and `sidebar-primary` are `C` in both modes and `link` is `C` in both modes. `primary-foreground`
  and `sidebar-primary-foreground` still take near-white or near-black by contrast (not a colour the person picked, so
  nothing is blocked). Chart colours are unchanged.
- The first anti-goal holds unless the person ticks this box.
- core-web's Copy config writes `exactColor` too, under the same fix as `customColor`.

## Amendment 2026-12-10: dark mode reads on cards too

Decided after the real flow. Cards, popovers and the sidebar are a step lighter than the page in dark mode, so a dark
brand colour measured against `--background` alone fell short there (navy: link 4.09:1 and primary 2.74:1 on a card).
Dark mode now measures against the lighter of the base colour's dark `--background` and `--card`; popovers and the
sidebar share the card's colour in every base colour. Light mode is unchanged. Navy on Neutral becomes dark `primary`
`#536484` (3.01:1 on a card) and `link` `#6f80a2` (4.51:1 on a card).
