# Plan: the date picker says when its box holds no complete, real date

Status: approved by an independent review on 2026-12-26 (version 3, with conditions that are worked in below).

## Goal

A form never saves a day the user does not see. When the box is empty, half typed or was corrected by the picker, the
app is told, and `SchemaForm` does not submit without a word. The grid and the other users of the picker follow in PRs of
their own (see "Order of work"); until then they stay as they are, except that a
date with a time and a year from 0 to 99 is no longer moved to 19xx, in the grid's date-time cell too.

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

## Approach (PR 1: the picker and SchemaForm)

### 1. `DatePicker`: a new optional callback

```ts
export type DateEntryStatus =
  | "empty"       // no part is filled
  | "incomplete"  // a part is missing, or the Gregorian year is below 1000
  | "impossible"  // every part is filled, but the day does not exist (31 February); only while the field has the focus
  | "adjusted"    // the picker corrected an impossible day when the field was left
  | "complete";
export type DateEntry = {
  status: DateEntryStatus;
  /** What the box shows, as shown ("31/02/2026"). */
  text: string;
  /** With `adjusted`: what it showed before the correction. */
  typedText?: string;
};
onEntryChange?: (entry: DateEntry) => void;
```

- **Reading it.** `DateInput` has no slot of its own, so the reader sits in our `DateSegment` wrapper, in the first segment
  only, and reads `DateFieldStateContext` (date) or `TimeFieldStateContext` (time). It hands the parts to the picker
  through a private context; nothing is added to the public `DateInput` or `DateField`.
- **The year rule** uses the picker's own value, which is Gregorian, never the segment's text (Japanese and ROC years are
  short).
- **`adjusted`** cannot be told from the state alone: 31/02 and three times ArrowDown gives the same 28 February by the
  user's own hand. The correction only ever comes inside the field's blur event. The picker marks that event (a capture
  handler on the group sets a flag, removed when the event is over). A box that goes from `impossible` to complete because
  of that event is `adjusted`, **whether or not a value is reported**: react-aria reports none when the corrected day is
  the stored one (28/02 stored, 29/02 typed). It stays until the user changes a part or picks a day in the calendar, also the same day.
- **Reported when it changes**, never on mount. Value and status belong to the same user action, but their order is not
  promised, and the docs say so: an app that saves reads both when it saves.
- **`onClear` keeps its rule.** Passing `onEntryChange` changes nothing else: without `onClear` a fully cleared box still
  goes back to its last date, and then reports `complete` for it.
- **With `useTime`** an emptied part of the time is `incomplete`. An empty date-time picker starts at 00:00, so it is
  `empty` while the date part is. A fully cleared time goes back to the last time, as now.
- `onChange` with `useTime` builds the year with `setFullYear`: 20 is no longer 1920.
- **No message in the picker.** Version 1 put a line under the box. It moved the Save button between press and release,
  and the click was lost (seen in Chromium); it would also have broken the grid filter's layout. The app or `SchemaForm`
  shows the text.

### 2. `SchemaForm`: no submit with an unfinished date

**One store per form** holds an entry per mounted date widget: keyed by widget instance, with its path (from a context that
`TrackedSchemaField` sets, so rows that move keep their entry), its `DateEntry`, and whether its error is shown.

**On a submit** (button, Enter, `form.submit()`), before RJSF handles it:

| Entry | What happens |
|---|---|
| `incomplete`, `impossible` | its error is shown and the submit is blocked, every time |
| `adjusted`, not shown yet | its error is shown and the submit is blocked |
| `adjusted`, already shown as `adjusted` | the user has seen it: the entry becomes `complete` and the submit goes on |
| `adjusted`, but what was shown is an `impossible`, an `incomplete` or an earlier correction | counts as not shown yet: blocked once more, now with its own text |
| `empty`, `complete` | as today (`required` handles an empty one) |

