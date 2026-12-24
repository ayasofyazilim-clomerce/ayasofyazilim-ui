# DocumentViewer

`DocumentViewer` from `@ayasofyazilim-clomerce/ui/custom/document-viewer` shows one document, read only, in a bordered viewer. PDFs get zoom, thumbnails and text search. Everything it shows by default stays in the browser: no document or address goes to a third party.

## When to use

- Showing a single uploaded or stored document next to a form or results.
- Any PDF preview. PDFs are rendered with pdf.js, which needs a worker file served from somewhere; this component lets the consumer choose where.

## Minimal example

```tsx
import DocumentViewer from "@ayasofyazilim-clomerce/ui/custom/document-viewer";

export function Preview({ url }: { url: string }) {
  return (
    <DocumentViewer
      document={{ uri: url, fileType: "pdf" }}
      pdfWorkerSrc="/pdf.worker.min.mjs"
    />
  );
}
```

## What it shows

| Type | How |
| ---- | --- |
| `pdf` | pdf.js: zoom, thumbnails, search, reading events |
| `jpg`, `png`, `gif`, `webp`, `bmp`, `svg` | a picture, fitted to the width, with zoom |
| `docx` | in the browser, with `DocxPreview` (see `docx-preview.md`) |
| `txt`, `csv` | plain text (UTF-8, UTF-16 with a mark, or the charset in the `Content-Type`) |
| `html` | in a locked frame: no scripts, no access to the app, and it loads nothing from the web. The page is cleaned with DOMPurify first, so its links are plain text. Read as UTF-8 or by the `Content-Type`; a `<meta charset>` in the file is not read |
| `doc`, `xls`, `xlsx`, `ppt`, `pptx` | only with `OfficeOnlineRenderer`, see "Office files at Microsoft" |
| anything else | a message with a download link, or your own `renderFallback` |

**The type** comes from the first of these that something can show: `fileType` (an extension or a MIME type), the type of a `Blob` or `data:` address, the extension of `fileName`, the extension of `uri`. If none is known, the viewer asks the server once and uses its `Content-Type`. Pass `fileType` when the address does not tell the truth, such as `/view.html?id=5` for a PDF.

**The file** is downloaded once (a PDF of unknown type is asked for twice: the first answer only names the type, and its content is dropped). PDFs and pictures are loaded by address, so pdf.js can read a large file in parts. Text, HTML and Word files are fetched, so a file on another origin needs that server's CORS permission. With `fileData` nothing is downloaded. A picture passed as a `Blob` or `ArrayBuffer` is shown from a `blob:` address, so a strict CSP needs `img-src blob:`; a `data:image/…` address stays as it is and needs `img-src data:`.

## Props

| Prop           | Type            | Default                       | Notes                                                                         |
| -------------- | --------------- | ----------------------------- | ----------------------------------------------------------------------------- |
| `document`     | `DocumentType`  | required                      | `{ uri, fileType?, fileName?, fileData? }`. `fileData` is a `Blob`, an `ArrayBuffer`, a `data:` address or text, and is then the source. |
| `className`    | `string`        | none                          | Merged onto the viewer root.                                                  |
| `renderers`    | `DocumentRenderer[]` | `[]`                     | Your own renderers. They come before the built-in ones; see "Your own renderer". |
| `renderFallback` | `({ document, reason }) => ReactNode` | a message with a download link | What to show for a type nobody can preview (`reason: "unsupported"`) or a file that could not be loaded (`"error"`). |
| `pdfWorkerSrc` | `string`        | `DEFAULT_PDF_WORKER_SRC` (CDN) | URL of the pdf.js worker file. Applied when the PDF renderer renders, not at import. |
| `labels`       | `DocumentViewerLabels` | English                | Every text of the viewer. Each key is optional; see below. |
| `onReachEnd`   | `(document: DocumentType) => void` | none        | Called once when the person has scrolled to the end of a PDF. **PDFs only.** See "Reading to the end". |
| `onReadProgress` | `(progress: ReadProgress) => void` | none | Called as a PDF is read, with the furthest page that has been on screen and the page count. **PDFs only.** See "Reading progress". |
| `onLoadError`  | `(document: DocumentType) => void` | none        | Called once when a document could not be shown. See "When a document cannot be shown". |

Also exported from the same path:

