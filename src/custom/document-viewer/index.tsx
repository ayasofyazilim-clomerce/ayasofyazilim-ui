"use client";

import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import {
  memo,
  ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  DocumentViewerLabels,
  DocumentViewerLabelsProvider,
  useDocumentViewerLabels,
} from "./controllers";
import { LoadErrorProvider } from "./load-error";
import { CannotShowMessage, LoadingMessage } from "./message.internal";
import { PdfWorkerSrcProvider } from "./pdf-worker";
import { ReachEndProvider } from "./reach-end";
import { ReadProgressProvider } from "./read-progress";
import { DocxRenderer } from "./renderers/docx";
import CustomImageRenderer from "./renderers/image";
import CustomPDFRenderer from "./renderers/pdf";
import { HtmlDocument, TextDocument } from "./renderers/text.internal";
import { useDocumentSource } from "./source.internal";
import type {
  DocumentRenderer,
  DocumentRendererProps,
  DocumentType,
} from "./types";
import { useObjectUrl, ViewerContext } from "./viewer-context.internal";

export type {
  DocumentRenderer,
  DocumentRendererProps,
  DocumentType,
} from "./types";
export {
  DEFAULT_DOCUMENT_VIEWER_LABELS,
  DocumentViewerLabelsProvider,
  useDocumentViewerLabels,
} from "./controllers";
export type { DocumentViewerLabels } from "./controllers";
export { DocxRenderer } from "./renderers/docx";
export { OfficeOnlineRenderer } from "./renderers/office-online";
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

/**
 * PDFs and images load by address: pdf.js then reads a large file in parts, and
 * an image needs no permission from the server it comes from.
 */
const BUILT_IN_RENDERERS: DocumentRenderer[] = [
  { fileTypes: ["pdf"], component: CustomPDFRenderer, load: false },
  {
    fileTypes: ["jpg", "png", "gif", "webp", "bmp", "svg"],
    component: CustomImageRenderer,
    load: false,
  },
  DocxRenderer,
  { fileTypes: ["txt", "csv"], component: TextDocument },
  { fileTypes: ["html"], component: HtmlDocument },
];
const NO_RENDERERS: DocumentRenderer[] = [];

/** How far a PDF has been read: the furthest page that has been on screen. */
export type ReadProgress = {
  document: DocumentType;
  /** The furthest page (from 1) that has been on screen; it never goes back. */
  furthestPage: number;
  pageCount: number;
};

/** What the app was told about one document. */
type Report = { ended?: boolean; failed?: boolean; furthestPage: number };

/** One report for each address and file, for as long as the viewer is mounted. */
function useReports() {
  const [{ byText, byFile }] = useState(() => ({
    byText: new Map<string, Report>(),
    // Weak, so a file the app dropped is not kept in memory.
    byFile: new WeakMap<object, Map<string, Report>>(),
  }));
  return useCallback(
    ({ uri, fileData }: DocumentType): Report => {
      let reports = byText;
      let name = uri;
      if (typeof fileData === "object") {
        reports = byFile.get(fileData) ?? new Map<string, Report>();
        byFile.set(fileData, reports);
      } else if (fileData !== undefined) {
        name = `${uri}\n${fileData}`;
      }
      const report = reports.get(name) ?? { furthestPage: 0 };
      reports.set(name, report);
      return report;
    },
    [byText, byFile]
  );
}

/** The document again only for another document, not whenever the app renders. */
const ShownDocument = memo(function ShownDocument({
  component: Component,
  ...props
}: DocumentRendererProps & Pick<DocumentRenderer, "component">) {
  return <Component {...props} />;
});

/**
 * The scroll box. The keyboard can reach it, so the arrow keys scroll it. It
 * shrinks as a flex item: `h-full` would not follow a viewer that has only a
 * `max-height`.
 */
function ScrollBox({ name, children }: { name?: string; children: ReactNode }) {
  const labels = useDocumentViewerLabels();
  return (
    <div
      aria-label={name ?? labels.document}
      className="focus-visible:ring-ring/50 min-h-0 w-full flex-1 overflow-auto rounded-[inherit] outline-none focus-visible:ring-[3px] focus-visible:ring-inset"
      data-slot="document-viewer-content"
      role="region"
      tabIndex={0}
    >
      {children}
    </div>
  );
}

