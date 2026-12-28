"use client";

import { CalendarIcon, InfoIcon } from "lucide-react";
import { type FocusEvent, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  Button,
  DatePicker as DefaultDatePicker,
  DateRangePicker as DefaultDateRangePicker,
  type DateValue,
  // Dialog,
  Group,
  I18nProvider,
  Label,
  Text,
  useLocale,
  // Popover,
} from "react-aria-components";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@ayasofyazilim-clomerce/ui/components/tooltip";
import { useFieldAria } from "../../lib/field-aria.internal";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import { Separator } from "@ayasofyazilim-clomerce/ui/components/separator";
import { Calendar, RangeCalendar } from "./calendar-rac";
import { DateInput, TimeField } from "./datefield-rac";
import {
  type DateEntry,
  type DateRangeEntry,
  ReadInputContext,
  useDateEntryTracker,
} from "./entry.internal";
import { DateRange } from "./types";
import { createDate, createTime } from "./utils";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@ayasofyazilim-clomerce/ui/components/popover";

export type {
  DateEntry,
  DateEntryStatus,
  DateRangeEntry,
} from "./entry.internal";

// const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone; DO NOT DELETE
/**
 * The zone offset at `date` itself, not today's: across a daylight-saving
 * change the two differ by an hour, which moved a midnight to the day before.
 */
const offsetAt = (date: Date | undefined) =>
  (date ?? new Date()).getTimezoneOffset() * 60 * 1000;
const pad = (n: number, length: number) => String(n).padStart(length, "0");
function toCalendarDateString(date: {
  year: number;
  month: number;
  day: number;
}) {
  return `${pad(date.year, 4)}-${pad(date.month, 2)}-${pad(date.day, 2)}`;
}
/** Unlike `new Date(year, …)`, which takes the years 0 to 99 for 1900 to 1999. */
function toLocalDate(
  day: { year: number; month: number; day: number },
  time: { hour: number; minute: number; second: number }
) {
  const date = new Date(0);
  date.setFullYear(day.year, day.month - 1, day.day);
  date.setHours(time.hour, time.minute, time.second, 0);
  return date;
}
const MIDNIGHT = { hour: 0, minute: 0, second: 0 };
/**
 * The focus leaves one of the two boxes of a range. Call it on the way down:
 * React Aria corrects an impossible day on the way up.
 *
 * The last digit of the start's year moves the focus to the end before React
 * has drawn that digit, and React Aria would then correct the date without it:
 * 29/02/2024 became 28/02/202.
 */
