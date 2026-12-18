"use client";

import {
  ArrowUpIcon,
  CheckCircle2Icon,
  ChevronDownIcon,
  ImagePlusIcon,
  Loader2Icon,
  MapPinIcon,
  MessageCircleIcon,
  MoreHorizontalIcon,
  XIcon,
} from "lucide-react";
import * as React from "react";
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
import { cn, formatBytes } from "@ayasofyazilim-clomerce/ui/lib/utils";
import {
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
}

/** What `onSubmit` and `onRetry` answer. Anything missing means "all went through". */
export interface FeedbackSubmitResult {
  /**
   * Whatever the app needs to add images to the item it just saved (an id, usually). The launcher keeps it and gives it
   * back to `onRetry`; it never reads it.
   */
  ref?: unknown;
  /** The images that did not upload. Pass back the same `File` objects you were given. */
  failed?: File[];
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
  /** The images in the strip now. */
  files: File[];
  /**
   * Takes the button and the panel off the screen, so a screen capture does not show them. The draft is kept. The
   * launcher brings them back when the tool or action finishes, even if it never calls `showPanel`.
   */
  hidePanel: () => void;
  /** Brings the button and the panel back. */
  showPanel: () => void;
}

/** A toolbar button that makes new files, such as a screen capture. */
export interface FeedbackAttachmentTool {
  /** Unique among the tools. */
  id: string;
  label: string;
  icon?: React.ReactNode;
  /** Resolve `null` when the person cancels. Whatever comes back goes through the same checks as a picked file. */
  run: (context: FeedbackAttachmentContext) => Promise<File | File[] | null>;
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
  /** `{0}` is the file name. */
  rejectedType: string;
  /** `{0}` is the file name, `{1}` the largest size allowed. */
  rejectedSize: string;
  /** `{0}` is the most images allowed. */
  tooManyImages: string;
  /** Unit names from bytes upwards, for the size in `rejectedSize`. */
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
  rejectedType: "{0} is not an image type that can be sent.",
  rejectedSize: "{0} is larger than {1}.",
  tooManyImages: "You can add at most {0} images.",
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
   * Called once with what was typed and the images. Resolve when the item is saved. Resolve with `failed` images when
   * the item saved but some of them did not upload; reject when nothing saved (the draft is kept and the person can
   * send again). A rejection's `message` is shown to the person when it is an `Error` with one; word it for them.
   */
  onSubmit: (
    draft: FeedbackDraft,
    images: File[]
  ) => Promise<FeedbackSubmitResult | void>;
  /**
   * Uploads the images that failed to the item `onSubmit` saved, with the `ref` it resolved. Retry never calls
   * `onSubmit` again, so the item is never saved twice. Without it the Retry button is not shown.
   */
  onRetry?: (
    ref: unknown,
    images: File[]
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
   * How many toolbar buttons show, "Add image" included; the rest go in a "more" menu. Counted, not measured, so the
   * toolbar is the same on the server and the client. Default `3`.
   */
  maxVisibleTools?: number;
  /**
   * Where the button sits. Default `"bottom-right"`, or `"inline"` when `trigger` is passed. A corner is fixed to the
   * screen (`z-40`: above page content, below dialogs); `"inline"` renders the button where the launcher is, so it can
   * go in a header or a toolbar. On a narrow screen the panel is a bottom sheet whatever the placement.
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
  /** Merged into the round button's classes, to move it or make room for other floating buttons. Not used with `trigger`. */
  className?: string;
  /** Narrower than this many pixels the panel is a bottom sheet. Default `768`. */
  breakpoint?: number;
  /** Whether a click or focus outside the panel closes it. Default `false`: like a chat window, it stays until closed. */
  closeOnOutsideInteraction?: boolean;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
}

type Status =
  | { kind: "editing"; error?: string }
  | { kind: "sending" }
  | { kind: "sent"; title: string }
  | {
      kind: "partial";
      title: string;
      ref: unknown;
      failed: File[];
      retrying: boolean;
      error?: string;
    };

const DEFAULT_MAX_BYTES = 10 * 1024 * 1024;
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

