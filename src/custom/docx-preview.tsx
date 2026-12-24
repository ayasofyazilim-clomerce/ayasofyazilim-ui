"use client";

import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { readBytes } from "../lib/blob-bytes.internal";
import {
  loadPageCleaner,
  makeDocxSafe,
  withoutFrames,
} from "./docx-safety.internal";
import { cleanDocx, sizeDrawings } from "./docx-styles.internal";

export type DocxPreviewProps = {
  file: Blob | ArrayBuffer;
  /** "width" (default) scales the rendered page down to the container width and refits on resize. */
  fit?: "width" | "none";
  labels?: { loading?: string; error?: string };
  onError?: (error: unknown) => void;
  className?: string;
};

const DEFAULT_LABELS = {
  loading: "Rendering preview…",
  error: "This document could not be previewed.",
};

const STAGE_PADDING = 24;

/**
 * Scales the natural-width page down to the stage (never above 1:1) and reserves its
 * scaled footprint so there is no gap or overflow.
 */
function refit(stage: HTMLElement, body: HTMLElement, fit: "width" | "none") {
  const wrap = body.querySelector<HTMLElement>(".docx-wrapper");
  if (!wrap) return;
  // Make the wrapper hug the page's natural width (docx-preview's default is a
  // centred, full-width flex column), so offsetWidth is the page, not the panel.
  wrap.style.width = "max-content";
  wrap.style.padding = "0";
  wrap.style.background = "transparent";
  wrap.style.alignItems = "flex-start";
  wrap.style.transform = "none";
  body.style.width = "";
  body.style.height = "";
  if (fit !== "width") return;
  const naturalW = wrap.offsetWidth;
  const naturalH = wrap.offsetHeight;
  if (!naturalW) return;
  const scale = Math.min(1, (stage.clientWidth - STAGE_PADDING) / naturalW);
  wrap.style.transformOrigin = "top left";
  wrap.style.transform = `scale(${scale})`;
  body.style.width = `${naturalW * scale}px`;
  body.style.height = `${naturalH * scale}px`;
}

/** Client-side Word (.docx) preview. Loads docx-preview lazily; reflow only, no overlay. */
export function DocxPreview({
  file,
  fit = "width",
  labels,
  onError,
  className,
}: DocxPreviewProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const generation = useRef(0);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  /** The render that finished last. */
  const [finished, setFinished] = useState(0);
  // A key passed as `undefined` keeps its English default.
  const text = {
    loading: labels?.loading ?? DEFAULT_LABELS.loading,
    error: labels?.error ?? DEFAULT_LABELS.error,
  };

  useEffect(() => {
    const body = bodyRef.current;
    const stage = stageRef.current;
    if (!body || !stage) return undefined;
    // Nothing in the file covers what is outside. On the element, so no class undoes
    // it, and not in the JSX: a CSP can block a `style` in the server's HTML.
    stage.style.setProperty("contain", "layout paint style");
    generation.current += 1;
    const mine = generation.current;
    const isCurrent = () => generation.current === mine;
    setStatus("loading");

    (async () => {
      try {
        const [{ parseAsync, renderDocument, defaultOptions }, cleanPage] =
          await Promise.all([import("docx-preview"), loadPageCleaner()]);
        const buffer = await readBytes(file);
        if (!isCurrent()) return;
        const options = {
          className: "docx",
          inWrapper: true,
          useBase64URL: true,
          ignoreLastRenderedPageBreak: true,
          h: withoutFrames(() => defaultOptions.h as never),
        };
        const nodes = await renderDocument(
          await parseAsync(buffer, options),
          options
        );
        if (!isCurrent()) return;
        // No `await` from here on: the library sizes its drawings in the next frame.
        // Nothing is on the page until all of it is clean.
        const { content, scope, prefix } = cleanDocx(nodes);
        makeDocxSafe(content, prefix, cleanPage);
        body.dataset.docxPreview = scope;
        body.replaceChildren(content);
        setStatus("ready");
        setFinished(mine);
      } catch (error) {
        if (!isCurrent()) return;
        setStatus("error");
        onErrorRef.current?.(error);
      }
    })();

    return () => {
      generation.current += 1;
      body.replaceChildren();
    };
  }, [file, fit]);

  // After each render, once the box is visible: hidden, everything measures 0.
  useLayoutEffect(() => {
    const body = bodyRef.current;
    const stage = stageRef.current;
    if (!finished || !body || !stage) return undefined;
    sizeDrawings(body);
    refit(stage, body, fit);
    if (typeof ResizeObserver === "undefined") return undefined;
    let hadSize = stage.clientWidth > 0;
    const observer = new ResizeObserver(() => {
      const hasSize = stage.clientWidth > 0;
      // A hidden tab that was opened.
      if (hasSize && !hadSize) sizeDrawings(body);
      hadSize = hasSize;
      refit(stage, body, fit);
    });
    observer.observe(stage);
    return () => observer.disconnect();
  }, [finished, fit]);

  return (
    <div
      ref={stageRef}
      className={cn("relative w-full overflow-auto p-3", className)}
      data-status={status}
    >
      {status !== "ready" && (
        <div
          className="text-muted-foreground flex items-center justify-center p-6 text-sm"
          role={status === "error" ? "alert" : "status"}
        >
          <span>{status === "error" ? text.error : text.loading}</span>
        </div>
      )}
      {/* A Word page runs left to right, and marks its right-to-left paragraphs itself. */}
      <div
        dir="ltr"
        ref={bodyRef}
        style={{ display: status === "ready" ? "block" : "none" }}
      />
    </div>
  );
}
