import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
} from "react";
import { flushSync } from "react-dom";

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

/** An editor on the page, as its row's Save and Cancel see it. */
export interface RowEditor {
  /** Whether it has a problem, or has solved one and not sent its value yet. */
  isOpen: () => boolean;
  /** Before a save: sends what waits, or shows its problem and returns `false`. */
  check: () => boolean;
  /** Back to the loaded value. */
  reset: () => void;
  getBox: () => HTMLElement | null;
  focus: () => void;
}

/** What the editors tell their rows. */
export interface RowEditors {
  /** Returns the call for when the editor leaves the page. */
  add: (rowId: string, editor: RowEditor) => () => void;
  /** An editor of the row holds something back; `isWhole`: a value the cell shows. */
  open: (rowId: string, isWhole: boolean) => void;
  /** An editor of the row does no longer. */
  close: (rowId: string) => void;
  /** Whether the row is open or changed, as drawn last. */
  has: (rowId: string) => boolean;
}

/** Where a cell's editor belongs, and the value its row was loaded with. */
export interface CellEditing {
  row: RowEditors;
  rowId: string;
  loaded: unknown;
}

export interface UseEditingReturn<TData> {
  editingRowsRef: React.RefObject<Record<string, Record<string, unknown>>>;
  /** Whether the row's save is running; its editors are locked until it ends. */
  isRowSaving: (rowId: string) => boolean;
  startEditingRow: (rowId: string, row: TData) => void;
  cancelEditingRow: (rowId: string, row: TData) => void;
  /** Resolves `true` when the changes were saved, `false` when they were kept. */
  saveEditingRow: (rowId: string, row: TData) => Promise<boolean>;
  rowEditors: RowEditors;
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
  // so depending on `data` would rebuild the columns on every data change (a sort, a reload):
  // every row is drawn again, also memoized ones, and without `getRowId` every cell remounts under
  // the keyboard's focus.
  const dataRef = useRef(data);
  // The `data` of the last commit; `dataRef` can hold a save's rows instead.
  const propRef = useRef(data);
  // The app's callbacks, read when they run for the same reason: an app that
  // writes its config inline passes new ones on every render, and the columns
  // must not rebuild because of it (which draws every row again, and without
  // `getRowId` remounts every cell).
  const callbacksRef = useRef({ editing, onDataChange, getRowId });
  useLayoutEffect(() => {
    dataRef.current = data;
    propRef.current = data;
    callbacksRef.current = { editing, onDataChange, getRowId };
  });
  const [, renderNow] = useReducer((count: number) => count + 1, 0);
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

