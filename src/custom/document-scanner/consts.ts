import type { DocumentScannerLabels } from "./types";

export const DEFAULT_VIDEO_DIMENSIONS = { width: 1080, height: 1080 };
export const DEFAULT_MIN_DOCUMENT_SIZE = 0.1;
export const DEFAULT_MAX_DOCUMENT_SIZE = 0.98;
export const DEFAULT_IMAGE_QUALITY = 0.95;
export const DEFAULT_CAPTURE_INTERVAL = 2;

/** Default English labels - spread and override to localise. */
export const DEFAULT_DOCUMENT_SCANNER_LABELS: Required<DocumentScannerLabels> =
  {
    dragTopLeftCorner: "Drag the top-left corner",
    dragTopRightCorner: "Drag the top-right corner",
    dragBottomRightCorner: "Drag the bottom-right corner",
    dragBottomLeftCorner: "Drag the bottom-left corner",
    originalImage: "Original",
    documentPreview: "Document preview",
  };
