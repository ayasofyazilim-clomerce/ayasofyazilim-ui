"use client";

import { useDocumentViewerLabels } from "../controllers";
import type { DocumentRenderer, DocumentRendererProps } from "../types";

function OfficeOnlineDocument({ document }: DocumentRendererProps) {
  const labels = useDocumentViewerLabels();
  return (
    <iframe
      className="block h-full min-h-96 w-full"
      src={`https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(document.uri)}`}
      title={document.fileName ?? labels.document}
    />
  );
}

/**
 * Shows Office files with Microsoft's online viewer. Never used unless the app
 * passes it in `renderers`: **the document's address goes to Microsoft**, whose
 * servers download the file, so the address must be a full one that anybody
 * can open. `fileData` cannot be shown this way.
 */
export const OfficeOnlineRenderer: DocumentRenderer = {
  fileTypes: ["doc", "docx", "xls", "xlsx", "ppt", "pptx"],
  component: OfficeOnlineDocument,
  load: false,
};
