"use client";

import { useEffect } from "react";
import { useDocumentViewerLabels } from "../controllers";
import { useLoadError } from "../load-error";
import type { DocumentRenderer, DocumentRendererProps } from "../types";
import { useViewer } from "../viewer-context.internal";

function OfficeOnlineDocument({ document }: DocumentRendererProps) {
  const labels = useDocumentViewerLabels();
  const reportLoadError = useLoadError();
  const fail = useViewer()?.fail ?? reportLoadError;
  // Microsoft gets an address, never the file itself.
  const hasAddress =
    document.fileData === undefined && !/^(data|blob):/i.test(document.uri);
  useEffect(() => {
    if (!hasAddress) fail?.();
  }, [hasAddress, fail]);
  if (!hasAddress) return null;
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
 * can open. With `fileData`, or a `data:` or `blob:` address, nothing is sent and
 * the viewer shows its message.
 */
export const OfficeOnlineRenderer: DocumentRenderer = {
  fileTypes: ["doc", "docx", "xls", "xlsx", "ppt", "pptx"],
  component: OfficeOnlineDocument,
  load: false,
};
