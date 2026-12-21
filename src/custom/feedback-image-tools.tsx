"use client";

import { PencilIcon, ScissorsIcon } from "lucide-react";
import * as React from "react";

import type {
  FeedbackAttachmentAction,
  FeedbackAttachmentTool,
} from "@ayasofyazilim-clomerce/ui/custom/feedback-launcher";
import type {
  ImageMarkupEditorLabelOverrides,
  MarkupColor,
} from "@ayasofyazilim-clomerce/ui/custom/image-markup-editor";
import type {
  ScreenSnipLabels,
  ScreenSnipResult,
} from "@ayasofyazilim-clomerce/ui/custom/screen-snip";
import {
  blobToFile,
  DEFAULT_IMAGE_TYPES,
  DEFAULT_MAX_IMAGE_BYTES,
  editedFileName,
  encodeImage,
  snipFileName,
} from "@ayasofyazilim-clomerce/ui/lib/encode-image";
import type { MarkupTool } from "@ayasofyazilim-clomerce/ui/lib/image-markup";
import {
  DEFAULT_WORKING_SIZE,
  loadImage,
  releaseCanvas,
  shrinkCanvas,
} from "@ayasofyazilim-clomerce/ui/lib/load-image";
import {
  frameFromStream,
  openScreenStream,
  type FrameOptions,
} from "@ayasofyazilim-clomerce/ui/lib/screen-capture";

/**
 * Options both tools share.
 *
 * The overlays are loaded the first time a tool is used, so an app that offers them pays for them only when a person
 * presses the button.
 */
export interface FeedbackImageToolOptions {
  /** The button's text, also read by screen readers. Default `"Snip"` for the snip tool and `"Draw"` for the action. */
  label?: string;
  /** The button's icon. Default a pair of scissors for the snip tool and a pencil for the action. */
  icon?: React.ReactNode;
  /**
   * The image types the app accepts: pass the launcher's `acceptedImageTypes`, so a picture that is made here is never
   * refused there. Default PNG, JPEG and WebP.
   */
  types?: readonly string[];
  /** The most bytes a picture may have: pass the launcher's `maxImageBytes`. Default 10 MiB. */
  maxBytes?: number;
  /** The texts of the drawing editor. Default English. */
  editorLabels?: ImageMarkupEditorLabelOverrides;
  /** The drawing tools offered, in order. Default all six. */
  tools?: readonly MarkupTool[];
  /** The colours offered. Default red, yellow, blue and black, with English names. */
  colors?: readonly MarkupColor[];
  /** Narrower than this many pixels the editor is full screen. Default `768`. */
  breakpoint?: number;
  /**
   * The longest side a picture is opened at in the editor, in pixels: a bigger one is made smaller first, because a
   * canvas has a size limit (about 16.7 million pixels on iOS Safari). Default 4096.
   */
  maxWorkingSize?: number;
}

export interface SnipToolOptions extends FeedbackImageToolOptions {
  /** Default `"snip"`. */
  id?: string;
  /** The texts of the selection overlay. Default English. */
  snipLabels?: Partial<ScreenSnipLabels>;
  /** Offer "Draw on it" after an area is chosen. Default `true`. */
  allowDraw?: boolean;
  /** Start of the file's name: `screenshot-20261218-153045.png`. Default `"screenshot"`. */
  fileNamePrefix?: string;
  /** How the frame is taken from the shared screen. The defaults suit a person; tests set them to zero. */
  frame?: FrameOptions;
}

export interface DrawActionOptions extends FeedbackImageToolOptions {
  /** Default `"draw"`. */
  id?: string;
  /** Put before the extension of the edited picture's name, `"-edited"` by default. */
  editedSuffix?: string;
}

type EditorModule = typeof import("@ayasofyazilim-clomerce/ui/custom/image-markup-editor");
type SnipModule = typeof import("@ayasofyazilim-clomerce/ui/custom/screen-snip");
type MountOverlay = typeof import("@ayasofyazilim-clomerce/ui/lib/mount-overlay").mountOverlay;

/** Shows the editor over `image`; resolves the file `makeFile` makes of the result, or `null` if it was cancelled. */
function editToFile(
  { ImageMarkupEditor }: EditorModule,
  mountOverlay: MountOverlay,
  image: CanvasImageSource,
  size: { width: number; height: number },
  options: FeedbackImageToolOptions,
  makeFile: (canvas: HTMLCanvasElement) => Promise<File>
): Promise<File | null> {
  return mountOverlay<File | null>((done) => (
    <ImageMarkupEditor
      source={{ image, width: size.width, height: size.height }}
      // The file is made while the editor shows "Saving…": a picture that cannot fit the limit is reported in the
      // editor, with the drawing kept, instead of being lost after it closed.
      onSave={async (canvas) => {
        try {
          done(await makeFile(canvas));
        } finally {
          releaseCanvas(canvas);
        }
      }}
      onCancel={() => done(null)}
      labels={options.editorLabels}
      tools={options.tools}
      colors={options.colors}
      breakpoint={options.breakpoint}
    />
  ));
}

