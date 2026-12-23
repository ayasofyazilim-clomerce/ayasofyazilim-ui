# RichTextEditor

A rich text editor on [ProseMirror](https://prosemirror.net) that reads and writes HTML: headings, bold, italic, underline,
strikethrough, bulleted and numbered lists, quotes and links, with undo and redo. It has no images.

```tsx
import { RichTextEditor } from "@ayasofyazilim-clomerce/ui/custom/rich-text-editor";

<span id="content-label">Text</span>
<RichTextEditor
  aria-labelledby="content-label"
  name="content"
  defaultValue={section.content}
  labels={{ bold: t("Bold"), italic: t("Italic") }}
/>;
```

Inside a form, `name` puts the HTML in a hidden input, so the form posts it like any field. To keep the value
yourself, pass `value` and `onChange` instead.

## Showing what it writes

Show the HTML with [`HtmlContent`](html-content.md): it sanitizes it, and the editor uses the same prose styles, so
the text looks the same while it is edited and when it is read. The editor's HTML is user input: never show it
without sanitizing it.

## What it accepts

- Headings at two levels (`h2`, `h3`), paragraphs, lists, quotes, code, line breaks and rules, and bold, italic,
  underline, strikethrough and links. Anything else in `defaultValue` or `value`, such as images, is dropped.
- Links: web (`http`, `https`) and email (`mailto`) addresses only. An address without a scheme gets `https://`.
  Links open in a new tab with `rel="noopener noreferrer"`. A click on a link while editing doesn't follow it.
- Pasted HTML keeps the formatting in this list. Pasted plain text stays text, Markdown signs too; web and email
  addresses in it become links. An address pasted over selected text links that text.

When the text ends in a heading, list, quote or rule, the editor shows an empty paragraph after it to type in. It
becomes part of the HTML with the person's first change, not before.

## On the server

The editor is created only in the browser, so the server render and the first render show `fallback`, a skeleton by
default.

## Props

| Prop | Type | Default | What |
| --- | --- | --- | --- |
| `defaultValue` | `string` | `""` | the HTML to start with |
| `value`, `onChange` | `string`, `(html) => void` | | the HTML, when you keep the value; `onChange` gets `""` when there is no text |
| `name` | `string` | | puts the HTML in a hidden input of this name |
| `disabled` | `boolean` | `false` | shows the text without letting anyone change it; like a disabled input, it is not posted with the form |
| `id`, `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-invalid` | | | go to the editable area |
| `labels` | `Partial<RichTextEditorLabels>` | English | the toolbar's texts |
| `fallback` | `ReactNode` | a skeleton | shown before the editor exists |
| `className`, `contentClassName` | `string` | | the frame, and the editable area (such as `min-h-96`) |

## Texts

Every text is in `labels`, with the English defaults in `DEFAULT_RICH_TEXT_EDITOR_LABELS`: `toolbar` (the toolbar's
name), `bold`, `italic`, `underline`, `strike`, `heading2`, `heading3`, `bulletList`, `orderedList`, `quote`, `link`,
`removeLink`, `undo`, `redo`, and for the link form `linkAddress`, `applyLink`, `cancel` and `invalidLink`.

## Accessibility

- The editable area is a multi-line `textbox`: name it with `aria-labelledby` or `aria-label`. A
  `<label htmlFor>` doesn't name it, because it is not a form field.
- The toolbar is a named `toolbar`: Tab reaches it once, and the arrow keys move between its buttons. Toggles say
  whether they are on with `aria-pressed`. Link opens a small dialog for the address, and needs selected text or
  the cursor in a link.
- Tab in a list makes the item a sub-item of the one before it, and Shift+Tab brings it back. Tab at the start of the
  text after a list moves that text into the last item. Elsewhere both keys move the focus.

## Keys and typing

Ctrl is Cmd on a Mac.

| Keys | What |
| --- | --- |
| Ctrl+B, I, U · Ctrl+Shift+S · Ctrl+E | bold, italic, underline · strikethrough · code |
| Ctrl+Alt+2, 3, 0 · Ctrl+Alt+C | heading, subheading, paragraph · code block |
| Ctrl+Shift+7, 8, B | numbered list, bulleted list, quote |
| Ctrl+Z · Ctrl+Shift+Z or Ctrl+Y | undo · redo |
| Shift+Enter | a line break; leaves a code block |

At the start of a line, `## `, `### `, `- `, `1. `, `> `, `---` and three backticks with a space make the block they
stand for; `**bold**`, `*italic*`, `~~strikethrough~~` and a word in backticks format as they are typed. Backspace right
after brings back what was typed.

## If your app uses ProseMirror too

Two copies of `prosemirror-model` in one app don't work together. If your app also depends on `prosemirror-*`, run your
package manager's dedupe after an update (`pnpm dedupe`).
