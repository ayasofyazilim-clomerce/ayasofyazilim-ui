import type {
  ColumnFiltersState,
  ColumnPinningState,
  RowSelectionState,
  SortingState,
  VisibilityState,
} from "@tanstack/react-table";
import { useCallback, useReducer } from "react";
import type { MasterDataGridConfig, TableState } from "../types";
import { activeServerSorting } from "../utils/server-sorting";
import { activeSubRows } from "../utils/tree-rows";

type TableStateAction =
  | { type: "SET_SORTING"; payload: SortingState }
  | { type: "SET_COLUMN_FILTERS"; payload: ColumnFiltersState }
  | { type: "SET_COLUMN_VISIBILITY"; payload: VisibilityState }
  | { type: "SET_ROW_SELECTION"; payload: RowSelectionState }
  | { type: "SET_COLUMN_PINNING"; payload: ColumnPinningState }
  | { type: "SET_GROUPING"; payload: string[] }
  | { type: "SET_EXPANDED"; payload: Record<string, boolean> | true }
  | {
      type: "SET_PAGINATION";
      payload: { pageIndex: number; pageSize: number };
    }
  | {
      type: "UPDATE_EDITING_ROWS";
      payload:
        | Record<string, Record<string, unknown>>
        | ((
            prev: Record<string, Record<string, unknown>>
          ) => Record<string, Record<string, unknown>>);
    }
  | { type: "RESET"; payload: TableState };

function tableStateReducer(
  state: TableState,
  action: TableStateAction
): TableState {
  switch (action.type) {
    case "SET_SORTING":
      return { ...state, sorting: action.payload };
    case "SET_COLUMN_FILTERS":
      return { ...state, columnFilters: action.payload };
    case "SET_COLUMN_VISIBILITY":
      return { ...state, columnVisibility: action.payload };
    case "SET_ROW_SELECTION":
      return { ...state, rowSelection: action.payload };
    case "SET_COLUMN_PINNING":
      return { ...state, columnPinning: action.payload };
    case "SET_GROUPING":
      return { ...state, grouping: action.payload };
    case "SET_EXPANDED":
      return { ...state, expanded: action.payload };
    case "SET_PAGINATION":
      return { ...state, pagination: action.payload };
    case "UPDATE_EDITING_ROWS":
      return {
        ...state,
        editingRows:
          typeof action.payload === "function"
            ? action.payload(state.editingRows || {})
            : action.payload,
      };
    case "RESET":
      return action.payload;
    default:
      return state;
  }
}

function initializeColumnVisibility<TData>(
  config: MasterDataGridConfig<TData>
): VisibilityState {
  if (!config.columnVisibility) {
    return {};
  }

  if (config.columnVisibility.mode === "hide") {
    return Object.fromEntries(
      config.columnVisibility.columns.map((id) => [String(id), false])
    );
  }

  if (config.columnVisibility.mode === "show") {
    const allColumnIds: string[] = [
      ...(config.columns?.map((c) => c.id) || []),
      ...(config.schema ? Object.keys(config.schema.properties || {}) : []),
    ];
    return Object.fromEntries(
      allColumnIds.map((id) => [
        String(id),
        config.columnVisibility!.columns.map(String).includes(String(id)),
      ])
    );
  }

  return {};
}

function createInitialState<TData>(
  config: MasterDataGridConfig<TData>,
  pageSize: number
): TableState {
  const baseVisibility = initializeColumnVisibility(config);
  // Auto-hide groupBy columns - they must exist for grouping but should not be visible
  const groupByColumns = config.grouping?.groupBy || [];
  const groupByVisibility = Object.fromEntries(
    groupByColumns.map((col) => [col, false])
  );
  // Tree rows own the expanded state; without them it starts as it always has.
  const subRows = activeSubRows(config);
  const expanded: TableState["expanded"] = subRows
    ? subRows.defaultExpanded === true
      ? true
      : subRows.defaultExpanded || {}
    : config.expansion?.defaultExpanded === true
      ? true
      : config.grouping?.expanded || {};
  const defaultSort = activeServerSorting(config)?.defaultSort;
  return {
    sorting: defaultSort ? [defaultSort] : [],
    columnFilters: [],
    columnVisibility: { ...groupByVisibility, ...baseVisibility },
    rowSelection: Object.fromEntries(
      (config.selection?.defaultSelectedIds ?? []).map((id) => [id, true])
    ),
    columnPinning: config.pinning || {},
    grouping: config.grouping?.groupBy || [],
    expanded,
    pagination: {
      pageIndex: 0,
      pageSize,
    },
    editingRows: {},
  };
}

export function useTableStateReducer<TData>(
  config: MasterDataGridConfig<TData>,
  pageSize: number
) {
  const [tableState, dispatch] = useReducer(tableStateReducer, undefined, () =>
    createInitialState(config, pageSize)
  );

  // Stable identity: useEditing's callbacks (and so the grid columns) depend
  // on it, and dispatch itself never changes.
  const updateEditingRows = useCallback(
    (
      payload:
        | Record<string, Record<string, unknown>>
        | ((
            prev: Record<string, Record<string, unknown>>
          ) => Record<string, Record<string, unknown>>)
    ) => dispatch({ type: "UPDATE_EDITING_ROWS", payload }),
    []
  );

  return {
    tableState,
    setSorting: (payload: SortingState) =>
      dispatch({ type: "SET_SORTING", payload }),
    setColumnFilters: (payload: ColumnFiltersState) =>
      dispatch({ type: "SET_COLUMN_FILTERS", payload }),
    setColumnVisibility: (payload: VisibilityState) =>
      dispatch({ type: "SET_COLUMN_VISIBILITY", payload }),
    setRowSelection: (payload: RowSelectionState) =>
      dispatch({ type: "SET_ROW_SELECTION", payload }),
    setColumnPinning: (payload: ColumnPinningState) =>
      dispatch({ type: "SET_COLUMN_PINNING", payload }),
    setGrouping: (payload: string[]) =>
      dispatch({ type: "SET_GROUPING", payload }),
    setExpanded: (payload: Record<string, boolean> | true) =>
      dispatch({ type: "SET_EXPANDED", payload }),
    setPagination: (payload: { pageIndex: number; pageSize: number }) =>
      dispatch({ type: "SET_PAGINATION", payload }),
    updateEditingRows,
    resetToDefaults: () =>
      dispatch({
        type: "RESET",
        payload: createInitialState(config, pageSize),
      }),
  };
}
