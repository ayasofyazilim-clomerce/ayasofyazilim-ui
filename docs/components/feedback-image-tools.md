# Feedback image tools

`createSnipTool` and `createDrawAction` from `@ayasofyazilim-clomerce/ui/custom/feedback-image-tools` are the two image
tools for [FeedbackLauncher](feedback-launcher.md):

- **Snip** (an `attachmentTools` entry) takes a picture of the screen. The person picks a tab, a window or the screen in
  the browser's own picker, drags over the part to keep, and then uses it as it is or draws on it first. The result is
  a PNG file.
- **Draw** (an `attachmentActions` entry) is a pencil on each thumbnail. It opens the picture in the drawing editor
  and puts the result in the same place in the strip, in the same type, with `-edited` added to its name.

Both are plain objects for the launcher's existing props, so the form, the send flow and the upload do not change. They
make files and nothing else: no fetching, no backend, no storage. A picture the app accepts is a picture they can make,
because the app passes its own type and size limits.

## Minimal example

```tsx
"use client";

import { FeedbackLauncher } from "@ayasofyazilim-clomerce/ui/custom/feedback-launcher";
import {
  createDrawAction,
  createSnipTool,
} from "@ayasofyazilim-clomerce/ui/custom/feedback-image-tools";
import { useScreenCaptureSupported } from "@ayasofyazilim-clomerce/ui/hooks/use-screen-capture-supported";

const TYPES = ["image/png", "image/jpeg", "image/webp"];
const MAX_BYTES = 10 * 1024 * 1024;

const snip = createSnipTool({ types: TYPES, maxBytes: MAX_BYTES });
const draw = createDrawAction({ types: TYPES, maxBytes: MAX_BYTES });

export function Feedback() {
  // False on the server, while hydrating, and in a browser that cannot capture the screen (phones).
  const canSnip = useScreenCaptureSupported();
  return (
    <FeedbackLauncher
      acceptedImageTypes={TYPES}
      maxImageBytes={MAX_BYTES}
      attachmentTools={canSnip ? [snip] : []}
      attachmentActions={[draw]}
      onSubmit={…}
    />
  );
}
```

Create the tools once, outside the component (or in `useMemo`): the launcher uses `id` to tell them apart.

## What the person sees

1. **Snip** is pressed. The button and the panel go away, so they are not in the picture, and the browser asks what to
   share. Closing the picker adds nothing and says nothing.
2. The page is frozen in a full-screen view. The person drags over the part to keep; the corners and edges resize it,
   dragging inside moves it, **Use whole picture** takes all of it. Esc or **Cancel** adds nothing.
3. **Use as it is** puts the part in the strip. **Draw on it** opens it in the editor first; **Done** puts the drawn
   picture in the strip, and cancelling the editor adds nothing.

The editor and the selection view are described in [ImageMarkupEditor](image-markup-editor.md) and
[ScreenSnip](screen-snip.md).

## Why the picker opens before anything else

A browser lets a page share a screen only in answer to a click, and only before the click's code first waits.
`run` therefore hides the panel and opens the picker **before its first `await`**, and loads the overlays (a dialog and
the editor) while the person is choosing. Do not wrap the tool in a function that waits first: the browser then refuses
with an `InvalidStateError` and the tool reports "Snip did not work".

## Options

Both factories take these:

| Option | Default | Purpose |
| --- | --- | --- |
| `label` | `"Snip"` / `"Draw"` | The button's text and accessible name. Pass the translated word. |
| `icon` | scissors / pencil | The button's icon. |
| `types` | PNG, JPEG, WebP | The types the app accepts. Pass the launcher's `acceptedImageTypes` when it lists types. |
| `maxBytes` | 10 MiB | The most bytes a picture may have. Pass the launcher's `maxImageBytes`. |
| `editorLabels` | English | The texts of the editor (`ImageMarkupEditorLabelOverrides`). |
| `tools`, `colors` | six tools, four colours | The drawing tools and colours offered. |
| `breakpoint` | `768` | Narrower than this many pixels the editor is full screen. |
| `maxWorkingSize` | `4096` | The longest side, in pixels, a picture is opened at in the editor: a bigger one is made smaller first, because a canvas has a size limit (about 16.7 million pixels on iOS Safari). |

`createSnipTool` also takes `id` (`"snip"`), `snipLabels` (the texts of the selection view), `allowDraw` (`true`; turn
it off to leave out "Draw on it" and never load the editor), `fileNamePrefix` (`"screenshot"`, giving
`screenshot-20261218-153045.png`) and `frame` (how the frame is taken from the stream; the defaults suit a person:
`settleMs` 250 to let the picker's own window go away, then up to `frames` 3 new video frames but never longer than
`frameWaitMs` 700, because a page that is not changing sends none).

`createDrawAction` also takes `id` (`"draw"`) and `editedSuffix` (`"-edited"`).

Every canvas the tools make (the whole screen, the chosen area, the working copy, the picture that is saved) is emptied
as soon as it is not needed, so a phone does not keep a few screens' worth of pixels until the browser collects them.

## Size and type

- A snip is a **PNG** first. If that is over `maxBytes`, a lossy type the app allows is tried at lower quality, and only
  then is the picture made smaller. A drawing keeps its **own type** (a JPEG stays a JPEG).
- The picture is made while the editor still shows **Saving…**. If it cannot be made small enough, the editor says so
  and keeps the drawing, instead of closing and losing it.
- A browser that cannot make a type answers with a PNG; the tools notice and use what the browser really made.
- The launcher still checks what comes back, like for any file.

## Where it works

`getDisplayMedia` needs a secure context (HTTPS, or `localhost`). Desktop Chrome, Edge, Firefox and Safari have it. On
phones it is rare: Chrome, Samsung Internet and Firefox on Android do not expose it, and Safari on iOS has it from iOS
27 (MDN browser compatibility data, checked 2026-12-18). `useScreenCaptureSupported()` is `false` on the server and during
hydration and then reflects the browser, so the Snip button never differs between the server and the first client
render, and a phone that cannot capture never sees a button that would only fail. The editor works everywhere, full
screen on a narrow one, with the tools at the bottom.

Chromium offers the current tab first and includes it (`preferCurrentTab`, `selfBrowserSurface`); other browsers
ignore those hints and show their own picker.

## Common mistakes

- Making the tool inside the component on every render. Create it once.
- Showing Snip without `useScreenCaptureSupported()`. On a phone the button would only ever fail.
- Passing different limits to the tool and to the launcher. A picture the tool makes must pass the launcher's checks.
- Expecting the app's providers inside the overlays. They are mounted over the page without them, so everything they
  need comes from the options; the theme comes from the classes on `<html>`.
- Expecting the picker to be silent. The browser shows its own "sharing" indicator while the stream is open; the tool
  stops the stream as soon as the frame is taken.
