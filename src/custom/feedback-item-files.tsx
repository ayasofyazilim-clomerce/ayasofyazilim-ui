"use client";

import * as React from "react";
import { DownloadIcon, FileIcon, FileTextIcon, Trash2Icon } from "lucide-react";

import { Button } from "@ayasofyazilim-clomerce/ui/components/button";
import { Spinner } from "@ayasofyazilim-clomerce/ui/components/spinner";
import { toast } from "@ayasofyazilim-clomerce/ui/components/sonner";
import {
  ConfirmProvider,
  useConfirm,
} from "@ayasofyazilim-clomerce/ui/custom/confirm-provider";
import type { FeedbackItemActions } from "@ayasofyazilim-clomerce/ui/lib/feedback-access";
import {
  feedbackFileKind,
  feedbackFileName,
  isFeedbackTextFile,
  type FeedbackActionResult,
  type FeedbackFile,
  type FeedbackReadResult,
} from "@ayasofyazilim-clomerce/ui/lib/feedback-item";
import {
  DEFAULT_FEEDBACK_ITEM_LABELS,
  type FeedbackItemLabels,
  type FeedbackLabelsInput,
} from "@ayasofyazilim-clomerce/ui/lib/feedback-labels";
import { fillTemplate } from "@ayasofyazilim-clomerce/ui/lib/fill-template";
import { formatBytes } from "@ayasofyazilim-clomerce/ui/lib/utils";
import { useFocusAfterRemoval } from "../hooks/use-focus-after-removal.internal";
import { answerOf, useFeedbackAction } from "../lib/feedback-action.internal";
import { mergeFeedbackLabels } from "../lib/feedback-labels.internal";

export interface FeedbackItemFilesProps {
  files: readonly FeedbackFile[];
  /** An action also needs its callback or, for a download, `fileHref`. */
  actions: Pick<FeedbackItemActions, "readFile" | "downloadFile" | "deleteFile">;
  /** The language the sizes are written in. */
  locale: string;
  /** Words a moment for the reader, in their language and time zone. */
  formatTime: (iso: string) => string;
  /** The address of the app that gives the file. */
  fileHref: (fileId: string) => string;
  onReadFile?: (fileId: string) => Promise<FeedbackReadResult>;
  onRemoveFile?: (fileId: string) => Promise<FeedbackActionResult>;
  /** Gets focus when the last file is removed, and the section with it. */
  fallbackFocus?: React.RefObject<HTMLElement | null>;
  labels?: FeedbackLabelsInput<FeedbackItemLabels>;
}

type SavedFile = FeedbackFile & { id: string };

/** The files sent with a feedback item, to read, download or remove. It draws nothing without files. */
export function FeedbackItemFiles(props: FeedbackItemFilesProps) {
  const text = mergeFeedbackLabels(DEFAULT_FEEDBACK_ITEM_LABELS, props.labels);
  return (
    <ConfirmProvider labels={{ cancel: text.cancel }}>
      <Files {...props} text={text} />
    </ConfirmProvider>
  );
}

function Files({
  files: allFiles,
  actions,
  locale,
  formatTime,
  fileHref,
  onReadFile,
  onRemoveFile,
  fallbackFocus,
  text,
}: FeedbackItemFilesProps & { text: FeedbackItemLabels }) {
  const confirm = useConfirm();
  const headingId = React.useId();
  const sectionRef = React.useRef<HTMLElement>(null);
  const { busy, run } = useFeedbackAction(text.noAnswer);
  const [removing, setRemoving] = React.useState<string>();
  const files = allFiles.filter((file): file is SavedFile => Boolean(file.id));
  // Here and not in the section, which goes with its last file.
  const removal = useFocusAfterRemoval({
    ids: files.map((file) => file.id),
    buttonAt: (index) =>
      sectionRef.current?.querySelectorAll<HTMLElement>(
        '[data-slot="feedback-file-remove"]'
      )[index],
    fallback: fallbackFocus,
  });

  async function remove(
    id: string,
    onRemove: NonNullable<typeof onRemoveFile>
  ) {
    if (busy || removal.isRemoving(id)) return;
    const confirmed = await confirm({
      title: text.files.removeTitle,
      description: text.files.removeDescription,
      confirmLabel: text.files.removeConfirm,
      variant: "destructive",
    });
    if (!confirmed) return;
    const removed = await run(() => {
      setRemoving(id);
      removal.start(id);
      return onRemove(id);
    });
    if (removed) toast.success(text.files.removed);
    else if (removed === false) removal.cancel(id);
  }

  if (files.length === 0) return null;
  return (
    <section
      ref={sectionRef}
      aria-labelledby={headingId}
      className="flex flex-col gap-1 rounded-lg border px-3 py-2"
      data-slot="feedback-item-files"
    >
      <h3 id={headingId} className="text-sm font-medium">
        {fillTemplate(text.files.heading, files.length)}
      </h3>
      <ul className="divide-y">
        {files.map((file, index) => (
          <FileRow
            key={file.id}
            file={file}
            place={[index + 1, files.length]}
            locale={locale}
            formatTime={formatTime}
            href={actions.downloadFile ? fileHref(file.id) : undefined}
            onRead={
              actions.readFile && onReadFile && isFeedbackTextFile(file.mimeType)
                ? () => onReadFile(file.id)
                : undefined
            }
            onRemove={
              actions.deleteFile && onRemoveFile
                ? () => void remove(file.id, onRemoveFile)
                : undefined
            }
            isRemoving={busy && removing === file.id}
            text={text}
          />
        ))}
      </ul>
    </section>
  );
}

