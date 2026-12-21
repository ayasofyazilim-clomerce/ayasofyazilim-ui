/** What an attachment list accepts. */
export interface AttachmentRules {
  /** The most files the list holds. */
  maxFiles: number;
  /** The largest a file may be, in bytes. */
  maxBytes: number;
  /**
   * What a file may be. An entry is a MIME type (`"image/png"`), a family (`"image/*"`) or a file extension
   * (`".pdf"`, matched against the end of the file's name, ignoring case): the same entries an `<input accept>` takes.
   * `"*"` and `"*\/*"` accept any type. A file with no type is accepted only by those two or by an extension that
   * matches its name: a browser leaves the type of `.md` and `.log` empty, and gives `.csv` the type of whatever
   * program is installed, so an extension is the reliable way to accept those.
   */
  accept: readonly string[];
}

/** Why a file was turned away: its type, its size, or because the list is full. */
export type AttachmentRejectionReason = "type" | "size" | "count";

export interface AttachmentRejection {
  file: File;
  reason: AttachmentRejectionReason;
}

export interface AttachmentCheck {
  /** The files that may join the list, in the order they came. */
  accepted: File[];
  /** The files that may not, each with the first rule it broke. */
  rejected: AttachmentRejection[];
}

export interface ValidateAttachmentsOptions {
  /**
   * A file of `current` the incoming files take the place of (an edited image). It leaves the count, so a replacement
   * never fills the list, but the incoming file still passes the type and size rules.
   */
  replacing?: File;
}

/** Whether `type` is one of the `accept` patterns. */
export function matchesAcceptedType(
  type: string,
  accept: readonly string[]
): boolean {
  const mime = type.trim().toLowerCase();
  return accept.some((pattern) => {
    const p = pattern.trim().toLowerCase();
    if (p === "*" || p === "*/*") return true;
    if (!mime) return false;
    if (p.endsWith("/*")) return mime.startsWith(p.slice(0, -1));
    return mime === p;
  });
}

/**
 * Whether a file is one of the `accept` entries: by its type like `matchesAcceptedType`, or, for an entry that starts
 * with a dot, by the end of its name. Entries that are only types behave exactly as in `matchesAcceptedType`.
 */
export function matchesAcceptedFile(
  file: Pick<File, "name" | "type">,
  accept: readonly string[]
): boolean {
  const name = file.name.trim().toLowerCase();
  const extensions = accept
    .map((pattern) => pattern.trim().toLowerCase())
    .filter((pattern) => pattern.length > 1 && pattern.startsWith("."));
  if (extensions.some((extension) => name.endsWith(extension))) return true;
  return matchesAcceptedType(file.type, accept);
}

/**
 * Checks files that want to join an attachment list, whichever way they came (a picker, a paste, a drop, a tool or an
 * edit). Each file is checked for its type, then its size, then for room in the list; the first rule it breaks is the
 * reason it is rejected. Pure: it changes nothing, so the caller decides what to show.
 */
export function validateAttachments(
  current: readonly File[],
  incoming: readonly File[],
  rules: AttachmentRules,
  options: ValidateAttachmentsOptions = {}
): AttachmentCheck {
  const kept = options.replacing
    ? current.filter((file) => file !== options.replacing).length
    : current.length;
  let room = Math.max(0, rules.maxFiles - kept);
  const accepted: File[] = [];
  const rejected: AttachmentRejection[] = [];

  for (const file of incoming) {
    if (!matchesAcceptedFile(file, rules.accept)) {
      rejected.push({ file, reason: "type" });
    } else if (file.size > rules.maxBytes) {
      rejected.push({ file, reason: "size" });
    } else if (room <= 0) {
      rejected.push({ file, reason: "count" });
    } else {
      room -= 1;
      accepted.push(file);
    }
  }

  return { accepted, rejected };
}
