// No "use client": an app's entries file, its tests and its server pages call
// these helpers too, and every export of a client module reaches a server
// component as a reference it cannot call.

import type { ReactNode } from "react";

/** What kind of change an entry is. Each kind has its own colour, icon and word. */
export type WhatsNewKind = "new" | "improved" | "fixed";

/** The kinds in the order they are counted and listed. */
export const WHATS_NEW_KINDS: readonly WhatsNewKind[] = [
  "new",
  "improved",
  "fixed",
];

/**
 * The version of an entry that is live but in no release yet. A release
 * replaces it with the release's version.
 */
export const WHATS_NEW_NEXT = "next";

/** A released version and the day it was released. */
export interface WhatsNewRelease {
  /** As the app writes it, such as `"1.4.0"`. */
  version: string;
  /** A calendar day, `YYYY-MM-DD`. It is shown as written, in every time zone. */
  date: string;
}

/**
 * What the helpers need of an entry. An app's own entries (with ids that name
 * its translations, say) fit it as they are.
 */
export interface WhatsNewItem {
  /** Unique in the list. */
  id: string;
  /** The release it shipped in, or `WHATS_NEW_NEXT` until it is in one. */
  version: string;
  kind?: WhatsNewKind;
}

/** An entry as `WhatsNew` shows it: the item, with its words written for the reader. */
export interface WhatsNewEntry extends WhatsNewItem {
  /** The line that says what changed. Text or React nodes; an HTML string is shown as text. */
  title: ReactNode;
  /** More about it, under the line. */
  body?: ReactNode;
  /** The part of the app it is about, shown as a chip. */
  area?: ReactNode;
}

/** The entries of one version, with the day it was released. */
export interface WhatsNewGroup<T extends WhatsNewItem = WhatsNewItem> {
  version: string;
  /** The release's day; none for `WHATS_NEW_NEXT`. */
  date?: string;
  entries: T[];
}

/**
 * The entries under their version: the ones not yet released first, then
 * each release in the order given (newest first). The entries keep their
 * order. A version with no entries is left out, and so is an entry whose
 * version is neither `WHATS_NEW_NEXT` nor a release.
 */
export function groupWhatsNew<T extends WhatsNewItem>(
  entries: readonly T[],
  releases: readonly WhatsNewRelease[],
): WhatsNewGroup<T>[] {
  const groups: WhatsNewGroup<T>[] = [
    { version: WHATS_NEW_NEXT, entries: [] },
    ...releases.map((release) => ({
      version: release.version,
      date: release.date,
      entries: [] as T[],
    })),
  ];
  for (const entry of entries) {
    groups
      .find((group) => group.version === entry.version)
      ?.entries.push(entry);
  }
  return groups.filter((group) => group.entries.length > 0);
}

/**
 * How many entries there are of each kind. An entry with no kind, or with a
 * kind not in `WHATS_NEW_KINDS` (untyped JSON can carry any), is not counted.
 */
export function countWhatsNewKinds(
  entries: readonly Pick<WhatsNewItem, "kind">[],
): Record<WhatsNewKind, number> {
  const counts: Record<WhatsNewKind, number> = {
    new: 0,
    improved: 0,
    fixed: 0,
  };
  for (const entry of entries) {
    if (entry.kind && WHATS_NEW_KINDS.includes(entry.kind)) {
      counts[entry.kind] += 1;
    }
  }
  return counts;
}

/**
 * The version of the newest release that has an entry, from releases listed
 * newest first. An app can check that its package version matches it.
 */
export function latestWhatsNewVersion(
  entries: readonly Pick<WhatsNewItem, "version">[],
  releases: readonly WhatsNewRelease[],
): string | undefined {
  return releases.find((release) =>
    entries.some((entry) => entry.version === release.version),
  )?.version;
}

/**
 * The entries the user has not read: those whose id is not in `readIds`, in
 * their order. An app shows their count on its own link or button.
 *
 * Pass the same `releases` as to the list: then only the entries the list
 * shows are counted, and an entry it leaves out (its version is neither
 * `WHATS_NEW_NEXT` nor a release) cannot keep the count up after "Mark all as
 * read", which reports only the listed ids.
 */
export function unreadWhatsNew<T extends Pick<WhatsNewItem, "id" | "version">>(
  entries: readonly T[],
  readIds: readonly string[],
  releases?: readonly WhatsNewRelease[],
): T[] {
  const read = new Set(readIds);
  const versions = releases
    ? new Set([WHATS_NEW_NEXT, ...releases.map((release) => release.version)])
    : null;
  return entries.filter(
    (entry) =>
      !read.has(entry.id) && (versions === null || versions.has(entry.version)),
  );
}
