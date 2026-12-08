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
}: {
  icon?: React.ReactNode;
  date: string | Date;
  dateOptions?: Intl.DateTimeFormatOptions;
  localization: Localization;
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
        className="flex items-center gap-1 underline decoration-dotted underline-offset-2"
        asChild
      >
        <div>
          {icon} {tenantDate}
        </div>
      </TooltipTrigger>
      <TooltipContent className="bg-popover text-popover-foreground border border-border z-100 [&_svg]:fill-popover dark:[&_svg]:fill-popover">
        <p className="flex justify-between">
          <span className="font-semibold mr-2">UTC:</span>
          {utcDate}
        </p>
        <p className="flex justify-between">
          <span className="font-semibold mr-2">Tenant:</span>
          {tenantDate}
        </p>
        <p className="flex justify-between">
          <span className="font-semibold mr-2">You:</span>
          {userDate}
        </p>
      </TooltipContent>
    </Tooltip>
  );
}

export default DateTooltip;
