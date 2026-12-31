"use client";

import { Button } from "@ayasofyazilim-clomerce/ui/components/button";
import { releaseCanvas } from "@ayasofyazilim-clomerce/ui/lib/load-image";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import { QRCodeSVG } from "qrcode.react";
import * as React from "react";

export type QrCodeProps = {
  /** The text to encode. Treated as a secret: it is never written to the markup or a log. */
  value: string;
  /** Width and height in px. The code gets smaller in a narrower parent. */
  size?: number;
  /** The accessible name. */
  label?: string;
  /** Shown for a text that cannot be drawn: empty, too long or not valid Unicode. */
  errorText?: React.ReactNode;
  /** Colour of the squares as `#rgb` or `#rrggbb`. Black when it has less than 4.5:1 against white. */
  color?: string;
  /** Address of a square picture for the middle. */
  logo?: string;
  /** File name without its ending. Only with it is there a download button. Never set it for a secret. */
  downloadName?: string;
  downloadLabel?: React.ReactNode;
  className?: string;
};

// Dark on white in both themes, on purpose: many scanners cannot read a light code on a dark ground.
const PAPER = "#FFFFFF";
const INK = "#000000";

/** What error correction level M, or H with a logo, holds in the largest QR version. */
const MAX_BYTES = 2331;
const MAX_BYTES_WITH_LOGO = 1273;
/** A larger share stops short codes from reading. */
const LOGO_SHARE = 0.2;

const PNG_SIZE = 1024;
const LOGO_TIMEOUT = 5000;
/** A browser may still be reading the file just after the click. */
const REVOKE_DELAY = 10000;

/** The UTF-8 length, or `Infinity` for half a surrogate pair. `TextEncoder` is missing in Jest with jsdom. */
function byteLength(text: string): number {
  try {
    return encodeURI(text).replace(/%../g, "x").length;
  } catch {
    return Infinity;
  }
}

/** `color` when it is a hex colour with at least 4.5:1 against white, otherwise black. */
function readableInk(color: string): string {
  const hex = /^#([\da-f]{3}|[\da-f]{6})$/i.exec(color)?.[1];
  if (!hex) return INK;
  const full = hex.length === 3 ? hex.replace(/./g, "$&$&") : hex;
  const [r, g, b] = [0, 2, 4].map((at) => {
    const c = parseInt(full.slice(at, at + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return 1.05 / (luminance + 0.05) >= 4.5 ? color : INK;
}

/** The loaded picture, or `null` when it fails, takes too long or the download is cancelled. */
function loadLogo(src: string, signal: AbortSignal) {
  return new Promise<HTMLImageElement | null>((resolve) => {
    const image = new Image();
    const done = (result: HTMLImageElement | null) => {
      clearTimeout(timer);
      resolve(result);
    };
    const timer = setTimeout(() => done(null), LOGO_TIMEOUT);
    signal.addEventListener("abort", () => done(null));
    image.crossOrigin = "anonymous";
    image.onload = () => done(image);
    image.onerror = () => done(null);
    image.src = src;
  });
}

/** Reads what is on screen into a function that draws it as a PNG, or gives `null` when the canvas refuses. */
function pngPainter(svg: SVGSVGElement) {
  const modules = Number(svg.getAttribute("viewBox")?.split(" ")[2]);
  // The library draws two paths: the background, then the squares.
  const squares = svg.querySelectorAll("path")[1];
  const d = squares?.getAttribute("d") ?? "";
  const ink = squares?.getAttribute("fill") ?? INK;
  const picture = svg.querySelector("image");
  const [x, y, width, height] = ["x", "y", "width", "height"].map((name) =>
    Number(picture?.getAttribute(name)),
  ) as [number, number, number, number];

  return (logo: HTMLImageElement | null) =>
    new Promise<Blob | null>((resolve) => {
      const canvas = document.createElement("canvas");
      // A whole number of pixels per module, so that no edge is blurred.
      const scale = Math.ceil(PNG_SIZE / modules);
      canvas.width = canvas.height = modules * scale;
      const done = (blob: Blob | null) => {
        releaseCanvas(canvas);
        resolve(blob);
      };
      try {
        const context = canvas.getContext("2d")!;
        context.scale(scale, scale);
        context.fillStyle = PAPER;
        context.fillRect(0, 0, modules, modules);
        context.fillStyle = ink;
        context.fill(new Path2D(d));
        if (logo) context.drawImage(logo, x, y, width, height);
        canvas.toBlob(done, "image/png");
      } catch {
        done(null);
      }
    });
}

/**
 * A text as a QR code, drawn in the browser with no network call. With a `logo`, only the logo's own address is
 * requested.
 */
export function QrCode({
  value,
  size = 192,
  label = "QR code",
  errorText = "The QR code can't be shown.",
  color = INK,
  logo,
  downloadName,
  downloadLabel = "Download",
  className,
}: QrCodeProps) {
  const id = React.useId();
  const svgRef = React.useRef<SVGSVGElement>(null);
  const running = React.useRef<AbortController | null>(null);
  React.useEffect(() => () => running.current?.abort(), []);

  const bytes = byteLength(value);
  const drawable =
    bytes > 0 && bytes <= (logo ? MAX_BYTES_WITH_LOGO : MAX_BYTES);

  async function download() {
    const svg = svgRef.current;
    if (!svg || running.current) return;
    const job = new AbortController();
    running.current = job;
    const paint = pngPainter(svg);
    const picture = logo ? await loadLogo(logo, job.signal) : null;
    let blob = picture && !job.signal.aborted ? await paint(picture) : null;
    // A logo that is missing or spoils the canvas must not cost the file: the code reads without it.
    if (!blob && !job.signal.aborted) blob = await paint(null);
    running.current = null;
    if (!blob || job.signal.aborted) return;
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `${downloadName}.png`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), REVOKE_DELAY);
  }

  if (!drawable) {
    return (
      <div className={cn("text-sm text-muted-foreground", className)}>
        {errorText}
      </div>
    );
  }

  const logoSize = size * LOGO_SHARE;
  return (
    <div
      className={cn(
        "inline-flex max-w-full flex-col items-center gap-2",
        className,
      )}
    >
      <QRCodeSVG
        ref={svgRef}
        id={`${id}code`}
        className="h-auto max-w-full"
        aria-label={label}
        value={value}
        size={size}
        level={logo ? "H" : "M"}
        // In version 1 the cleared middle would take format modules with it.
        minVersion={logo ? 2 : 1}
        marginSize={4}
        bgColor={PAPER}
        fgColor={readableInk(color)}
        imageSettings={
          logo
            ? {
                src: logo,
                width: logoSize,
                height: logoSize,
                excavate: true,
                crossOrigin: "anonymous",
              }
            : undefined
        }
      />
      {downloadName && (
        <Button
          type="button"
          variant="outline"
          id={`${id}download`}
          // Its own text, then the code's name, so that several codes on a page have different buttons.
          aria-labelledby={`${id}download ${id}code`}
          className="print:hidden"
          onClick={download}
        >
          {downloadLabel}
        </Button>
      )}
    </div>
  );
}
