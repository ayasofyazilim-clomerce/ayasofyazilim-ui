"use client";

import {
  CircleIcon,
  EyeOffIcon,
  Loader2Icon,
  MoveUpRightIcon,
  PenIcon,
  SquareIcon,
  TypeIcon,
  Undo2Icon,
} from "lucide-react";
import * as React from "react";

import { Button } from "@ayasofyazilim-clomerce/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@ayasofyazilim-clomerce/ui/components/dialog";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@ayasofyazilim-clomerce/ui/components/toggle-group";
import { useResponsiveSheetSide } from "@ayasofyazilim-clomerce/ui/custom/responsive-sheet";
import { fillTemplate } from "@ayasofyazilim-clomerce/ui/lib/fill-template";
import {
  drawMarkup,
  fontSizeFor,
  isMeaningful,
  MARKUP_TOOLS,
  moveCrosshair,
  rectFromPoints,
  strokeWidthFor,
  thinPoints,
  type MarkupShape,
  type MarkupTool,
  type Point,
  type Size,
} from "@ayasofyazilim-clomerce/ui/lib/image-markup";
import { clampPoint, fitFrame } from "@ayasofyazilim-clomerce/ui/lib/snip-selection";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";

/** A picture that is already decoded, such as the result of `loadImage`. */
export interface MarkupSource {
  image: CanvasImageSource;
  width: number;
  height: number;
}

export interface MarkupColor {
  /** A CSS colour: `#rrggbb`. */
  value: string;
  /** Its name, for screen readers and the tooltip. */
  label: string;
}

/** Red, yellow, blue and black: a mark that shows on a light page, a dark one and a busy one. */
export const DEFAULT_MARKUP_COLORS: readonly MarkupColor[] = [
  { value: "#ef4444", label: "Red" },
  { value: "#facc15", label: "Yellow" },
  { value: "#2563eb", label: "Blue" },
  { value: "#111827", label: "Black" },
];

/** Every text of the editor. `{0}` and `{1}` are filled where a comment says so. */
export interface ImageMarkupEditorLabels {
  /** The dialog's name. Shown on a narrow screen, read by screen readers on a wide one. */
  title: string;
  /** Read after the title, for screen readers. */
  description: string;
  /** The name of the row of tools. */
  toolbar: string;
  tools: Record<MarkupTool, string>;
  /** The name of the group of colours. */
  colors: string;
  undo: string;
  cancel: string;
  done: string;
  saving: string;
  /** The name of the picture, for screen readers. */
  canvas: string;
  /** How to draw with the keyboard, read with the picture's name. */
  canvasHelp: string;
  /** The name of the text box that opens for the Text tool. */
  textField: string;
  textPlaceholder: string;
  /** One line under the picture for each tool. */
  hints: Record<MarkupTool, string>;
  /** Said after the hint. Left out when empty. */
  undoHint: string;
  /** The picture's size under it; `{0}` is the width and `{1}` the height, in pixels. */
  size: string;
  /** The picture could not be saved. The drawing is kept. */
  saveFailed: string;
}

/**
 * Texts to replace. Any text may be left out; the names of the tools and their hints may be given one by one. What is
 * left out stays English.
 */
export type ImageMarkupEditorLabelOverrides = Partial<
  Omit<ImageMarkupEditorLabels, "tools" | "hints">
> & {
  tools?: Partial<ImageMarkupEditorLabels["tools"]>;
  hints?: Partial<ImageMarkupEditorLabels["hints"]>;
};

export const DEFAULT_IMAGE_MARKUP_EDITOR_LABELS: ImageMarkupEditorLabels = {
  title: "Draw on image",
  description: "Draw on the picture, then choose Done to keep your changes.",
  toolbar: "Drawing tools",
  tools: {
    pen: "Pen",
    arrow: "Arrow",
    rectangle: "Rectangle",
    ellipse: "Ellipse",
    text: "Text",
    hide: "Hide",
  },
  colors: "Colour",
  undo: "Undo",
  cancel: "Cancel",
  done: "Done",
  saving: "Saving…",
  canvas: "Picture to draw on",
  canvasHelp:
    "Use the arrow keys to move the cross, and Enter to start a shape or a text and Enter again to finish it. Shift moves faster. The pen needs a mouse, a pen or a finger.",
  textField: "Text on the picture",
  textPlaceholder: "Type here",
  hints: {
    pen: "Drag to draw freely.",
    arrow: "Drag from the tail to the tip.",
    rectangle: "Drag to draw a rectangle.",
    ellipse: "Drag to draw an ellipse.",
    text: "Click where the text goes, type, then press Enter.",
    hide: "Drag over what must not be seen. It is covered completely.",
  },
  undoHint: "Ctrl+Z undoes the last mark.",
  size: "{0} × {1} px",
  saveFailed: "The picture could not be saved. Try again.",
};

