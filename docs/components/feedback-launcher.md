# FeedbackLauncher

`FeedbackLauncher` from `@ayasofyazilim-clomerce/ui/custom/feedback-launcher` is a round button that opens a small panel for sending feedback: one text box, who may see it, and up to a few
images, all in one quiet card (a composer, like a chat box). By default the button is fixed at the bottom right of the screen; the app can put it in another corner or in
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
      onSubmit={async (draft, images) => {
        // Save the item first, then upload each image to it. Throw if the item did not save.
        const item = await saveItem({ ...draft, page: pathname });
        const failed: File[] = [];
        for (const image of images) {
          if (!(await uploadImage(item.id, image))) failed.push(image);
        }
        return { ref: item.id, failed };
      }}
      onRetry={async (itemId, images) => {
        const failed: File[] = [];
        for (const image of images) {
          if (!(await uploadImage(itemId as string, image))) failed.push(image);
        }
        return { failed };
      }}
    />
  );
}
```

Mount it once, in the layout. By default the round button is `fixed` at the bottom right, at `z-40`: above page
content, below dialogs.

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

## What the panel does

| Part | Behaviour |
| --- | --- |
| Button | Round, bottom right, `aria-expanded`. `Esc` closes the panel and focus goes back to the button. |
| Text | One text box, required (blank is not enough), up to `textMaxLength` (default 4000). It has focus when the panel opens. `Ctrl+Enter` (`Cmd+Enter`) sends; a plain `Enter` adds a line. |
| Title | There is no title field. `draft.title` is the first line of the text, with its spaces collapsed, cut on a word with "…" at `titleMaxLength` (default 80). `draft.text` keeps everything, first line included. |
| Suggestions | `suggestions`, if you pass any: buttons above the empty text box. A press puts its `text` in the box, with focus and the cursor after it. They go once there is text and come back when it is cleared. |
| Visibility | A chip with the chosen option (its `icon` and `label`) that opens a menu of `visibilityOptions`, each with its `description`. Shown only with two or more options. |
| Page chip | `context`, if you pass it, as a small chip with a pin. Its tooltip is `labels.pageAuto`; screen readers hear "Page: /en/crew Sent with your feedback". The app builds the value; the launcher only shows it. |
| Images | Up to `maxImages` (default 5), each up to `maxImageBytes` (default 10 MiB), of `acceptedImageTypes` (default `image/*`). Added with the image button, by pasting, or by dropping on the panel; each thumbnail above the text has a remove button, with the count beside them. |
| Toolbar | Icon buttons: "Add image" and any `attachmentTools` (a tool with no `icon` shows its label); the ones that do not fit go in a "more" menu. |
| Send | A round button, `onSubmit(draft, images)`, once. While it runs the form is disabled. The hint "Ctrl+Enter to send" is not shown on a narrow screen. |
| After sending | "Thank you, we got it", the title, whatever `renderSentExtra` returns (nothing by default), and "Send another". |

A click outside the panel does not close it, as in a chat window; pass `closeOnOutsideInteraction` to change that.
Closing the panel (`Esc`, the ✕, the button) keeps what was typed, the images and the state, because the draft lives in
the launcher and not in the panel. There is no Cancel button: to discard a draft, clear the text. A finished send starts
clean the next time.

## `onSubmit`, `onRetry` and images that fail

`onSubmit(draft, images)` resolves when the item is saved, with an optional `{ ref, failed }`:

- Nothing, or an empty `failed`: all went through.
- `failed` with some of the `File` objects it was given: the item saved but those images did not upload. The panel says
  so, shows only the failed thumbnails and offers **Retry**. `ref` is whatever your app needs to attach images to the
  saved item (an id); the launcher keeps it and never reads it.
- A rejection: nothing saved. The draft stays, the panel shows the `Error`'s `message` (or the default text), and
  sending again is the first save, not a duplicate.

**Retry calls `onRetry(ref, failed)` only.** It never calls `onSubmit` again, so the item cannot be saved twice. `onRetry`
answers the same way: `{ failed }` with what still failed, or nothing when all uploaded. Without `onRetry` there is no
Retry button; **Done** drops the failed images and starts a fresh draft.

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

- **`attachmentTools`**: toolbar buttons that create files. `run(context)` resolves a `File`, a `File[]` or `null`.
- **`attachmentActions`**: a button on each thumbnail. `run(file, context)` resolves the edited `File`, or `null` to leave it.
- **`context`** is `{ files, hidePanel(), showPanel() }`: `files` is the images in the strip; `hidePanel()` takes the
  button and the panel off the screen so a screen capture does not show them, with the draft kept. The launcher brings
  them back when `run` settles, even if it never calls `showPanel()` or it throws.
- **Same checks for every source.** Whatever a tool returns, and whatever an action replaces a file with, goes through
  the same type, size and count checks as a picked, pasted or dropped file (`validateAttachments`, exported from
  `@ayasofyazilim-clomerce/ui/lib/validate-attachments`). A replacement does not count toward `maxImages`, but it must
  still pass the type and size checks; if it fails them the original stays.
- While a tool or action runs, the toolbar, the thumbnails and Send are disabled. A tool that rejects shows
  "{label} did not work. Try again." and the panel comes back.
- `maxVisibleTools` (default 3, "Add image" included) says how many buttons show; the rest go in a "more" menu. It is a
  count, not a measured width, so the toolbar is the same on the server and the client.

### Ready-made image tools

The library ships the two tools a feedback form usually wants: a **Snip** tool that captures part of the screen, and a
**Draw** action that draws on a thumbnail. Use `createSnipTool()` and `createDrawAction()` from
`@ayasofyazilim-clomerce/ui/custom/feedback-image-tools`; see [Feedback image tools](feedback-image-tools.md).

## Props

| Prop | Type | Default | Notes |
| --- | --- | --- | --- |
| `onSubmit` | `(draft, images) => Promise<{ ref?, failed? } \| void>` | required | See above. `draft` is `{ title, text, visibility }`, trimmed; the title comes from the first line of the text. |
| `onRetry` | `(ref, images) => Promise<{ ref?, failed? } \| void>` | | Uploads the failed images to the saved item. |
| `labels` | `Partial<FeedbackLauncherLabels>` | English | Every text; see below. |
| `context` | `ReactNode` | | The page chip's value, already written. |
| `visibilityOptions` | `{ value, label, description?, icon? }[]` | | Two or more to show the chip. |
| `defaultVisibility` | `string` | first option | Also the value after a reset. |
| `suggestions` | `{ label, text }[]` | none | Buttons that start the text while it is empty. |
| `maxImages` | `number` | `5` | |
| `maxImageBytes` | `number` | `10485760` | |
| `acceptedImageTypes` | `string[]` | `["image/*"]` | MIME types or families. Also the file input's `accept`. |
| `titleMaxLength` / `textMaxLength` | `number` | `80` / `4000` | The longest title made from the first line / the longest text. |
| `renderSentExtra` | `({ close }) => ReactNode` | none | Content under the thank-you text once an item is sent, such as a link to the person's own feedback. `close()` closes the panel, so a link can close it as it is followed. Not shown while editing, sending or after a partial failure. |
| `attachmentTools` | `FeedbackAttachmentTool[]` | | |
| `attachmentActions` | `FeedbackAttachmentAction[]` | | |
| `maxVisibleTools` | `number` | `3` | |
| `placement` | `"bottom-right" \| "bottom-left" \| "top-right" \| "top-left" \| "inline"` | `"bottom-right"` (`"inline"` with `trigger`) | See above. |
| `trigger` | `ReactElement` | round button | Your own button. |
| `panelSide`, `panelAlign` | `"top" \| "bottom" \| "left" \| "right"`, `"start" \| "center" \| "end"` | from `placement` | Where the panel opens. |
| `icon` | `ReactNode` | speech bubble | The icon in the round button. |
| `className` | `string` | | Merged into the round button, for example to make room for other floating buttons. |
| `breakpoint` | `number` | `768` | Narrower than this many pixels the panel is a bottom sheet. |
| `closeOnOutsideInteraction` | `boolean` | `false` | |
| `open`, `defaultOpen`, `onOpenChange` | | closed | Control the panel from outside. |

## Texts

Every text is a prop, with an English default: pass only the ones you replace through `labels`. The defaults are
exported as `DEFAULT_FEEDBACK_LAUNCHER_LABELS`. A text with `{0}` or `{1}` has those replaced by the values its type
comment names (`imageCount`: images in the strip and the most allowed; `rejectedSize`: file name and the largest size).
`sizeUnits` names the units used in that size. The text box has no visible label, so `textField` is its accessible name
and `textPlaceholder` is what it shows while empty; an empty `sendHint` leaves the keyboard hint out. A text that ends a line before a value carries its own punctuation
(`page` is `"Page:"`, read before the page chip), and `actionOnFile` is the template of a thumbnail action's accessible name (`"{0}: {1}"`: the
action's label, then the file name).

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
- Resolving `failed` with copies of the files. Pass back the `File` objects you were given.
- Putting a URL, a page name or an environment value into the library's props from the server. Compute the page line
  and the extra fields on the client, in `onSubmit`, where the current page is known.
