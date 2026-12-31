# @ayasofyazilim-clomerce/ui

React 19 + Next.js 16 component library: shadcn/ui primitives, schema-driven forms (`SchemaForm`), a data grid (`MasterDataGrid`) and other composite components, styled with Tailwind CSS v4.

The package ships ESM JavaScript and TypeScript declarations, one file per module, so an app only loads what it imports.

## Install

The package is published to GitHub Packages (`npm.pkg.github.com`), not to npmjs.com. Installing it needs a GitHub token, even when the package is public.

### 1. Point the scope at GitHub Packages

Add an `.npmrc` to the app's repository (commit it; it holds no secret):

```ini
@ayasofyazilim-clomerce:registry=https://npm.pkg.github.com
```

Every other package still comes from npmjs.com.

### 2. Authenticate

**On your machine**: create a personal access token (classic) with the `read:packages` scope (GitHub Packages does not accept fine-grained tokens) and put it in your user-level `~/.npmrc`, never in a repository:

```ini
//npm.pkg.github.com/:_authToken=YOUR_TOKEN
```

**In another repository's GitHub Actions**: use that workflow's `GITHUB_TOKEN`.

1. A package admin grants the repository read access first: on the package's page, **Package settings** → **Manage Actions access** → add the repository with the **Read** role. Until then the install fails with a 403 or 404.
2. Give the job `packages: read` and pass the token to the install:

```yaml
permissions:
  contents: read
  packages: read
steps:
  - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
  - uses: pnpm/action-setup@73e46992e05b19abd31f2f3c20e0e7370d762115 # v6.1.1
  - uses: actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1 # v7.1.0
    with:
      node-version: 24
      registry-url: https://npm.pkg.github.com
      scope: "@ayasofyazilim-clomerce"
  - run: pnpm install --frozen-lockfile
    env:
      NODE_AUTH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
```

### 3. Add the package and its peers

```sh
pnpm add @ayasofyazilim-clomerce/ui next react react-dom next-themes zod
pnpm add -D tailwindcss @tailwindcss/postcss
```

### Peer dependencies

| Package | Range | Notes |
| --- | --- | --- |
| `next` | `^16.2.10` | |
| `react`, `react-dom` | `^19.1.1` | |
| `next-themes` | `^0.4.6` | |
| `zod` | `^4.1.13` | Shared with the app, so a `z.ZodType` you pass (grid cell validators) and the library's `@ayasofyazilim-clomerce/ui/lib/zod` are the same zod. |
| `tailwindcss`, `@tailwindcss/postcss` | `^4.1.11` | The app compiles the library's stylesheet. |
| `@types/react`, `@types/react-dom` | `^19.1.0` | Optional; TypeScript apps have them already. |
| `canvas` | `^3.1.2` | Optional; only for server-side or test environments that need it. |
| `jsdom` | `^26.1.0 \|\| ^27.4.0 \|\| ^28.0.0 \|\| ^29.0.0` | Optional, as `canvas`. 27.4 and later need Node 20.19+, 22.12+ (29: 22.13+) or 24+. Not 30 (it needs `canvas` 3.2.3) or 31 (it draws with `@napi-rs/canvas`). |

## Set up the app

### `app/globals.css`

**Required:** import `tailwindcss` first and the library's stylesheet right after it, both in the app's own CSS file. The library's stylesheet does not import Tailwind itself:

```css
@import "tailwindcss";
@import "@ayasofyazilim-clomerce/ui/globals.css";

/* Your own @source lines, if any, go here. */
```

- **Without `@import "tailwindcss"`**, or with the stylesheet imported from a `.tsx` file such as `app/layout.tsx`, the build fails with `Cannot apply unknown utility class` (the class it names varies, for example `p-0!` or `rounded-xs`): Tailwind's default theme is missing.
- **With the library's stylesheet before `tailwindcss`**, the build passes but the cascade layers come out in the wrong order (`base, utilities, theme, components`), so `@layer components` rules beat utilities, and Preflight's reset overrides the library's base styles (default borders take the text colour). Keep `tailwindcss` first.

