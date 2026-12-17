/** What an attachment list accepts. */
export interface AttachmentRules {
  /** The most files the list holds. */
  maxFiles: number;
  /** The largest a file may be, in bytes. */
  maxBytes: number;
  /**
   * The MIME types a file may have: an exact type (`"image/png"`) or a family (`"image/*"`). `"*"` and `"*\/*"` accept
   * any type. A file with no type is accepted only by those two.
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
    if (!matchesAcceptedType(file.type, rules.accept)) {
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
