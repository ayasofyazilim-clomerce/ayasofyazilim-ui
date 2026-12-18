"use client";

import { FileText, Folder, FolderOpen, Upload, X } from "lucide-react";
import * as React from "react";
import Dropzone, {
  ErrorCode,
  FileWithPath as DefaultFileWithPath,
  DropzoneState,
  type DropzoneProps,
  type FileError,
  type FileRejection,
} from "react-dropzone";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@ayasofyazilim-clomerce/ui/components/avatar";
import { Button } from "@ayasofyazilim-clomerce/ui/components/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@ayasofyazilim-clomerce/ui/components/collapsible";
import { Progress } from "@ayasofyazilim-clomerce/ui/components/progress";
import { ScrollArea } from "@ayasofyazilim-clomerce/ui/components/scroll-area";
import { toast } from "@ayasofyazilim-clomerce/ui/components/sonner";
import { cn, formatBytes } from "@ayasofyazilim-clomerce/ui/lib/utils";
import { useControllableState } from "../hooks/use-controllable-state";
import { useMemo } from "react";

export type FileWithPath = DefaultFileWithPath;
export type BaseFileUploaderProps = React.HTMLAttributes<HTMLDivElement> & {
  /**
   * Value of the uploader.
   * @type File[]
   * @default undefined
   * @example value={files}
   */
  value?: DefaultFileWithPath[];

  /**
   * Function to be called when the value changes.
   * @type (files: File[]) => void
   * @default undefined
   * @example onValueChange={(files) => setFiles(files)}
   */
  onValueChange?: (files: DefaultFileWithPath[]) => void;

  /**
   * Function to be called when files are uploaded.
   * @type (files: File[]) => Promise<void>
   * @default undefined
   * @example onUpload={(files) => uploadFiles(files)}
   */
  onUpload?: (files: File[]) => Promise<void>;

  /**
   * Progress of the uploaded files.
   * @type Record<string, number> | undefined
   * @default undefined
   * @example progresses={{ "file1.png": 50 }}
   */
  progresses?: Record<string, number>;

  /**
   * Accepted file types for the uploader.
   * @type { [key: string]: string[]}
   * @default
   * ```ts
   * { "image/*": [] }
   * ```
   * @example accept={["image/png", "image/jpeg"]}
   */
  accept?: DropzoneProps["accept"];

  /**
   * Maximum file size for the uploader.
   * @type number | undefined
   * @default 1024 * 1024 * 2 // 2MB
   * @example maxSize={1024 * 1024 * 2} // 2MB
   */
  maxSize?: DropzoneProps["maxSize"];

  /**
   * Maximum number of files for the uploader.
   * @type number | undefined
   * @default 1
   * @example maxFileCount={4}
   */
  maxFileCount?: DropzoneProps["maxFiles"];

  /**
   * Whether the uploader should accept multiple files.
   * @type boolean
   * @default false
   * @example multiple
   */
  multiple?: boolean;

  /**
   * Whether the uploader is disabled.
   * @type boolean
   * @default false
   * @example disabled
   */
  disabled?: boolean;

  /**
   * Whether the uploader has drag and drop functionality.
   * @type boolean
   * @default false
   * @example noDrag
   */
  label?: string | React.ReactNode;
  description?: string | React.ReactNode;
  classNames?: {
    container?: string;
    collapsible?: string;
    dropzoneContainer?: string;
    dropzone?: string;
    fileList?: string;
    header?: string;
    collapsibleContent?: string;
  };
  showFileList?: boolean;
  fileCardRenderer?: (props: FileCardProps) => React.ReactNode;
  name?: string;
  t?: FileUploaderTranslations;
} & (ButtonFileUploaderProps | DropzoneFileUploaderProps);

