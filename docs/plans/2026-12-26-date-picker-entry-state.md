# Plan: the date picker says when its box holds no complete, real date

Status: draft, waiting for an independent review.

## Goal

A form never saves a day the user does not see. When the box is empty, half typed or was corrected by the picker, the
app is told, and `SchemaForm` does not submit without a word.

## What happens today (0.23.0)

Reproduced in jsdom, starting from 31/12/2026; the first row was also seen in Chromium (day only) and Edge on 0.18.0.

| The user | The box | What the app gets |
|---|---|---|
| types month 02, leaves the field | 31/02/2026, then 28/02/2026 | nothing while typing, then 28 February |
| Backspace twice on the day | dd/12/2026 | the 3rd, then nothing |
| Backspace twice on the year | 31/12/20 | year 202, then 20 (`onCalendarDateChange` 0020; `onChange` with `useTime` 1920) |
| clears every part, app without `onClear` | the 3rd comes back | the 3rd |
| clears every part, app with `onClear` | empty | the 3rd, then `onClear` |

## Cause

- `useDateFieldState` (react-stately 3.51.0) calls `onChange` only for a complete and valid date, and with null only when
  every part is cleared. All else changes an internal display value that no prop reports.
- On blur, `useDateField` calls `state.confirmPlaceholder()`: a complete but impossible date is constrained and
  reported. No prop turns that off. If our handler ignores that date, the box falls back to the value before it (31
  December), which is worse.
- `new Date(year, …)` maps the years 0 to 99 to 1900 to 1999.
- Our `onChange` ignores null without `onClear`.

`DateFieldStateContext` (public in react-aria-components) holds each part (`segments[].isPlaceholder`) and the value,
so the state can be read without parsing text or finding elements by role.

## Approach

### 1. `DatePicker`: a new optional callback

```ts
export type DateEntryStatus =
  | "empty"       // no part is filled
  | "incomplete"  // a part is missing, or the year is below 1000
  | "impossible"  // every part is filled, the day does not exist (31 February), the field has the focus
  | "adjusted"    // the picker corrected an impossible day when the field was left
  | "complete";
onEntryStatusChange?: (status: DateEntryStatus) => void;
```

- Reported when it changes, not on mount. A small reader inside `DateInput` takes it from `DateFieldStateContext`; it
  reaches the picker by a private context, so `DateField`'s public props stay.
- The reader reports in a layout effect. Order for the app: the status arrives in the same commit as the value.
- `adjusted` stays until the user changes the date or empties a part.
- With `useTime`, an emptied part of the time counts as `incomplete` too. The time field reads its own state.
- An app that passes the callback and no `onClear` gets `empty`, and the box stays empty. With neither, the old date
  still comes back as today.
- **The picker shows the correction** itself, under the box, with `role="status"`: "31 February does not exist. Changed
  to 28 February." Text by `translations["DatePicker.adjusted"]`, with `{from}` and `{to}`. Always on, also without the
  callback: this is the silent change users reported. In the grid's cell editor there is no room, see 3.
- `onChange` with `useTime` builds the year with `setFullYear`, so year 20 is no longer 1920.
- With a visible `label`, a passed `"DatePicker.label"` is ignored, in the single and the range picker.
- `onChange`, `onCalendarDateChange` and `onClear` fire when and with what they do now, except that year.

### 2. `SchemaForm`: no submit with an unfinished date

- The date and date-time widgets report their status to a small store the form owns, under the field's path
  (`TrackedSchemaField` already knows it). A field that unmounts leaves the store.
- SchemaForm wraps `customValidate` and adds an error at each path whose status is `incomplete` or `impossible`, or
  `adjusted` and not yet seen. RJSF then marks the field, focuses it as it does for others, and does not call `onSubmit`.
  It also runs for `form.validateForm()`.
- `adjusted` blocks **once**: after `onError` has shown it, the next submit goes through. A click on Save blurs the field
  first, so without this 28 February would be sent by the same click.
- `empty` stays as today: the field's emptyValue, so `required` handles it.
- The form's value is not changed for an unfinished date. The error clears on the next complete or empty status.
- Texts: three optional keys on `ui:options.labels` (`incomplete`, `impossible`, `adjusted`) and the same three on a new
  form-wide prop `dateEntryLabels`, English defaults. Not `errorMessages`: its keys are schema keywords, and it belongs to
  the core package, which would then need its own release.
- A caller's own `date` widget is not affected.

### 3. Grid cell editor

- `cell-renderer.tsx` saves on blur. It listens to the status: for `incomplete` and `impossible` it shows its validation
  error and saves nothing new; for `adjusted` it shows the message as its error text while the corrected day is kept.
- Whether a cell's validation error also blocks the row's save is checked first; if it does not, that is part of this
  step.

### Left for a second PR

`DateRangePicker` (same state per field), the filter editors, tanstack-table's editor, and an `onCommit(day | null)` on
Enter, blur and a calendar pick (asked for by an app that loads data by day).

## Reuse and custom code

- Reused: react-aria's state and its blur handling, RJSF's `customValidate`, the existing field tracking.
- Custom: the status reader, the status store (about 60 lines each at most) and the message. No new dependency.
- Rejected: finding segments by role (iOS uses `textbox`); stopping the blur event so react-aria cannot correct
  (relies on internals and also stops validation); reporting null for a half-typed date (existing apps would lose the
  day while the user types).

## Tests (written first, seen failing on `main`)

- Picker: every row of the table; with and without `useTime`; StrictMode; nothing on mount; status order against the value;
  `ArrowUp` and a calendar pick after `adjusted`; a non-Gregorian calendar locale (`th-TH`, year 2569) is not
  `incomplete`; the message's text replaceable; accessible name with a visible label.
- SchemaForm: submit blocked for a half-typed day, optional field too; blocked once for `adjusted`, sent the second time
  with 28 February; a click on Save right after typing; `liveValidate`; a caller's `customValidate` and server errors
  still work; a date in an array row that is removed; reset clears the state; an emptied optional date submits.
- Grid: a half-typed day is not saved.
- Browser: Chromium with real typing, light and dark, 390 px, `en` and `tr`.

## Risks

- The message adds a line under the box when a day is corrected: only then.
- A form that was saved with an old day by accident is now blocked with an error. That is the fix; it goes under Changed.
- `DateFieldStateContext` is public, but its shape can change with a major version; the tests cover what we read.

## Not covered

A screen reader, a real phone, Safari and Firefox. The computer's zone in `useTime` values is as it was.
