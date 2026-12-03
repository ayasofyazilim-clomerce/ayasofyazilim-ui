# @ayasofyazilim-clomerce/schema-form-core

SchemaForm's behaviour on top of [react-jsonschema-form](https://rjsf-team.github.io/react-jsonschema-form/docs/)
(RJSF), with no DOM, no React Native and no styling. The web SchemaForm in
[`@ayasofyazilim-clomerce/ui`](../../README.md) and the React Native SchemaForm both build on it, so a form spec
(JSON Schema + uiSchema) behaves the same on every platform.

## Use

Spread `useSchemaForm` on a themed RJSF `Form` and add your platform's registry:

```tsx
import { useSchemaForm, type SchemaFormCoreProps } from "@ayasofyazilim-clomerce/schema-form-core";
import { withTheme } from "@rjsf/core";

const ThemedForm = withTheme({ widgets, templates });

export function MySchemaForm<T>(props: SchemaFormCoreProps<T>) {
  const formProps = useSchemaForm<T>(props);
  return <ThemedForm {...formProps} />;
}
```

What `useSchemaForm` adds to RJSF:

- `formData` is a seed: the user's edits survive unrelated prop changes; the form resets only when the seed changes by
  value.
- `stripSchemaKeys` (`LEGACY_STRIP_SCHEMA_KEYS` for ABP-style schemas), `filter`, `fieldDependencies` and
  `runtimeDependencyConfig` shape the schema, the validation and the submitted data.
- `transformErrors` first drops `format` / `minLength` / `pattern` errors on empty values, then calls yours.
- Defaults: RJSF's ajv8 validator, `showErrorList: false`, `requiredBooleanDefault: "skip"`.

The schema helpers (`createUiSchemaWithResource`, `createSchemaWithFilters`, `applyFieldDependencies`, …) are exported
too. Full component docs: [docs/components/schema-form.md](../../docs/components/schema-form.md).

## Install

Published to GitHub Packages, which needs a token with `read:packages` even for public packages:

```ini
# .npmrc
@ayasofyazilim-clomerce:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${GITHUB_TOKEN}
```

Peer: `react` 19.1 or later. Dependencies: `@rjsf/core`, `@rjsf/utils`, `@rjsf/validator-ajv8` (6.11.1) and `lodash`.
