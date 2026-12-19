/**
 * Turns a canvas into an image file that fits a size limit. A screenshot is a PNG first; when that is too big, a lossy
 * type is tried at falling quality, and only then is the picture made smaller. Nothing here knows who asked.
 *
 * The canvas should be opaque (paint a background first): JPEG has no transparency.
 */

import { releaseCanvas } from "@ayasofyazilim-clomerce/ui/lib/load-image";

export const DEFAULT_IMAGE_TYPES: readonly string[] = [
  "image/png",
  "image/jpeg",
  "image/webp",
];

/** 10 MiB. */
export const DEFAULT_MAX_IMAGE_BYTES = 10 * 1024 * 1024;

const PNG = "image/png";
const LOSSY_TYPES = ["image/webp", "image/jpeg"];

/**
 * The types an entry of `types` stands for. `image/*` (also the launcher's own default), the any-type wildcard (a star,
 * a slash and a star) and a bare star mean the three types this module can make; any other family means none.
 */
function expandTypes(types: readonly string[]): string[] {
  const out: string[] = [];
  for (const entry of types) {
    const type = entry.trim().toLowerCase();
    const made =
      type === "image/*" || type === "*/*" || type === "*"
        ? DEFAULT_IMAGE_TYPES
        : type.endsWith("/*")
          ? []
          : [type];
    for (const t of made) if (t && !out.includes(t)) out.push(t);
  }
  return out;
}

/** The picture could not be made small enough, even after it was made smaller. */
export class ImageTooLargeError extends Error {
  constructor(readonly maxBytes: number) {
    super(`The picture does not fit in ${maxBytes} bytes.`);
    this.name = "ImageTooLargeError";
  }
}

export interface EncodeImageOptions {
  /** The type to try first. Default PNG. If it is not in `types`, the first of `types` is tried instead. */
  type?: string;
  /**
   * The types the result may have. Default PNG, JPEG and WebP. `image/*`, the any-type wildcard and a bare star stand for those three, so
   * the launcher's `acceptedImageTypes` can be passed as it is.
   */
  types?: readonly string[];
  /** The most bytes the result may have. Default 10 MiB. */
  maxBytes?: number;
  /** Makes the canvas a smaller picture is drawn on. Default: a new `<canvas>`. */
  createCanvas?: (width: number, height: number) => HTMLCanvasElement;
}

/** `canvas.toBlob` as a promise. `null` when the browser could not make the image. */
export function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality?: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob(resolve, type, quality);
    } catch {
      resolve(null);
    }
  });
}

function defaultCreateCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function scaledCopy(
  source: HTMLCanvasElement,
  scale: number,
  createCanvas: (width: number, height: number) => HTMLCanvasElement
): HTMLCanvasElement {
  const copy = createCanvas(
    Math.max(1, Math.round(source.width * scale)),
    Math.max(1, Math.round(source.height * scale))
  );
  const context = copy.getContext("2d");
  if (!context) return source;
  context.imageSmoothingQuality = "high";
  context.drawImage(source, 0, 0, copy.width, copy.height);
  return copy;
}

interface Step {
  scale: number;
  /** `null` is "the best lossy type this browser can make". */
  type: string | null;
  quality?: number;
}

function ladder(preferred: string, lossyAllowed: boolean): Step[] {
  const steps: Step[] = [
    { scale: 1, type: preferred, quality: preferred === PNG ? undefined : 0.92 },
  ];
  if (lossyAllowed) {
    steps.push(
      { scale: 1, type: null, quality: 0.85 },
      { scale: 1, type: null, quality: 0.7 },
      { scale: 0.75, type: null, quality: 0.8 },
      { scale: 0.5, type: null, quality: 0.8 },
      { scale: 0.35, type: null, quality: 0.75 },
      { scale: 0.25, type: null, quality: 0.7 }
    );
  } else {
    // Only PNG (or only one type) is allowed: the picture is made smaller until it fits.
    for (const scale of [0.75, 0.5, 0.35, 0.25]) {
      steps.push({ scale, type: preferred, quality: preferred === PNG ? undefined : 0.85 });
    }
  }
  return steps;
}

