"use client";

import * as React from "react";
import Link from "next/link";
import * as Slot from "radix-ui/slot";
import { Button } from "@ayasofyazilim-clomerce/ui/components/button";
import { Skeleton } from "@ayasofyazilim-clomerce/ui/components/skeleton";
import { Spinner } from "@ayasofyazilim-clomerce/ui/components/spinner";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";

/**
 * A board of records grouped by status: one column per status, cards that
 * open their record, an empty state and "Show more" per column. There is no
 * drag and drop: a status changes on the record, where the app can ask for
 * what the step needs.
 *
 * Every part renders from children, so a server page can stream each column
 * on its own (one `Suspense` per column, with `StatusBoardColumnLoading` as
 * the fallback).
 */

/** The colour of a column's dot, from the theme's tokens. */
export type StatusBoardTone =
  "default" | "info" | "success" | "warning" | "destructive" | "muted";

const TONE_CLASSES: Record<StatusBoardTone, string> = {
  default: "bg-primary",
  info: "bg-info",
  success: "bg-success",
  warning: "bg-warning",
  destructive: "bg-destructive",
  muted: "bg-muted-foreground",
};

const COLUMN_CLASSES =
  "flex min-w-0 flex-col gap-3 rounded-xl border bg-muted/40 p-3";

// StatusBoard

/**
 * The columns, side by side. They share the width and scroll sideways when
 * there is not room for each to be 16rem wide. Name the board with
 * `aria-label`.
 */
function StatusBoard({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="status-board"
      role="group"
      className={cn(
        "grid auto-cols-[minmax(16rem,1fr)] grid-flow-col items-start gap-4 overflow-x-auto pb-2",
        className,
      )}
      {...props}
    />
  );
}

// StatusBoardColumn

type HeadingLevel = 2 | 3 | 4 | 5 | 6;

interface StatusBoardColumnProps extends Omit<
  React.ComponentProps<"section">,
  "title"
> {
  /** The status the column holds. It names the column for screen readers too. */
  title: React.ReactNode;
  /** How many records have this status, all pages included. */
  count?: number;
  /** The colour of the dot before the title. Say what it means in the title. */
  tone?: StatusBoardTone;
  /** The title's heading level. Defaults to 3. */
  headingLevel?: HeadingLevel;
  /**
   * The count as screen readers read it, such as "12 open tasks". Defaults
   * to "1 item" / "N items". A string, so a server page can pass it.
   */
  countLabel?: string;
}

const defaultCountLabel = (count: number) =>
  count === 1 ? "1 item" : `${count} items`;

function ColumnHeader({
  titleId,
  title,
  count,
  tone,
  headingLevel = 3,
  countLabel,
}: {
  titleId: string;
  title: React.ReactNode;
  count?: number;
  tone?: StatusBoardTone;
  headingLevel?: HeadingLevel;
  countLabel?: string;
}) {
  const Heading = `h${headingLevel}` as const;
  return (
    <div
      data-slot="status-board-column-header"
      className="flex items-center gap-2 px-1"
    >
      {tone ? (
        <span
          data-slot="status-board-column-tone"
          data-tone={tone}
          aria-hidden="true"
          className={cn("size-2 shrink-0 rounded-full", TONE_CLASSES[tone])}
        />
      ) : null}
      <Heading
        id={titleId}
        data-slot="status-board-column-title"
        className="min-w-0 truncate text-sm font-semibold"
      >
        {title}
      </Heading>
      {count === undefined ? null : (
        <span
          data-slot="status-board-column-count"
          className="ms-auto rounded-full bg-background px-2 py-0.5 text-xs font-medium tabular-nums text-muted-foreground"
        >
          <span aria-hidden="true">{count}</span>
          <span className="sr-only">
            {countLabel ?? defaultCountLabel(count)}
          </span>
        </span>
      )}
    </div>
  );
}

/** One status: its title and count, then its cards, empty state and "Show more". */
function StatusBoardColumn({
  title,
  count,
  tone,
  headingLevel,
  countLabel,
  className,
  children,
  ...props
}: StatusBoardColumnProps) {
  const titleId = React.useId();
  return (
    <section
      data-slot="status-board-column"
      aria-labelledby={titleId}
      className={cn(COLUMN_CLASSES, className)}
      {...props}
    >
      <ColumnHeader
        titleId={titleId}
        title={title}
        count={count}
        tone={tone}
        headingLevel={headingLevel}
        countLabel={countLabel}
      />
      {children}
    </section>
  );
}

// StatusBoardCards and StatusBoardCard

/** The column's cards, as a list. */
function StatusBoardCards({ className, ...props }: React.ComponentProps<"ul">) {
  return (
    <ul
      data-slot="status-board-cards"
      role="list"
      className={cn("flex flex-col gap-2", className)}
      {...props}
    />
  );
}

const CARD_CLASSES =
  "block rounded-lg border bg-card p-3 text-sm text-card-foreground shadow-xs";
