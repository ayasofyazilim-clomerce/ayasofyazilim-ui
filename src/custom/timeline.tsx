"use client";

import * as React from "react";
import * as Slot from "radix-ui/slot";
import { useComposedRefs } from "radix-ui/internal";
import { cva } from "class-variance-authority";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";

// Types
type TimelineContextValue = {
  activeStep: number;
  setActiveStep: (step: number) => void;
};

// Context
const TimelineContext = React.createContext<TimelineContextValue | undefined>(
  undefined,
);

const useTimeline = () => {
  const context = React.useContext(TimelineContext);
  if (!context) {
    throw new Error("useTimeline must be used within a Timeline");
  }
  return context;
};

/*
 * An item's separator turns primary once the element right after the item is
 * completed. That used to be a `:has()` selector in the item's classes, and it
 * made Chrome restyle whole unrelated subtrees on DOM changes in every app
 * that compiles ui's classes (see no-costly-has-selector.test.ts). The
 * Timeline now marks such items with `data-next-completed` itself, reading
 * the same thing from the page: the item's next sibling and its
 * `data-completed`.
 */
const timelineRoots = new WeakSet<Element>();
const ITEM = '[data-slot="timeline-item"]';

function markNextCompleted(root: Element) {
  if (!root.querySelector("[data-completed], [data-next-completed]")) return;
  for (const item of root.querySelectorAll(ITEM)) {
    let owner = item.parentElement;
    while (owner && !timelineRoots.has(owner)) owner = owner.parentElement;
    if (owner !== root) continue; // an item of a nested Timeline
    item.toggleAttribute(
      "data-next-completed",
      item.nextElementSibling?.hasAttribute("data-completed") ?? false,
    );
  }
}

/**
 * Whether a batch of changes can move, add or remove an item, or change what
 * comes right after one. Changes inside an item's own content cannot, so a
 * Timeline with live content does not read all its items on each of them.
 */
function movesItems(records: MutationRecord[]) {
  return records.some(
    (record) =>
      record.type === "attributes" ||
      (record.target as Element).querySelector?.(`:scope > ${ITEM}`) ||
      [...record.addedNodes, ...record.removedNodes].some(
        (node) =>
          node instanceof Element &&
          (node.matches(ITEM) || node.querySelector(ITEM) !== null),
      ),
  );
}

// Components
interface TimelineProps extends React.HTMLAttributes<HTMLDivElement> {
  defaultValue?: number;
  value?: number;
  onValueChange?: (value: number) => void;
  orientation?: "horizontal" | "vertical";
  /**
   * `sm` (the default) is a 16px ring; `lg` is a 24px circle with room for an
   * icon. The items, indicators and separators all follow it.
   */
  indicatorSize?: "sm" | "lg";
  ref?: React.Ref<HTMLDivElement>;
}

function Timeline({
  defaultValue = 1,
  value,
  onValueChange,
  orientation = "vertical",
  indicatorSize = "sm",
  className,
  ref,
  ...props
}: TimelineProps) {
  const [activeStep, setInternalStep] = React.useState(defaultValue);
  const root = React.useRef<HTMLDivElement>(null);
  const setRoot = useComposedRefs(root, ref);

  // Marks the items now and whenever they move, come, go or complete. The
  // observer's callback runs before the next paint.
  React.useLayoutEffect(() => {
    const node = root.current;
    if (!node) return;
    timelineRoots.add(node);
    markNextCompleted(node);
    const observer = new MutationObserver((records) => {
      if (movesItems(records)) markNextCompleted(node);
    });
    observer.observe(node, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["data-completed"],
    });
    return () => {
      observer.disconnect();
      timelineRoots.delete(node);
    };
  }, []);

  const setActiveStep = React.useCallback(
    (step: number) => {
      if (value === undefined) {
        setInternalStep(step);
      }
      onValueChange?.(step);
    },
    [value, onValueChange],
  );

  const currentStep = value ?? activeStep;

  return (
    <TimelineContext.Provider
      value={{ activeStep: currentStep, setActiveStep }}
    >
      <div
        ref={setRoot}
        data-slot="timeline"
        className={cn(
          "group/timeline flex data-[orientation=horizontal]:w-full data-[orientation=horizontal]:flex-row data-[orientation=vertical]:flex-col",
          className,
        )}
        data-orientation={orientation}
        data-indicator-size={indicatorSize}
        {...props}
      />
    </TimelineContext.Provider>
  );
}

