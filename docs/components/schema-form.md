# SchemaForm

`SchemaForm` from `@ayasofyazilim-clomerce/ui/custom/schema-form` renders a form from a JSON Schema. It is
[react-jsonschema-form](https://rjsf-team.github.io/react-jsonschema-form/docs/) (RJSF) 6.11 with the shadcn theme,
plus this library's widgets, templates and a few extras. Every RJSF `Form` prop, uiSchema key, template, widget and
ref method works as the RJSF docs describe, except where this page says otherwise.

## When to use

- Create and edit forms whose shape comes from an API schema (for example generated from OpenAPI).
- Not for a handful of hand-built fields with custom layout: use the form primitives directly.

## Minimal example

```tsx
import { SchemaForm } from "@ayasofyazilim-clomerce/ui/custom/schema-form";

const schema = {
  type: "object",
  required: ["name"],
  properties: {
    name: { type: "string", title: "Name" },
    email: { type: "string", format: "email", title: "Email" },
    active: { type: "boolean", title: "Active" },
  },
} as const;

<SchemaForm
  schema={schema}
  formData={customer}
  uiSchema={{ "ui:submitButtonOptions": { submitText: t("Save") } }}
  onSubmit={({ formData }) => save(formData)}
/>;
```

No `validator` is needed: SchemaForm uses RJSF's ajv8 validator unless you pass one.

## Sections

A long form reads better in titled groups. A nested object with a `title` renders as one, but an API schema has every
field at the top level. `createSchemaSections` builds the sectioned schema and uiSchema from the flat ones, and moves
the data between the two shapes:

```tsx
const sectioned = createSchemaSections({
  schema, // flat, as the API describes the record
  uiSchema: createUiSchemaWithResource({ schema, resources, name: "Form.Item" }),
  sections: [
    { key: "general", title: t.General, fields: ["code", "name"] },
    { key: "validity", title: t.Validity, fields: ["kind", "months"] },
  ],
});
const { path } = sectioned;

<SchemaForm
  schema={sectioned.schema}
  uiSchema={sectioned.uiSchema}
  formData={sectioned.nest(record)}
  onSubmit={({ formData }) => save(sectioned.flatten(formData))}
  fieldDependencies={{
    [path("kind")]: {
      HIDES: [{ when: (v) => v !== "fixed", targets: [path("months")] }],
    },
  }}
/>;
```

- Each section takes the place of its first field. Fields in no section stay at the top level, where they were.
- `required` moves with the fields. Field entries in the uiSchema move into their sections, and each section shows its
  fields in the order listed. A top-level `ui:order` names each section where its first field was.
- `section.uiSchema` styles the section object itself, for example `{ "ui:classNames": "grid grid-cols-2 gap-4" }`.
- Build the uiSchema from the flat schema, as above, so the labels keep their flat resource keys (`Form.Item.months`,
  not `Form.Item.validity.months`).
- `nest` gives every section an object, an empty one where the record has no value in it, and `nest(undefined)` does so
  for a new record. Pass `sectioned.nest(record)` as `formData` for a new record too: a section's required fields are
  checked only on a section object that exists, so a form with no `formData` at all lets them go unchecked.
- `path(field)` gives a field's path in the sectioned form (`"validity.months"`). A `fieldDependencies` rule works when
  its field and its targets are in the same section, or all at the top level.
- A section key must not be a field's name. A field listed in two sections stays in the first, and names the schema
  doesn't have are skipped. With no sections, the schema and uiSchema come back unchanged.

## Where SchemaForm differs from plain RJSF

| | RJSF | SchemaForm |
| --- | --- | --- |
| `validator` | required | optional, RJSF's ajv8 validator |
| `showErrorList` | `"top"` | `false`: errors show under each field |
| `noHtml5Validate` | `false` | `true` |
| `method` | none, so the browser's GET | `"post"`: a form submitted before the page's JavaScript runs is sent by the browser itself, and GET would put every field, passwords too, in the address, the history and the server's log. The server then gets a plain POST to the page's own address: a Next.js page shows again (with your own `enctype` it may answer with an error), and a purely static host may answer 405 |
| `transformErrors` | yours only | first drops `format`, `minLength` and `pattern` errors on empty values (an empty optional email is not "invalid") and the errors of `dependencies` branches the value did not take, puts in the `errorMessages` texts, then calls yours with `(errors, uiSchema)` |
| `experimental_defaultFormStateBehavior.requiredBooleanDefault` | `"populateFalse"` (a required boolean starts as `false`) | `"skip"` (left unset, so `required` means "must be answered"); pass `"populateFalse"` for RJSF's behaviour |
| `formData` | re-read whenever any prop changes | a seed: the user's edits survive unrelated prop changes (such as `disabled` flipping during a save); the form resets only when `formData` changes by value |
| `widgets`, `templates` | registry for this form | merged over SchemaForm's own, per form; your templates win |

## SchemaForm's extra props

| Prop | Default | Purpose |
| --- | --- | --- |
| `filter` | none | `{ type: "include" \| "exclude" \| "fullExclude", keys }`: keep or drop properties by dotted path (`"address.city"`). With `include`, list nested paths too: `"address"` alone keeps an empty object. `required` follows. `fullExclude` currently behaves like `exclude` |
| `useTableForArrayFields` | `false` | Renders arrays of objects as a table: one column per item property in `ui:order`, leaving out what RJSF draws no cell for (`ui:widget: "hidden"`, a `deprecated` field with `deprecatedHandling: "hide"` in its ui options or `ui:globalOptions`, an empty schema), headings from `ui:title`, then the schema `title`, then the key. `ui:options.rowClassName(row, index)` styles rows. The add, remove, copy and move buttons are named by the array's `ui:options.labels` (`add`, `remove`, `copy`, `moveUp`, `moveDown`), else the form's `translateString` (RJSF's English: "Add Item", "Remove", "Copy", "Move up", "Move down"); `labels.actions` names the row menu ("Row actions" by default) |
| `stripSchemaKeys` | none | Keys removed from the schema at any depth before rendering and validation. `LEGACY_STRIP_SCHEMA_KEYS` (`extraProperties`, `additionalProperties`) restores the behaviour before 0.5.0 |
| `fieldDependencies` | none | `{ [field]: { HIDES?: Rule[], REQUIRES?: Rule[] } }` with `Rule = { when(value), targets, fieldCondition? }`: hide or require other fields from one field's value. Hidden fields are removed from the submitted data. A field in a nested object (a form section) is a dotted path, `"validity.kind"`, and so are its targets, `["validity.months"]`: they must be in the same object, because JSON Schema `dependencies` act on one object; a target elsewhere is ignored with a console warning |
| `runtimeDependencyConfig` | none | `{ [objectPath]: { triggerFields, requiredFields, minFilledCount = 2, errorMessage = "Required", emptyChecks?, removeFromSubmit? } }`: a nested object stays optional until `minFilledCount` trigger fields are filled, then all `requiredFields` are required. Follows the live value. With `removeFromSubmit`, an untriggered object is dropped from the submitted data |
| `errorMessages` | none (the validator's English) | Texts for the validation messages by keyword, for example `{ required: "Bu alan zorunlu", minimum: "En az {limit}" }`. `{param}` takes the error's params as the validator returns them (`{limit}`, `{missingProperty}`, `{format}`, `{pattern}`), `{title}` the field's title; a function gets the error. Keywords not listed keep the validator's text. See [Validation messages](#validation-messages) |
| `serverErrors` | none | `{ message, members }[]`: what the backend rejected, shown on the fields. See [Server errors](#server-errors) |
| `serverErrorLabels` | English | Texts of the line above the form: `notSaved`, `checkField`, `checkFields` |
| `dateEntryLabels` | English | Texts for a date that is half typed or does not exist: `incomplete`, `incompleteDateTime`, `impossible`, `adjusted`. See [Unfinished dates](#unfinished-dates) |

## Validation messages

Errors show under their field, in the validator's English unless `errorMessages` gives a text for the keyword:

```tsx
<SchemaForm
  schema={schema}
  errorMessages={{
    required: t.Required,
    minimum: t.AtLeast, // "At least {limit}"
    pattern: (error) => t.Pattern.replace("{field}", error.title ?? ""),
  }}
/>
```

A `fieldDependencies` rule, or any `dependencies` `oneOf` in the schema, is checked branch by branch. SchemaForm reports
only the branch the controlling field's value takes: a REQUIRES rule that is not met shows the missing field's
`required` error, not "must be equal to one of the allowed values" under the controlling field or "must match exactly
one schema in oneOf" on the form. A branch whose condition on the field is not an `enum` or a `const` keeps its errors,
and a value that matches more than one branch keeps the `oneOf` error. When dropping would leave none of a `oneOf`'s
errors, all of them stay: the form never submits data the validator rejected.

[ajv-i18n](https://ajv.js.org/packages/ajv-i18n) can translate the validator's messages through
`customizeValidator(options, localizer)` from `@rjsf/validator-ajv8`, passed as `validator`, for the languages it
ships. `errorMessages` works for any language and needs no extra package.

## Unfinished dates

The date box can show something that is no date. The form's value is then still the date from before, so SchemaForm does
not submit it:

| The user | The box | On Save |
| --- | --- | --- |
| deletes the day | `dd/12/2026` | blocked: "Enter the whole date, or clear it." |
| types 20 for the year | `31/12/20` | blocked: the same (a year below 1000 counts as half typed) |
| types 31/02/2026 and presses Save | `28/02/2026`: leaving the box makes it the last day of the month | blocked once: "31/02/2026 is not a date, so it was changed to 28/02/2026. Check it and save again." The next Save sends 28 February |
| types 31/02/2026, then the time | `28/02/2026 11:45` | the same question; a change of the time alone does not raise it again |
| deletes the minutes | `31/12/2026 11:––` | blocked: "Enter the whole date and time, or clear the date." |

- The errors appear, and their text changes, only on a submit. They go as soon as the date is whole or the box is empty,
  and the focus goes to the first of them, to the part that is missing, when nothing else is wrong. With a
  `focusOnFirstError` function of yours the focus is yours.
- They reach `onError` with the validator's errors, and also hold with `noValidate`; `onError` is not called then, as for
  any error.
- A second submit within half a second of a blocked one counts as the same click. A test that saves a changed date by
  submitting twice waits in between, or moves the clock (`performance.now()`).
- A disabled or read-only date never blocks. One that gets locked while half typed shows the form's date again.
- Don't disable Save while there are errors: after "Check it and save again" there may be nothing to edit.
- **An app that saves without a submit** (it keeps `formData` from `onChange`, or calls `validateForm()` on the ref) does
  not go through this check. `validateForm()` counts only the date errors a submit has shown.
- **A date that is no longer on screen** is not checked: with a wizard step or a tab that unmounts its fields, or a field
  that becomes hidden, the form sends the last whole date the box held. Nor does a form see the dates of another
  SchemaForm inside it.
- `reset()` leaves a half-typed box as it is when the form's date has not changed; the form then still blocks.

```tsx
<SchemaForm
  schema={schema}
  dateEntryLabels={{
    incomplete: t.WholeDate, // "Enter the whole date, or clear it."
    incompleteDateTime: t.WholeDateTime, // "Enter the whole date and time, or clear the date."
    impossible: t.NoSuchDay, // "{typed} is not a date. Enter another day."
    adjusted: ({ typedText, text }) => t.ChangedDay(typedText, text),
  }}
/>
```

`{typed}` is what the user typed and `{date}` what the box shows now. Without `incompleteDateTime`, your `incomplete` is
used. `ui:options.labels` takes the same keys for one field. An empty text counts as none: the next one is used, at last
the English default.

**`DatePicker` on its own** (`custom/date-picker`) tells the app through `onEntryChange`. `onChange` and
`onCalendarDateChange` stay silent while the box holds no date:

```tsx
const [entry, setEntry] = useState<DateEntry>();
const isUnfinished = entry?.status === "incomplete" || entry?.status === "impossible";

<DatePicker id="due" onCalendarDateChange={setDue} onClear={() => setDue(undefined)} onEntryChange={setEntry} />;
```

`status` is `empty`, `incomplete`, `impossible`, `adjusted` or `complete`; `text` is what the box shows, and `typedText`,
with `adjusted`, the same with the day the user typed. It stays `adjusted` until the user changes the date. It is not called on mount. A change may call it before or after `onChange`, so
read both when you save. A picker without `onClear` cannot be emptied: its last date comes back.

**`DateRangePicker`** has the same `onEntryChange`, `onClear` and `emitOnMount`. Its entry holds one per box,
`{ start, end }`, and its `onClear` fires when one end is emptied; the other end keeps its date. After a pick in the
calendar the boxes report one after the other, so go by the last call.

## Server errors

Pass what the backend rejected as `serverErrors`, and each message shows under its field:

```tsx
const [serverErrors, setServerErrors] = useState<SchemaFormServerError[]>();

<SchemaForm
  schema={schema}
  serverErrors={serverErrors}
  serverErrorLabels={{
    notSaved: t.NotSaved, // "Couldn't save."
    checkField: t.CheckField, // "Couldn't save. Check the marked field."
    checkFields: t.CheckFields, // "Couldn't save. Check the {count} marked fields."
  }}
  onSubmit={async ({ formData }) => {
    const response = await save(formData);
    // [{ message: "The Name field is required.", members: ["items[0].Name"] }]
    setServerErrors(response.ok ? undefined : response.validationErrors);
  }}
/>;
```

- **Keep the array in state**, as above, or memoise it. Its reference identifies the failure: a new array is a new failure,
  also with equal content, and the same array is the same failure. With `serverErrors={result?.errors.map(toServerError)}`
  every render is a new failure: errors the user has edited away come back, row errors go to whichever row is at
  that index by then, and the line is read out again. Do the mapping where you store the result, or in a `useMemo`:

  ```tsx
  const serverErrors = useMemo(() => result?.errors.map(toServerError), [result]);
  ```

- **Members** are paths from the root of the form's data. Case is ignored; when two fields differ only by case, the exact
  one wins. An error with several members marks each of them. A path in another shape is not guessed at:

  | Marked | Listed above the form |
  | --- | --- |
  | `TaxNo`, `company.registerNumber` | `input.taxNo` (a prefix the form does not have) |
  | `Items[0].Name`, `$.items[0].name` | `items.0.name`, `/items/0/name` |
  | `tags[0]` | `['taxNo']` |

  A map of messages by path, as ASP.NET Core's validation problem has it, becomes `serverErrors` like this:

  ```tsx
  // errors: { "Items[0].Name": ["The Name field is required."] }
  Object.entries(errors).flatMap(([member, messages]) => messages.map((message) => ({ message, members: [member] })));
  ```

- **The line above the form** is an alert, so screen readers read it out. It counts the marked fields, not the messages.
  An error with no member, or whose field is unknown, filtered out, hidden or hides its errors, is listed below the line.
  An error with a blank or missing message marks nothing.
- **Scroll to the line** on a long form, where it can be off screen when the answer arrives:

  ```tsx
  useEffect(() => {
    // On the next frame: the line is drawn just after this effect.
    requestAnimationFrame(() =>
      document.querySelector("[data-testid=schema-form-server-errors]")?.scrollIntoView({ block: "center" })
    );
  }, [serverErrors]);
  ```

- **Editing a field clears its error**, and only the user's edit does: not a value the app sets, recalculates or loads
  again. The line counts down with it, without being read out again, and goes away with the last marked field. Listed errors
  stay until the next `serverErrors`. Pass `undefined` when you load another record, and when you `reset()` the form:
  a reset does not clear them, and while there are any, your own `extraErrors` come back after a reset too.
- **Rows**: when the user adds, removes, copies or moves rows of an array, the errors in its rows go to the list, because a
  mark could end up on the wrong row. When the app changes the rows, an error stays on its field only if the array is as
  long as before and either nothing in the row changed or the row has an `id` that no other row has. An `id` that is empty,
  0 or an all-zero GUID does not count. So give rows an `id` if your `onChange` recalculates values in them: without one,
  the row's errors go to the list at the first key. A custom field that reports two values in one event does the same to
  the other errors of its row.
- **Rows that change during the save**: an index such as `items[0]` is about the rows that were submitted. SchemaForm
  remembers them at `onSubmit`, and lists the errors of rows that are not the same any more when the first `serverErrors`
  after it arrive, by the rule above: a row without an `id` that was edited meanwhile is listed too. It knows the last
  submit only, so don't let the user submit again while saving. If you save without a submit of the form (your own button
  and state), the rows on screen when the errors arrive count: disable the form while saving, or the wrong row may be marked.
- **Your own row errors**: in a form without `formData`, a client-side error in a row can show on the row's old position
  after rows were removed or moved and a server error was then cleared, until the next validation. RJSF merges its own
  errors again when `extraErrors` changes, and those still have the old positions.
- **They never block a submit**, whatever `extraErrorsBlockSubmit` says; that flag stays about your own `extraErrors`, which
  can be used along with them. The same message from both shows once.
- **Labels** take `{count}` anywhere in the text, or a function `(count) => string` for a language with more plural forms (a
  server component can pass texts only).

A custom `FieldTemplate` has to render its `errors` prop at all times, not only while there are errors (it draws nothing
without any): that is how SchemaForm knows a field can show one. Errors of a field that doesn't are listed above the form.
So are those of a field with its own `ui:FieldErrorTemplate` in the `uiSchema`, which SchemaForm can't follow; one passed
in `templates` is fine.

## Widgets

SchemaForm registers these under `ui:widget` names. RJSF picks some of them on its own: `checkbox` for booleans,
`select` for enums and multi-select arrays, `date` / `date-time` / `email` for those string formats.

| `ui:widget` | Notes |
| --- | --- |
| `checkbox`, `switch` | Description shown next to the label. `ui:required` adds the HTML attribute and the asterisk only |
| `select` | Single (Radix select) or multiple (Selectable). `ui:placeholder`, `enumDisabled`, `ui:enumNames`, `optionValueFormat` (default `"realValue"`: number and boolean enums come back typed). An optional single select with a value has a clear button, named by `ui:options.labels.clear`, else the form's `translateString` for `TranslatableString.ClearLabel` (RJSF's English: "Clear"). A multiple select shows the keys in the form value, in their order; one without an option is a chip with the key itself and is still sent |
| `date`, `date-time` | `format: "date"` stores the picked calendar day as `YYYY-MM-DD` (no time-zone shift), otherwise an ISO string. `formatMinimum` / `formatMaximum` set the range. `formContext.locale` sets the display locale. `ui:options.labels`: `date` (the picker's name, the field label by default), `time`, `from`, `to`, and `incomplete`, `incompleteDateTime`, `impossible`, `adjusted` for [unfinished dates](#unfinished-dates) |
| `email` | Domain suggestions from `ui:baseList` |
| `password` | `ui:showGenerator`, `ui:passwordLength` (default 10), `ui:autocomplete`. `ui:options.labels`: `show`, `hide`, `generate` |
| `url` | `ui:options.prefix` (or `ui:placeholder`) for the prefix addon, `ui:options.inputPlaceholder` (default "example.com"), `ui:inputType` |
| `phone` | Stores the number as a string. `ui:options.labels.selectCountry` |
| `phone-with-parse` | Stores the number as a string too, and hands the parsed number (libphonenumber's `PhoneNumber`) to `ui:options.onParsedChange` |

Factory widgets, registered by you under any name:

```tsx
import {
  CustomComboboxWidget,
  AsyncComboboxWidget,
  CustomSelectableWidget,
  CustomStringArrayWidget,
} from "@ayasofyazilim-clomerce/ui/custom/schema-form/widgets";

// At module level: a mounted form keeps the first widgets it got.
const widgets = {
  country: CustomComboboxWidget<Country>({
    list: countries,
    selectIdentifier: "id",
    selectLabel: "name",
    // English here; for translated texts make the widget in a useMemo, as below.
    languageData: {
      "Select.Placeholder": "Search",
      "Select.ResultLabel": "Results",
      "Select.EmptyValue": "Choose a country",
    },
  }),
};
const uiSchema = { countryId: { "ui:widget": "country" } };

<SchemaForm schema={schema} uiSchema={uiSchema} widgets={widgets} />;
```

**Lists or texts that arrive at run time.** Make the widget in a `useMemo`, and put the list, or the language, in
`formContext` too. A mounted form keeps its first widgets: RJSF compares all functions as equal, so it ignores the new
widget, also the one from `useMemo`, until a `formContext` value (compared by content) or the schema changes with it.
The widget is then mounted again with the new items, the form's values stay, and an open list closes.

```tsx
const widgets = useMemo(
  () => ({
    scopes: CustomSelectableWidget<Scope>({
      options: scopes,
      getKey: (scope) => scope.id,
      getLabel: (scope) => scope.name,
      getDisabled: (scope) => scope.locked,
    }),
  }),
  [scopes]
);

<SchemaForm
  schema={schema}
  uiSchema={{ scopeIds: { "ui:widget": "scopes" } }}
  widgets={widgets}
  formContext={{ scopes }}
/>;
```

A widget function placed directly in `ui:widget` does not see new items until the form data changes.

`CustomSelectableWidget` shows the keys in the form value, in their order. `defaultValue`, then `options`, then search
results supply the label and the lock of each key; an item that is only in `defaultValue` works too. A key without an item
shows as a chip with the key itself, can be removed, and is still sent. `getDisabled` needs the item, so such a key is
never locked: enforce locks on the server.

`defaultValue` does not select anything in an array field: one that is empty, `null` or missing from `formData` shows
nothing. **Fill the field from the record.** If it is missing from `formData`, the next edit sends only the new picks and
the saved ones can be lost.

`AsyncComboboxWidget` finds the items behind saved ids with `resolveAction(ids)` when you pass it; without it, only
the first page of `fetchAction("")` is searched. A saved id outside it shows empty in a single select. With `multiple` it
is a chip with the id itself and is still sent. It has no item, so it shows no `badges` and is left out of the items the
widget's own `onChange` gets: that list can be shorter than the form value.

`CustomStringArrayWidget` names its buttons with `addButtonLabel` and `removeButtonLabel`, else the form's
`translateString` for `AddItemButton` and `RemoveButton` ("Add Item", "Remove"). Its `errorMessages` (duplicate,
invalid, max items) show in a tooltip and are tied to the input and announced to screen readers.

All of these follow RJSF's widget contract: `readonly` locks them, they follow the form value (a new seed, `reset()`,
`setFieldValue`), a cleared field reports the field's `emptyValue`, and the field id is on the element the label points
at. The exception is `date` / `date-time`: the id is on the picker's group, which a `<label for>` cannot name, so the
picker is named by its own aria-label (`ui:options.labels.date`, the field label by default). RJSF's own widgets
(`radio`, `checkboxes`, `range`, `updown`, `hidden`, `file`, `color`, …) come from the shadcn theme or RJSF core.

A field with an error has `aria-invalid`, and its error, description and help in `aria-describedby`, on the control that
takes the focus. `checkboxes` have both on each checkbox, inside a group named by the field's label. A date has
`aria-invalid` on each segment and the description on the first one. RJSF's `radio` and `range` have only
`aria-describedby`. In a `renderTrigger` of `CustomSelectableWidget`, a picker of this library gets both, an app's own
control neither.

## Templates

| Template | SchemaForm's version |
| --- | --- |
| `FieldTemplate` | Label with the description as a tooltip, then the field, errors and help. Additional properties are wrapped in RJSF's `WrapIfAdditionalTemplate` (key input, rename on blur, remove button) |
| `ObjectFieldTemplate` | Title (`ui:label: false` hides it), description, optional-data control, the properties, and the add button for `additionalProperties`. Properties are direct children, so `ui:classNames: "grid grid-cols-2"` on the object lays them out; the title row and add button span the full row |
| `BaseInputTemplate` | shadcn input; `allowClearTextInputs` shows a clear button |
| `DescriptionFieldTemplate` | Info icon with a tooltip; the text is also in the DOM for screen readers |
| `ButtonTemplates.SubmitButton` | Full-width button driven by `ui:submitButtonOptions` (`submitText`, `norender`, `props.className`, `props.disabled`); default text "Submit" |
| `ArrayFieldTemplate`, `ArrayFieldItemTemplate` | The shadcn theme's, or the table versions with `useTableForArrayFields` |

Every other template (error list, field errors, help, title, multi-schema, optional-data controls, the other buttons) is
the shadcn theme's. Pass `templates` to replace any of them for one form.

## The shared core

SchemaForm's behaviour (everything above that is not a widget or a template) lives in
[`@ayasofyazilim-clomerce/schema-form-core`](../../packages/schema-form-core/README.md), a package without DOM or
React Native code. The web SchemaForm is `useSchemaForm` from it plus the shadcn theme and this library's registry; the
React Native SchemaForm uses the same core with native widgets.

## Helpers

- `createUiSchemaWithResource({ schema, resources, name, extend })`: a uiSchema with `ui:title`, `ui:placeholder` and enum names from a flat resource map keyed `<name>.<path>` (`Form.address.city`, `Form.address.city.ui:placeholder`, `Form.status.ACTIVE`). Objects get a `ui:title` too, which renders as a heading.
- `createSchemaWithFilters`, `bulkCreateUiSchema`, `mergeUISchemaObjects`.
- `createSchemaSections({ schema, uiSchema, sections })`: a flat schema in titled sections, with `nest`, `flatten` and
  `path` (see [Sections](#sections)).
- `applyFieldDependencies`, `createDynamicSchema`, `getActiveRuntimeRequirements`, `applyRuntimeRequirements`, `createRuntimeValidator` for using the dependency rules outside the component.
- `customPasswordValidate` for "the two passwords match".
- `EMPTY_GUID`, and `isValueEmpty` (treats `""`, whitespace, `null`, `undefined` and the empty GUID as empty).

## Upgrading to 0.5.0

- **Schema stripping is opt-in.** Before 0.5.0 every `additionalProperties` and `extraProperties` key was deleted from the schema. Schemas generated by ABP use both: `additionalProperties: false` now rejects extra keys in `formData` (a detail DTO passed into an update form), `extraProperties` renders as a field, and a `ui:order` without `"*"` throws when it meets one. To keep the old behaviour, pass `stripSchemaKeys={LEGACY_STRIP_SCHEMA_KEYS}`, or set it once in an app-level wrapper.
- **Nested object titles render.** An object with a `title` or `ui:title` (including the ones `createUiSchemaWithResource` adds) gets a heading. Hide one with `ui:label: false`.
- **Read-only forms are read-only** for every SchemaForm widget, and forms with a date no longer call `onChange` when they load.
- **RJSF 6.11** (from 6.1): number fields in comma-decimal locales such as `tr-TR` are text inputs that accept a comma; `customValidate` and `transformErrors` must be pure and may run more than once.

## Common mistakes

- `ui:className` (singular) does nothing; RJSF reads `ui:classNames`.
- `ui:field` / `ui:widget` naming something you did not register: RJSF ignores an unknown field and throws for an unknown widget.
- Expecting `ui:required` to validate. It only marks the field; put the field in the schema's `required`.
- Side effects in `customValidate` or `transformErrors` (setting state, calling APIs). RJSF 6.11 may call them several times per change.
- A `ui:order` list that misses a property and has no `"*"`: RJSF throws.
- Hard-coded English in a localized app: pass `ui:submitButtonOptions.submitText`, `languageData` for the comboboxes, `ui:placeholder`s, `ui:options.labels` for the password, phone, date and select widgets and for table-mode arrays, and `addButtonLabel` / `removeButtonLabel` for `CustomStringArrayWidget`.