- **Where:** RJSF's `tagName` prop. SchemaForm passes a small form component that asks the store first and then calls
  RJSF's own `onSubmit`; a caller's `tagName` is rendered inside it. No extra element, so the markup stays the same. The
  component passes the `ref` on (`form.submit()` needs it), ignores a submit whose `target` is not its own form (a form in
  a dialog inside it bubbles through React), and keeps its identity when the caller's `tagName` is written inline (the
  `deepEquals` way of `ServerErrorsProvider`).
- **A double click on Save** is one action: a submit less than 500 ms after the last blocked one is
  blocked again. Counted from the last one, so a held Enter key does not pass; it ends once the user pauses.
- **How it blocks:** through `extraErrors`, which SchemaForm already merges for server errors, with
  `extraErrorsBlockSubmit` true only while such an error is shown. RJSF validates in a state updater, which runs with the
  props of that same render, so its own errors, a caller's `extraErrors` and `customValidate`, and `onError` all work as
  they do now, in one pass. This makes the error tree itself, so a new array row without a node cannot throw.
- **With `noValidate`** RJSF ignores all errors. The form component then stops the submit itself while an entry blocks, with
  `preventDefault()`, or the browser would post the form. The error is still shown; `onError` is not called, as always in
  that mode.
- **How it clears:** the store takes a new status at once, but the form's errors follow only after the new value has
  reached the form: when RJSF reports the change, with a timer only for a change it does not report. Changed in the same event, RJSF takes the old `formData` back for a moment,
  `useExternalValueKey` sees an outside change, and the picker is mounted anew: the focus is lost and `adjusted` with it.
  A submit, on the other hand, updates the errors at once. When the entry is `empty` or `complete` its error goes, and
  RJSF re-reads `extraErrors` by reference. It does not depend on the value changing (the same month typed again), on `formData` being
  controlled, or on live validation.
- **Array buttons:** RJSF keeps the errors it is handed in an array operation, so `TrackedSchemaField` takes the date errors
  out first, as it does with server errors (`withoutServerErrors`).
- **No layout shift:** an error appears, and its text changes, only on a submit, never on blur. A shown "is not a date"
  stays as it is when the field is left, until the next submit.
- **Clicking Save right after typing 31/02:** the click blurs the field, the box shows 28/02, the submit is blocked, and
  the field says so. A second click saves 28 February.
- **Focus** goes to the first part of the first unfinished date, only when date errors are the only errors of that submit.
  (RJSF's `focusOnFirstError` looks for an input with the field's id, which the picker has not.)
- **A widget that unmounts** leaves the store.
- **Texts:** a new form-wide prop `dateEntryLabels` and the same keys on `ui:options.labels`, a string or a function of the
  entry. Defaults: "Enter the whole date, or clear it.", "{typed} is not a date. Enter another day." and "{typed} is not a
  date, so it was changed to {date}. Check it and save again.". `{typed}` and `{date}` are the texts the box showed. Not
  `errorMessages`: its keys are schema keywords, and it is the core package's, which would need its own release.
- The error has the field's normal place, so `aria-describedby` and the red state come from the existing `WidgetAria`.
- A caller's own `date` widget is not affected.

### As built

- **An error clears at the edit**, in `TrackedSchemaField`, like a server error; the timer is only for a change the form does
  not report. Since #1374 `useExternalValueKey` waits out the moment in which RJSF has the old `formData`, so the picker is
  not mounted anew. Cleared later, the app's `onChange` would still carry the error, and a Save button that is off while there
  are errors would stay off.
- **The correction is recognised by who leaves the box**, not by a flag for the length of the event: React may render only after
  the event. A blur that takes the focus out of the date while it is `impossible` marks it, and what the date shows next
  decides.
- **A changed time does not end `adjusted`**, only a changed date does (the plan said "a part"): the user types the date, then
  the time, then saves, and would never be asked. Once asked, another time does not raise the question again.
- **A disabled or read-only date does not block:** the user could not correct it. One that is locked while half typed is
  mounted anew, so the box shows the date the form sends.
- **An entry survives React hiding the form** (`Activity`, `Suspense`): it is reset by a new picker, not by the effect.
- **A caller's `tagName`** is read when RJSF renders its form element, as without our component, so a new one is taken when it
  was before.
