"use client";

import {
  ArrowUpIcon,
  CheckCircle2Icon,
  ChevronDownIcon,
  FileIcon,
  FileTextIcon,
  ImagePlusIcon,
  Loader2Icon,
  MapPinIcon,
  MessageCircleIcon,
  MoreHorizontalIcon,
  PaperclipIcon,
  XIcon,
} from "lucide-react";
import * as React from "react";
import { createPortal } from "react-dom";
import { useDropzone } from "react-dropzone";
import { Button } from "@ayasofyazilim-clomerce/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@ayasofyazilim-clomerce/ui/components/dropdown-menu";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@ayasofyazilim-clomerce/ui/components/popover";
import {
  Sheet,
  SheetTitle,
  SheetTrigger,
} from "@ayasofyazilim-clomerce/ui/components/sheet";
import { Textarea } from "@ayasofyazilim-clomerce/ui/components/textarea";
import {
  ResponsiveSheetContent,
  useResponsiveSheetSide,
} from "@ayasofyazilim-clomerce/ui/custom/responsive-sheet";
import { useControllableState } from "@ayasofyazilim-clomerce/ui/hooks/use-controllable-state";
import { useTopModalLayer } from "@ayasofyazilim-clomerce/ui/hooks/use-top-modal-layer";
import { isHiddenElement } from "@ayasofyazilim-clomerce/ui/lib/accessible-name";
import {
  DETAIL_SEPARATOR,
  detailsLength,
} from "@ayasofyazilim-clomerce/ui/lib/feedback-compose";
import {
  claimEscape,
  FOCUS_EVENTS,
  type ShieldedEvent,
  shieldFromModalLayer,
  shieldPortaledContent,
} from "@ayasofyazilim-clomerce/ui/lib/modal-layer";
import { cn, formatBytes } from "@ayasofyazilim-clomerce/ui/lib/utils";
import {
  matchesAcceptedFile,
  validateAttachments,
  type AttachmentRejection,
  type AttachmentRules,
} from "@ayasofyazilim-clomerce/ui/lib/validate-attachments";

/** What the person typed and chose. */
export interface FeedbackDraft {
  /**
   * Made from the text: its first line, cut at `titleMaxLength` (on a word, with "…", when it is longer). The panel has
   * no title field. Never empty.
   */
  title: string;
  /** Everything typed, trimmed, first line included. Never empty. */
  text: string;
  /** The `value` of the chosen visibility option; `""` when no options were passed. */
  visibility: string;
  /**
   * What tools added besides files, in the order they sit under the text box. `[]` when none. Send
   * `composeFeedbackText(draft)` (from `lib/feedback-compose`) and not `text` alone, or the details are left out.
   */
  details: FeedbackDetail[];
}

/** Something a tool adds to the item besides files: a block of text the person can read, edit and remove. */
export interface FeedbackDetail {
  /** Unique within the draft; a tool uses ids of its own. */
  id: string;
  /** What it is, for the chip under the text box: "3 notes on the page". */
  label: string;
  /** The text that is added below the person's words. It counts toward `textMaxLength`. */
  text: string;
  /** The same thing as data. The launcher keeps it and hands it to `onSubmit`; it never reads it. */
  data?: unknown;
}

/** What a tool may resolve besides a file or files. */
export interface FeedbackToolResult {
  /** New files, checked like any picked file. */
  files?: File[];
  /**
   * The tool's details now. They **replace all the details this tool added before** (matched by `id`: the same id is
   * replaced in place); `[]` removes them. Leave it out to keep what the tool added before.
   */
  details?: FeedbackDetail[];
}

/**
 * Why an image or a file did not upload. `"failed"` may go through another time (the network, a server error), so
 * Retry offers it again. `"refused"` was turned away and would be again (a 403 from a firewall, a type the server does
 * not take), so it is shown as refused and never retried.
 */
export type FeedbackFailureReason = "failed" | "refused";

/** An image or a file that did not upload, with the reason. */
export interface FeedbackFailedUpload {
  /** The same `File` object the launcher gave. */
  file: File;
  reason: FeedbackFailureReason;
}

/** What `onSubmit` and `onRetry` answer. Anything missing means "all went through". */
export interface FeedbackSubmitResult {
  /**
   * Whatever the app needs to add images and files to the item it just saved (an id, usually). The launcher keeps it
   * and gives it back to `onRetry`; it never reads it.
   */
  ref?: unknown;
  /**
   * The images and the files that did not upload, in one list. Pass back the same `File` objects you were given: the
   * launcher tells a file from an image by the object, and takes anything it does not recognise for an image. A plain
   * `File` is `"failed"`; give `{ file, reason: "refused" }` for one that trying again cannot help.
   */
  failed?: (File | FeedbackFailedUpload)[];
}

export interface FeedbackVisibilityOption {
  value: string;
  label: string;
  /** A second, muted line under the label, in the menu. */
  description?: string;
  /** Shown before the label on the chip and in the menu, such as a lock. */
  icon?: React.ReactNode;
}

/** A button above the empty text box that starts the text for the person. */
export interface FeedbackSuggestion {
  /** The button's text. */
  label: string;
  /** Put in the text box when the button is pressed, which then has focus with the cursor after it. */
  text: string;
}

/** What a tool or an action is handed when it runs. */
export interface FeedbackAttachmentContext {
  /** The images in the strip now (not the files added with "Attach a file"). */
  files: File[];
  /**
   * Takes the button and the panel off the screen, so a screen capture does not show them. The draft is kept. The
   * launcher brings them back when the tool or action finishes, even if it never calls `showPanel`.
   */
  hidePanel: () => void;
  /** Brings the button and the panel back. */
  showPanel: () => void;
  /** How many more images the strip takes (`maxImages` less the images in it); `0` when it is full. */
  filesLeft: number;
  /** The details in the draft now, so a tool can show and edit what it added before. */
  details: FeedbackDetail[];
  /**
   * How many characters are left for this tool's details: `textMaxLength`, less the person's text and less the details
   * of the other tools (this tool's own are counted as free, since its result replaces them).
   */
  textBudget: number;
}

/** A toolbar button that makes new files, such as a screen capture. */
export interface FeedbackAttachmentTool {
  /** Unique among the tools. */
  id: string;
  label: string;
  icon?: React.ReactNode;
  /**
   * Whether the button is off while the strip holds `maxImages`. Default `true`: a tool that makes files has nothing to
   * add then. Set `false` for a tool that works without room (it makes text, or files only when asked); it reads
   * `context.filesLeft` to know whether it may make one.
   */
  needsFileRoom?: boolean;
  /**
   * Resolve `null` when the person cancels. Files go through the same checks as a picked file; details are checked
   * against `textMaxLength` and refused, with a notice, when they do not fit.
   */
  run: (
    context: FeedbackAttachmentContext
  ) => Promise<File | File[] | FeedbackToolResult | null>;
}

/** A button on each thumbnail that edits a file already in the strip, such as drawing on it. */
export interface FeedbackAttachmentAction {
  /** Unique among the actions. */
  id: string;
  label: string;
  icon?: React.ReactNode;
  /**
   * Resolve the edited file, which takes the place of the original, or `null` to leave it. The edit does not count
   * toward `maxImages`, but it must still pass the type and size checks; if it fails them, the original stays.
   */
  run: (
    file: File,
    context: FeedbackAttachmentContext
  ) => Promise<File | null>;
}

/**
 * Every text of the launcher. `{0}` and `{1}` in a text are replaced with the values named in its comment.
 */
export interface FeedbackLauncherLabels {
  /** The round button's name. */
  open: string;
  /** The panel's heading. */
  title: string;
  close: string;
  /** The text box's name, for screen readers: it has no visible label. */
  textField: string;
  /** Shown in the empty text box. */
  textPlaceholder: string;
  /** The name of the group of suggestion buttons. */
  suggestions: string;
  /** The built-in tool that picks images (an icon button, so this is its name and tooltip). */
  addImage: string;
  /** The toolbar's "more" menu, when tools do not fit. */
  moreTools: string;
  /** The name of the attachment toolbar. */
  attachments: string;
  /** `{0}` images in the strip, `{1}` the most allowed. */
  imageCount: string;
  /** A thumbnail's remove button; `{0}` is the file name. */
  removeImage: string;
  /** A thumbnail's action button; `{0}` is the action's label, `{1}` the file name. */
  actionOnFile: string;
  /** The visibility chip's name and the menu's heading. Read before the chosen option. */
  visibility: string;
  /** Read before the page chip, for screen readers, with its punctuation: "Page:". */
  page: string;
  /** The page chip's tooltip, and read after it: said to show the page goes along without being asked. */
  pageAuto: string;
  /** Shown while files are dragged over the panel. */
  dropHint: string;
  /** The line under the text box that tells how to send from the keyboard. Left out when empty. */
  sendHint: string;
  /** The round send button's name. */
  send: string;
  sending: string;
  sentTitle: string;
  /** `{0}` is the title the person gave. */
  sentDescription: string;
  sendAnother: string;
  /** The item was saved and some images did not upload. */
  partlyFailed: string;
  retry: string;
  retrying: string;
  done: string;
  /** Nothing was saved. Shown when `onSubmit` rejects without a message of its own. */
  sendFailed: string;
  /** Shown when `onRetry` rejects without a message of its own, or images still fail. */
  retryFailed: string;
  /** A tool or an action failed; `{0}` is its label. */
  toolFailed: string;
  /** The name of the list of details a tool added under the text box. */
  detailsGroup: string;
  /** The buttons on a detail's chip. */
  detailView: string;
  detailEdit: string;
  detailRemove: string;
  /** A detail's button for screen readers; `{0}` is the button's text, `{1}` the detail's label. */
  detailAction: string;
  /** `{0}` characters used of `{1}`, shown while there are details. */
  characterCount: string;
  /** Shown while the text and the details are over the limit; `{0}` is how many characters too many. */
  overLimit: string;
  /** A tool's details did not fit; `{0}` is the tool's label. */
  detailsTooLong: string;
  /** `{0}` is the file name. */
  rejectedType: string;
  /** `{0}` is the file name, `{1}` the largest size allowed. */
  rejectedSize: string;
  /** `{0}` is the most images allowed. */
  tooManyImages: string;
  /** The "Attach a file" button's name and tooltip. Used only when the app passes `acceptedFileTypes`. */
  attachFile: string;
  /** The name of the list of attached files. */
  filesList: string;
  /** `{0}` files attached, `{1}` the most allowed. */
  fileCount: string;
  /** An attached file's remove button; `{0}` is the file name. */
  removeFile: string;
  /** `{0}` is the file name, `{1}` the accepted types, such as ".pdf, .md, .txt". */
  rejectedFileType: string;
  /** `{0}` is the file name, `{1}` the largest size allowed for a file. */
  rejectedFileSize: string;
  /** `{0}` is the most files allowed. */
  tooManyFiles: string;
  /** Shown while files are dragged over the panel, when files can be attached. Replaces `dropHint` then. */
  dropHintFiles: string;
  /**
   * The item was saved and some images or files did not upload. Replaces `partlyFailed` when a file is among them,
   * failed or refused.
   */
  partlyFailedFiles: string;
  /** Shown when `onRetry` rejects without a message of its own, or things still fail, and a file is among them. */
  retryFailedFiles: string;
  /**
   * Above the images and files that were refused (`reason: "refused"`), which Retry does not offer again. It describes
   * the heading, so it is read on arrival, and, followed by `attachments` or `filesList`, names their two lists.
   */
  refused: string;
  /** Unit names from bytes upwards, for the size in `rejectedSize` and `rejectedFileSize`. */
  sizeUnits: readonly string[];
}

