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
  type TimelineTone,
} from "@ayasofyazilim-clomerce/ui/custom/timeline";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";

/** One field an entry changed: its old and new value, already written for the reader. */
export interface ChangeListField {
  label: string;
  /** The value before. `null`: the field was empty. */
  from: string | null;
  /** The value after. `null`: the field was cleared. */
  to: string | null;
}

/** A value an entry that creates a record started with. It has no old value. */
export interface ChangeListFirstValue {
  label: string;
  value: string | null;
}

export interface ChangeListEntry {
  /** Unique in the list. */
  id: string;
  /** The user's name, or a word such as "System" when there is none. */
  who: string;
  /** What they did, after their name: "changed 2 fields", "added a file". */
  action: string;
  /** The time of day, as the reader should see it. */
  time: string;
  /** A machine-readable time (`2026-03-01T14:12:00Z`) for the `time` element. */
  dateTime?: string;
  /** The indicator's colour. Say what the tone means in `action` too. */
  tone?: TimelineTone;
  /** What changed, old value first. */
  fields?: ChangeListField[];
  /** One line under the fields, such as a file's name and size. */
  detail?: string;
  /** Shown next to the fold toggle, such as "with 9 fields filled". */
  summary?: string;
  /** The first values of a new record. They are folded behind a toggle. */
  firstValues?: ChangeListFirstValue[];
}

/** The entries of one day, under a heading. */
export interface ChangeListDay {
  /** Unique in the list. */
  id: string;
  /** The heading, as the reader should see it ("16 Dec 2026"). */
  heading: string;
  /** A machine-readable day (`2026-12-16`) for the heading's `time` element. */
  dateTime?: string;
  entries: ChangeListEntry[];
}

export interface ChangeListTexts {
  /** Shown when there are no entries. */
  empty: string;
  /** The word for a value that is not set. */
  emptyValue: string;
  showFirstValues: string;
  hideFirstValues: string;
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
  previousValue: "Previous value",
  newValue: "New value",
};

/** A value that wraps and keeps the line breaks of a multi-line field. */
const VALUE = "min-w-0 break-words whitespace-pre-line";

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
  const fields = entry.fields ?? [];
  const firstValues = entry.firstValues ?? [];
  const hasFold = firstValues.length > 0;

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
      {entry.summary || hasFold ? (
        <p className="m-0 flex flex-wrap items-center gap-x-2">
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
    </TimelineContent>
  );
}

export interface ChangeListProps extends React.HTMLAttributes<HTMLDivElement> {
  /** The days to list, in the order to show them (newest first, say). */
  days: ChangeListDay[];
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
 * reader, with the texts. Built on the `Timeline` parts.
 */
function ChangeList({
  days,
  texts: textOverrides,
  headingLevel = 3,
  footer,
  className,
  ...props
}: ChangeListProps) {
  const texts = { ...DEFAULT_TEXTS, ...textOverrides };
  const Heading = `h${headingLevel}` as const;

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
                    </span>
                    <TimelineDate asChild className="mb-0 ml-auto">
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

export { ChangeList };
