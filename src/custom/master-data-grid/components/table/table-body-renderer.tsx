"use no memo";
import type { Row, Table as TanStackTable } from "@tanstack/react-table";
import { ChevronDown, ChevronRight, MinusCircle } from "lucide-react";
import React from "react";
import { Button } from "../../../../components/button";
import { TableBody, TableCell, TableRow } from "../../../../components/table";
import { cn } from "../../../../lib/utils";
import { renderContent } from "./column-content.internal";
import { GridRow, MemoGridRow, type GridRowProps } from "./grid-row";
import { SelectRowsCheckbox } from "./select-rows-checkbox";
import type {
  GroupingConfig,
  MasterDataGridResources,
  RowEventsConfig,
} from "../../types";
import { isNullGroup } from "../../utils/group-expansion";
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
  groupFallbackRenderer?: GroupingConfig["groupFallbackRenderer"];
  /** `grouping.renderGroupLabel`: the header's text, inside the grid's button. */
  renderGroupLabel?: GroupingConfig["renderGroupLabel"];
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
  renderGroupLabel,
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
      if (row.getIsGrouped() && !isNullGroup(row)) {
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
                hideNullGroups && isNullGroup(row) ? null : (
                  (() => {
                    const parentRow = hideGroupParentRows
                      ? parentRowLookup?.get(String(row.groupingValue))
                      : undefined;
                    if (parentRow) {
                      // Named after its group, as a default header would be;
                      // aria-expanded says whether it is open.
                      const parentLabel = String(
                        groupRowLookup?.get(String(row.groupingValue)) ??
                          row.groupingValue
                      );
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
                                      type="button"
                                      variant="ghost"
                                      size="icon-xs"
                                      onClick={row.getToggleExpandedHandler()}
                                      aria-expanded={row.getIsExpanded()}
                                      aria-label={parentLabel}
                                    >
                                      {row.getIsExpanded() ? (
                                        <ChevronDown className="h-4 w-4 text-muted-foreground" />
                                      ) : (
                                        <ChevronRight className="h-4 w-4 text-muted-foreground" />
                                      )}
                                    </Button>
                                    {renderContent(
                                      cell.column.columnDef.cell,
                                      cell.getContext()
                                    )}
                                  </div>
                                ) : (
                                  renderContent(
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
                    const groupLabel = isNullGroup(row)
                      ? undefined
                      : String(groupRowLookup?.get(String(value)) ?? value);
                    // The no-value group shows an icon; this is its name.
                    const groupName =
                      groupLabel ?? getTranslations("table.noGroupValue", t);
                    // Not the sub-groups of a nested group: their rows.
                    const groupRows = row
                      .getLeafRows()
                      .filter((leaf) => !leaf.getIsGrouped());
                    const isExpanded = row.getIsExpanded();
                    const toggle = row.getToggleExpandedHandler();
                    const header = {
                      groupValue: String(value ?? ""),
                      subRows: groupRows.map(
                        (r) => r.original as Record<string, unknown>
                      ),
                      subRowCount: groupRows.length,
                      isExpanded,
                    };
                    const content =
                      groupFallbackRenderer && !renderGroupLabel ? (
                        // Drawn as it was: no button of the grid's own.
                        groupFallbackRenderer({ ...header, toggle })
                      ) : (
                        // A real button, so Tab reaches the header and Enter
                        // and Space open and fold it. It stops its click, so
                        // the row's own click does not toggle a second time.
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          onClick={(event) => {
                            event.stopPropagation();
                            toggle();
                          }}
                          // No fixed height: a 36px button would make the
                          // row (36px with its border) 1px taller.
                          className="flex w-full min-w-0 cursor-pointer items-center gap-2 rounded-sm py-1 text-left outline-hidden focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/50"
                        >
                          {isExpanded ? (
                            <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
                          ) : (
                            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                          )}
                          {renderGroupLabel ? (
                            renderGroupLabel({
                              ...header,
                              label: groupName,
                              hasValue: groupLabel !== undefined,
                              depth: row.depth,
                            })
                          ) : (
                            <>
                              <span>
                                {groupLabel ?? (
                                  <>
                                    <MinusCircle className="size-4 text-muted-foreground" />
                                    <span className="sr-only">{groupName}</span>
                                  </>
                                )}
                              </span>{" "}
                              <span className="text-muted-foreground text-xs">
                                ({groupRows.length})
                              </span>
                            </>
                          )}
                        </button>
                      );
                    return (
                      <TableRow
                        className="bg-muted/30 hover:bg-muted/50 cursor-pointer font-medium"
                        onClick={toggle}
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
                                    { group: groupName }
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