export const DEFAULT_FEEDBACK_LAUNCHER_LABELS: FeedbackLauncherLabels = {
  open: "Send feedback",
  title: "Send feedback",
  close: "Close",
  textField: "What happened?",
  textPlaceholder: "What happened, and what did you expect?",
  suggestions: "Ways to start",
  addImage: "Add image",
  moreTools: "More attachment tools",
  attachments: "Attachments",
  imageCount: "{0}/{1} images",
  removeImage: "Remove {0}",
  actionOnFile: "{0}: {1}",
  visibility: "Who can see this?",
  page: "Page:",
  pageAuto: "Sent with your feedback",
  dropHint: "Drop images to attach them",
  sendHint: "Ctrl+Enter to send",
  send: "Send",
  sending: "Sending…",
  sentTitle: "Thank you, we got it",
  sentDescription: "Sent: {0}",
  sendAnother: "Send another",
  partlyFailed: "Your feedback was saved, but some images could not be uploaded.",
  retry: "Retry",
  retrying: "Retrying…",
  done: "Done",
  sendFailed: "Your feedback could not be sent. Try again.",
  retryFailed: "The images could not be uploaded. Try again.",
  toolFailed: "{0} did not work. Try again.",
  detailsGroup: "Added to your feedback",
  detailView: "View",
  detailEdit: "Edit",
  detailRemove: "Remove",
  detailAction: "{0}: {1}",
  characterCount: "{0}/{1}",
  overLimit: "{0} characters too many. Shorten your text or remove something.",
  detailsTooLong:
    "What {0} added does not fit in the message. Shorten your text or remove something.",
  rejectedType: "{0} is not an image type that can be sent.",
  rejectedSize: "{0} is larger than {1}.",
  tooManyImages: "You can add at most {0} images.",
  attachFile: "Attach a file",
  filesList: "Attached files",
  fileCount: "{0}/{1} files",
  removeFile: "Remove {0}",
  rejectedFileType: "{0} is not a file type that can be sent. Allowed: {1}.",
  rejectedFileSize: "{0} is larger than {1}.",
  tooManyFiles: "You can add at most {0} files.",
  dropHintFiles: "Drop images or files to attach them",
  partlyFailedFiles:
    "Your feedback was saved, but some images or files could not be uploaded.",
  retryFailedFiles: "The images or files could not be uploaded. Try again.",
  refused: "Refused, so trying again will not help.",
  sizeUnits: ["Bytes", "KB", "MB", "GB", "TB"],
};

/**
 * Where the button sits. A corner is `fixed` to the screen, like a chat window's button; `"inline"` leaves the button
 * where you render the launcher, so it can live in a header, a toolbar or a menu.
 */
export type FeedbackLauncherPlacement =
  | "bottom-right"
  | "bottom-left"
  | "top-right"
  | "top-left"
  | "inline";

export interface FeedbackLauncherProps {
  /**
   * Called once with what was typed, the images and the files. Resolve when the item is saved. Resolve with `failed`
   * images or files when the item saved but some of them did not upload, as `{ file, reason: "refused" }` for one that
   * trying again cannot help; reject when nothing saved (the draft is kept and the person can send again). A
   * rejection's `message` is shown to the person when it is an `Error` with one; word it for them. `files` is the list
   * from "Attach a file", and `[]` when there are none or the app passed no `acceptedFileTypes`.
   */
  onSubmit: (
    draft: FeedbackDraft,
    images: File[],
    files: File[]
  ) => Promise<FeedbackSubmitResult | void>;
  /**
   * Uploads the images and files that failed to the item `onSubmit` saved, with the `ref` it resolved; the refused ones
   * are not given again. Retry never calls `onSubmit` again, so the item is never saved twice. Without it, or when all
   * that is left was refused, the Retry button is not shown.
   */
  onRetry?: (
    ref: unknown,
    images: File[],
    files: File[]
  ) => Promise<FeedbackSubmitResult | void>;
  /** Replaces any of the English texts. */
  labels?: Partial<FeedbackLauncherLabels>;
  /** Where the person is, already written (a path, a page name), shown as a small chip. Left out when absent. */
  context?: React.ReactNode;
  /** Who can see the feedback, chosen from a menu on a chip. Fewer than two options and the chip is not shown. */
  visibilityOptions?: FeedbackVisibilityOption[];
  /** The `value` chosen at first and after a reset. Default: the first option. */
  defaultVisibility?: string;
  /** Buttons that start the text, shown only while the text box is empty. None by default. */
  suggestions?: FeedbackSuggestion[];
  /** Default `5`. */
  maxImages?: number;
  /** Default 10 MiB. */
  maxImageBytes?: number;
  /** MIME types or families an image may have. Default `["image/*"]`. */
  acceptedImageTypes?: string[];
  /**
   * What a file added with "Attach a file" may be: extensions (`".pdf"`, matched against the end of the name) and/or MIME
   * types, as in an `<input accept>`. **The button shows only when this is not empty**, so an app that does not pass it,
   * or does not pass it to a person who may not attach files, gets no button. Pass the backend's own list. Default `[]`.
   */
  acceptedFileTypes?: string[];
  /** The most files that can be attached, counted apart from the images. Default `10`. */
  maxFiles?: number;
  /** The largest a file may be, in bytes. Default 10 MiB. */
  maxFileBytes?: number;
  /** The longest title made from the first line of the text. Default `80`. */
  titleMaxLength?: number;
  /** Default `4000`. */
  textMaxLength?: number;
  /**
   * Content under the "Thank you" text once an item is sent, such as a link to the person's own feedback. It gets
   * `close`, which closes the panel, so a link can close it as the person follows it. Nothing is shown by default.
   */
  renderSentExtra?: (api: { close: () => void }) => React.ReactNode;
  /** Buttons that make new files. The built-in "Add image" is always first. */
  attachmentTools?: FeedbackAttachmentTool[];
  /** Buttons on each thumbnail that edit the file. */
  attachmentActions?: FeedbackAttachmentAction[];
  /**
   * How many toolbar buttons show, "Add image" included; the rest go in a "more" menu. "Attach a file" is not counted:
   * it is a built-in of its own that always shows next to "Add image" when it is on. Counted, not measured, so the
   * toolbar is the same on the server and the client. Default `3`.
   */
  maxVisibleTools?: number;
  /**
   * Where the button sits. Default `"bottom-right"`, or `"inline"` when `trigger` is passed. A corner is fixed to the
   * screen (`z-40`: above page content, below dialogs); `"inline"` renders the button where the launcher is, so it can
   * go in a header or a toolbar. On a narrow screen the panel is a bottom sheet whatever the placement. In a modal layer
   * (`modalLayers`) the button is the last row of the layer, and only the side of the placement (left or right) counts.
   */
  placement?: FeedbackLauncherPlacement;
  /**
   * Your own button, for a header or a menu. The launcher makes it open and close the panel and sets `aria-expanded` on
   * it; give it an accessible name (the launcher does not name it). With it, `icon` and `className` are not used.
   */
  trigger?: React.ReactElement;
  /** The side of the button the panel opens on. Default: away from the screen edge the button is in. */
  panelSide?: "top" | "bottom" | "left" | "right";
  /** How the panel lines up with the button. Default: toward the screen edge the button is in. */
  panelAlign?: "start" | "center" | "end";
  /** The icon in the round button. Default: a speech bubble. Not used with `trigger`. */
  icon?: React.ReactNode;
  /**
   * Merged into the round button's classes, to move it or make room for other floating buttons. Not used with `trigger`,
   * nor inside a modal layer.
   */
  className?: string;
  /** Narrower than this many pixels the panel is a bottom sheet. Default `768`. */
  breakpoint?: number;
  /** Whether a click or focus outside the panel closes it. Default `false`: like a chat window, it stays until closed. */
  closeOnOutsideInteraction?: boolean;
  /**
   * Whether the button and the panel stay usable above a dialog or a drawer that makes the rest of the page inert.
   * Default `false`: the button stays on the page, behind such a layer, and so does the select-on-page tool. With `true`,
   * while such a layer is open, the round button is put inside it (a `trigger` of your own, behind the layer, is not
   * usable, so the round button takes its place) and the panel opens above it. Layers of the library's `Dialog`,
   * `AlertDialog`, `Sheet` and `Drawer`, a native modal `<dialog>` and anything with `aria-modal="true"` count. Nothing
   * changes while no such layer is open. The button is the last row of the layer, not `fixed`, so it covers nothing; a
   * right placement aligns it to the right, a left one to the left, and `className` is not applied. While a tool hides
   * the panel it stays, invisible. See `lib/modal-layer`.
   */
  modalLayers?: boolean;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
}

/** The launcher's own panel is a layer when it is a sheet; it must not take itself for the layer to join. */
const PANEL_SELECTOR = "[data-slot='feedback-launcher-panel']";
/**
 * What holds the panel (the popover's content, or the sheet) is the panel too for a key: Radix makes it focusable
 * (`tabindex="-1"`), so a press on a blank part of the panel, or the sheet's own close button, leaves focus there, outside
 * the panel's own wrapper.
 */
