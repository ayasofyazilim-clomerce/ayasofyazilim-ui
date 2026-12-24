"use client";

import { DocxPreview } from "../../docx-preview";
import { useDocumentViewerLabels } from "../controllers";
import { useLoadError } from "../load-error";
import type { DocumentRenderer, DocumentRendererProps } from "../types";
import { useViewer } from "../viewer-context.internal";

function DocxDocument({ file }: DocumentRendererProps) {
  const { loading, loadError } = useDocumentViewerLabels();
  const reportLoadError = useLoadError();
  const fail = useViewer()?.fail ?? reportLoadError;
  if (!file) return null;
  return (
    <DocxPreview
      file={file}
      labels={{ loading, error: loadError }}
      onError={() => fail?.()}
    />
  );
}

/** Shows Word files in the browser. `DocumentViewer` uses it by default. */
export const DocxRenderer: DocumentRenderer = {
  fileTypes: ["docx"],
  component: DocxDocument,
};
