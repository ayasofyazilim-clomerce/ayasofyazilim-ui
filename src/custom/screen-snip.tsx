"use client";

import * as React from "react";

import { Button } from "@ayasofyazilim-clomerce/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@ayasofyazilim-clomerce/ui/components/dialog";
import { fillTemplate } from "@ayasofyazilim-clomerce/ui/lib/fill-template";
import {
  rectFromPoints,
  type Point,
  type Rect,
  type Size,
} from "@ayasofyazilim-clomerce/ui/lib/image-markup";
import {
  clampPoint,
  cropFrame,
  fitFrame,
  isSelection,
  moveRect,
  nudgeSelection,
  resizeRect,
  startingSelection,
  wholeRect,
  type SelectionHandle,
} from "@ayasofyazilim-clomerce/ui/lib/snip-selection";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";

/** What the person chose: the cropped picture, and whether to keep it as it is or draw on it first. */
export interface ScreenSnipResult {
  canvas: HTMLCanvasElement;
  action: "use" | "draw";
}

/** Every text of the overlay. `{0}` and `{1}` are filled where a comment says so. */
export interface ScreenSnipLabels {
  /** The dialog's name, read by screen readers. */
  title: string;
  /** Read after the title, for screen readers. */
  description: string;
  /** Shown above the picture until an area is chosen. */
  hint: string;
  /** Shown above the picture once an area is chosen. */
  hintSelected: string;
  /** The name of the picture, for screen readers. */
  frame: string;
  /** How to choose an area with the keyboard, read with the picture's name. */
  help: string;
  /** The name of the chosen area, for screen readers. */
  selection: string;
  /** The area's size next to it; `{0}` is the width and `{1}` the height, in pixels. */
  size: string;
  /** Chooses the whole picture. */
  whole: string;
  /** Throws the chosen area away so a new one can be chosen. */
  again: string;
  use: string;
  draw: string;
  cancel: string;
}

export const DEFAULT_SCREEN_SNIP_LABELS: ScreenSnipLabels = {
  title: "Select an area",
  description:
    "Drag over the part of the picture to keep, then choose how to use it.",
  hint: "Drag over the area you want to keep.",
  hintSelected: "Drag the corners to change it, or drag inside it to move it.",
  frame: "Picture of your screen",
  help: "Use the arrow keys to choose an area and move it, Shift and the arrow keys to make it bigger or smaller, and Enter to use it as it is.",
  selection: "Selected area",
  size: "{0} × {1} px",
  whole: "Use whole picture",
  again: "Select again",
  use: "Use as it is",
  draw: "Draw on it",
  cancel: "Cancel",
};

export interface ScreenSnipProps {
  /** The frozen picture of the screen. Keep it until the overlay has finished. */
  frame: HTMLCanvasElement;
  /** Called once, with the cropped picture or with `null` when the person cancelled. */
  onDone: (result: ScreenSnipResult | null) => void;
  /** Offer "Draw on it". Turn it off when no editor is available. Default `true`. */
  allowDraw?: boolean;
  labels?: Partial<ScreenSnipLabels>;
}

const PREVIEW_MAX = 2400;
const STAGE_PADDING = 24;
/** A drag shorter than this many screen pixels is a click, not an area. */
const MIN_SCREEN_PX = 8;

const HANDLES: readonly { handle: SelectionHandle; className: string }[] = [
  { handle: "nw", className: "-top-1.5 -left-1.5 cursor-nwse-resize" },
  {
    handle: "n",
    className: "-top-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize",
  },
  { handle: "ne", className: "-top-1.5 -right-1.5 cursor-nesw-resize" },
  {
    handle: "e",
    className: "top-1/2 -right-1.5 -translate-y-1/2 cursor-ew-resize",
  },
  { handle: "se", className: "-right-1.5 -bottom-1.5 cursor-nwse-resize" },
  {
    handle: "s",
    className: "-bottom-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize",
  },
  { handle: "sw", className: "-bottom-1.5 -left-1.5 cursor-nesw-resize" },
  {
    handle: "w",
    className: "top-1/2 -left-1.5 -translate-y-1/2 cursor-ew-resize",
  },
];

type Drag =
  | { kind: "create"; anchor: Point }
  | { kind: "resize"; handle: SelectionHandle; start: Rect }
  | { kind: "move"; grab: Point; start: Rect };

/**
 * A full-screen overlay over a frozen picture of the screen. The person drags over the part to keep (corners and edges
 * resize it, dragging inside moves it; arrow keys do the same) and chooses to use it as it is or to draw on it.
 *
 * It makes no picture and knows no capture API: it takes a canvas and answers with a cropped canvas, so it can be
 * tested and reused with any source. `createSnipTool` puts it to work with the screen capture.
 */