- `DEFAULT_PDF_WORKER_SRC`: `https://cdn.jsdelivr.net/npm/pdfjs-dist@<pdfjs.version>/build/pdf.worker.min.mjs`.
- `applyPdfWorkerSrc(src?)`: sets `pdfjs.GlobalWorkerOptions.workerSrc` to `src ?? DEFAULT_PDF_WORKER_SRC` and returns the value it set.
- `PdfWorkerSrcProvider` / `usePdfWorkerSrc()`: the context `DocumentViewer` uses to hand `pdfWorkerSrc` to the PDF renderer. Use the provider directly if you render the PDF renderer yourself.
- `ReachEndProvider` / `useReachEnd()`: the context `DocumentViewer` uses to hand `onReachEnd` to the PDF renderer. Use the provider directly if you render the PDF renderer yourself; its `value` is the function the renderer calls, and without one the renderer watches nothing.
- `ReachEndMarker` (from `@ayasofyazilim-clomerce/ui/custom/document-viewer/reach-end`): the 1px marker the PDF renderer puts after its last page. A renderer of your own can use it: render it at the end of the scrolling content with `armed` set once the content has its real size, and it calls `onReach` once when it has been in view.
- `LoadErrorProvider` / `useLoadError()`: the same for `onLoadError`; its `value` is a function with no arguments that the renderer calls when its document could not be shown. Your own renderer that calls it reports the failure and shows its own error; the viewer's message does not appear.
- `DocxRenderer` (the built-in Word renderer) and `OfficeOnlineRenderer`.
- `DocumentRenderer`, `DocumentRendererProps`, `DocumentType`: the types for a renderer of your own.
- `ReadProgressProvider` / `useReadProgress()`: the same for `onReadProgress`; its `value` is a function that takes the furthest page and the page count. `ReadProgressObserver` and `showsPage` (from `@ayasofyazilim-clomerce/ui/custom/document-viewer/read-progress`) are what the PDF renderer uses to watch its pages.
- `ReportReachEnd`, `ReportLoadError` and `ReportReadProgress`: the types of the three providers' `value` functions.

## Reading to the end

`onReachEnd` tells the app that the person has scrolled to the end of a PDF. Use it where a person must read a document before they can go on, for example to unlock an "Accept" button under a terms PDF:

```tsx
const [read, setRead] = useState(false);

<DocumentViewer
  document={{ uri: termsUrl, fileType: "pdf" }}
  onReachEnd={() => setRead(true)}
/>
<Button disabled={!read}>Accept</Button>
```

What counts as the end:

- The bottom of the last page has been visible inside the viewer's scroll area, **after every page has been drawn**. A page that is still loading is almost empty, so the end is not looked for until all pages are on screen.
- A PDF that fits the viewer is reported as soon as it is drawn, without a scroll.
- It is called once for each `document.uri` (and `fileData`) while the viewer stays mounted, with that `document`. Scrolling back and forth, zooming, searching and re-rendering the app (for example setting state inside `onReachEnd`) report nothing more. Show another `uri` and it starts again.
- It is never called for a PDF that fails to load, or for one with a page that fails to draw.
- Leave `onReachEnd` out and nothing is watched: no marker is added and no observer is made.

**PDFs only.** Images, Word files and text never call `onReachEnd`. If a document can be one of those, do not wait for the event alone: decide in your app what counts for them (for example "opened").

Without `IntersectionObserver` the end cannot be seen, so a PDF is reported as soon as every page has been drawn: the check fails open, not closed.

The callback may be an inline function; the latest one is always called.

## When a document cannot be shown

The viewer shows a message with a download link: "This document could not be loaded." for a damaged, password-protected or unreachable file, and "This file can't be previewed." for a type nobody shows. Replace it with `renderFallback`:

```tsx
<DocumentViewer
  document={document}
  renderFallback={({ document, reason }) => (
    <NoPreview href={document.uri} failed={reason === "error"} />
  )}
/>
```

`onReachEnd` and `onReadProgress` never fire for a PDF that fails. An app that makes a person read a PDF before they can go on would wait for an end that never comes. `onLoadError` tells it:

```tsx
<DocumentViewer
  document={{ uri: termsUrl, fileType: "pdf" }}
  onReachEnd={() => setRead(true)}
  onLoadError={() => setCannotShow(true)}
/>
```

