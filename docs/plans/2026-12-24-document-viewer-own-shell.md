# DocumentViewer without `react-doc-viewer`

Research: `docs/research/2026-12-23-document-viewer-without-react-doc-viewer.md`. The owner approved the custom code
(option (a), our own small shell) on 2026-12-24. Third version; an independent review
passed it.

**Depends on** the fix that makes `DocxPreview` safe for files from other people (its own PR, first): this plan makes
`DocxPreview` the default for Word files.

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
| `htm`, `html` | an `<iframe sandbox="" srcdoc>` with a policy of its own in front of the file's HTML: no scripts, no access to the app, no requests by itself (the same helper as embedded pages in Word files) |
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
- `renderFallback?: (state: { document: DocumentType; reason: "unsupported" | "error" }) => ReactNode`: replaces the
  built-in message. One object, so it can gain members. Used for a type nobody shows and for every failure in §5.6.
- New `labels`: `loading` ("Loading document…"), `unsupported` ("This file can't be previewed."), `loadError` ("This
  document could not be loaded."), `document` ("Document", the name of the scroll
  box, an image or an HTML frame without a `fileName`).
- `DocumentType.fileData` also takes a `Blob`. When it is set it **is** the source and nothing is downloaded. A `data:`
  string is decoded here (no `fetch`, which a strict `connect-src` blocks); another string is the file's text.
- `onLoadError` now fires for any type whose file cannot be loaded, once per `uri`. It does not fire for "unsupported":
  the app knows the type it passed. `onReachEnd` and `onReadProgress` stay PDF only.
- `DocxRenderer` stays exported, in the new form. `OfficeOnlineRenderer` is new, `load: false`; its docs say that the
  document's address goes to Microsoft and must be publicly reachable.
- `renderers/pdf` and `renderers/image` keep their default component export, with `DocumentRendererProps` as props.

**Removed:** every value and type re-exported from RDV.

## 5. How it works

1. **Type:** candidates in this order: `fileType` (parameters after `;` and a leading dot cut), the MIME type of the
   `Blob` or `data:` address, the extension of `fileName`, the extension of the path of `uri` (query and hash cut; not for
   `data:` and `blob:`), and `text/plain` for a `fileData` string that is not a `data:` address. The first candidate that a
   renderer handles wins. It is turned into one canonical name (`application/pdf` and `pdf` are both `pdf`) before the key,
   the load rule and the download name use it. The docs say: pass `fileType` when the address does not tell the truth.
2. **No candidate matches:**
   - an explicit, specific `fileType` (`xlsx`): "unsupported" at once, without a request;
   - `fileData` or a `data:` address: "unsupported", never a request;
   - otherwise (`fileType` missing, `application/octet-stream` or `binary/octet-stream`; also `/download.php?id=5` or
     `/report.v2`, whose "extension" nobody handles): one `GET`, whose `Content-Type` is read first. If nobody shows that
     type, or its renderer has `load: false`, the body is cancelled, and the renderer gets the `uri` as usual. Otherwise the
     same response becomes the `Blob`. Today it is a `HEAD`, which signed storage addresses often refuse.
3. **Source:** `fileData` as a `Blob`, memoised on the `fileData` value; a `data:` address, in `uri` too, is decoded here;
   else, unless `load: false`, one `fetch(uri, { signal })`. The `Blob` gets the detected MIME type when it has none (an
   SVG without one does not load). A status that is not ok is an error. A changed source or an unmount aborts the request;
   an abort is never an error and never calls `onLoadError`.
4. **What starts a load:** only the source (`uri` and the `fileData` identity), the resolved type and the matched `load`
   value. Never the renderer object or the array: `renderers={[{ fileTypes, component }]}` written inline must neither
   fetch nor mount again. `component` itself must be defined outside render (documented).
5. **Source id:** a counter that goes up when `uri` or the `fileData` identity changes. It is only for the renderer's key
   (with the resolved type) and the error state, so another file under the same `uri` starts clean, and a `fileName` that
   arrives late does not reload. The three "already reported" memories are keyed by the pair (`uri`, `fileData` identity),
   not by the counter: going from A to B and back to A reports A once, as today.
6. **Failures:** the shell always gives its renderers an internal, unexported failure callback, whether or not the app
   passes `onLoadError`. It shows the fallback with reason `error` and calls `onLoadError` if there is one. Wired to: a
   failed download, a PDF load or source error, `<img>` `error`, `DocxPreview` `onError`. A built-in renderer used on its
   own has no internal callback and calls `useLoadError()`. A PDF **page** that fails to draw always uses `useLoadError()`
   only: it is reported as today and the pages stay on screen. An app's own renderer that calls `useLoadError()` reports the
   failure and shows its own error; the fallback does not appear (documented).
7. **PDF and images use `load: false`,** so pdf.js keeps its range requests for large files, an image needs no CORS
   permission, and each is downloaded once by whoever shows it. They use `file` when there is one.
8. **Layout:** the root keeps `relative h-full overflow-hidden rounded-md border`; inside is one scroll box that fills it.
   The toolbar stays positioned against the root. A renderer can use `h-full`. The memo workarounds for RDV go away.