const PANEL_HOST_PROPS = { "data-feedback-launcher-host": "" } as const;
const PANEL_HOST_SELECTOR = "[data-feedback-launcher-host]";
function isOwnPanel(layer: HTMLElement): boolean {
  return layer.querySelector(PANEL_SELECTOR) !== null || layer.closest(PANEL_SELECTOR) !== null;
}

/**
 * Shields the node it is put on from the open modal layer while `active` (see `shieldFromModalLayer`); gives the ref to put
 * on the node. The shield takes hold when the node is attached, before an effect of what is in it runs: a popover takes
 * focus on mount, and a layer of another copy of Radix would pull that focus back if it were not shielded yet.
 */
function useLayerShield(
  active: boolean,
  host: Element | null,
  events?: readonly ShieldedEvent[]
) {
  return React.useCallback(
    (node: HTMLElement | null) =>
      active && node && host ? shieldFromModalLayer(node, { host, events }) : undefined,
    [active, host, events]
  );
}

/**
 * A menu opened from the panel is put on `body`, so it is not inside the panel, but the trigger it belongs to is. Where
 * the layer and the menu come from different copies of Radix, the layer does not know the menu is above it, so a press or
 * focus on the menu has to be kept from it as for the panel (see `shieldPortaledContent`).
 */
function isPanelMenu(target: Node): boolean {
  const element = target instanceof Element ? target : target.parentElement;
  const menu = element?.closest("[role='menu']");
  const triggerId = menu?.getAttribute("aria-labelledby");
  const trigger = triggerId ? (element?.ownerDocument.getElementById(triggerId) ?? null) : null;
  return trigger?.closest(PANEL_SELECTOR) != null;
}

/** Whether `target` is in the panel or in a menu opened from it: a key pressed there is meant for the panel. */
function isInPanel(target: EventTarget | null): boolean {
  if (!(target instanceof Node)) return false;
  const element = target instanceof Element ? target : target.parentElement;
  return isPanelMenu(target) || element?.closest(`${PANEL_SELECTOR}, ${PANEL_HOST_SELECTOR}`) != null;
}

/** What the panel's menus are shielded from: not presses (see the effect that uses it). */
const MENU_EVENTS: readonly ShieldedEvent[] = ["focusin", "focusout", "wheel", "touchmove"];
/** The event that Radix's layers dispatch on the target of a press outside them, and close on unless it is prevented. */
const OUTSIDE_PRESS_EVENT = "dismissableLayer.pointerDownOutside";

/** What a page puts on `body` to float above what it is on: a popover, a tooltip, a hover card, a menu, a list of options. */
const PAGE_LAYER_SELECTOR = "[data-radix-popper-content-wrapper], [role='menu'], [role='listbox']";

/**
 * Whether something of the page that floats (see `PAGE_LAYER_SELECTOR`) was put on `body` after the panel and is open.
 * Radix closes the top of its layers with Escape, wherever focus is, so that is what the key is for, not the panel: an
 * autocomplete or a tooltip leaves focus in the layer, and the panel must not close under it. The panel's own menus do not
 * count (they are marked), and neither does one that is not drawn, one that opened before the panel or a modal one: the
 * launcher puts the panel above those.
 */
function pageLayerOpenAfterPanel(doc: Document): boolean {
  let top: Element | null = doc.querySelector(PANEL_HOST_SELECTOR);
  while (top && top.parentElement !== doc.body) top = top.parentElement;
  for (let sibling = top?.nextElementSibling ?? null; sibling; sibling = sibling.nextElementSibling) {
    const found = sibling.matches(PAGE_LAYER_SELECTOR)
      ? [sibling]
      : Array.from(sibling.querySelectorAll(PAGE_LAYER_SELECTOR));
    for (const layer of found) {
      if (layer.closest(PANEL_HOST_SELECTOR) !== null || layer.querySelector(PANEL_HOST_SELECTOR) !== null) continue;
      // Kept in the page while it is closed (`display: none`, `hidden`, `visibility: hidden`): there is nothing to close.
      if (isHiddenElement(layer, { aria: false })) continue;
      const state = (layer.hasAttribute("data-state") ? layer : layer.querySelector("[data-state]"))?.getAttribute("data-state");
      if (state !== "closed") return true;
    }
  }
  return false;
}

/**
 * Whether Escape pressed on `target` is the panel's to take: it comes from the panel, its menus, the layer the panel is
 * above, or from nowhere in particular (`body`). From anything else (a menu or popover of the page, opened above the panel
 * after it, which is put on `body`) it is not: that closes first, as it does without the claim. The same when such a
 * layer is open and focus stayed in the layer or on `body` (see `pageLayerOpenAfterPanel`).
 */
function panelTakesEscape(target: EventTarget | null, layerElement: Element | null): boolean {
  if (!(target instanceof Node)) return true;
  if (isInPanel(target)) return true;
  const doc = target.ownerDocument;
  if (doc !== null && pageLayerOpenAfterPanel(doc)) return false;
  return (
    doc === null ||
    target === doc.body ||
    target === doc.documentElement ||
    (layerElement?.contains(target) ?? false)
  );
}

/**
 * While `active`, Escape pressed where `covers` says calls `close` and nothing else hears it, so no layer under it closes
 * (see `claimEscape`). Without `covers` it takes every Escape.
 */
function useClaimedEscape(
  active: boolean,
  close: () => void,
  covers?: (target: EventTarget | null) => boolean
) {
  const closeRef = React.useRef(close);
  const coversRef = React.useRef(covers);
  React.useEffect(() => {
    closeRef.current = close;
    coversRef.current = covers;
  });
  React.useEffect(() => {
    if (!active) return undefined;
    return claimEscape(() => closeRef.current(), {
      covers: (target) => coversRef.current?.(target) ?? true,
    });
  }, [active]);
}

/**
 * The `z-index` for what the panel opens above itself while it is above a modal layer (its menus: they are put on `body`
 * and would sit under the panel), `null` otherwise. The menus also take Escape then (see `claimEscape`).
 */
const InModalLayer = React.createContext<{
  zIndex: number;
  /** Tells the launcher that one of the panel's menus is open (or not). */
  setMenuOpen: (open: boolean) => void;
} | null>(null);

type Status =
  | { kind: "editing"; error?: string }
  | { kind: "sending" }
  | { kind: "sent"; title: string }
  | {
      kind: "partial";
      title: string;
      ref: unknown;
      /** The images that did not upload, which Retry offers again. */
      failed: File[];
      /** The files that did not upload, which Retry offers again. */
      failedFiles: File[];
      /** The images that were refused: shown, never retried. */
      refused: File[];
      /** The files that were refused: shown, never retried. */
      refusedFiles: File[];
      retrying: boolean;
      error?: string;
    };

const DEFAULT_MAX_BYTES = 10 * 1024 * 1024;
const DEFAULT_MAX_FILES = 10;
const NO_FILE_TYPES: string[] = [];
const PLACEMENT_CLASSES: Record<
  Exclude<FeedbackLauncherPlacement, "inline">,
  string
> = {
  "bottom-right":
    "right-4 bottom-[max(1rem,env(safe-area-inset-bottom))]",
  "bottom-left": "left-4 bottom-[max(1rem,env(safe-area-inset-bottom))]",
  "top-right": "top-4 right-4",
  "top-left": "top-4 left-4",
};
const DEFAULT_ACCEPT = ["image/*"];
const EDITING: Status = { kind: "editing" };

/** Replaces `{0}`, `{1}` … in a template. A function replacer, so `$` in a value is not special. */
function fill(template: string, ...values: (string | number)[]): string {
  return template.replace(/\{(\d+)\}/g, (match, index) =>
    Number(index) < values.length ? String(values[Number(index)]) : match
  );
}

function errorMessage(error: unknown): string | undefined {
  return error instanceof Error && error.message ? error.message : undefined;
}

/**
 * The first line of the text with its spaces collapsed. When it is longer than `max` it is cut on a word (or, when the
 * first word alone is that long, at the limit) and ends with "…", so the result is never longer than `max`.
 */
function titleFromText(text: string, max: number): string {
  const line =
    text
      .split(/\r?\n/)
      .map((part) => part.trim())
      .find(Boolean) ?? "";
  const chars = Array.from(line.replace(/\s+/g, " "));
  if (chars.length <= max) return chars.join("");
  const cut = chars.slice(0, Math.max(1, max - 1)).join("");
  const space = cut.lastIndexOf(" ");
  const base = space > cut.length / 2 ? cut.slice(0, space) : cut;
  return `${base.trimEnd()}…`;
}

/** A detail with the tool that made it, so Edit knows which tool to run again. */
interface HeldDetail {
  toolId: string;
  detail: FeedbackDetail;
}

function looksLikeFile(value: File | FeedbackToolResult): value is File {
  const candidate = value as Partial<File>;
  return (
    typeof candidate.name === "string" &&
    typeof candidate.size === "number" &&
    typeof candidate.type === "string"
  );
}

/** What a tool resolved, as the files and the details it carries. */
function toolOutput(
  result: File | File[] | FeedbackToolResult | null
): { files: File[]; details?: FeedbackDetail[] } {
  if (!result) return { files: [] };
  if (Array.isArray(result)) return { files: result };
  const { files, details } = result as FeedbackToolResult;
  // A result that carries `files` or `details` is a result, whatever else is on it. Anything else is a file when it
  // has the shape of one: told by its shape, not its class, since a File made in another window is not an instance of
  // this one.
  if (files === undefined && details === undefined && looksLikeFile(result)) {
    return { files: [result] };
  }
  return { files: files ?? [], details };
}

/** `{ file, reason }` and not a `File`: a `File` has no `file`. */
function isFailedUpload(
  entry: File | FeedbackFailedUpload
): entry is FeedbackFailedUpload {
  const { file } = entry as Partial<FeedbackFailedUpload>;
  return typeof file === "object" && file !== null;
}

/**
 * What the app said failed, told apart: a file is one of the files that were sent, anything else is an image (which is
 * what an app that knows nothing of files returns). A plain `File`, or any reason but `"refused"`, is `"failed"`; a
 * `File` listed as refused anywhere is refused.
 */
