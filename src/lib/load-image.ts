/**
 * Opens an image file as something a canvas can draw: upright (the EXIF orientation applied) and no larger than a
 * working size, because a canvas has a size limit (about 16.7 million pixels on iOS Safari).
 */

export interface LoadedImage {
  /** What to pass to `drawImage`. */
  image: CanvasImageSource;
  /** The size of `image`, after the orientation and the size limit. */
  width: number;
  height: number;
  /** Frees the memory. Call it when the picture is no longer used. */
  close: () => void;
}

/** 4096 pixels on the long side: a 4K screenshot and a 12 MP photo both fit as they are. */
export const DEFAULT_WORKING_SIZE = 4096;

/** The size that fits in `maxSize` on the long side, keeping the shape. The same size when it already fits. */
export function fitWithin(
  size: { width: number; height: number },
  maxSize: number
): { width: number; height: number } {
  const long = Math.max(size.width, size.height);
  if (long <= maxSize) return { width: size.width, height: size.height };
  const scale = maxSize / long;
  return {
    width: Math.max(1, Math.round(size.width * scale)),
    height: Math.max(1, Math.round(size.height * scale)),
  };
}

/** Gives a canvas's memory back. A canvas keeps its pixels until it is garbage collected, which on a phone can be late. */
export function releaseCanvas(canvas: HTMLCanvasElement): void {
  canvas.width = 0;
  canvas.height = 0;
}

/**
 * `canvas` itself when it already fits in `maxSize` on the long side, otherwise a smaller copy of it. The original is
 * left alone; release it with `releaseCanvas` when it is no longer needed.
 */
export function shrinkCanvas(
  canvas: HTMLCanvasElement,
  maxSize: number = DEFAULT_WORKING_SIZE
): HTMLCanvasElement {
  const fit = fitWithin(canvas, maxSize);
  if (fit.width === canvas.width && fit.height === canvas.height) return canvas;
  const copy = document.createElement("canvas");
  copy.width = fit.width;
  copy.height = fit.height;
  const context = copy.getContext("2d");
  if (!context) return canvas;
  context.imageSmoothingQuality = "high";
  context.drawImage(canvas, 0, 0, fit.width, fit.height);
  return copy;
}

async function fromBitmap(
  blob: Blob,
  maxSize: number
): Promise<LoadedImage | null> {
  if (typeof createImageBitmap !== "function") return null;
  try {
    let bitmap = await createImageBitmap(blob, { imageOrientation: "from-image" });
    const fit = fitWithin(bitmap, maxSize);
    if (fit.width !== bitmap.width || fit.height !== bitmap.height) {
      bitmap.close();
      bitmap = await createImageBitmap(blob, {
        imageOrientation: "from-image",
        resizeWidth: fit.width,
        resizeHeight: fit.height,
        resizeQuality: "high",
      });
    }
    const loaded = bitmap;
    return {
      image: loaded,
      width: loaded.width,
      height: loaded.height,
      close: () => loaded.close(),
    };
  } catch {
    return null;
  }
}

async function fromElement(blob: Blob, maxSize: number): Promise<LoadedImage> {
  const url = URL.createObjectURL(blob);
  const revoke = () => URL.revokeObjectURL(url);
  try {
    const element = new Image();
    element.src = url;
    await element.decode();
    const fit = fitWithin(
      { width: element.naturalWidth, height: element.naturalHeight },
      maxSize
    );
    if (fit.width === 0 || fit.height === 0) {
      throw new Error("The image has no size.");
    }
    const canvas = document.createElement("canvas");
    canvas.width = fit.width;
    canvas.height = fit.height;
    canvas.getContext("2d")?.drawImage(element, 0, 0, fit.width, fit.height);
    revoke();
    return {
      image: canvas,
      width: fit.width,
      height: fit.height,
      close: () => releaseCanvas(canvas),
    };
  } catch (error) {
    revoke();
    throw error;
  }
}

/**
 * Opens `blob` as a picture no larger than `maxSize` on the long side. Uses `createImageBitmap` (which applies the
 * orientation) and falls back to an `<img>` where it is missing or fails. Rejects when the file is not an image.
 */
export async function loadImage(
  blob: Blob,
  maxSize: number = DEFAULT_WORKING_SIZE
): Promise<LoadedImage> {
  return (await fromBitmap(blob, maxSize)) ?? fromElement(blob, maxSize);
}
