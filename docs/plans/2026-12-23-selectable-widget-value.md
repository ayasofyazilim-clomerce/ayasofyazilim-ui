# CustomSelectableWidget follows the form value

Status: approved after review: **the selection (section 3) ships in this PR, with the documented `formContext` rule.** Passing new items to a mounted widget is the next PR (section 10). Branch `fix/schema-form-selectable-value`. RJSF 6.11.1.

## 1. Goal and acceptance criteria

1. The chips show the form value, whatever `defaultValue` says. An empty list shows nothing.
2. No key leaves the form value unless the user removes it (or, with `singular`, replaces it).
3. An item only in `defaultValue` keeps its label and lock. New `options` and `defaultValue` (labels, locks) show when a `formContext` value changes with them; without that they are ignored, as today.
4. Unchanged: no remount on the widget's own change, `disabled` / `readonly`, focus, and `Selectable` on its own.

## 2. Context

`src/custom/schema-form/widgets/selectable.tsx` seeds `Selectable` with `defaultValue ?? valueAsOptions` and remounts it, by a `key`, when the value changes from outside.

| # | Bug | Cause |
|---|---|---|
| 1 | `defaultValue` [A,B], refreshed value [C,A,B]: chips A, B; removing A sends [B] | The remount seeds from `defaultValue` |
| 2 | The list changes elsewhere: the chips stay old | The same |
| 2a | With the factory called in render, a remount goes back to `defaultValue` while the form holds the edits | The same, when RJSF takes the new component (below) |
| 3 | A key that is not in `options` is not shown, and the next edit drops it | Only `options` are searched |
| 4 | New `options` or `defaultValue` are ignored: late options, a new lock. **Not fixed here:** the docs state the `formContext` rule | RJSF keeps the first widget (below) |

**When RJSF takes a new widget.** Its `deepEquals` treats all functions as equal (`utils/lib/deepEquals.js:13`), and `Form` keeps the old registry when the new one is "equal" (`core/lib/components/Form.js:430`).

| Change | Effect |
|---|---|
| New functions in `widgets`; `disabled`; `extraErrors`; new form data | Old widget stays, with its old options |
| `formContext` or schema changes by value | New widget, remount |
| Function directly in `ui:widget` | New widget when the data changes |

`useMemo` around the factory does not help with bug 4: the memo's new widget is ignored too.

**What the widget gets as value.** `ArrayField` reads `formData: items = []` (`core/lib/components/fields/ArrayField.js:140,148`), so a missing array and `[]` look the same. `null` arrives as `null`. A missing value of another type arrives as `undefined`. A `defaultValue` shown for a missing value is not submitted until the first edit.

## 3. Approach

| Value | Selection |
|---|---|
| an array, also `[]` or missing | its keys, in its order, each once |
| `null` | nothing |
| `undefined` or another non-array | `defaultValue`, as today |

Showing `defaultValue` for `[]` would bring back bug 2 for an emptied list. Both apps asked confirm that no form is meant to rely on it.

The reviewer's design is taken: `Selectable` works on keys, and a Map finds each key's item. `Selectable` itself does not change.

- `Selectable<unknown>` holds the **original values** from the form, with `getKey: String`. So 1 and `"1"` match and never show twice, and the form gets back what it held. A new pick sends what the app's `getKey` returns.
- Item lookup, by `String(key)`: **`defaultValue`, then `options`, then search results.** `defaultValue` first, because only its item may carry the record's lock.
- A key without an item shows as a removable chip with `String(key)`, and is still sent. Hiding it would send something the user cannot see.
- **A locked key with no item anywhere shows unlocked**, because `getDisabled` needs the item. Locking all unknown keys would make them impossible to remove. The server must enforce locks anyway.
- `singular` needs nothing extra: a pick replaces everything.

**Search results** go in a Map in the factory closure. One factory used by two fields or forms shares it. That affects labels only, never a selection: both use the same `getKey` and `getLabel`, and `defaultValue` and `options` win over it. It outlives a remount and grows with what was searched. It fills only from `onSearch`, which does not run during a server render, so requests share nothing. A widget made anew has an empty Map: a picked search result may then show its raw key, and is still sent.

### New items: the `formContext` rule (bug 4)

RJSF takes a new widget when a `formContext` value changes. An app whose items load or change at run time puts something that changes with them in `formContext`, for example the list itself. The widget is then mounted anew with the new items, and the selection comes from the form value, so no edit is lost. An open list closes. Without the rule, new items are ignored, also with `useMemo`.

### Cases

`options` = A, B. L is locked. X is in no list.

