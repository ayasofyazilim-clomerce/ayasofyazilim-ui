"use no memo";
import type { Row, Table as TanStackTable } from "@tanstack/react-table";
import { flexRender } from "@tanstack/react-table";
import { ChevronDown, ChevronRight, MinusCircle } from "lucide-react";
import React from "react";
import { Button } from "../../../../components/button";
import { TableBody, TableCell, TableRow } from "../../../../components/table";
import { cn } from "../../../../lib/utils";
import { GridRow, MemoGridRow, type GridRowProps } from "./grid-row";
import { SelectRowsCheckbox } from "./select-rows-checkbox";
import type { MasterDataGridResources, RowEventsConfig } from "../../types";
import { rowRenderState } from "../../utils/row-memo";
import { selectableRows } from "../../utils/row-selection";
import { getTranslations } from "../../utils/translation-utils";
import type { TreeRowsRender } from "../../utils/tree-rows";
import {
  getPinningCellClassNames,
  getPinningCellStyles,
} from "../../utils/pinning-utils";

interface TableBodyRendererProps<TData> {
  table: TanStackTable<TData>;
  rows: Row<TData>[];
  rowClassName?: string | ((row: TData) => string);
  cellClassName?: string | ((cell: { row: TData; columnId: string }) => string);
  editingRows?: Record<string, Record<string, unknown>>;
  getRowId?: (row: TData, index: number) => string;
  editingEnabled?: boolean;
  markEditedRows?: boolean;
  editingRules?: unknown;
  emptyMessage?: string;
  expansionEnabled?: boolean;
  expansionRenderContent?: (row: TData) => React.ReactNode;
  bodyClassName?: string;
  hideNullGroups?: boolean;
  groupRowLookup?: Map<string, unknown>;
  hideGroupParentRows?: boolean;
  groupFallbackRenderer?: (props: {
    groupValue: string;
    subRows: Record<string, unknown>[];
    subRowCount: number;
    isExpanded: boolean;
    toggle: () => void;
  }) => React.ReactNode;
  /** `selection.groupCheckbox`: a checkbox in every group header. */
  groupCheckbox?: boolean;
  t?: MasterDataGridResources;
  /** Set only when the grid has tree rows (`subRows`). */
  tree?: TreeRowsRender;
  /** Set only when the grid has row callbacks (`rowEvents`). */
  rowEvents?: RowEventsConfig<TData>;
  /** `memoizeRows`: each data row re-renders only when what it draws changes. */
  memoizeRows?: boolean;
}