function leaveBox(
  { currentTarget, target, relatedTarget }: FocusEvent<HTMLElement>,
  box: HTMLElement | null,
  tracker: ReturnType<typeof useDateEntryTracker>
) {
  if (!box?.contains(target) || box.contains(relatedTarget)) return;
  if (currentTarget.contains(relatedTarget)) flushSync(() => {});
  tracker.leaveDate();
}
const defaultTranslations = {
  "DatePicker.from": "From",
  "DatePicker.to": "To",
  /** aria-label of the picker, when it has no visible `label`. */
  "DatePicker.label": "Date",
  /** aria-label of the time field (with `useTime`). */
  "DatePicker.time": "Time",
};
/** aria-label of DateRangePicker with no visible `label`; `"DatePicker.label"` replaces it. */
const defaultRangeLabel = "Date range";
export type DatePickerTranslations = {
  "DatePicker.from"?: string;
  "DatePicker.to"?: string;
  "DatePicker.label"?: string;
  "DatePicker.time"?: string;
};
/** The defaults with every key the caller gave (and did not leave undefined). */
function withDefaultTranslations(translations?: DatePickerTranslations) {
  const merged = { ...defaultTranslations };
  for (const key of Object.keys(merged) as (keyof typeof merged)[]) {
    const given = translations?.[key];
    if (given !== undefined) merged[key] = given;
  }
  return merged;
}
export function DatePicker({
  id,
  label,
  classNames,
  onChange,
  defaultValue,
  disabled = false,
  useTime = false,
  showIcon = true,
  locale,
  minDate,
  maxDate,
  translations: translationsProp,
  onClear,
  emitOnMount = true,
  onCalendarDateChange,
  onEntryChange,
}: {
  id: string;
  label?: string;
  disabled?: boolean;
  classNames?: {
    dateInput?: string;
  };
  showIcon?: boolean;
  useTime?: boolean;
  defaultValue?: Date;
  onChange?: (date: Date) => void;
  /** Formatting locale. Omit to inherit the nearest react-aria I18nProvider. */
  locale?: string;
  minDate?: Date;
  maxDate?: Date;
  /** Text for the picker; a key left out keeps its English default. */
  translations?: DatePickerTranslations;
  /** Called when the user clears the date. Without it, clearing is ignored. */
  onClear?: () => void;
  /**
   * Report the initial `defaultValue` through `onChange` when the picker
   * mounts (the long-standing behaviour). Pass `false` to report only the
   * user's changes.
   */
  emitOnMount?: boolean;
  /**
   * Called with the picked calendar day as "YYYY-MM-DD", with no time-zone
   * conversion - for date-only values, where `onChange`'s Date (midnight in
   * the tenant's zone) can fall on another day in UTC.
   */
  onCalendarDateChange?: (date: string) => void;
  /**
   * Called when what the box shows changes, also when it is no date:
   * `onChange` and `onCalendarDateChange` stay silent then, so the app would
   * keep the date from before. `entry.status` is `empty`, `incomplete`,
   * `impossible` (31 February), `adjusted` (the picker made that 28 February
   * when the user left the box) or `complete`. Not called on mount.
   *
   * A change of the box may call this before or after `onChange`: read both
   * when you save.
   */
  onEntryChange?: (entry: DateEntry) => void;
}) {
  const translations = withDefaultTranslations(translationsProp);
  // The segments read `aria-invalid` themselves (datefield-rac.tsx).
  const { "aria-describedby": describedBy } = useFieldAria();
  const inheritedLocale = useLocale().locale;
  const effectiveLocale = locale ?? inheritedLocale;
  const [dateValue, setDateValue] = useState(
    createDate({ date: defaultValue, offset: offsetAt(defaultValue) })
  );
  const [timeValue, setTimeValue] = useState(
    createTime({ date: defaultValue, offset: offsetAt(defaultValue) })
  );
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onCalendarDateChangeRef = useRef(onCalendarDateChange);
  onCalendarDateChangeRef.current = onCalendarDateChange;
  // The state the picker mounted with. Without `emitOnMount` it reports only
  // a value that is not this one, so a second run of the effect on mount
  // (React's StrictMode in development) reports nothing either.
  const mountedWithRef = useRef({ dateValue, timeValue });
  useEffect(() => {
    if (
      !emitOnMount &&
      dateValue === mountedWithRef.current.dateValue &&
      timeValue === mountedWithRef.current.timeValue
    ) {
      return;
    }
    if (!dateValue) return;
    onCalendarDateChangeRef.current?.(toCalendarDateString(dateValue));
    if (onChangeRef.current) {
      if (useTime && timeValue) {
        onChangeRef.current(toLocalDate(dateValue, timeValue));
      } else {
        const timeZone = localStorage.getItem("tenantTimeZone") || "UTC";

        onChangeRef.current(dateValue.toDate(timeZone));
      }
    }
  }, [dateValue, timeValue, useTime, emitOnMount]);

  const tracker = useDateEntryTracker(onEntryChange);
  const dateInputRef = useRef<HTMLDivElement>(null);

  const [isOpen, setIsOpen] = useState(false);
  const formatDay = (date: Date) =>
    date.toLocaleDateString(effectiveLocale, { dateStyle: "medium" });
  const rangeHint =
    minDate && maxDate
      ? `${formatDay(minDate)} – ${formatDay(maxDate)}`
      : minDate
        ? `${translations["DatePicker.from"]} ${formatDay(minDate)}`
        : maxDate
          ? `${translations["DatePicker.to"]} ${formatDay(maxDate)}`
          : undefined;
  return (
    <I18nProvider locale={effectiveLocale}>
      <DefaultDatePicker
        aria-describedby={describedBy}
        aria-label={
          // A visible label names the picker; the default would be read before it.
          translationsProp?.["DatePicker.label"] ??
          (label ? undefined : translations["DatePicker.label"])
        }
        minValue={createDate({ date: minDate, offset: offsetAt(minDate) })}
        maxValue={createDate({ date: maxDate, offset: offsetAt(maxDate) })}
        className="space-y-2"
        isDisabled={disabled}
        shouldForceLeadingZeros
        value={dateValue}
        onChange={(date) => {
          if (date) {
            setDateValue(date);
          } else if (onClear) {
            setDateValue(undefined);
            onClear();
          }
        }}
      >
        {label && (
          <Label className="text-sm font-medium text-foreground">{label}</Label>
        )}

        <div className="flex">
          <Group
            id={id}
            className={cn(
              "w-full flex border rounded-md h-9 pl-3 py-2 items-center gap-2 peer bg-field dark:bg-input/30",
              showIcon ? "pr-9" : "pr-3",
              classNames?.dateInput
            )}
            // On the way down: React Aria corrects the day on the way up.
            onBlurCapture={({ target, relatedTarget }) => {
              const dateInput = dateInputRef.current;
              if (
                dateInput?.contains(target) &&
                !dateInput.contains(relatedTarget)
              )
                tracker.leaveDate();
            }}
          >
            {rangeHint && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <InfoIcon
                    size={14}
                    className="shrink-0 cursor-help text-muted-foreground"
                  />
                </TooltipTrigger>
                <TooltipContent>{rangeHint}</TooltipContent>
              </Tooltip>
            )}
            <ReadInputContext value={onEntryChange ? tracker.readInput : null}>
              <DateInput
                ref={dateInputRef}
                unstyled
                className="peer-focus:ring text-sm"
                data-testid={`${id}_calendar_input_1`}
              />
              {useTime && (
                <>
                  <Separator orientation="vertical" />
                  <TimeField
                    aria-describedby={describedBy}
                    aria-label={translations["DatePicker.time"]}
                    value={timeValue}
                    shouldForceLeadingZeros
                    className="h-max *:m-0 text-nowrap"
                    onChange={(time) => {
                      if (time) {
                        setTimeValue(time);
                      }
                    }}
                  >
                    <DateInput
                      unstyled
                      className="peer-focus:ring *:m-0 *:p-0 text-sm"
                      data-testid={`${id}_calendar_input_2`}
                    />
                  </TimeField>
                </>
              )}
            </ReadInputContext>
          </Group>
          <Popover open={isOpen} onOpenChange={setIsOpen}>
            <PopoverTrigger asChild>
              {showIcon && (
                <Button
                  data-testid={`${id}_calendar_icon`}
                  className="z-10 -me-px -ms-9 flex w-9 items-center justify-center rounded-e-lg text-muted-foreground/80 outline-offset-2 transition-colors hover:text-foreground focus-visible:outline-none data-focus-visible:outline-2 data-focus-visible:outline-ring/70 border-none"
                >
                  <CalendarIcon size={16} strokeWidth={2} />
                </Button>
              )}
            </PopoverTrigger>
            <PopoverContent
              align="end"
              className="z-50 min-w-fit max-w-fit rounded-lg border border-border bg-background text-popover-foreground shadow-lg shadow-black/5 outline-none data-entering:animate-in data-exiting:animate-out data-entering:fade-in-0 data-exiting:fade-out-0 data-entering:zoom-in-95 data-exiting:zoom-out-95 data-[placement=bottom]:slide-in-from-top-2 data-[placement=left]:slide-in-from-right-2 data-[placement=right]:slide-in-from-left-2 data-[placement=top]:slide-in-from-bottom-2"
            >
              {/* <Dialog className="max-h-[inherit] overflow-auto p-2"> */}
              <Calendar
                onChange={() => {
                  tracker.pickDay();
                  setIsOpen(false);
                }}
              />
              {/* </Dialog> */}
            </PopoverContent>
          </Popover>
        </div>
        {/* The tooltip is hover-only; this describes the range on the field. */}
        {rangeHint && (
          <Text slot="description" className="sr-only">
            {rangeHint}
          </Text>
        )}
      </DefaultDatePicker>
    </I18nProvider>
  );
}