export type FileUploaderTranslations = {
  "FileUploader.Files"?: string;
  "FileUploader.Select"?: string;
  "FileUploader.DropTheFilesHere"?: string;
  "FileUploader.DragAndDropFilesHere"?: string;
  "FileUploader.YouCanUpload{0}files{1}each"?: string;
  "FileUploader.CanUploadSingle"?: string;
  "FileUploader.CannotUploadMoreThanOne"?: string;
  "FileUploader.CannotUploadMoreThan{0}"?: string;
  /** A rejected file's toast; `{0}` is the file name, `{1}` the reasons (the two `Error` texts below, or `CannotUploadMoreThan…` for too many files). */
  "FileUploader.RejectedFile{0}"?: string;
  /** Why a file was rejected: its type is not accepted; `{0}` lists the accepted extensions (an `accept` entry without extensions, or with a wildcard type such as `image/*`, also shows its MIME type). */
  "FileUploader.Error.FileInvalidType{0}"?: string;
  /** Why a file was rejected: it is too large; `{0}` is the size limit. */
  "FileUploader.Error.FileTooLarge{0}"?: string;
  "FileUploader.Uploading{0}"?: string;
  "FileUploader.{0}Uploaded"?: string;
  "FileUploader.FailedToUpload{0}"?: string;
  /** The `{0}` of the upload toasts when one file is uploaded. */
  "FileUploader.OneFile"?: string;
  /** The `{0}` of the upload toasts when several files are uploaded; its own `{0}` is the count. */
  "FileUploader.{0}Files"?: string;
  /** The name of a file card's remove button; `{0}` is the file name. */
  "FileUploader.Remove{0}"?: string;
  /** Size units, from bytes up to terabytes. */
  "FileUploader.Bytes"?: string;
  "FileUploader.KB"?: string;
  "FileUploader.MB"?: string;
  "FileUploader.GB"?: string;
  "FileUploader.TB"?: string;
};

const defaultTranslations: Required<FileUploaderTranslations> = {
  "FileUploader.Files": "Files",
  "FileUploader.Select": "Select",
  "FileUploader.DropTheFilesHere": "Drop the files here",
  "FileUploader.DragAndDropFilesHere":
    "Drag'n drop files here, or click to select files",
  "FileUploader.YouCanUpload{0}files{1}each":
    "You can upload {0} files (up to {1} each)",
  "FileUploader.CanUploadSingle": "You can upload one file (up to {0})",
  "FileUploader.CannotUploadMoreThanOne":
    "Cannot upload more than 1 file at a time",
  "FileUploader.CannotUploadMoreThan{0}": "Cannot upload more than {0} files",
  "FileUploader.RejectedFile{0}": "File {0} was rejected: {1}",
  "FileUploader.Error.FileInvalidType{0}": "File type must be one of {0}",
  "FileUploader.Error.FileTooLarge{0}": "File is larger than {0}",
  "FileUploader.Uploading{0}": "Uploading {0}...",
  "FileUploader.{0}Uploaded": "{0} uploaded",
  "FileUploader.FailedToUpload{0}": "Failed to upload {0}",
  "FileUploader.OneFile": "1 file",
  "FileUploader.{0}Files": "{0} files",
  "FileUploader.Remove{0}": "Remove {0}",
  "FileUploader.Bytes": "Bytes",
  "FileUploader.KB": "KB",
  "FileUploader.MB": "MB",
  "FileUploader.GB": "GB",
  "FileUploader.TB": "TB",
};

function sizeUnits(t: Required<FileUploaderTranslations>) {
  return [
    t["FileUploader.Bytes"],
    t["FileUploader.KB"],
    t["FileUploader.MB"],
    t["FileUploader.GB"],
    t["FileUploader.TB"],
  ];
}

function tReplace(template: string, ...args: (string | number)[]): string {
  return args.reduce<string>(
    (result, arg, index) => result.replace(`{${index}}`, String(arg)),
    template
  );
}

const DEFAULT_ACCEPT: NonNullable<DropzoneProps["accept"]> = { "image/*": [] };
const DEFAULT_MAX_SIZE = 1024 * 1024 * 2;
const DEFAULT_MAX_FILE_COUNT = 1;

export type FileRejectionContext = {
  /** The uploader's texts; English for the keys left out. */
  t?: FileUploaderTranslations;
  /** The uploader's `accept`; names the accepted types in the reason a type was not accepted. */
  accept?: DropzoneProps["accept"];
  /** The uploader's `maxSize`; the size limit in the reason a file was too large. */
  maxSize?: number;
  /** The uploader's `maxFileCount`; the limit in the reason too many files were dropped. */
  maxFileCount?: number;
};