export function TableBodyRenderer<TData>({
  table,
  rows,
  rowClassName,
  cellClassName,
  editingRows,
  getRowId,
  editingEnabled,
  markEditedRows,
  editingRules,
  emptyMessage,
  expansionEnabled,
  expansionRenderContent,
  bodyClassName,
  hideNullGroups,
  groupRowLookup,
  hideGroupParentRows,
  groupFallbackRenderer,
  groupCheckbox,
  t,
  tree,
  rowEvents,
  memoizeRows,
}: TableBodyRendererProps<TData>) {
  const groupValueSet = React.useMemo(() => {
    if (!hideGroupParentRows) return null;
    const set = new Set<string>();
    rows.forEach((row) => {
      if (
        row.getIsGrouped() &&
        row.groupingValue != null &&
        row.groupingValue !== "null" &&
        row.groupingValue !== ""
      ) {
        set.add(String(row.groupingValue));
      }
    });
    return set;
  }, [hideGroupParentRows, rows]);

  const parentRowLookup = React.useMemo(() => {
    if (!hideGroupParentRows) return null;
    const map = new Map<string, (typeof rows)[number]>();
    table.getCoreRowModel().flatRows.forEach((r) => {
      const id = (r.original as Record<string, unknown>)["id"];
      if (id != null) map.set(String(id), r);
    });
    return map;
  }, [hideGroupParentRows, rows]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <TableBody className={bodyClassName}>
      {rows.length ? (
        rows.map((row) => {
          if (!row.getIsGrouped() && groupValueSet) {
            const rowId = (row.original as Record<string, unknown>)["id"];
            if (rowId != null && groupValueSet.has(String(rowId))) return null;
          }
          const rowProps: GridRowProps<TData> = {
            row,
            mode: "normal",
            rowClassName,
            cellClassName,
            editingRows,
            getRowId,
            editingEnabled,
            markEditedRows,
            editingRules,
            expansionEnabled,
            expansionRenderContent,
            tree,
            rowEvents,
          };
          return (
            <React.Fragment key={row.id}>
              {row.getIsGrouped() ? (
                hideNullGroups &&
                (row.groupingValue == null ||
                  row.groupingValue === "null" ||
                  row.groupingValue === "") ? null : (
                  (() => {
                    const parentRow = hideGroupParentRows
                      ? parentRowLookup?.get(String(row.groupingValue))
                      : undefined;
                    if (parentRow) {
                      return (
                        <TableRow
                          className={cn(
                            typeof rowClassName === "function"
                              ? rowClassName(parentRow.original)
                              : rowClassName,
                            "group"
                          )}
                        >
                          {parentRow.getVisibleCells().map((cell, index) => {
                            const cellClass =
                              typeof cellClassName === "function"
                                ? cellClassName({
                                    row: parentRow.original,
                                    columnId: cell.column.id,
                                  })
                                : cellClassName;
                            return (
                              <TableCell
                                key={cell.id}
                                style={getPinningCellStyles(cell)}
                                className={cn(
                                  cellClass,
                                  "last:border-0! first:border-0! group-last:border-b-0! py-0 h-9 has-[div>input]:px-0 has-[div>button]:px-0",
                                  getPinningCellClassNames(cell)
                                )}
                              >
                                {index === 0 ? (
                                  <div className="flex items-center gap-1">
                                    <Button
                                      variant="ghost"
                                      size="icon-xs"
                                      onClick={row.getToggleExpandedHandler()}
                                      aria-label={
                                        row.getIsExpanded()
                                          ? "Collapse"
                                          : "Expand"
                                      }
                                    >
                                      {row.getIsExpanded() ? (
                                        <ChevronDown className="h-4 w-4 text-muted-foreground" />
                                      ) : (
                                        <ChevronRight className="h-4 w-4 text-muted-foreground" />
                                      )}
                                    </Button>
                                    {flexRender(
                                      cell.column.columnDef.cell,
                                      cell.getContext()
                                    )}
                                  </div>
                                ) : (
                                  flexRender(
                                    cell.column.columnDef.cell,
                                    cell.getContext()
                                  )
                                )}
                              </TableCell>
                            );
                          })}
                        </TableRow>
                      );
                    }
                    const value = row.groupingValue;
                    const groupLabel =
                      value == null || value === "null" || value === ""
                        ? undefined
                        : String(groupRowLookup?.get(String(value)) ?? value);
                    // Not the sub-groups of a nested group: their rows.
                    const groupRows = row
                      .getLeafRows()
                      .filter((leaf) => !leaf.getIsGrouped());
                    const content = groupFallbackRenderer ? (
                      groupFallbackRenderer({
                        groupValue: String(value ?? ""),
                        subRows: groupRows.map(
                          (r) => r.original as Record<string, unknown>
                        ),
                        subRowCount: groupRows.length,
                        isExpanded: row.getIsExpanded(),
                        toggle: row.getToggleExpandedHandler(),
                      })
                    ) : (
                      <div className="flex items-center gap-2">
                        {row.getIsExpanded() ? (
                          <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
                        ) : (
                          <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                        )}
                        <span>
                          {groupLabel ?? (
                            <MinusCircle className="size-4 text-muted-foreground" />
                          )}
                        </span>
                        <span className="text-muted-foreground text-xs">
                          ({groupRows.length})
                        </span>
                      </div>
                    );
                    return (
                      <TableRow
                        className="bg-muted/30 hover:bg-muted/50 cursor-pointer font-medium"
                        onClick={row.getToggleExpandedHandler()}
                      >
                        <TableCell
                          colSpan={row.getVisibleCells().length}
                          className="py-0 h-9"
                          style={{
                            paddingLeft: `${row.depth * 1.5 + 0.75}rem`,
                          }}
                        >
                          {groupCheckbox ? (
                            <div className="flex items-center gap-2">
                              {/* The header folds and opens on a click; the box does not. */}
                              <span
                                className="flex shrink-0"
                                onClick={(event) => event.stopPropagation()}
                              >
                                <SelectRowsCheckbox
                                  table={table}
                                  rows={selectableRows([row])}
                                  aria-label={getTranslations(
                                    "column.selectGroup",
                                    t,
                                    { group: groupLabel ?? "" }
                                  ).trim()}
                                />
                              </span>
                              <div className="min-w-0 flex-1">{content}</div>
                            </div>
                          ) : (
                            content
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })()
                )
              ) : memoizeRows ? (
                <MemoGridRow
                  {...rowProps}
                  renderState={rowRenderState(row, rowProps)}
                />
              ) : (
                <GridRow {...rowProps} />
              )}
            </React.Fragment>
          );
        })
      ) : (
        <TableRow>
          <TableCell
            colSpan={table.getAllColumns().length}
            className="h-24 text-center"
          >
            {emptyMessage}
          </TableCell>
        </TableRow>
      )}
    </TableBody>
  );
}
