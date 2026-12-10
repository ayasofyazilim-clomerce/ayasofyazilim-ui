"use client";
"use no memo";
import {
  getCoreRowModel,
  getExpandedRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  SortingState,
  useReactTable,
  VisibilityState,
} from "@tanstack/react-table";
import { Table as TableType } from "@tanstack/react-table";
import { useCallback, useMemo, useRef, useState } from "react";

import {
  TanstackTableActionDialogs,
  TanstackTablePagination,
  TanstackTablePlainTable,
  TanstackTableToolbar,
} from "./fields";
import { TanstackTableLabelsProvider } from "./labels";

import {
  TanstackBaseProps,
  TanstackTablePropsType,
  TanstackTableRowActionsType,
  TanstackTableTableActionsType,
} from "./types";
import {
  CellWithActions,
  EditableTanstackTable,
  NonEditableTanstackTable,
} from "./utils";

export default function TanstackTable<TData, TValue>({
  data,
  rowCount,
  columns,
  columnOrder,
  columnVisibility,
  pinColumns,
  rowActions,
  tableActions,
  selectedRowAction,
  expandedRowComponent,
  fillerColumn,
  editable,
  excludeColumns,
  onTableDataChange,
  filters,
  title,
  resizeable = true,
  showPagination = true,
  labels,
}: TanstackTablePropsType<TData, TValue>) {
  const commonProps = {
    labels,
    pinColumns,
    columnOrder,
    columnVisibility,
    rowActions,
    tableActions,
    selectedRowAction,
    excludeColumns,
    expandedRowComponent,
    title,
    resizeable,
  };
  if (editable) {
    return (
      <TanstackBase<TData, TValue>
        {...commonProps}
        {...EditableTanstackTable({ initialData: data, onTableDataChange })}
        columns={columns}
        editable
        fillerColumn={fillerColumn}
      />
    );
  }
  return (
    <TanstackBase<TData, TValue>
      {...commonProps}
      {...NonEditableTanstackTable(data, rowCount || 0)}
      columns={columns}
      editable={false}
      filters={filters}
      fillerColumn={fillerColumn}
      showPagination={showPagination}
    />
  );
}

function TanstackBase<TData, TValue>(props: TanstackBaseProps<TData, TValue>) {
  const {
    data,
    columns,
    columnOrder,
    rowCount,
    columnVisibility,
    pinColumns,
    rowActions,
    tableActions,
    selectedRowAction,
    expandedRowComponent,
    fillerColumn,
    editable,
    excludeColumns,
    onPaginationChange,
    onColumnFiltersChange,
    columnFilters,
    pagination,
    filters,
    meta,
    showPagination,
    title,
    resizeable,
    labels,
  } = props;
  const [sorting, setSorting] = useState<SortingState>([]);
  const [colVisibility, setColumnVisibility] = useState<VisibilityState>(
    columnVisibility
      ? Object.fromEntries(
          columns.map((col) => [
            col.id || "",

            columnVisibility?.columns.includes(
              (col.id || "") as keyof TData
            ) ===
              (columnVisibility.type === "show"),
          ])
        )
      : {}
  );
  const [rowAction, setRowAction] = useState<
    (TanstackTableRowActionsType<TData> & { row: TData }) | null
  >(null);
  const [tableAction, setTableAction] =
    useState<TanstackTableTableActionsType<TData> | null>(null);

  const tableRef = useRef<TableType<TData> | null>(null);

  const tableColumns = useMemo(() => {
    const _columns = [...columns].filter(
      (col) => !excludeColumns?.includes(col.id as keyof TData)
    );

    if (rowActions) {
      _columns.push({
        id: "actions",
        cell: ({ row }) =>
          tableRef.current
            ? CellWithActions(tableRef.current, row, rowActions, setRowAction)
            : null,
      });
    }
    if (!resizeable) return _columns;
    return _columns.map((col) => ({
      ...col,
      minSize: fillerColumn === col.id ? 600 : undefined,
    }));
  }, [columns, rowActions, excludeColumns, resizeable, fillerColumn]);

  const getRowId = useCallback(
    (row: TData, index: number) =>
      editable ? index.toString() : (row as TData & { id: string }).id,
    [editable]
  );

  const table = useReactTable({
    data,
    columns: tableColumns,
    getRowId,
    columnResizeMode: "onChange",
    columnResizeDirection: "ltr",
    state: {
      sorting,
      columnVisibility: colVisibility,
      columnFilters,
      pagination,
    },
    initialState: {
      columnOrder: columnOrder as string[],
      columnPinning: {
        left: [
          "expanded-content",
          "select",
          ...((pinColumns as string[]) ?? []),
        ],
        right: ["actions"],
      },
    },
    enableRowSelection: true,
    enableColumnResizing: true,
    enableColumnPinning: true,
    manualPagination: true,
    getRowCanExpand: () => !!expandedRowComponent,
    getCoreRowModel: getCoreRowModel(),
    onSortingChange: setSorting,
    getSortedRowModel: getSortedRowModel(),
    onColumnVisibilityChange: setColumnVisibility,
    getPaginationRowModel: getPaginationRowModel(),
    getExpandedRowModel: getExpandedRowModel(),
    onPaginationChange,
    onColumnFiltersChange,
    rowCount,
    meta,
  });
  tableRef.current = table;
  return (
    <TanstackTableLabelsProvider value={labels}>
      <div className="flex flex-col gap-2 overflow-hidden">
        <TanstackTableToolbar<TData>
          title={title}
          table={table}
          filters={filters}
          selectedRowAction={selectedRowAction}
          tableActions={tableActions}
          tableData={data}
          setTableAction={setTableAction}
          editable={editable}
        />
        <div className="rounded-md border overflow-auto flex-1 h-0 max-h-max">
          <TanstackTablePlainTable
            resizeable={resizeable}
            table={table}
            columns={tableColumns}
            editable={editable}
            expandedRowComponent={expandedRowComponent}
            fillerColumn={fillerColumn}
          />
        </div>
        {pagination && showPagination && (
          <TanstackTablePagination table={table} pagination={pagination} />
        )}
        <TanstackTableActionDialogs
          tableAction={tableAction}
          setTableAction={setTableAction}
          rowAction={rowAction}
          setRowAction={setRowAction}
        />
      </div>
    </TanstackTableLabelsProvider>
  );
}
