"use client";

import { createContext, useContext, useEffect, useState } from "react";

type Viewer = {
  /** The document cannot be shown: the viewer shows its message and tells the app. */
  fail: () => void;
  /** Where the download links lead when it is not simply `document.uri`. */
  download: { href?: string; name?: string };
};

/** What the viewer gives its built-in parts. Undefined for a renderer used on its own. */
export const ViewerContext = createContext<Viewer | undefined>(undefined);

export function useViewer() {
  return useContext(ViewerContext);
}

/** An address for `file`, for as long as it is the file. */
export function useObjectUrl(file: Blob | undefined): string | undefined {
  const [made, setMade] = useState<{ file: Blob; url: string }>();
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setMade({ file, url });
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return made && made.file === file ? made.url : undefined;
}
