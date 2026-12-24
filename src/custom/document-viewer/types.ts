import type { ComponentType } from "react";

export type DocumentType = {
  uri: string;
  /** An extension or a MIME type. Pass it when the address does not tell the truth. */
  fileType?: string;
  fileName?: string;
  /**
   * The file itself; then nothing is downloaded. A string is a `data:` address
   * or, without that, the file's text. Keep the same object between renders: a
   * new one is a new document.
   */
  fileData?: string | ArrayBuffer | Blob;
};

export type DocumentRendererProps = {
  document: DocumentType;
  /**
   * The file. Undefined only for a renderer with `load: false`, when the
   * document has no `fileData`.
   */
  file?: Blob;
};

/** Shows the files of some types. The app's own come before the built-in ones. */
export type DocumentRenderer = {
  /** Extensions without a dot and MIME types, compared without case. */
  fileTypes: string[];
  /** Define it outside render: a new component starts the document again. */
  component: ComponentType<DocumentRendererProps>;
  /** `false`: the viewer does not download the file; use `document.uri`. Default true. */
  load?: boolean;
};
