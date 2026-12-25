"use client";

import * as React from "react";
import { Button } from "@ayasofyazilim-clomerce/ui/components/button";
import {
  Timeline,
  TimelineContent,
  TimelineDate,
  TimelineGroup,
  TimelineGroupTitle,
  TimelineHeader,
  TimelineIndicator,
  TimelineItem,
  TimelineSeparator,
} from "@ayasofyazilim-clomerce/ui/custom/timeline";
import {
  groupChangesByDay,
  type ChangeListDatedEntry,
  type ChangeListDay,
  type ChangeListEntry,
  type ChangeListField,
  type ChangeListFirstValue,
} from "@ayasofyazilim-clomerce/ui/lib/change-list-days";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";

export interface ChangeListTexts {
  /** Shown when there are no entries. */
  empty: string;
  /** The word for a value that is not set. */
  emptyValue: string;
  showFirstValues: string;
  hideFirstValues: string;
  /** The toggle of an entry's `earlierText`, closed. */
  showEarlierText: string;
  /** The toggle of an entry's `earlierText`, open. */
  hideEarlierText: string;
  /** Read out before an old value, for screen readers. */
  previousValue: string;
  /** Read out before a new value, for screen readers. */
  newValue: string;
}

const DEFAULT_TEXTS: ChangeListTexts = {
  empty: "No changes yet.",
  emptyValue: "empty",
  showFirstValues: "Show first values",
  hideFirstValues: "Hide first values",
  showEarlierText: "Show earlier text",
  hideEarlierText: "Hide earlier text",
  previousValue: "Previous value",
  newValue: "New value",
};

/** A value that wraps and keeps the line breaks of a multi-line field. */
const VALUE = "min-w-0 break-words whitespace-pre-line";

/**
 * Whether an optional node of an entry has anything to show: `false`, `true`, `null`, `undefined`, `""` and an empty
 * list draw nothing, so they count as empty. Zero is a number the app meant.
 */
function hasNode(node: React.ReactNode): boolean {
  if (typeof node === "string") return node !== "";
  return React.Children.toArray(node).length > 0;
}

function Value({
  value,
  emptyValue,
  className,
}: {
  value: string | null;
  emptyValue: string;
  className?: string;
}) {
  if (value === null || value === "") {
    return (
      <span className="text-muted-foreground italic">{emptyValue}</span>
    );
  }
  return <span className={cn(VALUE, className)}>{value}</span>;
}

function FieldRow({
  field,
  texts,
}: {
  field: ChangeListField;
  texts: ChangeListTexts;
}) {
  return (
    <div
      data-slot="change-list-field"
      className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5"
    >
      <dt className="text-muted-foreground shrink-0">{field.label}</dt>
      <dd className="m-0 flex min-w-0 flex-wrap items-baseline gap-x-2">
        <del className="min-w-0 no-underline">
          <span className="sr-only">{texts.previousValue}: </span>
          <Value
            className="text-muted-foreground line-through"
            emptyValue={texts.emptyValue}
            value={field.from}
          />
        </del>
        <span aria-hidden="true" className="text-muted-foreground">
          →
        </span>
        <ins className="min-w-0 no-underline">
          <span className="sr-only">{texts.newValue}: </span>
          <Value
            className="text-foreground font-medium"
            emptyValue={texts.emptyValue}
            value={field.to}
          />
        </ins>
      </dd>
    </div>
  );
}

function FirstValueRow({
  item,
  emptyValue,
}: {
  item: ChangeListFirstValue;
  emptyValue: string;
}) {
  return (
    <div
      data-slot="change-list-first-value"
      className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5"
    >
      <dt className="text-muted-foreground shrink-0">{item.label}</dt>
      <dd className="m-0 min-w-0">
        <Value emptyValue={emptyValue} value={item.value} />
      </dd>
    </div>
  );
}

function EntryBody({
  entry,
  texts,
}: {
  entry: ChangeListEntry;
  texts: ChangeListTexts;
}) {
  const [open, setOpen] = React.useState(false);
  const regionId = React.useId();
  const [earlierOpen, setEarlierOpen] = React.useState(false);
  const earlierId = React.useId();
  const fields = entry.fields ?? [];
  const firstValues = entry.firstValues ?? [];
  const hasFold = firstValues.length > 0;
  const hasEarlier = hasNode(entry.earlierText);
  const hasActions = hasNode(entry.actions);

  return (
    <TimelineContent className="flex flex-col gap-1">
      {fields.length > 0 ? (
        <dl className="m-0 flex flex-col gap-0.5">
          {fields.map((field, index) => (
            <FieldRow field={field} key={`${field.label}-${index}`} texts={texts} />
          ))}
        </dl>
      ) : null}
      {entry.detail ? (
        <p
          className={cn("text-foreground m-0", VALUE)}
          data-slot="change-list-detail"
        >
          {entry.detail}
        </p>
      ) : null}
      {entry.summary || hasFold || hasEarlier ? (
        // A paragraph, as it always was, whether or not the entry has actions: this element must keep its type, or
        // React mounts it anew when the actions come or go and a focused toggle loses its focus.
        <p
          className={cn(
            "m-0 flex flex-wrap items-center gap-x-2",
            hasEarlier && "gap-y-1",
          )}
        >
          {entry.summary ? <span>{entry.summary}</span> : null}
          {hasFold ? (
            <>
              {entry.summary ? (
                <span aria-hidden="true">·</span>
              ) : null}
              <Button
                aria-controls={regionId}
                aria-expanded={open}
                className="h-auto p-0"
                data-slot="change-list-fold"
                onClick={() => setOpen((value) => !value)}
                size="sm"
                type="button"
                variant="link"
              >
                {open ? texts.hideFirstValues : texts.showFirstValues}
              </Button>
            </>
          ) : null}
          {hasEarlier ? (
            <>
              {entry.summary || hasFold ? (
                <span aria-hidden="true">·</span>
              ) : null}
              <Button
                aria-controls={earlierId}
                aria-expanded={earlierOpen}
                className="h-auto p-0"
                data-slot="change-list-earlier-fold"
                onClick={() => setEarlierOpen((value) => !value)}
                size="sm"
                type="button"
                variant="link"
              >
                {earlierOpen ? texts.hideEarlierText : texts.showEarlierText}
              </Button>
            </>
          ) : null}
        </p>
      ) : null}
      {hasFold ? (
        <dl
          className="m-0 flex flex-col gap-0.5"
          hidden={!open}
          id={regionId}
        >
          {firstValues.map((item, index) => (
            <FirstValueRow
              emptyValue={texts.emptyValue}
              item={item}
              key={`${item.label}-${index}`}
            />
          ))}
        </dl>
      ) : null}
      {hasEarlier ? (
        // A div, not a paragraph: a node may hold block elements.
        <div
          className={cn("text-foreground m-0", VALUE)}
          data-slot="change-list-earlier-text"
          hidden={!earlierOpen}
          id={earlierId}
        >
          {entry.earlierText}
        </div>
      ) : null}
      {hasActions ? (
        // The last row of the entry, after the folds' content, a div: the app's buttons may hold more than inline
        // text.
        <div
          className="flex flex-wrap items-center gap-2"
          data-slot="change-list-actions"
        >
          {entry.actions}
        </div>
      ) : null}
    </TimelineContent>
  );
}

