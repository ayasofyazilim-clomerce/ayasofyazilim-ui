# Changelog

## 0.1.0 (not yet published)

### Added

- `@ayasofyazilim-clomerce/ui-native/schema-form`: `NativeSchemaForm`, the SchemaForm of `@ayasofyazilim-clomerce/schema-form-core`
  (the same behaviour as the web SchemaForm) with a React Native theme. Its props are the core's, plus `widgets`,
  `templates`, `fields`, `formRef` and `useTableForArrayFields`. Also exported: `NativeForm`, `nativeTemplates`,
  `nativeWidgets` and `standInSubmitEvent` (for submitting from the app's own button).
- Every RJSF template and widget name has a native replacement. Styles are NativeWind classes with the React Native
  Reusables token names (`background`, `foreground`, `border`, `input`, `primary`, …), so the app's theme applies in light
  and dark. The app adds the package's `dist` to its Tailwind `content`.
- Templates: field, object, array (cards with move up, move down, copy and remove; or a table), the item buttons, title
  and description, error messages, `showErrorList` as a native list, and the submit button (`ui:submitButtonOptions`).
- Widgets: `text`, `email`, `url`, `password`, `updown` and `textarea`, each with its keyboard and `ui:autocomplete`;
  `select` (one value in a list that opens in a portal, a clearable optional value, several values as checkboxes);
  `radio`, `checkboxes`, `checkbox` and `switch`; `date` and `date-time`; `phone` (a `phone-pad` input that stores digits
  with a leading `+`, as the web `phone` widget does, without a country picker); `hidden`.
- `date` and `date-time` use `@react-native-community/datetimepicker`, an optional peer: the platform pickers, with
  `formatMinimum` and `formatMaximum`. Without it they are text inputs that take the same stored strings.
- `ui:layoutGrid`: `ui:row` and `ui:col` with spans out of 12 for the window width, and an equal share for a column
  without a span.
- `useTableForArrayFields` (off by default, the web SchemaForm's prop): arrays of objects as a table that scrolls
  sideways, with a header of property titles, a row per item, a cell per property that shows its own errors, and the
  item buttons as the last cells.
- Text goes through RJSF's `translateString`: every button and label has an English default, and apps pass their own.
- Dependencies: `@ayasofyazilim-clomerce/schema-form-core` ^0.1.1, `@rjsf/core` and `@rjsf/utils` 6.11.1, `clsx`,
  `tailwind-merge` and `class-variance-authority`.
- Peer dependencies: `react` ^19.1.0, `react-native` >=0.81.0, `nativewind` ^4.1.0, and `@rn-primitives/label`,
  `checkbox`, `portal`, `radio-group`, `select` and `switch` ^1.5.0. Optional: `@react-native-community/datetimepicker`
  >=8.4.0.
- The primitives (`Input`, `Textarea`, `Button`, `Text`, `Label`, `Switch`, `Checkbox`, `RadioGroup`, `Select`) are
  adapted from React Native Reusables' "new-york" components (MIT, credited in `LICENSE`).