export default function DocumentViewer({
  document,
  className,
  renderers = NO_RENDERERS,
  pdfWorkerSrc,
  labels,
  onReachEnd,
  onReadProgress,
  onLoadError,
  renderFallback,
}: {
  document: DocumentType;
  className?: string;
  /**
   * The app's own renderers, or optional ones such as `OfficeOnlineRenderer`.
   * They come before the built-in ones; the first that knows the type wins.
   */
  renderers?: DocumentRenderer[];
  /** URL of the pdf.js worker; defaults to the jsDelivr CDN. Must match the library's pdfjs version. */
  pdfWorkerSrc?: string;
  /** Every text the viewer shows; each one defaults to English. */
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
   *   the viewer stays mounted. A viewer scrolled out of sight reports nothing
   *   until it is scrolled into view. It gets the `document`.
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
   * Called when a document could not be shown: it failed to load (a damaged,
   * password-protected or unreachable file), or a page of a PDF failed to draw.
   * Use it where a person must read a document: `onReachEnd` and
   * `onReadProgress` never fire for such a file, so an app that waits for them
   * would wait for good.
   *
   * - It gets the `document` that failed, and is called once for each `uri` (and
   *   `fileData`) while the viewer stays mounted.
   * - It is not called for a type that nothing can preview: see `renderFallback`.
   * - Left out, the failure is not reported; the viewer still shows its message.
   */
  onLoadError?: (document: DocumentType) => void;
  /**
   * Replaces the viewer's message, which has a download link, when there is
   * nothing to show: `unsupported`, a type nobody can preview, or `error`, a
   * file that could not be loaded.
   */
  renderFallback?: (state: {
    document: DocumentType;
    reason: "unsupported" | "error";
  }) => ReactNode;
}) {
  const { uri, fileType, fileName, fileData } = document;
  // One object, and one array, for as long as the file is the same: the app
  // often builds `document` inline.
  const current = useMemo<DocumentType>(
    () => ({ uri, fileType, fileName, fileData }),
    [uri, fileType, fileName, fileData]
  );
  const all = useMemo(
    () => [...renderers, ...BUILT_IN_RENDERERS],
    [renderers]
  );
  const source = useDocumentSource(current, all);
  const { key } = source;
  // A renderer could not show it. Another document has another key.
  const [failedKey, setFailedKey] = useState<string>();

  const latest = useRef({ onReachEnd, onReadProgress, onLoadError });
  useEffect(() => {
    latest.current = { onReachEnd, onReadProgress, onLoadError };
  });
  // What was already reported lives here: showing a document again must not
  // report it again.
  const reportOf = useReports();
  const reportLoadError = useCallback(() => {
    const report = reportOf(current);
    if (report.failed || !latest.current.onLoadError) return;
    report.failed = true;
    latest.current.onLoadError(current);
  }, [current, reportOf]);
  const reportReachEnd = useCallback(() => {
    const report = reportOf(current);
    if (report.ended) return;
    report.ended = true;
    latest.current.onReachEnd?.(current);
  }, [current, reportOf]);
  const reportReadProgress = useCallback(
    (furthestPage: number, pageCount: number) => {
      const report = reportOf(current);
      if (furthestPage <= report.furthestPage) return;
      report.furthestPage = furthestPage;
      latest.current.onReadProgress?.({
        document: current,
        furthestPage,
        pageCount,
      });
    },
    [current, reportOf]
  );

  const failed = source.status === "error" || failedKey === key;
  useEffect(() => {
    if (failed) reportLoadError();
  }, [failed, reportLoadError]);

  const { document: documentLabel } = useDocumentViewerLabels(labels);
  const { inline, extension } = source;
  // With `fileData`, `uri` need not lead anywhere. As a plain file: an HTML or
  // SVG file opened from a `blob:` address would run as a page of the app.
  const plainFile = useMemo(
    () => inline && new Blob([inline], { type: "application/octet-stream" }),
    [inline]
  );
  const href = useObjectUrl(plainFile);
  const viewer = useMemo(
    () => ({
      fail: () => setFailedKey(key),
      download: {
        href,
        name:
          fileName ??
          (inline && `${documentLabel}${extension ? `.${extension}` : ""}`),
      },
    }),
    [key, href, fileName, inline, documentLabel, extension]
  );

  let content: ReactNode;
  if (failed || source.status === "unsupported") {
    const reason = failed ? "error" : "unsupported";
    content = renderFallback ? (
      renderFallback({ document: current, reason })
    ) : (
      <CannotShowMessage documentUri={uri} reason={reason} />
    );
  } else if (source.status === "ready") {
    content = (
      <ShownDocument
        component={source.renderer.component}
        document={current}
        file={source.file}
        key={key}
      />
    );
  } else {
    content = <LoadingMessage />;
  }

  return (
    <PdfWorkerSrcProvider value={pdfWorkerSrc}>
      <DocumentViewerLabelsProvider value={labels}>
        <ReachEndProvider value={onReachEnd ? reportReachEnd : undefined}>
          <ReadProgressProvider
            value={onReadProgress ? reportReadProgress : undefined}
          >
            <LoadErrorProvider value={onLoadError ? reportLoadError : undefined}>
              <ViewerContext.Provider value={viewer}>
                <div
                  className={cn(
                    "relative flex h-full flex-col overflow-hidden rounded-md border",
                    className
                  )}
                  data-slot="document-viewer"
                >
                  <ScrollBox name={fileName}>{content}</ScrollBox>
                </div>
              </ViewerContext.Provider>
            </LoadErrorProvider>
          </ReadProgressProvider>
        </ReachEndProvider>
      </DocumentViewerLabelsProvider>
    </PdfWorkerSrcProvider>
  );
}
