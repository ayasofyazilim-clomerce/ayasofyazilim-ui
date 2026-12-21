# Stability: a deprecation step and fewer breaking minors

## 1. Goal

An app can take the next release of `@ayasofyazilim-clomerce/ui` without its build breaking in the common cases: a new
label, a moved module, a renamed prop. When something has to go, the app is told first, in its editor and in its
development console, and has time to move. Breaking releases become rarer and come together.

Acceptance criteria:

- `docs/stability.md` says what the package promises, what counts as breaking and what does not, with examples from
  this changelog.
- Every `@deprecated` tag says since when, what to use instead and the earliest removal date. A Jest test fails on a
  tag without them.
- A deprecated prop or function used at run time warns once per page load in development, and stays silent in
  production builds (D4). Label keys don't warn: their tag is enough.
- A new label is never a breaking change: every key of every exported labels type is optional, nested groups included
  (D1).
- A change to the published types, the theme tokens or the peer ranges shows in the PR as a diff of one generated file,
  and `pnpm build` (so CI and Publish) fails until that file is regenerated (D3).
- The changelog uses Keep a Changelog's headings: Added, Changed, Deprecated, Removed, Fixed, Security. A breaking entry
  starts with **Breaking.**, and only a release with one bumps the minor (D5).
- Deprecated items are removed only after the window in D2, together, in one release.

No issue: part of the release-process work, after eight minor releases in eight days.

## 2. Context

Read on `main` at `133a12be` (version 0.17.1).

**The changelog since 0.10.** Eight minors, 0.10.0 to 0.17.0, came out between 2026-12-14 and 2026-12-21. Six of them
have a **Changed** section that tells apps what to change (0.11, 0.12, 0.13, 0.14, 0.16, 0.17). Only 0.10 and 0.15 just
add. The patch 0.13.1 also has a Changed section, for a new English default text only. Across all of it there is one
**Deprecated** section (0.14.0, `grouping.groupFallbackRenderer`) and no **Removed** section. Those six minors have 18
Changed entries. By kind:

