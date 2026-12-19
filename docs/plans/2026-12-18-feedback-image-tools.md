# Feedback image tools: Snip and Draw

## Goal

Two image tools plug into `FeedbackLauncher` through the contract it already has, with no change to the launcher's
props, the form, the send flow or any backend:

- **Snip** (`attachmentTools` entry): capture part of the screen as an image.
- **Draw** (`attachmentActions` entry, a pencil on each thumbnail): draw on an attached image and save the result as a
  new image that takes the original's place.

Agreed on 2026-12-18 over five mock-ups:

| Decision | Choice |
|---|---|
| Drawing tools | Pen, Arrow, Rectangle, Text, **Ellipse**, **Hide box**; 4 colours; Undo |
| Hide box | A solid cover (not a blur), baked into the saved pixels, for personal data that shows on a screenshot |
| After the drag in Snip | A small bar: **Select again**, **Use as it is**, **Draw on it** |
| Editor | A large dialog on a wide screen (toolbar on top), full screen on a narrow one (tools under the thumb) |
| Snip on phones | Not shown: the button is left out where the browser cannot capture the screen |

Out of scope (on hold, not touched): the annotation work (element markers, structured notes, Markdown/JSON
attachments), the local branch `docs/feedback-annotation-tools` and its worktree. These tools only make images.

Acceptance:

- Props only: no fetching, no environment, no product, host or person names. Every text is an optional prop with an
  English default.
- Native `canvas`, Pointer Events and `getDisplayMedia`. **No new dependency.**
- The result is always a PNG, JPEG or WebP `File` of at most `maxBytes` (default 10 MiB); EXIF is dropped by the
  re-encode.
- Light and dark through the theme tokens (only the annotation colours are fixed, because they are drawn data).
- Loaded lazily: the adapter module is a few lines; the editor and the overlay are `import()`ed on the first press.
- Keyboard: the toolbar and dialogs are fully reachable; a crosshair lets keyboard users place shapes and text
  (see "Keyboard"); the Pen is pointer and touch only, and says so.

## Context (read on `origin/main`, 2026-12-18)

- Contract: `FeedbackAttachmentTool.run(ctx) → Promise<File | File[] | null>` and
  `FeedbackAttachmentAction.run(file, ctx) → Promise<File | null>`, `ctx = { files, hidePanel, showPanel }`. The launcher
  validates what comes back (type, size, count; an edit does not count toward `maxImages`) and always calls
  `showPanel()` when `run` settles. `hidePanel()` makes the launcher render `null` (the draft lives above it), so the
  panel and the round button are gone from a capture.
- `DrawPad` is a signature pad on its own canvas, `ImageCanvas` only views, `AnnotatedDocumentViewer` draws boxes over
  document pages. None annotates an image or captures the screen, so these are new modules; nothing is reused but the
  primitives (`Dialog`, `Button`, `ToggleGroup`, `Tooltip`) and `useResponsiveSheetSide`.
- Jest mocks `canvas` (jsdom has no 2D context), so drawing is written against a small context interface and tested with
  a recording fake; layout-dependent behaviour is tested with stubbed rects.
- `getDisplayMedia` (checked against MDN today): secure context only; must be called from a click (transient
  activation) or it throws `InvalidStateError`; `NotAllowedError` when the person cancels or a policy forbids it;
  options `preferCurrentTab`, `selfBrowserSurface` are experimental (Chromium), `min` and `exact` constraints are
  rejected with a `TypeError`. `canvas.toBlob` falls back to PNG when the type is unsupported (Safari has no WebP
  encoder), so the encoder checks the type it got.

## Modules

Each is its own subpath export (`pnpm exports`), each with a test and a docs page.