function splitFailed(
  failed: readonly (File | FeedbackFailedUpload)[],
  sentFiles: readonly File[]
): { images: File[]; files: File[]; refused: File[]; refusedFiles: File[] } {
  const reasons = new Map<File, FeedbackFailureReason>();
  for (const entry of failed) {
    const file = isFailedUpload(entry) ? entry.file : entry;
    const refused = isFailedUpload(entry) && entry.reason === "refused";
    if (refused || !reasons.has(file)) {
      reasons.set(file, refused ? "refused" : "failed");
    }
  }
  const known = new Set(sentFiles);
  const pick = (reason: FeedbackFailureReason, isFile: boolean) =>
    Array.from(reasons)
      .filter(([file, why]) => why === reason && known.has(file) === isFile)
      .map(([file]) => file);
  return {
    images: pick("failed", false),
    files: pick("failed", true),
    refused: pick("refused", false),
    refusedFiles: pick("refused", true),
  };
}

/** `a` and then what `b` adds, each `File` once. */
function union(a: readonly File[], b: readonly File[]): File[] {
  return Array.from(new Set([...a, ...b]));
}

let fileKeySeed = 0;
const fileKeys = new WeakMap<File, number>();
/** A key that stays with a file while it moves around the strip. */
function fileKey(file: File): number {
  let key = fileKeys.get(file);
  if (key === undefined) {
    key = ++fileKeySeed;
    fileKeys.set(file, key);
  }
  return key;
}

