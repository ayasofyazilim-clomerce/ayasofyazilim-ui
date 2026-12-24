# FeedbackLauncher

`FeedbackLauncher` from `@ayasofyazilim-clomerce/ui/custom/feedback-launcher` is a round button that opens a small panel for sending feedback: one text box, who may see it, and up to a few
images and, when the app turns it on, files, all in one quiet card (a composer, like a chat box). By default the button is fixed at the bottom right of the screen; the app can put it in another corner or in
a header. The panel is a popover on a wide screen and a bottom sheet on a narrow one. It is a client component.

It knows nothing about where the feedback goes. It never fetches, reads no environment and names no backend: the app
passes `onSubmit` (and `onRetry`), the texts and the choices.

## When to use

- A "tell us what went wrong" button on every page of an app: a floating button in a corner like a live-chat window,
  or a button in the header.
- Not for a long form or a multi-step wizard; that is a page. Not a place to read replies: it only sends.

## Minimal example

```tsx
"use client";

import { FeedbackLauncher } from "@ayasofyazilim-clomerce/ui/custom/feedback-launcher";
import { usePathname } from "next/navigation";

export function Feedback() {
  const pathname = usePathname();
  return (
    <FeedbackLauncher
      context={pathname}
      visibilityOptions={[
        { value: "private", label: "Only me", icon: <LockIcon /> },
        { value: "shared", label: "Everyone", description: "Colleagues can read it", icon: <GlobeIcon /> },
      ]}
      defaultVisibility="private"
      suggestions={[
        { label: "Something is broken", text: "Something is broken: " },
        { label: "I have an idea", text: "I have an idea: " },
      ]}
      onSubmit={async (draft, images, files) => {
        // Save the item first, then upload each image and file to it. Throw if the item did not save.
        const item = await saveItem({ ...draft, page: pathname });
        const failed: File[] = [];
        for (const image of images) {
          if (!(await uploadImage(item.id, image))) failed.push(image);
        }
        for (const file of files) {
          if (!(await uploadFile(item.id, file))) failed.push(file);
        }
        return { ref: item.id, failed };
      }}
      onRetry={async (itemId, images, files) => {
        const failed: File[] = [];
        for (const image of images) {
          if (!(await uploadImage(itemId as string, image))) failed.push(image);
        }
        for (const file of files) {
          if (!(await uploadFile(itemId as string, file))) failed.push(file);
        }
        return { failed };
      }}
      // Optional: the button "Attach a file" shows only when these types are passed (see "Attaching files").
      acceptedFileTypes={[".pdf", ".md", ".json", ".txt", ".log", ".csv"]}
    />
  );
}
```

