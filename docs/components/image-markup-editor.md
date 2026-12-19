# ImageMarkupEditor

`ImageMarkupEditor` from `@ayasofyazilim-clomerce/ui/custom/image-markup-editor` is a dialog for drawing on a picture:
pen, arrow, rectangle, ellipse, text and a solid **Hide** box, in four colours, with undo. On **Done** it hands back a
new canvas the size of the picture with the marks on it. It is a client component.

It knows nothing about files or uploads: it takes a decoded picture and returns a canvas. [Feedback image
tools](feedback-image-tools.md) puts it to work for the feedback launcher; use it directly for any other "draw on this
picture" need.

## Minimal example

```tsx
"use client";

import { ImageMarkupEditor } from "@ayasofyazilim-clomerce/ui/custom/image-markup-editor";
import { encodeImage } from "@ayasofyazilim-clomerce/ui/lib/encode-image";
import { loadImage } from "@ayasofyazilim-clomerce/ui/lib/load-image";

const picture = await loadImage(file); // upright, at most 4096 px on the long side

<ImageMarkupEditor
  source={{ image: picture.image, width: picture.width, height: picture.height }}
  onSave={async (canvas) => {
    const blob = await encodeImage(canvas, { type: file.type });
    await keep(blob); // if this throws, the editor says so and keeps the drawing
  }}
  onCancel={() => picture.close()}
/>;
```

## What it does

- **Tools.** Pen (free line), Arrow, Rectangle, Ellipse, Text and Hide. Rectangle is chosen first. Line width and text
  size follow the picture's size, so a mark looks the same on a small picture and a 4K one.
- **Hide is solid.** A Hide box is baked into the pixels as opaque black: what is under it is gone from the saved
  picture. It has no colour, so the colour choice is off while Hide is the tool.
- **Text.** Click where the text goes and type. Enter puts it on the picture, Shift+Enter starts a new line, Esc
  drops it. Leaving the box or choosing Done also puts it on. The text has a light or dark edge so it reads on any
  background.
- **Undo** takes back the last mark (button, or Ctrl/Cmd+Z). A stray click smaller than a few pixels draws nothing.
- **Opaque result.** The canvas is painted white first, so a picture with transparent parts saves as a JPEG without
  turning black.
- **Wide and narrow.** On a wide screen it is a centred dialog with the tools in a row on top. Narrower than
  `breakpoint` it is full screen: Cancel, the title and Done on top, the tools at the bottom.
- **Busy while saving.** Done shows **Saving…** and the dialog cannot be closed until `onSave` settles. If `onSave`
  throws, `labels.saveFailed` is shown and the drawing is kept for another try.
- **Esc** closes a half-finished text or keyboard shape first; with nothing half-finished it is Cancel. A click outside
  does not close the editor, so a stray click does not throw a drawing away.

## Keyboard and touch

The picture is one tab stop. Arrow keys move a cross by 1% of the long side (Shift: five times as far); **Enter** or
**Space** starts a rectangle, arrow or ellipse and the next one finishes it; for Text it opens the text box at the
cross. Pen needs a pointer (mouse, pen or finger). A second finger touching down cancels the shape being drawn.

## Props

| Prop | Default | Purpose |
| --- | --- | --- |
| `source` | required | `{ image, width, height }`: a decoded picture (a canvas, an `ImageBitmap`, a loaded `<img>`). Keep it until the editor has closed. |
| `onSave` | required | `(canvas) => void \| Promise<void>`. Make the file here; a rejection keeps the drawing. |
| `onCancel` | required | Cancel, Esc, or closing. The picture is not changed. |
| `open` | `true` | |
| `tools` | all six | The tools shown, in order. |
| `colors` | red, yellow, blue, black | `{ value: "#rrggbb", label }[]`. The labels are the colours' accessible names, so translate them. |
| `initialTool` | `"rectangle"` | |
| `labels` | English | `ImageMarkupEditorLabelOverrides`: any text may be left out, and `tools` and `hints` may name just some tools; see below. |
| `breakpoint` | `768` | Narrower than this many pixels the editor is full screen. |

## Texts

Every text is a prop with an English default, exported as `DEFAULT_IMAGE_MARKUP_EDITOR_LABELS`. `tools` and `hints` are
records keyed by tool (`pen`, `arrow`, `rectangle`, `ellipse`, `text`, `hide`); pass only the ones you replace. `size`
is a template: `{0}` is the width and `{1}` the height. The colours' names are in the `colors` prop, not in the labels.

## Layout

The dialog is as wide as `min(80rem, 100vw - 2rem)`. Where it is narrower than 72rem (about 1150 px) the tool names are
hidden and the toolbar shows icons only, so it stays on one row; each tool keeps its name as its accessible name and as
its tooltip. Narrower than `breakpoint` the editor is full screen and the tools sit at the bottom with their names under
the icons. Where the editor shows "Saving…" the toolbar does not change size.
`canvasHelp` is read with the picture's name and explains the keyboard.

## Look

Theme tokens only, so light and dark both work. The canvas keeps its own opaque background behind the picture; the
marks' colours are data (the `colors` prop), not theme.

## Common mistakes

- Passing a picture bigger than the browser's canvas limit (about 16.7 million pixels on iOS Safari). Open it with
  `loadImage`, which limits the long side.
- Closing the source (`picture.close()`) while the editor is open. Do it after `onSave` or `onCancel`.
- Encoding after the editor closed. Do it inside `onSave`, so a picture that does not fit is reported in the editor.
- Putting the editor inside a `Sheet` or another modal. Two modal dialogs fight over the focus; close the first.