export interface ChangeListProps extends React.HTMLAttributes<HTMLDivElement> {
  /**
   * The days to list, in the order to show them (newest first, say). When given, even empty, it is what the list shows
   * and `entries` is ignored.
   */
  days?: ChangeListDay[];
  /**
   * The entries not yet under days, each with the moment it happened in `dateTime`. The list puts them under a heading
   * per calendar day in `timeZone`, newest first, with `groupChangesByDay`. For other heading or time formats, call
   * `groupChangesByDay` yourself and pass `days`.
   */
  entries?: readonly ChangeListDatedEntry[];
  /** For `entries`: the IANA zone whose days they go under (`Europe/Istanbul`). Default: the runtime's own. */
  timeZone?: string;
  /** For `entries`: the locale the headings and times are written for (`tr-TR`). Default: the runtime's own. */
  locale?: string;
  /** Replaces the English defaults, one text at a time. */
  texts?: Partial<ChangeListTexts>;
  /** The heading level of a day's heading. Default 3. */
  headingLevel?: 2 | 3 | 4 | 5;
  /** Rendered under the list, such as a count and a pager. Also under the empty text. */
  footer?: React.ReactNode;
}

/**
 * A change history: who changed what and when, one entry per save under a
 * heading per day, the old value struck through next to the new one. It knows
 * nothing about where the entries come from; pass them already written for the
 * reader, with the texts: grouped as `days`, or as `entries` with their moments,
 * which it groups by day in `timeZone`. Built on the `Timeline` parts.
 */
function ChangeList({
  days: daysProp,
  entries,
  timeZone,
  locale,
  texts: textOverrides,
  headingLevel = 3,
  footer,
  className,
  ...props
}: ChangeListProps) {
  const texts = { ...DEFAULT_TEXTS, ...textOverrides };
  const Heading = `h${headingLevel}` as const;
  const days = React.useMemo(
    () => daysProp ?? groupChangesByDay(entries ?? [], { timeZone, locale }),
    [daysProp, entries, timeZone, locale],
  );

  return (
    <div
      data-slot="change-list"
      className={cn("flex min-w-0 flex-col gap-4 text-sm", className)}
      {...props}
    >
      {days.length === 0 ? (
        <p className="text-muted-foreground m-0" data-slot="change-list-empty">
          {texts.empty}
        </p>
      ) : (
        days.map((day) => (
          <TimelineGroup key={day.id}>
            <TimelineGroupTitle asChild>
              <Heading>
                {day.dateTime ? (
                  <time dateTime={day.dateTime}>{day.heading}</time>
                ) : (
                  day.heading
                )}
              </Heading>
            </TimelineGroupTitle>
            <Timeline role="list">
              {day.entries.map((entry) => (
                <TimelineItem
                  className="group-data-[orientation=vertical]/timeline:not-last:pb-4"
                  key={entry.id}
                  role="listitem"
                >
                  <TimelineIndicator tone={entry.tone} />
                  <TimelineSeparator />
                  <TimelineHeader className="flex flex-wrap items-baseline gap-x-2">
                    <span className="min-w-0 break-words">
                      <span className="text-foreground font-medium">
                        {entry.who}
                      </span>{" "}
                      {entry.action}
                      {hasNode(entry.badge) ? (
                        <>
                          {" "}
                          <span data-slot="change-list-badge">{entry.badge}</span>
                        </>
                      ) : null}
                    </span>
                    <TimelineDate asChild className="mb-0 ms-auto">
                      <time dateTime={entry.dateTime}>{entry.time}</time>
                    </TimelineDate>
                  </TimelineHeader>
                  <EntryBody entry={entry} texts={texts} />
                </TimelineItem>
              ))}
            </Timeline>
          </TimelineGroup>
        ))
      )}
      {footer}
    </div>
  );
}

export { ChangeList, groupChangesByDay };
export type {
  ChangeListDatedEntry,
  ChangeListDay,
  ChangeListEntry,
  ChangeListField,
  ChangeListFirstValue,
};
export type { GroupChangesByDayOptions } from "@ayasofyazilim-clomerce/ui/lib/change-list-days";