/** An object URL for a thumbnail, revoked when the file changes or the thumbnail goes. */
function useObjectUrl(file: File): string | undefined {
  const [url, setUrl] = React.useState<string>();
  React.useEffect(() => {
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return url;
}

export function FeedbackLauncher({
  onSubmit,
  onRetry,
  labels: labelsProp,
  context,
  visibilityOptions,
  defaultVisibility,
  suggestions,
  maxImages = 5,
  maxImageBytes = DEFAULT_MAX_BYTES,
  acceptedImageTypes = DEFAULT_ACCEPT,
  acceptedFileTypes = NO_FILE_TYPES,
  maxFiles = DEFAULT_MAX_FILES,
  maxFileBytes = DEFAULT_MAX_BYTES,
  titleMaxLength = 80,
  textMaxLength = 4000,
  renderSentExtra,
  attachmentTools,
  attachmentActions,
  maxVisibleTools = 3,
  placement: placementProp,
  trigger: customTrigger,
  panelSide,
  panelAlign,
  icon,
  className,
  breakpoint,
  closeOnOutsideInteraction = false,
  modalLayers = false,
  open: openProp,
  defaultOpen = false,
  onOpenChange,
}: FeedbackLauncherProps) {
  const labels = React.useMemo(
    () => ({ ...DEFAULT_FEEDBACK_LAUNCHER_LABELS, ...labelsProp }),
    [labelsProp]
  );
  const initialVisibility = defaultVisibility ?? visibilityOptions?.[0]?.value ?? "";
  const narrow = useResponsiveSheetSide({ breakpoint }) === "bottom";
  const headingId = React.useId();
  // The dialog or drawer the person is in, if any: it makes the page behind it inert, the button included.
  const layer = useTopModalLayer(modalLayers, isOwnPanel);
  const layered = layer !== null;
  const body = typeof document === "undefined" ? null : document.body;
  // A popover (and the sheet, on a narrow screen) is put on `body`, a button put inside the layer is rendered into it:
  // React listens there for each. The sheet is a layer of its own, and another copy of Radix than its own keeps the layer
  // under it pulling focus back from it, so it is shielded as the popover is.
  const anchorRef = useLayerShield(layered, layer?.element ?? null);
  const panelRef = useLayerShield(layered, body);
  // The sheet is a modal layer of its own: only its focus is kept from the layer under it (see `ShieldOptions.events`).
  const sheetRef = useLayerShield(layered, body, FOCUS_EVENTS);
  const [panelMenuOpen, setPanelMenuOpen] = React.useState(false);
  const modalLayerContext = React.useMemo(
    () => (layer ? { zIndex: layer.zIndex + 2, setMenuOpen: setPanelMenuOpen } : null),
    [layer]
  );

  // All of the draft lives here, above the popover or the sheet, which unmount their content when closed.
  const [open = false, setOpen] = useControllableState<boolean>({
    prop: openProp,
    defaultProp: defaultOpen,
    onChange: onOpenChange,
  });
  const [panelHidden, setPanelHidden] = React.useState(false);
  // The panel and its menus are put above a layer that may not know about them (another copy of Radix keeps its own list
  // of layers): they keep the layer from taking a press, focus or Escape meant for them as its own.
  React.useEffect(() => {
    if (!layered || !body) return undefined;
    const release = shieldPortaledContent(isPanelMenu, body, MENU_EVENTS);
    // A press in a menu is not stopped (the menu's own layer clears its mark that the press was inside it on the document:
    // a stopped press leaves the mark set, and the next press outside the menu would be taken for one inside it). What keeps
    // the layer under it, of another copy of Radix, from closing is refusing the dismissal that its copy asks for.
    const doc = body.ownerDocument;
    const refuse = (event: Event) => {
      if (event.target instanceof Node && isPanelMenu(event.target)) event.preventDefault();
    };
    doc.addEventListener(OUTSIDE_PRESS_EVENT, refuse, true);
    return () => {
      release();
      doc.removeEventListener(OUTSIDE_PRESS_EVENT, refuse, true);
    };
  }, [layered, body]);
  useClaimedEscape(layered && open && !panelHidden, () => changeOpen(false), (target) =>
    panelTakesEscape(target, layer?.element ?? null)
  );
  const [text, setText] = React.useState("");
  const [visibility, setVisibility] = React.useState(initialVisibility);
  // `files` is the images in the strip. `attached` is what "Attach a file" added: its own list, with its own limit.
  const [files, setFilesState] = React.useState<File[]>([]);
  const [attached, setAttachedState] = React.useState<File[]>([]);
  const [details, setDetailsState] = React.useState<HeldDetail[]>([]);
  const [status, setStatus] = React.useState<Status>(EDITING);
  const [notices, setNotices] = React.useState<string[]>([]);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  // Tools resolve later; they read the strip as it is then, not as it was when they started.
  const filesRef = React.useRef<File[]>([]);
  const attachedRef = React.useRef<File[]>([]);
  const detailsRef = React.useRef<HeldDetail[]>([]);
  const textLengthRef = React.useRef(0);
  // What is sent is the trimmed text, so that is what is counted.
  textLengthRef.current = text.trim().length;
  const busyRef = React.useRef(false);
  const sendingRef = React.useRef(false);

  const rules: AttachmentRules = React.useMemo(
    () => ({
      maxFiles: maxImages,
      maxBytes: maxImageBytes,
      accept: acceptedImageTypes,
    }),
    [maxImages, maxImageBytes, acceptedImageTypes]
  );
  // "Attach a file" is on only when the app says which types it takes.
  const filesOn = acceptedFileTypes.length > 0;
  const fileRules: AttachmentRules = React.useMemo(
    () => ({
      maxFiles,
      maxBytes: maxFileBytes,
      accept: acceptedFileTypes,
    }),
    [maxFiles, maxFileBytes, acceptedFileTypes]
  );

  function setFiles(next: File[]) {
    filesRef.current = next;
    setFilesState(next);
  }

  function setAttached(next: File[]) {
    attachedRef.current = next;
    setAttachedState(next);
  }

  function setDetails(next: HeldDetail[]) {
    detailsRef.current = next;
    setDetailsState(next);
  }

  function describe(rejected: AttachmentRejection[]): string[] {
    const messages: string[] = [];
    let tooMany = false;
    for (const { file, reason } of rejected) {
      if (reason === "type") {
        messages.push(fill(labels.rejectedType, file.name));
      } else if (reason === "size") {
        messages.push(
          fill(
            labels.rejectedSize,
            file.name,
            formatBytes(maxImageBytes, { units: labels.sizeUnits })
          )
        );
      } else {
        tooMany = true;
      }
    }
    if (tooMany) messages.push(fill(labels.tooManyImages, maxImages));
    return messages;
  }

  /** Every way a file reaches the strip (picker, drop, paste, tool) comes through here. */
  function addFiles(incoming: File[]) {
    if (incoming.length === 0) return;
    const check = validateAttachments(filesRef.current, incoming, rules);
    if (check.accepted.length > 0) {
      setFiles([...filesRef.current, ...check.accepted]);
    }
    setNotices(describe(check.rejected));
  }

  /** An edited file takes the original's place if it passes the checks; if not, the original stays. */
  function replaceFile(original: File, edited: File) {
    const check = validateAttachments(filesRef.current, [edited], rules, {
      replacing: original,
    });
    if (check.accepted.length > 0) {
      setFiles(
        filesRef.current.map((file) => (file === original ? edited : file))
      );
    }
    setNotices(describe(check.rejected));
  }

  function removeFile(file: File) {
    setFiles(filesRef.current.filter((f) => f !== file));
    setNotices([]);
  }

  function describeFiles(rejected: AttachmentRejection[]): string[] {
    const messages: string[] = [];
    let tooMany = false;
    for (const { file, reason } of rejected) {
      if (reason === "type") {
        messages.push(
          fill(labels.rejectedFileType, file.name, acceptedFileTypes.join(", "))
        );
      } else if (reason === "size") {
        messages.push(
          fill(
            labels.rejectedFileSize,
            file.name,
            formatBytes(maxFileBytes, { units: labels.sizeUnits })
          )
        );
      } else {
        tooMany = true;
      }
    }
    if (tooMany) messages.push(fill(labels.tooManyFiles, maxFiles));
    return messages;
  }

  /**
   * Every way a person gets a file into the draft (the "Add image" and "Attach a file" pickers, a drop, a paste) comes
   * through here. With files off it is the image strip and nothing else, as it always was. With files on, each file goes
   * where its type says: an image to the strip, one of the accepted file types to the file list, and anything else is
   * refused with the reason. The two lists have their own limits, so a full strip never turns a file away, or the other
   * way round.
   */
  function receive(incoming: File[]) {
    if (incoming.length === 0) return;
    if (!filesOn) {
      addFiles(incoming);
      return;
    }
    const pictures: File[] = [];
    const documents: File[] = [];
    const strangers: File[] = [];
    for (const file of incoming) {
      if (matchesAcceptedFile(file, acceptedImageTypes)) pictures.push(file);
      else if (matchesAcceptedFile(file, acceptedFileTypes)) {
        documents.push(file);
      } else strangers.push(file);
    }
    const imageCheck = validateAttachments(filesRef.current, pictures, rules);
    const fileCheck = validateAttachments(
      attachedRef.current,
      documents,
      fileRules
    );
    if (imageCheck.accepted.length > 0) {
      setFiles([...filesRef.current, ...imageCheck.accepted]);
    }
    if (fileCheck.accepted.length > 0) {
      setAttached([...attachedRef.current, ...fileCheck.accepted]);
    }
    // One notice list for both, so one set of messages never wipes out the other.
    setNotices([
      ...describe(imageCheck.rejected),
      ...describeFiles(fileCheck.rejected),
      ...strangers.map((file) =>
        fill(labels.rejectedFileType, file.name, acceptedFileTypes.join(", "))
      ),
    ]);
  }

  function removeAttached(file: File) {
    setAttached(attachedRef.current.filter((f) => f !== file));
    setNotices([]);
  }

  const showPanel = React.useCallback(() => setPanelHidden(false), []);
  const hidePanel = React.useCallback(() => setPanelHidden(true), []);

  function makeContext(ownerId?: string): FeedbackAttachmentContext {
    const others = detailsRef.current
      .filter((held) => held.toolId !== ownerId)
      .map((held) => held.detail);
    return {
      files: [...filesRef.current],
      hidePanel,
      showPanel,
      filesLeft: Math.max(0, maxImages - filesRef.current.length),
      details: detailsRef.current.map((held) => held.detail),
      // One separator is for the detail this tool is about to add; each further detail costs one more.
      textBudget: Math.max(
        0,
        textMaxLength -
          textLengthRef.current -
          detailsLength(others) -
          DETAIL_SEPARATOR.length
      ),
    };
  }

  /** A tool's details replace its earlier ones in place; they are refused whole when they do not fit. */
  function applyDetails(tool: FeedbackAttachmentTool, incoming: FeedbackDetail[]) {
    const current = detailsRef.current;
    // An id belongs to its tool: two tools may both use "summary", and one tool's repeated id keeps the last.
    // A detail with no text has nothing to show or to send: it gets no chip.
    const byId = new Map(
      incoming
        .filter((detail) => detail.text.trim() !== "")
        .map((detail) => [detail.id, detail])
    );
    const had = (id: string) =>
      current.some((held) => held.toolId === tool.id && held.detail.id === id);
    const next: HeldDetail[] = [
      ...current.flatMap((held): HeldDetail[] => {
        if (held.toolId !== tool.id) return [held];
        const replacement = byId.get(held.detail.id);
        return replacement ? [{ toolId: tool.id, detail: replacement }] : [];
      }),
      ...Array.from(byId.values())
        .filter((detail) => !had(detail.id))
        .map((detail) => ({ toolId: tool.id, detail })),
    ];
    const used =
      textLengthRef.current + detailsLength(next.map((held) => held.detail));
    if (used > textMaxLength) {
      setNotices((notices) => [
        ...notices,
        fill(labels.detailsTooLong, tool.label),
      ]);
      return;
    }
    setDetails(next);
  }

  function removeDetail(held: HeldDetail) {
    setDetails(detailsRef.current.filter((other) => other !== held));
    setNotices([]);
  }

  async function runTool(tool: FeedbackAttachmentTool) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusyId(tool.id);
    setNotices([]);
    try {
      const result = await tool.run(makeContext(tool.id));
      const { files: made, details: added } = toolOutput(result);
      if (made.length > 0) addFiles(made);
      if (added) applyDetails(tool, added);
    } catch {
      setNotices([fill(labels.toolFailed, tool.label)]);
    } finally {
      showPanel();
      busyRef.current = false;
      setBusyId(null);
    }
  }

  async function runAction(action: FeedbackAttachmentAction, file: File) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusyId(action.id);
    setNotices([]);
    try {
      const edited = await action.run(file, makeContext());
      if (edited) replaceFile(file, edited);
    } catch {
      setNotices([fill(labels.toolFailed, action.label)]);
    } finally {
      showPanel();
      busyRef.current = false;
      setBusyId(null);
    }
  }

  function resetDraft() {
    setText("");
    setVisibility(initialVisibility);
    setFiles([]);
    setAttached([]);
    setDetails([]);
    setNotices([]);
    setStatus(EDITING);
  }

  function changeOpen(next: boolean) {
    // A finished send starts clean the next time. A saved item with failed images is kept, for Retry, and one with
    // refused images is kept until Done, so the person can still read what was refused.
    if (!next && status.kind === "sent") resetDraft();
    setOpen(next);
  }

  async function submit() {
    if (sendingRef.current || busyRef.current) return;
    const trimmed = text.trim();
    if (!trimmed) return;
    const held = detailsRef.current.map((entry) => entry.detail);
    // The box limits what is typed, not what is pasted, and the details share its limit.
    if (trimmed.length + detailsLength(held) > textMaxLength) return;
    const draft: FeedbackDraft = {
      title: titleFromText(trimmed, titleMaxLength),
      text: trimmed,
      visibility,
      details: held,
    };
    sendingRef.current = true;
    setStatus({ kind: "sending" });
    try {
      const sentFiles = [...attachedRef.current];
      const result = await onSubmit(draft, [...filesRef.current], sentFiles);
      const failed = splitFailed(result?.failed ?? [], sentFiles);
      const notUploaded = [
        failed.images,
        failed.files,
        failed.refused,
        failed.refusedFiles,
      ].some((list) => list.length > 0);
      setStatus(
        notUploaded
          ? {
              kind: "partial",
              title: draft.title,
              ref: result?.ref,
              failed: failed.images,
              failedFiles: failed.files,
              refused: failed.refused,
              refusedFiles: failed.refusedFiles,
              retrying: false,
            }
          : { kind: "sent", title: draft.title }
      );
    } catch (error) {
      setStatus({
        kind: "editing",
        error: errorMessage(error) ?? labels.sendFailed,
      });
    } finally {
      sendingRef.current = false;
    }
  }

  async function retry() {
    if (status.kind !== "partial" || status.retrying || !onRetry) return;
    const current = status;
    // Only what failed is tried again; what was refused would be refused again.
    if (current.failed.length + current.failedFiles.length === 0) return;
    setStatus({ ...current, retrying: true, error: undefined });
    try {
      const result = await onRetry(
        current.ref,
        current.failed,
        current.failedFiles
      );
      const left = splitFailed(result?.failed ?? [], current.failedFiles);
      const refused = union(current.refused, left.refused);
      const refusedFiles = union(current.refusedFiles, left.refusedFiles);
      const stillFailing = left.images.length + left.files.length > 0;
      setStatus(
        stillFailing || refused.length + refusedFiles.length > 0
          ? {
              ...current,
              ref: result?.ref ?? current.ref,
              failed: left.images,
              failedFiles: left.files,
              refused,
              refusedFiles,
              retrying: false,
              // With nothing left to retry there is nothing to try again: the refused text says why.
              error: stillFailing
                ? left.files.length > 0
                  ? labels.retryFailedFiles
                  : labels.retryFailed
                : undefined,
            }
          : { kind: "sent", title: current.title }
      );
    } catch (error) {
      setStatus({
        ...current,
        retrying: false,
        error:
          errorMessage(error) ??
          (current.failedFiles.length > 0
            ? labels.retryFailedFiles
            : labels.retryFailed),
      });
    }
  }

  const chosenPlacement: FeedbackLauncherPlacement =
    placementProp ?? (customTrigger ? "inline" : "bottom-right");
  // The app's own button is behind the layer and cannot be used, so the round button stands in for it in the layer.
  const placement: FeedbackLauncherPlacement =
    layered && chosenPlacement === "inline" ? "bottom-right" : chosenPlacement;
  const floating = placement !== "inline";
  const ownTrigger = customTrigger && !layered ? customTrigger : undefined;

  // In a modal layer the button is not `fixed`: the layer is a transformed box in a dialog and a drawer, and a fixed
  // button there is measured from the box and lands on its footer. It is the last row of the layer instead, so it has
  // a place of its own and cannot cover anything. `ml-auto` / `mr-auto` align it in a grid, a flex column or a block.
  const layerEdge = placement.endsWith("left") ? "mr-auto ml-2" : "ml-auto mr-2";

  const trigger =
    ownTrigger ??
    (layered ? (
      <Button
        type="button"
        size="icon-lg"
        aria-label={labels.open}
        aria-hidden={panelHidden || undefined}
        tabIndex={panelHidden ? -1 : undefined}
        className={cn(
          "mb-2 flex size-10 shrink-0 rounded-full shadow-md",
          layerEdge,
          panelHidden && "invisible"
        )}
      >
        {icon ?? <MessageCircleIcon className="size-5" aria-hidden />}
      </Button>
    ) : floating ? (
      <Button
        type="button"
        size="icon-lg"
        aria-label={labels.open}
        className={cn(
          "fixed z-40 size-12 rounded-full shadow-lg",
          PLACEMENT_CLASSES[placement],
          !customTrigger && className
        )}
      >
        {icon ?? <MessageCircleIcon className="size-5" aria-hidden />}
      </Button>
    ) : (
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={labels.open}
        className={cn("rounded-full", className)}
      >
        {icon ?? <MessageCircleIcon className="size-5" aria-hidden />}
      </Button>
    ));

  // In a modal layer the button is rendered inside it: the layer's focus trap reaches it with Tab, and it is not among
  // what the layer hides from screen readers. The `span` takes no room of its own and holds the shield.
  const inLayer = (button: React.ReactNode) =>
    layer
      ? createPortal(
          <span
            data-slot="feedback-launcher-layer"
            ref={anchorRef}
            className="contents"
          >
            {button}
          </span>,
          layer.element
        )
      : button;

  // A floating button leaves the screen with the panel, so a capture shows neither. An inline one stays where the app
  // put it, so the page around it does not shift. In a layer the button stays too, invisible, so that the layer does
  // not change size.
  if (panelHidden) return layered ? inLayer(trigger) : floating ? null : trigger;

  const side =
    panelSide ??
    (layered
      ? "top"
      : placement === "inline" || placement.startsWith("top")
        ? "bottom"
        : "top");
  const align =
    panelAlign ?? (placement.endsWith("left") ? "start" : "end");

  const panel = (
    <FeedbackPanel
      narrow={narrow}
      headingId={headingId}
      labels={labels}
      context={context}
      visibilityOptions={visibilityOptions}
      suggestions={suggestions ?? []}
      text={text}
      visibility={visibility}
      onTextChange={setText}
      onVisibilityChange={setVisibility}
      textMaxLength={textMaxLength}
      files={files}
      attached={attached}
      details={details}
      maxImages={maxImages}
      accept={acceptedImageTypes}
      fileTypes={acceptedFileTypes}
      maxFiles={maxFiles}
      tools={attachmentTools ?? []}
      actions={attachmentActions ?? []}
      maxVisibleTools={Math.max(1, maxVisibleTools)}
      busyId={busyId}
      notices={notices}
      status={status}
      renderSentExtra={renderSentExtra}
      canRetry={Boolean(onRetry)}
      onAddFiles={receive}
      onRemoveFile={removeFile}
      onRemoveAttached={removeAttached}
      onRunTool={runTool}
      onRunAction={runAction}
      onRemoveDetail={removeDetail}
      onSubmit={submit}
      onRetry={retry}
      onDone={resetDraft}
      onClose={() => changeOpen(false)}
    />
  );

  const outsideProps = closeOnOutsideInteraction
    ? {}
    : { onInteractOutside: (event: Event) => event.preventDefault() };

  // The panel opens above the layer. A layer that was opened after the panel is not below it: it starts afresh (`key`),
  // so that it is put on the page after the layer, as a layer opened from inside the layer would be.
  const above = layer ? { zIndex: layer.zIndex + 1 } : undefined;

  if (narrow) {
    return (
      <Sheet key={layer?.key ?? 0} open={open} onOpenChange={changeOpen}>
        {inLayer(<SheetTrigger asChild>{trigger}</SheetTrigger>)}
        <ResponsiveSheetContent
          ref={sheetRef}
          breakpoint={breakpoint}
          closeLabel={labels.close}
          aria-describedby={undefined}
          {...PANEL_HOST_PROPS}
          className="gap-0"
          style={above}
          onOpenAutoFocus={focusTextField}
        >
          <InModalLayer.Provider value={modalLayerContext}>{panel}</InModalLayer.Provider>
        </ResponsiveSheetContent>
      </Sheet>
    );
  }

  return (
    <Popover key={layer?.key ?? 0} open={open} onOpenChange={changeOpen}>
      {inLayer(<PopoverTrigger asChild>{trigger}</PopoverTrigger>)}
      <PopoverContent
        ref={panelRef}
        side={side}
        align={align}
        sideOffset={12}
        aria-labelledby={headingId}
        {...PANEL_HOST_PROPS}
        className="z-40 max-h-[min(42rem,calc(100dvh-6rem))] w-96 max-w-[calc(100vw-2rem)] gap-0 overflow-y-auto p-0"
        // The layer turned `pointer-events` off on `body` and the popover is put there. Radix gives its own content
        // `auto` only when it knows the layer, which a popover of another copy of Radix does not. While one of the panel's
        // menus is open the panel is inert again, as Radix makes it (a press on it closes the menu and nothing more).
        style={above ? { ...above, ...(panelMenuOpen ? {} : { pointerEvents: "auto" as const }) } : undefined}
        onOpenAutoFocus={focusTextField}
        {...outsideProps}
      >
        <InModalLayer.Provider value={modalLayerContext}>{panel}</InModalLayer.Provider>
      </PopoverContent>
    </Popover>
  );
}

