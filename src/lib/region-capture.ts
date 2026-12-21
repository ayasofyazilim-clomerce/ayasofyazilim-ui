/**
 * A picture of one part of the page, taken with the browser's own screen capture and cropped by the browser to an
 * element (Region Capture), so no coordinate maths is needed and the crop follows the element if the layout moves.
 *
 * It works only where the person shares *this tab*: then the track can be cropped (`cropTo`), and a track that cannot
 * be is the proof that something else was shared. Chromium-based browsers only; elsewhere `isRegionCaptureSupported()`
 * is false and a caller does not offer a picture.
 *
 * `openScreenStream()` (from `lib/screen-capture`) must be called in the click handler, before any `await`; the rest is
 * made from the stream it gives.
 */

import { PRIVATE_ATTRIBUTE } from "@ayasofyazilim-clomerce/ui/lib/accessible-name";
import {
  blobToFile,
  DEFAULT_IMAGE_TYPES,
  DEFAULT_MAX_IMAGE_BYTES,
  encodeImage,
  snipFileName,
} from "@ayasofyazilim-clomerce/ui/lib/encode-image";
import { releaseCanvas } from "@ayasofyazilim-clomerce/ui/lib/load-image";
import {
  frameFromStream,
  isScreenCaptureSupported,
  stopStream,
  type FrameOptions,
} from "@ayasofyazilim-clomerce/ui/lib/screen-capture";

interface CropTargetStatic {
  fromElement: (element: Element) => Promise<unknown>;
}

type CroppableTrack = MediaStreamTrack & {
  cropTo?: (target: unknown) => Promise<void>;
};

function cropTargetClass(): CropTargetStatic | null {
  const found = (globalThis as { CropTarget?: CropTargetStatic }).CropTarget;
  return found && typeof found.fromElement === "function" ? found : null;
}

/**
 * Whether this browser can crop a screen capture to an element: `getDisplayMedia`, `CropTarget.fromElement` and a track
 * that has `cropTo` (`BrowserCaptureMediaStreamTrack`). Whether the person then shares *this tab* is known only when the
 * picture is taken.
 */
export function isRegionCaptureSupported(): boolean {
  if (!isScreenCaptureSupported() || !cropTargetClass()) return false;
  const track = (
    globalThis as {
      BrowserCaptureMediaStreamTrack?: { prototype: { cropTo?: unknown } };
    }
  ).BrowserCaptureMediaStreamTrack;
  return typeof track?.prototype.cropTo === "function";
}

/** The shared thing cannot be cropped: it is not this tab (a window, a screen or another tab), or the browser refused. */
export class NotThisTabError extends Error {
  constructor(message = "Only a picture of this tab can be cropped to the selected part.") {
    super(message);
    this.name = "NotThisTabError";
  }
}

export interface PictureBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * The part of `box` that is inside the window and inside `clip` (a scrolling region around it, when it has one), or
 * `null` when none of it is. All in window coordinates.
 */
export function visiblePart(
  box: PictureBox,
  view: { w: number; h: number },
  clip?: PictureBox | null
): PictureBox | null {
  let left = Math.max(box.x, 0);
  let top = Math.max(box.y, 0);
  let right = Math.min(box.x + box.w, view.w);
  let bottom = Math.min(box.y + box.h, view.h);
  if (clip) {
    left = Math.max(left, clip.x);
    top = Math.max(top, clip.y);
    right = Math.min(right, clip.x + clip.w);
    bottom = Math.min(bottom, clip.y + clip.h);
  }
  if (right - left < 1 || bottom - top < 1) return null;
  return { x: left, y: top, w: right - left, h: bottom - top };
}

/** Whether `box` (window coordinates) touches a region the app marked `data-feedback-private`. */
export function overlapsPrivateRegion(
  box: PictureBox,
  root: Document | Element = document
): boolean {
  for (const region of root.querySelectorAll(`[${PRIVATE_ATTRIBUTE}]`)) {
    const rect = region.getBoundingClientRect();
    const across = Math.min(box.x + box.w, rect.right) - Math.max(box.x, rect.left);
    const down = Math.min(box.y + box.h, rect.bottom) - Math.max(box.y, rect.top);
    if (across > 0 && down > 0) return true;
  }
  return false;
}

