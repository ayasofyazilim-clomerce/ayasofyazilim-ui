"use client";

import { useEffect, useRef, useState } from "react";
import { Controllers, useDocumentViewerLabels } from "../controllers";
import { useLoadError } from "../load-error";
import type { DocumentRendererProps } from "../types";
import { useObjectUrl, useViewer } from "../viewer-context.internal";

const CustomImageRenderer = ({
  document: currentDocument,
  file,
}: DocumentRendererProps) => {
  const labels = useDocumentViewerLabels();
  const reportLoadError = useLoadError();
  const fail = useViewer()?.fail ?? reportLoadError;
  const fileUrl = useObjectUrl(file);
  const { uri, fileData } = currentDocument;
  // An image can take a `data:` address as it is, and a CSP often allows
  // `data:` pictures but not `blob:` ones.
  const address = typeof fileData === "string" ? fileData : uri;
  const asItIs =
    !file ||
    (!(fileData && typeof fileData === "object") &&
      /^data:image\//i.test(address));
  const src = asItIs ? address : fileUrl;
  const image = useRef<HTMLImageElement>(null);
  const [naturalWidth, setNaturalWidth] = useState(0);
  const [zoom, setZoom] = useState(1);

  // A server-rendered image can be ready, or broken, before React listens.
  useEffect(() => {
    const node = image.current;
    if (!node?.complete) return;
    setNaturalWidth(node.naturalWidth);
    // An SVG without a size has no width either; only `decode` tells them apart.
    if (node.naturalWidth === 0) node.decode?.().catch(() => fail?.());
    // Once for each address; later events reach the handlers below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  // Fitted to the width, and never enlarged at zoom 1.
  const fitted = naturalWidth > 0 ? `min(100%, ${naturalWidth}px)` : "100%";
  return (
    // The strut keeps room for the buttons over a tiny picture. Not a `min-h` on the
    // viewer: that would override an app's own small height.
    <div className="flex min-h-full w-full p-4 before:block before:h-31 before:content-['']">
      <Controllers
        documentUri={currentDocument.uri}
        zoom={zoom}
        setZoom={setZoom}
        minZoom={0.5}
        maxZoom={2}
      />
      {src !== undefined && (
        // eslint-disable-next-line @next/next/no-img-element -- any address, any size
        <img
          alt={currentDocument.fileName ?? labels.document}
          className="m-auto max-w-none shrink-0 rounded-md border bg-white"
          onError={() => fail?.()}
          onLoad={(e) => setNaturalWidth(e.currentTarget.naturalWidth)}
          ref={image}
          src={src}
          style={{ width: `calc(${fitted} * ${zoom})` }}
        />
      )}
    </div>
  );
};

export default CustomImageRenderer;