const TEXT_FIELD_SELECTOR = "[data-slot='feedback-launcher-text-field']";

/** Opens on the text box when the form is showing; the container itself takes focus otherwise. */
function focusTextField(event: Event) {
  const content = event.currentTarget as HTMLElement | null;
  const field = content?.querySelector<HTMLElement>(TEXT_FIELD_SELECTOR);
  if (field) {
    event.preventDefault();
    field.focus();
  }
}

interface FeedbackPanelProps {
  narrow: boolean;
  headingId: string;
  labels: FeedbackLauncherLabels;
  context?: React.ReactNode;
  visibilityOptions?: FeedbackVisibilityOption[];
  suggestions: FeedbackSuggestion[];
  text: string;
  visibility: string;
  onTextChange: (value: string) => void;
  onVisibilityChange: (value: string) => void;
  textMaxLength: number;
  files: File[];
  /** The files from "Attach a file". */
  attached: File[];
  details: HeldDetail[];
  maxImages: number;
  accept: string[];
  /** The accepted file types; empty means "Attach a file" is off. */
  fileTypes: string[];
  maxFiles: number;
  tools: FeedbackAttachmentTool[];
  actions: FeedbackAttachmentAction[];
  maxVisibleTools: number;
  busyId: string | null;
  notices: string[];
  status: Status;
  renderSentExtra?: (api: { close: () => void }) => React.ReactNode;
  canRetry: boolean;
  /** Whatever the person picked, dropped or pasted; the launcher sorts it into images and files. */
  onAddFiles: (files: File[]) => void;
  onRemoveFile: (file: File) => void;
  onRemoveAttached: (file: File) => void;
  onRunTool: (tool: FeedbackAttachmentTool) => void;
  onRunAction: (action: FeedbackAttachmentAction, file: File) => void;
  onRemoveDetail: (held: HeldDetail) => void;
  onSubmit: () => void;
  onRetry: () => void;
  onDone: () => void;
  onClose: () => void;
}

function DetailChip({
  held,
  labels,
  disabled,
  onEdit,
  onRemove,
}: {
  held: HeldDetail;
  labels: FeedbackLauncherLabels;
  disabled: boolean;
  onEdit?: () => void;
  onRemove: () => void;
}) {
  const [shown, setShown] = React.useState(false);
  const bodyId = React.useId();
  const { label, text } = held.detail;
  const button = "h-6 px-2 text-xs font-normal";
  return (
    <li className="bg-muted/50 flex flex-col gap-1.5 rounded-lg border px-2.5 py-1.5">
      <div className="flex items-center gap-2">
        <FileTextIcon
          className="text-muted-foreground size-3.5 shrink-0"
          aria-hidden
        />
        <span className="min-w-0 flex-1 truncate text-xs font-medium">
          {label}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className={button}
          aria-expanded={shown}
          aria-controls={shown ? bodyId : undefined}
          aria-label={fill(labels.detailAction, labels.detailView, label)}
          onClick={() => setShown((value) => !value)}
        >
          {labels.detailView}
        </Button>
        {onEdit ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className={button}
            disabled={disabled}
            aria-label={fill(labels.detailAction, labels.detailEdit, label)}
            onClick={onEdit}
          >
            {labels.detailEdit}
          </Button>
        ) : null}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className={button}
          disabled={disabled}
          aria-label={fill(labels.detailAction, labels.detailRemove, label)}
          onClick={onRemove}
        >
          {labels.detailRemove}
        </Button>
      </div>
      {shown ? (
        <pre
          id={bodyId}
          className="bg-background max-h-40 overflow-y-auto rounded-md border p-2 font-sans text-xs break-words whitespace-pre-wrap"
        >
          {text}
        </pre>
      ) : null}
    </li>
  );
}

function PanelHeading({
  narrow,
  id,
  children,
}: {
  narrow: boolean;
  id: string;
  children: React.ReactNode;
}) {
  return narrow ? (
    <SheetTitle className="text-base">{children}</SheetTitle>
  ) : (
    <h2 id={id} className="text-base font-semibold">
      {children}
    </h2>
  );
}

function FeedbackPanel(props: FeedbackPanelProps) {
  const { narrow, headingId, labels, status, onClose } = props;
  return (
    <div className="flex min-h-0 flex-col" data-slot="feedback-launcher-panel">
      <div className="flex items-center justify-between gap-2 px-4 pt-4 pb-2">
        <PanelHeading narrow={narrow} id={headingId}>
          {labels.title}
        </PanelHeading>
        {narrow ? null : (
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={labels.close}
            onClick={onClose}
          >
            <XIcon className="size-4" aria-hidden />
          </Button>
        )}
      </div>
      {status.kind === "sent" ? (
        <SentView {...props} status={status} />
      ) : status.kind === "partial" ? (
        <PartialView {...props} status={status} />
      ) : (
        <FormView {...props} />
      )}
    </div>
  );
}

function SentView({
  labels,
  status,
  renderSentExtra,
  onDone,
  onClose,
}: FeedbackPanelProps & { status: { kind: "sent"; title: string } }) {
  const extra = renderSentExtra?.({ close: onClose });
  const headingRef = React.useRef<HTMLParagraphElement>(null);
  React.useEffect(() => headingRef.current?.focus(), []);
  return (
    <div className="flex flex-col gap-4 px-4 pt-2 pb-4">
      <div role="status" className="flex items-start gap-3">
        <CheckCircle2Icon
          className="text-success mt-0.5 size-5 shrink-0"
          aria-hidden
        />
        <div className="flex min-w-0 flex-col gap-1">
          <p
            ref={headingRef}
            tabIndex={-1}
            className="font-medium outline-none"
          >
            {labels.sentTitle}
          </p>
          <p className="text-muted-foreground text-sm break-words">
            {fill(labels.sentDescription, status.title)}
          </p>
        </div>
      </div>
      {extra ? <div data-slot="feedback-launcher-sent-extra">{extra}</div> : null}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onClose}>
          {labels.done}
        </Button>
        <Button type="button" onClick={onDone}>
          {labels.sendAnother}
        </Button>
      </div>
    </div>
  );
}

