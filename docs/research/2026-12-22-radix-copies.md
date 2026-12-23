# Does the library itself create two copies of Radix? (2026-12-22)

Main at 44065962 (0.18.0). Read-only; no install was run.

**Correction (2026-12-23).** The answer below covers this repository's lockfile and a fresh install. An app with an older
lockfile can have two copies of Radix with 0.18.0 and earlier, and then menus, selects and popovers inside a `Sheet`,
`Dialog` or `Drawer` get no keyboard focus. The reproduction is in `docs/plans/2026-12-22-radix-umbrella.md`, "Results".

## Answer

**No, not today.** Neither the repo's lockfile nor a fresh consumer install of 0.18.0 has two copies. But the library
has 27 separate ways into Radix (the `radix-ui` umbrella plus 26 direct `@radix-ui/*` packages), plus `vaul`, `cmdk`
and `@rjsf/shadcn`. Every Radix package pins its internals to exact versions. So the routes only share one copy while
a lockfile has every route on the same Radix release. A one-package bump breaks that. The pair it would split is
common: Popover (umbrella) used by date-picker, combobox, multi-select and the other Popover widgets, inside Dialog,
Sheet, AlertDialog or Drawer (all direct).

**Recommendation: A + D.** Move every import to the umbrella (the shadcn new-york style since Feb 2026) and add a
lockfile test that fails on a second version of any `@radix-ui/*` package.

## Evidence

1. Imports (`git grep` on main). Umbrella: 7 files, 8 lines. Overlays: only `src/components/popover.tsx:4`.
   - Toolbar: `page-notes-overlay.tsx:15`, `rich-text-editor.tsx:7`.
   - Slot: `stepper.tsx:6`, `status-board.tsx:5`, `timeline.tsx:4`, `tree.tsx:11`.
   - `timeline.tsx:5`: `useComposedRefs` from `radix-ui/internal`.

   Direct: 35 files, 37 lines (each file 1 line; `form.tsx` has 2: react-label and react-slot).
   - `react-slot` x7.
   - `react-dialog` x2 (`dialog.tsx:4`, `sheet.tsx:4`).
   - `react-dropdown-menu` x3 (`dropdown-menu.tsx:4`, `map.tsx:3` type only, `tanstack-table-view-options.tsx:3`).
   - `react-label` x2.
   - `react-popover` x1 (`tour.tsx:3`, type only).
   - One each: accordion, alert-dialog, aspect-ratio, avatar, checkbox, collapsible, context-menu, hover-card,
     menubar, navigation-menu, progress, radio-group, scroll-area, select, separator, slider, switch, tabs,
     toggle, toggle-group, tooltip.

   Doc error: `docs/components/feedback-launcher.md:133` and the header comment of
   `src/test/feedback-launcher-modal-layer-panel.test.tsx:26` say DropdownMenu (and the test says AlertDialog too)
   come from the umbrella. Both are direct (`dropdown-menu.tsx:4`, `alert-dialog.tsx:4`).
2. `package.json`: every Radix package is in `dependencies`; none is a peer.
   - `radix-ui ^1.4.3`.
   - The 26 direct packages use carets (e.g. `@radix-ui/react-dialog ^1.1.15`, `react-popover ^1.1.15`,
     `react-select ^2.2.6`).
   - `vaul ^1.1.2` (it uses `@radix-ui/react-dialog ^1.1.1`), `cmdk ^1.1.1` (`react-dialog ^1.1.6`,
     `react-primitive ^2.0.2` …), `@rjsf/shadcn 6.11.1` (7 Radix carets).
   - `tsup.config.ts:36` has `bundle: false`, so the consumer's resolver decides.
3. `pnpm-lock.yaml`: the `packages:` section has one version of each of the 62 Radix packages. `radix-ui` is 1.8.1,
   and every root-importer `@radix-ui/*` equals the umbrella's pin (dialog 1.3.1, popover 1.3.1,
   dismissable-layer 1.2.1 …). `vaul`, `cmdk` and `@rjsf/shadcn` share them too.
   - 28 internals have 2 snapshot entries. These are the same version with a different peer context: `react@19.3.1`
     for the web library, and `react@19.1.0` for `packages/ui-native` (`@rn-primitives/*`, devDependencies there).
     They are never in the same app, so the web library has a single instance.
4. Fresh consumer install today (`npm view`, newest version each range allows):
   - `radix-ui` resolves to 1.9.1 (published 2026-12-17). All 55 of its dependencies are exact pins.
   - Each of the 26 direct carets resolves to exactly the version 1.9.1 pins (26/26 match).
   - Two levels down, dialog 1.3.6, popover 1.4.1, select 2.5.1 and dropdown-menu 2.3.1 (through react-menu 2.3.1)
     pin the same internals: dismissable-layer 1.2.5, focus-scope 1.3.5, portal 1.3.1, presence 1.1.15,
     primitive 2.2.4, context 1.3.2.
   - The vaul, cmdk and @rjsf/shadcn carets also resolve to those versions.
   - Timing: for all 18 umbrella releases from 1.4.3 to 1.9.1, the umbrella was published within minutes of the
     packages it pins.