export interface ImageMarkupEditorProps {
  /** The picture to draw on. Keep it until the editor has closed. */
  source: MarkupSource;
  /** Whether the dialog is open. Default `true`. */
  open?: boolean;
  /**
   * Called with a new canvas, the picture's own size with the marks on it, when the person chooses Done. Make a file
   * of it with `encodeImage`. While it runs the dialog is busy; if it rejects, the drawing is kept and
   * `labels.saveFailed` is shown.
   */
  onSave: (canvas: HTMLCanvasElement) => void | Promise<void>;
  /** The person chose Cancel, pressed Esc, or closed the dialog. The picture is not changed. */
  onCancel: () => void;
  /** The tools shown, in order. Default all six. */
  tools?: readonly MarkupTool[];
  /** The colours to choose from. Default red, yellow, blue and black, with English names. */
  colors?: readonly MarkupColor[];
  /** The tool chosen at first. Default Rectangle, or the first of `tools`. */
  initialTool?: MarkupTool;
  labels?: ImageMarkupEditorLabelOverrides;
  /** Narrower than this many pixels the editor is full screen with the tools below. Default `768`. */
  breakpoint?: number;
}

const PREVIEW_MAX = 2400;
const STAGE_PADDING = 24;
const CROSS_ARM = 12;

const TOOL_ICONS: Record<MarkupTool, React.ReactNode> = {
  pen: <PenIcon aria-hidden />,
  arrow: <MoveUpRightIcon aria-hidden />,
  rectangle: <SquareIcon aria-hidden />,
  ellipse: <CircleIcon aria-hidden />,
  text: <TypeIcon aria-hidden />,
  hide: <EyeOffIcon aria-hidden />,
};

function shapeFrom(
  tool: MarkupTool,
  color: string,
  from: Point,
  to: Point,
  points: Point[]
): MarkupShape | null {
  switch (tool) {
    case "pen":
      return { kind: "pen", color, points };
    case "arrow":
      return { kind: "arrow", color, from, to };
    case "rectangle":
      return { kind: "rectangle", color, rect: rectFromPoints(from, to) };
    case "ellipse":
      return { kind: "ellipse", color, rect: rectFromPoints(from, to) };
    case "hide":
      return { kind: "hide", rect: rectFromPoints(from, to) };
    case "text":
      return null;
  }
}

interface Drag {
  pointerId: number;
  from: Point;
  points: Point[];
}

interface TextBox {
  at: Point;
  value: string;
  color: string;
}

function paintPicture(
  context: CanvasRenderingContext2D,
  source: MarkupSource,
  shapes: readonly MarkupShape[],
  width: number,
  height: number,
  scale: number
) {
  // Opaque, so a picture with transparent parts saves as JPEG without turning black.
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  context.drawImage(source.image, 0, 0, width, height);
  drawMarkup(context, shapes, source, scale);
}

