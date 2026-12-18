/**
 * The marks a person draws on a picture, and how they are drawn. Pure: it holds no state and touches no DOM, so the
 * editor's preview and its export draw the same marks, and tests can use a recording context.
 *
 * Every coordinate is in the picture's own pixels. Line width and text size follow the picture's size, so a mark looks
 * the same on a small picture and on a large one, whatever size it is shown at.
 */

export type MarkupTool =
  | "pen"
  | "arrow"
  | "rectangle"
  | "ellipse"
  | "text"
  | "hide";

/** Every tool, in the order the toolbar shows them. */
export const MARKUP_TOOLS: readonly MarkupTool[] = [
  "pen",
  "arrow",
  "rectangle",
  "ellipse",
  "text",
  "hide",
];

export interface Point {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type MarkupShape =
  | { kind: "pen"; color: string; points: Point[] }
  | { kind: "arrow"; color: string; from: Point; to: Point }
  | { kind: "rectangle"; color: string; rect: Rect }
  | { kind: "ellipse"; color: string; rect: Rect }
  | { kind: "text"; color: string; at: Point; text: string }
  /** A solid cover. It has no colour: whatever is under it is gone from the saved picture. */
  | { kind: "hide"; rect: Rect };

/** The part of a 2D canvas context that drawing a mark needs. A real context fits; a test can record one. */
export type MarkupContext = Pick<
  CanvasRenderingContext2D,
  | "save"
  | "restore"
  | "scale"
  | "beginPath"
  | "moveTo"
  | "lineTo"
  | "quadraticCurveTo"
  | "closePath"
  | "stroke"
  | "fill"
  | "fillRect"
  | "rect"
  | "ellipse"
  | "arc"
  | "fillText"
  | "strokeText"
  | "strokeStyle"
  | "fillStyle"
  | "lineWidth"
  | "lineCap"
  | "lineJoin"
  | "font"
  | "textBaseline"
>;

/** The fill of a Hide box. */
export const HIDE_FILL = "#000000";

const DARK_EDGE = "#111827";
const LIGHT_EDGE = "#ffffff";
const FONT_FAMILY = "ui-sans-serif, system-ui, sans-serif";

function longSide(size: Size): number {
  return Math.max(size.width, size.height, 1);
}

/** The width of a line on a picture of this size: about 0.4% of the long side, at least 2 pixels. */
export function strokeWidthFor(size: Size): number {
  return Math.max(2, Math.round(longSide(size) / 250));
}

/** The text size on a picture of this size: about 3.3% of the long side, at least 14 pixels. */
export function fontSizeFor(size: Size): number {
  return Math.max(14, Math.round(longSide(size) / 30));
}

/** The rectangle between two corners, whichever way the person dragged. */
export function rectFromPoints(a: Point, b: Point): Rect {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y),
  };
}

/**
 * Drops points closer than `minDistance` to the last one kept, so a long stroke is not thousands of points. The last
 * point is always kept, so the stroke ends where the pointer did.
 */
export function thinPoints(points: readonly Point[], minDistance: number): Point[] {
  const first = points[0];
  const final = points[points.length - 1];
  if (points.length <= 2 || !first || !final) return [...points];
  const kept: Point[] = [first];
  let last = first;
  for (let i = 1; i < points.length - 1; i += 1) {
    const point = points[i];
    if (point && Math.hypot(point.x - last.x, point.y - last.y) >= minDistance) {
      kept.push(point);
      last = point;
    }
  }
  kept.push(final);
  return kept;
}

/** A light or a dark edge for text, whichever contrasts with the colour. Unknown colours get the light edge. */
export function edgeColorFor(color: string): string {
  const body = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color.trim())?.[1];
  if (!body) return LIGHT_EDGE;
  const digits =
    body.length === 3
      ? body
          .split("")
          .map((d) => d + d)
          .join("")
      : body;
  const [r = 0, g = 0, b = 0] = [0, 2, 4].map((i) =>
    parseInt(digits.slice(i, i + 2), 16)
  );
  const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return luminance > 0.6 ? DARK_EDGE : LIGHT_EDGE;
}

/**
 * Whether a shape is more than a stray click: a box or an arrow needs `minSize` in both directions (in the picture's
 * pixels), a pen stroke needs one point that is `minSize` from the first, a text needs a letter that is not a space.
 */
export function isMeaningful(shape: MarkupShape, minSize: number): boolean {
  switch (shape.kind) {
    case "pen": {
      const first = shape.points[0];
      return (
        !!first &&
        shape.points.some(
          (p) => Math.hypot(p.x - first.x, p.y - first.y) >= minSize
        )
      );
    }
    case "arrow":
      return (
        Math.hypot(shape.to.x - shape.from.x, shape.to.y - shape.from.y) >=
        minSize
      );
    case "rectangle":
    case "ellipse":
    case "hide":
      return shape.rect.width >= minSize && shape.rect.height >= minSize;
    case "text":
      return shape.text.trim() !== "";
  }
}

