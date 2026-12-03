# Plan: SchemaForm parity with the RJSF API (2026-12-03)

Research: [docs/research/2026-12-03-schema-form-rjsf-parity.md](../research/2026-12-03-schema-form-rjsf-parity.md)

## Goal

Every documented RJSF 6.11 Form prop, uiSchema key, template, widget, field and ref method works through `SchemaForm`
the way the RJSF docs describe, while today's SchemaForm extras (`filter`, `useTableForArrayFields`,
`runtimeDependencyConfig`, `fieldDependencies`, the custom widgets) and defaults keep working unchanged.

## Decisions (2026-12-03)

| Question | Decision |
|---|---|
| RJSF version | Latest stable 6.11.1 (the version matters less than full uiSchema coverage; it brings `ui:definitions`, `ui:enumOrder`, `allowClearTextInputs`, …). 7.0 later. |
| Schema stripping | **RJSF default**: the schema is no longer stripped. Stripping becomes opt-in (`stripSchemaKeys`). Breaking; Unirefund adds the prop when it bumps the submodule. |
| Nested object title / description | Rendered, as in RJSF; hidden per field with `ui:label: false`. |
| Required boolean default | Kept `undefined`: `requiredBooleanDefault: 'skip'` by default, caller can override. |

Follows from the stripping decision: the ajv `removeAdditional: true` default goes too (with `additionalProperties:
false` now kept it would silently delete keys from `formData`). It moves into the same opt-in, so
`stripSchemaKeys` restores today's behaviour exactly.

## Principles

- **Upstream first.** Where `@rjsf/shadcn` already has a template that does the job, fall back to it instead of
  writing our own. Ours stay only where they add something (labels with tooltips, table arrays, our inputs).
- **Every standard `ui:` key works on every widget**, ours included: if a widget cannot honour a key, the docs say so.
- **Breaking changes are listed** in `CHANGELOG.md` → Changed, with the one-line opt-in that restores the old
  behaviour. Unirefund is protected by its submodule pin until it bumps.
- **A test for every behaviour**, in `src/test/schema-form-*.test.tsx`.

## Steps (three PRs)

### PR 1 — `chore(schema-form): upgrade rjsf to 6.11.1` + fixes (no visible change)

1. Bump `@rjsf/core`, `@rjsf/utils`, `@rjsf/shadcn`, `@rjsf/validator-ajv8` 6.1.1 → 6.11.1.
2. Keep behaviour: default `experimental_defaultFormStateBehavior.requiredBooleanDefault` to `'skip'` (merged with
   what the caller passes); check the 6.11.1 purity rule for our `transformErrors` / `customValidate`.
3. Fix: stop mutating `INTERNAL_WIDGETS` / `INTERNAL_TEMPLATES` (merge into a fresh object).
4. Fix: hand `transformErrors` the real uiSchema; pass `customValidate`'s `uiSchema` and `errorSchema` through.
5. Fix: `runtimeDependencyConfig` reacts to the live value, not the seed.
6. Fix: table-array detection uses `idPrefix` / `idSeparator` (or `fieldPathId`) instead of the `root_\w+_\d+` regex.
7. Tests for 3–6 and for the boolean default; the existing schema-form tests stay green.

### PR 2 — `feat(schema-form): full rjsf template support`

1. `FieldTemplate`: wrap in `WrapIfAdditionalTemplate`; show the description when the label is hidden; honour
   `hideError`, `rawErrors`, `hidden`.
2. `ObjectFieldTemplate`: title, description, `optionalDataControl`, and the add button (`canExpand`), following the
   shadcn template.
3. `BaseInputTemplate`: `allowClearTextInputs` → `ClearButton`; `autocapitalize`.
4. Table arrays: header from `ui:title` → schema `title` → key, respecting `ui:order` and hidden columns; `$ref` items
   resolved through `schemaUtils`; a `ClearButton` / `CopyButton` path in the toolbar.
5. Schema stripping becomes opt-in: new prop `stripSchemaKeys?: string[]` (default: none). Passing
   `["extraProperties", "additionalProperties"]` restores today's behaviour, including ajv `removeAdditional`.
   `additionalProperties` objects work by default (key rename, add / remove).
