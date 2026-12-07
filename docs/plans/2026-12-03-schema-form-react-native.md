# Plan: one form spec, rendered on web and React Native (2026-12-03)

Research: [docs/research/2026-12-03-schema-form-react-native.md](../research/2026-12-03-schema-form-react-native.md)

Status: **approved 2026-12-03** with the recommended decisions D1–D4 (below), D1 revised on 2026-12-07. Done: step 0 (the spike, Android), step 1 (the conformance suite, #1129), step 2 (the core, #1130 and #1131, published as `@ayasofyazilim-clomerce/schema-form-core` 0.1.0). Step 3 is planned in [2026-12-07-schema-form-native-package.md](2026-12-07-schema-form-native-package.md); step 4 is not started.

| # | Decided |
|---|---|
| D1 | The native registry is a new published package, `@ayasofyazilim-clomerce/ui-native`, kept **in this repository** as a third workspace package (revised 2026-12-07, for the same reason as D2) |
| D2 | The shared core is a small package, `@ayasofyazilim-clomerce/schema-form-core`, kept **in this repository** (`packages/schema-form-core`, revised 2026-12-03): GitHub Packages needs a token even to install a public package, so a separate repository would have made this library's own install and CI need one |
| D3 | The portable uiSchema subset is the table below (first version) |
| D4 | `@rjsf/validator-ajv8`, as on the web: the spike (step 0, done on Android) ran ajv on Hermes with results identical to Node. See the research note's "Spike results" |

## Goal

A form defined once as JSON Schema + uiSchema (for example by a user in Document Extraction) renders and behaves the
same on the web (SchemaForm) and in a React Native app on the org's stack (Expo, React Native Reusables, NativeWind):
the same fields, the same validation errors, the same submitted data.

Not a goal: pixel-identical rendering, or supporting every web-only uiSchema construct on mobile.

## Architecture

```
          form spec: JSON Schema + portable uiSchema + formData
                                   │
     ┌─────────────────────────────┴──────────────────────────────┐
     │ schema-form core (JavaScript only, no DOM, no React Native) │
     │ RJSF engine + validator; SchemaForm behaviour: formData as │
     │ a seed, empty-value error filter, requiredBooleanDefault,  │
     │ stripSchemaKeys, filter, fieldDependencies,                │
     │ runtimeDependencyConfig, submit-data cleaning               │
     └───────────────┬─────────────────────────────┬──────────────┘
                     │                             │
      web registry (exists)              native registry (new)
      @ayasofyazilim-clomerce/ui         React Native Reusables + NativeWind
      shadcn, Radix, Tailwind 4          widgets, templates, submit, errors
                     │                             │
                     └──── one conformance suite ──┘
                     (same fixtures, jsdom and @testing-library/react-native)
```

## Decisions (options considered)

| # | Question | Options | Recommendation |
|---|---|---|---|
| D1 | Where does the native registry live? | (a) a new published package, e.g. `@ayasofyazilim-clomerce/ui-native`, in its own repo; (b) copied into each app, shadcn-style; (c) inside this repo | **(a)**: one implementation for every app, versioned like this one. (c) would make React Native a dependency concern of a web library. **Revised to (c) on 2026-12-07**: a separate repository would need a GitHub Packages token to install the core; React Native stays a dev dependency of the native package only |
| D2 | Where does the shared core live? | (a) a small package, e.g. `@ayasofyazilim-clomerce/schema-form-core` (deps: `@rjsf/core`, `@rjsf/utils`, a validator, `lodash`); (b) a subpath of this package | **(a)**: a mobile app installing this package would also install Radix, pdf.js and the rest of its dependencies. (b) is cheaper to start and can move to (a) later |
| D3 | Which uiSchema is "portable"? | the subset below, enforced by the form builder | **the subset below**; everything else is web-only and documented as such |
| D4 | Validator on Hermes | ajv8 as on the web; an interpreting validator behind RJSF's `ValidatorType`; server-compiled validators | **decide after the spike**, which tests ajv on Hermes first |

## Portable uiSchema (first version)

| Key | Portable | Notes |
|---|---|---|
| `ui:widget` | these names only: `text`, `textarea`, `password`, `email`, `url`, `updown`, `select`, `radio`, `checkbox`, `checkboxes`, `switch`, `date`, `date-time`, `phone`, `hidden` | each needs a web and a native implementation; `file`, `color`, `range`, `rating`, `alt-date` later or never |
| `ui:title`, `ui:description`, `ui:help`, `ui:placeholder` | yes | plain text, no markdown |
| `ui:order` (with `"*"`), `ui:label`, `ui:disabled`, `ui:readonly`, `ui:autofocus`, `ui:emptyValue`, `ui:enumNames`, `ui:enumOrder`, `ui:enumDisabled`, `ui:hideError` | yes | |
| `ui:submitButtonOptions` (`submitText`, `norender`) | yes | `props.className` is web-only |
| `ui:addable`, `ui:removable`, `ui:orderable`, `ui:copyable` | yes | |
| `ui:layoutGrid` | yes | the portable layout (RJSF `LayoutGridField` + a native `GridTemplate`) |
| `ui:classNames`, `ui:style` | **web-only** | Tailwind 4 classes and CSS have no reliable native meaning |
| function-valued `items`, custom `ui:field` names, factory widgets (`CustomComboboxWidget`, …) | **no** | not serialisable; a builder cannot produce them |
| `enableMarkdownInDescription`, `enableMarkdownInHelp` | **no** | markdown renders HTML |

## Steps

### Step 0: spike (throwaway; answers D4 and "does the engine run")

In a scratch Expo app on the reference stack (Expo 54, React Native 0.81, React Native Reusables, NativeWind 4):

1. Render `withTheme` from `@rjsf/core` with a `View` wrapper (`tagName`), native `FieldTemplate`, `ObjectFieldTemplate`,
   `ArrayFieldTemplate`, `BaseInputTemplate`, `FieldErrorTemplate`, `SubmitButton`, and the `text`, `select`, `checkbox`,
   `switch`, `date` widgets.
2. Submit without a `<form>`: the native submit button calls the form's submit handler with a stand-in event.
3. Validate with `@rjsf/validator-ajv8` on Hermes (iOS and Android builds, not only Expo Go).

Done when: a schema with required fields, an enum, a nested object and an array of objects renders, shows field errors,
and submits the same `formData` the web SchemaForm submits for the same input; or a written answer saying which part
failed and why.

### Step 1: the conformance suite (this repo)

Fixtures in a shared folder: `{ schema, uiSchema, formData, actions, expected: { submitted | errors } }`, covering the
portable subset (one fixture per row of the table above at least). A runner for the web SchemaForm in Jest (jsdom). This
is the definition of "behaves the same" for every later step, and it protects the web side on its own.

### Step 2: the shared core (D2)

Move SchemaForm's behaviour out of `src/custom/schema-form/index.tsx` into a headless function or hook that returns the
props for RJSF's `Form` (the liveFormData seed logic, the transformErrors filter, the default `requiredBooleanDefault`,
`stripSchemaKeys`, `filter`, both dependency configs, the submit-data cleaning), with no DOM or React Native import. The
web SchemaForm becomes "core + web registry". No behaviour change: the existing tests, the conformance suite and the
Unirefund smoke comparison (322 schemas, DOM-id inventory) must stay identical.

