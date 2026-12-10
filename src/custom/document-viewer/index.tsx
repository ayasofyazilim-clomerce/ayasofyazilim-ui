"use client";

import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import DocViewer, { DocRenderer, DocViewerRenderers } from "react-doc-viewer";
import {
  DocumentViewerLabels,
  DocumentViewerLabelsProvider,
} from "./controllers";
import CustomImageRenderer from "./renderers/image";
import { PdfWorkerSrcProvider } from "./pdf-worker";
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

export type DocumentType = {
  uri: string;
  fileType?: string;
  fileName?: string;
  fileData?: string | ArrayBuffer;
};
export default function DocumentViewer({
  document,
  className,
  renderers = [],
  pdfWorkerSrc,
  labels,
}: {
  document: DocumentType;
  className?: string;
  renderers?: DocRenderer[];
  /** URL of the pdf.js worker; defaults to the jsDelivr CDN. Must match the library's pdfjs version. */
  pdfWorkerSrc?: string;
  /** The toolbar's button names and search text; each one defaults to English. */
  labels?: DocumentViewerLabels;
}) {
  return (
    <PdfWorkerSrcProvider value={pdfWorkerSrc}>
      <DocumentViewerLabelsProvider value={labels}>
        <DocViewer
          config={{
            header: {
              disableHeader: true,
              disableFileName: true,
            },
          }}
          className={cn("h-full rounded-md border relative", className)}
          pluginRenderers={[
            ...DocViewerRenderers,
            CustomPDFRenderer,
            CustomImageRenderer,
            ...renderers,
          ]}
          documents={[document]}
        />
      </DocumentViewerLabelsProvider>
    </PdfWorkerSrcProvider>
  );
}
