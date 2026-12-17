# FeedbackLauncher: a send-feedback button and panel

## Goal

A round button, fixed at the bottom right of an app, that opens a small panel for sending feedback, in the way of a
live-chat widget:

- one text, who may see it, up to a few images (see the update below: the first version also had a title field);
- a popover on a wide screen, a bottom sheet on a narrow one;
- the app chooses where the button sits: a fixed corner, or inline in a header or toolbar, or its own button;
- sending, sent and "saved, but some images did not upload" states, with a retry that cannot save the item twice;
- an attachment toolbar that can grow: more ways to make a file (a screen capture) and edits of a file in the strip
  (drawing on it) join later without changing the form, the send flow or the upload.

Acceptance:

- Props only. No fetching, no environment, no backend names. The app passes `onSubmit`, `onRetry`, the choices and the
  texts.
- Light and dark through the theme tokens; readable at 375px; keyboard reachable; `Esc` closes and focus returns to the
  button.
- Every text is an optional prop with an English default.
- Every image, from the picker, a paste, a drop, a tool or an edit, goes through the same count, size and type checks.

## Context

- Nothing in the library is a launcher. `FileUploader` has a list and toasts that do not fit an inline strip of
  thumbnails and need a mounted toaster; `ResponsiveSheet` and `Popover` give the two containers; `DrawPad` is a
  signature pad, `ImageCanvas` only views.
- The later tools (a snipping tool, a drawing tool) are separate library pieces. This piece gives them a place to plug in.

## Approach

1. `lib/validate-attachments`: a pure `validateAttachments(current, incoming, rules, { replacing? })` returning
   `{ accepted, rejected }`, each rejection with its reason (type, then size, then count). A replacement leaves the count
   but keeps the type and size checks. Everything that adds a file calls it.
2. `custom/feedback-launcher`:
   - the whole draft (title, text, visibility, files, status, the saved item's `ref`) lives in the launcher, above the
     popover or sheet, which unmount their content when closed; closing loses nothing;
   - the picker, drop and paste use `react-dropzone`'s hook directly; errors are shown inline in a polite live region,
     not as toasts;
   - object URLs for thumbnails are made and revoked per thumbnail, so a removed or replaced file frees its URL;
   - `onSubmit` runs once; the item's `ref` and the failed files are kept, and Retry calls `onRetry(ref, failed)`
     only;
   - a tool or an action gets `{ files, hidePanel(), showPanel() }`; the launcher always brings the panel back when
     `run` settles.
3. Tests: the validator; the launcher with passed and default labels, narrow and wide, each source of files, tools and
   actions, retry that never calls `onSubmit` twice.

## Out of scope

The snipping and drawing tools themselves, and anything that reads or writes a backend.

## Update: one card, like a composer

The first panel stacked a title, a text, a list of radio buttons, a page sentence and two buttons: about eight things to
read before typing. The panel was redrawn as one quiet card, after looking at seven chat composers:

- **One text box.** No title field; `draft.title` is the first line of the text, cut on a word at `titleMaxLength`
  (default 80). The backend still gets a title, and `onSubmit`'s contract does not change.
- **Icon toolbar.** The image button and the attachment tools are icon buttons; a tool with no icon keeps its label.
- **Visibility as a chip** that opens a menu (radio items with the option's icon and description), where the radio
  list was.
- **The page as a chip** with a tooltip, still read in full by screen readers.
- **A round send button**, and `Ctrl+Enter` / `Cmd+Enter` to send (not while an input-method composition is open).
  The hint is a label and is left out on a narrow screen.
- **Suggestions**: optional buttons above the empty text box that only start the text. None by default; the app owns
  their words.
- **No Cancel.** The close button keeps the draft; to discard it, clear the text.

The panel was not released yet, so labels were removed (`titleField`, `cancel`) and added (`textPlaceholder`,
`suggestions`, `sendHint`) without a compatibility step.
