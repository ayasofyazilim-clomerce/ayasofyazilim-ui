# Changelog

## Unreleased

### Added

- First version of `@ayasofyazilim-clomerce/ui-native/schema-form`: `NativeSchemaForm` (the shared
  `@ayasofyazilim-clomerce/schema-form-core` with a React Native theme), `NativeForm`, `nativeTemplates`,
  `nativeWidgets` and `standInSubmitEvent`. Every RJSF template and widget name is replaced; styles are NativeWind
  classes with the React Native Reusables token names; text goes through RJSF's `translateString`.
- The templates (field, object, array, item toolbar, title, description, error list, submit), the text-like widgets
  (`text`, `email`, `url`, `password`, `updown`, `textarea`, `phone`) and the `checkbox` / `switch` widgets use React
  Native Reusables' `Input`, `Textarea`, `Label`, `Button`, `Text` and `Switch` (adapted, MIT, credited in `LICENSE`).
  Inputs name themselves after their label for screen readers, open the matching keyboard and take `ui:autocomplete`;
  array items get move up / move down / copy buttons; `showErrorList` shows a native error list.
- Peer dependencies `@rn-primitives/label` and `@rn-primitives/switch` (`^1.5.0`), the primitives under Reusables'
  `Label` and `Switch`. Dependencies `clsx`, `tailwind-merge` and `class-variance-authority`, which merge the
  components' classes as in Reusables.
- The choice widgets on React Native Reusables' components: `select` (one value in a list that opens in a portal, a
  clearable optional value, and several values as a list of checkboxes), `radio` (a radio group, a pressable row per
  option), `checkboxes` and `checkbox` (a checkbox box, with its label pressable), and `switch`. Options are addressed
  as `<id>-<n>`, the same as on the web; the stored value is the enum value.
- `date` and `date-time` with `@react-native-community/datetimepicker`, an optional peer: stored as on the web (the
  calendar day `YYYY-MM-DD`, or `toISOString()`), with `formatMinimum` / `formatMaximum`, a clear button for an optional
  value, Android's dialog (a day, then a time for date-time) and iOS's inline spinner with a Done button
  (`ui:options.labels.done`). Without the module the field is a text input with the same stored strings; the form's
  format validation reports a wrong one.
- `phone`: a `phone-pad` input that stores digits with a leading `+` (`+905321234567`), the string the web `phone`
  widget stores.
- `ui:layoutGrid`: rows wrap and columns take their `xs` … `xl` span out of 12 for the window width (an equal share
  without a span).
- Peer dependencies `@rn-primitives/select`, `@rn-primitives/radio-group`, `@rn-primitives/checkbox` and
  `@rn-primitives/portal` (`^1.5.0`); `@react-native-community/datetimepicker` (`>=8.4.0`) is optional.
- Conformance cases (in `schema-form-core`, run by the web and the native runner): checkbox and switch flip, radio and
  checkboxes store the chosen options, a select with one or several values, and the phone. The runners press controls
  with a new `toggle` and `choose` step.
- `useTableForArrayFields` on `NativeSchemaForm`, the web SchemaForm's prop: arrays of objects as a table that scrolls
  sideways. A header row holds the property titles (`ui:order` applied, hidden fields left out, `ui:title`, then the
  schema `title`, then the key), each item is a row with one borderless cell per property, a cell shows its own
  validation errors, and the add button and each item's move, copy and remove buttons are the last cells. Off by
  default: arrays stay cards. No new texts: the buttons use the same `translateString` keys.
- Conformance cases (run by the web and the native runner) for table mode, and a new optional `formProps` on a case
  that sets the form props every platform has.

### Fixed

- Placeholders take `text-muted-foreground` in light and dark: the colour is set with NativeWind's `placeholder:`
  variant, because NativeWind 4.2 does not map a `placeholderClassName` prop for `TextInput`.
- The `switch` widget's off track is visible in dark mode (`bg-input`, thumb `bg-foreground`); React Native's `Switch`
  drew the system track.
