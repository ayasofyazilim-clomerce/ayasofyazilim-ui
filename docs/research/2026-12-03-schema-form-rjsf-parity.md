# SchemaForm against the RJSF API (research, 2026-12-03)

Question: how far is `src/custom/schema-form` from the RJSF API reference, and what does closing the gap risk for the
apps that consume it?

## Versions

| Package | We pin | Latest stable | Next |
|---|---|---|---|
| `@rjsf/core`, `@rjsf/utils`, `@rjsf/shadcn`, `@rjsf/validator-ajv8` | 6.1.1 | 6.11.1 (2026-11-05) | 7.0.0-beta.2 (2026-12-01) |

Sources: `npm view` on 2026-12-03; changelog at https://github.com/rjsf-team/react-jsonschema-form/blob/main/CHANGELOG.md;
typings at https://unpkg.com/@rjsf/core@6.11.1/lib/components/Form.d.ts and
https://unpkg.com/@rjsf/utils@6.11.1/lib/types.d.ts; docs at tag `v6.11.1`
(`packages/docs/docs/api-reference/{form-props,uiSchema}.md`, `advanced-customization/custom-templates.md`).

## API changes 6.1.1 → 6.11.1

- Form props: only `removeEmptyOptionalObjects` (6.5.0, a no-op since 6.6.0). `customValidate` gains a 4th argument,
  `errorSchema` (6.2.0). `getRegistry` became static (6.6.2).
- `experimental_defaultFormStateBehavior`: `nestedDefaultsPrecedence` (6.7.0), `requiredBooleanDefault` (6.11.0).
- uiSchema: `ui:definitions` (6.3.0), `allowClearTextInputs` (6.2.0), value-keyed `enumNames` and `ui:enumOrder`
  (6.4.0), `optionValueFormat` (6.5.0), `deprecatedHandling` (6.5.3), `autocapitalize` (6.10.0).
- Templates: `ButtonTemplates.ClearButton` (~6.2), `CyclicSchemaExpandTemplate` (6.7.0); `FieldTemplateProps.fieldPathId`
  (6.2.0). Field: `CyclicSchemaField` (6.7.0).
- Instance: `pendingChanges` / `processPendingChange()` removed (6.11.1).

## Behaviour changes that matter to us

- 6.9.0: a required boolean without a `default` now defaults to `false`. `requiredBooleanDefault: 'skip'` (6.11.0)
  restores the old behaviour.
- 6.10.0: in locales whose decimal separator is not `.` (Turkish), `type: number` fields get a `text` input that
  accepts a comma decimal.
- 6.11.1: changes are processed as React state updaters. `customValidate`, `transformErrors` and the validator must be
  pure and may run more than once. Live validation runs once per burst.
- 6.5.3 / 6.7.0 / 6.9.0: clearing a text input unsets the key; a cleared string with a `default` stays cleared.
- 6.11.1 `@rjsf/shadcn`: lodash, uuid and radix select/popover dropped; lucide `^1.49`; the remove icon class is
  `lucide-trash`, not `lucide-trash2`.

## 7.0 (beta, not targeted now)

Function-component `Form`, `FormRef`, React >=19, ESM only, `fieldPathId` → `fieldPath` + `id`, boolean
`liveValidate` removed, `experimental_` prefixes dropped, `extraErrorsBlockSubmit` → `extraErrorsAreWarnings`, the
shadcn theme ships no CSS. Upgrade guide:
https://rjsf-team.github.io/react-jsonschema-form/docs/migration-guides/v7.x%20upgrade%20guide

## Gaps in our wrapper (read from the source)

| Where | Gap |
|---|---|
| `index.tsx` | `lodash.merge(INTERNAL_WIDGETS, widgets)` and the templates merge mutate the module defaults: one form's widgets and the table-array templates leak into every later form |
| `index.tsx` | `transformErrors` is handed `{}` instead of the uiSchema; `customValidate`'s `uiSchema` / `errorSchema` arguments are dropped |
| `index.tsx` | `runtimeDependencyConfig` reads the `formData` prop (the seed), not the live value |
| `index.tsx` | every `additionalProperties` and `extraProperties` key is deleted from the schema, so `additionalProperties` forms (`WrapIfAdditionalTemplate`, key rename, add button) cannot work |
| `fields/object.tsx` | renders only the properties: no title, description, `optionalDataControl` or add button |
| `fields/field.tsx` | no `WrapIfAdditionalTemplate`, description lost when the label is hidden, `hideError` / `rawErrors` ignored, array detection by regex on `root_\w+_\d+` (breaks with a custom `idPrefix` / `idSeparator`) |
| `fields/base-input-field.tsx` | no `allowClearTextInputs` / `ClearButton` |
| `fields/table-array/*` | header ignores the schema `title`, `ui:order` and hidden columns; no `$ref` resolution for `items` |

## Consumers

Unirefund (`unirefund-web`) does not install the published package. It vendors this repository as a git submodule at
`packages/ayasofyazilim-ui` (`@repo/ayasofyazilim-ui`, `workspace:*`), pinned to a July / September 2026 commit, with
RJSF 6.1.1. It only gets changes when the submodule is bumped.

What 133 `<SchemaForm>` instances rely on:

- the schema stripping above: the generated ABP schemas carry 5,081 `additionalProperties: false`, 1,198
  `additionalProperties: {…}` and 164 `extraProperties`, and detail DTOs are passed as `formData` to update schemas;
- the defaults `showErrorList = false`, `noHtml5Validate = true`, the empty-value error filter, ajv8;
- the library `SubmitButton` (111 instances) via `ui:submitButtonOptions`;
- `filter` (60), `useTableForArrayFields` (9), `runtimeDependencyConfig` (5), `fieldDependencies` (3);
- one custom field (`PhoneWithTypeField`) calling `onChange(value, path)`, including the root path `[""]`;
- Playwright specs with 122 `root_*` ids;
- `ui:order` lists without `"*"` (29): a property appearing in the schema that is not in the list throws.

`ui:className` (singular, 10 uses) is ignored by RJSF today.