export function ScreenSnip({
  frame,
  onDone,
  allowDraw = true,
  labels: labelsProp,
}: ScreenSnipProps) {
  const labels = React.useMemo(
    () => ({ ...DEFAULT_SCREEN_SNIP_LABELS, ...labelsProp }),
    [labelsProp]
  );
  const size: Size = React.useMemo(
    () => ({ width: frame.width, height: frame.height }),
    [frame.width, frame.height]
  );
  const longSide = Math.max(size.width, size.height);

  const [rect, setRect] = React.useState<Rect | null>(null);
  // State rather than refs: the dialog's content mounts a render after this component does, and the effects below
  // must run when the elements arrive.
  const [stageNode, setStageNode] = React.useState<HTMLDivElement | null>(null);
  const [pictureNode, setPictureNode] =
    React.useState<HTMLCanvasElement | null>(null);
  const boxRef = React.useRef<HTMLDivElement>(null);
  const dragRef = React.useRef<{ pointerId: number; drag: Drag } | null>(null);
  const doneRef = React.useRef(false);

  const [room, setRoom] = React.useState<Size | null>(null);
  React.useEffect(() => {
    const node = stageNode;
    if (!node) return;
    // The layout size, not the rectangle on the screen: the dialog zooms in when it opens, and a rectangle measured
    // during that is smaller than the room the picture will have.
    const measure = () => {
      setRoom({ width: node.clientWidth, height: node.clientHeight });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [stageNode]);

  const shown: Size = React.useMemo(() => {
    if (!room || room.width <= 0 || room.height <= 0) return size;
    const fit = fitFrame(size, {
      width: Math.max(1, room.width - STAGE_PADDING),
      height: Math.max(1, room.height - STAGE_PADDING),
    });
    return { width: size.width * fit.scale, height: size.height * fit.scale };
  }, [room, size]);
  const scale = shown.width / size.width;

  const previewScale = Math.min(1, PREVIEW_MAX / longSide);
  const previewWidth = Math.max(1, Math.round(size.width * previewScale));
  const previewHeight = Math.max(1, Math.round(size.height * previewScale));
  React.useEffect(() => {
    pictureNode
      ?.getContext("2d")
      ?.drawImage(frame, 0, 0, previewWidth, previewHeight);
  }, [pictureNode, frame, previewWidth, previewHeight]);

  function finish(result: ScreenSnipResult | null) {
    if (doneRef.current) return;
    doneRef.current = true;
    onDone(result);
  }

  function choose(action: "use" | "draw") {
    if (!rect) return;
    finish({ canvas: cropFrame(frame, rect), action });
  }

  function framePoint(event: { clientX: number; clientY: number }) {
    const bounds = boxRef.current?.getBoundingClientRect();
    if (!bounds || bounds.width <= 0 || bounds.height <= 0) return null;
    const toFrame = size.width / bounds.width;
    return {
      point: clampPoint(
        {
          x: (event.clientX - bounds.left) * toFrame,
          y: (event.clientY - bounds.top) * (size.height / bounds.height),
        },
        size
      ),
      minSize: MIN_SCREEN_PX * toFrame,
    };
  }

  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (dragRef.current) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const at = framePoint(event);
    if (!at) return;
    event.preventDefault();
    const target = event.target as HTMLElement;
    const handle = target
      .closest("[data-handle]")
      ?.getAttribute("data-handle") as SelectionHandle | null | undefined;
    let drag: Drag;
    if (rect && handle) {
      drag = { kind: "resize", handle, start: rect };
    } else if (rect && target.closest("[data-slot='snip-selection']")) {
      drag = { kind: "move", grab: at.point, start: rect };
    } else {
      drag = { kind: "create", anchor: at.point };
      setRect({ x: at.point.x, y: at.point.y, width: 0, height: 0 });
    }
    event.currentTarget.setPointerCapture?.(event.pointerId);
    dragRef.current = { pointerId: event.pointerId, drag };
  }

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const active = dragRef.current;
    if (!active || active.pointerId !== event.pointerId) return;
    const at = framePoint(event);
    if (!at) return;
    const { drag } = active;
    if (drag.kind === "create") {
      setRect(rectFromPoints(drag.anchor, at.point));
    } else if (drag.kind === "resize") {
      setRect(resizeRect(drag.start, drag.handle, at.point, size, at.minSize));
    } else {
      setRect(
        moveRect(
          drag.start,
          at.point.x - drag.grab.x,
          at.point.y - drag.grab.y,
          size
        )
      );
    }
  }

  function onPointerUp(event: React.PointerEvent<HTMLDivElement>) {
    const active = dragRef.current;
    if (!active || active.pointerId !== event.pointerId) return;
    dragRef.current = null;
    const at = framePoint(event);
    // A click that did not make an area leaves nothing selected.
    setRect((current) =>
      current && at && !isSelection(current, at.minSize) ? null : current
    );
  }

  function onPointerCancel(event: React.PointerEvent<HTMLDivElement>) {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setRect((current) =>
      current && !isSelection(current, MIN_SCREEN_PX / (scale || 1))
        ? null
        : current
    );
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget) return;
    if (event.key.startsWith("Arrow")) {
      event.preventDefault();
      // The first arrow key only makes an area, in the middle, for the next ones to move.
      const step = Math.max(1, Math.round(longSide / 100));
      const smallest = Math.max(1, MIN_SCREEN_PX / (scale || 1));
      setRect((current) =>
        nudgeSelection(
          current ?? startingSelection(size),
          current ? event.key : "",
          event.shiftKey,
          step,
          size,
          smallest
        )
      );
      return;
    }
    if (event.key === "Enter" && rect && isSelection(rect, 1)) {
      event.preventDefault();
      choose("use");
    }
  }

  // These buttons are replaced when the selection changes, so focus goes back to the picture, where the arrow keys work.
  function selectWhole() {
    setRect(wholeRect(size));
    boxRef.current?.focus();
  }

  function selectAgain() {
    setRect(null);
    boxRef.current?.focus();
  }

  const selection = rect
    ? {
        left: rect.x * scale,
        top: rect.y * scale,
        width: rect.width * scale,
        height: rect.height * scale,
      }
    : null;
  const chosen = !!rect && isSelection(rect, MIN_SCREEN_PX / (scale || 1));
  const helpId = React.useId();
  const sizeId = React.useId();

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) finish(null);
      }}
    >
      <DialogContent
        showCloseButton={false}
        overlayClassName="bg-black/80"
        data-slot="screen-snip"
        className="top-0 left-0 flex h-dvh w-screen max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none border-0 bg-transparent p-0 shadow-none sm:max-w-none"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          boxRef.current?.focus();
        }}
        onInteractOutside={(event) => event.preventDefault()}
      >
        <DialogTitle className="sr-only">{labels.title}</DialogTitle>
        <DialogDescription className="sr-only">
          {labels.description}
        </DialogDescription>

        <div className="pointer-events-none flex justify-center px-4 pt-4">
          <p className="bg-popover text-popover-foreground rounded-full border px-4 py-1.5 text-sm shadow-md">
            {chosen ? labels.hintSelected : labels.hint}
          </p>
        </div>

        <div
          ref={setStageNode}
          className="flex min-h-0 flex-1 items-center justify-center"
        >
          <div
            ref={boxRef}
            role="group"
            aria-label={labels.frame}
            aria-describedby={helpId}
            tabIndex={0}
            onKeyDown={onKeyDown}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerCancel}
            className="focus-visible:ring-ring relative shrink-0 cursor-crosshair touch-none overflow-hidden shadow-xl outline-none focus-visible:ring-2"
            style={{ width: shown.width, height: shown.height }}
          >
            <span id={helpId} className="sr-only">
              {labels.help}
            </span>
            <canvas
              ref={setPictureNode}
              width={previewWidth}
              height={previewHeight}
              aria-hidden
              className="pointer-events-none absolute inset-0 size-full select-none"
            />
            {selection ? null : (
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0 bg-black/35"
              />
            )}
            {selection ? (
              <div
                data-slot="snip-selection"
                role="group"
                aria-label={labels.selection}
                aria-describedby={sizeId}
                className="outline-primary absolute cursor-move shadow-[0_0_0_9999px] shadow-black/55 outline-2 outline-dashed"
                style={selection}
              >
                {chosen
                  ? HANDLES.map(({ handle, className }) => (
                      <span
                        key={handle}
                        data-handle={handle}
                        aria-hidden
                        className={cn(
                          "bg-primary border-background absolute size-3 rounded-full border-2 after:absolute after:-inset-2 after:content-['']",
                          className
                        )}
                      />
                    ))
                  : null}
                <span
                  id={sizeId}
                  data-slot="snip-size"
                  className={cn(
                    "bg-popover text-popover-foreground pointer-events-none absolute left-0 rounded-sm border px-1.5 py-0.5 text-xs whitespace-nowrap tabular-nums shadow-sm",
                    selection.top >= 28 ? "-top-7" : "top-1 left-1"
                  )}
                >
                  {fillTemplate(
                    labels.size,
                    Math.round(rect?.width ?? 0),
                    Math.round(rect?.height ?? 0)
                  )}
                </span>
              </div>
            ) : null}
          </div>
        </div>

        <div className="flex justify-center px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="bg-popover text-popover-foreground flex flex-wrap items-center justify-center gap-2 rounded-lg border p-2 shadow-md">
            <Button type="button" variant="ghost" onClick={() => finish(null)}>
              {labels.cancel}
            </Button>
            {chosen ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  onClick={selectAgain}
                >
                  {labels.again}
                </Button>
                {allowDraw ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => choose("draw")}
                  >
                    {labels.draw}
                  </Button>
                ) : null}
                <Button type="button" onClick={() => choose("use")}>
                  {labels.use}
                </Button>
              </>
            ) : (
              <Button
                type="button"
                variant="outline"
                onClick={selectWhole}
              >
                {labels.whole}
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
