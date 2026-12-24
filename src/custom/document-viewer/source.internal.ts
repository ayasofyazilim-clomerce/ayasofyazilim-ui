import { useEffect, useMemo, useRef, useState } from "react";
import type { DocumentRenderer, DocumentType } from "./types";

const OFFICE = "application/vnd.openxmlformats-officedocument.";

/** One name for each type, then the MIME type we give it, then its other names. */
const TYPES: [name: string, mime: string, ...others: string[]][] = [
  ["pdf", "application/pdf"],
  ["jpg", "image/jpeg", "jpeg", "image/jpg", "image/pjpeg"],
  ["png", "image/png"],
  ["gif", "image/gif"],
  ["webp", "image/webp"],
  ["bmp", "image/bmp", "image/x-ms-bmp"],
  ["svg", "image/svg+xml"],
  ["txt", "text/plain"],
  ["csv", "text/csv"],
  ["html", "text/html", "htm", "text/htm"],
  ["doc", "application/msword"],
  ["docx", `${OFFICE}wordprocessingml.document`],
  ["xls", "application/vnd.ms-excel"],
  ["xlsx", `${OFFICE}spreadsheetml.sheet`],
  ["ppt", "application/vnd.ms-powerpoint"],
  ["pptx", `${OFFICE}presentationml.presentation`],
];
const NAME_OF = new Map(
  TYPES.flatMap((names) => names.map((name) => [name, names[0]] as const))
);
const MIME_OF = new Map(TYPES.map(([name, mime]) => [name, mime] as const));

/** They say only that it is a file. */
const GENERIC = ["", "application/octet-stream", "binary/octet-stream"];

/** An address that ends in one of these names the page that sends the file, not the file. */
const SERVER_PAGES = ["php", "asp", "aspx", "ashx", "jsp", "do", "cgi"];

/** `application/pdf; x=y`, `.PDF` and `pdf` are all `pdf`. */
export function typeName(type: string): string {
  const [bare = ""] = type.split(";");
  const name = bare.trim().toLowerCase().replace(/^\./, "");
  return NAME_OF.get(name) ?? name;
}

function extensionOf(path: string | undefined): string {
  return /\.([^./\\]+)$/.exec(path ?? "")?.[1] ?? "";
}

function pathOf(uri: string): string {
  return /^(data|blob):/i.test(uri) ? "" : uri.replace(/[?#].*$/s, "");
}

const PERCENT_CODES = /((?:%[0-9a-f]{2})+)/i;
const charsOf = (codes: string) =>
  codes.replace(/%([0-9a-f]{2})/gi, (_, hex: string) =>
    String.fromCharCode(parseInt(hex, 16))
  );
const bytesOf = (binary: string) =>
  Uint8Array.from(binary, (char) => char.charCodeAt(0));

/**
 * Without `fetch`: a strict `connect-src` blocks that for `data:` addresses. As
 * browsers do, a `%` that starts no code stays, and codes may be any bytes.
 */
function decodeDataUri(uri: string): Blob {
  const comma = uri.indexOf(",");
  if (comma < 0) throw new Error("Not a data: address");
  const head = uri.slice("data:".length, comma);
  const body = uri.slice(comma + 1);
  const base64 = /;\s*base64\s*$/i;
  const type = head.replace(base64, "") || "text/plain";
  if (base64.test(head)) {
    return new Blob([bytesOf(atob(charsOf(body)))], { type });
  }
  // With a capturing group, `split` keeps the codes at the odd indexes.
  const parts = body
    .split(PERCENT_CODES)
    .map((part, index) => (index % 2 === 1 ? bytesOf(charsOf(part)) : part));
  return new Blob(parts, { type });
}

const isDataUri = (value: unknown): value is string =>
  typeof value === "string" && /^data:/i.test(value);

/** The file the app already has. `broken`: it has one, and it cannot be read. */
function inlineFile({ uri, fileData }: DocumentType): {
  file?: Blob;
  broken?: boolean;
} {
  const source = fileData ?? (isDataUri(uri) ? uri : undefined);
  if (source === undefined) return {};
  try {
    if (isDataUri(source)) return { file: decodeDataUri(source) };
    return { file: source instanceof Blob ? source : new Blob([source]) };
  } catch {
    return { broken: true };
  }
}

/**
 * An SVG without its MIME type does not load, and storage often names the wrong
 * one. `named` is what the server said: a browser may drop the charset from the
 * type of the `Blob`.
 */
function withType(file: Blob, type: string, named = file.type): Blob {
  const mime = MIME_OF.get(type);
  if (!mime) return file;
  const charset = mime.startsWith("text/")
    ? /charset="?([^";\s]+)/i.exec(named)?.[1]
    : undefined;
  const full = charset ? `${mime};charset=${charset}` : mime;
  return typeName(file.type) === type &&
    (!charset || /charset=/i.test(file.type))
    ? file
    : new Blob([file], { type: full });
}

