# DocumentViewer: an event for the end of a PDF

## 1. Goal

An app can tell that a person has read a PDF to its end, so it can hold an action (such as "Accept") back until then.

Acceptance criteria:

- `DocumentViewer` takes an optional `onReachEnd(document)`.
- It is called once per document, when the bottom of the last page has been in view inside the viewer.
- A one-page PDF that fits the viewer is reported as soon as it is drawn.
- A PDF that fails to load, or has a page that fails to draw, never reports.
- Zoom, search and re-renders of the app do not report again, and do not reload the PDF.
- Without the prop, nothing is added to the page and nothing is observed.
- PDFs only; the docs and the prop's JSDoc say so.

No issue: asked for by a consuming app. Refs the viewer's existing label and worker providers.

## 2. Context

- `src/custom/document-viewer/index.tsx` wraps `react-doc-viewer`'s `DocViewer`, which creates the renderer itself. The
  library already hands props to its renderers through a context provider and hook (`PdfWorkerSrcProvider`,
  `DocumentViewerLabelsProvider`).
- `renderers/pdf.tsx` draws one react-pdf `<Page>` per page in a column. Until a page's canvas is painted it is close
  to zero height, so a marker placed after the last page is "in view" at once. That is why the marker is armed only
  when every page has rendered.
- react-pdf's `Page` has `onRenderSuccess` and `onRenderError`; `Document` has `onLoadError` and `onSourceError`
  (v10, checked in `node_modules`). A page calls `onRenderSuccess` again each time zoom or search draws it, so
  rendered pages are kept as a set of page numbers, not a count.
- `react-doc-viewer` 0.1.16 reloads its document on any render of `DocViewer`: `ProxyRenderer` defines its `Contents`
  component inside its render function, and `AppProvider` gives its context a new value each render, so the PDF is
  mounted anew (it reloads and jumps to the top). `DocumentViewer` rendered a new `<DocViewer>` (with a new `documents`
  array and a new `pluginRenderers` array) on every render of the app. The consumer of `onReachEnd` sets state in it,
  just as the PDF has been read to the end, so this must not reload the PDF.
  Measured with the real package in Jest: three re-renders with an equal document took the PDF from 1 load to 4.

## 3. Approach

1. **Context + hook** in a new `reach-end.tsx` (`ReachEndProvider`, `useReachEnd`), like the existing providers, both
   exported from `document-viewer`. `DocumentViewer` provides a function only when `onReachEnd` is given.
2. **A marker** (`ReachEndMarker`): a 1px `aria-hidden` element with an `IntersectionObserver` (viewport root, so a
   nested scroll area clips it). It observes only while `armed`, calls back once and disconnects. Without
   `IntersectionObserver` it reports as soon as it is armed.
3. **The PDF renderer** puts the marker after the last page. `armed` = every page rendered, no load or render error.
   The set of rendered pages is cleared at each document load, so the pages of a previous file cannot satisfy the new
   file's count. react-pdf shows the pages of a new file before it calls `onLoadSuccess` (checked in
   `Document.js`: children render once the file has resolved, `onLoadSuccess` follows in an effect), so for one commit
   the renderer still holds the old file's pages and count. The marker is therefore armed only when `loadedUri`, set in
   `onLoadSuccess`, is the current document's `uri`. `DocumentViewer` does not meet this (react-doc-viewer mounts the
   renderer anew for another file); the renderer used on its own with `ReachEndProvider` does.
4. **"Once per document"** is kept in `DocumentViewer` (a set of reported `uri`s), not in the renderer, because
   `react-doc-viewer` can mount the renderer again. The latest callback is kept in a ref so an inline function does not
   restart the observer. The callback gets the document.
5. **A stable `<DocViewer>` element**: the document object and array are memoized on `uri`, `fileType`, `fileName` and
   `fileData`, the renderer list on its items, and the element itself on those and `className`. React then skips
   `DocViewer` when the app renders again, so the PDF is not reloaded (this fixes a reload that happened on every
   re-render, whether or not `onReachEnd` is used).
6. Docs page and tests; no new dependency (native `IntersectionObserver`).

## 4. Not in scope

- Images, Word and Office files do not report; the app decides what counts for them.
- The annotated viewer is untouched.
- No release: the release PR carries the version and the `CHANGELOG.md` entry.

## 5. Verification

- Jest (`src/test/document-viewer-reach-end.test.tsx`) with the pdf.js pages and the observer faked: arming, once-only,
  zoom, errors, a new `uri`, a re-render with an equal document, the callback in a ref, the marker's fail-open.
- Jest (`src/test/document-viewer-stable-documents.test.tsx`) with the real `react-doc-viewer` (only its own PDF plugin
  is stubbed, and `jest.config.ts` lets Jest transform the package): re-rendering with an equal document, and setting
  state inside `onReachEnd`, load the PDF no more often than without. Both fail when the element is rebuilt each
  render.
- Not verified in a browser with real pdf.js scrolling; that is proved with the first consuming screen.