/** Elements that cannot hold a child that is drawn. */
const NO_CHILDREN = new Set([
  "textarea",
  "select",
  "input",
  "img",
  "video",
  "audio",
  "canvas",
  "iframe",
  "object",
  "embed",
  "svg",
  "table",
  "thead",
  "tbody",
  "tfoot",
  "tr",
]);

export interface CropTargetHolder {
  element: HTMLElement;
  /** Takes it out of the page again. Safe to call twice. */
  remove: () => void;
}

/**
 * A transparent block over `box` (window coordinates), for the picture of a part of the page that is not an element:
 * placed absolutely inside `scroller` (not fixed), so it moves with the page's content as Region Capture follows it.
 * Where it lands is measured and corrected, so it does not matter which ancestor is its containing block.
 */
export function placeCropTarget(
  box: PictureBox,
  scroller: Element | null,
  doc: Document = document
): CropTargetHolder {
  const host =
    scroller &&
    scroller !== doc.documentElement &&
    !NO_CHILDREN.has(scroller.tagName.toLowerCase())
      ? scroller
      : doc.body;
  const element = doc.createElement("div");
  element.setAttribute("aria-hidden", "true");
  element.setAttribute("data-page-notes-crop", "");
  element.style.cssText = [
    "position:absolute",
    "left:0",
    "top:0",
    `width:${Math.round(box.w)}px`,
    `height:${Math.round(box.h)}px`,
    "margin:0",
    "padding:0",
    "border:0",
    "background:transparent",
    "pointer-events:none",
    "box-sizing:border-box",
  ].join(";");
  host.appendChild(element);
  const landed = element.getBoundingClientRect();
  element.style.left = `${box.x - landed.left}px`;
  element.style.top = `${box.y - landed.top}px`;
  return {
    element,
    remove: () => element.remove(),
  };
}

/**
 * Crops the shared tab to `target` and takes one frame, stopping the stream whatever happens. Rejects with
 * `NotThisTabError` when the track cannot be cropped (the person shared a window, a screen or another tab).
 */
export async function frameOfElement(
  stream: MediaStream,
  target: Element,
  options?: FrameOptions
): Promise<HTMLCanvasElement> {
  const track = stream.getVideoTracks()[0] as CroppableTrack | undefined;
  const crop = cropTargetClass();
  if (!track || typeof track.cropTo !== "function" || !crop) {
    stopStream(stream);
    throw new NotThisTabError();
  }
  try {
    await track.cropTo(await crop.fromElement(target));
  } catch {
    stopStream(stream);
    throw new NotThisTabError();
  }
  return frameFromStream(stream, options);
}

export interface PictureFileOptions {
  /** The image types the app accepts: pass the launcher's `acceptedImageTypes`. Default PNG, JPEG and WebP. */
  types?: readonly string[];
  /** The most bytes a picture may have: pass the launcher's `maxImageBytes`. Default 10 MiB. */
  maxBytes?: number;
  /** Start of the file's name: `screenshot-20261218-153045.png`. Default `"screenshot"`. */
  fileNamePrefix?: string;
  /** Used for the name. Default now. */
  now?: Date;
}

/** Makes the file of a frame, under the app's type and size limits, and frees the canvas. */
export async function pictureFile(
  canvas: HTMLCanvasElement,
  {
    types = DEFAULT_IMAGE_TYPES,
    maxBytes = DEFAULT_MAX_IMAGE_BYTES,
    fileNamePrefix = "screenshot",
    now = new Date(),
  }: PictureFileOptions = {}
): Promise<File> {
  try {
    const blob = await encodeImage(canvas, { type: "image/png", types, maxBytes });
    return blobToFile(blob, snipFileName(now, blob.type, fileNamePrefix));
  } finally {
    releaseCanvas(canvas);
  }
}
