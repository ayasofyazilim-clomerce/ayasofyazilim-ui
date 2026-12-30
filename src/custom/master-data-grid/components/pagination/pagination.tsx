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
import { useEffect, useId, useRef } from "react";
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
import { useGridAddressWrites } from "../../context/address-writes";
import { useAddressWrites } from "../../hooks/use-address-writes";
import { readUrlPage } from "../../utils/grid-url-params";
import { effectiveQuery } from "../../utils/pending-writes";
import { getTranslations } from "../../utils/translation-utils";
import { DEFAULT_PAGE_SIZE } from "../../utils/url-scope";
import { RowCountSummary } from "../row-count-summary";

interface PaginationProps<TData> {
  table: Table<TData>;
  pageSizeOptions?: number[];
  t?: MasterDataGridResources;
  localization?: Localization;
  unfilteredRowCount?: number;
  /** `false` hides the total. */
  showRowCount?: boolean;
  navigate?: (url: string, options?: { replace?: boolean }) => void;
  pending?: boolean;
  /** Write the page to the un-prefixed URL keys (a default-mode grid). A grid
   *  with `urlState` keeps its page itself, so this effect stays out. */
  syncsUrl?: boolean;
  /** The page size the URL leaves out (see pageSizeLeftOut). */
  sizeLeftOut?: number;
}

export function Pagination<TData>({
  table,
  pageSizeOptions = [10, 20, 30, 40, 50],
  t,
  localization,
  unfilteredRowCount,
  showRowCount = true,
  navigate: navigateProp,
  pending,
  syncsUrl = true,
  sizeLeftOut = DEFAULT_PAGE_SIZE,
}: PaginationProps<TData>) {
  const { navigate: ownNavigate } = useGridNavigation();
  const navigate = navigateProp ?? ownNavigate;
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const urlQuery = searchParams?.toString() ?? "";
  const grid = useGridAddressWrites();
  const own = useAddressWrites();
  const { pending: pendingWrites, getPending, record, syncedPage } = grid ?? own;
  // A grid settles its own writes (SettleAddressWrites).
  const { settle: settleOwn } = own;
  useEffect(() => settleOwn(urlQuery), [settleOwn, urlQuery]);
  const query = effectiveQuery(pendingWrites, urlQuery);
  const pagination = table.getState().pagination;
  const rowsPerPageLabelId = useId();

  const allPageSizeOptions = pageSizeOptions.includes(pagination.pageSize)
    ? pageSizeOptions
    : [...pageSizeOptions, pagination.pageSize].sort((a, b) => a - b);

  // The table page a first run left for the address's. Until the table has
  // moved, StrictMode's second run must not write the old page over it.
  const adoptedFrom = useRef<string | null>(null);

  // The grid opens on the page and page size its address names. From then on
  // the table owns the page: it is written to the address whenever it moves.
  // When only the address moved (Back, Forward, a link), the table follows its
  // page instead. All compare with the writes in flight, so a filter change
  // that has just left a page does not get it back.
  useEffect(() => {
    if (!syncsUrl) return;
    const params = new URLSearchParams(effectiveQuery(getPending(), urlQuery));
    const skipCount = pagination.pageIndex * pagination.pageSize;
    const maxResultCount = pagination.pageSize;

    // Read as getGridUrlParams does, so the grid and the server page agree on
    // odd values, and a `skipCount` inside a page counts as that page.
    const named = readUrlPage(params);
    const currentMaxResultCount = named.maxResultCount ?? sizeLeftOut;
    const currentSkipCount =
      Math.floor(named.skipCount / currentMaxResultCount) *
      currentMaxResultCount;

    const tablePage = `${pagination.pageIndex}/${pagination.pageSize}`;
    if (adoptedFrom.current === tablePage) return;
    adoptedFrom.current = null;

    if (syncedPage.current === null) {
      // The grid writes no size next to a `skipCount` only when it is the one
      // left out. An address without either says nothing about the size.
      const pageSize =
        named.maxResultCount ??
        (named.skipCount > 0 ? sizeLeftOut : pagination.pageSize);
      const namedPage = Math.floor(named.skipCount / pageSize);
      // Rows paged here have an end the grid knows; a server's page stays.
      const rowCount = table.options.manualPagination ? 0 : table.getRowCount();
      const pageIndex = rowCount
        ? Math.min(namedPage, Math.ceil(rowCount / pageSize) - 1)
        : namedPage;
      if (
        pageIndex !== pagination.pageIndex ||
        pageSize !== pagination.pageSize
      ) {
        // syncedPage stays empty until the table has moved: a pager that an
        // app's loading state replaces meanwhile reads the address again.
        adoptedFrom.current = tablePage;
        table.setPagination({ pageIndex, pageSize });
        return;
      }
    }

    const tableMoved = syncedPage.current !== tablePage;
    syncedPage.current = tablePage;

    const needsUpdate =
      currentSkipCount !== skipCount ||
      currentMaxResultCount !== maxResultCount;

    if (!needsUpdate) return;

    if (!tableMoved) {
      // Rows paged here have an end the grid knows; a server's page stays.
      const rowCount = table.options.manualPagination ? 0 : table.getRowCount();
      const namedPage = Math.floor(named.skipCount / pagination.pageSize);
      const pageIndex = rowCount
        ? Math.min(namedPage, Math.ceil(rowCount / pagination.pageSize) - 1)
        : namedPage;
      if (pageIndex !== pagination.pageIndex) {
        adoptedFrom.current = tablePage;
        table.setPageIndex(pageIndex);
        return;
      }
    }

    if (currentMaxResultCount !== maxResultCount) {
      params.set("maxResultCount", maxResultCount.toString());
    }
    if (currentSkipCount !== skipCount) {
      params.set("skipCount", skipCount.toString());
    }

    if (maxResultCount === sizeLeftOut) {
      params.delete("maxResultCount");
    }
    if (skipCount === 0) {
      params.delete("skipCount");
    }

    const next = params.toString();
    navigate(`${pathname}?${next}`, record(urlQuery, next, { replace: true }));
  }, [
    table,
    pagination.pageIndex,
    pagination.pageSize,
    pathname,
    urlQuery,
    query, // a write of another part, or one that landed
    getPending,
    record,
    syncedPage,
    navigate,
    syncsUrl,
    sizeLeftOut,
  ]);

  return (
    <div className="flex items-center flex-wrap gap-4">
      {table.getFilteredRowModel().rows.length > 0 &&
        Object.values(table.getState().rowSelection).some(Boolean) && (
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
        {showRowCount && (
          <RowCountSummary
            table={table}
            t={t}
            localization={localization}
            unfilteredRowCount={unfilteredRowCount}
            pending={pending}
          />
        )}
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
