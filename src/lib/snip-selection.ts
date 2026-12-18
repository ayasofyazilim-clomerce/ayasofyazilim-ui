/**
 * The geometry of choosing an area on a frozen picture. Everything is pure and in the picture's own pixels, except the
 * two functions that cross to and from what is on screen.
 */
import type { Point, Rect, Size } from "@ayasofyazilim-clomerce/ui/lib/image-markup";

/** Where the picture sits in the view: its top-left corner and how many view pixels one picture pixel is. */
export interface FitBox extends Rect {
  scale: number;
}

/** The picture as large as it fits in the view, centred, keeping its shape. */
export function fitFrame(frame: Size, view: Size): FitBox {
  const scale = Math.min(view.width / frame.width, view.height / frame.height);
  const width = frame.width * scale;
  const height = frame.height * scale;
  return {
    x: (view.width - width) / 2,
    y: (view.height - height) / 2,
    width,
    height,
    scale,
  };
}

/** A point in the view as a point on the picture. It can be outside the picture; use `clampPoint` for that. */
export function viewToFrame(point: Point, box: FitBox): Point {
  return { x: (point.x - box.x) / box.scale, y: (point.y - box.y) / box.scale };
}

/** A rectangle on the picture as a rectangle in the view. */
export function frameToView(rect: Rect, box: FitBox): Rect {
  return {
    x: box.x + rect.x * box.scale,
    y: box.y + rect.y * box.scale,
    width: rect.width * box.scale,
    height: rect.height * box.scale,
  };
}

export function clampPoint(point: Point, bounds: Size): Point {
  return {
    x: Math.min(bounds.width, Math.max(0, point.x)),
    y: Math.min(bounds.height, Math.max(0, point.y)),
  };
}

/** The whole picture. */
export function wholeRect(bounds: Size): Rect {
  return { x: 0, y: 0, width: bounds.width, height: bounds.height };
}

/** A selection in the middle, half the size each way: where the arrow keys start when nothing is selected. */
export function startingSelection(bounds: Size): Rect {
  const width = Math.round(bounds.width / 2);
  const height = Math.round(bounds.height / 2);
  return {
    x: Math.round((bounds.width - width) / 2),
    y: Math.round((bounds.height - height) / 2),
    width,
    height,
  };
}

export type SelectionHandle = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

/** Moves the edges a handle holds to `point`, keeping the rectangle inside the bounds and at least `minSize` big. */
export function resizeRect(
  rect: Rect,
  handle: SelectionHandle,
  point: Point,
  bounds: Size,
  minSize: number
): Rect {
  const p = clampPoint(point, bounds);
  let left = rect.x;
  let top = rect.y;
  let right = rect.x + rect.width;
  let bottom = rect.y + rect.height;
  if (handle.includes("w")) left = Math.min(p.x, right - minSize);
  if (handle.includes("e")) right = Math.max(p.x, left + minSize);
  if (handle.includes("n")) top = Math.min(p.y, bottom - minSize);
  if (handle.includes("s")) bottom = Math.max(p.y, top + minSize);
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** Moves a rectangle by `dx`, `dy`, stopping at the edges of the bounds. */
export function moveRect(rect: Rect, dx: number, dy: number, bounds: Size): Rect {
  return {
    ...rect,
    x: Math.min(bounds.width - rect.width, Math.max(0, rect.x + dx)),
    y: Math.min(bounds.height - rect.height, Math.max(0, rect.y + dy)),
  };
}

/** Whether a rectangle is big enough to be a selection rather than a click. */
export function isSelection(rect: Rect, minSize: number): boolean {
  return rect.width >= minSize && rect.height >= minSize;
}

/**
 * What an arrow key does to a selection: it moves it, or with Shift makes it bigger or smaller from the bottom-right
 * corner. `step` is in the picture's pixels.
 */
export function nudgeSelection(
  rect: Rect,
  key: string,
  shift: boolean,
  step: number,
  bounds: Size,
  minSize: number
): Rect {
  const dx = key === "ArrowLeft" ? -step : key === "ArrowRight" ? step : 0;
  const dy = key === "ArrowUp" ? -step : key === "ArrowDown" ? step : 0;
  if (dx === 0 && dy === 0) return rect;
  if (shift) {
    return resizeRect(
      rect,
      "se",
      { x: rect.x + rect.width + dx, y: rect.y + rect.height + dy },
      bounds,
      minSize
    );
  }
  return moveRect(rect, dx, dy, bounds);
}

/**
 * The part of a frame inside a rectangle, as a new canvas at the frame's own resolution. Both edges are rounded, not the
 * corner and the size, so the crop is never a pixel off from what was drawn on the screen.
 */
export function cropFrame(frame: HTMLCanvasElement, rect: Rect): HTMLCanvasElement {
  const left = Math.min(Math.max(0, Math.round(rect.x)), Math.max(0, frame.width - 1));
  const top = Math.min(Math.max(0, Math.round(rect.y)), Math.max(0, frame.height - 1));
  const right = Math.min(frame.width, Math.max(left + 1, Math.round(rect.x + rect.width)));
  const bottom = Math.min(frame.height, Math.max(top + 1, Math.round(rect.y + rect.height)));
  const width = right - left;
  const height = bottom - top;
  const out = document.createElement("canvas");
  out.width = width;
  out.height = height;
  out.getContext("2d")?.drawImage(frame, left, top, width, height, 0, 0, width, height);
  return out;
}
