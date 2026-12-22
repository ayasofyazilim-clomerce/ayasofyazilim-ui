# Select on page (feedback tool)

A button for the feedback launcher that lets a person point at things on the live page and write a note on each: an **element**, a piece of **text** or an **area**. The notes go with the message as plain text under the person's own words, and as data in the draft. A note can carry a picture of the part of the page it is about.

| Import | What it is |
| --- | --- |
| `@ayasofyazilim-clomerce/ui/custom/feedback-select-tool` | `createSelectOnPageTool(options)`: the launcher button. Small; loads the rest the first time it is pressed. |
| `@ayasofyazilim-clomerce/ui/custom/page-notes-overlay` | `PageNotesOverlay`: the bar, the marks and the note box. For a tool of your own. |
| `@ayasofyazilim-clomerce/ui/lib/page-picker` | What the overlay uses to find the element under a pointer, step through the page by keyboard and copy a text selection. |
| `@ayasofyazilim-clomerce/ui/lib/region-capture` | A picture cropped to one element of this tab (Region Capture). |

What a note holds, how it is described and what is never read from a page is in [page notes](page-notes.md).

## When to use

An app that already has the feedback launcher and wants reports that say *where*: which button, which sentence, which part of the page.

## Minimal example

```tsx
import { FeedbackLauncher } from "@ayasofyazilim-clomerce/ui/custom/feedback-launcher";
import { createSelectOnPageTool } from "@ayasofyazilim-clomerce/ui/custom/feedback-select-tool";
import { composeFeedbackText } from "@ayasofyazilim-clomerce/ui/lib/feedback-compose";

const selectOnPage = createSelectOnPageTool({
  // The launcher's own limits, so a picture made here is never refused there.
  types: ACCEPTED_IMAGE_TYPES,
  maxBytes: MAX_IMAGE_BYTES,
});

<FeedbackLauncher
  attachmentTools={[selectOnPage]}
  acceptedImageTypes={ACCEPTED_IMAGE_TYPES}
  maxImageBytes={MAX_IMAGE_BYTES}
  onSubmit={async (draft) => {
    // Send the composed text, not `draft.text`: it is the person's words followed by the notes.
    await send({ title: draft.title, text: composeFeedbackText(draft) });
    return {};
  }}
/>;
```

**Send `composeFeedbackText(draft)`, not `draft.text`**, or the notes are left out.

## Using it

