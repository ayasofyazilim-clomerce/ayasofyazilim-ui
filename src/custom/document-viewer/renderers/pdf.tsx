import { cn, lodash } from "@ayasofyazilim-clomerce/ui/lib/utils";
import { useState } from "react";
import { DocRendererProps } from "react-doc-viewer";
import { Document, Page, Thumbnail } from "react-pdf";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";
import { Controllers } from "../controllers";
import { applyPdfWorkerSrc, usePdfWorkerSrc } from "../pdf-worker";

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

  if (!currentDocument) return null;
  applyPdfWorkerSrc(pdfWorkerSrc);
  return (
    <Document
      className={cn("p-4 w-full flex")}
      file={currentDocument.uri}
      renderMode="canvas"
      onLoadSuccess={({ numPages }) => {
        setPageCount(numPages);
      }}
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
        <div className={cn("flex flex-col", showThumbnail && "")}>
          {Array.from(new Array(pageCount), (el, index) => (
            <Page
              customTextRenderer={({ str }) =>
                highlightSearchText(str, searchValue)
              }
              className="border shadow-sm max-w-max overflow-hidden rounded-md mb-2"
              key={`page_${index + 1}`}
              pageNumber={index + 1}
              scale={zoom}
            />
          ))}
        </div>
      </div>
    </Document>
  );
};

CustomPDFRenderer.fileTypes = ["pdf", "application/pdf"];
CustomPDFRenderer.weight = 1;

export default CustomPDFRenderer;
