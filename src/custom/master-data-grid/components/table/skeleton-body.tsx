"use no memo";
import type { Table as TanStackTable } from "@tanstack/react-table";
import { Skeleton } from "../../../../components/skeleton";
import { TableBody, TableCell, TableRow } from "../../../../components/table";
import { cn } from "../../../../lib/utils";
import {
  getPinningColumnClassNames,
  getPinningColumnStyles,
} from "../../utils/pinning-utils";

/** Rows the grid draws while it loads with no rows to show. */
export const SKELETON_ROW_COUNT = 5;

/** Bar widths, varied per cell so the rows read as text rather than as one block. */
const BAR_WIDTHS = ["w-3/4", "w-1/2", "w-2/3"] as const;

export interface SkeletonBodyProps<TData> {
  table: TanStackTable<TData>;
  /** How many placeholder rows to draw. */
  rowCount?: number;
  /** The grid's `cellClassName` when it is a string; a function needs a row, and there is none yet. */
  cellClassName?: string;
}

/**
 * The body of a grid that is loading and has no rows yet: placeholder rows with one
 * cell per visible column, each at its column's width and pinning, so the frame and
 * the header match the rows that replace them. The rows are decoration: hidden from
 * assistive technology, which reads the frame's `aria-busy` instead.
 */
export function SkeletonBody<TData>({
  table,
  rowCount = SKELETON_ROW_COUNT,
  cellClassName,
}: SkeletonBodyProps<TData>) {
  const columns = table.getVisibleLeafColumns();
  return (
    <TableBody aria-hidden="true" data-slot="table-body-skeleton">
      {Array.from({ length: rowCount }, (_, rowIndex) => (
        <TableRow key={rowIndex} className="hover:bg-transparent">
          {columns.map((column, columnIndex) => (
            <TableCell
              key={column.id}
              style={getPinningColumnStyles(column)}
              className={cn(
                cellClassName,
                "h-9 py-0 last:border-0! first:border-0!",
                getPinningColumnClassNames(column)
              )}
            >
              <Skeleton
                className={cn(
                  "h-4",
                  column.id === "select"
                    ? "mx-auto size-4"
                    : BAR_WIDTHS[(rowIndex + columnIndex) % BAR_WIDTHS.length]
                )}
              />
            </TableCell>
          ))}
        </TableRow>
      ))}
    </TableBody>
  );
}
