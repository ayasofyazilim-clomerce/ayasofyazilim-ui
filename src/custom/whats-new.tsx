"use client";

import * as React from "react";
import {
  CheckCheck,
  type LucideIcon,
  Megaphone,
  Sparkles,
  TrendingUp,
  Wrench,
} from "lucide-react";
import { Badge } from "@ayasofyazilim-clomerce/ui/components/badge";
import { Button } from "@ayasofyazilim-clomerce/ui/components/button";
import {
  Timeline,
  TimelineGroup,
  TimelineGroupTitle,
  TimelineIndicator,
  TimelineItem,
  TimelineSeparator,
  type TimelineTone,
} from "@ayasofyazilim-clomerce/ui/custom/timeline";
import { fillTemplate } from "@ayasofyazilim-clomerce/ui/lib/fill-template";
import { formatToLocalizedDate } from "@ayasofyazilim-clomerce/ui/lib/format-date";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import {
  countWhatsNewKinds,
  groupWhatsNew,
  WHATS_NEW_KINDS,
  WHATS_NEW_NEXT,
  type WhatsNewEntry,
  type WhatsNewKind,
  type WhatsNewRelease,
} from "@ayasofyazilim-clomerce/ui/lib/whats-new";

export interface WhatsNewLabels {
  /** The heading of the whole list. */
  title: string;
  /** Under the heading. An empty text leaves the line out. */
  description: string;
  /** A released version's heading: `{0}` is its version. */
  version: string;
  /** The heading of the entries that are in no release yet. */
  next: string;
  /** Under that heading, where a release's day would be. */
  nextNote: string;
  /** Names the counts by kind next to a version's heading, for screen readers. */
  summary: string;
  /** Shown when there is no entry to list. */
  empty: string;
  /** The badge of an entry the user has not read. Shown only when the app gives `readIds`. */
  unread: string;
  /** The button that marks every entry read. Shown only when the app gives `onRead` and something is unread. */
  markAllRead: string;
  /** The word for each kind, on its chips. */
  kinds: Record<WhatsNewKind, string>;
}

/** Any of the labels; the rest stay English. */
export type WhatsNewLabelsInput = Partial<Omit<WhatsNewLabels, "kinds">> & {
  kinds?: Partial<WhatsNewLabels["kinds"]>;
};

const DEFAULT_LABELS: WhatsNewLabels = {
  title: "What's new",
  description: "What changed in each version, newest first.",
  version: "Version {0}",
  next: "Next version",
  nextNote: "Already live; listed under a version number when it is released.",
  summary: "Changes by kind",
  empty: "Nothing new yet.",
  unread: "Unread",
  markAllRead: "Mark all as read",
  kinds: { new: "New", improved: "Improved", fixed: "Fixed" },
};

/**
 * Each kind's colour and icon. The indicator carries the colour on a solid
 * fill; the chip keeps its word in the foreground colour, so it stays
 * readable on the lighter tones in both themes.
 */
const KINDS: Record<
  WhatsNewKind,
  { tone: TimelineTone; Icon: LucideIcon; chip: string; dot: string }
> = {
  new: {
    tone: "success",
    Icon: Sparkles,
    chip: "border-success/40 bg-success/10 dark:bg-success/20",
    dot: "bg-success",
  },
  improved: {
    tone: "info",
    Icon: TrendingUp,
    chip: "border-info/40 bg-info/10 dark:bg-info/20",
    dot: "bg-info",
  },
  fixed: {
    tone: "warning",
    Icon: Wrench,
    chip: "border-warning/50 bg-warning/15 dark:bg-warning/20",
    dot: "bg-warning",
  },
};

type HeadingLevel = 1 | 2 | 3 | 4 | 5;

function KindChip({
  kind,
  label,
  children,
}: {
  kind: WhatsNewKind;
  label: string;
  children?: React.ReactNode;
}) {
  return (
    <Badge
      className={cn("text-foreground gap-1.5", KINDS[kind].chip)}
      data-kind={kind}
      data-slot="whats-new-kind"
      variant="outline"
    >
      <span
        aria-hidden="true"
        className={cn("size-1.5 rounded-full", KINDS[kind].dot)}
      />
      {label}
      {children}
    </Badge>
  );
}