6. Fall back to the shadcn `ErrorListTemplate`, `FieldErrorTemplate`, `FieldHelpTemplate`, `TitleFieldTemplate`,
   `MultiSchemaFieldTemplate`, `CyclicSchemaExpandTemplate`, `OptionalDataControlsTemplate` and the button templates
   (already the case; covered by tests now).
7. uiSchema audit of our own widgets (`switch`, `checkbox`, `date`, `date-time`, `email`, `password`, `phone`,
   `phone-with-parse`, `select`, `url`, combobox, selectable, string-array) against every standard key:
   `title`, `description`, `help`, `placeholder`, `disabled`, `readonly`, `autofocus`, `autocomplete`,
   `autocapitalize`, `emptyValue`, `enumNames` (array and map), `enumOrder`, `enumDisabled`, `optionValueFormat`,
   `classNames`, `style`, `label`, `hideError`, `inputType`, `rows`, `allowClearTextInputs`, `deprecatedHandling`.
   A table of widget × key goes in the docs; each gap is fixed or documented.
8. Tests: one per row of the support matrix below that we touch (oneOf/anyOf, dependencies, if/then/else,
   additionalProperties, arrays of each kind, `ui:order` with `*`, `ui:definitions`, ref methods `submit`, `reset`,
   `validateForm`, `setFieldValue`).

### PR 3 — `docs(schema-form): component docs and support matrix`

`docs/components/schema-form.md`: what is supported, what our extras are, the defaults that differ from RJSF
(`showErrorList`, `noHtml5Validate`, the empty-value error filter, `removeAdditional`, schema cleanup,
`requiredBooleanDefault`), and an upgrade note for Unirefund. README link, `CHANGELOG.md` entry, release `0.5.0`.

## Support matrix (target after PR 2)

| Area | Today | After |
|---|---|---|
| All Form props | passed through, a few overridden | passed through; our overrides documented |
| `customValidate(…, uiSchema, errorSchema)` | 2 of 4 args | all 4 |
| `transformErrors(errors, uiSchema)` | uiSchema = `{}` | real uiSchema |
| Ref methods (`submit`, `reset`, `validateForm`, `setFieldValue`, `focusOnError`) | untested | tested |
| `additionalProperties` objects | impossible (stripped) | works by default; `stripSchemaKeys` restores the old stripping |
| Standard `ui:` keys on our widgets | partly | every key honoured or documented |
| Nested object title / description | not rendered | rendered (per RJSF) |
| `allowClearTextInputs`, `autocapitalize`, `ui:enumOrder`, `ui:definitions` | not available (6.1.1) | works |
| Custom `idPrefix` / `idSeparator` with table arrays | breaks | works |
| Widgets/templates passed to one form | leak into others | isolated |

## Risks

- **No more stripping (breaking).** On its next submodule bump Unirefund must pass
  `stripSchemaKeys={["extraProperties", "additionalProperties"]}` (or set it once in a wrapper), or its update
  forms fail validation on extra DTO keys and `ui:order` lists throw on `extraProperties`.
- Nested object titles/descriptions start rendering where a schema has a `title`.
- RJSF 6.11.1's change-processing rewrite: forms that feed `formData` back from `onChange` (25 in Unirefund) need a
  manual check.
- Turkish locale: number fields become text inputs accepting a comma decimal (RJSF 6.10).
- Playwright ids in Unirefund (`root_*`) must stay stable; checked by running their specs against the branch.

## Verification

- `pnpm lint`, `pnpm type-check`, `pnpm test`, `pnpm build`, `gitleaks`.
- Unirefund: point a local copy of the submodule at the branch, `pnpm build` the web app, and walk the party create /
  edit forms, a table-array form and a `runtimeDependencyConfig` form, light and dark. Nothing is pushed there.
- An independent verifier review on each PR head.

## Out of scope

RJSF 7.0 (beta; plan separately once stable). Unirefund's own bugs found on the way (`ui:className` singular,
unregistered `ui:field` names) are reported, not fixed here.