5. How the split happens. `@radix-ui/react-dismissable-layer@1.2.5` keeps the saved body `pointer-events` in a
   module-level variable, and its layer sets in a context default (`dist/index.mjs:15-18`, used at 137-149 and 174).
   So each copy sees only its own layers.
   - Example: if this lockfile had only `radix-ui` bumped to 1.9.1 (dismissable-layer 1.2.5), `react-dialog` 1.3.1
     would keep dismissable-layer 1.2.1. That is two copies.
   - Renovate's only updates to runtime dependencies are vulnerability fixes, which bump one package at a time
     (`renovate.json`).
   - pnpm keeps older versions in a lockfile until `pnpm dedupe` ("removing older dependencies in the lockfile if a
     newer version can be used").

## Options

| Option | Files | Fit | Risk | Effort | Consumer impact |
|---|---|---|---|---|---|
| **A. Umbrella only** (drop 26 direct deps) | 35 files in `src/components` and `src/custom` (`import { Dialog as DialogPrimitive } from "radix-ui"`; `shadcn migrate radix <path>` can do it), `package.json`, `pnpm-lock.yaml`, `CHANGELOG.md`, the doc and test comment above | High: matches shadcn new-york since Feb 2026 | Low: the umbrella is `export * as Dialog from '@radix-ui/react-dialog'` (`dist/index.d.ts:9`), `sideEffects: false`, same types | Medium, mechanical | Fewer dependencies; `.d.ts` files import `radix-ui`. An app's own `radix-ui` and ours dedupe as one package, not 27. CHANGELOG "Changed". Remaining routes: `vaul`, `cmdk`, `@rjsf/shadcn` (Drawer, Command, SchemaForm widgets) |
| B. Direct only (drop `radix-ui`) | 7 files, `package.json` (+react-toolbar, +react-compose-refs), lockfile, CHANGELOG | Low: against shadcn's direction | Unchanged: 28 separate carets, each pinning its internals | Low | Apps on the umbrella style still have two routes |
| C. Keep both, align ranges | `package.json`, CHANGELOG | Medium | Raising each floor to the umbrella's pin does not keep carets together. Exact pins keep the library on one release but stop it deduping with the app's own Radix, so the split moves into the app, and the pins go stale because Renovate leaves runtime deps alone | Low | Raised floors or pinned versions |
| **D. Lockfile check** | New `src/test/radix-single-copy.test.ts` (or a step in `.github/workflows/ci.yml`) | High | None | Low | None. It protects this repo, e.g. against a one-package vulnerability bump; it cannot see a consumer's lockfile |

## Recommendation

Do A + D, and correct the two comments that say DropdownMenu and AlertDialog come from the umbrella. Keep the #1328
defences: an app's own Radix can still differ from ours. Optionally add one docs line telling consumers to run
`pnpm why @radix-ui/react-dismissable-layer`.

## A cheap test (question 6)

The `jest.isolateModules` test only builds two copies on purpose to test how the panel behaves. It cannot detect a
real split. Cheap detectors:
1. **Lockfile test (most precise).** Parse `pnpm-lock.yaml`. Fail if any `@radix-ui/*` key in `packages:` has more
   than one version, and assert that every root-importer `@radix-ui/*` version equals the pin in the `radix-ui`
   snapshot. Pure file read, so it is fast. The ui-native peer variants share the version, so it passes today.
2. **Resolution test.** Compare the `realpath` of `@radix-ui/react-dismissable-layer/package.json` resolved from
   `radix-ui`, `@radix-ui/react-dialog`, `vaul` and `cmdk`. This checks the real node_modules.
3. **`pnpm dedupe --check` in CI.** It is generic and was not run here. It may not flag a split that exact pins hold
   in place.

## Sources (checked 2026-12-22)

- Repo files at 44065962, with lines as cited above.
- npm registry: `npm view` of radix-ui 1.9.1 and the 26 direct packages at their newest in-range versions, plus
  cmdk 1.1.1, vaul 1.1.2, @rjsf/shadcn 6.11.1, react-dialog 1.3.1 and the `time` fields.
- Tarballs: @radix-ui/react-dismissable-layer 1.2.5 `dist/index.mjs`; radix-ui 1.9.1 `dist/index.d.ts` and
  `package.json`.
- shadcn changelog, Feb 2026, unified Radix package: https://ui.shadcn.com/docs/changelog/2026-02-radix-ui
- pnpm dedupe (10.x): https://pnpm.io/10.x/cli/dedupe
- Prior art: https://github.com/looplj/axonhub/issues/2956 (opened: dialog 1.1.15 with dismissable-layer 1.1.11
  next to dropdown-menu 2.2.1 with 1.2.1; body stuck at `pointer-events: none`; fixed by aligning versions).
  Seen in search results only, not opened: https://github.com/aaif-goose/goose/issues/11762,
  https://github.com/radix-ui/primitives/issues/2597, https://github.com/capitaltg/vero/pull/147

## Not verified

- No install was run. The consumer view is "newest in range" from `npm view`. How npm and pnpm resolve our ranges
  inside an existing consumer lockfile was not tested.
- `pnpm dedupe --check` was not run on this repo.
- The cost of the umbrella's barrel in a Next.js dev build was not measured (the library already imports it in
  7 files).
- Behaviour after A for Drawer (vaul), Command (cmdk) and SchemaForm (@rjsf/shadcn) was not tested.
