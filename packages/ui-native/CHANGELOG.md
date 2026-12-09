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

### Fixed

- Placeholders take `text-muted-foreground` in light and dark: the colour is set with NativeWind's `placeholder:`
  variant, because NativeWind 4.2 does not map a `placeholderClassName` prop for `TextInput`.
- The `switch` widget's off track is visible in dark mode (`bg-input`, thumb `bg-foreground`); React Native's `Switch`
  drew the system track.