function Entry({
  entry,
  labels,
  unread,
}: {
  entry: WhatsNewEntry;
  labels: WhatsNewLabels;
  unread: boolean;
}) {
  // Entries from untyped JSON can carry any kind: one it does not know looks
  // like an entry with none.
  const kind =
    entry.kind && WHATS_NEW_KINDS.includes(entry.kind) ? entry.kind : undefined;
  const { tone, Icon } = kind
    ? KINDS[kind]
    : { tone: "muted" as const, Icon: Megaphone };
  const hasChips = unread || Boolean(kind) || Boolean(entry.area);

  return (
    <TimelineItem
      className="group-data-[orientation=vertical]/timeline:not-last:pb-6"
      data-slot="whats-new-entry"
      data-unread={unread || undefined}
      role="listitem"
    >
      <TimelineIndicator tone={tone}>
        <Icon />
      </TimelineIndicator>
      <TimelineSeparator className="bg-border" />
      {hasChips ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {unread ? (
            <Badge data-slot="whats-new-unread">{labels.unread}</Badge>
          ) : null}
          {kind ? <KindChip kind={kind} label={labels.kinds[kind]} /> : null}
          {entry.area ? (
            <Badge data-slot="whats-new-area" variant="gray">
              {entry.area}
            </Badge>
          ) : null}
        </div>
      ) : null}
      <p
        className={cn(
          "text-foreground m-0 text-sm leading-relaxed",
          hasChips && "mt-1",
        )}
        data-slot="whats-new-title"
      >
        {entry.title}
      </p>
      {entry.body ? (
        <div
          className="text-muted-foreground text-sm leading-relaxed"
          data-slot="whats-new-body"
        >
          {entry.body}
        </div>
      ) : null}
    </TimelineItem>
  );
}

export interface WhatsNewProps
  extends Omit<React.ComponentProps<"section">, "children"> {
  /** The entries, newest first, with their words written for the reader. */
  entries: readonly WhatsNewEntry[];
  /** The released versions, newest first. An entry's `version` names one, or is `WHATS_NEW_NEXT`. */
  releases: readonly WhatsNewRelease[];
  /** Replaces any of the English labels. */
  labels?: WhatsNewLabelsInput;
  /** The locale a release's day is written in, such as `"tr"`. Defaults to `"en"`. */
  locale?: string;
  /** The level of the list's heading; each version's heading is one below it. Defaults to 2. */
  headingLevel?: HeadingLevel;
  /**
   * The ids of the entries the user has read. Give it to mark the others
   * unread; leave it out and the list keeps no read state. The app stores it.
   */
  readIds?: readonly string[];
  /**
   * Called by the "Mark all as read" button with the id of every entry in the
   * list, so the app can add them to its stored `readIds`. Merge, do not
   * replace: a list that shows some entries reports only those. The button
   * shows only with `readIds` and at least one unread entry.
   */
  onRead?: (ids: string[]) => void;
}

/**
 * What changed for the users: the entries under each version, newest first,
 * each with its line and, when given, its kind and its part of the app.
 * Entries not yet in a release come first. Optionally marks the entries the user has not read.
 * It holds no state: the app gives the entries, the releases and what was
 * read, and stores what `onRead` reports. Built on the `Timeline` parts.
 */