function PartialView({
  labels,
  status,
  canRetry,
  onRetry,
  onDone,
}: FeedbackPanelProps & {
  status: Extract<Status, { kind: "partial" }>;
}) {
  const headingRef = React.useRef<HTMLParagraphElement>(null);
  const refusedRef = React.useRef<HTMLParagraphElement>(null);
  const refusedId = React.useId();
  const refusedImagesId = React.useId();
  const refusedFilesId = React.useId();
  const anyRefused = status.refused.length + status.refusedFiles.length > 0;
  React.useEffect(() => headingRef.current?.focus(), []);
  const showRetry =
    canRetry && status.failed.length + status.failedFiles.length > 0;
  // A retry whose last failed things come back refused takes the Retry button away while it has focus: the refused
  // text, which says why, gets it.
  const hadRetry = React.useRef(showRetry);
  React.useEffect(() => {
    if (hadRetry.current && !showRetry) refusedRef.current?.focus();
    hadRetry.current = showRetry;
  }, [showRetry]);
  const anyFile = status.failedFiles.length + status.refusedFiles.length > 0;
  return (
    <div className="flex flex-col gap-4 px-4 pt-2 pb-4">
      <div role="status" className="flex flex-col gap-1">
        {/* The heading has focus on arrival; the refused text describes it, so it is read then, Retry or not. */}
        <p
          ref={headingRef}
          tabIndex={-1}
          aria-describedby={anyRefused ? refusedId : undefined}
          className="font-medium outline-none"
        >
          {anyFile ? labels.partlyFailedFiles : labels.partlyFailed}
        </p>
        <p className="text-muted-foreground text-sm break-words">
          {fill(labels.sentDescription, status.title)}
        </p>
      </div>
      {status.failed.length > 0 ? (
        <ul className="flex flex-wrap gap-2" aria-label={labels.attachments}>
          {status.failed.map((file) => (
            <li key={fileKey(file)}>
              <Thumbnail file={file} labels={labels} />
            </li>
          ))}
        </ul>
      ) : null}
      {status.failedFiles.length > 0 ? (
        <ul className="flex flex-col gap-1.5" aria-label={labels.filesList}>
          {status.failedFiles.map((file) => (
            <FileRow key={fileKey(file)} file={file} labels={labels} />
          ))}
        </ul>
      ) : null}
      {anyRefused ? (
        <div
          className="flex flex-col gap-2"
          data-slot="feedback-launcher-refused"
        >
          <p
            id={refusedId}
            ref={refusedRef}
            tabIndex={-1}
            className="text-sm outline-none"
          >
            {labels.refused}
          </p>
          {/* Each list is named by the refused text and the name its failed counterpart has, so the two differ. */}
          <span id={refusedImagesId} hidden>
            {labels.attachments}
          </span>
          <span id={refusedFilesId} hidden>
            {labels.filesList}
          </span>
          {status.refused.length > 0 ? (
            <ul
              className="flex flex-wrap gap-2"
              aria-labelledby={`${refusedId} ${refusedImagesId}`}
            >
              {status.refused.map((file) => (
                <li key={fileKey(file)}>
                  <Thumbnail file={file} labels={labels} />
                </li>
              ))}
            </ul>
          ) : null}
          {status.refusedFiles.length > 0 ? (
            <ul
              className="flex flex-col gap-1.5"
              aria-labelledby={`${refusedId} ${refusedFilesId}`}
            >
              {status.refusedFiles.map((file) => (
                <FileRow key={fileKey(file)} file={file} labels={labels} />
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      {status.error ? (
        <p role="alert" className="text-destructive text-sm">
          {status.error}
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={status.retrying}
          onClick={onDone}
        >
          {labels.done}
        </Button>
        {showRetry ? (
          <Button type="button" disabled={status.retrying} onClick={onRetry}>
            {status.retrying ? (
              <>
                <Loader2Icon
                  className="animate-spin motion-reduce:animate-none"
                  aria-hidden
                />
                {labels.retrying}
              </>
            ) : (
              labels.retry
            )}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

/**
 * One attached file, as a row: its icon, its name as it is on the person's computer, its size and, while the draft can
 * still change, a remove button. The name is the local one: it is shown only here, before the file is sent, and never
 * after, since what is stored keeps none.
 */
function FileRow({
  file,
  labels,
  disabled,
  onRemove,
}: {
  file: File;
  labels: FeedbackLauncherLabels;
  disabled?: boolean;
  onRemove?: () => void;
}) {
  return (
    <li
      className="bg-muted/50 flex items-center gap-2 rounded-lg border px-2.5 py-1"
      data-slot="feedback-launcher-file"
    >
      <FileIcon
        className="text-muted-foreground size-3.5 shrink-0"
        aria-hidden
      />
      <span className="min-w-0 flex-1 truncate text-xs font-medium" title={file.name}>
        {file.name}
      </span>
      <span className="text-muted-foreground shrink-0 text-xs">
        {formatBytes(file.size, { units: labels.sizeUnits })}
      </span>
      {onRemove ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={fill(labels.removeFile, file.name)}
          disabled={disabled}
          onClick={onRemove}
        >
          <XIcon className="size-3.5" aria-hidden />
        </Button>
      ) : null}
    </li>
  );
}

function Thumbnail({
  file,
  labels,
  onRemove,
  actions = [],
  disabled,
  onRunAction,
}: {
  file: File;
  labels: FeedbackLauncherLabels;
  onRemove?: () => void;
  actions?: FeedbackAttachmentAction[];
  disabled?: boolean;
  onRunAction?: (action: FeedbackAttachmentAction) => void;
}) {
  const url = useObjectUrl(file);
  return (
    <div
      className="bg-muted relative size-14 rounded-md border"
      data-slot="feedback-launcher-thumbnail"
    >
      {url ? (
        <img
          src={url}
          alt={file.name}
          className="size-full rounded-md object-cover"
        />
      ) : null}
      {onRemove ? (
        <button
          type="button"
          aria-label={fill(labels.removeImage, file.name)}
          disabled={disabled}
          onClick={onRemove}
          className="bg-background text-foreground focus-visible:ring-ring absolute -top-2 -right-2 flex size-5 items-center justify-center rounded-full border shadow-xs outline-none focus-visible:ring-2 disabled:opacity-50"
        >
          <XIcon className="size-3" aria-hidden />
        </button>
      ) : null}
      {actions.length > 0 && onRunAction ? (
        <div className="absolute bottom-0.5 left-0.5 flex gap-0.5">
          {actions.map((action) => (
            <button
              key={action.id}
              type="button"
              title={action.label}
              aria-label={fill(labels.actionOnFile, action.label, file.name)}
              disabled={disabled}
              onClick={() => onRunAction(action)}
              className="bg-background/90 text-foreground focus-visible:ring-ring flex size-5 items-center justify-center rounded-sm border text-[10px] outline-none focus-visible:ring-2 disabled:opacity-50 [&>svg]:size-3"
            >
              {action.icon ?? action.label.slice(0, 1)}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function FormView({
  narrow,
  labels,
  context,
  visibilityOptions,
  suggestions,
  text,
  visibility,
  onTextChange,
  onVisibilityChange,
  textMaxLength,
  files,
  attached,
  details,
  maxImages,
  accept,
  fileTypes,
  maxFiles,
  tools,
  actions,
  maxVisibleTools,
  busyId,
  notices,
  status,
  onAddFiles,
  onRemoveFile,
  onRemoveAttached,
  onRunTool,
  onRunAction,
  onRemoveDetail,
  onSubmit,
}: FeedbackPanelProps) {
  const textRef = React.useRef<HTMLTextAreaElement>(null);
  // A menu is controlled so that Escape, above a modal layer, closes it and nothing under it (see `claimEscape`).
  const modalLayer = React.useContext(InModalLayer);
  const inLayer = modalLayer !== null;
  const menuStyle = modalLayer === null ? undefined : { zIndex: modalLayer.zIndex };
  const [moreOpen, setMoreOpen] = React.useState(false);
  const [visibilityOpen, setVisibilityOpen] = React.useState(false);
  useClaimedEscape(inLayer && moreOpen, () => setMoreOpen(false), isInPanel);
  useClaimedEscape(inLayer && visibilityOpen, () => setVisibilityOpen(false), isInPanel);
  const setLayerMenuOpen = modalLayer?.setMenuOpen;
  const aMenuIsOpen = moreOpen || visibilityOpen;
  React.useEffect(() => {
    setLayerMenuOpen?.(aMenuIsOpen);
    return () => setLayerMenuOpen?.(false);
  }, [setLayerMenuOpen, aMenuIsOpen]);
  const sending = status.kind === "sending";
  const busy = sending || busyId !== null;
  const addedLength = detailsLength(details.map((held) => held.detail));
  const detailsListRef = React.useRef<HTMLUListElement>(null);
  const focusAfterRemove = React.useRef<number | null>(null);
  React.useEffect(() => {
    const index = focusAfterRemove.current;
    if (index === null) return;
    focusAfterRemove.current = null;
    const chips = Array.from(detailsListRef.current?.children ?? []);
    const next = chips[Math.min(index, chips.length - 1)];
    const target = next?.querySelector<HTMLElement>("button");
    (target ?? textRef.current)?.focus();
  }, [details]);
  const used = text.trim().length + addedLength;
  const overLimit = used > textMaxLength;
  const overId = React.useId();
  const canSend = !busy && text.trim() !== "" && !overLimit;
  const full = files.length >= maxImages;

  // Attached files: their own list, limit and picker, apart from the image strip.
  const filesOn = fileTypes.length > 0;
  const filesFull = attached.length >= maxFiles;
  const attachInputRef = React.useRef<HTMLInputElement>(null);
  const attachedListRef = React.useRef<HTMLUListElement>(null);
  const focusAfterRemoveFile = React.useRef<number | null>(null);
  React.useEffect(() => {
    const index = focusAfterRemoveFile.current;
    if (index === null) return;
    focusAfterRemoveFile.current = null;
    // The row that had focus is gone: focus goes to the row that took its place, or to the text box after the last one.
    const rows = Array.from(attachedListRef.current?.children ?? []);
    const next = rows[Math.min(index, rows.length - 1)];
    const target = next?.querySelector<HTMLElement>("button");
    (target ?? textRef.current)?.focus();
  }, [attached]);

  function handleAttachChange(event: React.ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(event.target.files ?? []);
    // Cleared, so choosing the same file again (after removing it) still counts as a change.
    event.target.value = "";
    if (picked.length > 0 && !busy) onAddFiles(picked);
  }

  const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
    onDrop: (dropped) => onAddFiles(dropped),
    noClick: true,
    noKeyboard: true,
    useFsAccessApi: false,
    multiple: true,
    disabled: busy,
  });

  function handlePaste(event: React.ClipboardEvent) {
    if (busy) return;
    const data = event.clipboardData;
    const pasted = Array.from(data?.files ?? []);
    if (pasted.length === 0) return;
    // Text pasted along with an image (copied from a document) stays a text paste.
    if (Array.from(data.types ?? []).includes("text/plain")) return;
    event.preventDefault();
    onAddFiles(pasted);
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey)) return;
    // The Enter that confirms an input-method composition is not a send.
    if (event.nativeEvent.isComposing) return;
    event.preventDefault();
    if (canSend) onSubmit();
  }

  /** Focus moves to the text box before the buttons go, so it is never lost; the cursor lands after the text. */
  function startWith(suggestion: FeedbackSuggestion) {
    textRef.current?.focus();
    onTextChange(suggestion.text);
  }

  const toolbar: { id: string; node: (compact: boolean) => React.ReactNode }[] =
    [
      {
        id: "add-image",
        node: () => (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={labels.addImage}
            title={labels.addImage}
            disabled={busy || full}
            onClick={open}
          >
            <ImagePlusIcon aria-hidden />
          </Button>
        ),
      },
      ...tools.map((tool) => ({
        id: tool.id,
        node: (compact: boolean) =>
          compact ? (
            <DropdownMenuItem
              key={tool.id}
              disabled={busy || (full && tool.needsFileRoom !== false)}
              onSelect={() => onRunTool(tool)}
            >
              {tool.icon}
              {tool.label}
            </DropdownMenuItem>
          ) : tool.icon ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={tool.label}
              title={tool.label}
              disabled={busy || (full && tool.needsFileRoom !== false)}
              onClick={() => onRunTool(tool)}
            >
              {tool.icon}
            </Button>
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busy || (full && tool.needsFileRoom !== false)}
              onClick={() => onRunTool(tool)}
            >
              {tool.label}
            </Button>
          ),
      })),
    ];
  const visible = toolbar.slice(0, maxVisibleTools);
  const overflow = toolbar.slice(maxVisibleTools);
  // Built in, not counted in `maxVisibleTools`: it sits right after "Add image", the first button.
  const attachButton = filesOn ? (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      aria-label={labels.attachFile}
      title={labels.attachFile}
      disabled={busy || filesFull}
      data-slot="feedback-launcher-attach-file"
      onClick={() => attachInputRef.current?.click()}
    >
      <PaperclipIcon aria-hidden />
    </Button>
  ) : null;

  const options =
    visibilityOptions && visibilityOptions.length > 1 ? visibilityOptions : null;
  const chosen = options?.find((o) => o.value === visibility) ?? options?.[0];

  return (
    <div
      {...getRootProps({ onPaste: handlePaste })}
      className={cn(
        "relative",
        isDragActive && "ring-ring rounded-lg ring-2 ring-inset"
      )}
      data-slot="feedback-launcher-dropzone"
    >
      <form
        className="flex flex-col gap-3 px-4 pt-1 pb-4"
        data-slot="feedback-launcher-form"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
      >
        <input
          {...getInputProps({ accept: accept.join(",") })}
          data-slot="feedback-launcher-file-input"
        />
        {filesOn ? (
          <input
            ref={attachInputRef}
            type="file"
            multiple
            hidden
            tabIndex={-1}
            accept={fileTypes.join(",")}
            data-slot="feedback-launcher-attach-input"
            onChange={handleAttachChange}
          />
        ) : null}
        {isDragActive ? (
          <div
            aria-hidden
            className="bg-background/90 text-muted-foreground pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-lg text-sm font-medium"
          >
            {filesOn ? labels.dropHintFiles : labels.dropHint}
          </div>
        ) : null}

        {suggestions.length > 0 && text === "" ? (
          <div
            role="group"
            aria-label={labels.suggestions}
            className="flex flex-wrap gap-1.5"
          >
            {suggestions.map((suggestion, index) => (
              <Button
                key={`${index}-${suggestion.label}`}
                type="button"
                variant="outline"
                size="sm"
                disabled={sending}
                className="h-7 rounded-full px-3 text-xs font-normal"
                onClick={() => startWith(suggestion)}
              >
                {suggestion.label}
              </Button>
            ))}
          </div>
        ) : null}

        {files.length > 0 ? (
          <div className="flex items-center gap-3 pt-1.5">
            <ul
              className="flex flex-wrap gap-3"
              aria-label={labels.attachments}
            >
              {files.map((file) => (
                <li key={fileKey(file)}>
                  <Thumbnail
                    file={file}
                    labels={labels}
                    actions={actions}
                    disabled={busy}
                    onRemove={() => onRemoveFile(file)}
                    onRunAction={(action) => onRunAction(action, file)}
                  />
                </li>
              ))}
            </ul>
            <span className="text-muted-foreground text-xs">
              {fill(labels.imageCount, files.length, maxImages)}
            </span>
          </div>
        ) : null}

        {attached.length > 0 ? (
          <div
            className="flex flex-col gap-1.5"
            data-slot="feedback-launcher-files"
          >
            <ul
              ref={attachedListRef}
              aria-label={labels.filesList}
              className="flex flex-col gap-1.5"
            >
              {attached.map((file) => (
                <FileRow
                  key={fileKey(file)}
                  file={file}
                  labels={labels}
                  disabled={busy}
                  onRemove={() => {
                    // The row that has focus is about to go: focus moves to the one that takes its place.
                    focusAfterRemoveFile.current = attached.indexOf(file);
                    onRemoveAttached(file);
                  }}
                />
              ))}
            </ul>
            <span className="text-muted-foreground text-xs">
              {fill(labels.fileCount, attached.length, maxFiles)}
            </span>
          </div>
        ) : null}

        <Textarea
          ref={textRef}
          data-slot="feedback-launcher-text-field"
          aria-label={labels.textField}
          placeholder={labels.textPlaceholder}
          value={text}
          maxLength={Math.max(0, textMaxLength - addedLength)}
          required
          rows={4}
          disabled={sending}
          className="max-h-48 min-h-24 resize-none"
          onChange={(event) => onTextChange(event.target.value)}
          onKeyDown={handleKeyDown}
        />

        {details.length > 0 ? (
          <ul
            ref={detailsListRef}
            aria-label={labels.detailsGroup}
            className="flex flex-col gap-1.5"
            data-slot="feedback-launcher-details"
          >
            {details.map((held) => (
              <DetailChip
                key={JSON.stringify([held.toolId, held.detail.id])}
                held={held}
                labels={labels}
                disabled={busy}
                onEdit={
                  tools.some((tool) => tool.id === held.toolId)
                    ? () =>
                        onRunTool(
                          tools.find((tool) => tool.id === held.toolId)!
                        )
                    : undefined
                }
                onRemove={() => {
                  // The chip that has focus is about to go: focus moves to the one that takes its place.
                  focusAfterRemove.current = details.indexOf(held);
                  onRemoveDetail(held);
                }}
              />
            ))}
          </ul>
        ) : null}

        <div role="status" aria-live="polite" className="empty:hidden">
          {overLimit ? (
            <p id={overId} className="text-destructive text-sm">
              {fill(labels.overLimit, used - textMaxLength)}
            </p>
          ) : null}
          {notices.map((notice, index) => (
            <p key={`${index}-${notice}`} className="text-destructive text-sm">
              {notice}
            </p>
          ))}
        </div>

        {status.kind === "editing" && status.error ? (
          <p role="alert" className="text-destructive text-sm">
            {status.error}
          </p>
        ) : null}

        <div className="flex items-center gap-2">
          <div
            role="toolbar"
            aria-label={labels.attachments}
            className="flex items-center gap-0.5"
          >
            {visible.map((entry, index) => (
              <React.Fragment key={entry.id}>
                {entry.node(false)}
                {index === 0 ? attachButton : null}
              </React.Fragment>
            ))}
            {overflow.length > 0 ? (
              <DropdownMenu open={moreOpen} onOpenChange={setMoreOpen}>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={labels.moreTools}
                    disabled={busy}
                  >
                    <MoreHorizontalIcon aria-hidden />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" style={menuStyle} {...PANEL_HOST_PROPS}>
                  {overflow.map((entry) => (
                    <React.Fragment key={entry.id}>
                      {entry.node(true)}
                    </React.Fragment>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
          </div>

          <div className="ml-auto flex items-center gap-2">
            {options && chosen ? (
              <DropdownMenu open={visibilityOpen} onOpenChange={setVisibilityOpen}>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={sending}
                    aria-label={`${labels.visibility} ${chosen.label}`}
                    data-slot="feedback-launcher-visibility"
                    className="h-7 gap-1 rounded-full px-2.5 text-xs font-normal [&>svg]:size-3.5"
                  >
                    {chosen.icon}
                    {chosen.label}
                    <ChevronDownIcon aria-hidden />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" style={menuStyle} {...PANEL_HOST_PROPS}>
                  <DropdownMenuLabel>{labels.visibility}</DropdownMenuLabel>
                  <DropdownMenuRadioGroup
                    value={chosen.value}
                    onValueChange={onVisibilityChange}
                  >
                    {options.map((option) => (
                      <DropdownMenuRadioItem
                        key={option.value}
                        value={option.value}
                        className="items-start [&>svg]:mt-0.5"
                      >
                        {option.icon}
                        <span className="flex min-w-0 flex-col gap-0.5">
                          <span>{option.label}</span>
                          {option.description ? (
                            <span className="text-muted-foreground text-xs">
                              {option.description}
                            </span>
                          ) : null}
                        </span>
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
            <Button
              type="submit"
              size="icon-sm"
              className="rounded-full"
              disabled={!canSend}
              aria-label={sending ? labels.sending : labels.send}
              aria-describedby={overLimit ? overId : undefined}
            >
              {sending ? (
                <Loader2Icon
                  className="animate-spin motion-reduce:animate-none"
                  aria-hidden
                />
              ) : (
                <ArrowUpIcon aria-hidden />
              )}
            </Button>
          </div>
        </div>

        {context || (!narrow && labels.sendHint) || details.length > 0 ? (
          <div className="text-muted-foreground flex items-center justify-between gap-3 text-xs">
            {context ? (
              <span
                className="bg-muted inline-flex min-w-0 items-center gap-1 rounded-full px-2 py-0.5"
                title={labels.pageAuto}
                data-slot="feedback-launcher-context"
              >
                <MapPinIcon className="size-3 shrink-0" aria-hidden />
                <span className="sr-only">{labels.page} </span>
                <span className="truncate">{context}</span>
                <span className="sr-only"> {labels.pageAuto}</span>
              </span>
            ) : (
              <span />
            )}
            <span className="flex shrink-0 items-center gap-3">
              {details.length > 0 ? (
                <span
                  data-slot="feedback-launcher-count"
                  className={cn(overLimit && "text-destructive font-medium")}
                >
                  {fill(
                    labels.characterCount,
                    used,
                    textMaxLength
                  )}
                </span>
              ) : null}
              {!narrow && labels.sendHint ? (
                <span>{labels.sendHint}</span>
              ) : null}
            </span>
          </div>
        ) : null}
      </form>
    </div>
  );
}
