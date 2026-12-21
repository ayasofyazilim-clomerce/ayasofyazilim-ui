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
import CustomPDFRenderer from "./renderers/pdf";

export * from "react-doc-viewer";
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

export default function DocumentViewer({
  document,
  className,
  renderers = NO_RENDERERS,
  pdfWorkerSrc,
  labels,
  onReachEnd,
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
  useEffect(() => {
    latest.current = onReachEnd;
  });
  const reportReachEnd = useCallback(() => {
    if (reported.has(current.uri)) return;
    reported.add(current.uri);
    latest.current?.(current);
  }, [current, reported]);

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
          {viewer}
        </ReachEndProvider>
      </DocumentViewerLabelsProvider>
    </PdfWorkerSrcProvider>
  );
}
