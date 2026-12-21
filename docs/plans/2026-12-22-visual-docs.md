# Visual docs: see the components rendered

## 1. Goal

A consumer or a reviewer can see a component rendered with the library's own CSS without installing anything: light
and dark, at a phone and a desktop width, with the English defaults and with labels passed in. The same examples
replace the throwaway app that plans now build to check "the real flow".

Acceptance criteria:

- An examples app in the repository renders one page per component, from props only, with made-up data.
- Each page shows the component with its English defaults and, if it has texts, with labels passed in.
- Light and dark come from the library's tokens. No example sets a colour.
- CI builds the app on every PR, so an example that stops compiling fails the PR.
- The site is published from `main` (D2).
- A PR that changes a component can get screenshots at 375 and 1280 px, light and dark, without anyone taking them by
  hand (D3).
- The published package doesn't change: `files` stays `dist`, `README.md`, `CHANGELOG.md` and `LICENSE`.
- The first step adds no dependency.

No issue.

## 2. Context

Read on `main` at `133a12be`.

- **The docs today** are 42 Markdown files in `docs/components/`, and the README links 27 of them
  (`README.md:139-165`). The `files` list in `package.json` (lines 23-28) leaves `docs/` out of the tarball, so
  consumers read the docs on GitHub. None of them has a picture.
- **Nothing renders the components outside the tests.**
  - There is no Storybook: no `.storybook/`, no `*.stories.*` file, and none in the lockfile. `jest.config.ts:40` still
    leaves `*.stories.*` out of coverage, a leftover.
  - There is no Playwright. It appears only as an optional peer of `next` (`pnpm-lock.yaml:6685`).
  - Two `demo.tsx` files show the defaults and a Turkish translation side by side (`src/custom/draw-pad/demo.tsx`,
    `src/custom/credit-card-scanner/demo.tsx`). They are public: `custom/draw-pad/index.tsx:756` and
    `custom/credit-card-scanner/index.tsx:1241` do `export * from "./demo"`, so `DrawPadDemo` and
    `CreditCardScannerDemo` are part of those subpaths. `scripts/exports.mjs:27` gives a `demo.tsx` no subpath of its
    own and tsup leaves it out (`tsup.config.ts:32`), so the built `index.js` imports a `./demo` that is not in `dist`:
    an existing bug (a local build has `dist/custom/draw-pad/index.js:574` and `demo.d.ts`, but no `demo.js`).
  - Moving the two demos into `examples/` means removing those exports, which is breaking, so it goes through the
    deprecation step (`docs/plans/2026-12-22-deprecation-step.md`). The broken import is a separate, non-breaking fix,
    already queued in a small-fixes PR: build `demo.tsx` so `dist` has `demo.js`, while keeping it out of the exports
    map.
- **Files under `src/{aria,components,custom,hooks,lib}` become exports.** `scripts/exports.mjs:27,48` turns every
  `.ts`/`.tsx` file there into a subpath unless it is a test, a `.d.ts` or a `demo.tsx`. So example or story files
  must live elsewhere, or that script and `tsconfig.build.json` must learn to skip them.
- **Reviewers and verifiers work by hand.**
  - The PR template asks for screenshots "before and after, light and dark", taken by hand
    (`.github/pull_request_template.md:15-17`).
  - Recent plans check the real flow in a small Next.js test app built for the occasion, for example
    `docs/plans/2026-12-18-master-data-grid-group-header-keyboard.md:142`.
- **There is a precedent for an app in the repository:** `packages/ui-native/example/`, an Expo app outside the
  workspace. It installs packed tarballs (`packages/ui-native/example/scripts/pack.mjs`).
- **Everything an examples app needs is installed.**
  - These are devDependencies already (`package.json:139-172`): `next` ^16.2.10 (resolved to 16.4.6), `react` and
    `react-dom` ^19.1.1, `next-themes` ^0.4.6, and `tailwindcss` and `@tailwindcss/postcss` ^4.1.11.
  - The README shows how to consume the source from a pnpm workspace with `transpilePackages` (`README.md:167-191`).
  - `globals.css` scans only the library's own files (`@source "../**/*.{js,ts,tsx}"`, `src/styles/globals.css:17`).
    Dark mode is the `dark` class (`:19`).
- **CI cost.** CI runs on GitHub-hosted `ubuntu-latest` (`.github/workflows/ci.yml:27`). GitHub's billing docs say
  standard GitHub-hosted runners are free in public repositories. The same page lists artifact storage per plan, with no
  public-repository exception, so screenshot artifacts should expire within days.