The stylesheet leaves the import to the app because Tailwind does not de-duplicate `@import`: an app that also imports `tailwindcss` would get Preflight twice, and an app that imports Tailwind's parts without Preflight would get it back.

`@ayasofyazilim-clomerce/ui/globals.css` holds the design tokens (with the [layout spacing](#layout-spacing) ones), the `dark` variant, base overrides and `tw-animate-css`. It also tells Tailwind to scan the library's own files for class names (an `@source` relative to the stylesheet), so you do not add a `node_modules` path. This works with pnpm's symlinked layout and with a hoisted (npm-style) layout.

### `postcss.config.mjs`

```js
export { default } from "@ayasofyazilim-clomerce/ui/postcss.config";
```

or your own config with `plugins: { "@tailwindcss/postcss": {} }`.

### `next.config`

Nothing is required when the package comes from the registry: it is already compiled. Turbopack (`next build`) and webpack (`next build --webpack`) both work.

## Usage

Every module under `src/{aria,components,custom,hooks,lib}` is a subpath export, without a file extension. A folder with an `index` file is imported by its folder name.

```tsx
import { Button } from "@ayasofyazilim-clomerce/ui/components/button";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import { z } from "@ayasofyazilim-clomerce/ui/lib/zod";
import { useIsMobile } from "@ayasofyazilim-clomerce/ui/hooks/use-mobile";
import { SchemaForm } from "@ayasofyazilim-clomerce/ui/custom/schema-form";
import {
  MasterDataGrid,
  getGridUrlParams,
} from "@ayasofyazilim-clomerce/ui/custom/master-data-grid";
```

Client components carry `"use client"`; `getGridUrlParams`, `formatToLocalizedDate` (from `lib/format-date`) and `groupChangesByDay` (from `lib/change-list-days`) can be called from a server component.

### PDF worker

`DocumentViewer` renders PDFs with pdf.js, which needs a worker file. By default it loads the matching worker from a CDN. To serve it yourself (for example under a strict CSP), pass `pdfWorkerSrc`:

```tsx
import DocumentViewer from "@ayasofyazilim-clomerce/ui/custom/document-viewer";

<DocumentViewer
  document={{ uri: url, fileType: "pdf" }}
  pdfWorkerSrc="/pdf.worker.min.mjs"
/>;
```

### Translated labels

Primitives that used to hardcode English text ("Close", "Previous", "Toggle Sidebar", ...) take optional label props. Every default is the previous English text.

```tsx
<DialogContent closeLabel={t("Close")}>...</DialogContent>
<PaginationPrevious href="?page=1" label={t("Previous")} />
```

### Layout spacing

The stylesheet adds three keys to Tailwind's spacing scale, so every spacing and sizing utility takes them (`gap-*`, `space-y-*`, `p-*`, `m-*` …). Use them instead of repeating raw values on every screen.

| Token | Value | Classes |
|---|---|---|
| `--spacing-gutter` | `0.5rem` (8 px): the space between blocks on a page | `gap-gutter`, `space-y-gutter` |
| `--spacing-card` | `1.5rem` (24 px): a `Card`'s inset, as `Card` pads it | `p-card`, `px-card`, `gap-card` |
| `--spacing-card-sm` | `1rem` (16 px): a compact card's inset | `p-card-sm`, `py-card-sm`, `gap-card-sm` |

```tsx
// Before
<div className="flex flex-col gap-2">…</div>
<div className="space-y-2">…</div>

// After
<div className="flex flex-col gap-gutter">…</div>
<div className="space-y-gutter">…</div>

// A compact Card (Card sets py-6 and gap-6, its parts px-6)
<Card className="gap-card-sm py-card-sm">
  <CardHeader className="px-card-sm">…</CardHeader>
  <CardContent className="px-card-sm">…</CardContent>
</Card>
```

- **Opt-in.** No component of the library uses them, so nothing looks different until a screen uses the classes.
- **Change a value** in the app's own `@theme`, after the import: `@theme { --spacing-gutter: 0.75rem; }`.
- **Overrides merge.** The library's `cn()` knows these names, so a `className` you pass replaces the component's own spacing, as a numeric class would: `p-card-sm` on `CardContent` replaces its `px-6`. An app's own `cn()` built on plain `twMerge` does not know them and keeps both classes. Use the library's `cn` from `@ayasofyazilim-clomerce/ui/lib/utils`, or extend your own with `extendTailwindMerge({ extend: { theme: { spacing: ["gutter", "card", "card-sm"] } } })`.

### Component docs

- [SchemaForm](docs/components/schema-form.md)
- [SchemaForm for React Native](docs/components/schema-form-native.md) (`@ayasofyazilim-clomerce/ui-native`, not yet published)
- [MasterDataGrid](docs/components/master-data-grid.md)
- [DocumentViewer](docs/components/document-viewer.md)
- [Primitive labels](docs/components/primitive-labels.md)
- [QrCode](docs/components/qr-code.md) (a text as a QR code, with an optional logo and PNG download)
- [Dialog focus](docs/components/dialog-focus.md) (where focus goes when a dialog, sheet or drawer closes)
- [ThemeConfigurator](docs/components/theme-configurator.md)
- [Breadcrumbs](docs/components/breadcrumbs.md)
- [PageSidebar](docs/components/page-sidebar.md)
- [TabLayout](docs/components/tab-layout.md) (link tabs; a wide row keeps the active tab in view)
- [InlineColorPicker](docs/components/inline-color-picker.md)
- [NavigationGuard](docs/components/navigation-guard.md)
- [ResponsiveSheet](docs/components/responsive-sheet.md)
- [LineChart](docs/components/line-chart.md) (readings over time as lines, with an optional range band and a table)
- [DayStrip](docs/components/day-strip.md)
- [MonthCalendar](docs/components/month-calendar.md)
- [ReportShell](docs/components/report-shell.md) (the frame of a report page: filters, tables, downloads and error states)
- [RiskMatrix](docs/components/risk-matrix.md) (items on a grid of two scales, such as severity by likelihood)
- [Timeline](docs/components/timeline.md)
- [ChangeList](docs/components/change-list.md)
- [WhatsNew](docs/components/whats-new.md) (what changed in each version for an app's users, with optional read state)
- [FeedbackLauncher](docs/components/feedback-launcher.md)
- [FeedbackList](docs/components/feedback-list.md) (the screen that lists sent feedback, with its views and filters)
- [FeedbackItemView](docs/components/feedback-item-view.md) (the screen of one feedback item, as a page or a drawer: status, files, notes, conversation and reply)
- [Feedback wiring](docs/components/feedback-wiring.md) (what an app provides for the feedback screens, step by step)
- [FeedbackThread](docs/components/feedback-thread.md)
- [FeedbackNotesView](docs/components/feedback-notes-view.md) (the notes sent with an item, as cards and a page map, and the reader of their text)
- [Feedback image tools](docs/components/feedback-image-tools.md) (snip and draw for the launcher)
- [Page notes](docs/components/page-notes.md) (point at an element, text or area of a page, and describe it in words)
- [Select on page](docs/components/feedback-select-tool.md) (the feedback tool that makes notes on the live page, with an optional picture)
- [Show on page](docs/components/page-notes-replay.md) (put an item's notes back on the page they were made on, one at a time)
- [ImageMarkupEditor](docs/components/image-markup-editor.md)
- [ScreenSnip](docs/components/screen-snip.md)
- [StatusBoard](docs/components/status-board.md)
- [RelationCanvas](docs/components/relation-canvas.md)
- [HtmlContent](docs/components/html-content.md)
- [RichTextEditor](docs/components/rich-text-editor.md)
- [FileUploader](docs/components/file-uploader.md)
- [ErrorComponent](docs/components/error-component.md) (a page area that could not load, and the session-expired view)
- [NotFoundComponent](docs/components/not-found-component.md) (a record that does not exist, inside the app's frame)
- [FormReadyComponent](docs/components/form-ready.md) (a form covered by a message while something it needs is missing)
- [TreeSelect](docs/components/tree-select.md) (tick several leaves in a category tree, always visible in the form)

## Using the source in a monorepo

The repository's top-level `exports` point at `src`, so a pnpm workspace can consume it without a build step. The library depends on `@ayasofyazilim-clomerce/schema-form-core`, which lives in this repository's `packages/schema-form-core` and also exports `src`: add the repository's `packages/*` to the app's workspace, and both packages to Next's `transpilePackages`.

```yaml
# pnpm-workspace.yaml (this repository as a submodule in packages/ayasofyazilim-ui)
packages:
  - apps/*
  - packages/*
  - packages/ayasofyazilim-ui/packages/*
```

```jsonc
// apps/web/package.json
{ "dependencies": { "@ayasofyazilim-clomerce/ui": "workspace:*" } }
```

```js
// apps/web/next.config.mjs
export default {
  transpilePackages: ["@ayasofyazilim-clomerce/ui", "@ayasofyazilim-clomerce/schema-form-core"],
};
```

The CSS setup is the same as above. When the package is packed or published, pnpm replaces `exports` with `publishConfig.exports`, which point at `dist`.

## Development

```sh
pnpm install
pnpm lint
pnpm type-check   # tsc, plus a check that the exports maps are up to date
pnpm test
pnpm build        # tsup (JS) + tsc (declarations) + a check of dist
```

- The `CI` workflow runs these five steps on every pull request to `main` and on `main` itself: the same checks `Publish` runs before a release. A change to docs only (`.md` files, and files under `docs/` that are not code) skips them and runs `node scripts/exports.mjs --check`, which checks the import paths in the docs.
- `pnpm exports` regenerates both exports maps from the `src` tree. Run it after adding, moving or removing a module; `pnpm type-check` fails until you do.
- How to propose a change, the commit and PR rules and the release steps: [CONTRIBUTING.md](CONTRIBUTING.md). Agents and people follow [AGENTS.md](AGENTS.md).
- `scripts/exports.mjs --dist` (run by `build` and `prepack`) checks that every dist entry exists, that the built code imports only dependencies and peer dependencies, and that every relative import names a file in dist, extension included, as Node requires. The build adds the extensions (`scripts/relative-imports.mjs`); write imports in `src` without them.

### Releasing

1. Bump `version` in `package.json` and add a `CHANGELOG.md` entry.
2. Push a tag `ui-v<version>` (for example `ui-v0.2.0`).
3. The `Publish` workflow installs, lints, type-checks, tests, builds, packs and publishes to GitHub Packages with the workflow's `GITHUB_TOKEN`. No secret is needed. Running the workflow by hand does everything except the publish.
4. After the publish, the workflow creates the tag's GitHub Release, `ui <version>`, with that version's `CHANGELOG.md` section as its notes. It is marked latest when its version is the newest `x.y.z` among the `ui-v*` tags; a tag with a suffix, such as `ui-v0.18.0-rc.1`, is never marked latest. If the version has no dated `CHANGELOG.md` section, the package is still published but the release job fails and creates nothing.

Always publish with pnpm (the workflow does): the npm CLI ignores `publishConfig.exports` and would publish the `src` entry points. `publishConfig.registry` sends the package to GitHub Packages. The package's visibility (private, internal or public) and which repositories may read it are set on the package's settings page on GitHub, not in `package.json`.

## License

[MIT](LICENSE)
