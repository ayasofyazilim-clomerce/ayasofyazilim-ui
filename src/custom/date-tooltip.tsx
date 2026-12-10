"use client";

import React from "react";
import { ClockIcon } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@ayasofyazilim-clomerce/ui/components/tooltip";
import {
  formatToLocalizedDate,
  type Localization,
} from "@ayasofyazilim-clomerce/ui/lib/format-date";

// Kept so existing imports work. A server component must import these from
// `lib/format-date`: through this "use client" module they are client references.
export { formatToLocalizedDate };
export type { Localization };

/** The row labels in the tooltip; English by default. */
export type DateTooltipLabels = {
  /** The row with the date in UTC. Default `UTC:`. */
  utc?: string;
  /** The row with the date in the tenant's time zone. Default `Tenant:`. */
  tenant?: string;
  /** The row with the date in the viewer's own time zone. Default `You:`. */
  user?: string;
};

function DateTooltip({
  icon = <ClockIcon className="w-4 h-4" />,
  date,
  dateOptions = {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  },
  localization,
  labels,
}: {
  icon?: React.ReactNode;
  date: string | Date;
  dateOptions?: Intl.DateTimeFormatOptions;
  localization: Localization;
  labels?: DateTooltipLabels;
}) {
  const tenantDate = formatToLocalizedDate({
    localization,
    date,
    dateOptions,
    timeZone: localization.timeZone,
  });
  const utcDate = formatToLocalizedDate({
    localization,
    date,
    dateOptions,
    timeZone: "UTC",
  });
  const userDate = formatToLocalizedDate({ localization, date, dateOptions });
  return (
    <Tooltip>
      <TooltipTrigger
        className="flex items-center gap-1 rounded-sm underline decoration-dotted underline-offset-2 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        asChild
      >
        {/* Focusable with the button role rather than a <button>: tables render
            this date inside their own buttons and links, where a nested
            <button> is invalid HTML. */}
        <div role="button" tabIndex={0}>
          {icon} {tenantDate}
        </div>
      </TooltipTrigger>
      <TooltipContent className="bg-popover text-popover-foreground border border-border z-100 [&_svg]:fill-popover dark:[&_svg]:fill-popover">
        <p className="flex justify-between">
          <span className="font-semibold mr-2">
            {labels?.utc ?? "UTC:"}
          </span>
          {utcDate}
        </p>
        <p className="flex justify-between">
          <span className="font-semibold mr-2">
            {labels?.tenant ?? "Tenant:"}
          </span>
          {tenantDate}
        </p>
        <p className="flex justify-between">
          <span className="font-semibold mr-2">
            {labels?.user ?? "You:"}
          </span>
          {userDate}
        </p>
      </TooltipContent>
    </Tooltip>
  );
}

export default DateTooltip;
