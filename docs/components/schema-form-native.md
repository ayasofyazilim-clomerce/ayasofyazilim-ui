# SchemaForm for React Native

`NativeSchemaForm` from `@ayasofyazilim-clomerce/ui-native/schema-form` renders the same form spec as the web
[SchemaForm](schema-form.md) (JSON Schema, uiSchema, `formData`) on a device. Both sit on
`@ayasofyazilim-clomerce/schema-form-core`, so validation, the submitted data and the dependency rules are the same; only
the widgets differ. The components are React Native Reusables' ("new-york") on `@rn-primitives/*`, adapted and credited in the package's
`LICENSE`, styled with NativeWind and the shadcn token names, so an app's theme applies. Package: [`packages/ui-native`](../../packages/ui-native/README.md).
Release notes: [CHANGELOG](../../packages/ui-native/CHANGELOG.md).

## When to use

- A form that a web SchemaForm also renders, from the same JSON Schema and uiSchema, on an Expo app of the org's stack
  (Expo SDK 54, React Native 0.81, NativeWind 4).
- Not for a few hand-built screens: use the React Native components directly.
- Only the **portable uiSchema subset** below is promised to behave the same on both platforms. Anything else is web-only.

## Install

**Not yet published.** Version 0.1.0 is ready in the repository but not in GitHub Packages yet; until it is, install the
packed tarball as the package's [`example/`](../../packages/ui-native/example) app does. Once published, it comes from
GitHub Packages. The `@ayasofyazilim-clomerce` scope needs a token with `read:packages`, even to install a public
package. Put the scope line in the app's `.npmrc` and keep the token in an environment variable:

```ini
# .npmrc
@ayasofyazilim-clomerce:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${GITHUB_TOKEN}
```

```bash
npm install @ayasofyazilim-clomerce/ui-native
```

Dependencies (installed with the package): `@ayasofyazilim-clomerce/schema-form-core`, `@rjsf/core` and `@rjsf/utils`
6.11.1, `clsx`, `tailwind-merge`, `class-variance-authority`.

**Required peers.** An Expo SDK 54 app has `react` (^19.1.0) and `react-native` (>=0.81.0) already. The rest:

| Peer | Range | Notes |
|---|---|---|
| `nativewind` | ^4.1.0 | with Tailwind CSS 3 (^3.4.17, as the example app uses) |
| `@rn-primitives/label`, `checkbox`, `portal`, `radio-group`, `select`, `switch` | ^1.5.0 | `npx expo install @rn-primitives/label @rn-primitives/checkbox @rn-primitives/portal @rn-primitives/radio-group @rn-primitives/select @rn-primitives/switch` |

**Optional peer:** `@react-native-community/datetimepicker` (>=8.4.0; `npx expo install @react-native-community/datetimepicker`,
bundled with Expo SDK 54). Without it, `date` and `date-time` are text inputs that take the same stored strings: `YYYY-MM-DD`
for `date`, an ISO date-time for `date-time`. The form's format validation reports a wrong one. Expo's Metro config
resolves the optional module; a bare Metro setup must allow the optional `require` too.

## App setup

**Styling.** Add the package's built files to the Tailwind `content` list, next to the app's own files:

```js
// tailwind.config.js
content: [
  "./src/**/*.{ts,tsx}",
  "./node_modules/@ayasofyazilim-clomerce/ui-native/dist/**/*.{js,cjs}",
],
```

The app's usual NativeWind setup applies (Babel with `jsxImportSource: "nativewind"`, the NativeWind Metro config). The
package's own [example app](../../packages/ui-native/example) is a working reference for `babel.config.js`,
`metro.config.js` and `tailwind.config.js`. Light and dark come from the app's tokens (`darkMode: "class"`, the
variables React Native Reusables defines: `background`, `foreground`, `muted-foreground`, `border`, `input`, `accent`,
`primary`, `destructive`, `radius`).

**Portal.** The `select`'s list opens in a portal above the form. Mount `PortalHost` once, at the root of the app, after
the screens:

```tsx
import { PortalHost } from "@rn-primitives/portal";

// in the root layout, after the screens
<PortalHost />;
```

## Minimal example