const LINK_CARD_CLASSES =
  "transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 motion-reduce:transition-none";

interface StatusBoardCardProps extends React.ComponentProps<"div"> {
  /** Opens the record. The whole card is the link. */
  href?: string;
  /**
   * Renders your own element as the card, such as a button that opens a
   * drawer. It gets the card's classes; `href` is then ignored.
   */
  asChild?: boolean;
}

/** One record: a list item whose card links to the record when `href` is set. */
function StatusBoardCard({
  href,
  asChild = false,
  className,
  children,
  ...props
}: StatusBoardCardProps) {
  const classes = cn(
    CARD_CLASSES,
    (href || asChild) && LINK_CARD_CLASSES,
    className,
  );
  let card: React.ReactNode;
  if (asChild) {
    card = (
      <Slot.Root data-slot="status-board-card" className={classes} {...props}>
        {children}
      </Slot.Root>
    );
  } else if (href) {
    card = (
      <Link
        data-slot="status-board-card"
        href={href}
        className={classes}
        {...(props as Omit<React.ComponentProps<typeof Link>, "href">)}
      >
        {children}
      </Link>
    );
  } else {
    card = (
      <div data-slot="status-board-card" className={classes} {...props}>
        {children}
      </div>
    );
  }
  return <li data-slot="status-board-card-item">{card}</li>;
}

// StatusBoardEmpty

/** What a column with no records shows. The text defaults to "Nothing here". */
function StatusBoardEmpty({
  className,
  children = "Nothing here",
  ...props
}: React.ComponentProps<"p">) {
  return (
    <p
      data-slot="status-board-empty"
      className={cn(
        "rounded-lg border border-dashed px-3 py-6 text-center text-sm text-muted-foreground",
        className,
      )}
      {...props}
    >
      {children}
    </p>
  );
}

// StatusBoardMore

interface StatusBoardMoreProps extends Omit<
  React.ComponentProps<"button">,
  "children"
> {
  /** Loads the next cards by a link, such as the same page with a larger page size. */
  href?: string;
  /** While the next cards load: the button is disabled and shows a spinner. */
  loading?: boolean;
  /** The button's text. Defaults to "Show more". */
  children?: React.ReactNode;
  /** The spinner's name for screen readers. Defaults to "Loading". */
  loadingLabel?: string;
}

/** "Show more" under a column's cards: a link with `href`, else a button. */
function StatusBoardMore({
  href,
  loading = false,
  children = "Show more",
  loadingLabel = "Loading",
  className,
  disabled,
  ...props
}: StatusBoardMoreProps) {
  const classes = cn("w-full", className);
  if (href && !loading) {
    return (
      <Button
        asChild
        variant="ghost"
        size="sm"
        className={classes}
        data-slot="status-board-more"
      >
        <Link href={href}>{children}</Link>
      </Button>
    );
  }
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      data-slot="status-board-more"
      className={classes}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? <Spinner label={loadingLabel} /> : null}
      {children}
    </Button>
  );
}

// StatusBoardColumnLoading

interface StatusBoardColumnLoadingProps extends Omit<
  StatusBoardColumnProps,
  "count" | "countLabel" | "children"
> {
  /** How many placeholder cards to show. Defaults to 3. */
  cards?: number;
  /** The column's busy state for screen readers. Defaults to "Loading". */
  loadingLabel?: string;
}

/**
 * A column whose cards are still loading: its title, if known, and
 * placeholder cards. Use it as a column's `Suspense` fallback.
 */
function StatusBoardColumnLoading({
  title,
  tone,
  headingLevel,
  cards = 3,
  loadingLabel = "Loading",
  className,
  ...props
}: StatusBoardColumnLoadingProps) {
  const titleId = React.useId();
  return (
    <section
      data-slot="status-board-column"
      data-loading="true"
      aria-labelledby={titleId}
      aria-busy="true"
      className={cn(COLUMN_CLASSES, className)}
      {...props}
    >
      <ColumnHeader
        titleId={titleId}
        title={title}
        tone={tone}
        headingLevel={headingLevel}
      />
      <span role="status" className="sr-only">
        {loadingLabel}
      </span>
      <div aria-hidden="true" className="flex flex-col gap-2">
        {Array.from({ length: cards }, (_, index) => (
          <Skeleton
            key={index}
            data-slot="status-board-card-skeleton"
            className="h-16 w-full rounded-lg"
          />
        ))}
      </div>
    </section>
  );
}

export {
  StatusBoard,
  StatusBoardCard,
  StatusBoardCards,
  StatusBoardColumn,
  StatusBoardColumnLoading,
  StatusBoardEmpty,
  StatusBoardMore,
};
export type {
  StatusBoardCardProps,
  StatusBoardColumnLoadingProps,
  StatusBoardColumnProps,
  StatusBoardMoreProps,
};