type Fetched = {
  id: number;
  /** What the server said it is, when nothing else did. */
  type?: string;
  file?: Blob;
  contentType?: string;
  /** The request that failed: for the type, or for the file. */
  failed?: "type" | "file";
};

export type DocumentSource = {
  /** Another one for another document, or for the same one as another type. */
  key: string;
  /** For the name of a download, also of a file that nobody shows. */
  extension?: string;
  /** The file, when the app passed it. */
  inline?: Blob;
} & (
  | { status: "loading" | "unsupported" | "error" }
  | { status: "ready"; renderer: DocumentRenderer; file?: Blob }
);

/** Finds out what the document is and who shows it, and downloads it if they need that. */
export function useDocumentSource(
  document: DocumentType,
  renderers: DocumentRenderer[]
): DocumentSource {
  const { uri, fileType = "", fileName, fileData } = document;

  const [source, setSource] = useState({ id: 0, uri, fileData });
  if (source.uri !== uri || source.fileData !== fileData) {
    setSource({ id: source.id + 1, uri, fileData });
  }
  const { id } = source;
  const [fetched, setFetched] = useState<Fetched>();
  const mine = fetched?.id === id ? fetched : undefined;

  const inline = useMemo(
    () => inlineFile({ uri, fileData }),
    [uri, fileData]
  );
  const hasInline = Boolean(inline.file ?? inline.broken);

  const rendererFor = (type: string) =>
    GENERIC.includes(type)
      ? undefined
      : renderers.find(({ fileTypes }) =>
          fileTypes.some((name) => typeName(name) === type)
        );
  const said = [
    fileType,
    inline.file?.type ?? "",
    extensionOf(fileName),
  ].map(typeName);
  const fromAddress = typeName(extensionOf(pathOf(uri)));
  const candidates = [
    ...said,
    fromAddress,
    typeof fileData === "string" && !isDataUri(fileData) ? "txt" : "",
  ];
  const known = candidates.find(rendererFor);
  const type = known ?? mine?.type;
  const renderer = type === undefined ? undefined : rendererFor(type);
  const load = renderer?.load !== false;

  // An app can name the type after a request failed, and a picture or a PDF
  // needs none.
  const failed =
    (mine?.failed === "type" && !renderer) || (mine?.failed === "file" && load);

  const wanted =
    hasInline || failed
      ? "nothing"
      : renderer
        ? load && !mine?.file
          ? "file"
          : "nothing"
        : GENERIC.includes(typeName(fileType)) && !mine
          ? "type"
          : "nothing";

  // The effect below asks who shows a type once the server has named it.
  const latest = useRef(rendererFor);
  useEffect(() => {
    latest.current = rendererFor;
  });

  // Only the source, the type and `load` start a download, never the list of
  // renderers: an app may build that inline.
  useEffect(() => {
    if (wanted === "nothing") return;
    const controller = new AbortController();
    const { signal } = controller;
    const settle = (next: Omit<Fetched, "id">) => {
      if (signal.aborted) return;
      setFetched((before) => ({
        id,
        type: before?.id === id ? before.type : undefined,
        ...next,
      }));
    };
    (async () => {
      const response = await fetch(uri, { signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const contentType = response.headers.get("content-type") ?? "";
      if (wanted === "type") {
        const named = typeName(contentType);
        const shownBy = latest.current(named);
        if (!shownBy || shownBy.load === false) {
          // Nobody here reads it: don't download the rest.
          response.body?.cancel().catch(() => undefined);
          settle({ type: named });
          return;
        }
        settle({ type: named, file: await response.blob(), contentType });
        return;
      }
      settle({ file: await response.blob(), contentType });
    })().catch(() => settle({ failed: wanted }));
    return () => controller.abort();
  }, [id, uri, wanted]);

  const raw = inline.file ?? mine?.file;
  const named = inline.file ? undefined : mine?.contentType;
  const file = useMemo(
    () => (raw && type !== undefined ? withType(raw, type, named) : raw),
    [raw, type, named]
  );

  const common = {
    key: `${id}:${type ?? ""}`,
    extension:
      known ??
      (SERVER_PAGES.includes(fromAddress) ? said : candidates).find((name) =>
        /^[a-z0-9]{1,8}$/.test(name)
      ),
    inline: inline.file,
  };
  if (inline.broken || failed) return { ...common, status: "error" };
  if (renderer && (file || !load)) {
    return { ...common, status: "ready", renderer, file };
  }
  if (wanted !== "nothing") return { ...common, status: "loading" };
  return { ...common, status: "unsupported" };
}
