import { cn, lodash } from "@ayasofyazilim-clomerce/ui/lib/utils";
import { useCallback, useRef, useState } from "react";
import { DocRendererProps } from "react-doc-viewer";
import { Document, Page, Thumbnail } from "react-pdf";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";
import { Controllers } from "../controllers";
import { applyPdfWorkerSrc, usePdfWorkerSrc } from "../pdf-worker";
import { useLoadError } from "../load-error";
import { ReachEndMarker, useReachEnd } from "../reach-end";
import {
  ReadProgressObserver,
  ReportReadProgress,
  useReadProgress,
} from "../read-progress";

type CustomDocRendererProps = {} & DocRendererProps;

/**
 * Wraps every case-insensitive match of `searchValue` in `str` with `<mark>`. The search text is
 * matched literally: characters like `(`, `[`, `*` or `.` are escaped before they reach the `RegExp`.
 *
 * react-pdf reads the result as HTML, and `str` is the PDF's own text, so every part of it is
 * HTML-escaped: only the `<mark>` added here is markup.
 */
export function highlightSearchText(str: string, searchValue?: string) {
  if (!searchValue) return lodash.escape(str);
  // With a capturing group, `split` keeps the matches at the odd indexes.
  return str
    .split(new RegExp(`(${lodash.escapeRegExp(searchValue)})`, "gi"))
    .map((part, index) =>
      index % 2 === 1
        ? `<mark>${lodash.escape(part)}</mark>`
        : lodash.escape(part)
    )
    .join("");
}

const CustomPDFRenderer = (props: CustomDocRendererProps) => {
  const { mainState } = props;
  const { currentDocument } = mainState;
  const pdfWorkerSrc = usePdfWorkerSrc();
  const [zoom, setZoom] = useState(1);
  const [showThumbnail, setShowThumbnail] = useState(false);
  const [pageCount, setPageCount] = useState(0);
  const [activePage, setActivePage] = useState(1);
  const [searchValue, setSearchValue] = useState<string>();
  // The end of the document, and how far it is read, are reported only once
  // every page has been drawn: a page that is still loading is nearly empty, and
  // would be in view at once. A set of page numbers, not a count: zoom and
  // search draw a page again.
  const reportReachEnd = useReachEnd();
  const reportReadProgress = useReadProgress();
  const reportLoadError = useLoadError();
  const watching = Boolean(
    reportReachEnd || reportReadProgress || reportLoadError
  );
  const pagesColumn = useRef<HTMLDivElement>(null);
  const [renderedPages, setRenderedPages] = useState<ReadonlySet<number>>(
    () => new Set()
  );
  const [failed, setFailed] = useState(false);
  // A PDF that cannot be shown is never read to its end: tell the app, so it
  // does not wait for an end that will not come.
  const fail = useCallback(() => {
    setFailed(true);
    reportLoadError?.();
  }, [reportLoadError]);
  // react-pdf shows the pages of a new file before it calls `onLoadSuccess`, so
  // until then the pages drawn so far, and the count, belong to the file before.
  const [loadedUri, setLoadedUri] = useState<string>();
  const markRendered = (pageNumber: number) =>
    setRenderedPages((pages) =>
      pages.has(pageNumber) ? pages : new Set(pages).add(pageNumber)
    );
  // Each page once, in this document: the page observer and the end of the last
  // page can both report the last page.
  const reportedPage = useRef(0);
  const progress = useCallback<ReportReadProgress>(
    (furthestPage, count) => {
      if (furthestPage <= reportedPage.current) return;
      reportedPage.current = furthestPage;
      reportReadProgress?.(furthestPage, count);
    },
    [reportReadProgress]
  );
  // The end of the last page has been seen, so the last page has been read too.
  const reachEnd = useCallback(() => {
    progress(pageCount, pageCount);
    reportReachEnd?.();
  }, [pageCount, progress, reportReachEnd]);

  if (!currentDocument) return null;
  const ready =
    loadedUri === currentDocument.uri &&
    !failed &&
    pageCount > 0 &&
    renderedPages.size >= pageCount;
  applyPdfWorkerSrc(pdfWorkerSrc);
  return (
    <Document
      className={cn("p-4 w-full flex")}
      file={currentDocument.uri}
      renderMode="canvas"
      onLoadSuccess={({ numPages }) => {
        setPageCount(numPages);
        // Every load starts again: the pages of the last one say nothing about this one.
        setRenderedPages((pages) => (pages.size === 0 ? pages : new Set()));
        setFailed(false);
        setLoadedUri(currentDocument.uri);
        reportedPage.current = 0;
      }}
      onLoadError={watching ? fail : undefined}
      onSourceError={watching ? fail : undefined}
    >
      <Controllers
        documentUri={currentDocument.uri}
        zoom={zoom}
        setZoom={setZoom}
        showThumbnail={showThumbnail}
        setShowThumbnail={setShowThumbnail}
        searchValue={searchValue}
        setSearchValue={setSearchValue}
      />

      <div className="flex gap-2 w-full justify-center">
        {showThumbnail && (
          <div className="flex flex-col gap-2 left-4 absolute top-4 z-10 w-full max-w-[110px]">
            {Array.from(new Array(pageCount), (el, index) => (
              <Thumbnail
                key={"page_" + index}
                onClick={() => {
                  setActivePage(index + 1);
                }}
                className={cn(
                  "rounded-md border bg-white p-1 flex justify-center",
                  activePage === index + 1 && "border-primary"
                )}
                pageNumber={index + 1}
                width={100}
                height={100}
              />
            ))}
          </div>
        )}
        <div
          className={cn("flex flex-col", showThumbnail && "")}
          ref={pagesColumn}
        >
          {Array.from(new Array(pageCount), (el, index) => (
            <Page
              customTextRenderer={({ str }) =>
                highlightSearchText(str, searchValue)
              }
              className="border shadow-sm max-w-max overflow-hidden rounded-md mb-2"
              key={`page_${index + 1}`}
              pageNumber={index + 1}
              scale={zoom}
              onRenderSuccess={
                watching
                  ? ({ pageNumber }) => markRendered(pageNumber)
                  : undefined
              }
              onRenderError={watching ? fail : undefined}
            />
          ))}
          {reportReachEnd && pageCount > 0 ? (
            <ReachEndMarker armed={ready} onReach={reachEnd} />
          ) : null}
          {reportReadProgress && pageCount > 0 ? (
            <ReadProgressObserver
              armed={ready}
              onProgress={progress}
              pageCount={pageCount}
              pages={pagesColumn}
            />
          ) : null}
        </div>
      </div>
    </Document>
  );
};

CustomPDFRenderer.fileTypes = ["pdf", "application/pdf"];
CustomPDFRenderer.weight = 1;

export default CustomPDFRenderer;
