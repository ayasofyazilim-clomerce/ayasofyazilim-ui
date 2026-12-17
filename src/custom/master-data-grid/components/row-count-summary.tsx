"use client";
"use no memo";

import type { Table } from "@tanstack/react-table";
import { Loader2 } from "lucide-react";
import { cn } from "../../../lib/utils";
import type { Localization, MasterDataGridResources } from "../types";
import { getTranslations } from "../utils/translation-utils";
import { Badge } from "@ayasofyazilim-clomerce/ui/components/badge";

interface RowCountSummaryProps<TData> {
  table: Table<TData>;
  t?: MasterDataGridResources;
  localization?: Localization;
  unfilteredRowCount?: number;
  className?: string;
  pending?: boolean;
}

export function RowCountSummary<TData>({
  table,
  t,
  localization,
  unfilteredRowCount,
  className,
  pending,
}: RowCountSummaryProps<TData>) {
  // Resolves to config.rowCount for server-paged grids and to the filtered row
  // count for client-paged ones, which is the total we want in both cases. With
  // groups TanStack counts the lines drawn, headers included, so count the rows.
  const isGrouped =
    table.options.getGroupedRowModel && table.getState().grouping.length > 0;
  const total =
    isGrouped && table.options.rowCount == null
      ? table.getFilteredRowModel().rows.length
      : table.getRowCount();

  // A server-paged grid only holds one page, so counting loaded rows says
  // nothing about the unfiltered total - only the API can supply it there.
  const unfiltered =
    unfilteredRowCount ??
    (table.options.manualPagination
      ? undefined
      : table.getCoreRowModel().rows.length);

  // An explicit locale keeps server and client renders identical. localization
  // .locale is empty until the tenant loads, and "" throws in Intl.
  const locale =
    localization?.locale || (localization?.lang === "tr" ? "tr-TR" : "en-US");
  const format = (value: number) =>
    new Intl.NumberFormat(locale).format(value);

  const count =
    unfiltered != null && unfiltered !== total
      ? `${format(total)} ${getTranslations("pagination.of", t)} ${format(unfiltered)}`
      : format(total);

  // Left unlabelled until the resources define a label, so a missing key shows
  // a bare count rather than an untranslated one.
  const label = t?.["pagination.totalItems"];

  return (
    <Badge
      variant="outline"
      className={cn("rounded-md text-nowrap", className)}
      data-testid="row-count-summary"
    >
      {pending ? (
        <Loader2 aria-hidden className="size-3 animate-spin" />
      ) : label ? (
        `${label}: ${count}`
      ) : (
        count
      )}
    </Badge>
  );
}