Mount it once, in the layout. By default the round button is `fixed` at the bottom right, at `z-40`: above page
content, below dialogs. A dialog or a drawer that is open hides it, unless `modalLayers` is set (see "Above a dialog
or a drawer").

## Where the button goes

The app decides where the button sits; the panel follows it.

```tsx
<FeedbackLauncher placement="bottom-left" … />   {/* fixed to a corner */}

{/* In a header: the launcher renders where you put it, and the panel opens under it. */}
<header>
  <FeedbackLauncher placement="inline" … />
</header>

{/* Or open it from your own button. It is inline by default. */}
<FeedbackLauncher
  trigger={<Button variant="ghost" size="sm">Feedback</Button>}
  …
/>
```

| `placement` | Button | Panel opens |
| --- | --- | --- |
| `"bottom-right"` (default) | fixed, bottom right | above it, toward the right edge |
| `"bottom-left"` | fixed, bottom left | above it, toward the left edge |
| `"top-right"`, `"top-left"` | fixed, top corner | below it |
| `"inline"` | where you render it (header, toolbar, menu) | below it, toward the right |

- `trigger` is your own element. It opens and closes the panel and gets `aria-expanded`; give it an accessible name,
  because the launcher does not name it. `icon` and `className` do not apply to it.
- `panelSide` and `panelAlign` override where the panel opens. On a narrow screen (under `breakpoint`) the panel is a
  bottom sheet whatever the placement.
- A fixed button disappears with the panel while an attachment tool hides it for a capture. An inline button stays, so the
  header does not shift.
- With `modalLayers`, while a dialog or a drawer is open, every placement, `"inline"` and `trigger` included, is the round
  button at the end of that layer; see "Above a dialog or a drawer".

## Above a dialog or a drawer

A dialog or a drawer that is modal makes the rest of the page inert: the page behind it hears no pointer, is hidden from
screen readers, cannot take focus, and a press outside closes the layer. The launcher sits in the page, so without help
its button would be unusable exactly where people want to point: in a record's drawer.

With `modalLayers` set, while a modal layer is open the launcher does the following, and nothing while none is open. Without
it (the default) the button stays on the page, behind the layer, and so does the select-on-page tool: both are unusable
while a layer is open, as before.

- **The button is rendered inside the layer, as its last row.** Tab reaches it after the layer's own controls, a screen
  reader finds it, and a press on it does not count as a press outside, so the layer stays open. It is not
  `fixed`: a dialog or a drawer is positioned with a transform, so `fixed` would be measured from its box and land on
  its footer. It is an ordinary item of the layer, so it has a place of its own and covers nothing. A right placement
  aligns it to the right, a left one to the left (with auto margins), and every placement puts it last (also
  `top-*`), after what the layer holds when the button is put in; `className` is not applied. While a tool hides the
  panel (a screen capture) the button stays, invisible and out of the tab order, so the layer keeps its size.
- **An `"inline"` button, or a `trigger` of your own, does not keep its place.** It is behind the layer and cannot be
  used, so while the layer is open it leaves the page (the header or toolbar it sat in is one button shorter) and the
  round button stands in for it as the layer's last row, on the side its `placement` names: the right for `"inline"`
  (as for `"bottom-right"`) and for a `trigger` with no `placement`, the left for a `trigger` with a left placement. It
  comes back where you rendered it when the layer closes.
- **The panel opens above the layer** (one `z-index` higher) and keeps focus. A menu in the panel opens above the panel.
  `Esc` closes the top one of the menu and the panel, and the layer with the press after. On a narrow screen the panel is
  a sheet that opens above the layer, as any dialog opened from a dialog does. While a menu of the panel is open the
  panel is inert, as it is without a layer: a press on it closes the menu and does nothing else.
- **It works where the layer and the panel are from different copies of Radix.** The library takes all its own primitives
  from one package, `radix-ui`, but `Drawer` is vaul's, which brings a Radix dialog with a range of its own, and an app
  can have dialogs built on a Radix of its own. A lockfile can resolve those to another version of Radix's
  `dismissable-layer` (Yarn does so whenever only one of them is updated), and each version knows only its own layers.
  This covers the launcher only: any other menu, select or popover inside such a layer opens, but the arrow keys do
  nothing, one Escape closes both, and the page may stop reacting to the mouse. Use a caret range for your
  own Radix packages (`radix-ui` `^1.6.7` or newer), update `radix-ui` everywhere and dedupe the lockfile; the changelog
  has the commands for each package manager.
  The panel takes `pointer-events` for itself (the layer turned them off on `body`, where the panel is put, and the
  layer's copy does not tell the panel's), the layer does not take a
  press or focus on the panel as one outside it (for a menu of the panel the press is not stopped, which would leave the
  menu's own layer taking its next press outside for one inside; the dismissal that the layer's copy asks for is refused
  instead, and its focus is kept as for the panel; on a narrow screen, where the panel is a sheet, only its focus is kept: a
  press on a sheet has to reach the document for the sheet to close on a press outside it), and the launcher takes `Esc` for
  the panel (also with focus on what holds it, such as the sheet's close button) and its menus. The key is stopped at the
  window, so the layer does not close and its own `onEscapeKeyDown` does not run.
  The key is the panel's only where it was pressed on the panel, its menus, the layer or `body`, and not while a popover,
  tooltip, hover card, menu or list of options of your page, put on `body` after the panel, is open (those are what Radix
  closes with `Esc` wherever focus is, such as an autocomplete that leaves focus in its input): with one copy of Radix
  that closes first, as it does without the launcher's claim; with two, which one closes is up to the copies, as it is
  without the launcher. Also with two copies, an `Esc` pressed while composing text (IME) is let through correctly, but
  Radix does not look at that, so the other copy's layer can close under the panel.
- **The layer's own outside handlers** (`onPointerDownOutside`, `onFocusOutside`, `onInteractOutside`) do not run for a
  press or focus on the panel, nor for focus on a menu of the panel. A press on a menu of the panel does run
  `onPointerDownOutside` and `onInteractOutside` when the layer is from another copy of Radix, with
  `event.defaultPrevented` already `true`: Radix does not close the layer then, and a handler of yours that closes it
  should look at that first. On a narrow screen, where the panel is a sheet, a press on it is not stopped: a layer of
  another copy than the sheet's runs those two for it, with nothing prevented, and closes unless your handler prevents it
  (the library's `AlertDialog` always does).
- **A layer that opens while the panel is open** brings the button and the panel above it, and the draft stays.

Layers it knows: the library's `Dialog`, `AlertDialog`, `Sheet` and `Drawer`, a native `<dialog>` opened with
`showModal()`, and anything with `aria-modal="true"`, found when it is put on `body` (where those put their layers).
`findTopModalLayer`, `shieldFromModalLayer`, `shieldPortaledContent` and `claimEscape` (`lib/modal-layer`) and
`useTopModalLayer` (`hooks/use-top-modal-layer`) are what it is made of, for a tool of your own.

**Placement.** The row makes the layer taller by about 50 to 65 px (the button, a margin and the layer's own gap, so it
depends on the layer) when the button is put in, and shorter when it goes; a dialog that is centred moves by half of
that. In a layer that scrolls (an `overflow` on its content) the row is at the end of the scroll: Tab scrolls it into view, and a pointer needs the person to scroll
to it. Measured in Chromium with the library's `Dialog`, `AlertDialog`, `Sheet` and `Drawer` (opening from the right)
with footer buttons, a long title, no close button and a tall layer that scrolls, at 1024 and 375 px: the button overlaps
nothing in any of them. A drawer that opens from the bottom was not measured. A button that floats over the layer, at a
corner or beside the close button, covers footer buttons or the title.

**Not covered:** on a narrow screen, a `focus()` call that moves focus to something behind the sheet (a field of the layer that mounts late and takes focus on its own) is not pulled back into the sheet: the sheet keeps its focus moves from the layer under it, and so from its own focus trap (Tab and Shift+Tab still wrap); a layer whose content is laid out in columns (`grid-cols-*`) or as a row (`flex-row`), where the
button, as the last child, is in the next cell and not on a row of its own; a layer from another library that none of
the layers listed above covers (a React Aria modal hides and traps with its own code), a layer that is not put on `body`, and a popover or menu of your own put above a layer of another copy of Radix (it needs
what the panel has: `pointer-events` of its own, `shieldPortaledContent` and `claimEscape`). One effect on the page: when focus moves from the layer into the panel or into a
tool's overlay, the layer's own `focusout` handlers (React's `onBlur`) do not run for that one move.

## What the panel does

| Part | Behaviour |
| --- | --- |
| Button | Round, bottom right, `aria-expanded`. `Esc` closes the panel and focus goes back to the button. |
| Text | One text box, required (blank is not enough), up to `textMaxLength` (default 4000). It has focus when the panel opens. `Ctrl+Enter` (`Cmd+Enter`) sends; a plain `Enter` adds a line. |
| Title | There is no title field. `draft.title` is the first line of the text, with its spaces collapsed, cut on a word with "…" at `titleMaxLength` (default 80). `draft.text` keeps everything, first line included. |
| Suggestions | `suggestions`, if you pass any: buttons above the empty text box. A press puts its `text` in the box, with focus and the cursor after it. They go once there is text and come back when it is cleared. |
| Visibility | A chip with the chosen option (its `icon` and `label`) that opens a menu of `visibilityOptions`, each with its `description`. Shown only with two or more options. |
| Page chip | `context`, if you pass it, as a small chip with a pin. Its tooltip is `labels.pageAuto`; screen readers hear "Page: /en/stock Sent with your feedback". The app builds the value; the launcher only shows it. |
| Images | Up to `maxImages` (default 5), each up to `maxImageBytes` (default 10 MiB), of `acceptedImageTypes` (default `image/*`). Added with the image button, by pasting, or by dropping on the panel; each thumbnail above the text has a remove button, with the count beside them. |
| Files | Only with `acceptedFileTypes`: up to `maxFiles` (default 10), each up to `maxFileBytes` (default 10 MiB), of the accepted types. Added with the "Attach a file" button, by pasting or by dropping; each row above the text shows the name, the size and a remove button, with the count beside the list. See "Attaching files". |
| Toolbar | Icon buttons: "Add image", "Attach a file" (only with `acceptedFileTypes`) and any `attachmentTools` (a tool with no `icon` shows its label); the tools that do not fit go in a "more" menu. |
| Details | What a tool added besides files (see "Tools that add text"): a chip under the text box with **View**, **Edit** and **Remove**, and a character count beside the hint. Sending is off while the text and the details together are over `textMaxLength`. |
| Send | A round button, `onSubmit(draft, images, files)`, once. While it runs the form is disabled. The hint "Ctrl+Enter to send" is not shown on a narrow screen. |
| After sending | "Thank you, we got it", the title, whatever `renderSentExtra` returns (nothing by default), and "Send another". |

A click outside the panel does not close it, as in a chat window; pass `closeOnOutsideInteraction` to change that.
Closing the panel (`Esc`, the ✕, the button) keeps what was typed, the images and the state, because the draft lives in
the launcher and not in the panel. There is no Cancel button: to discard a draft, clear the text. A finished send starts
clean the next time.

## `onSubmit`, `onRetry` and what fails to upload

`onSubmit(draft, images, files)` resolves when the item is saved, with an optional `{ ref, failed }`. `images` is the
picture strip and `files` is the list from "Attach a file"; `files` is `[]` when there are none, or when the app passed
no `acceptedFileTypes`.

- Nothing, or an empty `failed`: all went through.
- `failed` with some of the `File` objects it was given, images and files in one list: the item saved but those did not
  upload. The panel says so, shows the failed thumbnails and the failed files (as rows, with their local names) and
  offers **Retry**. `ref` is whatever your app needs to attach things to the saved item (an id); the launcher keeps it
  and never reads it. The launcher tells a file from an image by the `File` object itself, so pass back the objects you
  were given; one it does not recognise counts as an image.
- A rejection: nothing saved. The draft stays, the panel shows the `Error`'s `message` (or the default text), and
  sending again is the first save, not a duplicate.

**Retry calls `onRetry(ref, failedImages, failedFiles)` only.** It never calls `onSubmit` again, so the item cannot be
saved twice. `onRetry` answers the same way: `{ failed }` with what still failed, or nothing when all uploaded. Without
`onRetry` there is no Retry button; **Done** drops what failed and starts a fresh draft.

An app that does not use files can keep `(draft, images)` and `(ref, images)`: the extra argument is an empty array.

### Refused, not failed

An entry of `failed` is a `File` or a `{ file, reason }`, and the two can be mixed in one list. `reason` is `"failed"`
(the same as a plain `File`) or `"refused"`:

| Entry | Means | The panel |
| --- | --- | --- |
| A `File`, or `{ file, reason: "failed" }` | It may go through another time: the network, a timeout, a server error. | In the failed thumbnails or rows, offered again by **Retry**. |
| `{ file, reason: "refused" }` | It was turned away and would be again: a firewall in front of the API that answers 403 with a page of its own, a type or a size the server does not take. | Under `labels.refused` ("Refused, so trying again will not help."), as thumbnails and rows of their own. **Retry** never offers it again. |

- **Retry stays while one thing has `"failed"`.** When all that is left was refused, there is no Retry: only **Done**.
- `onRetry` gets only the failed ones, and may answer refused entries too: they move under the refused text, and a
  retry that leaves only refused things shows no "try again" error. Focus, which was on Retry, goes to the refused
  text.
- **Screen readers.** The heading has focus when the view opens, and the refused text is its description, so the
  reason a file or an image is not retried is read on arrival. The refused lists are named by the refused text followed by the name of their failed
  counterpart (`attachments`, `filesList`), so the two differ.
- The heading stays `partlyFailed`, or `partlyFailedFiles` when a file is among what did not upload, failed or refused.
- Which answers count as refused is the app's call; the launcher never sees the response. Mark only an answer that a
  second try cannot change.

```tsx
import type { FeedbackFailedUpload } from "@ayasofyazilim-clomerce/ui/custom/feedback-launcher";

type NotUploaded = File | FeedbackFailedUpload;

/** `null` when it uploaded; what to put in `failed` when it did not. */
async function upload(itemId: string, file: File): Promise<NotUploaded | null> {
  let response: Response;
  try {
    response = await postFile(itemId, file); // your own fetch
  } catch {
    return file; // the network: another try may work
  }
  if (response.ok) return null;
  // A 403 that is not the API's own JSON comes from something in front of it, which will refuse the file again.
  const isJson = response.headers.get("content-type")?.includes("json");
  if (response.status === 403 && !isJson) return { file, reason: "refused" };
  return file;
}

// A type guard of its own, so the filter narrows on any TypeScript version.
function notUploaded(entry: NotUploaded | null): entry is NotUploaded {
  return entry !== null;
}

// In onSubmit and onRetry: collect what did not upload.
const results = await Promise.all([...images, ...files].map((file) => upload(itemId, file)));
return { ref: itemId, failed: results.filter(notUploaded) };
```

## Attaching files

Files are the other things people send with feedback besides pictures: a PDF, a log, a CSV, a note in Markdown. The
launcher only collects them; the app uploads them after the item exists, as it does for images.

```tsx
<FeedbackLauncher
  // The backend's own list. The button shows only when this is not empty.
  acceptedFileTypes={[".pdf", ".md", ".json", ".txt", ".log", ".csv"]}
  maxFiles={10}
  maxFileBytes={10 * 1024 * 1024}
  onSubmit={async (draft, images, files) => { /* save the item, then upload images, then files */ }}
  …
/>
```

- **Off by default.** Without `acceptedFileTypes` there is no button and no change. Pass it only to a person who may
  attach files, so the button follows the permission and not a role.
- **Types are extensions or MIME types**, as in an `<input accept>`: `".pdf"` matches the end of the name, ignoring
  case; `"application/pdf"` and `"image/*"` match the type. Prefer extensions for files: a browser gives `.md` and
  `.log` no type or a generic one, and `.csv` the type of whatever program is installed, so a type check would turn
  good files away. The same list is the file input's `accept`.
- **Their own limits.** The files are counted apart from the images: a full image strip never stops a file and the other
  way round. A file over `maxFileBytes`, past `maxFiles` or of another type is refused, and the reason is said under the
  text box in words (the file's name, the limit, the allowed types).
- **One way in for everything.** The "Attach a file" button, the image picker, a drop and a paste all sort what they get:
  a picture goes to the strip, a file of an accepted type goes to the list, anything else is refused with the reason.
  Dropping a PDF on a panel without `acceptedFileTypes` is refused as before.
- **Names are the person's own.** A row shows the file's name from the person's computer, before it is sent. After the
  item is saved the launcher shows a name only in the rows of what did not upload (failed or refused). If your service keeps no names, do not
  show one in a list of files after the upload either.
- **Keyboard and screen readers.** The button is a real button named "Attach a file" with a tooltip; Enter and Space open
  the picker. The list has a name, each row has a remove button named after its file, and after a removal focus moves to
  the next row, or to the text box after the last. While the item is sending, the button and the remove buttons are
  off.
- **Not counted in `maxVisibleTools`.** "Attach a file" is a built-in that sits right after "Add image" and always shows,
  so a tool is not pushed into the "more" menu by it.

## Attachment tools and actions

Two props let an app add ways to attach files without changing the form, the send flow or the upload. Only the
built-in "Add image" is used until an app passes more.

```tsx
const snip: FeedbackAttachmentTool = {
  id: "snip",
  label: "Snip",
  icon: <ScissorsIcon />,
  // Make a file, or several, or resolve null if the person cancels.
  run: async ({ hidePanel }) => {
    hidePanel();
    return await captureRegionOfTheScreen(); // File | File[] | null
  },
};

const draw: FeedbackAttachmentAction = {
  id: "draw",
  label: "Draw",
  icon: <PencilIcon />,
  // Edit a file already in the strip. The result takes its place.
  run: async (file) => await annotate(file), // File | null
};

<FeedbackLauncher attachmentTools={[snip]} attachmentActions={[draw]} … />;
```

- **`attachmentTools`**: toolbar buttons that create files or text. `run(context)` resolves a `File`, a `File[]`, a
  `{ files?, details? }` or `null`. A result that has `files` or `details` is read as a result; anything else is a file
  when it has the shape of one (`name`, `size`, `type`), so a `File` made in another window works too. `{}` is nothing.
- **`attachmentActions`**: a button on each thumbnail. `run(file, context)` resolves the edited `File`, or `null` to leave it.
- **`context`** is `{ files, filesLeft, hidePanel(), showPanel(), details, textBudget }`: `files` is the images in the
  strip (not the files from "Attach a file") and `filesLeft` how many more images it takes;
  `hidePanel()` takes the button and the panel off the screen so a screen capture does not show them, with the draft
  kept. The launcher brings them back when `run` settles, even if it never calls `showPanel()` or it throws. `details`
  and `textBudget` are described below.
- **A full strip** turns the tool buttons off, like "Add image", because a tool that makes files has nothing to add.
  Set `needsFileRoom: false` on a tool that makes text, or files only when asked, and its button stays on; it reads
  `context.filesLeft` to know whether it may make a file.
- **Same checks for every image.** Whatever a tool returns, and whatever an action replaces a file with, goes through
  the same type, size and count checks as a picked, pasted or dropped image (`validateAttachments`, exported from
  `@ayasofyazilim-clomerce/ui/lib/validate-attachments`). A replacement does not count toward `maxImages`, but it must
  still pass the type and size checks; if it fails them the original stays. Tools and actions only ever work on the
  image strip, under the image rules, also when `acceptedFileTypes` is passed: a tool that returns a PDF has it refused
  as "not an image type". The list from "Attach a file" is the person's own and no tool adds to it.
- While a tool or action runs, the toolbar, the thumbnails and Send are disabled. A tool that rejects shows
  "{label} did not work. Try again." and the panel comes back.
- `maxVisibleTools` (default 3, "Add image" included) says how many buttons show; the rest go in a "more" menu. It is a
  count, not a measured width, so the toolbar is the same on the server and the client.

### Tools that add text

A tool can add a block of text to the item, besides files: notes, a summary of the page, a log. It resolves
`{ details: [{ id, label, text, data? }] }`:

```tsx
const notes: FeedbackAttachmentTool = {
  id: "notes",
  label: "Notes",
  run: async ({ details, textBudget }) => {
    const mine = await collectNotes({ before: details, maxCharacters: textBudget });
    return { details: [{ id: "notes", label: `${mine.length} notes`, text: formatNotes(mine), data: mine }] };
  },
};
```

- The launcher shows each detail as a chip under the text box, with **View** (the exact text, unrendered), **Edit**
  (runs the tool that made it again, which receives its earlier details in `context.details` and replaces them) and
  **Remove**. The person always sees what will be sent.
- **A tool's details replace its earlier ones.** The same `id` is replaced in place, an `id` it no longer returns is
  removed, and `details: []` removes them all. Leave `details` out (resolve only `files`) to keep what it added before.
  An `id` belongs to its tool, so two tools may both use `"summary"`; one result that repeats an `id` keeps the last. A
  detail whose `text` is only white space is dropped: it would show a chip and send nothing.
- **Details share the text limit.** `textMaxLength` covers the person's words (trimmed, as they are sent) and every
  detail together, a blank line (2 characters) apart. `context.textBudget` is how many characters one detail of this
  tool may have: what is left, less the 2 that separate it from the text (its own earlier details count as free, since
  its result replaces them; each further detail costs 2 more). A detail of exactly `textBudget` fits. Details that would
  not fit are refused with a notice, and what was there stays. Sending is off while the total is over the limit, and a
  message (`labels.overLimit`, `{0}` is how many characters too many) says so and is linked to the Send button.
- **Focus.** Removing a chip moves focus to the chip that takes its place, or to the text box after the last one.
- **The text stays required.** Details alone do not enable Send; the person says what is wrong in their own words.
- **`draft.details`** is always an array. **Send `composeFeedbackText(draft)`** (from
  `@ayasofyazilim-clomerce/ui/lib/feedback-compose`) as the item's text, not `draft.text`, or the details are left out:
  it is the person's words, then each detail's text, a blank line apart. `detailsLength(draft.details)` is how many
  characters the details add; the launcher counts with the same function, so what is shown and what is sent agree.
- `data` is the same thing as data, kept for your app (to send as a file or as structured fields later). The launcher
  never reads it.

### Ready-made image tools

The library ships the two tools a feedback form usually wants: a **Snip** tool that captures part of the screen, and a
**Draw** action that draws on a thumbnail. Use `createSnipTool()` and `createDrawAction()` from
`@ayasofyazilim-clomerce/ui/custom/feedback-image-tools`; see [Feedback image tools](feedback-image-tools.md).

## Props

| Prop | Type | Default | Notes |
| --- | --- | --- | --- |
| `onSubmit` | `(draft, images, files) => Promise<{ ref?, failed? } \| void>` | required | See above. `draft` is `{ title, text, visibility, details }`, trimmed; the title comes from the first line of the text, and `details` is `[]` without tools that add text. `files` is `[]` without `acceptedFileTypes`. Each entry of `failed` is a `File` or a `{ file, reason: "failed" \| "refused" }`. |
| `onRetry` | `(ref, images, files) => Promise<{ ref?, failed? } \| void>` | | Uploads the failed images and files to the saved item; never the refused ones. |
| `labels` | `Partial<FeedbackLauncherLabels>` | English | Every text; see below. |
| `context` | `ReactNode` | | The page chip's value, already written. |
| `visibilityOptions` | `{ value, label, description?, icon? }[]` | | Two or more to show the chip. |
| `defaultVisibility` | `string` | first option | Also the value after a reset. |
| `suggestions` | `{ label, text }[]` | none | Buttons that start the text while it is empty. |
| `maxImages` | `number` | `5` | |
| `maxImageBytes` | `number` | `10485760` | |
| `acceptedImageTypes` | `string[]` | `["image/*"]` | MIME types or families. Also the file input's `accept`. |
| `acceptedFileTypes` | `string[]` | `[]` | Extensions (`".pdf"`) and/or MIME types a file may have. The "Attach a file" button shows only when this is not empty. Also that input's `accept`. |
| `maxFiles` | `number` | `10` | The most files, counted apart from the images. |
| `maxFileBytes` | `number` | `10485760` | The largest a file may be. |
| `titleMaxLength` / `textMaxLength` | `number` | `80` / `4000` | The longest title made from the first line / the longest text. |
| `renderSentExtra` | `({ close }) => ReactNode` | none | Content under the thank-you text once an item is sent, such as a link to the person's own feedback. `close()` closes the panel, so a link can close it as it is followed. Not shown while editing, sending or after a partial failure. |
| `attachmentTools` | `FeedbackAttachmentTool[]` | | |
| `attachmentActions` | `FeedbackAttachmentAction[]` | | |
| `maxVisibleTools` | `number` | `3` | "Add image" counts; "Attach a file" does not. |
| `placement` | `"bottom-right" \| "bottom-left" \| "top-right" \| "top-left" \| "inline"` | `"bottom-right"` (`"inline"` with `trigger`) | See above. |
| `trigger` | `ReactElement` | round button | Your own button. With `modalLayers`, the round button takes its place while a modal layer is open. |
| `panelSide`, `panelAlign` | `"top" \| "bottom" \| "left" \| "right"`, `"start" \| "center" \| "end"` | from `placement` | Where the panel opens. |
| `icon` | `ReactNode` | speech bubble | The icon in the round button. |
| `className` | `string` | | Merged into the round button, for example to make room for other floating buttons. Not applied in a modal layer. |
| `breakpoint` | `number` | `768` | Narrower than this many pixels the panel is a bottom sheet. |
| `closeOnOutsideInteraction` | `boolean` | `false` | |
| `modalLayers` | `boolean` | `false` | Keep the button and the panel usable above a dialog or a drawer, instead of leaving them behind it. See "Above a dialog or a drawer". |
| `open`, `defaultOpen`, `onOpenChange` | | closed | Control the panel from outside. |

## Texts

Every text is a prop, with an English default: pass only the ones you replace through `labels`. The defaults are
exported as `DEFAULT_FEEDBACK_LAUNCHER_LABELS`. A text with `{0}` or `{1}` has those replaced by the values its type
comment names (`imageCount`: images in the strip and the most allowed; `rejectedSize`: file name and the largest size).
`sizeUnits` names the units used in that size. The files have texts of their own, used only with `acceptedFileTypes`:
`attachFile` (the button), `filesList` (the list's name), `fileCount` (`"{0}/{1} files"`), `removeFile` (`"Remove {0}"`),
`rejectedFileType` (file name, then the accepted types), `rejectedFileSize` (file name, then the largest size),
`tooManyFiles`, `dropHintFiles`, and two that replace the image-only texts when a file is among those that failed:
`partlyFailedFiles` and `retryFailedFiles`. The image texts keep their words. `refused` is the text above what was
refused; it describes the heading and, followed by `attachments` or `filesList`, names those lists (see "Refused, not
failed"). The text box has no visible label, so `textField` is its accessible name
and `textPlaceholder` is what it shows while empty; an empty `sendHint` leaves the keyboard hint out. A text that ends a line before a value carries its own punctuation
(`page` is `"Page:"`, read before the page chip), and `actionOnFile` is the template of a thumbnail action's accessible name (`"{0}: {1}"`: the
action's label, then the file name). The chip of a detail has `detailsGroup` (the list's name), `detailView`, `detailEdit`
and `detailRemove` (the buttons) and `detailAction` (`"{0}: {1}"`, the button's text then the detail's label, for screen
readers); `characterCount` is the counter (`"{0}/{1}"`), `overLimit` the message while over the limit (`{0}` is how many characters
too many) and `detailsTooLong` the notice when a tool's details do not fit (`{0}` is the tool's label).

```tsx
<FeedbackLauncher
  labels={{
    open: "Geri bildirim gönder",
    title: "Geri bildirim",
    textField: "Ne oldu?",
    textPlaceholder: "Ne oldu, ne bekliyordunuz?",
    send: "Gönder",
    sendHint: "Göndermek için Ctrl+Enter",
    imageCount: "{0}/{1} görsel",
    sizeUnits: ["Bayt", "KB", "MB", "GB", "TB"],
  }}
  …
/>
```

## Look

The launcher uses the theme tokens only (`bg-popover`, `text-muted-foreground`, `text-destructive`, `text-success` …),
so light and dark both work. It adds no stylesheet; the app's Tailwind must scan the library like for any other
component.

## Common mistakes

- Calling `onSubmit` again from `onRetry`. Retry must only upload; the item is saved.
- Resolving `failed` with copies of the files. Pass back the `File` objects you were given; a copy of a file is taken
  for an image.
- Returning a file the server refused as a plain `File`. The person gets a Retry that is refused again; return
  `{ file, reason: "refused" }`.
- Uploading `files` through the image route (or the other way round). They are two lists with two limits: send each to
  the endpoint that takes it.
- Passing `acceptedFileTypes` to a person who may not attach files, or to an app whose `onSubmit` ignores `files`: the
  files would be collected and then lost. Pass it only with the upload behind it.
- Putting a URL, a page name or an environment value into the library's props from the server. Compute the page line
  and the extra fields on the client, in `onSubmit`, where the current page is known.
