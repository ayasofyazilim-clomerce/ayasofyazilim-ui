"use client";

import * as React from "react";
import { Slot } from "radix-ui";
import { cva } from "class-variance-authority";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";

// Types
type TimelineContextValue = {
  activeStep: number;
  setActiveStep: (step: number) => void;
  /** The step of the item right after each item, keyed by the item's id. */
  nextSteps: ReadonlyMap<string, number>;
  /** An item reports its element and step; the result unregisters it. */
  registerItem: (
    id: string,
    node: Element,
    step: number | undefined,
  ) => () => void;
  /** Reads the items' order from the page again. */
  syncItems: () => void;
};

const EMPTY_NEXT_STEPS: ReadonlyMap<string, number> = new Map();

function sameSteps(
  a: ReadonlyMap<string, number>,
  b: ReadonlyMap<string, number>,
) {
  if (a.size !== b.size) return false;
  for (const [id, step] of a) {
    if (b.get(id) !== step) return false;
  }
  return true;
}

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
}

function Timeline({
  defaultValue = 1,
  value,
  onValueChange,
  orientation = "vertical",
  indicatorSize = "sm",
  className,
  ...props
}: TimelineProps) {
  const [activeStep, setInternalStep] = React.useState(defaultValue);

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

  // Each item's separator turns primary once the item right after it is
  // completed. The item used to find that out with a `:has()` selector, which
  // made Chrome restyle whole unrelated subtrees on DOM changes in every app
  // that compiles ui's classes (see no-costly-has-selector.test.ts); so the
  // items register here instead, and each one learns the step of its next
  // sibling.
  const items = React.useRef(
    new Map<Element, { id: string; step: number | undefined }>(),
  );
  const [nextSteps, setNextSteps] = React.useState(EMPTY_NEXT_STEPS);
  const lastNextSteps = React.useRef(EMPTY_NEXT_STEPS);

  const syncItems = React.useCallback(() => {
    const next = new Map<string, number>();
    for (const [node, { id }] of items.current) {
      const sibling = node.nextElementSibling;
      const step = sibling ? items.current.get(sibling)?.step : undefined;
      if (step !== undefined) next.set(id, step);
    }
    if (sameSteps(next, lastNextSteps.current)) return;
    lastNextSteps.current = next;
    setNextSteps(next);
  }, []);

  const registerItem = React.useCallback(
    (id: string, node: Element, step: number | undefined) => {
      items.current.set(node, { id, step });
      syncItems();
      return () => {
        items.current.delete(node);
        syncItems();
      };
    },
    [syncItems],
  );

  const context = React.useMemo(
    () => ({
      activeStep: currentStep,
      setActiveStep,
      nextSteps,
      registerItem,
      syncItems,
    }),
    [currentStep, setActiveStep, nextSteps, registerItem, syncItems],
  );

  return (
    <TimelineContext.Provider value={context}>
      <div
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
  ref?: React.Ref<HTMLDivElement>;
}

function TimelineItem({ step, className, ref, ...props }: TimelineItemProps) {
  const { activeStep, nextSteps, registerItem, syncItems } = useTimeline();
  const id = React.useId();
  const node = React.useRef<HTMLDivElement | null>(null);
  const setRef = React.useCallback(
    (element: HTMLDivElement | null) => {
      node.current = element;
      if (typeof ref === "function") ref(element);
      else if (ref) ref.current = element;
    },
    [ref],
  );

  React.useLayoutEffect(
    () => (node.current ? registerItem(id, node.current, step) : undefined),
    [registerItem, id, step],
  );
  // After every render: a keyed list may have moved this item.
  React.useLayoutEffect(() => {
    syncItems();
  });

  const nextStep = nextSteps.get(id);

  return (
    <div
      ref={setRef}
      data-slot="timeline-item"
      className={cn(
        "group/timeline-item relative flex flex-1 flex-col gap-0.5 group-data-[orientation=horizontal]/timeline:mt-8 group-data-[orientation=horizontal]/timeline:not-last:pe-8 group-data-[orientation=vertical]/timeline:ms-8 group-data-[orientation=vertical]/timeline:not-last:pb-12 data-next-completed:**:data-[slot=timeline-separator]:bg-primary group-data-[orientation=horizontal]/timeline:group-data-[indicator-size=lg]/timeline:mt-10 group-data-[orientation=vertical]/timeline:group-data-[indicator-size=lg]/timeline:ms-10",
        className,
      )}
      data-completed={(step !== undefined && step <= activeStep) || undefined}
      data-next-completed={
        (nextStep !== undefined && nextStep <= activeStep) || undefined
      }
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
