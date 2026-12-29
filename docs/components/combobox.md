# Combobox

`Combobox` from `@ayasofyazilim-clomerce/ui/custom/combobox` is a searchable single-select over a list of objects. This page covers the `freeText` and `emptyContent` props, the accessible names and the focus.

## When to use

- The user may need a value that is not in the list, such as a model name the catalogue does not know yet. Pass `freeText` and the text they type becomes a selectable option.
- Leave `freeText` out when only listed items are valid. The combobox behaves exactly as before.

## Minimal example

```tsx
import { Combobox } from "@ayasofyazilim-clomerce/ui/custom/combobox";

type Model = { id: string; name: string };

<Combobox<Model>
  list={models}
  selectIdentifier="id"
  selectLabel="name"
  value={model}
  onValueChange={(next) => setModel(next ?? null)}
  freeText={{ toItem: (text) => ({ id: text, name: text }) }}
/>
```

## Props

| Prop | Default | Purpose |
| --- | --- | --- |
| `freeText.toItem` | required when `freeText` is set | Builds the item passed to `onValueChange` when the typed text is chosen. It receives the trimmed text |
| `freeText.label` | a function of the typed text; default: Use "text" | Text of the extra option |

The extra option is the last entry of the list. It appears only when the trimmed search text is non-empty and equals no item's `selectLabel` (compared case-insensitively) or `selectIdentifier` (compared exactly). Choosing it calls `onValueChange(freeText.toItem(trimmedText))` and closes the list. When `freeText` is set and the current `value` is not in `list`, the trigger shows that value's own `selectLabel`; without `freeText` it shows the empty text as before.

## Common mistakes

- Leaving `selectLabel` empty on the item built by `toItem`. The trigger shows `String(value[selectLabel])` for a value missing from `list`, so an empty label falls back to the empty text.
- Hardcoding the English default in a localized app. Pass `freeText.label`.
- Returning an item from `toItem` whose `selectIdentifier` collides with a listed item.

## Nothing to list

`searchResultLabel` is the text shown when a search finds nothing. `emptyContent` replaces it with your own content, such as a link to the page that manages the list. It also shows when `list` is empty.

```tsx
<Combobox<Model>
  list={models}
  selectIdentifier="id"
  selectLabel="name"
  emptyContent={
    <a href="/models" target="_blank" rel="noopener noreferrer">
      Manage list
    </a>
  }
/>
```

It takes a node, or a function of the trimmed search text: `emptyContent={(search) => ...}`. The text is `""` when nothing was typed, and also when only spaces were.

- The content sits below the list in a `role="status"` element, so a screen reader speaks it when a search finds nothing. When the list is empty on opening, the search box is described by it instead.
- Prefer a fixed, short text. Text that repeats the search is spoken again on every key.
- With `freeText` the content shows until something is typed (an empty list, or only spaces), as the typed text is itself an option.
- The content does not scroll, so keep it short.
- `null` falls back to the text. `false`, `""` or a function that returns `null` leaves an empty box.
- `Enter` on a link or button in the popup works as usual and picks nothing. Give a `<button>` `type="button"`, else it submits the form around the combobox.
- A link or button inside `customItemRenderer` must also stop its own click (`event.stopPropagation()`), else the item is picked too.

`CustomComboboxWidget` takes the same `emptyContent`.

`MultiSelect` takes it too, and shows it instead of `emptyText` when `options` is empty or no option matches the search.

## Focus

Opening the list focuses the search box. On a narrow screen with a touch pointer (`(pointer: coarse)`) the drawer panel takes the focus instead, so that the phone's keyboard does not cover the list. Closing gives the focus back to the trigger.

## Accessible names

- `label` names the trigger through `aria-labelledby`, so `getByRole("combobox", { name: "Country" })` finds it. On a narrow screen the trigger is a button named after the label and the current value. The required asterisk is hidden from assistive technology; the desktop trigger carries `aria-required` instead.
- Each `link` entry takes a `label`, the accessible name of its icon. It falls back to `tooltip`, then to the English default "Open". Pass it translated in localized apps.
