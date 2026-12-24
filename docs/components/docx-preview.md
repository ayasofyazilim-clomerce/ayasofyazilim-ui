# DocxPreview

`DocxPreview` from `@ayasofyazilim-clomerce/ui/custom/docx-preview` renders a Word (`.docx`) file as HTML in the browser, scaled to the container width. Nothing is uploaded: the file is read and rendered client-side with `docx-preview`, which is loaded lazily the first time a preview mounts.

## When to use

- Previewing a `.docx` the user just picked, before it is sent anywhere.
- A reflow-only preview. There is no box overlay and no pagination control; for evidence boxes use `AnnotatedDocumentViewer` with page images.
- Inside `DocumentViewer`, which uses it for Word files by default.

## Minimal example

```tsx
"use client";

import { DocxPreview } from "@ayasofyazilim-clomerce/ui/custom/docx-preview";

export function WordPreview({ file }: { file: File }) {
  return <DocxPreview file={file} onError={(e) => console.error(e)} />;
}
```

## Props

| Prop        | Type                                   | Default   | Notes                                                                                   |
| ----------- | -------------------------------------- | --------- | --------------------------------------------------------------------------------------- |
| `file`      | `Blob \| ArrayBuffer`                   | required  | A `File` is a `Blob`. A new value cancels a render still in flight.                     |
| `fit`       | `"width" \| "none"`                     | `"width"` | `"width"` scales the page down to the container width (never above 1:1) and refits on resize. |
| `labels`    | `{ loading?: string; error?: string }` | English   | Defaults: "Rendering preview…" and "This document could not be previewed.".             |
| `onError`   | `(error: unknown) => void`             | none      | Called when the file cannot be rendered (corrupt, or not a `.docx`).                    |
| `className` | `string`                               | none      | Merged onto the scrolling container.                                                    |

## Layout

The component sets the docx wrapper to hug the page's natural width (no CSS needed from the consumer). The document is built off the page, cleaned (see "Files from other people") and put on the page in one step; its size and the size of its drawings are measured once it shows, and again when a hidden tab with the preview opens. The scrolling container gets an inline `contain: layout paint style`, so nothing in the document shows outside it. Word tab stops are not laid out: `docx-preview`'s `experimental` option is off, so each tab renders as a fixed-width space and tab-aligned text (columns of figures, leader dots) can sit differently from Word.

## Status

The component moves through `loading`, `ready` or `error` (exposed as `data-status` on the container). A render that finishes after `file` changed is discarded, so only the newest file's output is shown.

## In DocumentViewer

`DocumentViewer` shows `.docx` files with `DocxPreview`, with its own `loading` and `loadError` labels. The renderer is exported as `DocxRenderer`; pass it only to put it before another renderer that also takes `.docx`.

## CSP

`docx-preview` needs `style-src 'unsafe-inline'`, `img-src data:` and `font-src data:` (images are embedded as data URIs). A web page embedded in the file is shown in an `<iframe srcdoc>`, which follows the app's own policy too.

## Files from other people

A Word file can carry links and whole web pages (an "alternative content" part). The preview treats both as untrusted:

- **Styles** are cleaned before anything is on the page. Only the rules, properties and values that `docx-preview` writes itself stay, every rule works only inside this preview, and no style can name an address, so showing a file asks nothing from the web. The app's own CSS still reaches the document (`.docx …`).
- **Fonts** embedded in the file get a name of their own, so a file cannot replace a font of the app.
- **Class names** of the app are removed from the document, and **bookmarks** get new ids (`docx-<n>-<name>`, new ones in each render), so they never clash with an id of the app.
- **Links** keep only `http:`, `https:`, `mailto:`, `tel:` and links inside the document. Any other link stays as text. Links to another site carry `rel="noopener noreferrer"`.
- **Embedded web pages** are shown in a frame with an empty `sandbox` and a policy of its own: no scripts, no forms, and no access to the app. Their HTML is cleaned with DOMPurify first, so they ask nothing from the web either. Pictures that such a page loads from the web are not shown, and its links are plain text.

What cannot be cleaned is not shown: the preview then has the error label. The document can still look like anything inside its own box, such as a form that is none. These lists are ours and not a border of the browser: limit `img-src` and `font-src` in the app's CSP if you need a second one.

## Testing in jsdom

jsdom has no `CSSStyleSheet.replaceSync`, which the cleaning needs, so a test that shows a real `.docx` gets the error label. Add this to the test set-up:

```ts
CSSStyleSheet.prototype.replaceSync = function (text) {
  const frame = document.createElement("iframe");
  document.body.append(frame);
  const style = document.createElement("style");
  style.textContent = text;
  frame.contentDocument!.head.append(style);
  Object.defineProperty(this, "cssRules", { value: style.sheet!.cssRules });
  frame.remove();
};
```

A test that mocks `docx-preview` must mock `parseAsync` and `renderDocument` (which returns an array of nodes), not `renderAsync`.

## Common mistakes

- **Legacy `.doc`, `.pptx`, `.xlsx`.** Only OOXML Word (`.docx`) renders; anything else shows the error label.
- **Passing a new `Blob` every render.** The effect re-runs on identity change; keep the same `file` object while it is unchanged.
- **Expecting an overlay.** Reflow only.
