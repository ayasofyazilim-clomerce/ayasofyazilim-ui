# Plan: the native SchemaForm package (step 3) (2026-12-07)

Parent plan: [2026-12-03-schema-form-react-native.md](2026-12-03-schema-form-react-native.md) (step 3, "the native
registry"). Research: [the research note](../research/2026-12-03-schema-form-react-native.md) and the findings below.

Status: **approved 2026-12-07** with the recommended decisions N1–N5. 3a done (see "3a results"); 3b done (see "3b results"); 3c done (see "3c results"); 3c-2 done (#1159, table-mode arrays, see "3c-2 results"); 3d done (the release of ui-native 0.1.0, see "3d results").

Decided before this plan: the native package lives **in this repository** as a third workspace package (D1 revised on
2026-12-07, for the same reason as D2: a package in another repository would need a GitHub Packages token to install
`@ayasofyazilim-clomerce/schema-form-core`, and the conformance cases are here).

## Where we start

| Done | |
|---|---|
| Engine on Hermes, ajv8 on Hermes, submit without a `<form>` | step 0, Android phone and tablet |
| 16 conformance cases; web 16/16 | step 1 (#1129) |
| `@ayasofyazilim-clomerce/schema-form-core` 0.1.0, published | step 2 (#1130, #1131, #1132) |
| A native theme for all 20 widget names and every template, plain React Native components, 32/32 under `jest-expo` | the spike (outside every repo) |

## Findings (2026-12-07)

| Question | Finding | Consequence |
|---|---|---|
| How do apps get React Native Reusables? | Copied into the app (`unirefund-mobile`: `components.json` "new-york", aliases `@/components/rnr`), on top of the `@rn-primitives/*` 1.5 packages, styled with NativeWind 4 / Tailwind 3 and the shadcn token names (`bg-background`, `border-input`, …) | A published package cannot import an app's copies. It ships its own components on `@rn-primitives/*`, with the **same token names**, so they take the app's theme |
| Does NativeWind style a component from `node_modules`? | Only if (1) the app's `tailwind.config.js` `content` lists the package's files and (2) the component's `className` reaches NativeWind's JSX runtime. NativeWind 4 does this with `jsxImportSource: "nativewind"`, which the app's Babel applies to source JSX; already-compiled JSX in `dist` is not rewritten | Build the package's JSX **with `jsxImportSource: "nativewind"`** (tsup / esbuild option), so `dist` imports `nativewind/jsx-runtime`. Apps add one `content` line. **Not verified on a device yet**: the first PR proves it |
| Date picker on the reference stack | `unirefund-mobile` has none. Expo SDK 54 bundles `@react-native-community/datetimepicker` 8.4.4 (works in Expo Go and development builds) | the `date` / `date-time` widgets use it, as an **optional** peer dependency |
| Two React versions in one workspace | the web library is on React `^19.1.1`; React Native 0.81.5 needs React **19.1.0** exactly. pnpm keeps them apart per package, but the workspace-linked core would resolve `react` from its own folder: two Reacts, "Invalid hook call" | the native package's Jest maps `react` to its own copy (only the workspace has two Reacts; an app installs one). Without the mapping the core's hook fails with "Invalid hook call", so the conformance suite is the check |
| Phone input | `unirefund-mobile`'s `PhoneInput` is app code (country list, flags) | first version: a `phone-pad` text input that stores the same string the web `phone` widget stores; a country picker later |

## Decisions

| # | Question | Options | Recommendation |
|---|---|---|---|
| N1 | Package name | (a) `@ayasofyazilim-clomerce/ui-native` with a `./schema-form` subpath, room for other native components later; (b) `@ayasofyazilim-clomerce/schema-form-native` | **(a)**, the parent plan's working name; mirrors `@ayasofyazilim-clomerce/ui/custom/schema-form` |
| N2 | Styling | (a) NativeWind classes with the shadcn token names, own components on `@rn-primitives/*`; the app adds one `content` line; `className` props to override; (b) unstyled widgets that take the app's own components through a `components` prop; (c) `StyleSheet` and a theme object, no NativeWind | **(a)**: one look across apps on the org stack, the app's theme applies through the tokens. (b) stays possible later as an override (`widgets` / `templates` props already replace any part). Falls back to (c) if the first PR cannot make (a) work on a device |
| N3 | Date picker | (a) `@react-native-community/datetimepicker` (Expo's bundled module), optional peer; (b) a JavaScript calendar in a dialog, no native module | **(a)**: the platform pickers, no extra native code for Expo apps; without it installed the widget falls back to a text input with the ISO format |
| N4 | Where the conformance cases live | (a) `packages/schema-form-core/conformance/` (in the repo, not in the published files), imported by both runners; (b) keep them in `src/test` and import across packages | **(a)**: the cases describe the core's contract; both runners import them by a relative path |
| N5 | A runnable example app | (a) `packages/ui-native/example`, a small Expo app (no `android/` / `ios/` in git; `expo run:android` generates them), not in CI; (b) none, tests only | **(a)**: needed to check styles, keyboard and pickers on a device, which `jest-expo` cannot |

## Layout

```
packages/
  schema-form-core/              published 0.1.0
    conformance/cases.ts         moved from src/test/schema-form-conformance (N4), not published
  ui-native/                     @ayasofyazilim-clomerce/ui-native 0.1.0 (new)
    src/schema-form/
      index.tsx                  NativeSchemaForm = useSchemaForm + withTheme(nativeTheme) + submit
      theme.tsx                  templates and the widget map
      widgets/*.tsx              text, textarea, select, radio, checkbox(es), switch, date, phone, …
      primitives/*.tsx           Input, Textarea, Select, Checkbox, Switch, RadioGroup, Label, Button, Text
                                 (React Native Reusables "new-york" source, adapted; MIT, credited)
    src/lib/cn.ts                clsx + tailwind-merge
    test/conformance.test.tsx    the 16 cases under jest-expo
    example/                     Expo app for devices (N5)
    tsup.config.ts               ESM + CJS, jsxImportSource "nativewind"
```

Dependencies of `ui-native`: `@ayasofyazilim-clomerce/schema-form-core` (`workspace:^`, injected), `@rjsf/core`,
`@rjsf/utils`, `clsx`, `tailwind-merge`, `class-variance-authority`. Peers: `react ^19.1.0`, `react-native >=0.81`,
`nativewind ^4`, the `@rn-primitives/*` it uses (`^1.5`), `@rn-primitives/portal`; optional peer
`@react-native-community/datetimepicker`. No new dependency for `@ayasofyazilim-clomerce/ui`.

## Steps (one PR each)

### 3a: the package with the spike's theme, and the styling proof

- `packages/ui-native` with the spike's theme moved in (plain components), `NativeSchemaForm` on `useSchemaForm`, the
  conformance cases moved to the core (N4) and run by both runners: web 16/16 in the root Jest, native 16/16 under
  `jest-expo`.
- Repository wiring: root `pnpm test` also runs the native suite; `type-check`, `lint` and `build` cover the package;
  the platform-free guard keeps covering the core; the native package must not be imported by `@ayasofyazilim-clomerce/ui`.
- **Styling proof** in the example app on the Android phone: one `Input` primitive styled by NativeWind from the
  **packed** tarball, the app's tokens applied (light and dark). If that fails, stop and decide N2 again before 3b.

Done when: checks green, 16/16 on both runners, and a device screenshot of a styled field from the packed package.

### 3b: React Native Reusables styling for every template and the text-like widgets

Primitives (`Input`, `Textarea`, `Label`, `Button`, `Text`), the templates (field, object, array with add / remove /
move / copy, errors, title, description, help, submit), widgets `text`, `email`, `url`, `password`, `updown`,
`textarea`, `hidden`; `keyboardType`, `secureTextEntry`, `react-native-keyboard-controller`-friendly layout. Every label
and aria text a prop with an English default.

### 3c: the choice and date widgets, and layout

`select` (single and multiple), `radio`, `checkbox`, `checkboxes`, `switch` on `@rn-primitives`; `date` and `date-time`
(N3); `phone` (`phone-pad`, same stored string as the web); `ui:layoutGrid` through a native `GridTemplate`. New
conformance cases for each portable widget the 16 do not reach, run on both registries.

### 3c-2: table-mode arrays (added 2026-12-09, confirmed 2026-12-10)

The web's `useTableForArrayFields` on the native SchemaForm, so ui-native 0.1.0 ships with it. Default off; with it off,
arrays keep the cards. Details in "3c-2 approach" below.

### 3d: release

`Publish ui-native` workflow on `ui-native-v*` tags (the core workflow's safeguards), README and CHANGELOG, docs page
`docs/components/schema-form-native.md` (install, the `content` line, the portable uiSchema subset, what is web-only),
then `chore(release)` for `ui-native` 0.1.0.

## 3a results (2026-12-07)

| Check | Result |
|---|---|
| Conformance cases, web / native | 16/16 / 32/32 (theme alone and through `NativeSchemaForm`) |
| NativeWind from the **packed** tarball in `node_modules`, Android phone (Android 13) and tablet (Android 14) | styled with the app's tokens, light and dark, switching at runtime |
| Labels passed in (`translateString`) | on the device and in a test; RJSF reads `translateString` at mount (its `deepEquals` treats functions as equal), so switching language needs a new `key` |
| Dist check | fails a build whose JSX does not go through `nativewind/jsx-runtime` (checked by removing the setting) |
| Gaps | in dark mode the placeholder (`placeholderClassName` does not colour it) and the off track of the `switch` widget are unreadable: fixed with the input and switch primitives in 3b |

## 3b approach (2026-12-08)

| Question | Finding (installed: NativeWind 4.2.7, react-native-css-interop 0.2.7, `@rn-primitives/*` 1.5.2, Expo SDK 54) | Choice |
|---|---|---|
| Why the dark placeholder stayed unreadable | css-interop 0.2.7 registers `TextInput` with `className` only; `placeholderClassName` is dropped (the NativeWind docs still list it). NativeWind's `placeholder:` variant moves `color` to `placeholderTextColor` | `placeholder:text-muted-foreground` in the input's `className`, as React Native Reusables' `Input` does on native |
| Why the `switch` off track was invisible | React Native's `Switch` draws the system track, which ignores the app's tokens | the Reusables `Switch` on `@rn-primitives/switch`: off track `bg-input`, thumb `bg-foreground` in dark |
| Which primitives | `@rn-primitives` has no input or button; Reusables' `Input`, `Textarea`, `Button`, `Text` are plain React Native components with classes; `Label` and `Switch` sit on `@rn-primitives/label` and `/switch` | Reusables "new-york" source adapted into `src/schema-form/primitives/` (MIT, credited in `LICENSE`); `@rn-primitives/label` and `/switch` `^1.5.0` as peers (apps on the stack have them); `clsx`, `tailwind-merge`, `class-variance-authority` as dependencies (the plan's list) |
| How to test a colour | `react-native-css-interop/test` registers compiled CSS in Jest; Jest's Babel needs `jsxImportSource: "nativewind"` like an app | a test compiles Tailwind with the Reusables tokens and checks `placeholderTextColor` and the track colour, light and dark |
| Templates | RJSF 6.11's item toolbar is `ArrayFieldItemButtonsTemplate` (move up / down, copy, remove) | native toolbar of outline buttons; an error list when an app turns `showErrorList` on |

Out of 3b: the choice widgets keep their 3a look (3c); `checkbox` uses the same `Switch` primitive until 3c gives it a checkbox.

## 3b results (2026-12-08)

| Check | Result |
|---|---|
| Conformance cases, web / native | 16/16 / 32/32 |
| Native tests | 50: conformance 32, labels 2, widgets 12 (keyboards, label links, toolbar, error list, switch), colours 4 |
| Colour tests (placeholder, switch track; light and dark, from the tokens) | fail on the 3a theme, pass now |
| Android phone (Android 13), packed tarballs | placeholders and the off switch readable in dark; light and dark switch at runtime; labels passed in on every button and the error list; move down keeps values; email keyboard |
| Found on the way | jest-expo never read the package's `babel.config.cjs` (it looks for `babel.config.js`); RJSF's reorder handler blurs `event.currentTarget`, so the stand-in event has one |
| Not checked | the tablet, iOS |

## 3c approach (2026-12-09)

| Question | Choice |
|---|---|
| `select` | `@rn-primitives/select` in a Portal: the list opens above the form. The app mounts `<PortalHost />` once at its root (documented in the README). Several values render as a checkbox list (a multi-select list needs a sheet the primitive does not give) |
| Optional `select` | a "Clear" item in the list; a required one has none |
| `radio`, `checkboxes`, `checkbox` | whole-row pressables on `@rn-primitives/radio-group` and `/checkbox`; the label is part of the press target |
| `date`, `date-time` | the optional `@react-native-community/datetimepicker` (pinned 8.4.4 in the workspace, the Expo SDK 54 version). iOS: the spinner inline with Done. Android: the dialog; `date-time` asks for the day, then the time. Without the picker: a text input with the same stored string, checked by the format |
| Stored strings | `date` = local calendar day `YYYY-MM-DD` (parsed at local midnight, so no UTC shift); `date-time` = `Date#toISOString()`, as the web widget stores it |
| `phone` | `phone-pad` (no space key), digits with a leading `+`; the same `+905321234567` form the web phone input stores for a US default country. No country picker (out of scope) |
| `ui:layoutGrid` | `ui:row` / `ui:col` with spans `xs` … `xl` out of 12, chosen by the window width (`useWindowDimensions`) |
| Conformance | 4 new cases (checkbox and switch; radio and checkboxes; select one and many; phone); two new step kinds, `toggle` and `choose`. The web runner waits 20 s per case (the phone case types into the input) |

Open after 3c, recorded in the results below: the web phone widget loses the country digits when the typed text has spaces
(seen under `userEvent`, not checked in a browser); date entry is not a conformance case (the web date field is a
segmented react-aria control that `userEvent` cannot type into), so the date behaviour is covered by the native unit
tests and by the round-trip case.

## 3c results (2026-12-09)

| Check | Result |
|---|---|
| Frozen install, lint (0 errors, 21 warnings in files outside 3c), type-check, build (tsup, declarations, dist check) | green |
| Tests: web / native | 116 suites, 1328 tests / 8 suites, 91 tests |
| Conformance cases, web / native | 20/20 / 40/40 (the 16 cases plus 4 new ones) |
| gitleaks | no leaks |
| Android phone (Android 13), packed tarballs, light and dark, default and passed-in labels | the choice widgets, switch, checkbox, date and date-time fields, phone and the layout grid render styled; labels passed in show in Turkish on every button and the submit |
| Date picker on the device | the Android dialog opens from "Start day" and stores the picked day; the optional clear control then shows |
| Found on the device and fixed | the picker was never bundled: esbuild rewrites a bundled ESM `require` into `__require`, which Metro cannot see, so the date fields fell back to text and Metro logged an unknown module. The build now keeps the literal `require` in the ESM dist, and `check-dist` fails on `__require` calls |
| Not checked | iOS (no Mac), the tablet, the phone field's country behaviour, the web phone-with-spaces question above |

## 3c-2 approach (2026-12-10)

Web reference: `src/custom/schema-form/fields/field.tsx` (cells), `fields/object.tsx` (rows),
`fields/table-array/array-field-template.tsx` and `array-field-item.tsx` (header and row), and #1144 (rows hold only
their cells). The native cards are `theme.tsx` `ArrayFieldTemplate` and `ArrayFieldItemTemplate`.

| Question | Choice |
|---|---|
| Layout | a table that scrolls sideways (the layout recommended and accepted): one header row, one row per item, one cell per property, each cell a borderless input with its own errors. A horizontal `ScrollView` holds the table; the array's title and description sit above it, as the cards do |
| Column width | fixed (one constant in `theme.tsx`), so the header and every row line up without measuring; the toolbar cell is wider, for the native item buttons |
| Header | the property titles in `ui:order`, `$ref` items resolved, hidden fields left out, the title from `ui:title`, then the schema `title`, then the key: the web's `tableColumns` rules. The add button is the header's last cell |
| Required marks | the web table header shows **no** required mark (its `TableHead` holds the title only), so the native header does not either. Flagged for a decision: adding one would change web and native together |
| Prop | `useTableForArrayFields` on `NativeSchemaFormProps`, put into `formContext` like the web. Not in `SchemaFormCoreProps`: the core does not render arrays, so **no core change and no `schema-form-core` release** |
| Where the switch lives | the four templates (`FieldTemplate`, `ObjectFieldTemplate`, `ArrayFieldTemplate`, `ArrayFieldItemTemplate`) read `formContext.useTableForArrayFields`, as the web's `FieldTemplate` does. So `NativeForm` alone behaves the same, and a caller's own template still wins |
| Text | no new user-facing strings: the add and toolbar buttons use the existing `translateString` keys; the header is the schema's text |
| Conformance | `ConformanceCase` gets an optional `formProps` (plain data, `useTableForArrayFields`); both runners pass it. New cases: table rows with text input, a toggle and a select in cells, submit data and cell errors; a table with a `ui:order` and a hidden column. Add and remove are not steps in the runner, so they are native tests (the web table's item buttons now carry RJSF's ids, so the first case asserts `canRemove` on both) |
| Tests | web suites unchanged; native: header titles and order, cell errors, add, remove, move, the horizontal scroll, the cards still rendering with the flag off |

Out of 3c-2: a sticky first column, column resizing, row selection, the "more" popover the web uses for three or more
buttons (the native toolbar keeps its outline buttons).

## 3c-2 results (2026-12-10)

| Check | Result |
|---|---|
| Frozen install, lint (0 errors; the 22 warnings are in files outside 3c-2), type-check, build (tsup, declarations, dist check) | green |
| Tests: web / native | 130 suites, 1545 tests / 9 suites, 108 tests (`table-arrays.test.tsx`: 11). A full web run under load timed out in one suite (`schema-form-table-errors`), which passes alone |
| Conformance cases, web / native | 23/23 / 46/46 (the 20 cases plus 3 table-mode ones, each run alone and through `NativeSchemaForm` on native) |
| gitleaks | no leaks |
| Android phone V3, packed tarballs, light and dark, default and passed-in labels | the order-lines table scrolls sideways; the header lists the titles; Add item adds a row and Remove takes it away; submitting with the short SKU shows "must NOT have fewer than 3 characters" in that cell only; the Turkish labels show on the add, move, copy and remove buttons and the submit |
| Found on the device and fixed | the item buttons wrapped to a second line in the fixed 280 toolbar column: the column is now a 340 minimum and the buttons stay on one line (longer translations widen it); the phone widget and dark mode kept a cell input's border or fill: the phone widget now shares the cell style (`table-cell.ts`), which also clears the dark fill |
| Found on the way | the worktree path is too long for the Android build (CMake's 250-character object path limit, then lld errors): the example was built from a short copy. The web table's row buttons had no ids, so `canRemove` could not be asserted on the web: they now carry RJSF's ids. `main` moved on while this was in progress (#1146 changed the web header rules: `ui:definitions`, `ui:globalOptions`, empty and deprecated fields); the native header follows the new rules, with tests |
| Not checked | iOS (no Mac), the tablet, required marks in the header (none on the web either; a decision for both) |

## 3d results (2026-12-10)

| Check | Result |
|---|---|
| `Publish ui-native` workflow | `ui-native-v*` tags, modelled on `publish-schema-form-core.yml`: tag must match `packages/ui-native/package.json`, frozen install, lint, type-check, test, build with the dist check, a pack check, publish through pnpm with the job's `GITHUB_TOKEN` (`packages: write`); run by hand it is a dry run. The tag check accepts `ui-native-v0.1.0` and rejects a wrong version or another package's tag |
| Pack check, run locally on the real tarball | passes: 24 files (only `dist`, README, CHANGELOG, LICENSE, `package.json`), exports point at `dist`, no `workspace:` specs, `@ayasofyazilim-clomerce/schema-form-core` packed as `^0.1.1`; the datetimepicker peer is optional |
| Tarball install (the example app's `npm run tarballs`, as in 3c and 3c-2) | both packed tarballs install with npm: `ui-native` 0.1.0 and `schema-form-core` 0.1.1; `@ayasofyazilim-clomerce/ui-native/schema-form` resolves to `dist/schema-form/index.js` (import) and `index.cjs` (require); the installed package holds only `dist`, README, CHANGELOG, LICENSE and `package.json` |
| Release order | the core's src is unchanged since `schema-form-core-v0.1.1`, so no core release comes first |
| Frozen install, lint (0 errors; 22 warnings in files outside 3d), type-check, build | green |
| Tests: web / native | 132 suites, 1559 tests / 9 suites, 108 tests. The first full web run was under heavy load from an unrelated process and timed out in 13 suites (76 timeouts, none in files 3d touches); the 13 suites pass when re-run alone (288 tests) |
| gitleaks | no leaks |
| Docs | `docs/components/schema-form-native.md`, linked from the root README and the package README; the 0.1.0 changelog |
| Device | no runtime change in 3d, so no new device run; the Android phone check from 3c-2 stands (the user chose the phone check as enough for 0.1.0) |
| Not checked | iOS (no Mac), the tablet since 3b |

## Verification (every PR)

- The checks in `AGENTS.md`; the conformance suite on both runners; web results unchanged.
- On a device (Android phone and tablet; iOS when a Mac or an EAS build is available): the example app renders the
  conformance fixture styled, light and dark, with default English labels and with labels passed in.
- Packed tarballs: no `src/`, no `workspace:`, `dist` imports `nativewind/jsx-runtime`.

## Risks

- **NativeWind styling from `node_modules`** (N2): proved first, in 3a, from the packed tarball; the fallback is
  `StyleSheet` (N2 c).
- **React Native tooling in the web library's CI** (`jest-expo`, Babel): slower installs and tests; the native suite
  runs in its own Jest project so the web Jest config does not change.
- **Two Reacts** through the workspace link: injected dependency, plus a test that renders a hook.
- **iOS** is not verified (no Mac); Android only until an EAS build or a Mac is available.
- **RJSF 7** later needs both registries ported together (parent plan).

## Out of scope

Document Extraction's builder and the portable-uiSchema validator (step 4), a country-picker phone input, file and
signature widgets, iOS-specific work beyond running the same tests.
