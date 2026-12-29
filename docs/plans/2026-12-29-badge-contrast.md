# Badge: readable text on the coloured badges

## Goal

The text of every coloured `Badge` reaches 4.5:1 in light and dark, at rest and as a hovered link, on the page and on a
card. Fills and borders stay. `gray` (4.34:1 in light) is a separate decision. An app that sets
`--badge-<status>-text` keeps its colour.

## Before (default theme; lowest of page and card, at rest and hovered)

| | light | dark |
|---|---|---|
| `warning` | 1.83 | 5.78 |
| `success` | 2.56 | 4.25 |
| `info` | 2.95 | 3.74 |
| `destructive` | 3.31 | 4.66 |
| the ten palette badges | 1.79 to 3.71 | 2.66 to 6.24 |

## Approach

1. Status badges (`src/styles/globals.css`): the text is the status colour mixed in oklab with `--foreground`,
   `--badge-text-share` of it colour: 55% in light, 75% in dark (at 75% `info` also passes on a `--muted` surface).
   The mix is declared in `@theme inline` and never finished in `:root`, where it would keep the page's
   `--foreground`. The app's own `--badge-<status>-text` still wins.
2. Palette badges (`src/components/badge.tsx`): text 700 in light, 300 in dark.
3. A palette badge used as a link: in light, the hover fill is 200 with text 800. Dark keeps a 900 fill at 90% and
   text 300, as explicit `dark:` hover classes, or the light hover would win.

OSS used: CSS `color-mix`, already used there. Custom code: none.

## After

| | light | dark |
|---|---|---|
| status badges | 5.49 to 8.78 | 5.42 to 7.04 |
| palette badges | 4.56 to 6.73 | 5.49 to 9.36 |

## Risk

- Every app looks slightly different, and picture tests may change. Rollback: revert, or an app sets
  `--badge-<status>-text`.
- On a filled blue, green or red header the tinted badges get better but stay under 4.5:1. `docs/components/app-shell.md`
  already warns about it.
- Similar tints outside `Badge` (the relation canvas, the image canvas, outline buttons, destructive menu items) are not
  changed.

## Verification

A test computes the contrast from the shipped values for all 14 coloured badges, light and dark, at rest and hovered.
Chromium screenshots in light and dark, with the default and a custom theme. The repository's checks.