/**
 * A toolbar button for the feedback launcher's `attachmentTools` that takes a picture of the screen: the person picks a
 * tab, a window or the screen in the browser's own picker, drags over the part to keep, and uses it as it is or draws
 * on it. The result is a PNG file, made smaller only when the limit needs it.
 *
 * Show it only where `useScreenCaptureSupported()` is true.
 */
export function createSnipTool(
  options: SnipToolOptions = {}
): FeedbackAttachmentTool {
  const {
    id = "snip",
    label = "Snip",
    icon = <ScissorsIcon aria-hidden />,
    types = DEFAULT_IMAGE_TYPES,
    maxBytes = DEFAULT_MAX_IMAGE_BYTES,
    allowDraw = true,
    fileNamePrefix = "screenshot",
    maxWorkingSize = DEFAULT_WORKING_SIZE,
  } = options;
  return {
    id,
    label,
    icon,
    async run(context) {
      // The browser lets a person share a screen only in answer to a click, and only before the first `await`. So the
      // panel goes away and the picker opens first, and the overlays load while the person is choosing.
      context.hidePanel();
      const streamPromise = openScreenStream();
      const modules = Promise.all([
        import("@ayasofyazilim-clomerce/ui/custom/screen-snip"),
        allowDraw
          ? import("@ayasofyazilim-clomerce/ui/custom/image-markup-editor")
          : null,
        import("@ayasofyazilim-clomerce/ui/lib/mount-overlay"),
      ]);
      // If the picker is cancelled the modules are never awaited; a failed load must not be reported as unhandled.
      modules.catch(() => undefined);

      const stream = await streamPromise;
      if (!stream) return null;
      const frame = await frameFromStream(stream, options.frame);
      let result: ScreenSnipResult | null;
      let loaded: [SnipModule, EditorModule | null, { mountOverlay: MountOverlay }];
      try {
        loaded = await modules;
        const [snip, , { mountOverlay }] = loaded;
        result = await mountOverlay<ScreenSnipResult | null>((done) => (
          <snip.ScreenSnip
            frame={frame}
            allowDraw={allowDraw}
            labels={options.snipLabels}
            onDone={done}
          />
        ));
      } finally {
        // The whole screen is the biggest picture there is; only the chosen part is kept. mountOverlay settles after the
        // overlay is gone, so nothing is still drawing from the frame, and a modules failure frees it too.
        releaseCanvas(frame);
      }
      if (!result) return null;

      const toFile = async (canvas: HTMLCanvasElement) => {
        const blob = await encodeImage(canvas, {
          type: "image/png",
          types,
          maxBytes,
        });
        return blobToFile(blob, snipFileName(new Date(), blob.type, fileNamePrefix));
      };

      const [, editor, { mountOverlay }] = loaded;
      const chosen = result.canvas;
      try {
        if (result.action === "draw" && editor) {
          // A crop of several screens would be bigger than a canvas may be in the editor: it is made smaller first.
          const working = shrinkCanvas(chosen, maxWorkingSize);
          try {
            // Cancelling the editor adds nothing: the person asked to draw on it, not to keep it as it is.
            return await editToFile(
              editor,
              mountOverlay,
              working,
              { width: working.width, height: working.height },
              options,
              toFile
            );
          } finally {
            if (working !== chosen) releaseCanvas(working);
          }
        }
        return await toFile(chosen);
      } finally {
        releaseCanvas(chosen);
      }
    },
  };
}

/**
 * A button on each thumbnail, for the feedback launcher's `attachmentActions`, that opens the picture in the drawing
 * editor. The result takes the place of the original, in the same type where the app accepts it, with `-edited` added
 * to its name.
 */
export function createDrawAction(
  options: DrawActionOptions = {}
): FeedbackAttachmentAction {
  const {
    id = "draw",
    label = "Draw",
    icon = <PencilIcon aria-hidden />,
    types = DEFAULT_IMAGE_TYPES,
    maxBytes = DEFAULT_MAX_IMAGE_BYTES,
    editedSuffix = "-edited",
    maxWorkingSize = DEFAULT_WORKING_SIZE,
  } = options;
  return {
    id,
    label,
    icon,
    async run(file, context) {
      // The narrow panel is a modal sheet: two dialogs would fight over the focus, so the panel goes away first.
      context.hidePanel();
      const modules = Promise.all([
        import("@ayasofyazilim-clomerce/ui/custom/image-markup-editor"),
        import("@ayasofyazilim-clomerce/ui/lib/mount-overlay"),
      ]);
      modules.catch(() => undefined);
      const loaded = await loadImage(file, maxWorkingSize);
      try {
        const [editor, { mountOverlay }] = await modules;
        return await editToFile(
          editor,
          mountOverlay,
          loaded.image,
          { width: loaded.width, height: loaded.height },
          options,
          async (canvas) => {
            const blob = await encodeImage(canvas, {
              type: file.type,
              types,
              maxBytes,
            });
            return blobToFile(
              blob,
              editedFileName(file.name, blob.type, editedSuffix)
            );
          }
        );
      } finally {
        loaded.close();
      }
    },
  };
}