- **The focus** goes to the missing part, else to the first, and is left alone with a caller's `focusOnFirstError` function.
- **`incompleteDateTime`** is a text of its own for fields with a time.
- **The half second counts from when the errors appear**, not from the click: on a slow page a double click took longer.
- `entry.text` is without the invisible direction marks React Aria puts around a time.

## Order of work

0. **First, a PR of its own:** a server error on a date field mounts the picker anew when the user types in it. The focus is
   lost, and an `adjusted` would be lost with it, so this fix has to be in `main` before PR 1.
1. **PR 1:** the picker's callback and SchemaForm.
2. **The grid**, on its own: a cell that is unfinished must withhold the change it already sent, and must block the row's
   save (`saveEditingRow` does not look at cell errors today). Its own plan. Until then the grid passes no callback and
   behaves as it does now, faults included; the changelog says so.
3. **`DateRangePicker`, the filters, tanstack-table's editor, and `onCommit`.**
4. **The accessible name** read twice with a visible label: a small PR with its own Changed entry.
5. **One message per field:** hide `required` beside a date error. Only looks, and not sure it can be done.

## Reuse and custom code

- Reused: react-aria's state and blur handling, RJSF's `tagName`, `extraErrors` and `extraErrorsBlockSubmit`, the field
  tracking of the server errors.
- Custom: the reader and the store, about 80 lines each. No new dependency.
- Rejected: finding segments by role (iOS uses `textbox`); stopping the blur event so react-aria cannot correct (relies on
  internals and stops its validation too); reporting null for a half-typed date (existing apps would lose the day while
  the user types); `customValidate` for the errors (throws in a new array row, does not clear by itself, skipped with
  `noValidate`).

## Tests (written first, seen failing on `main`)

- **Picker:** each row of the table above as a status sequence; with and without `useTime`; StrictMode; nothing on mount;
  31/02 with ArrowDown is `complete`, not `adjusted`; stored 28/02, ArrowUp, blur is `adjusted` without
  a value; blur is `adjusted` with both texts; a calendar pick after it, also of the
  same day; a Japanese-calendar locale is not `incomplete`; year 20 with `useTime` is year 20; `onClear` unchanged with
  the callback.
- **SchemaForm:** half-typed day blocked, on an optional field too; `adjusted` blocked once, then sent; two adjusted dates
  block once together; `adjusted` after a shown `impossible` blocks once with its own text; a double click and a held Enter do not save;
  a second correction after a shown one blocks again; `incomplete` shown, then 31/02 and Save; a server error on the date, then
  31/02 and Save;
  the picker's element and the focus stay when a shown error clears (plain, StrictMode, controlled, no `formData`); a form
  in a portal inside the form changes nothing; an array button leaves no stale date error; Save clicked right after typing; the same month typed again clears the error; without `formData`;
  `liveValidate`; `noValidate`; `form.submit()`; a new array row, and a row removed above the date; a caller's
  `extraErrors`, `customValidate`, `tagName` and `onError`; server errors together with a date error; an emptied optional
  date is sent; texts replaceable; the unchanged-markup tests stay green.
- **Browser:** Chromium with real typing; a press on the top edge of Save; light and dark; 390 px; `en` and `tr`.

## Known limits

- `form.validateForm()` called by an app does not count a half-typed date that no submit has shown yet, so an app that saves
  its own `formData` after it must use `onEntryChange` or a submit. After a submit showed `adjusted`, it returns false until
  the next submit or edit. Both go into the docs and the changelog.
- `reset()` leaves a half-typed box as it is today when the value did not change; the form then still blocks, and the box
  shows why.
- Not covered: a screen reader, a real phone, Safari, Firefox; the computer's zone in `useTime` values is as it was.

## For the changelog

- An app's test that submits twice at once needs a pause or a mocked clock, and may see "not wrapped in act" when an error
  clears a moment after the change.

## Risks

- A form that saved an old day by accident is now blocked with an error. That is the fix; it goes under Changed.
- `DateFieldStateContext` is public, but its shape can change with a major version; the tests cover what is read.
