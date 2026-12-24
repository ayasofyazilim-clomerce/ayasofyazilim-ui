"use client";

import { Button } from "@ayasofyazilim-clomerce/ui/components/button";
import { DownloadLink, useDocumentViewerLabels } from "./controllers";

export function LoadingMessage() {
  const labels = useDocumentViewerLabels();
  return (
    <div
      className="text-muted-foreground flex min-h-full items-center justify-center p-6 text-sm"
      role="status"
    >
      {labels.loading}
    </div>
  );
}

/** What the viewer shows in place of a document, with a link to the file itself. */
export function CannotShowMessage({
  documentUri,
  reason,
}: {
  documentUri: string;
  reason: "unsupported" | "error";
}) {
  const labels = useDocumentViewerLabels();
  return (
    <div className="text-muted-foreground flex min-h-full flex-col items-center justify-center gap-4 p-6 text-center text-sm">
      <p role={reason === "error" ? "alert" : undefined}>
        {reason === "error" ? labels.loadError : labels.unsupported}
      </p>
      <Button asChild size="sm" variant="outline">
        <DownloadLink documentUri={documentUri}>{labels.download}</DownloadLink>
      </Button>
    </div>
  );
}
