# DocumentViewer: how far a PDF has been read

## 1. Goal

An app can show "Page 2 of 5" for a PDF the person is reading, next to the end event added in
`2026-12-21-document-viewer-reach-end.md`.

Acceptance criteria:

- `DocumentViewer` takes an optional `onReadProgress({ document, furthestPage, pageCount })`.
- `furthestPage` is the furthest page that has been on screen, and never goes back for a `uri`.
- A viewer that shows page 1 in full and the top of page 2 reports page 1.
- It is called once the PDF is drawn, then only when the furthest page moves on.
- It never reports before every page is drawn, nor for a PDF that fails to load or draw.
- When the end is reached, the last page is reported first.
- PDFs only; without the prop nothing is observed.

No issue: asked for by a consuming app, whose agreed screen shows "Page n of m" on each file of a record.

## 2. Context

- The end event (#1292, not released yet) tells that the end was reached, not which page the person is on. The
  consuming screen needs both.
- `react-doc-viewer` 0.1.16 re-renders on every window resize (`useWindowSize`) and its inline `Contents` component
  then mounts the PDF again, at page 1 (measured with the real package in Jest: 1 load becomes 3). So what was
  reported must be kept above the renderer, as the end event already does.
- react-pdf's `Page` renders `<div data-page-number>`; one `IntersectionObserver` can watch them all.
- An `IntersectionObserver` with an explicit `root` clips only by the root's own box and what is below it, and ignores
  every scroller and the window above it. `react-doc-viewer`'s page container always has `overflow-y: auto`, so
  rooting at it makes a viewer without a fixed height show every page at once, and one scrolled out of sight count.
  Measured in headless Chromium (see Verification): that version reported all 3 pages at start. With `root: null`
  the browser clips by every ancestor and by the window, as for the end marker (`ReachEndMarker`).

## 3. Approach

1. **Parallel provider and hook** (`ReadProgressProvider`, `useReadProgress`) beside `ReachEndProvider`, each optional
   and independent, so an app can use one. Merging them into one context was considered and left out: it would churn
   an API that is merged and documented, for a case (rendering the renderer yourself) that is rare.
2. **A page counts** when at least half of it shows, or at least half of the viewer (a page taller than the viewer can
   never show half of itself at high zoom). An entry that only touches the edge has ratio 0 and height 0 and does not
   count. The observer has no root, like the end marker, so the browser has already clipped each page by every
   scroller and by the window. The viewer's height is then its size, not what is visible of it: the smaller of the
   window and the `clientHeight` of every ancestor whose `overflow-y` clips (collected when the observer arms, read in
   each callback). Taking it from what is visible (the sum of what the pages show) was tried and is wrong: when the
   record page scrolls past the viewer, page 1 is clipped away first and a 90 px slice of page 2 is "all that shows",
   so page 2 counted (measured below). Thresholds are every percent, so a page much taller than the viewer is noticed
   when it fills the viewer.
3. **Same gate as the end:** the observer is created only when `loadedUri === uri`, every page has been drawn and nothing
   failed. One observer watches `[data-page-number]` inside the pages column (never the thumbnails).
4. **Emission:** `ReadProgressObserver` reports a page when it is further than any it reported; the PDF renderer drops
   a page that is not further than the last it handed over (so the standalone renderer does not repeat the last page
   when the end follows), and `DocumentViewer` keeps the furthest page per `uri` and calls the app only when it
   increases. Reaching the end reports `pageCount` first.
5. **Names:** `furthestPage`, not `page`, so a later "current page" has a free name.

## 4. Not in scope

- A current-page (scroll position) event.
- Images, Word and Office files; the app decides what counts for them.
- Stopping the PDF from reloading on a resize: that is `react-doc-viewer`'s own render, documented here instead.
- No release: the release PR carries the version and the `CHANGELOG.md` entry.

## 5. Verification

- `src/test/document-viewer-progress.test.tsx`: fake pages and observer. The board's scene, furthest page only,
  half of the viewer for a tall page, the smallest clipping box (and the window) as the viewer's height, a thin slice
  of the next page when the page scrolls past the viewer, the edge, no observer root, the gate, errors, a new `uri`, a mounted-again renderer, the latest callback, the order with the end, a one-page PDF,
  the providers (the last page once, another document from page 1), the fail-open, `showsPage`.
- In a real browser (headless Chromium through `playwright-core`; a throwaway page that mounts the real
  `ReadProgressObserver`, bundled with esbuild; not committed), with real `IntersectionObserver` and real scrolling:
  A, a viewer without a fixed height in a 400 px scroller: [1], then [1,2] as the outer scroller moves (a first version
  rooted at the viewer's own box reported [3] at once). B, a 600 px viewer with 800 px pages, and C, with 2400 px pages
  (high zoom): [1], [1,2], [1,2,3] as the viewer scrolls. D, a viewer below the fold of the window: nothing until the
  window is scrolled to it, then [1]. E, the board's scene (340 px viewer, 235 px pages) with the record page scrolled
  past the viewer in 50 px steps: stays [1] (a version that took the viewer's height from what is visible reported
  [1,2] at 250 px). F, the same viewer coming in from below: [1] once half of page 1 shows.
- `src/test/document-viewer-stable-documents.test.tsx` (the real `react-doc-viewer`): setting state in `onReadProgress`
  does not reload the PDF, and a window resize reloads it without taking the progress or the end back.
- Not verified in a browser with real pdf.js scrolling; that is proved with the first consuming screen.
