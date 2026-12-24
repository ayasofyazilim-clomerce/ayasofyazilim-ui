# DocumentViewer without `react-doc-viewer`

Research: `docs/research/2026-12-23-document-viewer-without-react-doc-viewer.md`. The owner approved the custom code
(option (a), our own small shell) on 2026-12-24.

## 1. Goal

`DocumentViewer` shows the same everyday files with our own small shell, and `react-doc-viewer` (RDV) leaves the package.

Acceptance criteria:

1. `react-doc-viewer`, `react-pdf` 9, `pdfjs-dist` 4.x, `styled-components`, `wl-msg-reader` and `canvas` 2 no longer
   reach a consumer through this package.
2. PDFs keep zoom, thumbnails, search, download, `labels`, `pdfWorkerSrc`, `onReachEnd`, `onReadProgress` and
   `onLoadError`, with the same rules as today. A window resize no longer reloads the PDF.
3. `.docx` is shown in the browser by default. No document address goes to a third party unless the app passes the
   opt-in renderer.
4. Each file is downloaded once. A failed download ends in a message, not in an endless spinner, and calls `onLoadError`.
5. A file that cannot be shown gets a clear message with a download link, and the app can replace that with its own.
6. Text comes from `labels`, colours from the theme tokens, in light and dark.

Out of scope: editing, faithful Office layout, local `.xlsx`/`.pptx`, `.msg`, TIFF, HEIC, video, `AnnotatedDocumentViewer`.

## 2. What consumers do today

A code search of the organization on 2026-12-24 found two apps. One passes only `document={{ uri, fileType }}`. The other
passes `renderers={[DocxRenderer]}` plus the callbacks, `labels` and `pdfWorkerSrc`. Neither defines a renderer of its own
nor imports an RDV re-export. So there is **no adapter for the old renderer form**, and `renderers={[DocxRenderer]}` keeps
compiling and working.

## 3. File types

| Type | Shown by |
|---|---|
| `pdf` | the PDF renderer |
| `jpg`, `jpeg`, `png`, `gif`, `webp`, `bmp`, `svg` | the image renderer |
| `docx` | `DocxPreview`, now by default |
| `txt`, `csv` | plain text, line breaks kept |
| `htm`, `html` | an `<iframe sandbox="" srcdoc>`: no scripts, no same origin, `referrerPolicy="no-referrer"` |
| `doc`, `xls`, `xlsx`, `ppt`, `pptx`, also `docx` | Microsoft's online viewer, **only** when the app passes `OfficeOnlineRenderer` |
| anything else, now also `msg` and TIFF | the "cannot be previewed" message |

Each type is matched by extension and by MIME type, without case.

## 4. API

```tsx
export type DocumentRendererProps = {
  document: DocumentType;
  /** The file. Undefined only for a renderer with `load: false` and a document without `fileData`. */
  file?: Blob;
};
export type DocumentRenderer = {
  /** Extensions without a dot and MIME types, compared without case. */
  fileTypes: string[];
  component: ComponentType<DocumentRendererProps>;
  /** false: the viewer does not download the file; the component uses `document.uri`. Default true. */
  load?: boolean;
};
```

- `renderers?: DocumentRenderer[]`: the app's come first, then the built-in ones; the first match wins. No weights.
- `renderFallback?: (document: DocumentType, reason: "unsupported" | "error") => ReactNode`: replaces the built-in
  message. Used for a type nobody shows, a failed download, and a PDF that fails to load.
