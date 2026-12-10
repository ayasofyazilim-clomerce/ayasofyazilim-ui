"use no memo";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronsLeftIcon,
  ChevronsRightIcon,
} from "lucide-react";
import { Table } from "@tanstack/react-table";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { Button } from "@ayasofyazilim-clomerce/ui/components/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@ayasofyazilim-clomerce/ui/components/select";
import { useTanstackTableLabels } from "../labels";
import { TanstackTableLabels } from "../types";

interface TanstackTablePaginationProps<TData> {
  pagination: {
    pageIndex: number;
    pageSize: number;
  };
  table: Table<TData>;
  labels?: Pick<
    TanstackTableLabels,
    | "goToFirstPage"
    | "goToPreviousPage"
    | "goToNextPage"
    | "goToLastPage"
    | "rowsPerPage"
    | "pageOf"
    | "rowsSelected"
  >;
}

export function TanstackTablePagination<TData>(
  props: TanstackTablePaginationProps<TData>
) {
  const { table, pagination } = props;
  const labels = useTanstackTableLabels(props.labels);
  const { replace } = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    const params = new URLSearchParams(searchParams.toString());

    if (Number(searchParams?.get("maxResultCount")) !== pagination.pageSize) {
      params.set("maxResultCount", pagination.pageSize.toString());
    }
    if (
      Number(searchParams?.get("skipCount")) !==
      pagination.pageIndex * pagination.pageSize
    ) {
      params.set(
        "skipCount",
        (pagination.pageIndex * pagination.pageSize).toString()
      );
    }
    if (Number(params?.get("maxResultCount")) === 10) {
      params.delete("maxResultCount");
    }
    if (Number(params?.get("skipCount")) === 0) {
      params.delete("skipCount");
    }

    replace(`${pathname}?${params.toString()}`);
  }, [pagination, replace, pathname, searchParams]);

  return (
    <div className="flex items-center flex-wrap">
      {table.getIsSomeRowsSelected() && (
        <div className="text-sm text-muted-foreground text-nowrap">
          {labels.rowsSelected(
            table.getFilteredSelectedRowModel().rows.length,
            table.getFilteredRowModel().rows.length
          )}
        </div>
      )}
      <div className="flex items-center flex-wrap gap-2 w-full sm:w-auto ml-auto">
        <div className="flex items-center w-full justify-between gap-2 sm:w-auto md:mr-4">
          <p className="text-sm font-medium">{labels.rowsPerPage}</p>
          <Select
            value={`${table.getState().pagination.pageSize}`}
            onValueChange={(value) => {
              table.setPageSize(Number(value));
            }}
          >
            <SelectTrigger className="h-8 w-[70px]">
              <SelectValue placeholder={table.getState().pagination.pageSize} />
            </SelectTrigger>
            <SelectContent side="top">
              {[10, 20, 30, 40, 50].map((pageSize) => (
                <SelectItem key={pageSize} value={`${pageSize}`}>
                  {pageSize}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center justify-center text-sm font-medium mr-auto">
          {labels.pageOf(
            table.getState().pagination.pageIndex + 1,
            table.getPageCount()
          )}
        </div>
        <div className="flex items-center gap-x-2">
          <Button
            variant="outline"
            className="hidden h-8 w-8 p-0 lg:flex"
            onClick={() => table.setPageIndex(0)}
            disabled={!table.getCanPreviousPage()}
          >
            <span className="sr-only">{labels.goToFirstPage}</span>
            <ChevronsLeftIcon className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            className="h-8 w-8 p-0"
            onClick={() => table.previousPage()}
            disabled={!table.getCanPreviousPage()}
          >
            <span className="sr-only">{labels.goToPreviousPage}</span>
            <ChevronLeftIcon className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            className="h-8 w-8 p-0"
            onClick={() => table.nextPage()}
            disabled={!table.getCanNextPage()}
          >
            <span className="sr-only">{labels.goToNextPage}</span>
            <ChevronRightIcon className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            className="hidden h-8 w-8 p-0 lg:flex"
            onClick={() => table.setPageIndex(table.getPageCount() - 1)}
            disabled={!table.getCanNextPage()}
          >
            <span className="sr-only">{labels.goToLastPage}</span>
            <ChevronsRightIcon className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
