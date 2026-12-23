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
  /** Whether the row's save is running; its editors are locked until it ends. */
  isRowSaving: (rowId: string) => boolean;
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
  setEditingRows: setRowsState,
  editing,
}: UseEditingProps<TData>): UseEditingReturn<TData> {
  const editingRowsRef = useRef<Record<string, Record<string, unknown>>>({});
  editingRowsRef.current = editingRows;
  // The rows, read when a save runs rather than captured: `saveEditingRow` is a column dependency,
  // so depending on `data` would rebuild the columns on every data change (a sort, a reload) and
  // remount the select and action cells under the keyboard's focus.
  const dataRef = useRef(data);
  // The app's callbacks, read when they run for the same reason: an app that
  // writes its config inline passes new ones on every render, and the columns
  // must not rebuild (and remount every cell) because of it.
  const callbacksRef = useRef({ editing, onDataChange, getRowId });
  useLayoutEffect(() => {
    dataRef.current = data;
    callbacksRef.current = { editing, onDataChange, getRowId };
  });
  const savingRowsRef = useRef(new Set<string>());
  // What a save reads: every change handed over so far, also one React has not
  // rendered yet (`editingRowsRef` is what the cells draw). A commit takes the
  // state again, so a reset from outside this hook counts here too.
  const latestRowsRef = useRef(editingRows);
  useLayoutEffect(() => {
    latestRowsRef.current = editingRows;
  }, [editingRows]);
  const setEditingRows = useCallback<typeof setRowsState>(
    (updater) => {
      latestRowsRef.current = updater(latestRowsRef.current);
      setRowsState(updater);
    },
    [setRowsState]
  );

  const isRowSaving = useCallback(
    (rowId: string) => savingRowsRef.current.has(rowId),
    []
  );

  const startEditingRow = useCallback(
    (rowId: string, row: TData) => {
      const isRowEditable = callbacksRef.current.editing?.isRowEditable;
      if (isRowEditable && !isRowEditable(row)) {
        return;
      }
      setEditingRows((prev) => ({ ...prev, [rowId]: {} }));
    },
    [setEditingRows]
  );

  const cancelEditingRow = useCallback(
    (rowId: string, row: TData) => {
      if (savingRowsRef.current.has(rowId)) return;
      setEditingRows((prev) => withoutKey(prev, rowId));
      callbacksRef.current.editing?.onRowCancel?.(row);
    },
    [setEditingRows]
  );

  const saveEditingRow = useCallback(
    async (rowId: string, row: TData) => {
      if (savingRowsRef.current.has(rowId)) return false;
      const changes = latestRowsRef.current[rowId] || {};
      const typedChanges = changes as Partial<TData>;
      const { editing: current } = callbacksRef.current;

      if (current?.onRowSave) {
        // The row's editors are locked while the save runs, so nothing typed
        // meanwhile can be dropped with the saved changes. A new copy of the
        // row's changes re-renders a memoized row; its content is the same.
        savingRowsRef.current.add(rowId);
        const relock = () =>
          setEditingRows((prev) =>
            prev[rowId] ? { ...prev, [rowId]: { ...prev[rowId] } } : prev
          );
        relock();
        // A rejection or `false` keeps the changes; the app shows its own error.
        let saved: boolean;
        try {
          saved = (await current.onRowSave(row, typedChanges)) !== false;
        } catch {
          saved = false;
        }
        savingRowsRef.current.delete(rowId);
        if (!saved) {
          relock();
          return false;
        }
      }
      const { onDataChange, getRowId } = callbacksRef.current;
      if (onDataChange && Object.keys(changes).length > 0) {
        const data = dataRef.current;
        const updatedData = data.map((item) => {
          const itemId = getRowId
            ? getRowId(item, data.indexOf(item))
            : String(data.indexOf(item));
          return itemId === rowId ? { ...item, ...typedChanges } : item;
        });
        // Another row's save may finish before the app renders this data.
        dataRef.current = updatedData;
        onDataChange(updatedData);
      }

      setEditingRows((prev) => withoutKey(prev, rowId));
      return true;
    },
    [setEditingRows]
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
          const remaining = withoutKey(current, columnId);
          if (cellMode && Object.keys(remaining).length === 0) {
            return withoutKey(prev, rowId);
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
    isRowSaving,
    startEditingRow,
    cancelEditingRow,
    saveEditingRow,
    updateCellValue,
  };
}

function withoutKey<T>(record: Record<string, T>, key: string) {
  const rest = { ...record };
  delete rest[key];
  return rest;
}
