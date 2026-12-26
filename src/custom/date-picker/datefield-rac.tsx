"use client";

import { type Ref, useSyncExternalStore } from "react";
import {
  DateFieldProps,
  DateField as DateFieldRac,
  DateInputProps as DateInputPropsRac,
  DateInput as DateInputRac,
  DateSegmentProps,
  DateSegment as DateSegmentRac,
  DateValue as DateValueRac,
  TimeFieldProps,
  TimeField as TimeFieldRac,
  TimeValue as TimeValueRac,
  composeRenderProps,
} from "react-aria-components";
import { useFieldAria } from "../../lib/field-aria.internal";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import { DateInputReader } from "./entry.internal";

const DateField = <T extends DateValueRac>({
  className,
  children,
  ...props
}: DateFieldProps<T>) => (
  <DateFieldRac
    className={composeRenderProps(className, (className) =>
      cn("space-y-2", className)
    )}
    {...props}
  >
    {children}
  </DateFieldRac>
);

const TimeField = <T extends TimeValueRac>({
  className,
  children,
  ...props
}: TimeFieldProps<T>) => (
  <TimeFieldRac
    className={composeRenderProps(className, (className) =>
      cn("space-y-2", className)
    )}
    {...props}
  >
    {children}
  </TimeFieldRac>
);

const DateSegment = ({ className, ...props }: DateSegmentProps) => {
  const { "aria-invalid": invalid, "aria-describedby": describedBy } =
    useFieldAria();
  return (
    <DateSegmentRac
      // `isInvalid` on the picker would also colour the segments and the calendar
      // and block a native submit; this only tells a screen reader.
      render={
        invalid && props.segment.type !== "literal"
          ? (domProps) => (
              <span
                {...domProps}
                aria-invalid
                // React Aria describes the first part only, and the focus can
                // go to another one.
                aria-describedby={domProps["aria-describedby"] ?? describedBy}
              />
            )
          : undefined
      }
      className={composeRenderProps(className, (className) =>
        cn(
          "inline rounded-[min(4px,var(--radius))] p-0.5 text-foreground caret-transparent outline-0 data-disabled:cursor-not-allowed data-focused:bg-accent data-invalid:data-focused:bg-destructive data-[type=literal]:px-0 data-focused:data-placeholder:text-foreground data-focused:text-foreground data-invalid:data-focused:data-placeholder:text-destructive-foreground data-invalid:data-focused:text-destructive-foreground data-invalid:data-placeholder:text-destructive data-invalid:text-destructive data-placeholder:text-muted-foreground/70 data-[type=literal]:text-muted-foreground/70 data-disabled:opacity-50 ",
          className
        )
      )}
      {...props}
    />
  );
};

const dateInputStyle =
  "relative inline-flex h-9 w-full items-center overflow-hidden whitespace-nowrap rounded-lg border border-input bg-background px-3 py-2 text-sm shadow-sm shadow-black/5 transition-shadow data-[focus-within]:border-ring data-disabled:opacity-50 data-[focus-within]:outline-none data-[focus-within]:ring-[3px] data-[focus-within]:ring-ring/20";

interface DateInputProps extends DateInputPropsRac {
  className?: string;
  unstyled?: boolean;
  ref?: Ref<HTMLDivElement>;
}

const subscribeToNothing = () => () => {};

/**
 * False on the server and while hydrating, true after. Segment text is Intl
 * output, and Node's ICU and the browser's disagree on it for some locales
 * (U+202F vs U+0020 before AM in en-US; en-JP resolves differently), so it is
 * only rendered once there is no server markup left to match.
 */
function useIsHydrated() {
  return useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false
  );
}

const DateInput = ({
  className,
  unstyled = false,
  ...props
}: Omit<DateInputProps, "children">) => {
  const isHydrated = useIsHydrated();
  return (
    <DateInputRac
      className={composeRenderProps(className, (className) =>
        cn(!unstyled && dateInputStyle, className)
      )}
      {...props}
    >
      {(segment) =>
        isHydrated ? (
          <>
            <DateInputReader segment={segment} />
            <DateSegment segment={segment} />
          </>
        ) : (
          <></>
        )
      }
    </DateInputRac>
  );
};

export { DateField, DateInput, DateSegment, TimeField, dateInputStyle };
export type { DateInputProps };
