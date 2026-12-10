# InlineColorPicker

`InlineColorPicker` from `@ayasofyazilim-clomerce/ui/aria/inline-color-picker` is a colour picker built on React Aria: a saturation/brightness area, a hue slider and a hex field, all in place (no popover). The value goes in and out as `#rrggbb`.

## When to use

- Choosing a single brand or accent colour inside a panel, sheet or form.
- Anywhere a popover picker is awkward, such as inside a modal sheet on phones.

## Minimal example

```tsx
import { InlineColorPicker } from "@ayasofyazilim-clomerce/ui/aria/inline-color-picker";

const [color, setColor] = useState("#14213d");
<InlineColorPicker value={color} onChange={setColor} />
```

## Props

| Prop | Default | Purpose |
| --- | --- | --- |
| `value` | required | Current colour, `#rrggbb` |
| `onChange` | required | Called with `#rrggbb` in lower case, only when the hex actually changes |
| `labels` | English, see below | Partial override of the visible and aria texts |
| `testIdPrefix` | `"color-picker"` | Test ids are `<prefix>-area`, `<prefix>-hue` and `<prefix>-hex` |
| `className` | none | Extra classes on the group wrapper |

## Labels

| Key | Default | Used for |
| --- | --- | --- |
| `label` | "Colour" | Visible title of the `role="group"` wrapper |
| `area` | "Saturation and brightness" | `aria-label` of the area |
| `hue` | "Hue" | `aria-label` of the hue slider |
| `hex` | "Hex" | Label of the hex field |

## Notes

- Hex in and out. Internally the picker keeps the colour in HSB, so the hue survives when the colour passes through black or grey. It only adopts a new `value` when that differs from its current hex.
- The hex field accepts 3- and 4-digit hex as well as 6 digits and expands them (`#1234` gives `#112233`; the alpha is ignored, the picker is always opaque). Anything else is rejected when the field loses focus, and the field shows the current colour again.
- React Aria words its channel names (the area's and slider's value text) itself, from the app's `I18nProvider` locale.

## Common mistakes

- Expecting `onChange` on every drag step. It fires only when the rounded hex changes.
- Passing `#rgb` or a named colour as `value`. Use `#rrggbb`.
