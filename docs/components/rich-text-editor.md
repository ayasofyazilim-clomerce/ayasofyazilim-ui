# RichTextEditor

A rich text editor on [TipTap](https://tiptap.dev) that reads and writes HTML: headings, bold, italic, underline,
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

## On the server

TipTap creates the editor only in the browser (`immediatelyRender: false`), so the server render and the first
render show `fallback`, a skeleton by default.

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
- TipTap's keyboard shortcuts work: Ctrl or Cmd with B, I, U, Z, and Shift+Z.
