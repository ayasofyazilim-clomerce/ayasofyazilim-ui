# Take Radix only from the umbrella package `radix-ui`

Status: approved 2026-12-22 with the changes in "Review outcome", implemented 2026-12-23. Written against main at
44065962 (0.18.0); line numbers are from there. Research: `docs/research/2026-12-22-radix-copies.md`.

**Recommendation: do it, through the umbrella's subpaths (`radix-ui/dialog`), and raise the umbrella's floor to
`^1.6.7`** (the draft said `^1.8.1`; see "Review outcome"). Importing from the root
(`from "radix-ui"`) instead is expected to break the library's server-safe modules in Jest (section 3.1).

**There is a bug to fix today**, in 0.18.0 and earlier (the draft of this plan said there was none; it had looked only at
this repository's lockfile). In an app whose lockfile resolves the library's direct `@radix-ui/react-dialog` and the rest
of Radix to different releases, a `DropdownMenu`, `Select` or `Popover` inside a `Sheet`, `Dialog` or `Drawer` opens but
gets no focus, the arrow keys do nothing, and Escape closes the layer around it. Inside an `AlertDialog` or on a plain page
it works. See "Results".

## 1. Goal and acceptance criteria

The library reaches Radix by one route of its own, so one version bump cannot split the internals that dialogs and
popovers share.

1. No file under `src/` imports `@radix-ui/*`, and `package.json` lists no `@radix-ui/*` package of any kind.
2. `radix-ui` is `^1.6.7` in `dependencies`, and the lockfile still resolves it to 1.8.1. No Radix version changes in
   this PR.
3. No public change: same exports map, same props, same rendered markup. The existing markup tests pass unedited.
4. The server-safe modules (`button`, `badge`, `breadcrumb`, `button-group`, `item`, `navigation-menu`) stay free of
   `"use client"`, and `src/test/react-server-components.test.tsx` passes unedited.
5. `dist` (`.js` and `.d.ts`) names no `@radix-ui/*` package.
6. A direct import that comes back fails CI, not only the editor.
7. A consuming Next.js app builds and works with the packed tarball (section 8).

## 2. Context

The library's own routes into Radix today are the umbrella plus 26 direct packages, all with caret ranges. Each Radix
package pins its internals exactly, so two routes share a copy only while they are on the same Radix release.
`@radix-ui/react-dismissable-layer` keeps the body's saved `pointer-events` in a module variable and its layers in a
context (`dist/index.mjs:15-16`, 1.2.1), so each copy sees only its own layers.

The research note was checked against the source:

| Claim | Result |
|---|---|
| One version of each Radix package in the lockfile | Confirmed |
| Every direct package equals the umbrella's pin | Confirmed, 26 of 26 (section 3.4) |
| Umbrella: 7 files, 8 import lines | Confirmed |
| Direct: 35 files, 37 import lines | 35 files, **36** lines (`form.tsx` has two) |
| "Umbrella only" is low-risk and mechanical | Only through subpaths. The root import has a server-side cost, and the range `^1.4.3` allows umbrella releases that are not safe here |
| `shadcn migrate radix` can do it | Not correctly here: it breaks 3 files (section 3.2) |

The repository has no `docs/adr/` folder, so no ADR applies.

## 3. Approach

### 3.1 Subpaths, not the root

Since 1.6.3 the umbrella has one entry per primitive. `radix-ui/slot` is one line,
`export * from "@radix-ui/react-slot"` (`dist/slot.mjs:2`), and the same holds for `dialog`. So only the specifier changes:

```diff
- import * as DialogPrimitive from "@radix-ui/react-dialog";
+ import * as DialogPrimitive from "radix-ui/dialog";

- import { Slot } from "@radix-ui/react-slot";
+ import { Slot } from "radix-ui/slot";
```

Why not `import { Dialog as DialogPrimitive } from "radix-ui"`:

- **Server-safe modules.** Six modules that import Radix have no `"use client"`: `badge`, `breadcrumb`,
  `button-group`, `button`, `item` and `navigation-menu`. The seven files that use the umbrella root today are all
  client modules, so the root has never been loaded from a server module here. The root loads all 35 primitives
  (`radix-ui/dist/index.js`, eager `require`s), and `@radix-ui/react-direction` calls `React.createContext` as it loads
  (its `dist/index.js:48`). React's `react-server` build has no `createContext`.
- **A test that should catch it.** `react-server-components.test.tsx` loads `NotFoundComponent`, which imports
  `components/button`, under the `react-server` condition. With `button` on the root, that test should fail. This is
  read from the source, not run. A real Next.js build swaps client modules for references, so it may work there, but
  all 35 primitives enter the server graph (effect on the client bundle not measured).
- **`Slot` keeps its meaning.** In the root, `Slot` is a namespace, so each of the 13 places that use the direct `Slot`
  as a component would become `Slot.Root`. With the subpath, no component body changes.

The cost: shadcn's generator writes the root form, so a newly added component needs its import line edited. The lint
rule (3.6) says so.

### 3.2 Manual edit, not `shadcn migrate radix`

`shadcn` is not installed here; `pnpm dlx shadcn@latest` would run whatever is newest. Its migration source
(`packages/shadcn/src/migrations/migrate-radix.ts` on main, read through a summarising fetch, not run) does this:

- Named imports other than `Slot` keep their name, and usages are not rewritten. That gives
  `import { DropdownMenuTrigger } from "radix-ui"`, a name the umbrella does not export. It breaks
  `tanstack-table-view-options.tsx`, `map.tsx` (`CheckboxItem`) and `tour.tsx` (`Content`).
- It writes only the root form (3.1), and renames `Slot` to `SlotPrimitive.Slot`, while this repository writes
  `Slot.Root`.
- It covers the `ui` folder by default, so `src/custom` needs a second run.

The manual edit is 36 specifiers, and the compiler checks each one.

### 3.3 Every import and its replacement

**No import lacks an umbrella equivalent.** Every subpath below has a file in the installed 1.8.1 `dist`; `slot` and
`dialog` were opened, and type-check proves the rest.

Direct namespace imports, 26 files, all `import * as XPrimitive`; only the specifier changes:

| File in `src/components/` | New specifier |
|---|---|
| `accordion.tsx:4` | `radix-ui/accordion` |
| `alert-dialog.tsx:4` | `radix-ui/alert-dialog` |
| `aspect-ratio.tsx:3` | `radix-ui/aspect-ratio` |
| `avatar.tsx:4` | `radix-ui/avatar` |
| `checkbox.tsx:4` | `radix-ui/checkbox` |
| `collapsible.tsx:3` | `radix-ui/collapsible` |
| `context-menu.tsx:4` | `radix-ui/context-menu` |
| `dialog.tsx:4`, `sheet.tsx:4` | `radix-ui/dialog` |
| `dropdown-menu.tsx:4` | `radix-ui/dropdown-menu` |
| `form.tsx:4`, `label.tsx:4` | `radix-ui/label` |
| `hover-card.tsx:4` | `radix-ui/hover-card` |
| `menubar.tsx:4` | `radix-ui/menubar` |
| `navigation-menu.tsx:2` | `radix-ui/navigation-menu` |
| `progress.tsx:4` | `radix-ui/progress` |
| `radio-group.tsx:4` | `radix-ui/radio-group` |
| `scroll-area.tsx:4` | `radix-ui/scroll-area` |
| `select.tsx:4` | `radix-ui/select` |
| `separator.tsx:4` | `radix-ui/separator` |
| `slider.tsx:4` | `radix-ui/slider` |
| `switch.tsx:4` | `radix-ui/switch` |
| `tabs.tsx:4` | `radix-ui/tabs` |
| `toggle.tsx:4` | `radix-ui/toggle` |
| `toggle-group.tsx:4` | `radix-ui/toggle-group` |
| `tooltip.tsx:4` | `radix-ui/tooltip` |

Direct named imports, which keep their names and usages:

| File | Import | New specifier |
|---|---|---|
| `components/{badge,breadcrumb,button,item}.tsx:2`, `button-group.tsx:1`, `form.tsx:5`, `sidebar.tsx:4` | `{ Slot }` | `radix-ui/slot` |
| `components/map.tsx:3` | `{ type CheckboxItem }` (used as `typeof CheckboxItem`, line 223) | `radix-ui/dropdown-menu` |
| `components/tour.tsx:3` | `import type { Content }` (lines 47-50) | `radix-ui/popover` |
| `custom/tanstack-table/fields/tanstack-table-view-options.tsx:3` | `{ DropdownMenuTrigger }`, a value | `radix-ui/dropdown-menu` |

Keep the bare trigger in `tanstack-table-view-options.tsx`: the library's own wrapper adds a `data-slot`, which would
change the markup.

Umbrella imports that exist today (7 files), moved to the same form with their bodies unchanged:

| File | Today | New |
|---|---|---|
| `components/popover.tsx:4` | `{ Popover as PopoverPrimitive }` | `import * as PopoverPrimitive from "radix-ui/popover"` |
| `components/stepper.tsx:6`, `custom/status-board.tsx:5`, `custom/timeline.tsx:4`, `custom/tree.tsx:11` | `{ Slot }`, used as `Slot.Root` | `import * as Slot from "radix-ui/slot"` |
| `custom/page-notes-overlay.tsx:15`, `custom/rich-text-editor.tsx:7` | `{ Toolbar }` | `import * as Toolbar from "radix-ui/toolbar"` |
| `custom/timeline.tsx:5` | `{ useComposedRefs }` from `radix-ui/internal` | Unchanged |

Internal packages, for later use:

| Package | Umbrella route | Used here |
|---|---|---|
| `react-slot` | `radix-ui/slot` | Yes |
| `react-compose-refs` | `radix-ui/internal`: `useComposedRefs`, `composeRefs` | Yes, `timeline.tsx` |
| `react-use-controllable-state` | `radix-ui/internal`: `useControllableState` | No; `src/hooks/use-controllable-state.ts` is the library's own |
| `react-dismissable-layer` | `radix-ui/internal`: `DismissableLayer` | No |
| `react-icons` | **None** | Not by the library; `@rjsf/shadcn` brings it. It has no Radix internals |
| `react-id`, `react-use-previous`, `react-use-rect`, `number`, `rect` | Not in the 1.8.1 root or `internal` | No |

`radix-ui/internal` has no stability promise. `timeline.tsx` already depends on it, so this plan adds no new risk.

### 3.4 Versions

Nothing moves in this repository. Installed direct version = umbrella 1.8.1 pin, for all 26:

accordion 1.3.1, alert-dialog 1.2.1, aspect-ratio 1.2.0, avatar 1.3.1, checkbox 1.4.1, collapsible 1.2.1,
context-menu 2.4.1, dialog 1.3.1, dropdown-menu 2.2.1, hover-card 1.2.1, label 2.1.17, menubar 1.2.1,
navigation-menu 1.4.1, popover 1.3.1, progress 1.2.1, radio-group 1.5.1, scroll-area 1.4.0, select 2.4.1,
separator 1.2.0, slider 1.6.1, slot 1.5.0, switch 1.4.1, tabs 1.2.1, toggle 1.2.1, toggle-group 1.2.1, tooltip 1.4.1.

The floors match as well: each direct range starts at exactly what umbrella 1.4.3 pins. So no behaviour change follows
from the route itself. The floor does have to rise, because `^1.4.3` allows releases that do not work here:

| Umbrella | Why it is not enough |
|---|---|
| Below 1.5.0 | "Added missing `use client` directives to modules causing errors in RSC modules" came in 1.5.0 |
| Below 1.6.3 | No per-primitive subpaths (1.4.3 ships only `index` and `internal`) |
| 1.6.3 | Importing from the root typed every primitive as `any`; fixed in 1.6.4 |
| Below 1.6.6 / 1.6.7 | Those releases reverted changes that broke React Server Components |
| 1.4.3 | Pins dialog 1.1.15, but `@rjsf/shadcn` 6.11.1 needs `^1.1.23`: always two copies |

`^1.8.1` is the version the tests run against. Moving to 1.9.1 is a separate PR, because it changes behaviour
(Popper, Slider, DismissableLayer and others, per the changelog).

An app whose lockfile holds an older `radix-ui` moves to 1.8.1 or later. If it held older direct packages, it also gets
the Radix changes between those and the umbrella's pins. The changelog entry says so.

### 3.5 What this guarantees, and what it does not

**Guaranteed:** all of the library's own primitives come from one Radix release, in this repository and in every app.
A `Popover` in the library's `Dialog`, `Sheet` or `AlertDialog` shares its layers with it.

**Not guaranteed:** these still bring `@radix-ui/*` packages with caret ranges of their own.

| Package | Radix ranges | What a split would touch |
|---|---|---|
| `vaul` 1.1.2 | dialog `^1.1.1` | `Drawer` |
| `cmdk` 1.1.1 | dialog `^1.1.6`, id, primitive, compose-refs | `Command` |
| `@rjsf/shadcn` 6.11.1 | checkbox, dialog `^1.1.23`, label, radio-group, separator, slider, slot, icons | Its own widgets that SchemaForm uses |
| An app's own Radix | Anything | Its dialogs around the library's popovers |

So a bump of `radix-ui` alone can still leave `Drawer` on another copy. The lockfile test stays, and so do the defences
in `FeedbackLauncher` and `lib/modal-layer` (#1328). `pnpm.overrides` is not an answer: it applies only to this
repository, never to an app.

**`src/test/radix-single-copy.test.ts` afterwards** (as it stands on the small-fixes branch; check it again after merge):

- Keep: one version per `@radix-ui/*` package; `vaul`, `cmdk` and `@rjsf/shadcn` on the umbrella's pins; the same
  version under other peers is allowed.
- Change: line 145 expects more than 20 direct packages. It becomes "the root importer has no `@radix-ui/*` package".
- Remove: "would catch a direct package that is not the version the umbrella pins" (lines 180-186) and the loop it
  covers (110-115). Its fixture edits a direct `react-dialog` entry that no longer exists. Replace it with a fixture
  that adds a direct package and expects a problem.
- Reword the header comment and `FIX` ("bump the direct packages together").
- `@rn-primitives/*` (dev dependencies of `packages/ui-native`) put Radix in the same lockfile under React 19.1.0. The
  test compares versions across the whole lockfile, so a later umbrella bump may need `pnpm dedupe` for those too,
  though they never meet the web library in one app.

### 3.6 Keeping direct imports out

`pnpm lint` cannot fail CI on this: `eslint-plugin-only-warn` turns every error into a warning
(`src/only-warn.js:15-20`), and the script has no `--max-warnings`. So:

1. **Already there, and enough for `@radix-ui/*` once the packages are gone.** `scripts/exports.mjs --dist`
   (part of `pnpm build`) fails when dist `.js` or `.d.ts` files import a package that is not a dependency or peer
   (lines 176-210). `pnpm type-check` should fail as well: with pnpm's default layout an undeclared package does not
   resolve from `src`, and the repository has no `.npmrc` that changes hoisting.
2. **Lint message in the editor**, with ESLint's built-in `no-restricted-imports`: ban `^@radix-ui/` and the bare
   `radix-ui`, and name the subpath to use.
3. **The test's new assertion** (3.5) stops the packages returning to `package.json`.
4. **A source check for the bare root**, which 1 to 3 do not fail on: custom code, section 5.

### 3.7 Effect on consumers

| Area | Effect |
|---|---|
| Apps that import `@radix-ui/*` without declaring it | With pnpm's default layout this never resolved. With npm, Yarn classic or `shamefully-hoist` it most likely still does, because the umbrella depends on all 26, but it is luck. The changelog tells them to declare what they import |
| Apps with their own `radix-ui` or `@radix-ui/*` | They dedupe with ours when on the same release, otherwise two copies, as today |
| Existing lockfiles | `vaul`, `cmdk` and `@rjsf/shadcn` can stay on their locked Radix when the umbrella moves. Run `pnpm dedupe` (or `npm dedupe`), then `pnpm why @radix-ui/react-dismissable-layer` |
| Install size | A few primitives more on disk than the library uses; not new, as `radix-ui` is already a dependency |
| Bundle size | Each subpath re-exports one package, and `radix-ui` has `sideEffects: false`, so no growth is expected. It may shrink where the seven root imports were used. **Not measured**; section 8 measures it |
| `"use client"` | The subpath files have no directive and re-export packages that have one. Our own files' directives do not change. `react-slot` has none, so `Button` still renders on the server. `navigation-menu.tsx` is the one server-safe module that reaches client modules through the new `export *`; the app build must prove it under webpack and Turbopack |
| `.d.ts` | Declarations name `radix-ui/<name>`. This needs `moduleResolution` `bundler`, `node16` or `nodenext`, which the library's own exports map already needs. If `tsc` reports TS2742 ("inferred type cannot be named"), add an explicit type there |
| `packages/ui-native`, `schema-form-core` | No Radix import or dependency of their own. No change and no release |
| Tests that mock Radix | None in this repository mock `@radix-ui/*`. An app that mocks `@radix-ui/react-dialog` still catches it, because the subpath re-exports that package, provided its Jest resolves the same copy |

## 4. OSS used

| Package | What for | Source |
|---|---|---|
| `radix-ui` 1.8.1 | Subpath entries | `node_modules/radix-ui/package.json:19-28` (`"./*"`), `:36` (`sideEffects`), `dist/slot.mjs:2`, `dist/dialog.mjs:2` |
| `radix-ui` 1.8.1 | `useComposedRefs` | `node_modules/radix-ui/dist/internal.d.ts:7` |
| `radix-ui` changelog | Subpaths in 1.6.3, the `any` fix in 1.6.4, the RSC fixes | https://github.com/radix-ui/primitives/blob/main/packages/react/radix-ui/CHANGELOG.md |
| ESLint 9 | `no-restricted-imports` with `patterns[].regex` | `node_modules/eslint/lib/rules/no-restricted-imports.js:139` |
| shadcn | Checked, not used | https://ui.shadcn.com/docs/changelog/2026-02-radix-ui |

The documentation was read from the official sources above.

## 5. Custom code (needs approval)

| Piece | Size | Options checked |
|---|---|---|
| A case in `radix-single-copy.test.ts` that scans `src/**/*.{ts,tsx}` and fails on an import of `@radix-ui/*` or the bare `radix-ui`, listing the files | About 15 lines | ESLint's built-in rule: only warns here. The dist check and `tsc`: catch `@radix-ui/*` but not the bare root. Removing `only-warn`: changes the whole repository's lint policy. A new lint plugin: a new dependency |

The rest is edits to existing code, plus configuration of a rule ESLint ships.

## 6. Files

- `package.json`: remove 26 `@radix-ui/*` lines; `radix-ui` to `^1.8.1`. The exports maps do not change.
- `pnpm-lock.yaml`: root importer only.
- 35 files with direct imports and 7 with umbrella imports (3.3).
- `eslint.config.js`: the rule.
- `src/test/radix-single-copy.test.ts`: 3.5 and section 5.
- `src/test/feedback-launcher-modal-layer-panel.test.tsx`: comments only (lines 24-35 and 78-79). They say the library
  mixes the two routes. The test keeps its value: two copies now come from an app's own Radix or from `vaul`.
- `docs/components/feedback-launcher.md:132-135`: the same correction.
- `AGENTS.md`: one hard rule, "Radix comes from `radix-ui/<name>`, never `@radix-ui/*`".
- `CHANGELOG.md`: in the release PR, not here (repository rule). The draft goes in the PR body.

### Commit steps

Each commit passes the checks on its own.

1. `chore(deps): raise the radix-ui floor to 1.8.1`: `package.json` and the lockfile specifier.
2. `refactor(components): import radix from the umbrella's subpaths`: the 42 source files, nothing else.
3. `chore(deps): drop the direct @radix-ui packages`: `package.json`, the lockfile and the single-copy test together,
   because the test asserts the direct packages exist.
4. `chore(lint): keep radix imports on the umbrella's subpaths`: the rule and the source check.
5. `docs(feedback-launcher): describe where two copies of radix come from now`: docs, test comments, `AGENTS.md`.

After steps 1 and 3, read the lockfile diff: no resolved version may change. If one does, restore the lockfile and run
`pnpm install` again without `update`.

### Draft changelog entry (next minor)

> **Changed**
>
> - **Run `pnpm dedupe` (or `npm dedupe`) after this update, above all if you use `Drawer`.** Radix now comes only from the package `radix-ui`, through its subpaths (`radix-ui/dialog`). The 26 direct `@radix-ui/react-*` dependencies are gone, and `radix-ui` is now `^1.6.7` (was `^1.4.3`). Component props, exports and markup are unchanged.
>   - `Drawer` is built on `vaul`, which asks for a Radix dialog of its own (`@radix-ui/react-dialog` `^1.1.1`), and a lockfile can keep that on another release than `radix-ui`. Then a `DropdownMenu`, `Select` or `Popover` inside a `Drawer` opens but gets no focus, the arrow keys do nothing, and Escape closes the drawer. This can also start with this update, in an app where it worked before: if the lockfile holds a `radix-ui` older than 1.6.7, that one moves and vaul's dialog does not move with it. After `pnpm dedupe` it works. To check: `pnpm why @radix-ui/react-dismissable-layer` shows one version.
>   - An app whose lockfile holds a `radix-ui` older than 1.6.7 also gets Radix's own changes up to the version it moves to.
>   - An app that imports `@radix-ui/*` packages without listing them in its own `package.json` should add them, or import from `radix-ui`. (#NNNN)
>
> **Fixed**
>
> - A `DropdownMenu`, `Select` or `Popover` (so also a date picker or combobox) inside a `Sheet` or `Dialog` gets keyboard focus again in an app whose lockfile resolved the library's Radix packages to different releases. In 0.18.0 and earlier it opened without focus, the arrow keys did nothing, Escape closed the sheet or dialog instead, and after a menu or select the page could stay deaf to the mouse (`pointer-events: none` on `body`). The library's own primitives now always come from one Radix release. For `Drawer`, run `pnpm dedupe` (see Changed). (#NNNN)

## 7. Risks

| Risk | Likelihood | Answer |
|---|---|---|
| A server module breaks through a subpath's `export *` of a client package (`navigation-menu`) | Low, not verified | The app build under both bundlers. Fallback: import that one from the root |
| An app gets two copies after updating, because `vaul` or `cmdk` stay on locked versions | Medium | The changelog's dedupe step; the #1328 defences stay |
| An app on an older umbrella sees Radix behaviour changes | Medium | Named in the changelog; minor bump |
| The lockfile picks up 1.9.x by accident | Low | Read the diff; the single-copy test |
| TS2742 in declarations | Low | `pnpm build` shows it; explicit type |
| Conflicts with the small-fixes branch | Low | Start after it merges; `page-notes-overlay.tsx` and the single-copy test overlap |
| New shadcn components arrive with the root import | High | The lint message and the source check |

**Rollback.** Before release: revert the PR; nothing else depends on it. After release: revert in a patch release with
its own changelog entry, and apps can stay on 0.18.x meanwhile. No data or API migration is involved.

## 8. Verification

Baseline first, on main: keep the `dist` folder and the app's build output for comparison.

**Repository**

1. `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm type-check`, `pnpm test`, `pnpm build`,
   `gitleaks git --redact --no-banner .`
2. `react-server-components.test.tsx` and the `*-unchanged-markup` tests pass with no edit.
3. The guard works: add a direct import and then a root import on purpose; each must fail the new test. Remove them.
4. Optional, to confirm 3.1: point `button.tsx` at the root and see whether the server test fails.

**Built dist**

5. No match for `@radix-ui/` in import specifiers of `dist/**/*.js` and `dist/**/*.d.ts` (comments may name it).
6. Compare `dist` with the baseline: only import lines differ in `.js` files, and in `.d.ts` files only specifiers.
7. The same set of files starts with `"use client"` as before.

**Consuming app** (a scratch Next.js 16 app outside the repository, with the `pnpm pack` tarball)

8. A server page renders `Button asChild`, `Badge`, `Breadcrumb`, `Item`, `ButtonGroup` and `NavigationMenu` directly.
   `next build` passes with Turbopack and with `--webpack`, and so does the app's type-check.
9. In the browser, light and dark: a date picker, combobox and select inside `Dialog`, `Sheet`, `AlertDialog` and
   `Drawer`. Each opens, takes clicks, closes with `Esc` one layer at a time, and leaves `body` without
   `pointer-events: none`.
10. `SchemaForm` with a select, checkboxes and a textarea; `CommandDialog`; `FeedbackLauncher` with `modalLayers`, with
    default and custom labels.
11. `pnpm why @radix-ui/react-dismissable-layer` shows one version. Repeat from a lockfile made with 0.18.0 and an older
    Radix, before and after `pnpm dedupe`, to check the changelog's advice.
12. Compare the client JavaScript sizes of the two builds.

An independent verifier reviews the final head, because the change touches every primitive.

## 9. Decisions

**D1. How to import from the umbrella**

- **A. Subpaths everywhere, including the seven files on the root today (recommended).** Smallest diff in the
  components, server-safe, one style. Differs from shadcn's generated form.
- B. Root for client modules, subpath for the six server-safe ones. Matches shadcn where it can, but has two styles
  and a rule people must remember.
- C. Root everywhere, as shadcn does. Expected to fail the server-components test, and rewrites the `Slot` usages.

**D2. The umbrella's floor**

- **A. `^1.8.1` (recommended).** The version tested here.
- B. `^1.6.7`. The lowest that fits the known problems, so more apps keep their lockfile, but nothing here runs it.
- C. Keep `^1.4.3`. Not possible with D1 A or B; with C it allows releases that break server components.

**D3. How to stop direct imports returning**

- **A. Lint rule plus the 15-line source check (recommended).** The editor explains, CI fails.
- B. Lint rule only. No custom code; `@radix-ui/*` still fails the build, but a bare root import only warns.

**D4. Timing**

- **A. Its own PR after the small-fixes PR, in the next minor (recommended).**
- B. Together with an umbrella bump to 1.9.x. One update for apps, but a regression could come from either change.
- C. Do not migrate; keep only the lockfile test. It protects this repository but not an app's lockfile, where the bug is.

## Not verified

- Nothing was installed, built or run for this plan.
- That the root import fails `react-server-components.test.tsx` (read from the source).
- Next.js behaviour of the subpaths' `export *` in a server module, and all bundle sizes.
- The shadcn migration was read from its main branch through a summarising fetch, not run. The version `dlx` would
  fetch may differ.
- The umbrella's changelog and the 1.4.3, 1.6.3 and 1.9.1 packages were read through the same kind of fetch.
- Hoisting under npm and Yarn, and how existing app lockfiles resolve the new range.

## Review outcome (2026-12-22): approved with changes

An independent review applied the migration in a clone: types, tests, build and a Next.js app (webpack and Turbopack)
work, and the bundle size does not change. These changes override the text above:

1. **D2, floor: `^1.6.7`, not `^1.8.1`.** With `^1.8.1`, a pnpm app whose lockfile holds an older Radix (tested with
   1.6.7) gets two copies of 15 Radix packages on update, until it runs `pnpm dedupe`. With `^1.6.7` it does not.
   Type-check and Jest run once against 1.6.7 and once against 1.9.1 (what a new install gets).
2. **Guard: one condition in `checkDist()` of `scripts/exports.mjs`** that refuses the bare `radix-ui` root, plus the lint
   message. No separate 15-line test. `@radix-ui/*` already fails the type-check once the packages are gone.
3. The changelog mentions `pnpm dedupe` for apps that end up with two copies.
4. This plan goes to `docs/plans/` and the research to `docs/research/`.

## Results (2026-12-23)

**The bug and the fix.** A Next.js 16.4 production build outside the repository, in headless Edge 1280 x 1000, driven with
key events only. Each cell stands for three widgets: `DropdownMenu`, `Select` and `Popover`. "Works" means: focus moves in,
the arrow keys move it, the first Escape closes only the widget and focus returns to its trigger, the second closes the
layer and focus returns to the layer's trigger, and `body` does not keep `pointer-events: none`.

| Lockfile and library | `Sheet` | `Dialog` | `Drawer` | `AlertDialog` | Plain page |
|---|---|---|---|---|---|
| A. Two copies: `radix-ui` 1.4.3, direct dialog 1.3.1 (also vaul's). 0.18.0 | fails | fails | fails | works | works |
| A, updated to this branch (`radix-ui` 1.9.1, vaul's dialog still 1.3.1) | works | works | **fails** | works | works |
| A, updated, then `pnpm dedupe` (vaul's dialog 1.3.6) | works | works | works | works | works |
| B. One copy: `radix-ui` 1.4.3, library's and vaul's dialog 1.1.15. 0.18.0 | works | works | works | works | works |
| B, updated to this branch (`radix-ui` 1.9.1, vaul's dialog 1.3.1) | works | works | **fails** | works | works |
| New install of this branch (`radix-ui` 1.9.1) | works | works | works | works | works |

- "Fails" is the same each time: the widget opens, focus stays on its trigger, the arrow keys do nothing, and one Escape
  closes the widget and the layer. After a `DropdownMenu` or `Select`, `body` keeps `pointer-events: none`.
- **`Drawer` depends on `pnpm dedupe`, and row B is a cost of this change:** there `Drawer` worked before the update and
  does not after it, until `pnpm dedupe`. The library cannot prevent this, because the range is vaul's. B then resolves to
  the same lockfile as A after dedupe. The changelog says so first.

**Radix 1.6.7 and 1.9.1** (every Radix package on that release's pins; the lockfile here has 1.8.1). Type-check passes on
both. Jest, 4,573 tests:

| Release | Differences from 1.8.1 |
|---|---|
| 1.6.7 | Two inline snapshots in `app-shell-unchanged-markup`: the order of `aria-labelledby` and `aria-describedby`. Three more tests failed in the full run on a loaded machine and passed when run again |
| 1.9.1 | Four inline snapshots (`app-shell-unchanged-markup`, `app-shell-tree-markup`): attribute order, and `--radix-collapsible-content-*` set at the first render. `modal-layer`: two nested layers that are **both open at the first render** are in the page in the other order, so `findTopModalLayer` returns the outer one. Four cases of `radix-single-copy`, because `@radix-ui/react-id`, which the umbrella does not pin, stayed at 1.1.4 next to 1.1.7 |

The `modal-layer` difference comes from Radix, not from this change: a new install of 0.18.0 already resolves 1.9.1. It is
work for the PR that moves the lockfile to 1.9.

**Built package.** 783 files before and after; 70 differ, and only in import specifiers. The same 181 files start with
`"use client"`. No file names `@radix-ui/*` or the root `radix-ui`. `exports.mjs --dist` refused a root import put in on
purpose, and `tsc` a direct one.

**In the app** (new install). Server page with `Button asChild`, `Badge`, `Breadcrumb`, `ButtonGroup`, `Item` and
`NavigationMenu`: builds and renders with webpack and Turbopack. Client JavaScript, all chunks, same Radix versions: webpack
2,498,785 to 2,499,664 bytes, Turbopack 2,202,329 to 2,201,977. Date picker, combobox, `SchemaForm` (select, checkbox,
textarea, submit) and `FeedbackLauncher` with `modalLayers`, in each layer and on a plain page, light and dark, and
`CommandDialog`: the same results as main.