/**
 * The smallest effort that fits: the preferred type at full size, then lossy at lower quality, then a smaller picture.
 * Rejects with `ImageTooLargeError` when even the smallest attempt is over `maxBytes`, and with a plain `Error` when
 * the browser cannot make an image of any allowed type.
 */
export async function encodeImage(
  canvas: HTMLCanvasElement,
  options: EncodeImageOptions = {}
): Promise<Blob> {
  const {
    type = PNG,
    types = DEFAULT_IMAGE_TYPES,
    maxBytes = DEFAULT_MAX_IMAGE_BYTES,
    createCanvas = defaultCreateCanvas,
  } = options;
  const allowed = expandTypes(types);
  if (allowed.length === 0) throw new Error("No image type is allowed.");
  const preferred = allowed.includes(type.toLowerCase())
    ? type.toLowerCase()
    : (allowed[0] ?? PNG);
  const lossy = LOSSY_TYPES.filter((t) => allowed.includes(t));
  // A browser that cannot make a type answers with a PNG; remember it for this picture only.
  const unsupported = new Set<string>();
  const copies = new Map<number, HTMLCanvasElement>([[1, canvas]]);
  let made = false;

  async function attempt(
    scale: number,
    wanted: string,
    quality: number | undefined
  ): Promise<Blob | null> {
    if (unsupported.has(wanted)) return null;
    let source = copies.get(scale);
    if (!source) {
      source = scaledCopy(canvas, scale, createCanvas);
      copies.set(scale, source);
    }
    const blob = await canvasToBlob(source, wanted, quality);
    if (!blob) return null;
    if (blob.type !== wanted) {
      unsupported.add(wanted);
      return null;
    }
    made = true;
    return blob;
  }

  try {
    for (const step of ladder(preferred, lossy.length > 0)) {
      // A picture that was lossy to begin with stays that type for as long as it can: a photo is not turned into WebP
      // just because the first try was over the limit.
      const candidates =
        step.type === null
          ? lossy.includes(preferred)
            ? [preferred, ...lossy.filter((t) => t !== preferred)]
            : lossy
          : [step.type];
      for (const candidate of candidates) {
        const blob = await attempt(step.scale, candidate, step.quality);
        if (blob && blob.size <= maxBytes) return blob;
        // The first lossy type that works is the one used for the rest of the steps.
        if (blob && step.type === null) break;
      }
    }
    if (!made) throw new Error("The browser could not make an image.");
    throw new ImageTooLargeError(maxBytes);
  } finally {
    // The smaller copies were only for this call.
    for (const copy of copies.values()) if (copy !== canvas) releaseCanvas(copy);
  }
}

const EXTENSIONS: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

/** The file extension for an image type, without the dot. `"png"` for a type it does not know. */
export function extensionFor(type: string): string {
  return EXTENSIONS[type.toLowerCase()] ?? "png";
}

/**
 * The name of an edited picture: the original's name with `suffix` before the extension, and the extension of the new
 * type. A name that already ends with the suffix is not given it twice.
 */
export function editedFileName(
  original: string,
  type: string,
  suffix = "-edited"
): string {
  const dot = original.lastIndexOf(".");
  const base = (dot > 0 ? original.slice(0, dot) : original).trim() || "image";
  const named = suffix && !base.endsWith(suffix) ? `${base}${suffix}` : base;
  return `${named}.${extensionFor(type)}`;
}

/** The name of a snip: `screenshot-20261218-153045.png`, in the local time. */
export function snipFileName(
  date: Date,
  type: string,
  prefix = "screenshot"
): string {
  const two = (n: number) => String(n).padStart(2, "0");
  const day = `${date.getFullYear()}${two(date.getMonth() + 1)}${two(date.getDate())}`;
  const time = `${two(date.getHours())}${two(date.getMinutes())}${two(date.getSeconds())}`;
  return `${prefix}-${day}-${time}.${extensionFor(type)}`;
}

/** A blob as a file with its own type. */
export function blobToFile(blob: Blob, name: string): File {
  return new File([blob], name, { type: blob.type, lastModified: Date.now() });
}
