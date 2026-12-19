# ScreenSnip

`ScreenSnip` from `@ayasofyazilim-clomerce/ui/custom/screen-snip` is a full-screen view over a frozen picture of the
screen. The person drags over the part to keep, adjusts it, and uses it as it is or draws on it. It answers with a
cropped canvas. It is a client component.

It takes a canvas and makes no capture itself, so it can be tested and reused with any source. The capture is in
`@ayasofyazilim-clomerce/ui/lib/screen-capture`; [Feedback image tools](feedback-image-tools.md) joins the two.

## Minimal example

```tsx
import { ScreenSnip } from "@ayasofyazilim-clomerce/ui/custom/screen-snip";
import { grabScreenFrame } from "@ayasofyazilim-clomerce/ui/lib/screen-capture";

// In a click handler, before any `await`:
const frame = await grabScreenFrame(); // canvas, or null when the picker was closed

<ScreenSnip
  frame={frame}
  onDone={(result) => {
    if (!result) return; // cancelled
    result.canvas; // the chosen part, at the frame's own resolution
    result.action; // "use" or "draw"
  }}
/>;
```

## What it does

- **Choosing.** Drag over the picture to make an area. Eight handles resize it, dragging inside moves it, and its size
  in the picture's own pixels is shown beside it. A drag shorter than a few screen pixels is a click and makes no area.
  **Use whole picture** chooses all of it; **Select again** throws the area away.
- **Keyboard.** The picture is the first thing focused. The first arrow key makes an area in the middle (half the
  picture each way); arrow keys then move it by 1% of the long side, Shift with an arrow key makes it bigger or smaller
  from the bottom-right corner, and Enter uses it as it is. Esc cancels.
- **Answer.** `onDone` is called once: `{ canvas, action }` or `null`. `action` is `"use"` or `"draw"`; with
  `allowDraw={false}` only `"use"` is offered.
- **Crisp.** The crop is taken from the frame at its own resolution, not from what is shown on the screen.
- **What is in the picture.** The frame is whatever the browser captured. Hiding anything that must not be seen (the
  feedback tool hides its own panel) is done before the frame is taken, by the caller.

## Props

| Prop | Default | Purpose |
| --- | --- | --- |
| `frame` | required | The frozen picture. Keep it until `onDone`. |
| `onDone` | required | `(result: { canvas, action } \| null) => void`, called once. |
| `allowDraw` | `true` | Offer **Draw on it**. Turn it off when no editor is available. |
| `labels` | English | `Partial<ScreenSnipLabels>`; every text, exported as `DEFAULT_SCREEN_SNIP_LABELS`. `size` is a template (`{0}` width, `{1}` height). |

## Capturing

`@ayasofyazilim-clomerce/ui/lib/screen-capture` is the browser part: `openScreenStream()` (call it in the click handler
before any `await`; `null` when the picker is closed), `frameFromStream(stream)` (one frame after the picture has
settled; stops every track whatever happens) and `grabScreenFrame()` for both. `isScreenCaptureSupported()` and the hook
`useScreenCaptureSupported()` (`@ayasofyazilim-clomerce/ui/hooks/use-screen-capture-supported`, false on the server and
while hydrating) say whether to offer it.

## Look

The page behind is dimmed; the bars use theme tokens, so light and dark both work.

## Common mistakes

- Opening the picker after an `await`: the browser refuses (`InvalidStateError`).
- Calling `getDisplayMedia` with `min` or `exact` constraints: it throws a `TypeError`. The module asks for ideal sizes
  only.
- Forgetting that a shared tab's own page is in the picture: hide anything that must not be seen before the frame is
  taken.