  // All of the draft lives here, above the popover or the sheet, which unmount their content when closed.
  const [open = false, setOpen] = useControllableState<boolean>({
    prop: openProp,
    defaultProp: defaultOpen,
    onChange: onOpenChange,
  });
  const [panelHidden, setPanelHidden] = React.useState(false);
  const [text, setText] = React.useState("");
  const [visibility, setVisibility] = React.useState(initialVisibility);
  const [files, setFilesState] = React.useState<File[]>([]);
  const [status, setStatus] = React.useState<Status>(EDITING);
  const [notices, setNotices] = React.useState<string[]>([]);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  // Tools resolve later; they read the strip as it is then, not as it was when they started.
  const filesRef = React.useRef<File[]>([]);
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

  function setFiles(next: File[]) {
    filesRef.current = next;
    setFilesState(next);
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

  const showPanel = React.useCallback(() => setPanelHidden(false), []);
  const hidePanel = React.useCallback(() => setPanelHidden(true), []);

  function makeContext(): FeedbackAttachmentContext {
    return { files: [...filesRef.current], hidePanel, showPanel };
  }

  async function runTool(tool: FeedbackAttachmentTool) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusyId(tool.id);
    setNotices([]);
    try {
      const result = await tool.run(makeContext());
      if (result) addFiles(Array.isArray(result) ? result : [result]);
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
    setNotices([]);
    setStatus(EDITING);
  }

  function changeOpen(next: boolean) {
    // A finished send starts clean the next time. A saved item with failed images is kept, for Retry.
    if (!next && status.kind === "sent") resetDraft();
    setOpen(next);
  }

  async function submit() {
    if (sendingRef.current || busyRef.current) return;
    const trimmed = text.trim();
    if (!trimmed) return;
    const draft: FeedbackDraft = {
      title: titleFromText(trimmed, titleMaxLength),
      text: trimmed,
      visibility,
    };
    sendingRef.current = true;
    setStatus({ kind: "sending" });
    try {
      const result = await onSubmit(draft, [...filesRef.current]);
      const failed = result?.failed ?? [];
      setStatus(
        failed.length > 0
          ? {
              kind: "partial",
              title: draft.title,
              ref: result?.ref,
              failed,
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
    setStatus({ ...current, retrying: true, error: undefined });
    try {
      const result = await onRetry(current.ref, current.failed);
      const failed = result?.failed ?? [];
      setStatus(
        failed.length > 0
          ? {
              ...current,
              ref: result?.ref ?? current.ref,
              failed,
              retrying: false,
              error: labels.retryFailed,
            }
          : { kind: "sent", title: current.title }
      );
    } catch (error) {
      setStatus({
        ...current,
        retrying: false,
        error: errorMessage(error) ?? labels.retryFailed,
      });
    }
  }

  const placement: FeedbackLauncherPlacement =
    placementProp ?? (customTrigger ? "inline" : "bottom-right");
  const floating = placement !== "inline";

  const trigger =
    customTrigger ??
    (floating ? (
      <Button
        type="button"
        size="icon-lg"
        aria-label={labels.open}
        className={cn(
          "fixed z-40 size-12 rounded-full shadow-lg",
          PLACEMENT_CLASSES[placement],
          className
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

  // A floating button leaves the screen with the panel, so a capture shows neither. An inline one stays where the app
  // put it, so the page around it does not shift.
  if (panelHidden) return floating ? null : trigger;

  const side =
    panelSide ??
    (placement === "inline" || placement.startsWith("top") ? "bottom" : "top");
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
      maxImages={maxImages}
      accept={acceptedImageTypes}
      tools={attachmentTools ?? []}
      actions={attachmentActions ?? []}
      maxVisibleTools={Math.max(1, maxVisibleTools)}
      busyId={busyId}
      notices={notices}
      status={status}
      renderSentExtra={renderSentExtra}
      canRetry={Boolean(onRetry)}
      onAddFiles={addFiles}
      onRemoveFile={removeFile}
      onRunTool={runTool}
      onRunAction={runAction}
      onSubmit={submit}
      onRetry={retry}
      onDone={resetDraft}
      onClose={() => changeOpen(false)}
    />
  );

  const outsideProps = closeOnOutsideInteraction
    ? {}
    : { onInteractOutside: (event: Event) => event.preventDefault() };

  if (narrow) {
    return (
      <Sheet open={open} onOpenChange={changeOpen}>
        <SheetTrigger asChild>{trigger}</SheetTrigger>
        <ResponsiveSheetContent
          breakpoint={breakpoint}
          closeLabel={labels.close}
          aria-describedby={undefined}
          className="gap-0"
          onOpenAutoFocus={focusTextField}
        >
          {panel}
        </ResponsiveSheetContent>
      </Sheet>
    );
  }

  return (
    <Popover open={open} onOpenChange={changeOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent
        side={side}
        align={align}
        sideOffset={12}
        aria-labelledby={headingId}
        className="z-40 max-h-[min(42rem,calc(100dvh-6rem))] w-96 max-w-[calc(100vw-2rem)] gap-0 overflow-y-auto p-0"
        onOpenAutoFocus={focusTextField}
        {...outsideProps}
      >
        {panel}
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
  maxImages: number;
  accept: string[];
  tools: FeedbackAttachmentTool[];
  actions: FeedbackAttachmentAction[];
  maxVisibleTools: number;
  busyId: string | null;
  notices: string[];
  status: Status;
  renderSentExtra?: (api: { close: () => void }) => React.ReactNode;
  canRetry: boolean;
  onAddFiles: (files: File[]) => void;
  onRemoveFile: (file: File) => void;
  onRunTool: (tool: FeedbackAttachmentTool) => void;
  onRunAction: (action: FeedbackAttachmentAction, file: File) => void;
  onSubmit: () => void;
  onRetry: () => void;
  onDone: () => void;
  onClose: () => void;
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
  React.useEffect(() => headingRef.current?.focus(), []);
  return (
    <div className="flex flex-col gap-4 px-4 pt-2 pb-4">
      <div role="status" className="flex flex-col gap-1">
        <p ref={headingRef} tabIndex={-1} className="font-medium outline-none">
          {labels.partlyFailed}
        </p>
        <p className="text-muted-foreground text-sm break-words">
          {fill(labels.sentDescription, status.title)}
        </p>
      </div>
      <ul className="flex flex-wrap gap-2" aria-label={labels.attachments}>
        {status.failed.map((file) => (
          <li key={fileKey(file)}>
            <Thumbnail file={file} labels={labels} />
          </li>
        ))}
      </ul>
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
        {canRetry ? (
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
  maxImages,
  accept,
  tools,
  actions,
  maxVisibleTools,
  busyId,
  notices,
  status,
  onAddFiles,
  onRemoveFile,
  onRunTool,
  onRunAction,
  onSubmit,
}: FeedbackPanelProps) {
  const textRef = React.useRef<HTMLTextAreaElement>(null);
  const sending = status.kind === "sending";
  const busy = sending || busyId !== null;
  const canSend = !busy && text.trim() !== "";
  const full = files.length >= maxImages;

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
              disabled={busy || full}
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
              disabled={busy || full}
              onClick={() => onRunTool(tool)}
            >
              {tool.icon}
            </Button>
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busy || full}
              onClick={() => onRunTool(tool)}
            >
              {tool.label}
            </Button>
          ),
      })),
    ];
  const visible = toolbar.slice(0, maxVisibleTools);
  const overflow = toolbar.slice(maxVisibleTools);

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
        {isDragActive ? (
          <div
            aria-hidden
            className="bg-background/90 text-muted-foreground pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-lg text-sm font-medium"
          >
            {labels.dropHint}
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

        <Textarea
          ref={textRef}
          data-slot="feedback-launcher-text-field"
          aria-label={labels.textField}
          placeholder={labels.textPlaceholder}
          value={text}
          maxLength={textMaxLength}
          required
          rows={4}
          disabled={sending}
          className="max-h-48 min-h-24 resize-none"
          onChange={(event) => onTextChange(event.target.value)}
          onKeyDown={handleKeyDown}
        />

        <div role="status" aria-live="polite" className="empty:hidden">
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
            {visible.map((entry) => (
              <React.Fragment key={entry.id}>
                {entry.node(false)}
              </React.Fragment>
            ))}
            {overflow.length > 0 ? (
              <DropdownMenu>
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
                <DropdownMenuContent align="start">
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
              <DropdownMenu>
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
                <DropdownMenuContent align="end">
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

        {context || (!narrow && labels.sendHint) ? (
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
            {!narrow && labels.sendHint ? (
              <span className="shrink-0">{labels.sendHint}</span>
            ) : null}
          </div>
        ) : null}
      </form>
    </div>
  );
}