| Kind | Seen in | Under this plan |
| --- | --- | --- |
| A labels type gains required keys, so code that builds the full object stops compiling | 0.11 (`ThemeConfiguratorLabels`, 27 keys), 0.16 (`FeedbackLauncherLabels`, 10 keys); before that 0.7.0 (and 0.8.0, for code typed `Required<AppShellLabels>`) | **Added** (D1) |
| An object the app builds gains a required member | 0.16 (`FeedbackDraft.details`; `filesLeft`, `details`, `textBudget` on a tool's context) | **Added**: new members are optional |
| A callback gets one more argument at the end | 0.16 (`onSubmit` and `onRetry` get `files`) | **Added**: the app's callback still type-checks. A test that asserts the exact arguments is not covered |
| An object the library returns gains fields | 0.17 (`describeElement`, `describeRange`) | **Added**. A `toEqual` on the whole object is not covered |
| An export moves or is replaced | 0.13 (`withRowsSelected`, `selectablePageTreeRows`) | **Deprecated**: the old path re-exports it until the removal window |
| A type the app reads gets wider, or a return type changes | 0.11 (`ThemeConfig.baseColor`), 0.16 (`exportToCSV` returns a `Promise`) | still **Breaking** |
| A text format the library writes changes | 0.17 (the token in `lib/page-notes`) | still **Breaking** |
| A default the app sees changes | 0.12 (`PageSidebar` collapse button), 0.13 (grid paging, selected rows, group rows, footer count) | first as an option, then the default flips in a removal release (**Breaking**) |
| A fix changes markup or output: accessibility, security, or code that didn't do what it said | 0.14 (group header button), 0.16 (CSV formula quoting; `validateAttachments` reading `.pdf` entries) | **Changed**, **Fixed** or **Security**, with no deprecation step |
| A CSS default moves to a token with the same value | 0.11 (`Card`) | **Changed**, not breaking |

Under these rules 0.12 and 0.14 would not have been breaking. 0.11, 0.13, 0.16 and 0.17 would still have had one or two
breaking entries each: `baseColor`, the grid's defaults, `exportToCSV`, and the notes' text format. The rules alone don't
fix that. Batching those entries into removal releases (D2) is what gives fewer breaking minors.

**Labels in the code.** 40 exported types are named `…Labels`, `…Translations`, `…Words` or `…Resources`, and three more
`…Texts` or `…Messages` (`ChangeListTexts`, `FeedbackThreadTexts`, `CreditCardInputMessages`). One of them,
`ResolvedLabels` in `custom/relation-canvas/labels.ts:76`, is the resolved internal form. There are two styles:

- Most declare optional keys and type their default as `Required<…>`: `AppShellLabels`
  (`custom/app-shell/types.ts:100`) and `DocumentViewerLabels` (`custom/document-viewer/controllers.tsx:27,42`). A new
  key there broke only code that typed `Required<…>` itself (0.8.0).
- 16 have required keys (read from their members; PR 3's test checks every labels-like type):
  - 13 at the top level: `InlineColorPickerLabels`, `PlaceAutocompleteTranslations`, `CameraSurfaceLabels`,
    `DrawPadTranslations`, `FeedbackLauncherLabels`, `FeedbackNotesViewLabels`, `ImageMarkupEditorLabels`,
    `MasterDataGridResources`, `PageNotesOverlayLabels`, `RichTextEditorLabels`, `ScreenSnipLabels`,
    `ThemeConfiguratorLabels` and `PageNotesWords`;
  - `ChangeListTexts` (`custom/change-list.tsx:68`, 6 keys) and `FeedbackThreadTexts` (`custom/feedback-thread.tsx:70`,
    5 keys);
  - `RelationCanvasLabels`, whose keys are optional but whose nested `allClear` and `nothing` groups require `title` and
    `description` (`custom/relation-canvas/labels.ts:28,30`).

  Most of their props take `Partial<…>` or an `…Overrides`/`…Input` type. These props and functions take the complete
  type instead, so an app that passes any text must pass all of it:
  - `PlaceAutocomplete` `translations` (`components/place-autocomplete.tsx:91`), and `MapSearchControlWrapper`
    `translations` (`components/map.tsx:1582`, exported at `:1635`), which hands it on;
  - `DrawPad` `translations` (`custom/draw-pad/index.tsx:160`);
  - `PageNotesOverlay` `words` (`custom/page-notes-overlay.tsx:277`), and the public `formatNotes` and `fitNotes`
    (`lib/page-notes.ts:484,525`);
  - `CameraSurface` `labels`, which is also required (`custom/camera-stream/camera-surface.tsx:68`);
  - `MasterDataGrid` `t` and the `t` of the cell renderer props (`custom/master-data-grid/types.ts:574,721,769`), and
    `MasterDataGridResourcesProvider` `resources` (`custom/master-data-grid/context/resources.tsx:14`).
- `MasterDataGridResources` extends `Record<string, string>` (`types.ts:794`) so that per-column keys (`column.<id>`)
  type-check. An optional key there fails with TS2411: `string | undefined` is not assignable to the index type
  `string`. The grid already falls back per key (`utils/translation-utils.ts:14`, `utils/cell-validation.ts:34`), and
  the library compiles with `noUncheckedIndexedAccess` (`tsconfig.json:14`).
- The merge differs too. `{ ...DEFAULT, ...labels }` lets an explicit `undefined` blank a text
  (`custom/feedback-launcher.tsx:647`, `custom/screen-snip.tsx:140`), while `definedOnly` in
  `custom/tanstack-table/labels.tsx:61` skips `undefined`.

**Deprecations in the code.** There are seven `@deprecated` tags:

- `custom/email-input/types.ts:55,60,65,70`. They say "Since version 1.0.0" or "1.2.0", versions this package never
  had.
- `custom/webcam.tsx:112,114`: the label keys `cameraReady` and `cameraError`.
- `custom/master-data-grid/types.ts:292`.

None of them warns at run time. Development-only warnings already exist in
`custom/master-data-grid/components/master-data-grid.tsx:117-144`, behind `process.env.NODE_ENV` (`:119`, `:130`,
`:139`) and the comment "NODE_ENV is inlined by the app's bundler". So the library already reads one environment
variable, which the **Secrets** line in `AGENTS.md:50` ("reads no environment variables") does not allow for. Twice a
moved module kept its old path: `custom/card-brand-icon` re-exports `components/card-brand-icon` (0.7.1), and
`custom/date-tooltip` still exports `formatToLocalizedDate` (0.5.1). Once it did not (0.13).

**Checks and process today.**

- `scripts/exports.mjs --check` keeps the exports maps equal to `src` and resolves self-imports. `--dist` checks that
  the dist targets exist and import only dependencies.
- Nothing compares the published types from one version to the next. The PR template's "Consumers" section asks by
  hand.
- `CONTRIBUTING.md` lists only Added, Changed and Fixed (`:33-34`) and asks for `feat!:` on breaking commits
  (`:28-29`). `.github/labels.yml:21` has a `breaking` label.
- `AGENTS.md:84-85` puts breaking changes under **Changed**, with a minor bump.

**Installed.** `typescript` 6.0.2; `typescript-eslint` ^8.39, with the untyped `recommended` config
(`eslint.config.js:19`); `lodash` ^4.17.21, a runtime dependency (`package.json:113`) that `lib/utils.ts:4` imports
whole; `jest` ^30.3.0. Not installed: `@microsoft/api-extractor`. It appears only as an optional peer of tsup
(`pnpm-lock.yaml:8056`).

## 3. Approach

### 3.1 What the package promises (`docs/stability.md`)

- **Covered:**
  - the subpath exports and the names they export;
  - the types of props, options, callbacks and return values;
  - documented behaviour (`docs/components/`, `CHANGELOG.md`);
  - the theme tokens in `globals.css` and the documented `data-*` hooks;
  - the peer dependency ranges.
- **Breaking:** an app that uses only covered things fails to compile, fails at run time, or gets different data or
  behaviour than the docs promised, with no change on its side. That means:
  - a subpath, an export, a prop or an option is removed or renamed;
  - a prop accepts less, or an object the app builds needs a new member;
  - a value the app reads can now be something new (a wider type, another return type);
  - a text format the library writes changes;
  - a default changes what the app's users see or what data it gets;
  - a theme token is removed or renamed;
  - a peer range narrows.
- **Not breaking:**
  - a new subpath, export, prop, option, label or token;
  - a new optional member;
  - a new last argument to a callback;
  - new fields in a returned object;
  - new English default wording;
  - a fix that makes the code do what the docs already said.
- **Not covered**, so these may change in any release:
  - exact DOM structure and class lists;
  - the wording of the English defaults;
  - the exact arguments a callback gets beyond its type;
  - whole-object equality on returned values;
  - console output;
  - `lib/deprecation`, an internal helper (§3.2).
- **Exceptions:** a security or accessibility fix may change covered behaviour in any release. It goes under
  **Security** or **Changed** with what an app sees, as 0.14 and 0.16 did.

### 3.2 The deprecation step

1. **Mark** the export, prop or type. Editors strike the name through where an app uses it:

   ```ts
   /** @deprecated Since 0.17.2. Use `renderGroupLabel`. Removal: not before 2027-01-22. */
   ```

   The removal is a date, not a version. With only breaking releases bumping the minor (D5), at most one a month (D2),
   "two minors" would mean about two months, and the release that deprecates is usually a patch.

2. **Keep it working.**
   - A renamed prop accepts both names, and the new one wins.
   - A moved module leaves its old file behind, with named re-exports that carry the tag, so `scripts/exports.mjs`
     keeps the old subpath.
   - An object the app builds gets new members as optional ones.
   - A changed default arrives first as an option (**Added**) and flips later, in a removal release.
3. **Warn once in development** where the old thing is used at run time (D4).
   - `warnDeprecated(key, message)` prints `[@ayasofyazilim-clomerce/ui] …` with `console.warn`, once per key per page
     load.
   - It runs only when `process` exists and `process.env.NODE_ENV !== "production"`. The grid's precedent has no
     `typeof process` guard, so PR 1 checks that the warning shows in a Next 16 development build with Turbopack.
   - Types and moved subpaths have no run time to hook. The editor's strike-through covers them.
   - Label keys don't warn either: an app passes its whole dictionary every time, so Webcam's `cameraReady` and
     `cameraError` would warn in every app that translates the Webcam. Their tag is enough.
   - It lives in `src/lib/deprecation.ts`, so `scripts/exports.mjs` makes it the public subpath `lib/deprecation`, like
     every module. `docs/stability.md` lists it as internal and not covered (recommended; the alternative is to accept
     it as public API). Its tests get a fresh once-per-key memory from `jest.isolateModules`, so it exports no reset.
4. **List it** under **Deprecated** in the release that deprecates it: what, the replacement, and the removal date.
5. **Remove it** once its date has passed (D2), together with every other item that is due, in one release. The entry
   goes under **Removed** and starts with **Breaking.**

Security and accessibility fixes may skip steps 2 to 5.

Existing deprecations move to this step:

- The seven existing tags get the format. The four in `email-input` say "Since 0.2.0", the first published version.
  Their removal date is at least 30 days after the release that ships PR 1.
- `MasterDataGrid` (`groupFallbackRenderer`) and `EmailInput` call `warnDeprecated` when an app passes their deprecated
  props. Webcam's two are label keys: they get the tag only.

### 3.3 Labels (D1, option A)

1. Every key of the 16 types becomes optional, nested groups included. The default constants keep a complete type
   (`Required<…>`, or a written-out type for nested groups), so component code still reads `string`.
2. `MasterDataGridResources` needs one of two shapes:
   - **(a) Widen it to `extends Record<string, string | undefined>` (recommended)**, with the default typed
     `Readonly<Required<MasterDataGridResources>>` (`default-resources.ts:23`). It keeps D1's promise for the grid: an
     app that types its dictionary with this name stops breaking when the grid adds a key. `Partial<…>` of it is the
     same shape anyway, and the grid's readers already handle a missing key, so its about 22 internal
     `t?: MasterDataGridResources` parameters keep their type. The cost: a custom cell renderer that reads a known key
     from its `t` gets `string | undefined`, inside PR 3's one **Breaking.** entry.
   - (b) Keep it, and type the inputs (`t` at `types.ts:574,721,769`, the provider's `resources`, and the 22 internal
     parameters) as `Partial<MasterDataGridResources>`. Nothing an app reads changes, but the type stays complete, so an
     app that types its dictionary with it still breaks on every new key: an exception to D1.
3. The props and functions listed in §2 accept partial input and merge it with the defaults. `formatNotes` and
   `fitNotes` merge `words` themselves, because apps call them directly. RelationCanvas's `resolveLabels` merges
   `allClear` and `nothing` key by key.
4. In the modules this touches, the merge skips `undefined`, through lodash `defaults` (and `defaultsDeep` for nested
   groups), called on a fresh `{}` because it writes into its first argument. lodash is already a runtime dependency
   (`package.json:113`) and `lib/utils.ts:4` imports all of it, so `defaults` adds nothing to an app's bundle.
5. Inside the modules, code typed with the complete type switches to the resolved one (`Required<…>`), so it keeps
   reading `string`: `feedback-launcher.tsx:1228,1275,1520,1564`, `rich-text-editor.tsx:350,518`, about 15 helpers in
   `lib/page-notes.ts` (`:275-460`), and the grid's 22 parameters if (b) is chosen.
6. The `Partial<…>`, `…Overrides` and `…Input` types stay, so no import in an app breaks.
7. A test finds every exported type whose name ends in `Labels`, `Translations`, `Words`, `Resources`, `Texts` or
   `Messages` by scanning `src`, as `src/test/theme-fixed-colours.test.ts` does, and fails when one is missing from its
   list. Each listed type goes through a recursive type that checks `{}` is assignable to it and to every object-typed
   member that is not a function or an array, at any depth, so a new required key, nested or not, fails `pnpm type-check`. Assigning `{}` alone would miss
   `RelationCanvasLabels`' nested groups. Resolved internal types such as `ResolvedLabels` are named exceptions.
8. The docs say how an app can have the compiler tell it about every new text:
   `satisfies Required<ThemeConfiguratorLabels>`. That check grows in any release, by design.

This makes one **Breaking.** entry, and it is type-only: code that reads a key from a value typed with one of the 16
types gets `string | undefined`. After it, a new label is **Added**.

PR 3 can be split by component (the grid, page notes, the feedback launcher …). The first part adds the test with the
types not yet converted on an allow-list, and each later part takes its types off it. All parts ship in the same
removal release.

### 3.4 The API report (D3, option A)

`scripts/api-report.mjs` writes `api/ui.api.md` from what `pnpm build` already produces. The file has three parts:

- **Types:** one section per entry of `publishConfig.exports`, holding that entry's `.d.ts`.
  - The script parses each file with `createSourceFile` and runs a transform that sets
    `ts.setEmitFlags(node, ts.EmitFlags.NoComments)` on every node, so editing a doc comment changes nothing.
  - On a declaration with a `@deprecated` tag (`getJSDocDeprecatedTag`), the same transform adds a one-line
    `/** @deprecated */` with `ts.addSyntheticLeadingComment`, so deprecations show in the diff.
  - It prints with `createPrinter({ removeComments: false })`: `removeComments: true` would drop the added marker too.
- **Theme tokens:** the names declared in `src/styles/globals.css`.
- **Peer dependencies:** their ranges.

How it runs:

- `pnpm api` writes the file.
- `pnpm build` ends with `node scripts/api-report.mjs --check`. While the file is out of date, the check fails with
  "api/ui.api.md is out of date: run `pnpm api` and commit it", and lists the subpaths added and removed.
- CI and Publish both run `pnpm build`, so no workflow changes.
- Line endings are normalised before comparing, so a Windows checkout and CI agree.

The report does not decide whether a change breaks anything. It puts every change to the surface in front of the
reviewer, and §3.1 decides. What to look for is a removed section, a removed export or a new required member.
`schema-form-core` and `ui-native` are not covered here; the same script can take them later.

### 3.5 Releases

- A release with no **Breaking.** entry is a patch, as 0.16.1 already was with a new prop. A release with one is a
  minor (D5).
- Removals of deprecated items, and defaults that flip, wait for a removal release (D2).
- `CONTRIBUTING.md` lists the six headings and the **Breaking.** marker. The release PR checks
  `git grep -n "Removal: not before"` for dates that have passed.

## 4. OSS used

| What | Where from |
| --- | --- |
| `@deprecated` in JSDoc, struck through in editors | TypeScript's JSDoc support (https://www.typescriptlang.org/docs/handbook/jsdoc-supported-types.html); `typescript` 6.0.2 is installed |
| Print declarations without comments, keep a `@deprecated` marker | the `typescript` 6.0.2 compiler API (`typescript/lib/typescript.d.ts` in the main checkout's `node_modules`): `createSourceFile`, `getJSDocDeprecatedTag` (`:8718`), `setEmitFlags` (`:8904`) with `EmitFlags.NoComments` (`:7419`), `addSyntheticLeadingComment` (`:8931`), `createPrinter` (`:9513`) |
| A merge that skips `undefined` | lodash `defaults` and `defaultsDeep` (https://lodash.com/docs/4.17.15#defaults); `lodash` ^4.17.21 is a dependency (`package.json:113`) |
| Once-per-key tests | `jest.isolateModules` (`@jest/environment` 30.5.2, `build/index.d.ts:174`; https://jestjs.io/docs/jest-object#jestisolatemodulesfn) |
| Development-only code | `process.env.NODE_ENV`, inlined by the app's bundler; precedent at `master-data-grid.tsx:119,130,139` |
| Changelog headings | Keep a Changelog 1.1.0: Added, Changed, Deprecated, Removed, Fixed, Security (https://keepachangelog.com/en/1.1.0/) |

Checked and not used now:

- **API Extractor 7.61.2** (released 2026-12-21; it has bundled TypeScript 6.0.3 since 7.60.0). It writes a reviewed
  `.api.md` too, but from one `mainEntryPointFilePath` per config
  (https://api-extractor.com/pages/configs/api-extractor_json/), and its changelog lists no support for several entry
  points. This package has about 370 subpaths and no barrel. See D3.
- **tsup's `experimentalDts`** is built on API Extractor (`@microsoft/api-extractor` is tsup's optional peer), so it has
  the same limit.
- **`@typescript-eslint/no-deprecated`** flags our own use of deprecated code, but it "requires type information"
  (https://typescript-eslint.io/rules/no-deprecated/), and our lint is untyped. Worth adding if internal uses pile up.
- **Node's `util.deprecate`** warns once, but it does not exist in browsers.

## 5. Custom code (each piece needs approval)

| Piece | Size | Options checked |
| --- | --- | --- |
| `warnDeprecated(key, message)` in `src/lib/deprecation.ts` (the public subpath `lib/deprecation`, documented as internal) | about 20 lines | `util.deprecate` is Node-only; React exports no such helper; the grid's `logWarning` is private to its file |
| Tag-format test: every `@deprecated` in `src` has "Since x.y.z", a replacement or "No replacement", and "Removal: not before YYYY-MM-DD" | about 50 lines | `no-deprecated` checks where deprecated code is used, not what a tag says |
| `scripts/api-report.mjs` | about 100 to 120 lines | API Extractor and tsup `experimentalDts` (see 4); `@arethetypeswrong/cli` and `publint` check packaging, not the API |
| The labels test: the scan that keeps its list complete and the recursive all-optional type | about 60 lines | a compile-time assertion and a source scan; no library is needed |

## 6. Files

**`AGENTS.md`, by an owner, with or before PR 1.** The lines PR 1 relies on (below) land first or in PR 1, because
`docs/stability.md` otherwise disagrees with `AGENTS.md:84-85`. The lines about the API report land with PR 2, and the
labels sentence with PR 3 (its last part, if split).

**PR 1, `docs(stability): what counts as breaking, and a deprecation step`**

| File | Change |
| --- | --- |
| `docs/stability.md` | new: §3.1, §3.2 and §3.5 |
| `CONTRIBUTING.md` | the six headings, **Breaking.**, the removal check in the release steps |
| `README.md` | a "Versioning" link to `docs/stability.md` |
| `src/lib/deprecation.ts` | new: `warnDeprecated` |
| `src/custom/master-data-grid/…`, `src/custom/email-input/…` | the tag format; a warning when a deprecated prop is passed |
| `src/custom/webcam.tsx` | the tag format only (label keys) |
| `src/test/deprecation.test.ts`, `src/test/deprecated-tags.test.ts` | new |
| `package.json` | `pnpm exports` for `lib/deprecation` |

**PR 2, `build(api): a report of the published surface`**

| File | Change |
| --- | --- |
| `scripts/api-report.mjs` | new |
| `api/ui.api.md` | new, generated |
| `package.json` | an `api` script; `build` ends with the check |
| `.github/pull_request_template.md` | "Consumers" also asks: does `api/ui.api.md` change, and is anything **Breaking.** or deprecated? |
| `README.md`, `CONTRIBUTING.md` | `pnpm api` in Development, and what to do when the check fails |

**PR 3, `refactor(labels)!: every label key is optional`** (breaking, so `!`: `CONTRIBUTING.md:28-29`), or one
`refactor(<component>)!:` PR per component (§3.3). This is the one **Breaking.** entry. It comes after PR 2, so the
report shows exactly what changed, and all of it ships in one removal release.

| File | Change |
| --- | --- |
| the 16 type files and their modules | optional keys, complete defaults, the `defaults` merge; the props and functions in §2 take partial input; the internal retyping in §3.3 |
| `src/test/labels-optional.test.ts` | new |
| `docs/components/*.md` where they show a labels type | the `satisfies Required<…>` note |

### Proposed `AGENTS.md` lines (not edited: they need the owner's approval)

**With or before PR 1.** In **Where things are**, after the `CHANGELOG.md` row:

```
| `docs/stability.md` | what the package promises, what counts as breaking, and the deprecation step |
```

A new hard rule after **Dependencies.**:

```
- **Deprecate before removing.** A removed or renamed export, prop or subpath is first marked `@deprecated` (since,
  replacement, removal date), warns once in development where it runs (label keys excepted), and is listed under
  **Deprecated**. A moved module leaves its old file re-exporting the new one. Removals wait for the date in the tag.
```

**Secrets.** becomes, whatever D4 decides, because the grid already reads `NODE_ENV` (`master-data-grid.tsx:119,130,139`):

```
- **Secrets.** Never in git, logs, PRs or chat. The library reads no environment variable except
  `process.env.NODE_ENV`, which the app's bundler inlines, for development-only checks; it needs no token to build.
```

In **Releases**, the last bullet becomes (its last clause is D5):

```
- What counts as breaking is in `docs/stability.md`. A release with a breaking change bumps the minor while the package
  is 0.x, and each such entry starts with **Breaking.** under **Changed** or **Removed**; any other release is a patch.
```

**With PR 2.** In **Where things are**:

```
| `api/ui.api.md` | the published surface (types per subpath, theme tokens, peer ranges), written by `pnpm api` |
```

In **Commands**:

```
pnpm api                         # rewrite api/ui.api.md after changing published types (run pnpm build first)
```

In **Checks**, the comment on `pnpm build`:

```
pnpm build        # tsup, declarations, a check of dist and of api/ui.api.md
```

**With PR 3.** In **Hard rules**, **Text comes in as props.** ends with:

```
  and aria text is an optional prop whose default is English. Apps pass their own translations. Every key of a
  labels type is optional, so a new label is never a breaking change.
```

## 7. Risks

| Risk | Likelihood | Handling |
| --- | --- | --- |
| An app's test setup fails on console output, and a deprecation warning appears | low to medium | `console.warn`, once per key, never in production, never for label keys; the changelog says when a release adds one |
| `process` is not defined where the code runs, or the `typeof process` guard also hides the warning in a browser bundle | low to medium: the guard is new, the grid's precedent has none | PR 1 checks the warning in a Next 16 development build with Turbopack. If the guard hides it, read `process.env.NODE_ENV` inside `try`/`catch` instead |
| An app imports `lib/deprecation` | low | `docs/stability.md` lists it as internal and not covered |
| A TypeScript or `@types/*` update from Renovate changes the emitted declarations, so its PR fails the report check | medium | intended, because the surface did change. Whoever merges runs `pnpm api`; `CONTRIBUTING.md` says so |
| The report is large (about 370 subpaths) and its diffs are noisy | unknown: there is no `dist` here to measure | PR 2 measures the size and the time. Above about 1 MB, it splits by top folder (`api/components.md` …) |
| The report shows a change, but the reviewer misses that it breaks something | medium | §3.1's list goes in the template; D1 removes the most common kind |
| Shims for moved modules pile up | low | they are removed in the removal release, like any deprecated item |
| PR 3 breaks code that reads a key from one of the 16 types | low | one **Breaking.** entry, shipped in a removal release |
| People and agents don't follow the policy | medium | the tag test and the report check run on their own; the rest is in `AGENTS.md` and the template |
| Security, data, cost | none | build-time scripts and docs; no network, no new dependency |

Rollback: revert the PR. PR 2's check is one `&&` in `build`.

## 8. Verification

- Every PR: `pnpm lint`, `pnpm type-check`, `pnpm test`, `pnpm build`, `gitleaks git --redact --no-banner .`.
- PR 1:
  - Tests show that `warnDeprecated` warns once per key, and stays silent with `NODE_ENV=production` and without
    `process`. Each test loads the module with `jest.isolateModules`.
  - The tag test fails on bad tags (as strings in the test) and passes on the seven updated tags.
  - In the browser, with a Next 16 development build (Turbopack) and a production build of a small app, passing
    `groupFallbackRenderer` warns once in development and never in production.
- PR 2:
  - On a scratch branch, change a prop's type, remove an export and add a token. `pnpm build` fails each time with the
    message, `pnpm api` fixes it, and the diff names the change.
  - A doc comment edit leaves the report unchanged; a new `@deprecated` tag adds its `/** @deprecated */` line.
  - Run on Windows and in CI to show the line endings agree.
  - Record the report's size and the script's time.
- PR 3:
  - The labels test fails when a required key is added to any labels type, top level or nested (for example
    `RelationCanvasLabels.allClear.title`), and when a new `…Labels` or `…Texts` type is left out of its list.
  - The props and functions in §2 work with a partial object; `formatNotes` with partial `words` gives the default text
    for the missing words.
  - Check English defaults and passed-in labels, in light and dark.
- §3.1 against history: classifying the 0.11 to 0.17 entries with it gives the table in §2.
- Not verifiable here: how consumer apps' test setups treat a new `console.warn`.
- Review: self-review, then a fresh `core:verifier` on each final head.

## 9. Decisions

**D1. A new label.**

| Option | What an app sees | Cost | Risk |
| --- | --- | --- | --- |
| **A. Every key optional, defaults stay complete (recommended)** | A new label never breaks its build. An app that wants a completeness check opts in with `satisfies Required<…>` | PR 3: 16 types, about ten props and functions, the internal retyping, a test of about 60 lines | one **Breaking.** entry now, type-only: reading a key from one of the 16 types gives `string \| undefined` |
| B. Only new keys are optional | The same for new labels; the 16 types keep their required keys | nothing now; each new key is written `key?: string` | mixed types, and the rule is kept only by review and the API report |
| C. A docs rule only: full labels types may grow in any release | An app that types a full object still fails to build when it updates | nothing | the most common break stays; it only moves to the app's side |

**D2. How long a deprecated item stays.**

| Option | What an app sees | Cost | Risk |
| --- | --- | --- | --- |
| **A. Listed under Deprecated for at least 30 days, then removed in the next removal release; at most one removal release a month. The tag reads "Removal: not before YYYY-MM-DD" (recommended)** | at least a month of warnings, and at most one breaking minor a month | a date in each tag; the release PR looks for dates that have passed | deprecated code lives a month or more |
| B. Removed in the next minor | as today, plus a warning | none | at today's pace a deprecation can be gone the same week |
| C. At least 60 days | two months to move | as A | shims and old branches stay twice as long |
| D. Nothing removed before 1.0 | no removals until 1.0 | none until 1.0, then one large release | dead code grows, and 1.0 becomes a big step |

**D3. The check for accidental breaks.**

| Option | What it gives | Cost | Risk |
| --- | --- | --- | --- |
| **A. A report generated from `dist` with the installed TypeScript; `pnpm build` fails while it is stale (recommended)** | every change to types, tokens and peers shows as a diff in the PR | about 110 lines, no dependency | a diff, not a verdict; churn on TypeScript updates |
| B. API Extractor 7.61.2 | the standard `.api.md`, with release tags (`@public`, `@beta`) | a dev dependency and its tree; about 370 subpaths need a generated entry file or one run each (a spike first) | its own config and messages to keep green |
| C. Nothing new: the PR template's "Consumers" question | what there is now | none | the 0.13 move shipped without a shim under this |

**D4. A warning at run time.**

| Option | What an app sees | Cost | Risk |
| --- | --- | --- | --- |
| **A. `@deprecated` plus a one-time warning in development for deprecated props and functions (recommended)** | the warning in the console while developing, and in its test output | `warnDeprecated`, about 20 lines | a test setup that fails on console output has to allow it |
| B. `@deprecated` only | editors strike it through; nothing at run time | none | a team that doesn't notice strike-throughs finds out at the removal |

**D5. Version numbers.**

| Option | What an app sees | Cost | Risk |
| --- | --- | --- | --- |
| **A. A patch for anything not breaking; a minor only for a release with a Breaking. entry (recommended)** | `^0.17.0` takes every non-breaking release; a new minor means "read **Breaking.**" | none beyond the release PR | readers who expect patches to hold fixes only find features in them |
| B. As today: a minor for new features too, a patch for fixes | a minor no longer tells breaking from not, and `^0.x` stops at every feature release | none | minors keep coming at today's pace, eight in eight days since 0.10 |

## 10. Decisions for the owner

- **D1**: every label key optional (A), or one of B and C.
- **D2**: the removal window, by date (A: at least 30 days, one removal release a month at most), or B to D.
- **D5**: version numbers: a patch for anything not breaking (A), or as today (B).
- **The `AGENTS.md` lines in §6**, each one: the `docs/stability.md` row, **Deprecate before removing**, the
  **Secrets** wording and the **Releases** bullet (with or before PR 1); the `api/ui.api.md` row, `pnpm api` and the
  `pnpm build` comment (with PR 2); the **Text comes in as props** sentence (with PR 3).

D3 and D4 take their recommended option unless the owner picks another.