- It gets the `document` that failed, for any type, and is called once for each `document.uri` (and `fileData`) while the viewer stays mounted. Zooming, searching and re-rendering the app report nothing more. Show another file and it starts again.
- A PDF with a page that fails to draw is reported too; its other pages stay on screen. After it, `onReachEnd` and `onReadProgress` stay silent for that file.
- It is **not** called for a type that nobody can preview: the app knows the type it passed.
- Leave it out and a failure is not reported; the message is still shown.

## Reading progress

`onReadProgress` tells the app how far a PDF has been read, for example to show "Page 2 of 5" next to each file of a record while the end is still to come:

```tsx
const [progress, setProgress] = useState<ReadProgress>();

<DocumentViewer
  document={{ uri: termsUrl, fileType: "pdf" }}
  onReadProgress={setProgress}
  onReachEnd={() => setRead(true)}
/>
<span>{progress ? `Page ${progress.furthestPage} of ${progress.pageCount}` : "Not opened"}</span>
```

`progress` is `{ document, furthestPage, pageCount }`. What counts:

- **A page is on screen** once at least half of it shows, or at least half of the viewer. The second rule is for a page taller than the viewer (at high zoom it can never show half of itself). A page that only touches the edge of the viewer does not count. So a viewer that shows page 1 in full and the top of page 2 reports page 1, not page 2.
- **What shows is what a person can see:** the browser clips the pages by the viewer, by every scroller around it and by the browser window, the same way as for `onReachEnd`. So a viewer without a fixed height inside a scrolling page counts only the part of it that is on screen, and a viewer that is scrolled out of sight reports nothing until it is scrolled into view. The viewer's height is the smaller of the browser window and every box that clips the pages (the viewer's own scroll box, and any scroller around it), so it does not change as the page scrolls: a viewer that is half out of the window is still the whole viewer, and a thin slice of the next page does not count when the page scrolls past.
- **Pages are looked at only after every page has been drawn**, for the same reason as the end: a page that is still loading is almost empty.
- **It is called when the first page is on screen** (usually page 1), and after that only when the furthest page moves on. Scrolling back up, zooming and searching report nothing, and for a `uri` the furthest page never goes back while the viewer stays mounted.
- **With `onReachEnd`:** when the end of the last page is seen, the last page is reported first, so `furthestPage` reaches `pageCount` before the end event or with it. It can also reach `pageCount` earlier, while the end of the last page is still below.
- It is never called for a PDF that fails to load or to draw, and **only for PDFs**, like `onReachEnd`.
- Without `IntersectionObserver` the pages cannot be seen, so the last page is reported once the PDF is drawn.
- A page is handed over once: the PDF renderer drops a page that is not further than the last it handed over (the end of the last page and the page observer can both report the last page). For a document it starts again at page 1.
- Leave `onReadProgress` out and nothing is watched.

The callback may be an inline function; the latest one is always called.

## Labels

The toolbar buttons are icon-only; each one gets its `aria-label` and `title` from `labels`. Pass the app's own translations:

```tsx
<DocumentViewer
  document={{ uri: url, fileType: "pdf" }}
  labels={{
    zoomIn: "Yakınlaştır",
    zoomOut: "Uzaklaştır",
    showThumbnails: "Küçük resimleri göster",
    hideThumbnails: "Küçük resimleri gizle",
    download: "İndir",
    search: "Ara",
    searchPlaceholder: "Belgede ara",
    loading: "Belge yükleniyor…",
    unsupported: "Bu dosyanın önizlemesi yok.",
    loadError: "Belge yüklenemedi.",
    document: "Belge",
  }}
/>
```

| Key               | Default              | Used for                                               |
| ----------------- | -------------------- | ------------------------------------------------------ |
| `zoomIn`          | `Zoom in`            | the zoom-in button                                     |
| `zoomOut`         | `Zoom out`           | the zoom-out button                                    |
| `showThumbnails`  | `Show thumbnails`    | the thumbnails button while the thumbnails are hidden  |
| `hideThumbnails`  | `Hide thumbnails`    | the thumbnails button while the thumbnails are shown   |
| `download`        | `Download`           | the download link                                      |
| `search`          | `Search`             | the search button and the search field's `aria-label`  |
| `searchPlaceholder` | `Search in document` | the search field's placeholder                       |
| `loading`         | `Loading document…`  | while a document loads                                 |
| `unsupported`     | `This file can't be previewed.` | a type nobody can preview                   |
| `loadError`       | `This document could not be loaded.` | a failed file, announced to screen readers |
| `document`        | `Document`           | the name of a document without a `fileName`            |