9. **Images:** `<img>` in place of `ImageCanvas`. `ImageCanvas` draws at the natural size, so a phone photo would show only
   its middle; RDV fitted `jpg`/`png` files. New: fitted to the width, never enlarged at zoom 1,
   `width: calc(min(100%, <natural>px) * zoom)`, or `100%` when the natural width is 0, scrolled when larger. Zoom from 0.5
   to 2 as today. `complete` and `naturalWidth` are read on mount, for an image that was ready or broken before hydration.
   Lost: zooming with the wheel and dragging, for the MIME types that had them. The `ImageCanvas` module itself stays.
10. **Paper:** images and HTML frames get the white background PDFs have, so dark text stays readable in dark mode.
11. **Text** is decoded as UTF-8, or by the charset of the `Content-Type`, or by a UTF-16 byte order mark.
12. **PDF messages:** react-pdf's fixed English "Loading PDF…" and "Failed to load PDF file." are replaced by ours;
    `DocxPreview` gets `labels.loading` and `labels.loadError`.
13. **Download links** become a plain `<a target="_blank" rel="noopener noreferrer">`: `next/link` prefetches in production
    and could request the file again; browsers ignore `download` for another origin, so the new tab stays. The `download`
    name is `fileName`, else `labels.document` with the resolved type's extension.
    With `fileData` they use an object URL of type `application/octet-stream` (an HTML or SVG `blob:` address opened in a
    tab would run in the app's origin), revoked when the file changes or the viewer goes.
14. **Accessibility:** loading is `role="status"`, an error `role="alert"`, "unsupported" is plain text; the scroll box is a
    focusable region named by `fileName` or `labels.document`, so the arrow keys scroll it; images get `alt` and frames
    `title` from the same name.

## 6. Files

| File | Change |
|---|---|
| `src/custom/document-viewer/index.tsx` | the shell; RDV exports out |
| `…/types.ts` (new) | `DocumentType`, `DocumentRenderer`, `DocumentRendererProps` |
| `…/source.internal.ts` (new) | type detection, `fileData` to `Blob`, the loading hook |
| `…/fallback.internal.tsx` (new) | loading and "cannot be previewed" states |
| `…/controllers.tsx` | four labels; the plain download link |
| `…/renderers/{pdf,image,docx}.tsx` | new props |
| `…/renderers/{text,html,office-online}.tsx` (new) | small renderers |
| `package.json`, `pnpm-lock.yaml`, `jest.config.ts` | RDV out; the `pdfjs-dist>canvas` override out if nothing needs it; `pnpm exports` |
| `docs/components/{document-viewer,docx-preview}.md`, `README.md` | rewritten parts |
| `src/test/theme-fixed-colours.test.ts` | allows the paper's `bg-white` in the image and HTML renderers |
| `src/test/document-viewer-*.test.tsx` | the RDV mocks go; new file `document-viewer-shell.test.tsx` |

About 300 lines of new code (estimate). No new dependency.

## 7. Tests (written first where they show a fault)

- One download per file for PDF (none by the shell), text and docx; none with `fileData`, each of its forms.
- A rejected `fetch` and a 404: message, `onLoadError` once, no spinner. An abort, an unmount and the previous document's
  late answer: nothing. StrictMode: the first request is aborted, nothing is reported, the second one is shown.
- Each failure of §5.6 shows the message **with and without** `onLoadError`; a page that fails to draw keeps the pages.
- Another `Blob` under the same `uri`: a clean renderer, and the end, the progress and an error are reported again. The
  same `Blob` and a new `document` object: nothing starts again. The error goes away with the next file.
- An inline renderer list with a stable component: one request, no remount. A late `fileName`: no reload, also when
  the type first came from the `Content-Type`.
- `/download.php?id=5`, `/report.v2` and octet-stream ask the network; `xlsx`, `fileData` and `data:` never do. A `Blob`'s
  own type is used. From A to B and back to A: one report for A. A PDF renderer on its own reports through the provider.
- Unknown type: the body of a type nobody shows is cancelled; a PDF found that way is not read by the shell.
- Type detection: extension, MIME with parameters, upper case, dot, query in the address, octet-stream, unknown with
  `Content-Type`.
- The app's renderer wins over ours, gets the `Blob`, keeps its state through a resize and a re-render, and starts again for
  another document.
- The PDF is **not** loaded again on a window resize (today's test, turned round).
- `docx` renders locally by default; no address contains `officeapps` without `OfficeOnlineRenderer`; with it the address
  is encoded.
- Download: a plain link; with `fileData` an `application/octet-stream` object URL, revoked.
- Roles, names and keyboard focus of §5.14; an image that finished before hydration.
- HTML frame: `sandbox=""` and the policy first. Text: line breaks, Turkish letters, UTF-16.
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
| **Behaviour change:** a cross-origin `.docx` whose storage sends no CORS headers is shown by Microsoft today and cannot be fetched by us | message with a download link; in the changelog; the first app is asked to check its storage before it updates; it can pass `OfficeOnlineRenderer` |
| An app builds a new `fileData` object on every render. If it also sets state in a callback, that never ends: report, render, new file, report | documented with this consequence and a `useMemo` example |
| react-pdf asks for a PDF's password with an English browser prompt | as today; out of scope, noted for later |
| Removed exports without a notice period | breaking minor; the security alert speaks for now, and no app uses them |

Changelog: **Changed** and **Removed** for the above, **Security** for the packages that leave.