type Reading =
  | { state: "idle" | "loading" }
  | { state: "done"; text: string; truncated: boolean }
  | { state: "error"; message: string };

function FileRow({
  file,
  place,
  locale,
  formatTime,
  href,
  onRead,
  onRemove,
  isRemoving,
  text: { files: text, noAnswer },
}: {
  file: SavedFile;
  /** Which file of how many. */
  place: [number, number];
  locale: string;
  formatTime: (iso: string) => string;
  href?: string;
  onRead?: () => Promise<FeedbackReadResult>;
  onRemove?: () => void;
  isRemoving: boolean;
  text: FeedbackItemLabels;
}) {
  const regionId = React.useId();
  const [open, setOpen] = React.useState(false);
  const [reading, setReading] = React.useState<Reading>({ state: "idle" });

  const { sizeBytes = Number.NaN } = file;
  const size =
    Number.isFinite(sizeBytes) && sizeBytes >= 0
      ? formatBytes(sizeBytes, { locale, decimals: 1, units: text.sizeUnits })
      : null;
  const name = feedbackFileName(file);
  const kind = text.kinds[feedbackFileKind(file.mimeType)];
  const what = [name, kind, size].filter(Boolean).join(", ");
  const nameButton = (template: string) =>
    fillTemplate(template, ...place, what);
  const Icon = isFeedbackTextFile(file.mimeType) ? FileTextIcon : FileIcon;
  const details = [
    name ? kind : null,
    size,
    file.creationTime && !Number.isNaN(Date.parse(file.creationTime)) ? (
      <time dateTime={file.creationTime}>{formatTime(file.creationTime)}</time>
    ) : null,
  ].filter(Boolean);

  async function toggle(read: NonNullable<typeof onRead>) {
    setOpen(!open);
    // It is read once; a failed read is tried again the next time it opens.
    if (open || reading.state === "loading" || reading.state === "done") return;
    setReading({ state: "loading" });
    const result = await answerOf(read, noAnswer);
    if (result.ok) {
      const { text: content, truncated = false } = result;
      setReading({ state: "done", text: content, truncated });
      return;
    }
    const message =
      "noText" in result && result.noText ? text.noText : result.message;
    if (message) {
      setReading({ state: "error", message });
    } else {
      // The app has shown its own error.
      setReading({ state: "idle" });
      setOpen(false);
    }
  }

  return (
    <li className="flex flex-col gap-2 py-2" data-slot="feedback-file">
      <div className="flex flex-wrap items-center gap-3">
        <Icon
          className="text-muted-foreground size-5 shrink-0"
          aria-hidden="true"
        />
        <div className="min-w-32 flex-1">
          <p
            dir="auto"
            title={name ?? undefined}
            className="w-fit max-w-full truncate text-sm font-medium"
          >
            {name ?? kind}
          </p>
          <p className="text-muted-foreground text-xs">
            {details.map((detail, index) => (
              <React.Fragment key={index}>
                {index > 0 ? " · " : null}
                {detail}
              </React.Fragment>
            ))}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {onRead ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-expanded={open}
              aria-controls={open ? regionId : undefined}
              aria-label={nameButton(open ? text.hideLabel : text.readLabel)}
              onClick={() => void toggle(onRead)}
            >
              {open ? text.hide : text.read}
            </Button>
          ) : null}
          {href !== undefined ? (
            <Button asChild variant="outline" size="sm">
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={nameButton(text.downloadLabel)}
              >
                <DownloadIcon aria-hidden="true" />
                {text.download}
              </a>
            </Button>
          ) : null}
          {onRemove ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={nameButton(text.removeLabel)}
              onClick={onRemove}
              aria-busy={isRemoving}
              data-slot="feedback-file-remove"
            >
              {isRemoving ? (
                <Spinner
                  aria-hidden="true"
                  aria-label={undefined}
                  role={undefined}
                />
              ) : (
                <Trash2Icon aria-hidden="true" />
              )}
            </Button>
          ) : null}
        </div>
      </div>
      {open ? (
        <div id={regionId}>
          {reading.state === "loading" ? (
            <p role="status" className="text-muted-foreground text-sm">
              {text.loading}
            </p>
          ) : null}
          {reading.state === "error" ? (
            <p role="alert" className="text-destructive text-sm">
              {reading.message}
            </p>
          ) : null}
          {reading.state === "done" ? (
            <>
              <div
                role="region"
                tabIndex={0}
                aria-label={nameButton(text.contentLabel)}
                className="bg-muted focus-visible:ring-ring/50 max-h-80 overflow-auto rounded-md p-3 focus-visible:ring-[3px] focus-visible:outline-none"
              >
                {/* Someone wrote this: plain text only, never HTML or Markdown. */}
                <pre
                  dir="auto"
                  className="font-mono text-xs break-words whitespace-pre-wrap"
                >
                  {reading.text || text.emptyText}
                </pre>
              </div>
              {reading.truncated ? (
                <p className="text-muted-foreground mt-1 text-xs">
                  {text.truncated}
                </p>
              ) : null}
            </>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}
