"use client";

import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import DocViewer, { DocRenderer, DocViewerRenderers } from "react-doc-viewer";
import {
  DocumentViewerLabels,
  DocumentViewerLabelsProvider,
} from "./controllers";
import CustomImageRenderer from "./renderers/image";
import { PdfWorkerSrcProvider } from "./pdf-worker";
import { ReachEndProvider } from "./reach-end";
import { LoadErrorProvider } from "./load-error";
import { ReadProgressProvider } from "./read-progress";
import CustomPDFRenderer from "./renderers/pdf";

export {
  BMPRenderer,
  DocViewerRenderers,
  HTMLRenderer,
  ImageProxyRenderer,
  JPGRenderer,
  MSDocRenderer,
  MSGRenderer,
  PDFRenderer,
  PNGRenderer,
  TIFFRenderer,
  TXTRenderer,
  arrayBufferFileLoader,
  binaryStringFileLoader,
  dataURLFileLoader,
  defaultFileLoader,
  textFileLoader,
} from "react-doc-viewer";
export type {
  DocRenderer,
  DocRendererProps,
  DocViewerProps,
  FileLoaderComplete,
  FileLoaderFuncProps,
  FileLoaderFunction,
  IConfig,
  IDocument,
  IHeaderConfig,
  IHeaderOverride,
  IStyledProps,
  ITheme,
} from "react-doc-viewer";
export {
  DEFAULT_DOCUMENT_VIEWER_LABELS,
  DocumentViewerLabelsProvider,
  useDocumentViewerLabels,
} from "./controllers";
export type { DocumentViewerLabels } from "./controllers";
export { DocxRenderer } from "./renderers/docx";
export {
  applyPdfWorkerSrc,
  DEFAULT_PDF_WORKER_SRC,
  PdfWorkerSrcProvider,
  usePdfWorkerSrc,
} from "./pdf-worker";
export { ReachEndProvider, useReachEnd } from "./reach-end";
export type { ReportReachEnd } from "./reach-end";
export { LoadErrorProvider, useLoadError } from "./load-error";
export type { ReportLoadError } from "./load-error";
export { ReadProgressProvider, useReadProgress } from "./read-progress";
export type { ReportReadProgress } from "./read-progress";

export type DocumentType = {
  uri: string;
  fileType?: string;
  fileName?: string;
  fileData?: string | ArrayBuffer;
};
const NO_RENDERERS: DocRenderer[] = [];
const VIEWER_CONFIG = {
  header: {
    disableHeader: true,
    disableFileName: true,
  },
};

/** The previous array while the new one holds the same items, so it can be a hook dependency. */
function useSameItems<T>(next: T[]): T[] {
  const [kept, setKept] = useState(next);
  if (
    kept !== next &&
    (kept.length !== next.length || kept.some((item, i) => item !== next[i]))
  ) {
    setKept(next);
    return next;
  }
  return kept;
}

/** How far a PDF has been read: the furthest page that has been on screen. */
export type ReadProgress = {
  document: DocumentType;
  /** The furthest page (from 1) that has been on screen; it never goes back. */
  furthestPage: number;
  pageCount: number;
};

