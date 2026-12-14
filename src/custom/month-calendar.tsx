"use client";

import * as React from "react";
import Link from "next/link";
import {
  addMonths,
  format,
  isValid,
  parseISO,
  startOfMonth,
  type Locale,
} from "date-fns";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { DayPicker, type DayProps } from "react-day-picker";

import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import { Button } from "@ayasofyazilim-clomerce/ui/components/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@ayasofyazilim-clomerce/ui/components/popover";
import { useControllableState } from "@ayasofyazilim-clomerce/ui/hooks/use-controllable-state";

export type MonthCalendarTone =
  | "default"
  | "destructive"
  | "warning"
  | "info"
  | "success"
  | "muted";

export type MonthCalendarItem = {
  /** Unique in the list; the React key. */
  id: string;
  /**
   * The day. A `yyyy-MM-dd` string is a calendar day and lands on that day in
   * every time zone; a `Date` (or a string with a time) shows on its local day.
   */
  date: string | Date;
  /** The chip's text. */
  label: string;
  /** A second line in the day list and the chip's tooltip, such as what it belongs to. */
  description?: string;
  /** Where the item links to. Without it the item is plain text. */
  href?: string;
  tone?: MonthCalendarTone;
};

export type MonthCalendarLabels = {
  previousMonth?: string;
  nextMonth?: string;
  today?: string;
  /** The button under a crowded day's chips. */
  more?: (count: number) => string;
  /** The count button of a day in a narrow calendar, for screen readers. */
  items?: (count: number) => string;
};

export type MonthCalendarProps = {
  items: MonthCalendarItem[];
  /** The month shown (any day in it). Controlled with `onMonthChange`. */
  month?: Date;
  /** The first month shown when `month` is not set. Defaults to `today`'s month. */
  defaultMonth?: Date;
  onMonthChange?: (month: Date) => void;
  /** Chips shown in a day before "+N more". */
  maxItemsPerDay?: number;
  /** A date-fns locale for the month name, the weekdays and the week start. */
  locale?: Locale;
  /** Overrides the locale's first day of the week (0 is Sunday). */
  weekStartsOn?: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  /**
   * The day marked as today. Without it, today is read from the browser after
   * mount, so a server render never marks a day the browser disagrees with.
   */
  today?: Date;
  /** Hides the month name, Today and the arrows, for a page that has its own. */
  hideNavigation?: boolean;
  /** Shows the days of the weeks' other months, with their items. */
  showOutsideDays?: boolean;
  /** Called when an item is clicked; a link still opens. */
  onItemClick?: (item: MonthCalendarItem) => void;
  labels?: MonthCalendarLabels;
  className?: string;
};

const DEFAULT_LABELS: Required<MonthCalendarLabels> = {
  previousMonth: "Previous month",
  nextMonth: "Next month",
  today: "Today",
  more: (count) => `+${count} more`,
  items: (count) => (count === 1 ? "1 item" : `${count} items`),
};

// The text is always the foreground colour, so every tone stays readable at
// chip size; the tone shows in the tint and the bar on the left.
const TONE_CLASSES: Record<MonthCalendarTone, string> = {
  default: "border-primary bg-primary/10 dark:bg-primary/25",
  destructive: "border-destructive bg-destructive/10 dark:bg-destructive/25",
  warning: "border-warning bg-warning/15 dark:bg-warning/25",
  info: "border-info bg-info/10 dark:bg-info/25",
  success: "border-success bg-success/10 dark:bg-success/25",
  muted: "border-muted-foreground/50 bg-muted",
};

/** The `yyyy-MM-dd` key of an item's local day, or undefined if it is not a date. */
function dayKey(date: string | Date): string | undefined {
  const parsed = typeof date === "string" ? parseISO(date) : date;
  return isValid(parsed) ? format(parsed, "yyyy-MM-dd") : undefined;
}

const subscribe = () => () => {};

type DayContext = {
  byDay: Map<string, MonthCalendarItem[]>;
  maxItemsPerDay: number;
  locale: Locale | undefined;
  labels: Required<MonthCalendarLabels>;
  /** Whether DayPicker's today can be trusted (mounted, or given by the app). */
  showToday: boolean;
  onItemClick: ((item: MonthCalendarItem) => void) | undefined;
};

const MonthCalendarContext = React.createContext<DayContext | null>(null);