function WhatsNew({
  entries,
  releases,
  labels: labelsInput,
  locale = "en",
  headingLevel = 2,
  readIds,
  onRead,
  className,
  ...props
}: WhatsNewProps) {
  const labels: WhatsNewLabels = {
    ...DEFAULT_LABELS,
    ...labelsInput,
    kinds: { ...DEFAULT_LABELS.kinds, ...labelsInput?.kinds },
  };
  const Title = `h${headingLevel}` as const;
  const VersionTitle = `h${headingLevel + 1}` as `h${2 | 3 | 4 | 5 | 6}`;
  const titleId = React.useId();
  const titleRef = React.useRef<HTMLHeadingElement>(null);

  const groups = groupWhatsNew(entries, releases);
  const shown = groups.flatMap((group) => group.entries);
  const read = readIds ? new Set(readIds) : null;
  const isUnread = (entry: WhatsNewEntry) =>
    read !== null && !read.has(entry.id);
  const anyUnread = shown.some(isUnread);

  const day = (date: string) =>
    formatToLocalizedDate({
      localization: { lang: locale, locale, timeZone: "UTC" },
      date,
      dateOptions: { day: "numeric", month: "long", year: "numeric" },
      timeZone: "UTC",
    });

  return (
    <section
      aria-labelledby={titleId}
      className={cn("flex min-w-0 flex-col gap-6", className)}
      data-slot="whats-new"
      {...props}
    >
      <header className="from-info/15 via-card to-success/15 rounded-xl border bg-linear-to-br p-5 sm:p-6">
        <div className="flex flex-wrap items-start gap-3">
          <span
            aria-hidden="true"
            className="bg-primary text-primary-foreground flex size-10 shrink-0 items-center justify-center rounded-lg"
          >
            <Megaphone className="size-5" />
          </span>
          {/* The basis lets the button wrap below on a narrow screen rather than squeeze the words. */}
          <div className="flex min-w-0 flex-1 basis-56 flex-col gap-1">
            <Title
              // "Mark all as read" moves focus here; the ring shows it to the keyboard.
              className="text-foreground focus-visible:ring-ring m-0 rounded-sm text-xl font-semibold tracking-tight outline-none focus-visible:ring-2"
              id={titleId}
              ref={titleRef}
              tabIndex={-1}
            >
              {labels.title}
            </Title>
            {labels.description ? (
              <p className="text-muted-foreground m-0 text-sm">
                {labels.description}
              </p>
            ) : null}
          </div>
          {onRead && anyUnread ? (
            <Button
              data-slot="whats-new-mark-all-read"
              onClick={() => {
                onRead(shown.map((entry) => entry.id));
                // The button goes once nothing is unread; keep the keyboard
                // in the list rather than losing it to the page.
                titleRef.current?.focus();
              }}
              size="sm"
              type="button"
              variant="outline"
            >
              <CheckCheck aria-hidden="true" />
              {labels.markAllRead}
            </Button>
          ) : null}
        </div>
      </header>
      {groups.length === 0 ? (
        <p
          className="text-muted-foreground m-0 rounded-xl border border-dashed p-6 text-center text-sm"
          data-slot="whats-new-empty"
        >
          {labels.empty}
        </p>
      ) : (
        groups.map((group) => {
          const counts = countWhatsNewKinds(group.entries);
          const kinds = WHATS_NEW_KINDS.filter((kind) => counts[kind] > 0);
          const next = group.version === WHATS_NEW_NEXT;
          return (
            <TimelineGroup
              className="bg-card text-card-foreground rounded-xl border p-5 sm:p-6"
              data-slot="whats-new-version"
              data-version={group.version}
              key={group.version}
            >
              <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                <div className="flex flex-col gap-0.5">
                  <TimelineGroupTitle asChild className="m-0 text-base">
                    <VersionTitle>
                      {next
                        ? labels.next
                        : fillTemplate(labels.version, group.version)}
                    </VersionTitle>
                  </TimelineGroupTitle>
                  {next ? (
                    <p className="text-muted-foreground m-0 text-sm">
                      {labels.nextNote}
                    </p>
                  ) : group.date ? (
                    <time
                      className="text-muted-foreground text-sm"
                      dateTime={group.date}
                    >
                      {day(group.date)}
                    </time>
                  ) : null}
                </div>
                {kinds.length > 0 ? (
                  // `list-none` takes the list's role away in some screen readers: it is put back.
                  <ul
                    aria-label={labels.summary}
                    className="m-0 flex list-none flex-wrap gap-1.5 p-0"
                    data-slot="whats-new-summary"
                    role="list"
                  >
                    {kinds.map((kind) => (
                      <li key={kind}>
                        <KindChip kind={kind} label={labels.kinds[kind]}>
                          <span className="font-semibold tabular-nums">
                            {/* Read as "New: 3", not "New3". */}
                            <span className="sr-only">: </span>
                            {counts[kind]}
                          </span>
                        </KindChip>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
              <Timeline indicatorSize="lg" role="list">
                {group.entries.map((entry) => (
                  <Entry
                    entry={entry}
                    key={entry.id}
                    labels={labels}
                    unread={isUnread(entry)}
                  />
                ))}
              </Timeline>
            </TimelineGroup>
          );
        })
      )}
    </section>
  );
}

export { WhatsNew };
export type {
  WhatsNewEntry,
  WhatsNewKind,
  WhatsNewRelease,
} from "@ayasofyazilim-clomerce/ui/lib/whats-new";