export default function DocumentViewer({
  document,
  className,
  renderers = NO_RENDERERS,
  pdfWorkerSrc,
  labels,
  onReachEnd,
  onReadProgress,
  onLoadError,
}: {
  document: DocumentType;
  className?: string;
  renderers?: DocRenderer[];
  /** URL of the pdf.js worker; defaults to the jsDelivr CDN. Must match the library's pdfjs version. */
  pdfWorkerSrc?: string;
  /** The toolbar's button names and search text; each one defaults to English. */
  labels?: DocumentViewerLabels;
  /**
   * Called when the person has scrolled to the end of a PDF: the end of its
   * last page has been visible in the viewer, after every page was drawn.
   *
   * - It gets the `document` that ended, and is called once for each `uri`
   *   while the viewer stays mounted. A PDF that fits the viewer is reported as
   *   soon as it is drawn; scrolling back and forth, zooming and searching
   *   report nothing more.
   * - It is never called for a PDF that fails to load or to draw.
   * - **PDFs only.** Images, Word and other Office files never call it, so an
   *   app that waits for it must not wait on one of those.
   * - Without `IntersectionObserver` the end cannot be seen, so a PDF is
   *   reported once it is drawn.
   * - Left out, nothing is watched.
   */
  onReachEnd?: (document: DocumentType) => void;
  /**
   * Called as a PDF is read, with the furthest page that has been on screen
   * and the page count, for example to show "Page 2 of 5".
   *
   * - A page is on screen once at least half of it shows, or at least half of
   *   the viewer (a page taller than the viewer, at high zoom, can never show
   *   half of itself). A page that only touches the edge does not count. What
   *   shows is what a person can see: the pages, clipped by the viewer, by every
   *   scroller around it and by the browser window. The viewer's height is the
   *   smaller of the window and every box that clips the pages, so it does not
   *   change as the page scrolls. Pages are looked at only after every page has
   *   been drawn.
   * - It is called when the first page is on screen (usually page 1), then only
   *   when the furthest page moves on: scrolling back up, zooming and searching
   *   report nothing, and the furthest page never goes back for a `uri` while
   *   the viewer stays mounted (a window resize loads the PDF again, and the
   *   page it shows then does not matter). A viewer scrolled out of sight
   *   reports nothing until it is scrolled into view. It gets the `document`.
   * - When the end of the last page is seen (`onReachEnd`), the last page is
   *   reported first, so progress reaches `pageCount` before, or with, the end.
   * - It is never called for a PDF that fails to load or to draw.
   * - **PDFs only**, like `onReachEnd`.
   * - Without `IntersectionObserver` the pages cannot be seen, so the last page
   *   is reported once the PDF is drawn.
   * - Left out, nothing is watched.
   */
  onReadProgress?: (progress: ReadProgress) => void;
  /**
   * Called when a PDF could not be shown: it failed to load (a damaged,
   * password-protected or unreachable file) or a page failed to draw. Use it
   * where a person must read a PDF: `onReachEnd` and `onReadProgress` never
   * fire for such a file, so an app that waits for them would wait for good.
   *
   * - It gets the `document` that failed, and is called once for each `uri`
   *   while the viewer stays mounted.
   * - **PDFs only**, like `onReachEnd`: Word and picture renderers never call it.
   * - Left out, the failure is not reported (the viewer still shows its own
   *   error where it has one).
   */
  onLoadError?: (document: DocumentType) => void;
}) {
  const { uri, fileType, fileName, fileData } = document;
  // One object, and one array, for as long as the file is the same: the app
  // often builds `document` inline.
  const current = useMemo<DocumentType>(
    () => ({ uri, fileType, fileName, fileData }),
    [uri, fileType, fileName, fileData]
  );
  const documents = useMemo(() => [current], [current]);
  const extraRenderers = useSameItems(renderers);
  const pluginRenderers = useMemo(
    () => [
      ...DocViewerRenderers,
      CustomPDFRenderer,
      CustomImageRenderer,
      ...extraRenderers,
    ],
    [extraRenderers]
  );

  // What was already reported lives here, not in the renderer: react-doc-viewer
  // mounts the renderer again whenever it re-renders, for example on a window
  // resize.
  const [reported] = useState(() => new Set<string>());
  const latest = useRef(onReachEnd);
  const latestProgress = useRef(onReadProgress);
  const latestError = useRef(onLoadError);
  useEffect(() => {
    latest.current = onReachEnd;
    latestProgress.current = onReadProgress;
    latestError.current = onLoadError;
  });
  const [failedUris] = useState(() => new Set<string>());
  const reportLoadError = useCallback(() => {
    if (failedUris.has(current.uri)) return;
    failedUris.add(current.uri);
    latestError.current?.(current);
  }, [current, failedUris]);
  const reportReachEnd = useCallback(() => {
    if (reported.has(current.uri)) return;
    reported.add(current.uri);
    latest.current?.(current);
  }, [current, reported]);

  // The furthest page already reported for each file: a renderer that is mounted
  // again starts at page 1 and must not take the progress back.
  const [furthest] = useState(() => new Map<string, number>());
  const reportReadProgress = useCallback(
    (furthestPage: number, pageCount: number) => {
      if (furthestPage <= (furthest.get(current.uri) ?? 0)) return;
      furthest.set(current.uri, furthestPage);
      latestProgress.current?.({ document: current, furthestPage, pageCount });
    },
    [current, furthest]
  );

  // react-doc-viewer defines its page component inside its render function and
  // gives its context a new value on every render, so each time `DocViewer`
  // renders again the PDF is mounted anew: it reloads and jumps to the top. An
  // app re-renders this component when it sets state in `onReachEnd`, so the
  // element is kept the same unless the file, the class or the renderers change.
  const viewer = useMemo(
    () => (
      <DocViewer
        config={VIEWER_CONFIG}
        className={cn("h-full rounded-md border relative", className)}
        pluginRenderers={pluginRenderers}
        documents={documents}
      />
    ),
    [className, pluginRenderers, documents]
  );

  return (
    <PdfWorkerSrcProvider value={pdfWorkerSrc}>
      <DocumentViewerLabelsProvider value={labels}>
        <ReachEndProvider value={onReachEnd ? reportReachEnd : undefined}>
          <ReadProgressProvider
            value={onReadProgress ? reportReadProgress : undefined}
          >
            <LoadErrorProvider value={onLoadError ? reportLoadError : undefined}>
              {viewer}
            </LoadErrorProvider>
          </ReadProgressProvider>
        </ReachEndProvider>
      </DocumentViewerLabelsProvider>
    </PdfWorkerSrcProvider>
  );
}