/**
 * The accepted types as a person reads them: each `accept` entry's extensions, or its MIME type
 * when it lists none. A wildcard type (`image/*`) keeps its MIME type next to its extensions,
 * because react-dropzone accepts every file of that kind, not only those extensions.
 * Each name appears once.
 *
 * @example acceptedTypeNames({ "application/pdf": [".pdf"], "image/*": [] }) // ".pdf, image/*"
 */
function acceptedTypeNames(accept: NonNullable<DropzoneProps["accept"]>): string {
  const names = Object.entries(accept).flatMap(([mimeType, extensions]) =>
    mimeType.endsWith("/*") || extensions.length === 0
      ? [mimeType, ...extensions]
      : extensions
  );
  return [...new Set(names)].join(", ");
}

/**
 * The reasons react-dropzone gave for one rejected file, in the uploader's texts.
 *
 * It knows the codes the uploader's own limits raise (`file-invalid-type`, `file-too-large`,
 * `too-many-files`). Any other code, such as `file-too-small` or one from a custom validator,
 * keeps react-dropzone's own message. The reasons are joined with a comma.
 *
 * @example getRejectionReason(rejection.errors, { t, accept, maxSize, maxFileCount })
 */
export function getRejectionReason(
  errors: readonly FileError[],
  context: FileRejectionContext = {}
): string {
  const {
    accept = DEFAULT_ACCEPT,
    maxSize = DEFAULT_MAX_SIZE,
    maxFileCount = DEFAULT_MAX_FILE_COUNT,
  } = context;
  const t = { ...defaultTranslations, ...context.t };
  return errors
    .map((error) => {
      switch (error.code) {
        case ErrorCode.FileInvalidType:
          return tReplace(
            t["FileUploader.Error.FileInvalidType{0}"],
            acceptedTypeNames(accept)
          );
        case ErrorCode.FileTooLarge:
          return tReplace(
            t["FileUploader.Error.FileTooLarge{0}"],
            formatBytes(maxSize, { units: sizeUnits(t) })
          );
        case ErrorCode.TooManyFiles:
          return maxFileCount === 1
            ? t["FileUploader.CannotUploadMoreThanOne"]
            : tReplace(t["FileUploader.CannotUploadMoreThan{0}"], maxFileCount);
        default:
          return error.message;
      }
    })
    .join(", ");
}