function drawPen(ctx: MarkupContext, points: readonly Point[], width: number) {
  const first = points[0];
  if (!first) return;
  if (points.length === 1) {
    ctx.beginPath();
    ctx.arc(first.x, first.y, width / 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.beginPath();
  ctx.moveTo(first.x, first.y);
  // A curve through the middle of each pair of points, which keeps a hand-drawn line smooth.
  for (let i = 1; i < points.length - 1; i += 1) {
    const point = points[i];
    const next = points[i + 1];
    if (!point || !next) continue;
    ctx.quadraticCurveTo(
      point.x,
      point.y,
      (point.x + next.x) / 2,
      (point.y + next.y) / 2
    );
  }
  const last = points[points.length - 1];
  if (last) ctx.lineTo(last.x, last.y);
  ctx.stroke();
}

function drawArrow(ctx: MarkupContext, from: Point, to: Point, width: number) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  if (length === 0) return;
  const ux = dx / length;
  const uy = dy / length;
  const headLength = Math.min(Math.max(length * 0.35, width * 3), width * 7);
  const headHalfWidth = headLength * 0.5;
  const baseX = to.x - ux * headLength;
  const baseY = to.y - uy * headLength;
  // The shaft stops inside the head so a thick line does not poke out of its tip.
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x - ux * headLength * 0.8, to.y - uy * headLength * 0.8);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(to.x, to.y);
  ctx.lineTo(baseX - uy * headHalfWidth, baseY + ux * headHalfWidth);
  ctx.lineTo(baseX + uy * headHalfWidth, baseY - ux * headHalfWidth);
  ctx.closePath();
  ctx.fill();
}

function drawText(
  ctx: MarkupContext,
  at: Point,
  text: string,
  color: string,
  size: Size
) {
  const fontSize = fontSizeFor(size);
  ctx.font = `600 ${fontSize}px ${FONT_FAMILY}`;
  ctx.textBaseline = "top";
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(2, fontSize / 5);
  const lines = text.split(/\r?\n/);
  lines.forEach((line, index) => {
    const y = at.y + index * fontSize * 1.2;
    // The edge first, then the letters on it, so the text reads on any background.
    ctx.strokeStyle = edgeColorFor(color);
    ctx.strokeText(line, at.x, y);
    ctx.fillStyle = color;
    ctx.fillText(line, at.x, y);
  });
}

/** Draws one mark. `size` is the picture's size, which sets the line width and the text size. */
export function drawShape(
  ctx: MarkupContext,
  shape: MarkupShape,
  size: Size
): void {
  const width = strokeWidthFor(size);
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = width;
  if (shape.kind === "hide") {
    ctx.fillStyle = HIDE_FILL;
    // Out to whole pixels: a box that ends half way into a pixel would leave half of what is under it showing.
    const left = Math.floor(Math.min(shape.rect.x, shape.rect.x + shape.rect.width));
    const top = Math.floor(Math.min(shape.rect.y, shape.rect.y + shape.rect.height));
    const right = Math.ceil(Math.max(shape.rect.x, shape.rect.x + shape.rect.width));
    const bottom = Math.ceil(Math.max(shape.rect.y, shape.rect.y + shape.rect.height));
    ctx.fillRect(left, top, right - left, bottom - top);
    ctx.restore();
    return;
  }
  ctx.strokeStyle = shape.color;
  ctx.fillStyle = shape.color;
  switch (shape.kind) {
    case "pen":
      drawPen(ctx, shape.points, width);
      break;
    case "arrow":
      drawArrow(ctx, shape.from, shape.to, width);
      break;
    case "rectangle":
      ctx.beginPath();
      ctx.rect(
        shape.rect.x,
        shape.rect.y,
        shape.rect.width,
        shape.rect.height
      );
      ctx.stroke();
      break;
    case "ellipse":
      ctx.beginPath();
      ctx.ellipse(
        shape.rect.x + shape.rect.width / 2,
        shape.rect.y + shape.rect.height / 2,
        shape.rect.width / 2,
        shape.rect.height / 2,
        0,
        0,
        Math.PI * 2
      );
      ctx.stroke();
      break;
    case "text":
      drawText(ctx, shape.at, shape.text, shape.color, size);
      break;
  }
  ctx.restore();
}

/**
 * Draws all the marks, in order. `scale` is how many canvas pixels one pixel of the picture is (`1` when the canvas is
 * the picture's own size, less for a smaller preview).
 */
export function drawMarkup(
  ctx: MarkupContext,
  shapes: readonly MarkupShape[],
  size: Size,
  scale = 1
): void {
  ctx.save();
  ctx.scale(scale, scale);
  for (const shape of shapes) drawShape(ctx, shape, size);
  ctx.restore();
}

/** Moves a crosshair by one arrow-key press, never out of the picture. `step` is in the picture's pixels. */
export function moveCrosshair(
  point: Point,
  key: string,
  step: number,
  size: Size
): Point {
  const dx = key === "ArrowLeft" ? -step : key === "ArrowRight" ? step : 0;
  const dy = key === "ArrowUp" ? -step : key === "ArrowDown" ? step : 0;
  return {
    x: Math.min(size.width, Math.max(0, point.x + dx)),
    y: Math.min(size.height, Math.max(0, point.y + dy)),
  };
}