| Module | What |
|---|---|
| `lib/image-markup` | The shape model (`pen`, `arrow`, `rectangle`, `ellipse`, `text`, `hide`), geometry (normalised rectangles, stroke and font size from the picture's size, arrow head, point thinning) and `drawMarkup(ctx, shapes, scale)` against a minimal context interface. Coordinates are in the picture's own pixels, so the preview and the export draw the same marks. |
| `lib/encode-image` | `encodeImage(canvas, { type, maxBytes })`: preferred type, then lossy (WebP when the browser really made WebP, otherwise JPEG) at falling quality, then downscale by 0.8 steps, then a typed error. `editedFileName`. |
| `lib/screen-capture` | `isScreenCaptureSupported()`, `useScreenCaptureSupported()` and `grabScreenFrame()`: `getDisplayMedia` (called before any `await`), a muted `<video>`, the first settled frame drawn to a canvas, every track stopped. A cancelled picker resolves `null`; other errors throw. |
| `lib/snip-selection` | Pure geometry for the overlay: fit the frame to the viewport, view ↔ frame coordinates, clamp, handle resize, keyboard nudge, minimum size. |
| `lib/mount-overlay` | `mountOverlay(render)`: puts a root on `document.body`, resolves with what the overlay calls `done` with once the overlay has been unmounted and removed (so what it drew from can then be freed), and rejects, after the same, when the overlay throws while rendering; an error is reported as React would report it, also one that comes after `done`. This is how a promise-returning tool shows UI without a change to the launcher. |
| `custom/image-markup-editor` | `ImageMarkupEditor`: the dialog, toolbar, canvases, text box, undo, crosshair. Controlled (`open`, `source`, `onSave`, `onCancel`); usable on its own. |
| `custom/screen-snip` | `ScreenSnip`: the frozen frame, the selection and the action bar, in a Radix `Dialog` (focus trap, Esc, `aria-modal`, scroll lock for free). |
| `custom/feedback-image-tools` | `createSnipTool(options)` and `createDrawAction(options)`: the two adapters, with the lazy `import()`s, the hide/show of the panel, the encoding and the file names. |

### Editor internals

- **Two canvases.** One shows the picture and the committed shapes; one over it shows the shape being drawn. Both have a
  backing store at most 2400 px on the long side; pointer positions map to the picture's pixels, so a small preview of a
  large picture is fine. The export draws the picture and the shapes again at full size on an offscreen canvas.
- **Working size.** A picture larger than `maxWorkingSize` (default 4096 px on the long side, the iOS canvas limit is
  16.7 Mpx) is downscaled when it is opened. Orientation comes from `createImageBitmap(…, { imageOrientation:
  "from-image" })`.
- **Shapes** are immutable values in an array. Undo removes the last one; Ctrl+Z does the same. No redo in v1.
- **Text** is a `<textarea>` placed over the canvas at the click, in the chosen colour. Enter commits, Shift+Enter makes
  a new line, Esc drops that text (and does not close the dialog), blur commits. Done commits first. Text is drawn
  with a light edge (stroked, then filled) so it reads on any background.
- **Hide** is a solid dark rectangle whatever the colour; it is the last drawn layer in terms of meaning but keeps its
  place in the undo order like any shape.
- **Pointer.** `pointerdown` with the primary button starts, `setPointerCapture` (guarded) keeps the drag, a second
  pointer cancels the shape, `touch-action: none` on the canvas. A shape under 3 px (a stray click) is dropped, except
  for Text.
- **Layout.** `useResponsiveSheetSide({ breakpoint })`: wide gives a centred dialog with the toolbar on top, narrow a
  full-screen sheet with Cancel / title / Done on top and the tools at the bottom.
- **Done** disables the dialog while it encodes, then calls `onSave(canvas)`; an encode failure shows
  `labels.saveFailed` in the dialog and keeps the drawing.

### Snip internals

Advisor review, 2026-12-18: the first draft awaited a paint before opening the picker. That spends the click's
permission to open it (browsers allow `getDisplayMedia` only for a short time after a click, and WebKit is the
strictest), and the first press also waits for a chunk. So the order is:

1. `run(ctx)` calls `ctx.hidePanel()` and then `getDisplayMedia()` **synchronously, before any `await`**, and starts
   the `import()`s of the overlay and the editor at the same moment as the picker. `hidePanel()` only sets state, and
   React commits it long before a person has chosen in the picker, so the panel and the round button are not in the
   frame. If the picker is cancelled, `null` comes back and the launcher shows the panel again.
   A test pins the order: the `getDisplayMedia` mock has been called before `run()` first yields.
2. After the stream starts: a muted `<video>`, then a short settle (the browser may show a "sharing this tab" bar that
   resizes the page) and a few video frames (`requestVideoFrameCallback` where it exists, else a timer), then the frame
   is drawn to a canvas, and every track is stopped.
3. Options: `audio: false`, `preferCurrentTab: true`, `selfBrowserSurface: "include"` (without it the current tab may not
   be offered at all, which is the main case), `surfaceSwitching: "exclude"`, `video` with `ideal` sizes only (`min`
   and `exact` throw a `TypeError`; tab capture can default to a small size).
4. The overlay shows the frozen frame, fitted to the window on a dark backdrop, with a dimmed area and a rectangle. Drag
   to select, drag handles to adjust. Esc cancels. **Use whole picture** is always there (for people who cannot drag).
   After a selection: **Retake** (clears the selection, the frame stays), **Use as it is**, **Draw on it**.
5. **Use as it is** crops the frame at its own resolution, encodes it and returns the `File`. **Draw on it** opens the
   same editor on the crop and returns the edited `File`; cancelling the editor adds nothing.

### Draw internals (the action)

`run(file, ctx)` calls `ctx.hidePanel()` first. On a narrow screen the panel is a modal sheet, and a second modal dialog
from a separate React root would give two focus traps, two scroll locks and two Esc handlers from different trees. The
launcher already shows the panel again when `run` settles. The editor root is wrapped in `TooltipProvider` (the root has
none of the app's providers).

### Output type and size come from the app

The adapters cannot see the launcher's `acceptedImageTypes`, and a type the launcher refuses would drop the result
quietly. Both factories take `types` (default `["image/png", "image/jpeg", "image/webp"]`) and `maxBytes` (default
10 MiB); An app passes the same limits it gives the launcher.
**Snip** tries PNG first, then the lossy types that are allowed. **Draw** keeps the source's type (a phone JPEG saved as
PNG is slow and likely over the limit) and only changes it when that type is not allowed or cannot be encoded. The first request
said "PNG or WebP"; a JPEG is within the backend's limits too and the PR says so.

### Supported only after mount

The launcher promises the same toolbar on the server and the client. `isScreenCaptureSupported()` reads `navigator`, so
deciding during render would differ on the server. The library ships `useScreenCaptureSupported()`: `false` on the
server and on the first client render, then the real answer after mount. The docs example uses it. An app that renders the
launcher only on the client is safe either way.

### Keyboard

- Toolbar: `ToggleGroup` (single) for tools and for colours gives arrow-key roving and `aria-checked`; Undo, Cancel and
  Done are buttons. Esc cancels (Radix). Ctrl/Cmd+Z undoes.
- The canvas takes focus (`tabindex=0`, a name and a description of the keys). Arrow keys move a visible crosshair (10 px
  of the picture, 50 with Shift); Enter or Space marks the first corner and then the second one (Rectangle, Ellipse,
  Arrow, Hide), or opens the text box (Text). The Pen has no keyboard path in v1 and the docs say so; Arrow or
  Rectangle cover the same need.
- Snip: the overlay is a dialog with focus inside; arrow keys move the selection, Shift+arrows resize it, Enter
  confirms the default action, **Use whole picture** is a button.

## Texts

Every text is a prop with an English default: `ImageMarkupEditorLabels`, `ScreenSnipLabels` and the two tool labels
(`Snip`, `Draw on image`) in the adapter options. Colours are `{ value, label }[]` (default red, yellow, blue, black).
`{0}`, `{1}` are filled like the launcher's. An app passes its own translations.

## Tests

- `image-markup`: geometry, point thinning, `drawMarkup` against a recording fake per shape type (a Hide is a solid fill,
  text is stroked then filled, stroke width follows the picture's size).
- `encode-image`: the order of attempts, WebP unsupported falls to JPEG, downscale loop, the typed failure, the file name
  rules (no `-edited-edited`).
- `screen-capture`: support detection and the hook (false first), `getDisplayMedia` called before `run()` first yields,
  the options passed, cancel resolves `null`, other errors throw, every track is stopped, the frame is drawn.
- `snip-selection`: fit, both mappings, clamp, every handle, nudge, minimum size.
- `image-markup-editor`: default and passed labels, tool switching, each tool by pointer sequence (assert the recorded
  draw calls), undo by button and key, text commit / Esc / blur, crosshair by keyboard, Hide, Cancel and Esc leave the
  original, Done saves, encode failure keeps the drawing, wide and narrow layouts.
- `screen-snip`: drag, handles, Use whole picture, Retake, Use / Draw results, Esc, keyboard, labels.
- `feedback-image-tools` with a real `FeedbackLauncher`: Snip hides the panel, a cancelled picker adds nothing, a snip
  lands in the strip, "Draw on it" replaces the snip, the pencil replaces a thumbnail, a result over the size limit is
  re-encoded under it, a failing tool shows the launcher's `toolFailed`, and the editor chunk is not loaded until the
  first press.
- Real flow, in a browser: the docs demo and a consuming app's dev server, light and dark, wide and narrow, default labels and
  passed labels.

## Delivery

1. **One ui PR** with two commit groups: the editor and its libs with `createDrawAction`, then the screen snip with
   `createSnipTool`. One PR, not two, because the second builds on the first and stacked PRs land on dead branches; it
   is reviewed by an independent verifier on the current head before it opens. The launcher's docs page gets a "Tools"
   section.
2. **Release:** only on a maintainer's explicit yes, asked as its own question. The version number is not fixed here:
   other feedback work is also heading for a ui release, so the order and the number are agreed first.
3. **A consuming app**, from its own worktree off fresh `main`. If the app's rules keep a ui bump in a separate PR, first
   a PR that only bumps the ui version, then the wiring PR: the feedback client passes `attachmentTools` (when
   `useScreenCaptureSupported()`) and `attachmentActions`, with `types` and `maxBytes`; the texts for each language the
   app ships; a test for the label mapping. Checked live as an admin and as a user who holds only the permission to send
   feedback.
4. **Downstream:** merge the app's change into the products built from it, add a release note, and update the docs'
   picture and text for the feedback button.

The PR bodies say that no endpoint is used and that nothing is added to a canvas or record view (feedback is not a
record of anything).

## Verification beyond Jest

Jest cannot prove these, so each is checked another way and reported as checked or not checked:

- **Bundling.** In the consuming app's PR, repeat the original build check. With the flag off, no editor or snip code is in any
  chunk. With it on, the editor and the overlay are separate chunks that are not requested until the first press
  (network panel).
- **The browser's picker.** Neither the browser pane nor automation can click it. Either headless Edge with Chromium's
  capture auto-accept switches (looked up, not guessed), or one snip by a maintainer on a local server. If
  neither happens, Snip is reported as not checked live.
- **Phones.** The agreed board has no Snip on phones. MDN's compatibility table is checked for Chrome on Android and
  Samsung Internet at build time; if either has `getDisplayMedia`, feature detection alone would show the button there,
  and whether to also hide it on touch devices is a maintainers' call.

## Custom code and the options checked

Custom code needs the options checked (`AGENTS.md`). Considered: a screenshot library (`html2canvas`, `html-to-image`:
they redraw the DOM and miss iframes, canvases and cross-origin images; large) and an annotation library (`fabric`,
`konva`, `react-image-annotate`: far heavier than six shapes need; each adds a runtime dependency). `getDisplayMedia`
captures what is really on screen and canvas is native, so no dependency is added and the bundle grows only by the
lazily loaded modules.

## Risks

- **Imperative mount loses React context.** The overlay and editor get everything as props, and the theme comes from the
  classes on `<html>`, as the launcher's own popover does. An app that scopes its theme to an inner element would not
  theme them; the docs say so.
- **Browser capture differences.** Firefox lists windows and screens, Chromium also tabs; the overlay works on any
  frame. `preferCurrentTab` is passed only as a hint and ignored where unknown.
- **Memory.** Canvases are zeroed after export; object URLs are revoked.
- **Shared files with other feedback work** (`package.json` exports, the README list, the launcher docs page): resolved by
  re-running `pnpm exports` after a rebase; the launcher source is not edited here.
