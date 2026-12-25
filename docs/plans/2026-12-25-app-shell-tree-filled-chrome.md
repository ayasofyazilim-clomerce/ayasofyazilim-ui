# AppShell: filled chrome in the tree layout

Status: approved (v2) by an independent review; building.

## Goal

`chrome="filled"` (an app passes it when its theme has `chromeColor: "primary"`) fills the header and the rail in
`navLayout="rail"` only. In `navLayout="tree"` it is ignored, so the theme setting does nothing there. Make it work in
the tree layout: the header, the sidebar with everything in it (brand, filter field, nested entries, current entry,
badges, row actions, user menu), the icon-collapsed sidebar and the phone drawer, in light and dark mode.

Without `chrome="filled"` nothing changes: no attribute, no computed colour.

## Approach

Reuse what the rail layout has: the `chrome-surface` utility, which re-points the tokens the contents
read, the `FILLED` classes in `src/custom/app-shell/index.tsx`, and the canvas scope in `globals.css`, which already
matches any `sidebar-inset` under the attribute. No new prop or
text: one new utility, one split one, and optional badge tokens.

| Part | Change in the tree layout |
|---|---|
| Shell root | `data-app-shell-chrome={chromeAttribute}` |
| Sidebar (desktop, icon, off-canvas, column) | a new `FILLED.sidebar` (`chrome-sidebar`, see Contrast) on `ShellSidebar` |
| Header | `FILLED.surface` and `FILLED.line` |
| Page | `FILLED.canvas` on `SidebarInset` |
| `sidebarVariant="floating"` | the fill stays in the rounded panel, since `chrome-sidebar` sets no background; the root takes the canvas colour, so no strip of `body` shows between the panel and the gray page |
| `sidebarVariant="inset"` | the frame around the page is the root's own background, outside the sidebar's element: it takes `--chrome-rail`, else `--chrome` |
| Phone drawer | a portal, outside the root's attribute. When filled, on a phone, `ShellSidebar` hands a bare `chrome-sidebar` to the sheet (its `bg-sidebar`, text and border follow) and wraps the children in `<div data-app-shell-chrome="filled" className="contents">`, so an app's `in-data-[app-shell-chrome=filled]:…` matches there. `contents` makes no box: height and scrolling stay. Phones only: `Sidebar` looks for off-canvas rails among its direct children |

The root's background (floating, inset) needs two classes each, because `in-data-*` never matches the element that carries
the attribute and adds no specificity to beat `has-data-[variant=inset]:bg-sidebar`:
`data-[app-shell-chrome=filled]:has-data-[variant=…]:bg-…` for the prop and
`in-data-[app-shell-chrome=filled]:has-data-[variant=…]:bg-…` for an app's wrapper.

The rail layout is not touched: its phone sheet keeps the page's colours, as documented and tested.

An app that sets the attribute on an element of its own around the shell, instead of the prop, gets the same on a
desktop. Its phone drawer opens in a portal under `body`, so it is filled only when that element is `body` or `html`;
inside `body` the drawer keeps the page's colours. The docs point to the prop.

## Contrast

Calculated from the shipped mixes for the 24 palettes (WCAG 2, near-white or near-black text). On the rail layout's own
utility (`chrome-rail`) the hover and current fill is mixed from `--chrome`, not from the darker `--chrome-rail`:

| On `chrome-rail` as it is | navy | lowest palette | below 4.5:1 |
|---|---|---|---|
| Entry text on the sidebar | 16.65 | 8.55 (green) | none |
| Group heading (70% text) | 8.55 | 5.03 (orange) | none |
| Hovered or current entry | 8.67 | 3.55 (green) | 11 of 24 |
| Filter placeholder (on `--chrome`) | 8.40 | 3.55 (green) | 11 of 24 |

So the tree's sidebar gets a utility of its own, `chrome-sidebar`, and `chrome-surface` is split so both share the tokens:

- `chrome-tokens`: today's token list, with every mix and `--background` read from a private `--chrome-base`.
- `chrome-surface`: sets `--chrome-base: var(--chrome)`, applies `chrome-tokens`, then its background and text colour. What
  it and `chrome-rail` compute stays the same.
- `chrome-sidebar`: sets `--chrome-base: var(--chrome-rail, var(--chrome))`, applies `chrome-tokens`, sets
  `color: var(--chrome-foreground)` (rows and the brand inherit their colour, and `text-sidebar-foreground` sits outside
  this element) and no background: the `bg-sidebar` panel inside paints it. Its muted text is an 88% mix (78% elsewhere),
  so that an e-mail line in the user menu also reaches 4.5:1 on a hovered row (lowest 4.66). It sets `scrollbar-color`:
  a thumb of 50% chrome text on the base (lowest 3.31:1) and no track.