// TimelineContent
function TimelineContent({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="timeline-content"
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  );
}

// TimelineDate
interface TimelineDateProps extends React.HTMLAttributes<HTMLTimeElement> {
  asChild?: boolean;
}

function TimelineDate({
  asChild = false,
  className,
  ...props
}: TimelineDateProps) {
  const Comp = asChild ? Slot.Root : "time";

  return (
    <Comp
      data-slot="timeline-date"
      className={cn(
        "mb-1 block text-xs font-medium text-muted-foreground group-data-[orientation=vertical]/timeline:max-sm:h-4",
        className,
      )}
      {...props}
    />
  );
}

// TimelineGroup
/** A run of items under one heading, such as the changes of one day. */
function TimelineGroup({
  className,
  ...props
}: React.HTMLAttributes<HTMLElement>) {
  return (
    <section
      data-slot="timeline-group"
      className={cn("flex flex-col gap-4", className)}
      {...props}
    />
  );
}

// TimelineGroupTitle
interface TimelineGroupTitleProps extends React.HTMLAttributes<HTMLHeadingElement> {
  /**
   * A machine-readable date or time (`2026-03-01`). The heading's text is
   * wrapped in `<time dateTime>`. Ignored with `asChild`.
   */
  dateTime?: string;
  /** Render your own element (another heading level, say) instead of `h2`. */
  asChild?: boolean;
}

function TimelineGroupTitle({
  dateTime,
  asChild = false,
  className,
  children,
  ...props
}: TimelineGroupTitleProps) {
  const Comp = asChild ? Slot.Root : "h2";

  return (
    <Comp
      data-slot="timeline-group-title"
      className={cn("text-sm font-semibold text-foreground", className)}
      {...props}
    >
      {dateTime && !asChild ? (
        <time dateTime={dateTime}>{children}</time>
      ) : (
        children
      )}
    </Comp>
  );
}

// TimelineHeader
function TimelineHeader({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div data-slot="timeline-header" className={cn(className)} {...props} />
  );
}

// TimelineIndicator
/** A filled colour for the indicator, from the theme's tokens. */
type TimelineTone =
  "primary" | "success" | "info" | "warning" | "destructive" | "muted";

const timelineIndicatorVariants = cva(
  "absolute flex size-4 items-center justify-center rounded-full border-2 group-data-[indicator-size=lg]/timeline:size-6 group-data-[orientation=horizontal]/timeline:-top-6 group-data-[orientation=horizontal]/timeline:left-0 group-data-[orientation=horizontal]/timeline:-translate-y-1/2 group-data-[orientation=vertical]/timeline:top-0 group-data-[orientation=vertical]/timeline:-left-6 group-data-[orientation=vertical]/timeline:-translate-x-1/2 group-data-[orientation=horizontal]/timeline:group-data-[indicator-size=lg]/timeline:-top-7 group-data-[orientation=vertical]/timeline:group-data-[indicator-size=lg]/timeline:-left-7 [&>svg]:pointer-events-none [&>svg]:size-2.5 group-data-[indicator-size=lg]/timeline:[&>svg]:size-3.5",
  {
    variants: {
      tone: {
        none: "border-primary/20 group-data-completed/timeline-item:border-primary",
        primary: "border-transparent bg-primary text-primary-foreground",
        success: "border-transparent bg-success text-success-foreground",
        info: "border-transparent bg-info text-info-foreground",
        warning: "border-transparent bg-warning text-warning-foreground",
        destructive:
          "border-transparent bg-destructive text-destructive-foreground",
        muted: "border-transparent bg-muted text-muted-foreground",
      },
    },
    defaultVariants: { tone: "none" },
  },
);