type ButtonFileUploaderProps = {
  variant: "button";
  children?: React.ReactNode;
  headerChildren?: React.ReactNode;
};
type DropzoneFileUploaderProps = {
  variant: "dropzone";
};
export function FileUploader(props: BaseFileUploaderProps) {
  const {
    value: valueProp,
    onValueChange,
    onUpload,
    progresses,
    accept = DEFAULT_ACCEPT,
    maxSize = DEFAULT_MAX_SIZE,
    maxFileCount = DEFAULT_MAX_FILE_COUNT,
    multiple = false,
    disabled = false,
    classNames,
    showFileList = true,
    label,
    description,
    fileCardRenderer,
    name,
    t: userTranslations,
  } = props;

  const t = useMemo(
    () => ({ ...defaultTranslations, ...userTranslations }),
    [userTranslations]
  );
  const [isOpen, setIsOpen] = React.useState(false);

  const [files, setFiles] = useControllableState({
    prop: valueProp,
    onChange: onValueChange,
  });

  const onDrop = React.useCallback(
    (acceptedFiles: File[], rejectedFiles: FileRejection[]) => {
      if (!multiple && maxFileCount === 1 && acceptedFiles.length > 1) {
        toast.error(t["FileUploader.CannotUploadMoreThanOne"]);
        return;
      }

      if ((files?.length ?? 0) + acceptedFiles.length > maxFileCount) {
        toast.error(
          tReplace(t["FileUploader.CannotUploadMoreThan{0}"], maxFileCount)
        );
        return;
      }

      const newFiles = acceptedFiles.map((file) =>
        Object.assign(file, {
          preview: URL.createObjectURL(file),
        })
      );
      if (newFiles.length > 0 && !isOpen) setIsOpen(true);
      const updatedFiles = files ? [...files, ...newFiles] : newFiles;

      setFiles(updatedFiles);

      if (rejectedFiles.length > 0) {
        rejectedFiles.forEach(({ file, errors }) => {
          toast.error(
            tReplace(
              t["FileUploader.RejectedFile{0}"],
              file.name,
              getRejectionReason(errors, { t, accept, maxSize, maxFileCount })
            )
          );
        });
      }

      if (
        onUpload &&
        updatedFiles.length > 0 &&
        updatedFiles.length <= maxFileCount
      ) {
        const target =
          updatedFiles.length === 1
            ? t["FileUploader.OneFile"]
            : tReplace(t["FileUploader.{0}Files"], updatedFiles.length);

        toast.promise(onUpload(updatedFiles), {
          loading: tReplace(t["FileUploader.Uploading{0}"], target),
          success: () => {
            setFiles([]);
            return tReplace(t["FileUploader.{0}Uploaded"], target);
          },
          error: tReplace(t["FileUploader.FailedToUpload{0}"], target),
        });
      }
    },

    [
      accept,
      files,
      isOpen,
      maxFileCount,
      maxSize,
      multiple,
      onUpload,
      setFiles,
      t,
    ]
  );

  function onRemove(index: number) {
    if (!files) return;
    const newFiles = files.filter((_, i) => i !== index);
    setFiles(newFiles);
    if (newFiles.length === 0) setIsOpen(false);
    onValueChange?.(newFiles);
  }

  // Revoke preview url when component unmounts
  React.useEffect(
    () => () => {
      if (!files) return;
      files.forEach((file) => {
        if (isFileWithPreview(file)) {
          URL.revokeObjectURL(file.preview);
        }
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  // A full uploader stops taking files, but its files stay removable.
  const isDisabled = disabled || (files?.length ?? 0) >= maxFileCount;
  const isMultiple = maxFileCount > 1 || multiple;
  const hiddenInputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (!hiddenInputRef.current || !name) return;
    const dt = new DataTransfer();
    files?.forEach((file) => dt.items.add(file));
    hiddenInputRef.current.files = dt.files;
  }, [files, name]);

  return (
    <Collapsible
      onOpenChange={setIsOpen}
      open={isOpen}
      className={cn(
        "transition-all flex flex-col w-full border rounded-lg [&>h3]:w-full",
        classNames?.collapsible
      )}
    >
      {name && (
        <input
          ref={hiddenInputRef}
          type="file"
          name={name}
          multiple={isMultiple}
          hidden
          tabIndex={-1}
          aria-hidden
        />
      )}
      <div
        className={cn(
          "flex flex-col gap-4 p-4",
          props.variant === "button" ? "sm:flex-row" : "",
          classNames?.container
        )}
      >
        {isMultiple && (
          <CollapsibleTrigger
            className={cn(
              "gap-4 group/trigger hover:no-underline",
              !files?.length && "opacity-50"
            )}
            asChild
          >
            <Button
              variant="outline"
              className="gap-2"
              disabled={disabled || !files?.length}
            >
              <FolderOpen className="w-4 group-data-[state=open]/trigger:hidden" />
              <Folder className="w-4 group-data-[state=closed]/trigger:hidden" />
              {t["FileUploader.Files"]}
            </Button>
          </CollapsibleTrigger>
        )}
        <Dropzone
          onDrop={onDrop}
          accept={accept}
          maxSize={maxSize}
          maxFiles={maxFileCount}
          multiple={maxFileCount > 1 || multiple}
          disabled={isDisabled}
          noDrag={props.variant === "button"}
        >
          {(dropzone) => (
            <DropzoneTrigger
              {...dropzone}
              {...props}
              t={t}
              isDisabled={isDisabled}
            />
          )}
        </Dropzone>
        {(label ||
          description ||
          (props.variant === "button" && props.headerChildren)) && (
          <div className={cn("flex w-full", classNames?.header)}>
            <div className="flex flex-col w-full text-nowrap justify-center">
              {label && (
                <span className="text-xs font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
                  {label}
                </span>
              )}
              {description && (
                <span className="text-muted-foreground text-sm">
                  {description}
                </span>
              )}
            </div>
            {props.variant === "button" &&
              props.headerChildren &&
              props.headerChildren}
          </div>
        )}
      </div>
      {props.children && props.children}
      {isMultiple ? (
        <CollapsibleContent
          className={cn("w-full p-0 h-max", classNames?.collapsibleContent)}
        >
          <FileListSection
            files={files}
            showFileList={showFileList}
            variant={props.variant}
            classNames={classNames}
            fileCardRenderer={fileCardRenderer}
            progresses={progresses}
            onRemove={onRemove}
            disabled={disabled}
            t={t}
          />
        </CollapsibleContent>
      ) : (
        <FileListSection
          disabled={disabled}
          files={files}
          showFileList={showFileList}
          variant={props.variant}
          classNames={classNames}
          fileCardRenderer={fileCardRenderer}
          progresses={progresses}
          onRemove={onRemove}
          t={t}
        />
      )}
    </Collapsible>
  );
}

function FileListSection({
  files,
  showFileList,
  variant,
  classNames,
  fileCardRenderer,
  progresses,
  disabled,
  onRemove,
  t,
}: {
  files: DefaultFileWithPath[] | undefined;
  showFileList: boolean;
  variant: "button" | "dropzone";
  classNames?: BaseFileUploaderProps["classNames"];
  fileCardRenderer?: (props: FileCardProps) => React.ReactNode;
  progresses?: Record<string, number>;
  disabled?: boolean;
  onRemove: (index: number) => void;
  t: Required<FileUploaderTranslations>;
}) {
  return (
    <div
      className={cn(
        "group relative flex flex-col gap-4 overflow-hidden",
        files?.length && variant === "button" && "",
        files?.length && files?.length > 0 && "p-4 border-t",
        classNames?.container
      )}
    >
      {files?.length && showFileList !== false ? (
        <ScrollArea className="h-fit w-full">
          <div
            className={cn(
              "grid max-h-48 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 flex-col gap-4",
              files.length === 1 && "grid-cols-1!",
              files.length === 2 && "sm:grid-cols-2!",
              files.length === 3 && "lg:grid-cols-3!",
              files.length === 4 && "2xl:grid-cols-4!",
              classNames?.fileList
            )}
          >
            {files?.map((file, index) => (
              <React.Fragment key={file.name + file.lastModified + file.path}>
                {fileCardRenderer ? (
                  fileCardRenderer({
                    file,
                    index,
                    disabled,
                    onRemove: () => onRemove(index),
                    t,
                  })
                ) : (
                  <FileCard
                    file={file}
                    onRemove={() => onRemove(index)}
                    disabled={disabled}
                    progress={progresses?.[file.name]}
                    t={t}
                  />
                )}
              </React.Fragment>
            ))}
          </div>
        </ScrollArea>
      ) : null}
    </div>
  );
}

export interface FileCardProps {
  index: number;
  file: DefaultFileWithPath;
  onRemove?: () => void;
  disabled?: boolean;
  progress?: number;
  classNames?: {
    container?: string;
    removeButton?: string;
  };
  /** Labels for the remove button and the size units; English by default. */
  t?: FileUploaderTranslations;
}

export function FileCard({
  file,
  progress,
  onRemove,
  disabled,
  classNames,
  t: userTranslations,
}: Omit<FileCardProps, "index">) {
  const t = { ...defaultTranslations, ...userTranslations };
  return (
    <div
      className={cn(
        "bg-muted relative flex items-center gap-2.5 overflow-hidden rounded-md p-2",
        classNames?.container
      )}
    >
      <div className="flex flex-1 gap-2.5">
        {isFileWithPreview(file) ? <FilePreview file={file} /> : null}
        <div className="flex w-full flex-col gap-2">
          <div className="flex flex-col gap-px overflow-hidden">
            <p className="text-foreground/80 line-clamp-1 text-sm font-medium max-w-60 text-ellipsis">
              {file.name}
            </p>
            <p className="text-muted-foreground text-xs">
              {formatBytes(file.size, { units: sizeUnits(t) })}
            </p>
          </div>
          {progress ? (
            <Progress value={progress} className="duration-1000" />
          ) : null}
        </div>
      </div>
      {onRemove && (
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon"
            className={cn("size-7", classNames?.removeButton)}
            disabled={disabled || !!progress}
            onClick={onRemove}
          >
            <X className="size-4" aria-hidden="true" />
            <span className="sr-only">
              {tReplace(t["FileUploader.Remove{0}"], file.name)}
            </span>
          </Button>
        </div>
      )}
    </div>
  );
}

export function isFileWithPreview(
  file: FileWithPath
): file is FileWithPath & { preview: string } {
  return "preview" in file && typeof file.preview === "string";
}

export interface FilePreviewProps {
  file: FileWithPath & { preview: string };
}

export function FilePreview({ file }: FilePreviewProps) {
  if (file.type.startsWith("image/")) {
    return (
      <Avatar className="rounded-md border">
        <AvatarImage
          className="rounded-md"
          src={file.preview}
          alt={file.name}
          loading="lazy"
        />
        <AvatarFallback className="bg-background rounded-md text-xs">
          {`.${file.name.split(".")[1]}`}
        </AvatarFallback>
      </Avatar>
    );
  }

  return (
    <FileText className="text-muted-foreground size-10" aria-hidden="true" />
  );
}

type DropzoneTriggerProps = DropzoneState &
  Omit<BaseFileUploaderProps, "t"> & {
    isDisabled?: boolean;
    t: Required<FileUploaderTranslations>;
  };
function DropzoneTrigger(props: DropzoneTriggerProps) {
  const {
    classNames,
    variant,
    getRootProps,
    getInputProps,
    isDragActive = true,
    maxFileCount = DEFAULT_MAX_FILE_COUNT,
    maxSize = DEFAULT_MAX_SIZE,
    isDisabled,
    t,
    // ...dropzoneProps
  } = props;
  if (variant === "button") {
    return (
      <div
        className={cn(
          "flex flex-col sm:flex-row gap-4",
          classNames?.dropzoneContainer
        )}
      >
        <div
          {...getRootProps()}
          // {...dropzoneProps}
          className={cn(
            "relative flex items-center gap-4 rounded-lg",
            classNames?.dropzone
          )}
        >
          <input {...getInputProps()} />
          <Button
            type="button"
            variant="outline"
            className="min-h-9 gap-2 w-full sm:max-w-max"
            disabled={isDisabled}
          >
            <Upload className="size-4" aria-hidden="true" />
            {t["FileUploader.Select"]}
          </Button>
        </div>
      </div>
    );
  }
  return (
    <div
      {...getRootProps()}
      // {...dropzoneProps}
      className={cn(
        "border-muted-foreground/25 hover:bg-muted/25 group relative grid h-52 w-full cursor-pointer place-items-center rounded-lg border-2 border-dashed px-5 py-2.5 text-center transition",
        "ring-offset-background focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2",
        isDragActive && "border-muted-foreground/50",
        isDisabled && "pointer-events-none opacity-60",
        variant === "dropzone" && "col-span-full row-start-2",
        classNames?.dropzone
      )}
    >
      <input {...getInputProps()} />
      {isDragActive ? (
        <div className="flex flex-col items-center justify-center gap-4 sm:px-5">
          <div className="rounded-full border border-dashed p-3">
            <Upload
              className="text-muted-foreground size-7"
              aria-hidden="true"
            />
          </div>
          <p className="text-muted-foreground font-medium">
            {t["FileUploader.DropTheFilesHere"]}
          </p>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center gap-4 sm:px-5">
          <div className="rounded-full border border-dashed p-3">
            <Upload
              className="text-muted-foreground size-7"
              aria-hidden="true"
            />
          </div>
          <div className="flex flex-col gap-px">
            <p className="text-muted-foreground font-medium text-sm">
              {t["FileUploader.DragAndDropFilesHere"]}
            </p>
            <p className="text-muted-foreground/70 text-xs">
              {maxFileCount > 1
                ? tReplace(
                    t["FileUploader.YouCanUpload{0}files{1}each"],
                    maxFileCount === Infinity ? "multiple" : maxFileCount,
                    formatBytes(maxSize, { units: sizeUnits(t) })
                  )
                : tReplace(
                    t["FileUploader.CanUploadSingle"],
                    formatBytes(maxSize, { units: sizeUnits(t) })
                  )}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