### Step 3: the native registry (D1)

The widgets and templates for the portable subset on React Native Reusables, the native submit path, field errors,
keyboard handling (`react-native-keyboard-controller` is already on the reference stack), and the conformance suite run
with `@testing-library/react-native` under `jest-expo`. Text comes in as props with English defaults, as on the web.

| Portable widget | Web (this library) | Native (React Native Reusables / app components) |
|---|---|---|
| `text`, `email`, `url`, `password`, `updown` | `BaseInputTemplate` / own widgets | `input` (+ `keyboardType`, `secureTextEntry`) |
| `textarea` | shadcn `TextareaWidget` | `textarea` |
| `select` | `SelectWidget` (Radix / Selectable) | `select` / `select-field`; multi via `SelectionModal`-style list |
| `radio` | shadcn `RadioWidget` | `radio-group` |
| `checkbox`, `switch`, `checkboxes` | own / shadcn | `checkbox`, `switch` |
| `date`, `date-time` | react-aria `DatePicker` | a native date picker (to choose in the spike) |
| `phone` | `PhoneInput` | the app's `PhoneInput` pattern |

### Step 4: product integration

Document Extraction's form builder emits only the portable subset (validated on save against a JSON Schema of the
portable uiSchema), and the mobile app renders saved forms with the native registry.

## Risks

- **ajv on Hermes** (D4). Mitigation: the spike tests it first; an interpreting validator is the fallback.
- **RJSF assumes a DOM somewhere not yet seen** (only six places found by reading the source). Mitigation: the spike.
- **Two registries drift.** Mitigation: the conformance suite runs on both in CI; a widget is "portable" only when both
  pass.
- **RJSF 7** (beta) rewrites `Form` as a function component and drops the theme CSS; a native theme written against 6.x
  will need porting. Mitigation: keep the native registry thin; plan the 7.0 move for both registries together.

## Fallback

If the spike fails: Expo DOM components (`'use dom'`) running the web SchemaForm in a WebView, with this library's CSS
compiled separately (Tailwind 4) from the app's NativeWind (Tailwind 3). Same behaviour by construction, at the cost of a
non-native look and feel.

## Out of scope

The Document Extraction form builder itself, offline storage of drafts, file and signature widgets (later steps, once the
portable core exists), and RJSF 7.
