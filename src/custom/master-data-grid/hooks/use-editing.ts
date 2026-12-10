import { useCallback, useLayoutEffect, useRef } from "react";

export interface UseEditingProps<TData> {
  data: TData[];
  getRowId?: (row: TData, index: number) => string;
  onDataChange?: (data: TData[]) => void;
  editingRows: Record<string, Record<string, unknown>>;
  setEditingRows: (
    updater: (
      prev: Record<string, Record<string, unknown>>
    ) => Record<string, Record<string, unknown>>
  ) => void;
  editing?: {
    mode?: "cell" | "row";
    isRowEditable?: (row: TData) => boolean;
    onRowSave?: (
      row: TData,
      changes: Partial<TData>
    ) => void | boolean | Promise<void | boolean>;
    onRowCancel?: (row: TData) => void;
  };
}

/** A cell's change, with the value the row was loaded with when the cell knows it. */
export interface CellUpdateOptions {
  original: unknown;
}

export interface UseEditingReturn<TData> {
  editingRowsRef: React.RefObject<Record<string, Record<string, unknown>>>;
  startEditingRow: (rowId: string, row: TData) => void;
  cancelEditingRow: (rowId: string, row: TData) => void;
  /** Resolves `true` when the changes were saved, `false` when they were kept. */
  saveEditingRow: (rowId: string, row: TData) => Promise<boolean>;
  updateCellValue: (
    rowId: string,
    columnId: string,
    value: unknown,
    options?: CellUpdateOptions
  ) => void;
}

export function useEditing<TData>({
  data,
  getRowId,
  onDataChange,
  editingRows,
  setEditingRows,
  editing,
}: UseEditingProps<TData>): UseEditingReturn<TData> {
  const editingRowsRef = useRef<Record<string, Record<string, unknown>>>({});
  editingRowsRef.current = editingRows;
  // The rows, read when a save runs rather than captured: `saveEditingRow` is a column dependency,
  // so depending on `data` would rebuild the columns on every data change (a sort, a reload) and
  // remount the select and action cells under the keyboard's focus.
  const dataRef = useRef(data);
  useLayoutEffect(() => {
    dataRef.current = data;
  });

  const startEditingRow = useCallback(
    (rowId: string, row: TData) => {
      if (editing?.isRowEditable && !editing.isRowEditable(row)) {
        return;
      }
      setEditingRows((prev) => ({ ...prev, [rowId]: {} }));
    },
    [editing, setEditingRows]
  );

  const cancelEditingRow = useCallback(
    (rowId: string, row: TData) => {
      setEditingRows((prev) => {
        /* eslint-disable */
        const { [rowId]: removed, ...rest } = prev;
        return rest;
      });
      editing?.onRowCancel?.(row);
    },
    [editing, setEditingRows]
  );

  const saveEditingRow = useCallback(
    async (rowId: string, row: TData) => {
      const changes = editingRowsRef.current[rowId] || {};
      const typedChanges = changes as Partial<TData>;

      if (editing?.onRowSave) {
        // A rejection or `false` keeps the changes; the app shows its own error.
        try {
          if ((await editing.onRowSave(row, typedChanges)) === false) {
            return false;
          }
        } catch {
          return false;
        }
      }
      if (onDataChange && Object.keys(changes).length > 0) {
        const data = dataRef.current;
        const updatedData = data.map((item) => {
          const itemId = getRowId
            ? getRowId(item, data.indexOf(item))
            : String(data.indexOf(item));
          return itemId === rowId ? { ...item, ...typedChanges } : item;
        });
        onDataChange(updatedData);
      }

      setEditingRows((prev) => {
        /* eslint-disable */
        const { [rowId]: removed, ...rest } = prev;
        return rest;
      });
      return true;
    },
    [onDataChange, getRowId, editing, setEditingRows]
  );

  const cellMode = editing?.mode === "cell";
  const updateCellValue = useCallback(
    (
      rowId: string,
      columnId: string,
      value: unknown,
      options?: CellUpdateOptions
    ) => {
      setEditingRows((prev) => {
        const current = prev[rowId];
        if (options && Object.is(value, options.original)) {
          // Back to the loaded value: drop the change. In cell mode a row with
          // no change left is clean again; in row mode it stays open.
          if (!current || !(columnId in current)) return prev;
          /* eslint-disable */
          const { [columnId]: dropped, ...remaining } = current;
          if (cellMode && Object.keys(remaining).length === 0) {
            const { [rowId]: removed, ...rest } = prev;
            return rest;
          }
          return { ...prev, [rowId]: remaining };
        }
        return { ...prev, [rowId]: { ...current, [columnId]: value } };
      });
    },
    [setEditingRows, cellMode]
  );

  return {
    editingRowsRef,
    startEditingRow,
    cancelEditingRow,
    saveEditingRow,
    updateCellValue,
  };
}
