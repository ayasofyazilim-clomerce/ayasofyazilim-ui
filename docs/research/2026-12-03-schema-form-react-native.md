# SchemaForm on React Native (research, 2026-12-03)

Question: can the forms SchemaForm renders on the web also render in the org's React Native apps, from the **same**
JSON Schema and uiSchema? The driver is Document Extraction: users will build their own forms (JSON Schema + uiSchema)
on the web, and a mobile app on the org's standard stack will have to render those same documents.

## The mobile stack (reference: unirefund-mobile, read on 2026-12-03)

| | Version / choice |
|---|---|
| Runtime | Expo SDK 54, React Native 0.81.5 (new architecture), React 19.1.0, Hermes (Expo's default; no other engine configured), React Compiler on |
| Styling | NativeWind 4 on **Tailwind 3** (`tailwind.config.js`, `src/global.css`) |
| Components | React Native Reusables (shadcn "new-york" port on `@rn-primitives`): `input`, `textarea`, `select`, `checkbox`, `switch`, `radio-group`, `label`, `popover`, `dialog`, `tabs`, … plus app-level `PhoneInput`, `CountryInput`, `SelectionModal`, `BottomSheet` |
| Already installed | `react-dom` 19.1.0 and `react-native-webview` 13.15 (the prerequisites of Expo DOM components) |
| Forms today | Hand-built with `TextInput` (30 files); where a schema rule matters it is copied into the code by hand |
| API schemas | The same generated `schemas.gen.ts` (16 services) as the web app |

This library (`@ayasofyazilim-clomerce/ui`) is web-only: shadcn on Radix, Tailwind **4** CSS, react-aria date pickers,
HTML tables for array fields. No Next.js import is involved in SchemaForm.

## Can RJSF's engine run without a DOM?

RJSF has no React Native theme and does not document React Native support. Its extension points are the ones a native
theme needs: `withTheme(theme)` builds a `Form` from your own widgets, fields and templates, and `tagName` takes a
component for the outer element
([form-props](https://github.com/rjsf-team/react-jsonschema-form/blob/main/packages/docs/docs/api-reference/form-props.md),
[custom-themes](https://github.com/rjsf-team/react-jsonschema-form/blob/main/packages/docs/docs/advanced-customization/custom-themes.md)).

Reading `@rjsf/core` 6.11.1 (`lib/`), the engine renders through templates and widgets; the DOM appears only here:

| Where | DOM use | On React Native |
|---|---|---|
| `Form.js` render | `FormTag = _internalFormWrapper \|\| tagName \|\| 'form'`, with HTML form attributes | pass a `View`-based wrapper that ignores them |
| `Form.js` `submit()` (ref) | `new CustomEvent('submit')`, `dispatchEvent`, `requestSubmit()` | unusable; the native submit button must call the form's submit handler (it calls `event.preventDefault()`, so it needs a stand-in event) |
| `Form.js` `focusOnError` | `formElement.elements[id]`, `querySelector`, `.focus()` | off by default; keep it off or reimplement with refs |
| `ObjectField.js:235` | `div` / `p` / `pre` for a schema configuration error | only on a broken schema |
| `SchemaExamples.js` | `datalist` / `option` | used by core's own `BaseInputTemplate`; a theme replaces it |
| Markdown (`markdown-to-jsx`) | HTML | only with `enableMarkdownInDescription` / `enableMarkdownInHelp` |

Every **default** widget and template in `@rjsf/core` renders HTML, so a native theme must replace every widget and
template a form can reach (the 20 core widgets: `AltDate`, `AltDateTime`, `Checkbox`, `Checkboxes`, `Color`, `Date`,
`DateTime`, `Email`, `File`, `Hidden`, `Password`, `Radio`, `Range`, `Rating`, `Select`, `Text`, `Textarea`, `Time`,
`URL`, `UpDown`; and the template list in `TemplatesType`), or restrict what a uiSchema may name.

Not verified: that `@rjsf/core` and `@rjsf/utils` bundle and run under Metro / Hermes (they are ESM + CJS JavaScript
with `markdown-to-jsx` as a dependency; nothing seen requires Node or the DOM at import time).

## Validation on Hermes

`@rjsf/validator-ajv8` uses ajv, which compiles every schema to JavaScript and evaluates it with `new Function`
(`ajv/dist/compile/index.js:89`). User-authored schemas exist only at runtime, so build-time precompilation
(`compileSchemaValidatorsCode`, `createPrecompiledValidator`) does not cover them. Whether Hermes runs ajv's generated
code is **not verified**. If it does not, the options are a validator that interprets schemas without generating code,
wrapped in RJSF's `ValidatorType`, or validators compiled on the server when a form is saved (which still needs the
code to be loaded on the device).

## Layout

User-authored uiSchemas must mean the same thing on both platforms. Tailwind class strings in `ui:classNames`
(`grid grid-cols-2`) are web-only (React Native has no CSS grid; NativeWind 4 is Tailwind 3). RJSF 6 has a portable
layout: `ui:layoutGrid` rendered by `LayoutGridField` through a `GridTemplate`.

## The WebView route

Expo DOM components (`'use dom'`) render a web React component in a WebView inside a native screen
([docs](https://docs.expo.dev/guides/dom-components/)). Limits: no `children`, function props must be async and
top-level, no native views inside. This would run the web SchemaForm unchanged, but this library's CSS needs Tailwind 4
while NativeWind uses Tailwind 3, so the CSS would have to be compiled separately, and the result looks and behaves like
a web page inside a native app.

## Spike results (step 0, 2026-12-03)

A throwaway Expo app (not in any repository): Expo SDK 54, React Native 0.81.5 (new architecture), React 19.1.0,
`@rjsf/core` / `@rjsf/utils` / `@rjsf/validator-ajv8` 6.11.1, built as an Android development build (`expo run:android`)
and run on a phone (Android 13, arm64) and a tablet (Android 14, arm64); both gave the same results. The theme replaced every template and all 20 default widget names with plain
React Native components, and the outer element through `withTheme({ _internalFormWrapper })` (`tagName` is a `Form`
prop, not a theme prop). The fixture: required fields, `minLength`, `format: email`, an enum, `pattern`, an `if`/`then`
rule, a nested object, an array of objects with `minimum`, a boolean. The same scenarios ran against the same engine in
Node (jsdom, RJSF's default web theme) as the reference.

| Question | Result on the device |
|---|---|
| Does the engine run on Hermes without a DOM? | **Yes.** The form rendered natively (labels, field errors, the `if`/`then` rule making a field required, the nested object, the array with its remove button); no HTML, no warnings in the log |
| Hermes? `new Function`? | `HermesInternal` present; `new Function` works |
| ajv8 on Hermes | **Works** as shipped: `validateFormData` gives the same errors as in Node |
| Submit without a `<form>` | **Works:** the native submit button calls `formRef.current.onSubmit(event)` with a stand-in event (`preventDefault`, `persist`, `target === currentTarget`) |
| Valid data → `onSubmit` | identical to the Node reference |
| `ref.setFieldValue` then submit | identical to the Node reference |
| Invalid data → `onError` | identical: the same 7 errors (`required`, `pattern`, `format`, `minimum`, `minLength`, the `if` rule and its `required`) |
| Real typing (`adb shell input text`) | every keystroke reaches `onChange` and the form state; one intermediate value was reported twice (keyboard composition), harmless |

D4 is therefore settled for now: **`@rjsf/validator-ajv8` as on the web**; no interpreting validator is needed.

What the spike did **not** cover: iOS (no Mac here; same Hermes engine), React Native Reusables and NativeWind styling
(plain components on purpose), a date picker, release builds, and performance on large forms.

## Sources

- `@rjsf/core` 6.11.1 `lib/components/Form.js` (lines 1189–1222, 1287–1301), `lib/components/fields/ObjectField.js:235`,
  `lib/components/SchemaExamples.js`; `@rjsf/core` `lib/components/fields/LayoutGridField.js` (`ui:layoutGrid`).
- `ajv` 8 `dist/compile/index.js:89`; `@rjsf/validator-ajv8` 6.11.1 `lib/compileSchemaValidatorsCode.d.ts`.
- unirefund-mobile's dependency list, app config and shadcn `components.json` (private repository, `main`, 2026-12-03).
- Expo docs: DOM components, Tailwind (via Context7, `/websites/expo_dev`).