| Form value | `defaultValue` | Chips today | Chips after | Next edit sends |
|---|---|---|---|---|
| [C,A,B], C in `options` | [A,B] | A, B | C, A, B | remove A: [C,B] |
| [B] | [A] | A | B | add A: [B,A] |
| [A,B], new widget through `formContext` | [A] | A | A, B | remove A: [B] |
| [], missing array or `null` | [A] | A | none | add B: [B] |
| `undefined`, not an array field | [A] | A | A | add B: [A,B] |
| [L,A] | [L] | L | L (locked), A | remove A: [L] |
| [X,A] | none | A | X (raw), A | add B: [X,A,B] |
| [X,A] | [X] | X | X (label), A | remove X: [A] |
| [B], B arrives in `options` later, with a `formContext` change | none | none | B (raw), then its label | add A: [B,A] |
| [1], `getKey` gives `"1"` | none | none | its label, once | add A: [1,"A"] |
| [X], `singular` | none | none | X (raw) | pick A: [A] |

## 4. OSS used

RJSF's `deepEquals`, through the existing `useExternalValueKey`, and lodash's `uniqBy` (already a dependency). No new dependency.

## 5. Custom code (approved)

About 50 changed lines in one file. Checked: `Selectable`'s props and RJSF's option helpers, which only know schema enums.

No new prop or public API.

## 6. Files

| File | Change |
|---|---|
| `src/custom/schema-form/widgets/selectable.tsx` | The selection |
| `src/test/schema-form-selectable-value.test.tsx` | Tests |
| `docs/components/schema-form.md` | The factory example (lines 249-264) moves to module level, with a note for lists loaded at run time: `useMemo` needs the `formContext` rule too, because its new widget is ignored. A paragraph on `CustomSelectableWidget`: section 3, and that a function directly in `ui:widget` does not see new items until the data changes |
| `CHANGELOG.md` | In the release PR |

Proposed changelog, **Changed**:

> - `CustomSelectableWidget`: the chips come from the form value, in its order, not from `defaultValue`. They no longer show an old list after a save or a refresh, and an edit no longer drops keys: a key with no matching item shows as a chip with the key itself. `defaultValue` still supplies items, before `options`, so an item that is only there keeps its label and lock. New `options` and `defaultValue` are still ignored while the form is mounted, unless a `formContext` value changes with them. **An array field that is empty, `null` or missing from `formData` shows nothing: `defaultValue` no longer selects anything there. If the field is missing from `formData`, the next edit sends only the new picks, so saved items can be lost. Before you update, fill the field from the record.**

### Tests

Fail today:

1. `shows the form value after a refresh, not the older defaultValue` (then removes A: [C,B])
2. `follows a list that was changed elsewhere`
3. `keeps the user's edits when a formContext change makes a new widget` (factory in render)
4. `still sends a picked search result after a formContext change` (the same)
5. `shows nothing for an empty, null or missing list when defaultValue is set` (three cases; replaces `keeps an explicitly passed defaultValue`)
6. `shows, keeps and removes a key without an item`; also with `singular`
7. `keeps a locked item that is only in defaultValue` (value [L,A])
8. `keeps the label of a picked search result after a refresh`
9. `matches 1 and "1" once and sends the original value`; `keeps the order of the form value`
10. `shows a new label and a new lock after a formContext change`

Guards:

- `takes the lock from defaultValue when options has the same item without it`
- `keeps the list open when the widget reports its own change`
- `shows defaultValue for an undefined value`
- the existing tests

### Other widgets: real, separate fixes

- `select`, multiple: drops unknown keys, and throws on `null`.
- `AsyncComboboxWidget`, multiple: drops unknown keys.
- The other factory widgets also keep their first options (bug 4), by reading. The next PR could serve them too.
- `date`, `phone` and `CustomStringArrayWidget` follow the value.

## 7. Risks

- **Gate for updating: apps fill the field from the record first.** Otherwise the form opens empty and the next edit loses the saved items. One app has a change pending for this; the other still has to check its forms.
- An app that forgets the `formContext` rule keeps old labels, and a newly locked item stays removable. The server must enforce locks.
- Objects in the form value show as one `[object Object]` chip, and the next edit drops the others. Such data does not fit a list of keys.
- An unknown key cannot be picked again once removed.

## 8. Verification

1. Run the new tests on the old widget first: 1 to 10 must fail.
2. The checks in `AGENTS.md`, and the review's probes again.
3. In a consuming app, with the built package: options that load late, with the `formContext` rule; add, save, refresh, remove; a failed save; a locked and an unknown key; light and dark.
4. Independent review of this revision and of the final head.

## 9. Decision

The review approved the selection with the documented `formContext` rule. The context is left out of this PR.

## 10. Next PR: new items without a remount (bug 4)

SchemaForm provides its current `widgets` through a small internal React context, as `ServerErrorsProvider` does for errors. The mounted widget finds the newest function under its name and uses that function's props, so new items show in place. `onSearch` goes through one stable function, or a factory in render would search on every render.

The review ran a trial and found two things the design must cover:

- With an inline factory, search results must come from the **mounted widget's own Map**. The newest function's Map is empty, so picked labels turn into raw keys.
- A plain RJSF `Form` inside a SchemaForm, with a widget of the same name, got the outer form's items. Use the context only when `registry.formContext` has `useTableForArrayFields`, which SchemaForm sets.

`ServerErrorsProvider` deliberately ignores new inline functions; this design does the opposite, so it needs its own reasoning about renders.
