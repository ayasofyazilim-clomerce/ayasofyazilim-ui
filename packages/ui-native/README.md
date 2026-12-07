# @ayasofyazilim-clomerce/ui-native

React Native components for the org's Expo stack (Expo SDK 54, React Native 0.81, NativeWind 4, React Native Reusables
tokens). First component: **SchemaForm**, on the same core as the web SchemaForm in
[`@ayasofyazilim-clomerce/ui`](../../README.md), so one form spec (JSON Schema + uiSchema) behaves the same on the web
and on a device.

> 0.x, in progress. The theme covers every RJSF template and widget name; the React Native Reusables look for the
> choice and date widgets, the date picker and `ui:layoutGrid` styling come next. Plan:
> [docs/plans/2026-12-07-schema-form-native-package.md](../../docs/plans/2026-12-07-schema-form-native-package.md).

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

**Text.** Every button and label goes through RJSF's `translateString` (`Add Item`, `Remove`, `Move up`, `%1 Key`, …);
pass your own with the `translateString` prop. RJSF reads it when the form mounts: to switch language on a mounted form,
give it a new `key`. The submit text is `ui:submitButtonOptions.submitText` (RJSF's default: "Submit").

## Install

Published to GitHub Packages, which needs a token with `read:packages` even for public packages (see
[schema-form-core](../schema-form-core/README.md#install)).

Peers: `react` 19.1 or later, `react-native` 0.81 or later, `nativewind` 4.

**Styling.** The components use NativeWind classes with the shadcn / React Native Reusables token names
(`bg-background`, `border-input`, `text-foreground`, `text-muted-foreground`, `bg-primary`, `text-destructive`, …), so
they take your app's theme, light and dark. Add the package to your `tailwind.config.js` `content`:

```js
content: [
  "./src/**/*.{ts,tsx}",
  "./node_modules/@ayasofyazilim-clomerce/ui-native/dist/**/*.{js,cjs}",
],
```

Known gap: `placeholderClassName` does not colour the placeholder yet, so placeholders keep the platform's default
colour (hard to read in dark mode).

## Develop

- `pnpm test` (this folder): the shared conformance cases (`packages/schema-form-core/conformance`) under `jest-expo`,
  through the theme alone and through `NativeSchemaForm`, plus the label tests. The root `pnpm test` runs them too.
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
