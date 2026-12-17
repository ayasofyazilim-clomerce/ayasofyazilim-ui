"use client";
"use no memo";
import { ButtonGroup } from "@ayasofyazilim-clomerce/ui/components/button-group";
import type { Table } from "@tanstack/react-table";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronsLeftIcon,
  ChevronsRightIcon,
} from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useId } from "react";
import { Button } from "../../../../components/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../../../components/select";
import { Localization, MasterDataGridResources } from "../../types";
import { useGridNavigation } from "../../hooks/use-grid-navigation";
import { useGridFilterPushes } from "../../context/filter-pushes";
import { effectiveQuery } from "../../utils/pending-pushes";
import { getTranslations } from "../../utils/translation-utils";
import { RowCountSummary } from "../row-count-summary";

interface PaginationProps<TData> {
  table: Table<TData>;
  pageSizeOptions?: number[];
  t?: MasterDataGridResources;
  localization?: Localization;
  unfilteredRowCount?: number;
  navigate?: (url: string, options?: { replace?: boolean }) => void;
  pending?: boolean;
  /** Write the page to the un-prefixed URL keys (a default-mode grid). A grid
   *  with `urlState` keeps its page itself, so this effect stays out. */
  syncsUrl?: boolean;
}

export function Pagination<TData>({
  table,
  pageSizeOptions = [10, 20, 30, 40, 50],
  t,
  localization,
  unfilteredRowCount,
  navigate: navigateProp,
  pending,
  syncsUrl = true,
}: PaginationProps<TData>) {
  const { navigate: ownNavigate } = useGridNavigation();
  const navigate = navigateProp ?? ownNavigate;
  const pathname = usePathname();
  const searchParams = useSearchParams();
  // With the filter pushes in flight: the address alone would put back a page
  // that a filter change has just left, or drop the filter itself.
  const query = effectiveQuery(
    useGridFilterPushes()?.pending ?? null,
    searchParams?.toString() ?? ""
  );
  const pagination = table.getState().pagination;
  const rowsPerPageLabelId = useId();

  const allPageSizeOptions = pageSizeOptions.includes(pagination.pageSize)
    ? pageSizeOptions
    : [...pageSizeOptions, pagination.pageSize].sort((a, b) => a - b);

  useEffect(() => {
    if (!syncsUrl) return;
    const params = new URLSearchParams(query);
    const skipCount = pagination.pageIndex * pagination.pageSize;
    const maxResultCount = pagination.pageSize;

    const currentSkipCount = Number(params.get("skipCount")) || 0;
    const currentMaxResultCount =
      Number(params.get("maxResultCount")) || 10;

    const needsUpdate =
      currentSkipCount !== skipCount ||
      currentMaxResultCount !== maxResultCount;

    if (!needsUpdate) return;

    if (currentMaxResultCount !== maxResultCount) {
      params.set("maxResultCount", maxResultCount.toString());
    }
    if (currentSkipCount !== skipCount) {
      params.set("skipCount", skipCount.toString());
    }

    if (maxResultCount === 10) {
      params.delete("maxResultCount");
    }
    if (skipCount === 0) {
      params.delete("skipCount");
    }

    navigate(`${pathname}?${params.toString()}`, { replace: true });
  }, [
    pagination.pageIndex,
    pagination.pageSize,
    pathname,
    query,
    navigate,
    syncsUrl,
  ]);

  return (
    <div className="flex items-center flex-wrap gap-4">
      {(table.getIsAllPageRowsSelected() || table.getIsSomeRowsSelected()) && (
        <div className="text-sm text-muted-foreground text-nowrap">
          {table.getFilteredSelectedRowModel().rows.length}{" "}
          {getTranslations("pagination.of", t)}{" "}
          {table.getFilteredRowModel().rows.length}{" "}
          {getTranslations("pagination.rowsSelected", t)}
        </div>
      )}

      <div className="flex items-center flex-wrap gap-2 w-full sm:w-auto ml-auto">
        <div className="flex items-center w-full justify-between gap-2 sm:w-auto md:mr-4">
          <p id={rowsPerPageLabelId} className="text-sm font-medium">
            {getTranslations("pagination.rowsPerPage", t)}
          </p>
          <Select
            value={`${pagination.pageSize}`}
            onValueChange={(value) => {
              table.setPageSize(Number(value));
            }}
          >
            <SelectTrigger
              size="sm"
              className="w-18"
              aria-labelledby={rowsPerPageLabelId}
            >
              <SelectValue placeholder={pagination.pageSize} />
            </SelectTrigger>
            <SelectContent side="top">
              {allPageSizeOptions.map((pageSize) => (
                <SelectItem key={pageSize} value={`${pageSize}`}>
                  {pageSize}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center justify-center text-sm font-medium mr-auto gap-2">
          {getTranslations("pagination.page", t)}{" "}
          {table.getPageCount() === 0 ? 0 : pagination.pageIndex + 1}{" "}
        {getTranslations("pagination.of", t)} {table.getPageCount()}
        <RowCountSummary
        table={table}
        t={t}
        localization={localization}
        unfilteredRowCount={unfilteredRowCount}
        pending={pending}
      />
        </div>
        
        <ButtonGroup>
          <Button
            variant="outline"
            size="icon-sm"
            onClick={() => table.setPageIndex(0)}
            disabled={!table.getCanPreviousPage()}
            title={getTranslations("pagination.firstPage", t)}
          >
            <span className="sr-only">
              {getTranslations("pagination.firstPage", t)}
            </span>
            <ChevronsLeftIcon className="h-4 w-4" />
          </Button>

          <Button
            variant="outline"
            size="icon-sm"
            onClick={() => table.previousPage()}
            disabled={!table.getCanPreviousPage()}
            title={getTranslations("pagination.previousPage", t)}
          >
            <span className="sr-only">
              {getTranslations("pagination.previousPage", t)}
            </span>
            <ChevronLeftIcon className="h-4 w-4" />
          </Button>

          <Button
            variant="outline"
            size="icon-sm"
            onClick={() => table.nextPage()}
            disabled={!table.getCanNextPage()}
            title={getTranslations("pagination.nextPage", t)}
          >
            <span className="sr-only">
              {getTranslations("pagination.nextPage", t)}
            </span>
            <ChevronRightIcon className="h-4 w-4" />
          </Button>

          <Button
            variant="outline"
            size="icon-sm"
            onClick={() => table.setPageIndex(table.getPageCount() - 1)}
            disabled={!table.getCanNextPage()}
            title={getTranslations("pagination.lastPage", t)}
          >
            <span className="sr-only">
              {getTranslations("pagination.lastPage", t)}
            </span>
            <ChevronsRightIcon className="h-4 w-4" />
          </Button>
        </ButtonGroup>
      </div>
    </div>
  );
}
