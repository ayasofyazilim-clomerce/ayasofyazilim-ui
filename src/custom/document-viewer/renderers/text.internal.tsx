"use client";

import { useEffect, useState } from "react";
import { readBytes } from "../../../lib/blob-bytes.internal";
import { loadPageCleaner, LOCKED_PAGE_POLICY } from "../../docx-safety.internal";
import { useDocumentViewerLabels } from "../controllers";
import { LoadingMessage } from "../message.internal";
import type { DocumentRendererProps } from "../types";
import { useViewer } from "../viewer-context.internal";

/** UTF-8, unless the file starts with a UTF-16 mark or the server named a charset. */
function decode(bytes: ArrayBuffer, type: string): string {
  const [first, second] = new Uint8Array(bytes.slice(0, 2));
  const charset =
    first === 0xff && second === 0xfe
      ? "utf-16le"
      : first === 0xfe && second === 0xff
        ? "utf-16be"
        : /charset="?([^";\s]+)/i.exec(type)?.[1];
  try {
    return new TextDecoder(charset).decode(bytes);
  } catch {
    // A charset nobody knows.
    return new TextDecoder().decode(bytes);
  }
}

/** Rejects when it cannot clean, so the viewer shows its error. */
async function cleanPage(html: string): Promise<string> {
  const clean = await loadPageCleaner();
  if (!clean) throw new Error("This page cannot be cleaned here");
  return clean(html);
}

/** `step` works on the text before it is shown. It must stay the same function. */
function useText(
  file: Blob | undefined,
  step?: (text: string) => Promise<string>
): string | undefined {
  const fail = useViewer()?.fail;
  const [read, setRead] = useState<{ file: Blob; text: string }>();
  useEffect(() => {
    if (!file) return;
    let current = true;
    readBytes(file)
      .then((bytes) => {
        const text = decode(bytes, file.type);
        return step ? step(text) : text;
      })
      .then(
        (text) => current && setRead({ file, text }),
        () => current && fail?.()
      );
    return () => {
      current = false;
    };
  }, [file, fail, step]);
  return read && read.file === file ? read.text : undefined;
}

export function TextDocument({ file }: DocumentRendererProps) {
  const text = useText(file);
  if (text === undefined) return <LoadingMessage />;
  return (
    <pre
      className="w-full p-4 font-mono text-sm wrap-break-word whitespace-pre-wrap"
      dir="auto"
    >
      {text}
    </pre>
  );
}

/** Somebody else's page: it runs nothing, asks the network for nothing and cannot reach the app. */
export function HtmlDocument({ document, file }: DocumentRendererProps) {
  const labels = useDocumentViewerLabels();
  const html = useText(file, cleanPage);
  if (html === undefined) return <LoadingMessage />;
  return (
    <iframe
      className="block h-full min-h-96 w-full bg-white"
      sandbox=""
      srcDoc={LOCKED_PAGE_POLICY + html}
      title={document.fileName ?? labels.document}
    />
  );
}