Both set `--chrome-base`, so one nested in the other does not inherit it.

Accepted for this PR and written in its body: the header, in both layouts, and the rail layout keep their mixes. Navy
passes everywhere (muted 8.40, `Kbd` 6.10, focus ring 4.45). On mid-tone palettes the header stays below: muted text
(breadcrumb, search) lowest 3.55, 11 of 24 under 4.5:1; `Kbd` lowest 2.87, 15 of 24; the toggle's ring (`ring-ring/50`)
lowest 2.16, 14 of 24 under 3:1. Both headers get one follow-up, since the fix changes how the rail layout looks today.
A custom mid-tone fill with dark text and no darker rail (`#777777`, 4.69:1 at full strength) has no room for muted text.

## Count badges on the fill

A nav item's badge is a node, often `Badge` in `destructive`, `warning`, `success` or `info`: a 10% tint (20% in dark)
under text of the same colour. On navy, on the current row, that is 2.50 (destructive, light) and 2.47 (info, dark). Text
mixed lighter does not rescue it on most fills, so on the sidebar's fill these four are opaque.

- `@theme inline` gets optional tokens per status, as `--color-chrome-line` does: fill, border (both with a dark one), text and
  the hover fill of a linked badge, each falling back to exactly what the variant draws today. `Badge` uses those classes, `dark:` ones included.
- Only `chrome-sidebar` sets them: the solid token, and a text colour per mode from `:root` and `.dark`. Near-white on light
  `destructive` (4.57); near-black on dark `destructive` (6.85), `success` (6.15), `info` (5.26) and `warning` (9.27).
- Custom properties inherit, so the sidebar and the drawer get it; the page, portals and an unfilled sidebar never do. An
  app's own `className` still wins through tailwind-merge.
- An app that overrides `--destructive` and the others can override the text token too; documented.

Not here: badges on pages, in an unfilled sidebar, the header and the rail layout; and the palette variants (`purple` …).
A commit of its own.

## Who changes

An app that passes `chrome="filled"`, or wraps the shell in the attribute, together with the tree layout. The docs said
that this did nothing, so it is a **Changed** line in the changelog (next minor release).

## Tests (failing first)

Markup (`app-shell-rail.test.tsx`, `app-shell-sidebar-options.test.tsx`):

1. Tree and `chrome="filled"`: the attribute and the classes. Replaces "leaves the tree layout as it is".
2. Tree without `chrome`: no attribute, no bare chrome class, no wrapper in the drawer.
3. The attribute on an app's wrapper, and on `body` (drawer filled); column, right side, floating, inset.
4. Phone: the tree's filled drawer; the rail's sheet and an unfilled tree's drawer as before.

Compiled CSS (`globals-css-compile.test.ts`), since a class name proves nothing about the colour:

5. `chrome-sidebar` sets `color`, no background, and `--chrome-base` from the rail; `chrome-surface` from `--chrome`.
6. Both root selectors for floating and inset, with a specificity above `has-data-[variant=inset]:bg-sidebar`.
7. Without the badge tokens, each variant's classes resolve to today's values, light and dark.

Contrast, from the stylesheet's own values over the 24 palettes: text, headings, hints and placeholder on the sidebar;
text and muted text on a hovered or current row; the focus ring at 3:1; the four badges in both modes. And an app's
badge class wins.

Changed on purpose: `globals-css-tokens.test.ts` (reads the tokens from the `chrome-surface` block) and the inline snapshots
of the default tree and of `Badge` (class strings change; computed styles do not).

Then in a browser with the library's own compiled CSS: light and dark; expanded, icons, drawer; floating, inset, right,
column; filter in use; hover, focus, current entry, badges, a long menu's scrollbar, the line where the header meets the
brand block; measured contrast. The rail layout, the unfilled tree and page badges before and after: equal.

## Docs

`app-shell.md` (Filled chrome: tree, phones, the attribute), `theme-configurator.md` (the "rail layout only" sentence),
`Badge` (the text tokens), the comments in `types.ts`, `index.tsx`, `lib/theme.ts` and `globals.css`. `CHANGELOG.md` waits for the release PR.

The configurator's label "Header and rail" stays: a changed default text would change every app, and the texts are
props.

## Risk

Low for apps without a filled chrome. Roll back: revert the commits.