```tsx
import { NativeSchemaForm } from "@ayasofyazilim-clomerce/ui-native/schema-form";

const schema = {
  type: "object",
  required: ["name", "email"],
  properties: {
    name: { type: "string", title: "Name", minLength: 2 },
    email: { type: "string", title: "Email", format: "email" },
    plan: { type: "string", title: "Plan", enum: ["free", "pro", "team"] },
  },
} as const;

const uiSchema = {
  name: { "ui:placeholder": "Jane Doe" },
  email: { "ui:placeholder": "jane@example.com" },
  plan: { "ui:enumNames": ["Free", "Pro", "Team"] },
};

<NativeSchemaForm
  schema={schema}
  uiSchema={uiSchema}
  formData={seed}
  onSubmit={({ formData }) => save(formData)}
/>;
```

Put the form in a `ScrollView` (or the keyboard-aware scroll view of react-native-keyboard-controller): the form is a plain
`View` with no scrolling or keyboard handling of its own.

**Submit.** There is no `<form>`. The theme's submit button submits. `ui:submitButtonOptions` sets its text
(`submitText`, RJSF's default is "Submit") or hides it (`norender`). To submit from the app's own button, pass a `formRef`
and call `formRef.current.onSubmit(standInSubmitEvent())`, with `standInSubmitEvent` exported from the same module. Pass
`onError` to handle invalid data; without it RJSF logs "Form validation failed".

**Labels passed in.** Every button and label text goes through RJSF's `translateString`. Pass your own strings with the
`translateString` prop, keyed by `TranslatableString` (from `@rjsf/utils`, 6.11.1, the version the package uses); other
keys fall back to English:

```tsx
import { TranslatableString, englishStringTranslator } from "@rjsf/utils";

const own: Partial<Record<TranslatableString, string>> = {
  [TranslatableString.AddItemButton]: "Kişi ekle",
  [TranslatableString.RemoveButton]: "Kaldır",
  [TranslatableString.CopyButton]: "Kopyala",
};

<NativeSchemaForm
  translateString={(text, params) => own[text] ?? englishStringTranslator(text, params)}
  uiSchema={{ ...uiSchema, "ui:submitButtonOptions": { submitText: "Gönder" } }}
  // ...
/>;
```

RJSF reads `translateString` when the form mounts. To switch language on a mounted form, give the form a new `key`.

**Errors.** `showErrorList="top"` shows a native list of the form's errors above the form (RJSF's `showErrorList`). Each
field shows its own errors below it.

## Arrays: cards or a table

An array of objects is drawn as **cards** by default. `useTableForArrayFields` (the web SchemaForm's prop of the same
name) draws it as a **table** instead: a header row of property titles (in `ui:order`, hidden fields left out, the title
from `ui:title`, then the schema `title`, then the key), one row per item, a borderless cell per property that shows its
own errors, and the add, move, copy and remove buttons as the last cells. The table scrolls sideways when it is wider than
the screen. A `templates` entry of your own still wins.

```tsx
<NativeSchemaForm useTableForArrayFields schema={schema} uiSchema={uiSchema} />
```

Not in the table mode yet: a sticky first column, column resizing, row selection, and the "more" popover the web table uses
for three or more buttons (the native item buttons stay outlined). The table header shows no required marks, as on the web.

## The portable uiSchema subset

A form spec is portable when it only uses the keys below. Both SchemaForms render them the same way for the same data
(the conformance cases in `packages/schema-form-core/conformance` run the same fixtures on both platforms).

| uiSchema key | Portable | Notes |
|---|---|---|
| `ui:widget` | the widget names in the next table | any other name is web-only |
| `ui:title`, `ui:description`, `ui:help`, `ui:placeholder` | yes | plain text, no markdown |
| `ui:order` (with `"*"`), `ui:label`, `ui:disabled`, `ui:readonly`, `ui:autofocus`, `ui:emptyValue`, `ui:enumNames`, `ui:enumOrder`, `ui:enumDisabled`, `ui:hideError` | yes | RJSF's behaviour, shared through the core |
| `ui:submitButtonOptions` (`submitText`, `norender`) | yes | `props.className` is web-only |
| `ui:addable`, `ui:removable`, `ui:orderable`, `ui:copyable` | yes | array item buttons: move up, move down, copy, remove |
| `ui:layoutGrid` | yes | with `"ui:field": "LayoutGridField"`; see below |
| `ui:options.labels.done` | yes | the text of the iOS date picker's Done button |
| `ui:classNames`, `ui:style` | **web-only** | Tailwind classes and CSS have no native meaning |
| `enableMarkdownInDescription`, `enableMarkdownInHelp` | **web-only** | markdown renders HTML |
| function-valued `items`, custom `ui:field` names, factory widgets (for example an async combobox) | **web-only** | not serialisable; a form builder cannot produce them |