interface TimelineIndicatorProps extends React.HTMLAttributes<HTMLDivElement> {
  asChild?: boolean;
  /**
   * Fills the indicator with a theme colour, whatever the active step. Without
   * it the indicator is a ring that turns solid once its item is completed.
   * The indicator is hidden from screen readers, so say what the tone means in
   * the item's text too.
   */
  tone?: TimelineTone;
}

function TimelineIndicator({
  className,
  children,
  tone,
  ...props
}: TimelineIndicatorProps) {
  return (
    <div
      data-slot="timeline-indicator"
      data-tone={tone}
      className={cn(
        timelineIndicatorVariants({ tone: tone ?? "none" }),
        className,
      )}
      aria-hidden="true"
      {...props}
    >
      {children}
    </div>
  );
}

// TimelineItem
interface TimelineItemProps extends React.HTMLAttributes<HTMLDivElement> {
  /**
   * The item's place in the steps: it is completed once the active step
   * reaches it. Leave it out for a list with no steps, such as a change log.
   */
  step?: number;
}

function TimelineItem({ step, className, ...props }: TimelineItemProps) {
  const { activeStep } = useTimeline();

  return (
    <div
      data-slot="timeline-item"
      className={cn(
        "group/timeline-item relative flex flex-1 flex-col gap-0.5 group-data-[orientation=horizontal]/timeline:mt-8 group-data-[orientation=horizontal]/timeline:not-last:pe-8 group-data-[orientation=vertical]/timeline:ms-8 group-data-[orientation=vertical]/timeline:not-last:pb-12 data-next-completed:**:data-[slot=timeline-separator]:bg-primary group-data-[orientation=horizontal]/timeline:group-data-[indicator-size=lg]/timeline:mt-10 group-data-[orientation=vertical]/timeline:group-data-[indicator-size=lg]/timeline:ms-10",
        className,
      )}
      data-completed={(step !== undefined && step <= activeStep) || undefined}
      {...props}
    />
  );
}

// TimelineSeparator
function TimelineSeparator({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="timeline-separator"
      className={cn(
        "absolute self-start bg-primary/10 group-last/timeline-item:hidden group-data-[orientation=horizontal]/timeline:-top-6 group-data-[orientation=horizontal]/timeline:h-0.5 group-data-[orientation=horizontal]/timeline:w-[calc(100%-1rem-0.25rem)] group-data-[orientation=horizontal]/timeline:translate-x-4.5 group-data-[orientation=horizontal]/timeline:-translate-y-1/2 group-data-[orientation=vertical]/timeline:-left-6 group-data-[orientation=vertical]/timeline:h-[calc(100%-1rem-0.25rem)] group-data-[orientation=vertical]/timeline:w-0.5 group-data-[orientation=vertical]/timeline:-translate-x-1/2 group-data-[orientation=vertical]/timeline:translate-y-4.5 group-data-[orientation=horizontal]/timeline:group-data-[indicator-size=lg]/timeline:-top-7 group-data-[orientation=horizontal]/timeline:group-data-[indicator-size=lg]/timeline:w-[calc(100%-1.5rem-0.25rem)] group-data-[orientation=horizontal]/timeline:group-data-[indicator-size=lg]/timeline:translate-x-6.5 group-data-[orientation=vertical]/timeline:group-data-[indicator-size=lg]/timeline:-left-7 group-data-[orientation=vertical]/timeline:group-data-[indicator-size=lg]/timeline:h-[calc(100%-1.5rem-0.25rem)] group-data-[orientation=vertical]/timeline:group-data-[indicator-size=lg]/timeline:translate-y-6.5",
        className,
      )}
      aria-hidden="true"
      {...props}
    />
  );
}

// TimelineTitle
function TimelineTitle({
  className,
  ...props
}: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3
      data-slot="timeline-title"
      className={cn("text-sm font-medium", className)}
      {...props}
    />
  );
}

export {
  Timeline,
  TimelineContent,
  TimelineDate,
  TimelineGroup,
  TimelineGroupTitle,
  TimelineHeader,
  TimelineIndicator,
  TimelineItem,
  TimelineSeparator,
  TimelineTitle,
};
export type { TimelineTone };