1. Press **Select on page**. The panel and the button leave the screen and a small bar appears at the top.
2. Choose what to select:
   - **Element:** the page under the pointer is outlined with its name; a click selects it. Pointing at the text, the icon or the badge of a tab or a button selects the whole tab or button when it has a test id (see [Whole controls](#whole-controls)). **Parent** and **Child** in the note box move the selection up and down the tree; Child goes toward the point that was clicked.
   - **Text:** select text as usual and press the note button that appears by it. The page stays live in this mode, so links are not followed.
   - **Area:** drag a rectangle.
3. Write the note (at most 500 characters) and press **Add note** (or Ctrl or Cmd + Enter). The note gets a numbered mark on the page.
4. The bar lists the notes, which can be edited or removed. **Done** brings the panel back with a chip ("3 notes on the page") that can be viewed and edited; **Cancel** keeps what was there before.

In Element and Area mode a click does not act on the page, so a button does not press. At most 10 notes. A note that would not fit in the message stays in its box to be shortened; no note is ever dropped to make room.

### Whole controls

In Element mode a part of a control stands for the control: its text, icon, badge or, in a tab, an option or a menu item, its link. A label inside a card that is a `role="button"` stands for the card too. A note on the whole control is found again later, also when its label or its badge has changed; a note on an icon or a badge often is not. This holds for the pointer, the click and the keyboard picker, when:

- the control is a `tab`, `button`, `option`, `switch`, `checkbox`, `radio` or menu item (by role or by tag), and
- it has a test id of its own (`testIdAttribute`, `data-testid` by default) that is on no other element and does not look generated or personal.

**So put a unique test id on tabs, buttons and menu items.** A control without one works as before: what is under the pointer is what is selected.

These stay selectable by themselves:

- Something in the control that is operated by itself: a Close button in a tab, a link in a `role="button"`.
- The parts of a control that holds two or more things to focus, a heading, a list, a table, a menu or a grid: it is a container.
- Links and select triggers (`combobox`): they are never taken whole.
- What is in a control inside a shadow tree, in a private region or in a field, and what is slotted into a web component.

To write a note on a part, select the control and press **Child**, once for each element between the control and the part: on a `TabLayout` tab with a badge it takes three presses to reach the badge (the link, the label with its badge, the badge). A note on the badge itself is still usually not found again.

**With the keyboard alone**, a link inside a tab, an option or a menu item can be selected only when it is the first thing in the control: Left and Right take the control, and Down goes to its first child. A link after a text or an icon (a "?" after a tab's label) needs the pointer: click it and press Child. Give such a link a test id of its own to keep it selectable by itself.

### Keyboard

A keyboard picker (`role="application"`) in the bar walks the page: Left and Right arrows go to the next and the previous control (a control and the link inside it are one), Up and Down go to the parent and the child, Enter selects. Escape ends a drag, then closes the note box, then finishes. The mode, the counts and what is outlined are announced through a live region.

## The picture of the selected part

On a new note there is a tick, **Add a picture of this area**, off by default and never remembered. It appears only when:

- the browser can crop a screen capture to an element (`isRegionCaptureSupported()`: Chromium-based browsers), and
- the strip of pictures has room (the tool reads `context.filesLeft`), and
- some of the selection is inside the window.

When the note is added the browser opens its own screen-share picker, **in that click**. The person chooses **this tab**; the overlay goes out of sight, the browser crops the capture to the selection, one frame is taken, and the share stops. The picture joins the strip as an ordinary image (it can be removed, or drawn on) and counts toward the strip's limit. The note names the file.

- An element note is cropped to **the element itself**. A text or area note is cropped to a transparent block that is placed over the part of the selection that is inside the window and removed afterwards.
- If only part of the selection is on the screen, the picture shows that part, and the tick says so.
- **A note is never lost to a picture that fails.** If the picker is closed, the person shared a window, a screen or another tab (they cannot be cropped), or the picture does not fit the size limit, the note is kept without a picture and one plain line says why.
- A picture of an area that touches a region marked `data-feedback-private` is refused; the note stays in its box.
- Removing a note removes the picture made for it in the same visit. A picture made in an earlier visit is already in the strip and stays there until it is removed from the strip.
- No picture is offered in other browsers; the notes work as they do without it.

## Options of `createSelectOnPageTool`

| Option | Default | |
| --- | --- | --- |
| `id` | `"select-on-page"` | Unique among the launcher's tools. |
| `label`, `icon` | "Select on page", a pointer | The button. |
| `detailId` | `"page-notes"` | The id of the detail the notes are kept in, so the chip belongs to this tool. |
| `chipLabel(count)` | "1 note on the page" | The chip's text. |
| `testIdAttribute` | `data-testid` | The attribute your app puts test ids in. |
| `maxNotes`, `noteMaxLength` | 10, 500 | |
| `words` | English | The fixed words of the text that is sent ("Notes", "area", "covering" …). See `PageNotesWords`. |
| `labels` | English | Every text of the overlay; any that is left out stays English. |
| `offerPicture` | `true` | Offer the tick for a picture. |
| `types`, `maxBytes`, `fileNamePrefix` | PNG, JPEG, WebP; 10 MiB; `"screenshot"` | The picture's limits and the start of its name. Pass the launcher's. |
| `frame` | person-friendly waits | How the frame is taken. Tests set it to zero. |

`PageNotesOverlay` takes `initial`, `textBudget`, `maxNotes`, `noteMaxLength`, `testIdAttribute`, `words`, `labels`, `picture` (`{ room, types, maxBytes, fileNamePrefix, frame }`) and `onDone(data | null, pictures?)`. Mount it with `mountOverlay` from `lib/mount-overlay`.

## What the tool sends

The notes as data in the draft (`PageNotesData`) and as text in three levels of detail, the richest that fits the room left. The first line of each note ends with a token that no translation changes (`[element 300,76 120x24]`); see [page notes](page-notes.md). A picture made for a note is returned as a file next to the detail.

## Known limits

- **Modal layers.** Without `modalLayers` on the launcher (the default) the tool cannot be started while a dialog or a drawer is open: the button is behind it. With `modalLayers`, in a dialog or a drawer of the library (or any `aria-modal` layer put on `body`) the launcher puts its button inside the layer, so the tool can be started from there; see the [launcher](feedback-launcher.md). The overlay stays on `body`, over the layer, and is shielded from it while a layer is open (with none, the page is as without the shield): a press on the bar or the note box does not close the layer, the layer's focus trap does not pull focus out of the note box, and `Esc` ends the tool before it reaches the layer. In Element mode the pointer and the keyboard picker find what is in the layer and not the page behind it (the page behind is `aria-hidden`, and the keyboard walk leaves out what is). Not checked: layers of other libraries, a backdrop as the thing pointed at, and touch.
- **Editing the chip gives the earlier notes their marks back where they can be found with certainty.** Each note made on this page (same path) is looked for with `findAnchor` when the overlay opens; a note that is found gets its mark, and one that is not (the element is gone, two elements could be it, the page is another one) is listed with "no mark on the page yet". A wrong mark is worse than none, so nothing is guessed.
- **An icon with a test id of its own.** Some icon libraries put a `data-testid` on every `svg`. Pointing at such an icon selects the part of it, not the button around it, as the nearest test id is the one that counts.
- **Table rows.** A cell in a table of repeated rows is described by its text, its column and its table; nothing names the row.
- **Touch.** The overlay is built for a pointer and a keyboard. Dragging an area with a finger and selecting text on a phone are not checked.
- **Texts are English** until labels are passed; the fixed words of the sent text too (`words`).
- **A picture needs the person to share this tab** each time, because the browser asks every time. That is by design: nothing keeps recording.
