# FileUploader

`FileUploader` from `@ayasofyazilim-clomerce/ui/custom/file-uploader` picks files by drag and drop or by a button, checks them against a type, a size and a count, and lists what was picked. It can hand the files to an `onUpload` function and toast the outcome, or mirror them into a hidden `<input type="file">` so a plain form post carries them. It is built on `react-dropzone`.

## When to use

- One or a few files the user picks and the app then sends or posts: a profile picture, an attachment, an import file.
- `variant="dropzone"` is a large drop area; `variant="button"` is a "Select" button with the same checks.
- Not for a long-running, resumable transfer or a gallery with reordering; build those on the file list parts (`FileCard`, `FilePreview`) or on `react-dropzone` directly.

## Minimal example

```tsx
"use client";
import { FileUploader } from "@ayasofyazilim-clomerce/ui/custom/file-uploader";

export function Avatar() {
  return (
    <FileUploader
      variant="dropzone"
      accept={{ "image/png": [".png"], "image/jpeg": [".jpeg", ".jpg"] }}
      maxSize={1024 * 1024 * 2}
      onUpload={async (files) => {
        await sendToServer(files[0]);
      }}
    />
  );
}
```

## Props

| Prop | Type | Default | Notes |
| --- | --- | --- | --- |
| `variant` | `"dropzone"` or `"button"` | required | `"button"` also takes `children` (rendered under the row) and `headerChildren` (beside the label). |
| `value` / `onValueChange` | `FileWithPath[]` / `(files) => void` | uncontrolled | The picked files. |
| `onUpload` | `(files: File[]) => Promise<void>` | none | Called with the picked files; the uploader shows loading, success and error toasts and empties the list on success. |
| `progresses` | `Record<string, number>` | none | A percentage per file name, shown on its card. |
| `accept` | `{ [mimeType]: string[] }` | `{ "image/*": [] }` | MIME types, each with its extensions. |
| `maxSize` | `number` (bytes) | `2097152` (2 MB) | |
| `maxFileCount` | `number` | `1` | |
| `multiple` | `boolean` | `false` | Lets the picker select several files and shows the "Files" list, as `maxFileCount` above 1 does. With `maxFileCount` 1, dropping more than one file rejects them all. |
| `disabled` | `boolean` | `false` | Turns the whole uploader off. An uploader that holds `maxFileCount` files stops taking more by itself, and its files stay removable. |
| `name` | `string` | none | Mirrors the picked files into a hidden file input of this name, for a form post. |
| `label`, `description` | `ReactNode` | none | A header next to the picker. |
| `showFileList` | `boolean` | `true` | |
| `fileCardRenderer` | `(props: FileCardProps) => ReactNode` | `FileCard` | Draws each picked file. |
| `classNames` | `{ container, collapsible, dropzoneContainer, dropzone, fileList, header, collapsibleContent }` | none | Slot overrides. |
| `t` | `FileUploaderTranslations` | English | Every text, below. |

## Texts

Every text is a key of `t`; a key you leave out keeps its English default. A key's `{0}` and `{1}` are replaced in order.

| Key | Default | Placeholders |
| --- | --- | --- |
| `FileUploader.Files` | `Files` | The button that opens the list of several files. |
| `FileUploader.Select` | `Select` | The button variant's button. |
| `FileUploader.DropTheFilesHere` | `Drop the files here` | |
| `FileUploader.DragAndDropFilesHere` | `Drag'n drop files here, or click to select files` | |
| `FileUploader.CanUploadSingle` | `You can upload one file (up to {0})` | `{0}` the size limit. |
| `FileUploader.YouCanUpload{0}files{1}each` | `You can upload {0} files (up to {1} each)` | `{0}` the count, `{1}` the size limit. |
| `FileUploader.CannotUploadMoreThanOne` | `Cannot upload more than 1 file at a time` | |
| `FileUploader.CannotUploadMoreThan{0}` | `Cannot upload more than {0} files` | `{0}` the count. |
| `FileUploader.RejectedFile{0}` | `File {0} was rejected: {1}` | `{0}` the file name, `{1}` the reasons. |
| `FileUploader.Error.FileInvalidType{0}` | `File type must be one of {0}` | `{0}` the accepted extensions, comma separated; an `accept` entry without extensions, or with a wildcard type such as `image/*`, also shows its MIME type. |
| `FileUploader.Error.FileTooLarge{0}` | `File is larger than {0}` | `{0}` the size limit. |
| `FileUploader.Uploading{0}` | `Uploading {0}...` | `{0}` the count text below. |
| `FileUploader.{0}Uploaded` | `{0} uploaded` | `{0}` the count text below. |
| `FileUploader.FailedToUpload{0}` | `Failed to upload {0}` | `{0}` the count text below. |
| `FileUploader.OneFile` | `1 file` | The count text for one file. |
| `FileUploader.{0}Files` | `{0} files` | The count text for several files; `{0}` the count. |
| `FileUploader.Remove{0}` | `Remove {0}` | `{0}` the file name; the remove button's accessible name. |
| `FileUploader.Bytes`, `KB`, `MB`, `GB`, `TB` | `Bytes`, `KB`, `MB`, `GB`, `TB` | The units of the sizes above. |

### Why a file was rejected

A file the checks turn away gets one toast of its own: `FileUploader.RejectedFile{0}` with the file name and the reasons. The reasons come from the codes `react-dropzone` raises, each in the uploader's own texts, so the whole toast follows the language of `t`:

| Code | Reason | Text |
| --- | --- | --- |
| `file-invalid-type` | The type is not in `accept`. | `FileUploader.Error.FileInvalidType{0}` |
| `file-too-large` | The file is over `maxSize`. | `FileUploader.Error.FileTooLarge{0}` |
| `too-many-files` | More files were dropped than `maxFileCount` allows. All of them are rejected. | `FileUploader.CannotUploadMoreThanOne` when `maxFileCount` is 1, otherwise `FileUploader.CannotUploadMoreThan{0}` |

A file can fail more than one check, for example a wrong type that is also too large; its reasons are joined with a comma. Any other code keeps `react-dropzone`'s own English message. The uploader sets no minimum size and no custom validator, so today that only covers codes a future version of `react-dropzone` adds.

`getRejectionReason(errors, { t, accept, maxSize, maxFileCount })` is the function behind the reasons, exported for an app that builds its own toast from `react-dropzone`'s rejections.

## Common mistakes

- Passing only `RejectedFile{0}` and expecting the reasons to follow. The reasons are the `FileUploader.Error.*` texts and the two `CannotUploadMoreThan` texts; translate those too.
- Writing a reason as a full sentence. It sits after a colon inside `FileUploader.RejectedFile{0}`, so a clause reads best.
- Calling `onUpload` for a list that was not checked. `onUpload` runs on the files that passed `accept`, `maxSize` and `maxFileCount`; check anything else (image size, content) in the function itself.