function ItemChip({
  item,
  inList = false,
  onItemClick,
}: {
  item: MonthCalendarItem;
  inList?: boolean;
  onItemClick?: (item: MonthCalendarItem) => void;
}) {
  const className = cn(
    "text-foreground block w-full rounded-sm border-l-[3px] px-1.5 py-0.5 text-left text-xs leading-snug",
    TONE_CLASSES[item.tone ?? "default"],
    inList ? "py-1" : "truncate",
    (item.href || onItemClick) &&
      "hover:underline focus-visible:ring-ring/50 outline-none focus-visible:ring-[3px]"
  );
  const title = item.description
    ? `${item.label} · ${item.description}`
    : item.label;
  const content = inList ? (
    <>
      <span className="block font-medium">{item.label}</span>
      {item.description && (
        <span className="block opacity-80">{item.description}</span>
      )}
    </>
  ) : (
    item.label
  );
  const shared = {
    className,
    title: inList ? undefined : title,
    "data-tone": item.tone ?? "default",
    "data-slot": "month-calendar-item",
  };

  if (item.href) {
    return (
      <Link {...shared} href={item.href} onClick={() => onItemClick?.(item)}>
        {content}
      </Link>
    );
  }
  if (onItemClick) {
    return (
      <button {...shared} type="button" onClick={() => onItemClick(item)}>
        {content}
      </button>
    );
  }
  return <span {...shared}>{content}</span>;
}