### Widgets

| `ui:widget` | Native | Notes |
|---|---|---|
| `text` (the default for strings) | a text input | |
| `email`, `url` | a text input with the email or URL keyboard | |
| `password` | a text input with secure entry | |
| `updown` | a text input with the numeric keyboard | |
| `textarea` | a multi-line input | |
| `select` | a list that opens in a portal | an optional value has a "Clear" item; several values (`uniqueItems`) are a list of checkboxes |
| `radio` | a radio group, a pressable row per option | |
| `checkboxes` | a checkbox per option, the label is part of the press target | |
| `checkbox` | one checkbox, the label is part of the press target | |
| `switch` | a switch | |
| `date` | the platform date picker | Android: a dialog. iOS: an inline spinner with Done. Stores the local calendar day, `YYYY-MM-DD`. Without the optional picker: a text input |
| `date-time` | the platform date picker, then the time | Android asks for the day, then the time. Stores `Date#toISOString()`, as on the web. Without the picker: a text input |
| `phone` | a `phone-pad` input | digits with a leading `+` (`+905321234567`), the string the web `phone` widget stores. **No country picker** |
| `hidden` | nothing is drawn | the value is kept in the form data |

Options: `formatMinimum` and `formatMaximum` bound the date pickers; an optional date has a clear button.

Widgets the native registry does not draw render "Unsupported field" with the field's id: `file`, `color`, `range`,
`rating`, `alt-date` and `alt-date-time`.

### Layout grid

`ui:layoutGrid` lays out `ui:row` and `ui:col` children. A column takes its `xs`, `sm`, `md`, `lg` or `xl` span out of 12,
chosen by the window width (`useWindowDimensions`); a column without a span takes an equal share of its row. Use it on an
object field with `"ui:field": "LayoutGridField"`:

```tsx
const uiSchema = {
  address: {
    "ui:field": "LayoutGridField",
    "ui:layoutGrid": {
      "ui:row": {
        children: [
          { "ui:col": { xs: 12, sm: 8, children: ["street"] } },
          { "ui:col": { xs: 12, sm: 4, children: ["zip"] } },
        ],
      },
    },
  },
};
```

## Not supported yet

| Area | Status |
|---|---|
| `file`, `color`, `range`, `rating`, `alt-date`, `alt-date-time` | unsupported on native: "Unsupported field" is shown |
| `file` and signature inputs | not built yet (later steps of the plan) |
| `phone-with-parse` and the web's country-picker phone input | web-only; the native `phone` has no country picker |
| The async combobox and the other factory-made widgets | web-only (not serialisable) |
| The form builder and the portable-uiSchema validator | later step of the plan, not in this package |
| Table mode: sticky first column, column resizing, row selection, the "more" popover | not built; the native item buttons stay outlined |
| Platforms | Android is checked (see below). iOS is not checked yet |

## What was checked, and on what

| Device | What | Result |
|---|---|---|
| Android phone (Android 13) | the packed tarballs installed as an app installs them: the styled fields, light and dark; the choice, switch, checkbox, date, date-time, phone and layout-grid widgets; the date picker dialog; labels passed in (`translateString`) on every button and the submit; table mode (header, add, remove, a cell's error) | passed at each step (the plan's results sections, 3a to 3c-2) |
| Android tablet (Android 14) | the styled fields from the packed tarballs, light and dark, switching at run time | styled from the app's tokens (checked once, at the styling step) |
| iOS | nothing yet (no Mac or EAS build available) | not checked |

Jest runs the shared conformance cases on both platforms, with the native theme alone and through `NativeSchemaForm`, plus
tests for the labels, the widgets, table mode and the colours (light and dark). The device checks use the packed tarballs,
installed as an app installs them, through the example app.
