import { CirclePlusIcon } from "lucide-react";
import { Column } from "@tanstack/react-table";

import { useEffect, useState } from "react";
import { Button } from "@ayasofyazilim-clomerce/ui/components/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@ayasofyazilim-clomerce/ui/components/popover";
import { Separator } from "@ayasofyazilim-clomerce/ui/components/separator";
import { useTanstackTableLabels } from "../labels";
import { TanstackTableDateFilterType, TanstackTableLabels } from "../types";
import {
  DatePicker,
  DateRangePicker,
} from "@ayasofyazilim-clomerce/ui/custom/date-picker";
import { DateRange } from "@ayasofyazilim-clomerce/ui/custom/date-picker/types";
import {
  dateFilterDay,
  datePickerTimeZone,
} from "@ayasofyazilim-clomerce/ui/custom/master-data-grid/utils/server-filter-utils";
import { CalendarDate } from "@internationalized/date";

/**
 * The picked day a URL value stands for, as the browser's midnight (the form
 * both pickers read back as that day). A `yyyy-MM-dd` value is that day; a
 * moment is its day in the zone the filter writes in.
 */
function dayOfParam(value: string | null | undefined): Date | undefined {
  if (!value) return undefined;
  const day = dateFilterDay(value);
  return day ? new Date(day.year, day.month - 1, day.day) : undefined;
}

/**
 * The URL value for a picked day: its midnight in `localStorage.tenantTimeZone`
 * (UTC when unset), the zone DatePicker writes a day in, as an ISO moment. The
 * browser's midnight sent the day before to a server that reads the day in UTC
 * or in the tenant's zone, from a browser ahead of that zone.
 */
function paramOfDay(date: Date): string {
  const day = new CalendarDate(
    date.getFullYear(),
    date.getMonth() + 1,
    date.getDate()
  );
  try {
    return day.toDate(datePickerTimeZone()).toISOString();
  } catch {
    // An unknown zone name must not break the filter.
    return day.toDate("UTC").toISOString();
  }
}

interface TanstackTableDateFilterProps<TData, TValue> {
  accessorKey: string;
  column?: Column<TData, TValue>;
  dateItem: TanstackTableDateFilterType;
  locale?: string;
  onFilter: (accessorKey: string, selectedValues: string) => void;
  onFilterMultiple: (
    filter: {
      accessorKey: string;
      selectedValues: string;
    }[]
  ) => void;
  params: URLSearchParams;
  labels?: Pick<TanstackTableLabels, "cleanFilter">;
}

export function TanstackTableDateFilter<TData, TValue>({
  column,
  accessorKey,
  params,
  onFilter,
  onFilterMultiple,
  dateItem,
  locale,
  labels: _labels,
}: TanstackTableDateFilterProps<TData, TValue>) {
  const title = column?.columnDef?.meta?.toString() || accessorKey;
  const labels = useTanstackTableLabels(_labels);

  // If endAccessorKey is provided, then it is a date range. Otherwise it is a single date.
  const [date, setDate] = useState<Date | DateRange | undefined>(
    dateItem?.endAccessorKey
      ? {
          start: dayOfParam(params?.get(dateItem.startAccessorKey)),
          end: dayOfParam(params?.get(dateItem.endAccessorKey)),
        }
      : dayOfParam(params?.get(dateItem.startAccessorKey))
  );

  useEffect(() => {
    // Compare days, so a value for the same day in another form (an older
    // moment, or `yyyy-MM-dd`) is not rewritten when the filter mounts.
    function isFilterChanged(accessorKey: string, date: Date | undefined) {
      return (
        dayOfParam(params.get(accessorKey))?.getTime() !== date?.getTime()
      );
    }

    function isFiltered(accessorKey: string) {
      return !!params.get(accessorKey);
    }

    const filter: {
      accessorKey: string;
      selectedValues: string;
    }[] = [];

    if (!date) {
      // This works when filters cleared
      if (isFiltered(dateItem.startAccessorKey)) {
        filter.push({
          accessorKey: dateItem.startAccessorKey,
          selectedValues: "",
        });
      }
      if (dateItem?.endAccessorKey && isFiltered(dateItem.endAccessorKey)) {
        filter.push({
          accessorKey: dateItem.endAccessorKey,
          selectedValues: "",
        });
      }

      if (filter.length > 0) {
        onFilterMultiple(filter);
      }
      return;
    }

    if (date instanceof Date) {
      // It's a single date, no endAccessorKey
      if (isFilterChanged(dateItem?.startAccessorKey, date)) {
        onFilter(dateItem?.startAccessorKey, paramOfDay(date));
      }
      return;
    }

    if (!dateItem.canFilteredBySingleDate && (!date.start || !date.end)) return;

    if (isFilterChanged(dateItem.startAccessorKey, date.start)) {
      filter.push({
        accessorKey: dateItem.startAccessorKey,
        selectedValues: date.start ? paramOfDay(date.start) : "",
      });
    }

    if (
      dateItem.endAccessorKey &&
      isFilterChanged(dateItem.endAccessorKey, date.end)
    ) {
      filter.push({
        accessorKey: dateItem.endAccessorKey,
        selectedValues: date.end ? paramOfDay(date.end) : "",
      });
    }

    if (filter.length > 0) {
      onFilterMultiple(filter);
    }
  }, [date, dateItem, onFilter, onFilterMultiple, params]);

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="h-8 border-dashed">
          <CirclePlusIcon className="mr-2 h-4 w-4" />
          {title}
          {/* The state holds each picked day as the browser's midnight, so it
              is formatted in the browser's zone. */}
          {date && !(date instanceof Date) && date.start && (
            <div className="hidden space-x-1 md:flex">
              <Separator orientation="vertical" className="mx-2 h-4" />
              {date.start.toLocaleDateString(locale)} -
              {date.end && ` ${date.end.toLocaleDateString(locale)}`}
            </div>
          )}
          {date instanceof Date && (
            <div className="hidden space-x-1 md:flex">
              <Separator orientation="vertical" className="mx-2 h-4" />
              {date.toLocaleDateString(locale)}
            </div>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="p-0 w-full min-w-fit" align="start">
        {dateItem?.endAccessorKey ? (
          <DateRangePicker
            id={dateItem.startAccessorKey}
            classNames={{
              dateInput: "border-0 border-b rounded-none",
            }}
            locale={locale}
            onChange={(_date) => {
              setDate(_date);
            }}
            defaultValues={date as DateRange}
          />
        ) : (
          <DatePicker
            id={dateItem.endAccessorKey || ""}
            locale={locale}
            // Keep the picked day as the browser's midnight, like the range
            // picker's days: `onChange` gives midnight in the tenant's zone,
            // which is another day in a browser behind that zone.
            onCalendarDateChange={(day) => {
              setDate(dayOfParam(day));
            }}
            defaultValue={date as Date | undefined}
          />
        )}
        <div className="p-1">
          <Button
            onClick={() => setDate(undefined)}
            variant="ghost"
            className="justify-center text-center w-full hover:bg-accent text-accent-foreground"
          >
            {labels.cleanFilter}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