- **Workflow permissions today** go no further than `packages: write` (the publish workflows) and `issues: write`
  (`labels.yml:24`). No workflow has `pages: write` or `id-token: write`, or uses an environment.

## 3. Approach

### 3.1 Options

| | **A. An examples app on Next.js (recommended)** | B. Storybook 11 | C. Screenshots only, with Playwright |
| --- | --- | --- | --- |
| What it is | `examples/`: a small Next.js 16 app in the workspace, one page per component, the examples as plain components, exported as static HTML | `@storybook/nextjs-vite`, one stories file per component, built as a static site | Playwright 1.66 renders example files and saves PNGs: plain pages, or "stories" in its gallery model, which replaces the experimental component-testing packages dropped after 1.62 |
| New dependencies | none for step 1, because it uses the root's devDependencies; `@playwright/test` once screenshots come (step 3) | `storybook`, `@storybook/nextjs-vite`, Vite and their tree; the size isn't measured here | `@playwright/test`, plus a dev server for its gallery (Vite in Playwright's own setup) |
| CI time per PR (estimates; measured in the PRs) | about 1-2 min to build; 2-4 min more with screenshots | about 2-5 min to build the site | about 2-4 min, plus a Chromium download (cached) |
| What people see | a site of real pages, with a light/dark toggle and the defaults and passed-in labels side by side; widths by resizing the window | a site with a sidebar, Controls to edit props live, viewport and theme toolbars, and generated prop tables | PNGs in a PR artifact (a zip to download), or committed into the docs |
| How close to an app | the real Next.js router, URL state and `Suspense`, as in a consumer app | `next/navigation` is mocked (`nextjs.appDirectory`); its docs ask for Next.js 15 or later without naming 16 | depends on what renders the pages |
| Props only, English defaults, theme tokens | examples are props; each page has "English defaults" and "Labels passed in"; the theme is `globals.css` with `next-themes` | stories are props (args); one story without labels and one with; a decorator toggles `dark` | the same as what renders the pages; the shots cover light and dark |
| Upkeep | ours: a shell of about 150-200 lines; it moves with the library's own Next.js | Storybook majors (its Webpack framework goes in 12); story files must stay out of the module folders, or `exports.mjs` and `tsconfig.build.json` must skip them | baselines, if committed, can only be refreshed where CI makes them: Playwright warns that rendering "can vary based on the host OS" |
| Doubles as the verification app | yes | partly, because routing is mocked | no |

Recommendation: **A**. It adds no dependency, renders the components the way a Next.js app does, and gives agents and
reviewers one shared place to check the real flow. Screenshots (C) come later as a layer over A's pages (step 3).
Storybook (B) stays open if the team later wants to edit props live; its stories could render A's example files.

### 3.2 Step 1, one PR: the app with three examples, built in CI

- **Where it lives:** `examples/` at the repository root, a private package named `examples` (so
  `pnpm --filter examples` finds it; with another name, use `--filter ./examples`), added to `pnpm-workspace.yaml`. It
  is not under `packages/`, because consumers who use this repository as a submodule add its `packages/*` to their own
  workspace (README) and must not get the examples app with it.
- **How it gets the library:** it depends on `@ayasofyazilim-clomerce/ui` with `workspace:*` and lists it and
  `@ayasofyazilim-clomerce/schema-form-core` in `transpilePackages`, exactly as `README.md:167-191` tells a consumer. So
  the app also checks that documented setup. Its CSS is the README's: `@import "tailwindcss";` and then the library's
  `globals.css`.
- **Its other dependencies:** `examples/package.json` declares `next`, `react`, `react-dom`, `next-themes`,
  `tailwindcss` and `@tailwindcss/postcss` as devDependencies with the root's ranges (`package.json:141,163-167`), so
  the lockfile gains an importer and no packages.
- **Output:** `output: "export"` writes static HTML to `examples/out/`. One catch-all page gets its routes from
  `generateStaticParams()`, which a static export allows. Next.js lists Server Actions, cookies, rewrites and dynamic
  routes without `generateStaticParams()` as unsupported, and no example needs them.
- **The shell:**
  - a layout with the list of components;
  - the library's `ThemeToggle`, wired to `next-themes` with the system theme as the default;
  - a registry (`examples/src/registry.ts`) that maps each subpath to its example file.
- **The examples:**
  - Each one exports `Default` and, if the component has texts, `Translated`, with sample translations as the
    `demo.tsx` files have. The page shows both, under "English defaults" and "Labels passed in".
  - The data is made up: no real names, as the public repository requires. Dates are fixed in the data.
  - Three to start: `components/button` (variants on the tokens), `custom/status-board` (labels and tones) and
    `custom/change-list` (labels and dates).
- **CI:** `ci.yml` gets a step `pnpm --filter examples build` after `pnpm build`. Its header comment (`ci.yml:1-4`)
  says CI runs the same steps as Publish; it changes to say the examples build is CI's own.
- **Root config:**
  - `tsconfig.json` excludes `examples`. The app has its own tsconfig, and Next writes `next-env.d.ts` and
    `.next/types` there.
  - ESLint ignores `examples/.next/**`, `examples/out/**` and `examples/next-env.d.ts`.
  - `.gitignore` adds `examples/.next/`, `examples/out/` and `examples/next-env.d.ts`.

### 3.3 Step 2: publish from `main` (D2)

- **Workflow:** `.github/workflows/examples-site.yml`.
  - It runs on a push to `main` that touches `src/**`, `examples/**`, `package.json` or `pnpm-lock.yaml`, and on
    `workflow_dispatch`.
  - A build job with `contents: read` runs `actions/configure-pages`, whose `base_path` output becomes the
    `basePath`, through an environment variable read only by the examples app's `next.config.mjs`. It builds, then
    uploads with `actions/upload-pages-artifact`. If `configure-pages` needs `pages: read` to read the site, the build
    job gets it; step 2 confirms.
  - A deploy job runs `actions/deploy-pages` in `environment: github-pages` (its `url` from the deploy step). It alone
    has `pages: write` and `id-token: write`, both new to the repository: owner decisions.
  - Actions are pinned by commit SHA, like the other workflows.
- **Settings, by an owner:** the Pages source set to GitHub Actions, and the `github-pages` environment limited to
  deployments from `main`.
- **Links:** the README gets a "See the components" link, and each `docs/components/*.md` with an example links to its
  page.

### 3.4 Step 3: screenshots on PRs (D3)

- **The spec:** `@playwright/test` becomes a devDependency of `examples`, at an exact version, because Renovate pins
  devDependencies (`renovate.json:24-27`). `examples/screenshots.spec.ts` walks the registry and takes one full-page
  shot per example at each of 375 and 1280 px wide, in light and dark (Playwright's `colorScheme`, which the system
  theme follows).
- **The workflow:** `.github/workflows/screenshots.yml` runs on PRs that touch `src/**` or `examples/**`, which is
  nearly every PR.
  - It uses `pull_request` with `contents: read`, never `pull_request_target`, so a fork's PR runs with no secrets and
    no write token.
  - It installs Chromium only (`playwright install --with-deps chromium`).
  - It builds the static site and serves `examples/out` with `python3 -m http.server`, which is on the runner.
  - It uploads the PNGs as an artifact kept for 7 days, and the job summary lists them.
  - It does not fail the PR on a difference.
- **Steadier shots:** fixed dates in the data, a stylesheet that stops animations (passed with `stylePath`), and the
  mouse moved away before each shot, as the Playwright docs advise.

### 3.5 Later (not planned as PRs here)

- Each PR with a new component adds its example (proposed `AGENTS.md` line below).
- The other components, a few at a time, starting with the 27 the README links.
- `DrawPadDemo` and `CreditCardScannerDemo`: deprecated, moved into `examples/`, and removed in a removal release.
- Committed baselines that fail on a difference, for a few components, if the team wants a gate (D3, option B).
- Pseudo-translated labels: every default text wrapped in brackets and made longer, so a hard-coded string stands out.
  That is about 15 lines over the `DEFAULT_…_LABELS` constants.

## 4. OSS used

| What | Where from |
| --- | --- |
| App, routing, static export | Next.js 16 (an installed devDependency); static exports guide, updated 2026-12-02: https://nextjs.org/docs/app/guides/static-exports |
| Light and dark | `next-themes` 0.4.6 (a devDependency and peer) and the library's own `ThemeToggle` |
| Styles | Tailwind CSS 4 with `@tailwindcss/postcss` (devDependencies) and the library's `globals.css` |
| Publishing | GitHub Pages from a custom workflow: `actions/configure-pages` (its `base_path` output), `actions/upload-pages-artifact`, `actions/deploy-pages` in the `github-pages` environment, a deploy job with at least `pages: write` and `id-token: write` (https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages; https://github.com/actions/configure-pages/blob/main/action.yml) |
| Screenshots | Playwright 1.66 (`@playwright/test`): `page.screenshot` and `toHaveScreenshot`, with `stylePath` (https://playwright.dev/docs/test-snapshots) |
| Serving the static site in CI | Python's `http.server`, on GitHub's Ubuntu runner |
| Runner cost | standard GitHub-hosted runners are free in public repositories (https://docs.github.com/en/billing/concepts/product-billing/github-actions) |

Checked and not chosen:

- **Storybook 11** (https://storybook.js.org/docs/get-started/frameworks/nextjs). It recommends
  `@storybook/nextjs-vite`, asks for Next.js 15 or later, and mocks `next/navigation`.
- **Playwright's stories-and-gallery model** (https://playwright.dev/docs/test-components). It replaces the
  experimental component-testing packages, which are gone after 1.62: their users are told to "stay on Playwright 1.62"
  until they migrate. It needs a gallery page plus `*.story.tsx` files next to the components, and it is a test
  harness rather than a site.

## 5. Custom code (each piece needs approval)

| Piece | Size | Options checked |
| --- | --- | --- |
| The examples shell: layout, component list, theme toggle wiring, the two sections, the registry, the catch-all page | about 150-200 lines | Storybook ships a shell, at the cost in 3.1; Playwright's gallery is a test harness, not a site; docs frameworks (Nextra, Docusaurus) were not evaluated, as they would add a second framework next to the Markdown we keep |
| Each example | about 20-60 lines each | content, not tooling |
| The screenshot spec | about 40 lines | Playwright's own API |
| Two workflows | about 40-50 lines of YAML each | GitHub's own Pages actions |

## 6. Files

**Step 1, `docs(examples): an examples app with three components`**

| File | Change |
| --- | --- |
| `pnpm-workspace.yaml` | adds `examples` |
| `examples/package.json`, `next.config.mjs`, `tsconfig.json`, `postcss.config.mjs` | new; the package is named `examples` and takes the root's ranges |
| `examples/app/layout.tsx`, `examples/app/globals.css`, `examples/app/page.tsx`, `examples/app/[...slug]/page.tsx` | new: the shell |
| `examples/src/registry.ts` and three example files | new |
| `tsconfig.json`, `eslint.config.js`, `.gitignore` | exclude and ignore the app's generated files, `next-env.d.ts` included |
| `.github/workflows/ci.yml` | builds the examples; the header comment |
| `pnpm-lock.yaml` | a new importer, no new packages |
| `README.md` | Development: how to run the examples |

**Step 2, `ci(examples): publish the examples to github pages`**

| File | Change |
| --- | --- |
| `.github/workflows/examples-site.yml` | new |
| `examples/next.config.mjs` | `basePath` from the workflow |
| `README.md`, `docs/components/*.md` | links to the pages |
| repository settings (an owner) | Pages source: GitHub Actions; the `github-pages` environment limited to `main` |

**Step 3, `ci(examples): screenshots of the examples on pull requests`**

| File | Change |
| --- | --- |
| `examples/package.json` | `@playwright/test`, at an exact version |
| `examples/playwright.config.ts`, `examples/screenshots.spec.ts` | new |
| `.github/workflows/screenshots.yml` | new |
| `.github/pull_request_template.md` | "Screenshots": the workflow's artifact can stand in for hand-made ones |
| `pnpm-lock.yaml` | Playwright |

### Proposed `AGENTS.md` lines (not edited: they need the owner's approval)

In **Where things are**, after the `docs/components/` row:

```
| `examples/` | the examples app: a page per component, light and dark, English and passed-in labels; built in CI |
```

In **Commands**:

```
pnpm --filter examples dev       # the examples app on localhost while you work
```

In **Verification checklist**, item 2 becomes, and a new item follows it:

```
2. The real flow works in `examples/` or in a consuming app: light and dark, with the default English labels and with
   labels passed in.
3. A new component, or one that looks different, has its page in `examples/` added or updated.
```

## 7. Risks

| Risk | Likelihood | Handling |
| --- | --- | --- |
| An example stops compiling or drifts from the component | medium | built on every PR in CI |
| Linking the root package into a folder inside it (`examples/node_modules/…/ui` points at the repository root) trips a tool | unknown; step 1 confirms it | `globals.css` scans only `src`. Fallbacks: TypeScript `paths` to `../src` with `transpilePackages`, or packed tarballs as `packages/ui-native/example` does |
| Some components need a camera, the PDF worker from a CDN, screen capture or a server | certain for a few | show their idle or permission state, or leave them out and say so on the index |
| The site is a new public surface | none beyond today: the repository is already public | made-up data only; an owner decides (D2) |
| Screenshots flicker (fonts, animations, time) | medium, in step 3 | Chromium on Linux only, fixed data, animations stopped, never blocking |
| CI time grows | certain | measured in steps 1 and 3; the screenshots run on nearly every PR, since most touch `src/`, so they stay non-blocking |
| Lockfile churn | low | step 1 adds an importer and no packages; step 3 adds Playwright, pinned |
| Security | low | a static site. Only the deploy job gets `pages: write` and `id-token: write`, and the `github-pages` environment takes deployments from `main` only. Screenshots run on `pull_request` with `contents: read`, never `pull_request_target`, so a fork's PR gets no secrets and no write token |

Rollback: delete the workflow or the folder. The package is not affected.

## 8. Verification

- Step 1:
  - The checks pass: `pnpm lint`, `type-check`, `test`, `build`, and `gitleaks`.
  - `pnpm install --frozen-lockfile` passes, and the lockfile diff adds the `examples` importer and no packages.
  - `pnpm --filter examples build` writes one HTML page per example.
  - Served locally and opened in Chromium: light and dark, English and passed-in labels, at 375 and 1280 px.
  - `pnpm pack` lists no file from `examples/`.
  - CI time is recorded before and after.
- Step 2: the Pages site loads under its base path, every link works, and a change merged to `main` shows up on it. A
  `workflow_dispatch` run from another branch builds but is refused at the deploy job by the environment.
- Step 3:
  - The artifact holds four PNGs per example.
  - Two runs on the same commit give the same images, or the differences are listed.
  - The time is recorded.
- Not verifiable here: the Pages source and the `github-pages` environment, which an owner sets, and the real CI times
  until the workflows run.
- Review: self-review, then a fresh `core:verifier` on each final head.

## 9. Decisions

**D1. What renders the components.**

| Option | What people get | Cost | Risk |
| --- | --- | --- | --- |
| **A. An examples app on Next.js 16 (recommended)** | real pages, as an app renders them, and one shared place to check a change | a shell of about 150-200 lines plus the examples; no dependency | the shell is ours to keep |
| B. Storybook 11 | a familiar site with live prop editing and prop tables | a large dev tree and Storybook's own majors; mocked Next.js routing | Next.js 16 is not named in its requirements |
| C. Screenshots only | pictures in PRs, nothing to browse | Playwright and a gallery server | consumers still see no rendered component |

**D2. Where people see it.**

| Option | What people get | Cost | Risk |
| --- | --- | --- | --- |
| **A. A public GitHub Pages site built from `main` (recommended)** | a link from the README and the docs | one workflow; an owner sets the Pages source and the `github-pages` environment, and approves `pages: write` and `id-token: write` | a new public page, for a repository that is already public |
| B. No site: local runs and CI artifacts only | reviewers run `pnpm --filter examples dev` | none | consumers still read text only |
| C. Pictures committed into `docs/components/` | images on GitHub, next to the text | a job to refresh them; the repository grows with each refresh | the images go stale between refreshes |

**D3. Screenshots on PRs.**

| Option | What reviewers get | Cost | Risk |
| --- | --- | --- | --- |
| **A. An artifact on each PR that touches `src/` or `examples/`, never blocking (recommended)** | 375 and 1280 px, light and dark, without hand-made shots | `@playwright/test`, a 40-line spec, a workflow | a zip to download, not pictures inline |
| B. Committed baselines that fail on a difference | a gate against unintended visual changes | as A, plus baselines, which only CI's Linux can refresh | flaky failures, and binary churn in git |
| C. None | hand-made screenshots, as now | none | reviews stay uneven |

## 10. Decisions for the owner

- **D2**: a public GitHub Pages site built from `main` (A), or B or C.
- **The Pages source and the `github-pages` environment:** set the source to GitHub Actions, and limit the environment
  to deployments from `main`.
- **`pages: write` and `id-token: write`** on the deploy job, permissions no workflow in the repository has today.
- **The `AGENTS.md` lines in §6**, each one: the `examples/` row, the `pnpm --filter examples dev` command, and the two
  verification checklist items.

D1 and D3 take their recommended option unless the owner picks another.