`DEFAULT_DOCUMENT_VIEWER_LABELS` holds the defaults. `DocumentViewerLabelsProvider` / `useDocumentViewerLabels()` are the context `DocumentViewer` uses to hand `labels` to its renderers; use the provider directly if you render a renderer yourself.

The PDF search matches the typed text literally and case-insensitively: `(`, `[`, `*` or `.` are not treated as regular-expression syntax. Zoom moves in steps of 0.1 between 0.5 and 3 for PDFs and between 0.5 and 2 for images; the zoom button at a limit is disabled.

## Your own renderer

```tsx
import DocumentViewer, {
  type DocumentRenderer,
} from "@ayasofyazilim-clomerce/ui/custom/document-viewer";

const renderers: DocumentRenderer[] = [
  { fileTypes: ["dwg"], component: ({ file }) => (file ? <DrawingViewer file={file} /> : null) },
];

<DocumentViewer document={document} renderers={renderers} />;
```

- `fileTypes` takes extensions and MIME types, in any case. The first renderer that knows the type wins, yours before the built-in ones, so you can replace those too.
- `component` gets `{ document, file }`. `file` is a `Blob`: use `file.arrayBuffer()`, `file.text()` or `URL.createObjectURL(file)`. With `load: false` the viewer downloads nothing and the component uses `document.uri`.
- It gets the viewer's full width, and `h-full` fills the height when the viewer has one. It keeps its state until another document is shown.
- **Define `component` outside render.** The list itself may be inline.

## Office files at Microsoft

`.xlsx`, `.pptx` and the old Office formats have no preview here. If your documents are public, an app can opt in to Microsoft's online viewer:

```tsx
import DocumentViewer, { OfficeOnlineRenderer } from "@ayasofyazilim-clomerce/ui/custom/document-viewer";

<DocumentViewer document={document} renderers={[OfficeOnlineRenderer]} />;
```

**The document's address goes to Microsoft**, and its servers download the file. So the address must be a full one that anybody can open; a signed address hands the file over. The file itself is never sent: with `fileData`, or a `data:` or `blob:` address, the viewer shows its message. It takes `.docx` files too; pass `renderers={[DocxRenderer, OfficeOnlineRenderer]}` to keep those in the browser. The CSP needs `frame-src https://view.officeapps.live.com`.

## Serving the worker yourself (strict CSP)

By default the worker is loaded from the jsDelivr CDN. A consumer with a strict Content-Security-Policy (no third-party `script-src` / `worker-src`) serves the worker file itself and passes its URL as `pdfWorkerSrc`:

1. Copy `pdf.worker.min.mjs` from the `pdfjs-dist` package that the library's `react-pdf` uses (`node_modules/pdfjs-dist/build/pdf.worker.min.mjs`) into the consumer's `public/` folder, for example as `public/pdf.worker.min.mjs`.
2. Pass `pdfWorkerSrc="/pdf.worker.min.mjs"`.
3. Allow `worker-src 'self'` (and `script-src 'self'`) in the CSP.

## Common mistakes

- **Version mismatch.** The worker file must match `pdfjs.version` of the library's `react-pdf` (pdfjs-dist 5.4.296 today). pdf.js refuses to run when the API and worker versions differ. Update the copied file whenever the library's `react-pdf` is bumped.
- **Relying on import side effects.** Importing the renderer no longer sets the worker; it is set when a PDF is rendered. Code that read `pdfjs.GlobalWorkerOptions.workerSrc` right after import now sees the pdf.js default until a PDF renders.
- **Different `pdfWorkerSrc` on several viewers.** pdf.js has one global worker setting; the last PDF renderer to render wins. Use one URL per page.
- **A new `fileData` object on every render.** It is a new document each time, so the viewer starts again. With a callback that sets state (`onLoadError`, `onReadProgress`) that never ends. Keep it stable: `const document = useMemo(() => ({ uri: id, fileData: new Blob([bytes]) }), [id, bytes])`.