- New `labels`: `loading` ("Loading document…"), `unsupported` ("This file can't be previewed."), `loadError` ("This
  document could not be loaded."), `document` ("Document", the name of an image or HTML frame without a `fileName`).
- `DocumentType.fileData` also takes a `Blob`. When it is set it **is** the source and nothing is downloaded. A `data:`
  string is decoded here (no `fetch`, which a strict `connect-src` blocks); another string is the file's text.
- `onLoadError` now fires for any type whose file cannot be loaded, once per `uri`. It does not fire for "unsupported":
  the app knows the type it passed. `onReachEnd` and `onReadProgress` stay PDF only.
- `DocxRenderer` stays exported, in the new form. `OfficeOnlineRenderer` is new, `load: false`; its docs say that the
  document's address goes to Microsoft and must be publicly reachable.
- `renderers/pdf` and `renderers/image` keep their default component export, with `DocumentRendererProps` as props.

**Removed:** every value and type re-exported from RDV.

## 5. How it works

1. **Type:** `fileType` (parameters after `;` and a leading dot cut). Without one, or with `application/octet-stream`: the
   extension of `fileName`, then of the path of `uri` (query and hash cut; not for `data:` and `blob:`).
2. **Still unknown:** the file is downloaded once with `GET` and its `Content-Type` decides; the renderer gets that same
   `Blob`. Today it is a `HEAD`, which signed storage addresses often refuse.
3. **Loading:** `fileData` as a `Blob`; else, unless `load: false`, one `fetch(uri, { signal })`. A status that is not ok is
   an error. A changed document or an unmount aborts it, and a late answer is dropped.
4. **PDF and images use `load: false`,** so pdf.js keeps its range requests for large files, an image needs no CORS
   permission, and each is downloaded once by whoever shows it. They use `file` when they get one.
5. **Remount only for another document:** the renderer's box has a key from `uri`, `fileType` and `fileName`; it stays
   mounted through resizes and re-renders. The callbacks keep today's "once per `uri`" memory in the shell. The memo
   workarounds for RDV go away.
6. **Layout:** the root keeps `relative h-full rounded-md border`; inside is one scroll box that fills it. The toolbar stays
   positioned against the root, so it does not scroll away. A renderer can use `h-full`.
7. **Images:** `<img>` in place of `ImageCanvas`. `ImageCanvas` draws at the natural size, so a phone photo would show only
   its middle; RDV fitted `jpg`/`png` files. New: fitted to the width, never enlarged at zoom 1,
   `width: calc(min(100%, <natural>px) * zoom)`, scrolled when larger. Zoom from 0.5 to 2 as today. Lost: zooming with the
   wheel and dragging, for the MIME types that had them. The `ImageCanvas` module itself stays.
8. **Text** is decoded as UTF-8, or by the charset of the `Content-Type`, or by a UTF-16 byte order mark.
9. **PDF messages:** react-pdf's fixed English "Loading PDF…" and "Failed to load PDF file." are replaced by ours.

## 6. Files

| File | Change |
|---|---|
| `src/custom/document-viewer/index.tsx` | the shell; RDV exports out |
| `…/types.ts` (new) | `DocumentType`, `DocumentRenderer`, `DocumentRendererProps` |
| `…/source.internal.ts` (new) | type detection, `fileData` to `Blob`, the loading hook |
| `…/fallback.internal.tsx` (new) | loading and "cannot be previewed" states |
| `…/controllers.tsx` | four labels |
| `…/renderers/{pdf,image,docx}.tsx` | new props |
| `…/renderers/{text,html,office-online}.tsx` (new) | small renderers |
| `package.json`, `pnpm-lock.yaml`, `jest.config.ts` | RDV out; the `pdfjs-dist>canvas` override out if nothing needs it; `pnpm exports` |
| `docs/components/{document-viewer,docx-preview}.md`, `README.md` | rewritten parts |
| `src/test/document-viewer-*.test.tsx` | the RDV mocks go; new file `document-viewer-shell.test.tsx` |

About 300 lines of new code (estimate). No new dependency.

## 7. Tests (written first where they show a fault)

- One download per file for PDF (none by the shell), text and docx; none with `fileData`, each of its forms.
- A rejected `fetch`, a 404 and an aborted one: message, `onLoadError` once, no spinner; nothing after an unmount or for the
  previous document. A PDF's load error shows our message.
- Type detection: extension, MIME with parameters, upper case, dot, query in the address, octet-stream, unknown with
  `Content-Type`.
- The app's renderer wins over ours, gets the `Blob`, keeps its state through a resize and a re-render, and starts again for
  another document.
- The PDF is **not** loaded again on a window resize (today's test, turned round).
- `docx` renders locally by default; no address contains `officeapps` without `OfficeOnlineRenderer`; with it the address
  is encoded.
- HTML frame: `sandbox=""`, no script access. Text: line breaks, Turkish letters, UTF-16.
- `renderFallback` for both reasons; the default message has the download link; labels passed in are used.
- All existing PDF tests for events, labels, search and the worker stay, with only their mounting changed.

## 8. Verification

Repository checks; `pnpm why` for the packages of criterion 1; a consumer install of the packed tarball with `npm audit`;
real Chromium with real files of each type, light and dark, 1280 and 375 px, right-to-left, a resize while a PDF is zoomed,
an offline file, a strict CSP with a self-hosted worker. Bundle size before and after.

## 9. Risks

| Risk | Answer |
|---|---|
| An app relied on Microsoft's viewer for `.xlsx` | one line: `renderers={[OfficeOnlineRenderer]}`; first in the changelog |
| `.msg` and TIFF are gone | neither app has them; download link, or the app's own renderer |
| A cross-origin text or docx file without CORS headers cannot be fetched | the same today; now it ends in a message |
| An app passes a new `fileData` object on every render | the same rule as `DocxPreview`: documented, keep it stable |
| Removed exports without a notice period | breaking minor; the security alert speaks for now, and no app uses them |

Changelog: **Changed** and **Removed** for the above, **Security** for the packages that leave.
