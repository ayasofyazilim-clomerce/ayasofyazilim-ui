# @ayasofyazilim-clomerce/ui-native

React Native components for the org's Expo stack (Expo SDK 54, React Native 0.81, NativeWind 4, React Native Reusables
tokens). First component: **SchemaForm**, on the same core as the web SchemaForm in
[`@ayasofyazilim-clomerce/ui`](../../README.md), so one form spec (JSON Schema + uiSchema) behaves the same on the web
and on a device.

> 0.x. The theme covers every RJSF template and widget name, all on React Native Reusables' components (the templates,
> the text-like widgets, the choice widgets, the date and date-time widgets, `ui:layoutGrid` and table-mode arrays).
> Docs: [SchemaForm for React Native](../../docs/components/schema-form-native.md) (install, the portable uiSchema subset,
> what is web-only). Plan: [docs/plans/2026-12-07-schema-form-native-package.md](../../docs/plans/2026-12-07-schema-form-native-package.md).

## Use

```tsx
import { NativeSchemaForm } from "@ayasofyazilim-clomerce/ui-native/schema-form";

<NativeSchemaForm
  schema={schema}
  uiSchema={uiSchema}
  formData={seed}
  onSubmit={({ formData }) => save(formData)}
/>;
```

`NativeSchemaForm` takes the core's props (`SchemaFormCoreProps`: RJSF's Form props plus `filter`,
`stripSchemaKeys`, `fieldDependencies`, `runtimeDependencyConfig`, …) and `widgets`, `templates` and `fields` to
replace any part of the theme. There is no `<form>`: the theme's submit button submits; to submit from your own button,
pass `formRef` and call `formRef.current.onSubmit(standInSubmitEvent())`.

**Arrays as a table.** `useTableForArrayFields` (off by default, the web SchemaForm's prop) draws an array of objects
as a table: a header row of property titles (in `ui:order`, hidden fields left out, headings from `ui:title`, then the
schema `title`, then the key), a row per item, a borderless cell per property that shows its own errors, and the add,
move, copy and remove buttons as the last cells. The table scrolls sideways when it is wider than the screen. A
`templates` entry of your own still wins.

**Text.** Every button and label goes through RJSF's `translateString` (`Add Item`, `Remove`, `Move up`, `Copy`,
`Errors`, `%1 Key`, …);
pass your own with the `translateString` prop. RJSF reads it when the form mounts: to switch language on a mounted form,
give it a new `key`. The submit text is `ui:submitButtonOptions.submitText` (RJSF's default: "Submit").

## Install

**Not yet published.** Version 0.1.0 is ready in this repository but not in GitHub Packages yet; until it is, install
the packed tarball as [`example/`](example) does. Once published, it comes from GitHub Packages, which needs a token
with `read:packages` even for public packages (see [schema-form-core](../schema-form-core/README.md#install)).

Peers: `react` 19.1 or later, `react-native` 0.81 or later, `nativewind` 4, and `@rn-primitives/label`, `checkbox`,
`portal`, `radio-group`, `select` and `switch` 1.5 (an app with React Native Reusables has them; otherwise
`npx expo install @rn-primitives/label @rn-primitives/checkbox @rn-primitives/portal @rn-primitives/radio-group @rn-primitives/select @rn-primitives/switch`).

Optional: `@react-native-community/datetimepicker` (`npx expo install @react-native-community/datetimepicker`, bundled
with Expo SDK 54). Without it, `date` and `date-time` are text inputs that take the same stored strings (`YYYY-MM-DD`,
or an ISO date-time). Expo's Metro config allows the optional `require` the widget uses; a bare Metro setup must too.

**Portal.** The select's list opens in a portal: mount `<PortalHost />` once, at the root of the app (or next to the
form's screen, as the last child of the screen's root view):

```tsx
import { PortalHost } from "@rn-primitives/portal";
// in the root layout, after the screens
<PortalHost />;
```

**Styling.** The components are React Native Reusables' ("new-york"), so they use its token names: `background`,
`foreground`, `muted-foreground`, `border`, `input`, `accent`, `primary` / `primary-foreground`, `destructive`, and
`radius`. They take your app's theme, light and dark (`darkMode: "class"`, as in a Reusables app). Add the package to
your `tailwind.config.js` `content`:

```js
content: [
  "./src/**/*.{ts,tsx}",
  "./node_modules/@ayasofyazilim-clomerce/ui-native/dist/**/*.{js,cjs}",
],
```

**Keyboard.** The form is a plain `View` with no scroll view or keyboard handling of its own: put it in your screen's
`ScrollView` or react-native-keyboard-controller's `KeyboardAwareScrollView`. Each text-like widget opens the matching
keyboard (`email`, `url`, `password`, `updown`, `phone`, `textarea`); `ui:autocomplete` sets `autoComplete`.

## Develop

- `pnpm test` (this folder): the shared conformance cases (`packages/schema-form-core/conformance`) under `jest-expo`,
  through the theme alone and through `NativeSchemaForm`, the label and widget tests, and colour tests that compile
  the package's classes with Tailwind and Reusables' tokens and read the resolved colours, light and dark. The root
  `pnpm test` runs them too.
- `pnpm build`: tsup (ESM + CJS, JSX through `nativewind/jsx-runtime`), tsc declarations, and a dist check that fails if
  the build loses NativeWind's runtime or imports anything undeclared.
- [`example/`](example): an Expo app that installs the **packed** tarballs, as an app would, for checks Jest cannot do
  (styles, light and dark, keyboard). Not part of the pnpm workspace:

  ```bash
  pnpm build                                  # repository root
  cd packages/ui-native/example
  npm run tarballs                            # npm install + the packed core and ui-native
  npx expo run:android                        # a development build on a connected device
  ```