function DayList({
  date,
  items,
  trigger,
}: {
  date: Date;
  items: MonthCalendarItem[];
  trigger: React.ReactNode;
}) {
  const context = React.useContext(MonthCalendarContext);
  return (
    <Popover>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-72 p-0"
        data-slot="month-calendar-day-list"
      >
        <p className="border-b px-3 py-2 text-sm font-medium first-letter:uppercase">
          {format(date, "PPPP", { locale: context?.locale })}
        </p>
        <ul className="flex max-h-72 flex-col gap-1 overflow-y-auto p-2">
          {items.map((item) => (
            <li key={item.id}>
              <ItemChip
                inList
                item={item}
                onItemClick={context?.onItemClick}
              />
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

/** A day cell: the day number, up to `maxItemsPerDay` chips and "+N more". */
function MonthCalendarDay({ day, modifiers, children, ...props }: DayProps) {
  const context = React.useContext(MonthCalendarContext);
  if (!context) return <td {...props}>{children}</td>;

  const { byDay, maxItemsPerDay, labels, showToday, onItemClick } = context;
  // DayPicker's today comes from the runtime's clock; it is set again below
  // only when it can be trusted.
  const { className, ...cellProps } = props;
  delete (cellProps as Record<string, unknown>)["data-today"];
  const isToday = showToday && modifiers.today;
  // Not `day.isoDate`: react-day-picker 9.11, which the range allows, lacks it.
  const items = modifiers.hidden
    ? []
    : (byDay.get(format(day.date, "yyyy-MM-dd")) ?? []);
  const visible = items.slice(0, maxItemsPerDay);
  const hidden = items.length - visible.length;
  const moreButton = "text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 rounded-sm px-1.5 text-left text-xs outline-none focus-visible:ring-[3px]";

  return (
    <td
      {...cellProps}
      className={cn(className, day.outside && "bg-muted/40")}
      aria-current={isToday ? "date" : undefined}
      data-today={isToday || undefined}
    >
      <div className="flex h-full min-h-12 flex-col gap-0.5 p-1 @xl/month-calendar:min-h-24">
        <span
          className={cn(
            "flex size-6 items-center justify-center self-end rounded-full text-xs tabular-nums",
            day.outside && "text-muted-foreground",
            isToday && "bg-primary text-primary-foreground font-medium"
          )}
        >
          {children}
        </span>
        {items.length > 0 && (
          <>
            <ul className="hidden flex-col gap-0.5 @xl/month-calendar:flex">
              {visible.map((item) => (
                <li key={item.id} className="min-w-0">
                  <ItemChip item={item} onItemClick={onItemClick} />
                </li>
              ))}
            </ul>
            {hidden > 0 && (
              <div className="hidden @xl/month-calendar:block">
                <DayList
                  date={day.date}
                  items={items}
                  trigger={
                    <button
                      className={moreButton}
                      data-slot="month-calendar-more"
                      type="button"
                    >
                      {labels.more(hidden)}
                    </button>
                  }
                />
              </div>
            )}
            <div className="flex justify-center @xl/month-calendar:hidden">
              <DayList
                date={day.date}
                items={items}
                trigger={
                  <button
                    aria-label={labels.items(items.length)}
                    className="bg-primary/10 text-foreground focus-visible:ring-ring/50 dark:bg-primary/25 rounded-full px-2 text-xs font-medium tabular-nums outline-none focus-visible:ring-[3px]"
                    data-slot="month-calendar-count"
                    type="button"
                  >
                    {items.length}
                  </button>
                }
              />
            </div>
          </>
        )}
      </div>
    </td>
  );
}

const components = { Day: MonthCalendarDay };

/**
 * A month grid with dated items in the day cells. Each item is a chip that can
 * link to its record; a crowded day shows "+N more", which opens the day's
 * full list. In a narrow calendar each day shows only its count.
 */
function MonthCalendar({
  items,
  month: monthProp,
  defaultMonth,
  onMonthChange,
  maxItemsPerDay = 3,
  locale,
  weekStartsOn,
  today,
  hideNavigation = false,
  showOutsideDays = true,
  onItemClick,
  labels: labelsProp,
  className,
}: MonthCalendarProps) {
  const mounted = React.useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  );
  const [month = startOfMonth(new Date()), setMonth] = useControllableState({
    prop: monthProp,
    defaultProp: defaultMonth ?? today ?? new Date(),
    onChange: onMonthChange,
  });
  const labels = { ...DEFAULT_LABELS, ...labelsProp };

  const byDay = React.useMemo(() => {
    const map = new Map<string, MonthCalendarItem[]>();
    for (const item of items) {
      const key = dayKey(item.date);
      if (!key) continue;
      const list = map.get(key);
      if (list) list.push(item);
      else map.set(key, [item]);
    }
    return map;
  }, [items]);

  const context: DayContext = {
    byDay,
    maxItemsPerDay: Math.max(0, maxItemsPerDay),
    locale,
    labels,
    showToday: today !== undefined || mounted,
    onItemClick,
  };
  const go = (next: Date) => setMonth(startOfMonth(next));

  return (
    <MonthCalendarContext.Provider value={context}>
      <div
        className={cn("@container/month-calendar w-full", className)}
        data-slot="month-calendar"
      >
        {!hideNavigation && (
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
            <p
              aria-hidden
              className="text-base font-medium first-letter:uppercase"
              data-slot="month-calendar-caption"
            >
              {format(month, "LLLL yyyy", { locale })}
            </p>
            <div className="flex items-center gap-1">
              <Button
                data-slot="month-calendar-today"
                onClick={() => go(today ?? new Date())}
                size="sm"
                type="button"
                variant="outline"
              >
                {labels.today}
              </Button>
              <Button
                aria-label={labels.previousMonth}
                data-slot="month-calendar-previous"
                onClick={() => go(addMonths(month, -1))}
                size="icon-sm"
                type="button"
                variant="outline"
              >
                <ChevronLeftIcon className="rtl:rotate-180" />
              </Button>
              <Button
                aria-label={labels.nextMonth}
                data-slot="month-calendar-next"
                onClick={() => go(addMonths(month, 1))}
                size="icon-sm"
                type="button"
                variant="outline"
              >
                <ChevronRightIcon className="rtl:rotate-180" />
              </Button>
            </div>
          </div>
        )}
        <DayPicker
          classNames={{
            root: "w-full",
            months: "w-full",
            month: "w-full",
            month_caption: "sr-only",
            month_grid: "w-full table-fixed border-collapse",
            weekdays: "",
            weekday:
              "text-muted-foreground pb-1 text-xs font-normal first-letter:uppercase",
            weeks: "",
            week: "",
            day: "border-border h-px border align-top",
            hidden: "invisible",
            // DayPicker marks today from the runtime's clock; the cell does it
            // only once that can be trusted.
            today: "",
          }}
          components={components}
          labels={{
            // The default adds an English "Today, " from the runtime's clock.
            labelGridcell: (date) => format(date, "PPPP", { locale }),
          }}
          formatters={{
            formatWeekdayName: (weekday) => format(weekday, "EEE", { locale }),
          }}
          hideNavigation
          locale={locale}
          month={month}
          onMonthChange={go}
          showOutsideDays={showOutsideDays}
          today={today}
          weekStartsOn={weekStartsOn}
        />
      </div>
    </MonthCalendarContext.Provider>
  );
}

export { MonthCalendar };