export function ImageMarkupEditor({
  source,
  open = true,
  onSave,
  onCancel,
  tools: toolsProp,
  colors: colorsProp,
  initialTool,
  labels: labelsProp,
  breakpoint,
}: ImageMarkupEditorProps) {
  const labels = React.useMemo(
    () => ({
      ...DEFAULT_IMAGE_MARKUP_EDITOR_LABELS,
      ...labelsProp,
      tools: {
        ...DEFAULT_IMAGE_MARKUP_EDITOR_LABELS.tools,
        ...labelsProp?.tools,
      },
      hints: {
        ...DEFAULT_IMAGE_MARKUP_EDITOR_LABELS.hints,
        ...labelsProp?.hints,
      },
    }),
    [labelsProp]
  );
  const tools = toolsProp && toolsProp.length > 0 ? toolsProp : MARKUP_TOOLS;
  const colors = colorsProp && colorsProp.length > 0 ? colorsProp : DEFAULT_MARKUP_COLORS;
  const narrow = useResponsiveSheetSide({ breakpoint }) === "bottom";

  const [tool, setTool] = React.useState<MarkupTool>(
    initialTool && tools.includes(initialTool)
      ? initialTool
      : tools.includes("rectangle")
        ? "rectangle"
        : (tools[0] ?? "rectangle")
  );
  const [color, setColor] = React.useState(colors[0]?.value ?? "#ef4444");
  const [shapes, setShapes] = React.useState<MarkupShape[]>([]);
  const [draft, setDraft] = React.useState<MarkupShape | null>(null);
  const [text, setTextState] = React.useState<TextBox | null>(null);
  // The box is also kept in a ref so that closing it is idempotent: some browsers fire a blur when the focused text
  // box is removed, which would otherwise commit the same text a second time.
  const textBoxRef = React.useRef<TextBox | null>(null);
  const [cross, setCross] = React.useState<Point | null>(null);
  const [anchor, setAnchor] = React.useState<Point | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string>();

  // State rather than refs: the dialog's content mounts a render after this component does, and the effects below
  // must run when the elements arrive.
  const [stageNode, setStageNode] = React.useState<HTMLDivElement | null>(null);
  const [baseNode, setBaseNode] = React.useState<HTMLCanvasElement | null>(null);
  const [overlayNode, setOverlayNode] =
    React.useState<HTMLCanvasElement | null>(null);
  const textRef = React.useRef<HTMLTextAreaElement>(null);
  const pictureRef = React.useRef<HTMLDivElement>(null);
  const dragRef = React.useRef<Drag | null>(null);
  const mountedRef = React.useRef(true);
  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const size: Size = React.useMemo(
    () => ({ width: source.width, height: source.height }),
    [source.width, source.height]
  );
  const longSide = Math.max(size.width, size.height);
  const previewScale = Math.min(1, PREVIEW_MAX / longSide);
  const previewWidth = Math.max(1, Math.round(size.width * previewScale));
  const previewHeight = Math.max(1, Math.round(size.height * previewScale));

  // The picture as large as it fits in the room, never larger than itself.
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
    const scale = Math.min(1, fit.scale);
    return { width: size.width * scale, height: size.height * scale };
  }, [room, size]);
  const shownScale = shown.width / size.width;

  // What is drawn on the keyboard's say-so: the shape from the first Enter to the cross.
  const keyboardShape =
    anchor && cross ? shapeFrom(tool, color, anchor, cross, [anchor, cross]) : null;
  const live = draft ?? keyboardShape;

  React.useEffect(() => {
    const context = baseNode?.getContext("2d");
    if (!context) return;
    paintPicture(context, source, shapes, previewWidth, previewHeight, previewScale);
  }, [baseNode, source, shapes, previewWidth, previewHeight, previewScale]);

  React.useEffect(() => {
    const canvas = overlayNode;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    context.clearRect(0, 0, canvas.width, canvas.height);
    if (live) drawMarkup(context, [live], size, previewScale);
    if (cross) {
      // Two strokes, light under dark, so the cross shows on any picture. Sized in screen pixels.
      const arm = CROSS_ARM / (shownScale || 1);
      context.save();
      context.scale(previewScale, previewScale);
      context.lineCap = "round";
      for (const [style, width] of [
        ["#ffffff", 4],
        ["#111827", 2],
      ] as const) {
        context.strokeStyle = style;
        context.lineWidth = width / (shownScale || 1);
        context.beginPath();
        context.moveTo(cross.x - arm, cross.y);
        context.lineTo(cross.x + arm, cross.y);
        context.moveTo(cross.x, cross.y - arm);
        context.lineTo(cross.x, cross.y + arm);
        context.stroke();
      }
      context.restore();
    }
  }, [
    overlayNode,
    live,
    cross,
    size,
    previewScale,
    shownScale,
    previewWidth,
    previewHeight,
  ]);

  React.useEffect(() => {
    if (text) textRef.current?.focus();
  }, [text?.at.x, text?.at.y]); // eslint-disable-line react-hooks/exhaustive-deps

  function setText(
    next: TextBox | null | ((box: TextBox | null) => TextBox | null)
  ) {
    const value = typeof next === "function" ? next(textBoxRef.current) : next;
    textBoxRef.current = value;
    setTextState(value);
  }

  function pending(): MarkupShape | null {
    const box = textBoxRef.current;
    return box && box.value.trim()
      ? {
          kind: "text",
          color: box.color,
          at: box.at,
          text: box.value.replace(/\s+$/, ""),
        }
      : null;
  }

  function commitText() {
    const shape = pending();
    setText(null);
    if (shape) setShapes((previous) => [...previous, shape]);
  }

  function changeTool(next: MarkupTool) {
    commitText();
    setAnchor(null);
    dragRef.current = null;
    setDraft(null);
    setTool(next);
  }

  function changeColor(next: string) {
    setColor(next);
    setText((box) => (box ? { ...box, color: next } : box));
  }

  // The text box is gone: a keyboard user carries on from the picture, not from the top of the dialog.
  function focusPicture() {
    pictureRef.current?.focus();
  }

  function undo() {
    // One step at a time: a text box that is open, then a shape that is half started, then the last mark.
    if (textBoxRef.current) {
      setText(null);
      return;
    }
    if (anchor) {
      setAnchor(null);
      return;
    }
    setShapes((previous) => previous.slice(0, -1));
  }

  function openText(at: Point) {
    commitText();
    setText({ at, value: "", color });
  }

  function pictureXY(event: { clientX: number; clientY: number }): {
    point: Point;
    minSize: number;
  } | null {
    const rect = overlayNode?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return null;
    const toPicture = size.width / rect.width;
    return {
      point: clampPoint(
        {
          x: (event.clientX - rect.left) * toPicture,
          y: (event.clientY - rect.top) * (size.height / rect.height),
        },
        size
      ),
      // A mark smaller than four pixels on the screen is a stray click.
      minSize: 4 * toPicture,
    };
  }

  function onPointerDown(event: React.PointerEvent<HTMLCanvasElement>) {
    if (saving) return;
    if (dragRef.current && dragRef.current.pointerId !== event.pointerId) {
      // A second finger: the shape is dropped rather than guessed at.
      dragRef.current = null;
      setDraft(null);
      return;
    }
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const at = pictureXY(event);
    if (!at) return;
    event.preventDefault();
    setAnchor(null);
    setCross(null);
    if (tool === "text") {
      openText(at.point);
      return;
    }
    event.currentTarget.setPointerCapture?.(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      from: at.point,
      points: [at.point],
    };
    setDraft(shapeFrom(tool, color, at.point, at.point, [at.point]));
  }

  function onPointerMove(event: React.PointerEvent<HTMLCanvasElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const at = pictureXY(event);
    if (!at) return;
    drag.points.push(at.point);
    setDraft(shapeFrom(tool, color, drag.from, at.point, [...drag.points]));
  }

  function finishDrag(event: React.PointerEvent<HTMLCanvasElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    const at = pictureXY(event);
    setDraft(null);
    if (!at) return;
    const points =
      tool === "pen"
        ? thinPoints([...drag.points, at.point], strokeWidthFor(size) / 2)
        : [];
    const shape = shapeFrom(tool, color, drag.from, at.point, points);
    if (shape && isMeaningful(shape, at.minSize)) {
      setShapes((previous) => [...previous, shape]);
    }
  }

  function onPointerCancel(event: React.PointerEvent<HTMLCanvasElement>) {
    if (dragRef.current?.pointerId === event.pointerId) {
      dragRef.current = null;
      setDraft(null);
    }
  }

  function onStageKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    // Keys typed in the text box are the text box's.
    if (event.target !== event.currentTarget || saving) return;
    const step = Math.max(1, Math.round(longSide / 100)) * (event.shiftKey ? 5 : 1);
    if (event.key.startsWith("Arrow")) {
      event.preventDefault();
      setCross((previous) =>
        moveCrosshair(
          previous ?? { x: size.width / 2, y: size.height / 2 },
          event.key,
          step,
          size
        )
      );
      return;
    }
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    const at = cross ?? { x: size.width / 2, y: size.height / 2 };
    setCross(at);
    if (tool === "text") {
      openText(at);
      return;
    }
    if (tool === "pen") return;
    if (!anchor) {
      setAnchor(at);
      return;
    }
    const shape = shapeFrom(tool, color, anchor, at, [anchor, at]);
    if (shape && isMeaningful(shape, step)) {
      setShapes((previous) => [...previous, shape]);
    }
    setAnchor(null);
  }

  function onDialogKeyDown(event: React.KeyboardEvent) {
    if (
      (event.ctrlKey || event.metaKey) &&
      !event.shiftKey &&
      event.key.toLowerCase() === "z" &&
      !(event.target instanceof HTMLTextAreaElement)
    ) {
      event.preventDefault();
      undo();
    }
  }

  async function save() {
    if (saving) return;
    const last = pending();
    const final = last ? [...shapes, last] : shapes;
    setText(null);
    setSaving(true);
    setError(undefined);
    try {
      const out = document.createElement("canvas");
      out.width = size.width;
      out.height = size.height;
      const context = out.getContext("2d");
      if (!context) throw new Error("A picture cannot be drawn in this browser.");
      paintPicture(context, source, final, size.width, size.height, 1);
      await onSave(out);
    } catch {
      if (mountedRef.current) {
        setShapes(final);
        setError(labels.saveFailed);
      }
    } finally {
      if (mountedRef.current) setSaving(false);
    }
  }

  function cancel() {
    if (!saving) onCancel();
  }

  const textFontSize = fontSizeFor(size) * shownScale;

  const toolGroup = (
    <ToggleGroup
      type="single"
      value={tool}
      onValueChange={(value) => {
        if (value) changeTool(value as MarkupTool);
      }}
      aria-label={labels.toolbar}
      size="sm"
      spacing={1}
      disabled={saving}
      className={narrow ? "w-full justify-around" : undefined}
    >
      {tools.map((name) => (
        <ToggleGroupItem
          key={name}
          value={name}
          aria-label={labels.tools[name]}
          title={labels.tools[name]}
          className={cn(
            "data-[state=on]:bg-primary data-[state=on]:text-primary-foreground rounded-md",
            narrow ? "h-12 flex-col gap-0.5 px-2 text-[11px]" : "gap-1.5"
          )}
        >
          {TOOL_ICONS[name]}
          {/* On a wide editor the name is written out; on a narrower one the icon, the tooltip and the screen reader
              name are enough, and the whole toolbar stays on one row. */}
          <span className={narrow ? undefined : "hidden @min-[72rem]:inline"}>
            {labels.tools[name]}
          </span>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );

  const colorGroup = (
    <ToggleGroup
      type="single"
      value={color}
      onValueChange={(value) => {
        if (value) changeColor(value);
      }}
      aria-label={labels.colors}
      spacing={1}
      // A Hide box is solid whatever the colour, so choosing one would do nothing.
      disabled={saving || tool === "hide"}
    >
      {colors.map((entry) => (
        <ToggleGroupItem
          key={entry.value}
          value={entry.value}
          aria-label={entry.label}
          title={entry.label}
          style={{ backgroundColor: entry.value }}
          className={cn(
            "border-background ring-border data-[state=on]:ring-foreground rounded-full border-2 p-0 ring-1 data-[state=on]:ring-2",
            // A finger needs more room than a pointer: 36 px on a narrow screen, 28 px otherwise.
            narrow ? "size-9 min-w-9" : "size-7 min-w-7"
          )}
        />
      ))}
    </ToggleGroup>
  );

  const undoButton = (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      disabled={saving || (shapes.length === 0 && !text)}
      onClick={undo}
    >
      <Undo2Icon aria-hidden />
      {labels.undo}
    </Button>
  );

  const cancelButton = (
    <Button type="button" variant="outline" disabled={saving} onClick={cancel}>
      {labels.cancel}
    </Button>
  );

  const doneButton = (
    <Button type="button" disabled={saving} onClick={save}>
      {/* Both texts take up room, so the toolbar does not rearrange itself when this one says "Saving…". */}
      <span className="inline-grid">
        <span
          aria-hidden={saving}
          className={cn("col-start-1 row-start-1", saving && "invisible")}
        >
          {labels.done}
        </span>
        <span
          aria-hidden={!saving}
          className={cn(
            "col-start-1 row-start-1 inline-flex items-center justify-center gap-2",
            !saving && "invisible"
          )}
        >
          <Loader2Icon
            className="animate-spin motion-reduce:animate-none"
            aria-hidden
          />
          {labels.saving}
        </span>
      </span>
    </Button>
  );

  const helpId = React.useId();

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) cancel();
      }}
    >
      <DialogContent
        showCloseButton={false}
        data-slot="image-markup-editor"
        className={cn(
          "@container flex flex-col gap-0 overflow-hidden p-0",
          narrow
            ? "top-0 left-0 h-dvh w-screen max-w-none translate-x-0 translate-y-0 rounded-none border-0 sm:max-w-none"
            : "h-[min(44rem,calc(100dvh-2rem))] w-[min(80rem,calc(100vw-2rem))] sm:max-w-none"
        )}
        onKeyDown={onDialogKeyDown}
        // Drawing is not undone by a stray click outside.
        onInteractOutside={(event) => event.preventDefault()}
        onEscapeKeyDown={(event) => {
          // Esc first closes what is half done: a text box, a shape started with the keyboard.
          if (text) {
            event.preventDefault();
            setText(null);
            focusPicture();
          } else if (anchor) {
            event.preventDefault();
            setAnchor(null);
          } else if (saving) {
            event.preventDefault();
          }
        }}
      >
        {narrow ? (
          <div className="flex items-center justify-between gap-2 border-b px-3 py-2">
            {cancelButton}
            <DialogTitle className="text-base">{labels.title}</DialogTitle>
            {doneButton}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2 border-b px-3 py-2">
            <DialogTitle className="sr-only">{labels.title}</DialogTitle>
            {toolGroup}
            <span className="bg-border mx-1 h-6 w-px" aria-hidden />
            {colorGroup}
            <span className="bg-border mx-1 h-6 w-px" aria-hidden />
            {undoButton}
            <div className="ml-auto flex items-center gap-2">
              {cancelButton}
              {doneButton}
            </div>
          </div>
        )}
        <DialogDescription className="sr-only">
          {labels.description}
        </DialogDescription>

        <div
          ref={setStageNode}
          className="bg-muted flex min-h-0 flex-1 items-center justify-center overflow-hidden"
        >
          <div
            ref={pictureRef}
            role="group"
            aria-label={labels.canvas}
            aria-describedby={helpId}
            tabIndex={0}
            onKeyDown={onStageKeyDown}
            className="focus-visible:ring-ring relative shrink-0 touch-none shadow-md outline-none focus-visible:ring-2"
            style={{ width: shown.width, height: shown.height }}
          >
            <span id={helpId} className="sr-only">
              {labels.canvasHelp}
            </span>
            <canvas
              ref={setBaseNode}
              width={previewWidth}
              height={previewHeight}
              aria-hidden
              className="absolute inset-0 size-full"
            />
            <canvas
              ref={setOverlayNode}
              width={previewWidth}
              height={previewHeight}
              aria-hidden
              data-slot="image-markup-surface"
              className="absolute inset-0 size-full cursor-crosshair"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={finishDrag}
              onPointerCancel={onPointerCancel}
            />
            {text ? (
              <textarea
                ref={textRef}
                aria-label={labels.textField}
                placeholder={labels.textPlaceholder}
                value={text.value}
                rows={Math.max(1, text.value.split("\n").length)}
                disabled={saving}
                onChange={(event) =>
                  setText((box) =>
                    box ? { ...box, value: event.target.value } : box
                  )
                }
                onKeyDown={(event) => {
                  // The Enter that confirms an input-method composition is not a commit.
                  if (
                    event.key === "Enter" &&
                    !event.shiftKey &&
                    !event.nativeEvent.isComposing
                  ) {
                    event.preventDefault();
                    commitText();
                    focusPicture();
                  }
                }}
                onBlur={commitText}
                className="placeholder:text-muted-foreground/70 absolute resize-none overflow-hidden rounded-sm border border-dashed bg-transparent p-0 font-semibold outline-none"
                style={{
                  left: text.at.x * shownScale,
                  top: text.at.y * shownScale,
                  color: text.color,
                  fontSize: textFontSize,
                  lineHeight: 1.2,
                  width: `${Math.max(
                    8,
                    ...text.value.split("\n").map((line) => line.length + 1)
                  )}ch`,
                  fontFamily: "ui-sans-serif, system-ui, sans-serif",
                }}
              />
            ) : null}
          </div>
        </div>

        {narrow ? (
          <div className="flex flex-col gap-2 border-t px-2 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            {error ? (
              <p role="alert" className="text-destructive px-1 text-sm">
                {error}
              </p>
            ) : null}
            {toolGroup}
            <div className="flex items-center justify-between px-1">
              {colorGroup}
              {undoButton}
            </div>
          </div>
        ) : (
          <div className="text-muted-foreground flex items-center justify-between gap-4 border-t px-4 py-2 text-sm">
            {error ? (
              <p role="alert" className="text-destructive">
                {error}
              </p>
            ) : (
              <p>
                {labels.hints[tool]}
                {labels.undoHint ? ` ${labels.undoHint}` : ""}
              </p>
            )}
            <span className="shrink-0">
              {fillTemplate(labels.size, size.width, size.height)}
            </span>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