export function DateRangePicker({
  id,
  label,
  classNames,
  onChange,
  defaultValues,
  disabled = false,
  showIcon = true,
  locale,
  translations,
  onClear,
  emitOnMount = true,
  onEntryChange,
}: {
  id: string;
  label?: string;
  disabled?: boolean;
  classNames?: {
    dateInput?: string;
  };
  showIcon?: boolean;
  defaultValues?: DateRange;
  onChange?: (date: DateRange) => void;
  /** Formatting locale. Omit to inherit the nearest react-aria I18nProvider. */
  locale?: string;
  /**
   * Text for the picker; `"DatePicker.label"` is its aria-label (left out, the
   * visible `label` names it, or "Date range" without one).
   */
  translations?: Pick<DatePickerTranslations, "DatePicker.label">;
  /**
   * Called when the user empties one end, so that there is no range any more;
   * the other end keeps its date. Without it, clearing is ignored.
   */
  onClear?: () => void;
  /**
   * Report the initial `defaultValues` through `onChange` when the picker
   * mounts (the long-standing behaviour). Pass `false` to report only the
   * user's changes.
   */
  emitOnMount?: boolean;
  /**
   * Called when what one of the two boxes shows changes, also when that is no
   * date: `onChange` stays silent then. See `DatePicker`'s `onEntryChange` for
   * the statuses. Not called on mount.
   *
   * After a pick in the calendar the boxes report one after the other, so the
   * first call can still hold the other end's old date.
   */
  onEntryChange?: (entry: DateRangeEntry) => void;
}) {
  const { "aria-describedby": describedBy } = useFieldAria();
  const inheritedLocale = useLocale().locale;
  const effectiveLocale = locale ?? inheritedLocale;
  const [dateValue, setDateValue] = useState<
    { start?: DateValue; end?: DateValue } | undefined
  >({
    start: createDate({ date: defaultValues?.start, offset: offsetAt(defaultValues?.start) }),
    end: createDate({ date: defaultValues?.end, offset: offsetAt(defaultValues?.end) }),
  });
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  // See `DatePicker`.
  const mountedWithRef = useRef(dateValue);
  useEffect(() => {
    if (!emitOnMount && dateValue === mountedWithRef.current) return;
    if (!dateValue) return;
    if (onChangeRef.current) {
      const { start } = dateValue;
      const { end } = dateValue;
      onChangeRef.current({
        start:
          (start &&
            start.year &&
            start.month &&
            start.day &&
            toLocalDate(start, MIDNIGHT)) ||
          undefined,
        end:
          (end &&
            end.year &&
            end.month &&
            end.day &&
            toLocalDate(end, MIDNIGHT)) ||
          undefined,
      });
    }
  }, [dateValue, emitOnMount]);

  const reportEntry =
    onEntryChange &&
    (() =>
      onEntryChange({
        start: startTracker.getEntry(),
        end: endTracker.getEntry(),
      }));
  const startTracker = useDateEntryTracker(reportEntry);
  const endTracker = useDateEntryTracker(reportEntry);
  const startInputRef = useRef<HTMLDivElement>(null);
  const endInputRef = useRef<HTMLDivElement>(null);
  return (
    <I18nProvider locale={effectiveLocale}>
      <DefaultDateRangePicker
        aria-describedby={describedBy}
        aria-label={
          translations?.["DatePicker.label"] ??
          (label ? undefined : defaultRangeLabel)
        }
        startName="start"
        endName="end"
        className="space-y-2"
        shouldForceLeadingZeros
        isDisabled={disabled}
        value={
          // Not undefined: React Aria would then keep a range of its own.
          dateValue?.start && dateValue.end
            ? { start: dateValue.start, end: dateValue.end }
            : null
        }
        onChange={(date) => {
          if (date) {
            setDateValue(date);
          } else if (onClear) {
            setDateValue(undefined);
            onClear();
          }
        }}
      >
        {label && (
          <Label className="text-sm font-medium text-foreground">{label}</Label>
        )}
        <div className="flex">
          <Group
            className={cn(
              "w-full min-w-fit flex border rounded-md h-9 pl-3 py-2 items-center gap-2 peer",
              showIcon ? "pr-9" : "pr-3",
              classNames?.dateInput
            )}
            onBlurCapture={(event) => {
              leaveBox(event, startInputRef.current, startTracker);
              leaveBox(event, endInputRef.current, endTracker);
            }}
          >
            <ReadInputContext
              value={onEntryChange ? startTracker.readInput : null}
            >
              <DateInput
                ref={startInputRef}
                unstyled
                className="peer-focus:ring text-sm"
                slot="start"
                data-testid={`${id}_calendar_input_2`}
              />
            </ReadInputContext>
            <Separator orientation="vertical" />
            <ReadInputContext
              value={onEntryChange ? endTracker.readInput : null}
            >
              <DateInput
                ref={endInputRef}
                unstyled
                className="peer-focus:ring text-sm"
                slot="end"
                data-testid={`${id}_calendar_input_2`}
              />
            </ReadInputContext>
          </Group>
          <Popover>
            <PopoverTrigger asChild>
              {showIcon && (
                <Button
                  data-testid={`${id}_calendar_icon`}
                  className="z-10 -me-px -ms-9 flex w-9 items-center justify-center rounded-e-lg text-muted-foreground/80 outline-offset-2 transition-colors hover:text-foreground focus-visible:outline-none data-focus-visible:outline-2 data-focus-visible:outline-ring/70 border-none"
                >
                  <CalendarIcon size={16} strokeWidth={2} />
                </Button>
              )}
            </PopoverTrigger>
            <PopoverContent
              align="end"
              className="z-50 rounded-lg border border-border bg-background text-popover-foreground shadow-lg shadow-black/5 outline-none data-entering:animate-in data-exiting:animate-out data-entering:fade-in-0 data-exiting:fade-out-0 data-entering:zoom-in-95 data-exiting:zoom-out-95 data-[placement=bottom]:slide-in-from-top-2 data-[placement=left]:slide-in-from-right-2 data-[placement=right]:slide-in-from-left-2 data-[placement=top]:slide-in-from-bottom-2"
            >
              {/* <Dialog className="max-h-[inherit] overflow-auto p-2"> */}
              <RangeCalendar
                onChange={() => {
                  startTracker.pickDay();
                  endTracker.pickDay();
                }}
              />
              {/* </Dialog> */}
            </PopoverContent>
          </Popover>
        </div>
      </DefaultDateRangePicker>
    </I18nProvider>
  );
}