  const editorsRef = useRef(new Map<string, Set<RowEditor>>());
  const editorsOf = useCallback(
    (rowId: string) => [...(editorsRef.current.get(rowId) ?? [])],
    []
  );
  const rowEditors = useMemo<RowEditors>(
    () => ({
      add: (rowId, editor) => {
        const all = editorsRef.current;
        const editors = all.get(rowId) ?? new Set();
        all.set(rowId, editors.add(editor));
        return () => {
          editors.delete(editor);
          if (editors.size === 0) all.delete(rowId);
        };
      },
      open: (rowId, isWhole) => {
        const { editing, getRowId } = callbacksRef.current;
        // An open row in row mode has its entry already.
        if (editing?.mode !== "cell" || latestRowsRef.current[rowId]) return;
        // Without `getRowId` an app that renders on `onDirtyChange` can mount
        // all cells anew: at the first key, nobody could type a date.
        if (!getRowId && !isWhole) return;
        setEditingRows((prev) => (prev[rowId] ? prev : { ...prev, [rowId]: {} }));
      },
      close: (rowId) => {
        if (callbacksRef.current.editing?.mode !== "cell") return;
        if (editorsOf(rowId).some((editor) => editor.isOpen())) return;
        setEditingRows((prev) =>
          prev[rowId] && Object.keys(prev[rowId]).length === 0
            ? withoutKey(prev, rowId)
            : prev
        );
      },
      has: (rowId) => rowId in editingRowsRef.current,
    }),
    [setEditingRows, editorsOf]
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
      for (const editor of editorsOf(rowId)) editor.reset();
      setEditingRows((prev) => withoutKey(prev, rowId));
      callbacksRef.current.editing?.onRowCancel?.(row);
    },
    [setEditingRows, editorsOf]
  );

  const saveEditingRow = useCallback(
    async (rowId: string, row: TData) => {
      if (savingRowsRef.current.has(rowId)) return false;
      const blocking = editorsOf(rowId).filter((editor) => !editor.check());
      if (blocking.length > 0) {
        blocking.sort(byPlaceOnPage)[0]?.focus();
        return false;
      }
      const changes = latestRowsRef.current[rowId] || {};
      const typedChanges = changes as Partial<TData>;
      const hasChanges = Object.keys(changes).length > 0;
      const { editing: current } = callbacksRef.current;
      if (current?.mode === "cell" && !hasChanges) {
        // Only a problem had opened the row, and it is solved.
        setEditingRows((prev) => withoutKey(prev, rowId));
        return true;
      }
      // The row as loaded; an app may write into the object during the save.
      const loaded = { ...row };
      const isTopLevel = dataRef.current.includes(row);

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
        if (saved && hasChanges && callbacksRef.current.onDataChange) {
          // Render what the app has set, such as a reload it awaited, so that
          // `dataRef` holds those rows. The update makes React include it.
          const rows = dataRef.current;
          const prop = propRef.current;
          flushSync(renderNow);
          // Still the old `data`: keep what another row's save has just written,
          // which the app may render later (in a transition, say).
          if (propRef.current === prop) dataRef.current = rows;
        }
        savingRowsRef.current.delete(rowId);
        if (!saved) {
          relock();
          return false;
        }
      }
      const { onDataChange, getRowId } = callbacksRef.current;
      if (onDataChange && hasChanges) {
        const data = dataRef.current;
        let index = data.findIndex((item, i) =>
          getRowId ? getRowId(item, i) === rowId : item === row
        );
        if (!getRowId && index < 0) {
          index = data.findIndex((_, i) => String(i) === rowId);
        }
        const target = data[index];
        const isSameObject = target === row;
        // Without ids, only a row that is otherwise as loaded is the saved one:
        // a reload can move the rows, or reuse their objects.
        const typed = isSameObject ? typedChanges : {};
        const isSavedRow = getRowId
          ? index >= 0
          : sameFields({ ...target, ...typed }, { ...loaded, ...typed });
        // A field that changed during the save keeps the app's value.
        const toWrite = (Object.keys(changes) as (keyof TData)[]).filter(
          (key) =>
            isSavedRow &&
            (isSameObject || Object.is(target?.[key], loaded[key]))
        );
        // With nothing to write, a call could put old rows over a reload that
        // is still on its way. Sub-rows are the app's to write: it hears of them.
        if (toWrite.length > 0 || !isTopLevel) {
          const written = Object.fromEntries(
            toWrite.map((key) => [key, typedChanges[key]])
          );
          const updatedData = data.map((item, i) =>
            i === index ? { ...item, ...written } : item
          );
          // Another row's save may finish before the app renders this data. The
          // grid's next commit takes the app's rows again.
          dataRef.current = updatedData;
          onDataChange(updatedData);
        }
      }

      setEditingRows((prev) => withoutKey(prev, rowId));
      return true;
    },
    [setEditingRows, editorsOf]
  );

  const cellMode = editing?.mode === "cell";
  const updateCellValue = useCallback(
    (
      rowId: string,
      columnId: string,
      value: unknown,
      options?: CellUpdateOptions
    ) => {
      const isOpen = editorsOf(rowId).some((editor) => editor.isOpen());
      setEditingRows((prev) => {
        const current = prev[rowId];
        if (options && Object.is(value, options.original)) {
          // Back to the loaded value: drop the change. In cell mode a row with
          // no change and no problem left is clean again; in row mode it stays
          // open.
          if (!current) return prev;
          const remaining = withoutKey(current, columnId);
          if (cellMode && !isOpen && Object.keys(remaining).length === 0) {
            return withoutKey(prev, rowId);
          }
          if (!(columnId in current)) return prev;
          return { ...prev, [rowId]: remaining };
        }
        return { ...prev, [rowId]: { ...current, [columnId]: value } };
      });
    },
    [setEditingRows, editorsOf, cellMode]
  );

  return {
    editingRowsRef,
    isRowSaving,
    startEditingRow,
    cancelEditingRow,
    saveEditingRow,
    rowEditors,
    updateCellValue,
  };
}

function byPlaceOnPage(a: RowEditor, b: RowEditor) {
  const [boxA, boxB] = [a.getBox(), b.getBox()];
  if (!boxA || !boxB) return 0;
  return boxA.compareDocumentPosition(boxB) & Node.DOCUMENT_POSITION_FOLLOWING
    ? -1
    : 1;
}

function sameFields(a: object, b: object) {
  const fields = new Map(Object.entries(b));
  const entries = Object.entries(a);
  return (
    entries.length === fields.size &&
    entries.every(
      ([key, value]) => fields.has(key) && Object.is(value, fields.get(key))
    )
  );
}

function withoutKey<T>(record: Record<string, T>, key: string) {
  const rest = { ...record };
  delete rest[key];
  return rest;
}
