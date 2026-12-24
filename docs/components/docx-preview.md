# DocxPreview

`DocxPreview` from `@ayasofyazilim-clomerce/ui/custom/docx-preview` renders a Word (`.docx`) file as HTML in the browser, scaled to the container width. Nothing is uploaded: the file is read and rendered client-side with `docx-preview`, which is loaded lazily the first time a preview mounts.

## When to use

- Previewing a `.docx` the user just picked, before it is sent anywhere.
- A reflow-only preview. There is no box overlay and no pagination control; for evidence boxes use `AnnotatedDocumentViewer` with page images.
- Inside `DocumentViewer`, through the opt-in `DocxRenderer` (below). The default `DocumentViewer` renderers stay as they are: its built-in Office renderer sends the document URL to a third party, which `DocxRenderer` does not.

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

The component sets the docx wrapper to hug the page's natural width (no CSS needed from the consumer) and renders into a hidden, attached staging node so the page's natural size and its page breaks are measured correctly. Word tab stops are not laid out: `docx-preview`'s `experimental` option is off, so each tab renders as a fixed-width space and tab-aligned text (columns of figures, leader dots) can sit differently from Word.

## Status

The component moves through `loading`, `ready` or `error` (exposed as `data-status` on the container). A render that finishes after `file` changed is discarded, so only the newest file's output is shown.

## Opt-in DocumentViewer renderer

```tsx
import DocumentViewer, { DocxRenderer } from "@ayasofyazilim-clomerce/ui/custom/document-viewer";

<DocumentViewer document={{ uri: url, fileType: "docx" }} renderers={[DocxRenderer]} />;
```

`DocxRenderer` has weight 1 and handles `docx` and `application/vnd.openxmlformats-officedocument.wordprocessingml.document`. It loads the file as an `ArrayBuffer` and renders `DocxPreview` with its default labels. It is exported but never added to the default list.

## CSP

`docx-preview` needs `style-src 'unsafe-inline'`, `img-src data:` and `font-src data:` (images are embedded as data URIs). A web page embedded in the file is shown in an `<iframe srcdoc>`, which follows the app's own policy too.

## Files from other people

A Word file can carry links and whole web pages (an "alternative content" part). The preview treats both as untrusted:

- **Links** keep only `http:`, `https:`, `mailto:`, `tel:` and links inside the document. Any other link stays as text. Links to another site carry `rel="noopener noreferrer"`.
- **Embedded web pages** are shown in a frame with an empty `sandbox` and a policy of its own: no scripts, no forms, no access to the app, and no requests by itself. Pictures that such a page loads from the web are not shown. A link in it opens inside that same locked frame.

The file's **styles** are not isolated: a prepared file can change how the page around it looks, or load a picture from the web and so tell its sender that it was opened. It cannot run anything. Limit `img-src` and `font-src` in the app's CSP if that matters.

## Common mistakes

- **Legacy `.doc`, `.pptx`, `.xlsx`.** Only OOXML Word (`.docx`) renders; anything else shows the error label.
- **Passing a new `Blob` every render.** The effect re-runs on identity change; keep the same `file` object while it is unchanged.
- **Expecting an overlay.** Reflow only.
