"use client";

import type { ColumnSort, FilterFn } from "@tanstack/react-table";
import {
  getCoreRowModel,
  getExpandedRowModel,
  getFilteredRowModel,
  getGroupedRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Table } from "../../../components/table";
import { cn } from "../../../lib/utils";
import {
  AddressWritesContext,
  type GridAddressWrites,
} from "../context/address-writes";
import {
  LocalServerFiltersContext,
  type LocalServerFilters,
} from "../context/local-server-filters";
import { useMasterDataGridResources } from "../context/resources";
import { useAddressWrites } from "../hooks/use-address-writes";
import { useColumns } from "../hooks/use-columns";
import { useDelayedFlag } from "../hooks/use-delayed-flag";
import { useEditing } from "../hooks/use-editing";
import { useGridNavigation } from "../hooks/use-grid-navigation";
import { useTableStateReducer } from "../hooks/use-table-state-reducer";
import type { MasterDataGridConfig, MasterDataGridProps } from "../types";
import {
  exportToCSV,
  exportToExcel,
  exportToJSON,
} from "../utils/export-utils";
import { paginationFromUrl } from "../utils/grid-url-params";
import {
  changeDuringSearch,
  expandedForSearch,
  openGroups,
  type SearchToggles,
} from "../utils/group-expansion";
import { effectiveQuery } from "../utils/pending-writes";
import { getTranslations } from "../utils/translation-utils";
import {
  readFilterValue,
  readFilterValues,
  searchBoxCount,
  searchBoxFilter,
  visibleFilters,
} from "../utils/server-filter-utils";
import {
  activeServerSorting,
  applySortToParams,
  isSameSort,
  readSort,
} from "../utils/server-sorting";
import {
  activeSubRows,
  subRowsConflict,
  treeRowId,
  treeRowsRender,
} from "../utils/tree-rows";
import {
  isBlankPrefixUrlState,
  pageSizeLeftOut,
  isPrefixUrlState,
  scopedKey,
} from "../utils/url-scope";
import { ServerFilterBar } from "./filters/server-filter-bar";
import { ServerFilterContent } from "./filters/server-filter";
import { Pagination } from "./pagination";
import { KeepPage, returnsIndex, useKeptPage } from "./keep-page.internal";
import {
  LeaveEmptyAddressPage,
  LeaveEmptyPage,
} from "./leave-empty-page.internal";
import { ReadAddressSearch } from "./read-address-search";
import { SettleAddressWrites } from "./settle-address-writes";
import {
  GridFooter,
  GridHeader,
  SkeletonBody,
  TableBodyRenderer,
  VirtualBody,
  WindowedBody,
} from "./table";
import { Toolbar } from "./toolbar";

const COMPONENT_NAME = "MasterDataGrid";

const logError = (message: string, data?: unknown) => {
  console.error(`[${COMPONENT_NAME}] ${message}`, data || "");
};

const logWarning = (message: string, data?: unknown) => {
  console.warn(`[${COMPONENT_NAME}] ${message}`, data || "");
};

const NO_TOGGLES: SearchToggles = {};

type GridPagination = { pageIndex: number; pageSize: number };

/** The URL a grid reads its page (with a prefix) or its server sort from. */
interface GridAddress {
  searchParams: URLSearchParams;
  pathname: string;
}

const samePage = (a: GridPagination, b: GridPagination) =>
  a.pageIndex === b.pageIndex && a.pageSize === b.pageSize;

export function MasterDataGrid<TData = Record<string, unknown>>(
  props: MasterDataGridProps<TData>
) {
  const { urlState } = props.config;
  // `{ prefix: "" }` would write the un-prefixed keys default grids use, so it
  // runs as a default grid (see isPrefixUrlState); say so while developing.
  const blankPrefix = isBlankPrefixUrlState(urlState);
  useEffect(() => {
    // NODE_ENV is inlined by the app's bundler.
    if (blankPrefix && process.env.NODE_ENV !== "production") {
      logWarning(
        "urlState.prefix is empty, so this grid runs in default mode (un-prefixed URL keys). Pass a non-empty prefix, or leave urlState out."
      );
    }
  }, [blankPrefix]);
  // subRows with grouping or expansion detail rows is refused by the types; a
  // config that gets past them renders as if subRows were absent. Say so once.
  const conflict = subRowsConflict(props.config);
  const warnedConflict = useRef(false);
  useEffect(() => {
    if (!conflict || process.env.NODE_ENV === "production") return;
    if (warnedConflict.current) return;
    warnedConflict.current = true;
    logWarning(
      `subRows is ignored because ${conflict} is set: tree rows cannot be combined with it, so this grid renders without tree rows. Remove one of the two.`
    );
  }, [conflict]);
  const extraSearchBoxes = searchBoxCount(props.config.serverFilters) > 1;
  useEffect(() => {
    if (extraSearchBoxes && process.env.NODE_ENV !== "production") {
      logWarning(
        "More than one server filter has searchBox. A grid draws one Search box: the first of them is it, and the others stay chips."
      );
    }
  }, [extraSearchBoxes]);
  const { data } = props;
  const { getRowId } = props.config;
  const warnedIndexId = useRef(false);
  useEffect(() => {
    if (process.env.NODE_ENV === "production" || warnedIndexId.current) return;
    // Below two rows, index 1 may not exist in a list the app looks the id up in.
    if (!getRowId || !data || data.length < 2) return;
    // Asked with two indexes for the same row: a record's own id stays the same.
    if (!returnsIndex(getRowId, data)) return;
    warnedIndexId.current = true;
    logWarning(
      "getRowId returns the index, so an open menu, dialog or focused button can act on another record after a refresh. Return the record's own id, or leave getRowId out."
    );
  }, [data, getRowId]);
  if (isPrefixUrlState(urlState)) {
    return <AddressedMasterDataGrid {...props} prefix={urlState.prefix} />;
  }
  if (urlState !== "none" && activeServerSorting(props.config)) {
    return <AddressedMasterDataGrid {...props} />;
  }
  return <MasterDataGridView {...props} />;
}

// A prefix-mode grid takes its page from the URL on every render, and a server
// sort is taken from it in both URL modes. The URL is read here rather than in
// the grid itself, so other default-mode grids call no extra useSearchParams (a
// grid without pagination or server filters calls none).
function AddressedMasterDataGrid<TData>(
  props: MasterDataGridProps<TData> & { prefix?: string }
) {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  return (
    <MasterDataGridView {...props} address={{ searchParams, pathname }} />
  );
}

function MasterDataGridView<TData = Record<string, unknown>>({
  data,
  config,
  onDataChange,
  address,
  prefix,
}: MasterDataGridProps<TData> & { address?: GridAddress; prefix?: string }) {
  const {
    schema,
    columns: customColumns,
    t: tProp,
    enableSearch = true,
    enableSorting = true,
    enableFiltering = true,
    enablePinning = true,
    enableResizing = true,
    enableColumnVisibility = true,
    enableVirtualization = false,
    enableExport: enableExportProp = true,
    enablePagination = true,
    pageSize = 10,
    pageSizeOptions = [10, 20, 30, 40, 50],
    getRowId,
    serverFilters,
    serverFilterLocation = "toolbar",
    pinning = {
      right: ["actions"],
    },
  } = config;

  // A grid may be given resources directly; otherwise take them from the provider.
  const contextResources = useMasterDataGridResources();
  const t = tProp ?? contextResources;

  // Export shows only when neither switch turns it off: `enableExport: false`
  // or `export.enabled: false` hides it.
  const enableExport =
    enableExportProp && config.export?.enabled !== false;

  const enableGrouping = config.grouping?.enabled ?? false;
  // Tree rows (subRows) are opt-in: without them every option below is
  // exactly what it was, and the TanStack tree options are not passed at all.
  const subRows = activeSubRows(config);
  const tree = subRows ? treeRowsRender(subRows) : undefined;

  const configWithDefaults: MasterDataGridConfig<TData> = {
    ...config,
    t,
    enableSearch,
    enableSorting,
    enableFiltering,
    enablePinning,
    enableResizing,
    enableColumnVisibility,
    enableVirtualization,
    enableExport,
    enablePagination,
    serverFilters,
    serverFilterLocation,
    pinning,
  };

  const isServerFiltered =
    serverFilterLocation === "toolbar" &&
    visibleFilters(serverFilters).length > 0;

  // This server filter is the Search box, so there is no local search: a second
  // filter over the server's rows would hide a match that is not in their data.
  const searchFilter = searchBoxFilter(serverFilters, enableSearch);
  const onlySearchFilter =
    searchFilter !== undefined && visibleFilters(serverFilters).length === 1;

  const {
    tableState,
    setSorting,
    setColumnFilters,
    setColumnVisibility,
    setRowSelection,
    setColumnPinning,
    setGrouping,
    setExpanded,
    setPagination,
    updateEditingRows,
    resetToDefaults,
  } = useTableStateReducer(configWithDefaults, pageSize);

  const { navigate, isNavigating } = useGridNavigation();
  const addressWrites = useAddressWrites();

  // Who owns the page:
  // - default: table state, mirrored to `skipCount` by Pagination, which also
  //   follows the URL at first and when Back or a link moves it.
  // - prefix: the URL. Paging writes the URL, and the page is read back from
  //   it on every render, so Back/Forward and links move the grid, and a filter
  //   push that drops `<prefix>.skipCount` lands on page one with nothing to
  //   undo it. Until a navigation of this grid lands, the page it asked for is
  //   shown; a different one landing first is never overruled (settleWrites).
  // - "none": table state; changes go to onPaginationChange.
  const isLocal = configWithDefaults.urlState === "none";
  const urlScope = address && prefix ? { ...address, prefix } : undefined;
  const isDefaultUrl = !urlScope && !isLocal;
  const sizeLeftOut = pageSizeLeftOut(configWithDefaults.urlState, pageSize);
  const urlQuery = address ? address.searchParams.toString() : "";
  const currentPagination: GridPagination = urlScope
    ? paginationFromUrl(
        new URLSearchParams(effectiveQuery(addressWrites.pending, urlQuery)),
        urlScope.prefix,
        pageSize
      )
    : tableState.pagination;

  /** The address's params, with this grid's write in flight. */
  const currentParams = () =>
    new URLSearchParams(effectiveQuery(addressWrites.getPending(), urlQuery));

  const setPageParams = (params: URLSearchParams, next: GridPagination) => {
    const skipKey = scopedKey("skipCount", prefix);
    const maxKey = scopedKey("maxResultCount", prefix);
    const skipCount = next.pageIndex * next.pageSize;
    if (next.pageSize === sizeLeftOut) params.delete(maxKey);
    else params.set(maxKey, next.pageSize.toString());
    if (skipCount === 0) params.delete(skipKey);
    else params.set(skipKey, skipCount.toString());
  };

  const writeUrlPage = (next: GridPagination) => {
    if (!urlScope) return;
    const params = currentParams();
    setPageParams(params, next);
    const query = params.toString();
    navigate(
      `${urlScope.pathname}?${query}`,
      addressWrites.record(urlQuery, query, { replace: true })
    );
  };

  // Moves the grid to `next` and reports it: filter commits (a prefix grid's
  // drop the page from the URL instead) and, but for a default grid, the
  // toolbar Reset.
  const goToPage = (next: GridPagination) => {
    if (samePage(next, currentPagination)) return;
    if (urlScope) writeUrlPage(next);
    else setPagination(next);
    configWithDefaults.onPaginationChange?.(next);
  };

  // A server sort lives in the URL like the filters: written with a push, from
  // page one, and read back on every render. "none" mode keeps it in table
  // state. The grid then leaves the rows in the order they come.
  const serverSorting = activeServerSorting(config);
  const urlSort =
    serverSorting && address
      ? readSort(
          new URLSearchParams(effectiveQuery(addressWrites.pending, urlQuery)),
          prefix,
          serverSorting.defaultSort
        )
      : undefined;
  const sorting =
    serverSorting && address
      ? urlSort
        ? [urlSort]
        : []
      : tableState.sorting;

  const writeUrlSort = (
    next: ColumnSort | undefined,
    page?: GridPagination
  ) => {
    if (!address) return;
    const params = applySortToParams(
      currentParams(),
      next,
      prefix,
      serverSorting?.defaultSort
    );
    if (page) setPageParams(params, page);
    const query = params.toString();
    navigate(
      query ? `${address.pathname}?${query}` : address.pathname,
      addressWrites.record(urlQuery, query)
    );
  };

  const changeServerSort = (picked: ColumnSort | undefined) => {
    const next = picked ?? serverSorting?.defaultSort;
    if (isSameSort(next, sorting[0])) return;
    const nextSorting = next ? [next] : [];
    if (address) writeUrlSort(next);
    else setSorting(nextSorting);
    configWithDefaults.onSortingChange?.(nextSorting);
    // A prefix grid's page went with its skipCount.
    if (!urlScope) {
      goToPage({ pageIndex: 0, pageSize: currentPagination.pageSize });
    }
  };

  // "none" mode keeps its applied server filters here, where they outlive the
  // skeleton and empty states, for every filter UI below to share.
  const [localFilterQuery, setLocalFilterQuery] = useState("");
  const localServerFilters: LocalServerFilters | null = isLocal
    ? {
        query: localFilterQuery,
        commit: (next) => {
          setLocalFilterQuery(next.toString());
          configWithDefaults.onServerFiltersChange?.(
            readFilterValues(serverFilters ?? [], next)
          );
          goToPage({ pageIndex: 0, pageSize: currentPagination.pageSize });
        },
      }
    : null;
  const gridAddressWrites: GridAddressWrites = {
    ...addressWrites,
    navigate,
    goToFirstPage: isDefaultUrl
      ? () => goToPage({ pageIndex: 0, pageSize: currentPagination.pageSize })
      : undefined,
  };
  const showPending = useDelayedFlag(
    isNavigating || Boolean(configWithDefaults.loading),
    150
  );

  const [globalFilter, setGlobalFilter] = useState("");

  const { grouping } = config;
  const controlledExpanded =
    enableGrouping && grouping?.onExpandedChange
      ? grouping.expanded
      : undefined;
  const ownExpanded = controlledExpanded ?? tableState.expanded;

  // The text whose matches the rows are, for opening their groups. A server
  // search's comes from the URL, or from this grid's own filters in "none" mode,
  // and counts once its rows are in: while `loading`, the last one stays.
  const groupedServerSearch = enableGrouping ? searchFilter : undefined;
  // A default grid reads the URL in a child (see ReadAddressSearch).
  const childReadSearch = address || isLocal ? undefined : groupedServerSearch;
  const [addressSearch, setAddressSearch] = useState("");
  const serverSearch = childReadSearch
    ? addressSearch
    : groupedServerSearch
      ? String(
          readFilterValue(
            groupedServerSearch,
            new URLSearchParams(isLocal ? localFilterQuery : urlQuery),
            prefix
          ) ?? ""
        )
      : "";
  const manualPagination =
    configWithDefaults.manualPagination ?? configWithDefaults.rowCount != null;
  // A server's page without rows, while the server says there are rows: when it
  // is past the last page (its last row was deleted, or an old link names it),
  // the grid goes to the last one. A page with rows is never moved, as
  // `rowCount` may still be the one from before.
  const { rowCount = 0 } = configWithDefaults;
  const mayLeavePage =
    manualPagination &&
    enablePagination &&
    !configWithDefaults.loading &&
    data.length === 0 &&
    rowCount > 0;
  const lastPageIndex = Math.ceil(rowCount / currentPagination.pageSize) - 1;
  const movedFrom = useRef<string>(undefined);
  useEffect(() => {
    if (data.length > 0) movedFrom.current = undefined;
  }, [data.length]);
  const leaveDefaultPage = (
    lastPage: GridPagination,
    pathname: string,
    query: string
  ) => {
    setPagination(lastPage);
    const params = new URLSearchParams(
      effectiveQuery(addressWrites.getPending(), query)
    );
    setPageParams(params, lastPage);
    const next = params.toString();
    navigate(
      `${pathname}?${next}`,
      addressWrites.record(query, next, { replace: true })
    );
    configWithDefaults.onPaginationChange?.(lastPage);
  };

  // Drawn in every state of the grid, since the URL also changes while the
  // skeleton or emptyComponent hides the rows.
  const addressReaders = (
    <>
      {addressWrites.pending && (
        <SettleAddressWrites settle={addressWrites.settle} />
      )}
      {childReadSearch && (
        <ReadAddressSearch
          filter={childReadSearch}
          onChange={setAddressSearch}
        />
      )}
      {mayLeavePage && isDefaultUrl && (
        <LeaveEmptyAddressPage
          moved={movedFrom}
          rowCount={rowCount}
          sizeLeftOut={sizeLeftOut}
          tablePageSize={currentPagination.pageSize}
          pending={addressWrites.pending}
          move={leaveDefaultPage}
        />
      )}
      {mayLeavePage &&
        !isDefaultUrl &&
        currentPagination.pageIndex > lastPageIndex && (
          <LeaveEmptyPage
            moved={movedFrom}
            moveKey={`${urlQuery}|${currentPagination.pageIndex}|${rowCount}`}
            move={() =>
              goToPage({
                pageIndex: lastPageIndex,
                pageSize: currentPagination.pageSize,
              })
            }
          />
        )}
    </>
  );
  const [loadedSearch, setLoadedSearch] = useState("");
  if (!configWithDefaults.loading && loadedSearch !== serverSearch) {
    setLoadedSearch(serverSearch);
  }
  // A local search of a grid that filters nothing itself finds nothing either.
  const localSearch =
    enableGrouping && !searchFilter && !configWithDefaults.manualFiltering;
  const searchText = localSearch
    ? globalFilter
    : !groupedServerSearch
      ? ""
      : configWithDefaults.loading
        ? loadedSearch
        : serverSearch;

  const [searchToggles, setSearchToggles] = useState<{
    key: string;
    toggled: SearchToggles;
  }>();

  const configRef = useRef(configWithDefaults);
  configRef.current = configWithDefaults;

  const {
    editingRowsRef,
    isRowSaving,
    startEditingRow,
    cancelEditingRow,
    saveEditingRow,
    rowEditors,
    updateCellValue,
  } = useEditing({
    data,
    getRowId,
    onDataChange,
    editingRows: tableState.editingRows || {},
    setEditingRows: updateEditingRows,
    editing: configWithDefaults.editing,
  });

  // Cell mode: tell the app which rows have changes, once per change of that set.
  const cellEditing =
    Boolean(configWithDefaults.editing?.enabled) &&
    configWithDefaults.editing?.mode === "cell";
  // The sorted ids as JSON: a string, so the effect runs only when the set changes.
  const dirtyKey = cellEditing
    ? JSON.stringify(Object.keys(tableState.editingRows || {}).sort())
    : "[]";
  const onDirtyChangeRef = useRef(configWithDefaults.editing?.onDirtyChange);
  onDirtyChangeRef.current = configWithDefaults.editing?.onDirtyChange;
  const reportedDirtyKeyRef = useRef(dirtyKey);
  useEffect(() => {
    if (dirtyKey === reportedDirtyKeyRef.current) return;
    reportedDirtyKeyRef.current = dirtyKey;
    onDirtyChangeRef.current?.(JSON.parse(dirtyKey) as string[]);
  }, [dirtyKey]);

  const globalFilterFn = useMemo<FilterFn<TData>>(
    () => (row, _, filterValue) => {
      const search = String(filterValue).toLowerCase();
      return Object.values(row.original as Record<string, unknown>).some(
        (value) => {
          if (value == null) return false;
          return String(value).toLowerCase().includes(search);
        }
      );
    },
    []
  );

  const enableRowSelection = Boolean(config.selection?.enabled);
  const rowSelectable = config.selection?.rowSelectable;

  const columns = useColumns({
    config: configWithDefaults,
    configRef,
    schema,
    customColumns,
    enableColumnVisibility,
    editingRowsRef,
    isRowSaving,
    rowEditors,
    updateCellValue,
    getRowId,
    t,
    startEditingRow,
    cancelEditingRow,
    saveEditingRow,
  });

  const controlledRowSelection = config.selection?.selectedIds
    ? Object.fromEntries(config.selection.selectedIds.map((id) => [id, true]))
    : undefined;
  const rowSelectionState = controlledRowSelection ?? tableState.rowSelection;
  const keptPage = useKeptPage(data, configWithDefaults.loading);
  const table = useReactTable({
    data,
    columns,
    state: {
      sorting,
      columnFilters: tableState.columnFilters,
      columnVisibility: tableState.columnVisibility,
      rowSelection: rowSelectionState,
      columnPinning: tableState.columnPinning,
      grouping: tableState.grouping,
      expanded: ownExpanded,
      pagination: currentPagination,
      globalFilter,
    },
    onSortingChange: (updater) => {
      const newSorting =
        typeof updater === "function" ? updater(sorting) : updater;
      if (serverSorting) {
        // One column: the last one is the one just picked.
        changeServerSort(newSorting.at(-1));
        return;
      }
      setSorting(newSorting);
      configWithDefaults.onSortingChange?.(newSorting);
    },
    onColumnFiltersChange: (updater) => {
      const newFilters =
        typeof updater === "function"
          ? updater(tableState.columnFilters)
          : updater;
      setColumnFilters(newFilters);
      configWithDefaults.onFilteringChange?.(newFilters);
    },
    onColumnVisibilityChange: (updater) => {
      const newVisibility =
        typeof updater === "function"
          ? updater(tableState.columnVisibility)
          : updater;
      setColumnVisibility(newVisibility);
    },
    onRowSelectionChange: (updater) => {
      const newSelection =
        typeof updater === "function" ? updater(rowSelectionState) : updater;

      // Only update internal state when uncontrolled
      if (!controlledRowSelection) {
        setRowSelection(newSelection);
      }

      if (configWithDefaults.selection?.onSelectionChange) {
        // A row that is folded, filtered out or on another page stays selected,
        // so report from every row the grid holds, at any depth, not only from
        // those it shows. The ids also name rows it does not hold.
        const selectedRows = table
          .getCoreRowModel()
          .flatRows.filter((row) => newSelection[row.id])
          .map((row) => row.original);
        configWithDefaults.selection.onSelectionChange(
          selectedRows,
          Object.keys(newSelection).filter((id) => newSelection[id])
        );
      }
    },
    onColumnPinningChange: (updater) => {
      const newPinning =
        typeof updater === "function"
          ? updater(tableState.columnPinning)
          : updater;
      setColumnPinning(newPinning);
    },
    onGroupingChange: (updater) => {
      const newGrouping =
        typeof updater === "function" ? updater(tableState.grouping) : updater;
      setGrouping(newGrouping);
    },
    onExpandedChange: (updater) => {
      const current = searchExpanded ?? ownExpanded;
      let newExpanded =
        typeof updater === "function" ? updater(current) : updater;
      if (searchExpanded) {
        // A group folded during a search is this search's own; a row's details
        // are not, so they stay as they are when the text changes.
        const change = changeDuringSearch(
          ownExpanded,
          toggled,
          searchExpanded,
          newExpanded,
          tableState.grouping
        );
        setSearchToggles({ key: searchKey, toggled: change.toggled });
        if (change.own === ownExpanded) return;
        newExpanded = change.own;
      }
      if (controlledExpanded === undefined) setExpanded(newExpanded);
      if (enableGrouping) grouping?.onExpandedChange?.(newExpanded);
    },
    onPaginationChange: (updater) => {
      const newPagination =
        typeof updater === "function" ? updater(currentPagination) : updater;
      if (!urlScope) {
        setPagination(newPagination);
      } else if (!samePage(newPagination, currentPagination)) {
        writeUrlPage(newPagination);
      }
      configWithDefaults.onPaginationChange?.(newPagination);
    },
    onGlobalFilterChange: setGlobalFilter,
    globalFilterFn: globalFilterFn,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: enableSorting ? getSortedRowModel() : undefined,
    getFilteredRowModel:
      enableFiltering || enableSearch ? getFilteredRowModel() : undefined,
    getPaginationRowModel: enablePagination
      ? getPaginationRowModel()
      : undefined,
    getGroupedRowModel: enableGrouping ? getGroupedRowModel() : undefined,
    getExpandedRowModel: getExpandedRowModel(),
    manualSorting: serverSorting ? true : configWithDefaults.manualSorting,
    manualFiltering: configWithDefaults.manualFiltering,
    manualPagination,
    rowCount: configWithDefaults.rowCount,
    ...(subRows && {
      getSubRows: (row: TData) => subRows.getSubRows(row),
      // Each row selects on its own; rowSelectable decides which can.
      enableSubRowSelection: false,
      // Filters and the search test top-level rows; a match keeps its children.
      maxLeafRowFilterDepth: 0,
      // A page holds pageSize top-level rows with their children. Only when
      // the grid paginates them itself: TanStack expands rows in the pagination
      // model in this mode, so without one the children would never show.
      ...(enablePagination &&
        !manualPagination && { paginateExpandedRows: false }),
    }),
    enableSorting,
    // Removing a sort brings the default one back, so on the default itself a
    // header's toggle turns it around instead.
    enableSortingRemoval:
      !serverSorting?.defaultSort ||
      !isSameSort(sorting[0], serverSorting.defaultSort),
    enableColumnFilters: enableFiltering,
    enableGlobalFilter: enableSearch && !searchFilter,
    enableGrouping,
    enableColumnPinning: enablePinning,
    enableColumnResizing: enableResizing,
    columnResizeMode: "onChange",
    enableHiding: enableColumnVisibility,
    // A group header is no row of the app's: its `original` is its first row's.
    enableRowSelection:
      enableGrouping || rowSelectable
        ? (row) =>
            !row.getIsGrouped() &&
            (rowSelectable ? rowSelectable(row.original) : enableRowSelection)
        : enableRowSelection,
    enableMultiRowSelection: configWithDefaults.selection?.mode !== "single",
    getRowId: getRowId ?? (subRows ? treeRowId : (_, index) => String(index)),
    // A tree row can expand when it has children (TanStack's default).
    getRowCanExpand:
      !subRows && configWithDefaults.expansion?.enabled
        ? () => true
        : undefined,
    autoResetExpanded: false,
    // TanStack goes to page one on any new array of rows: KeepPage decides.
    autoResetPageIndex: false,
  });

  // While a search has text, the groups it leaves are open (see
  // expandedForSearch). What the person folds meanwhile lasts until the text, or
  // the groups open without it, change.
  const searchKey =
    searchText &&
    JSON.stringify([searchText, openGroups(ownExpanded, tableState.grouping)]);
  const isSameSearch = searchToggles?.key === searchKey;
  if (searchToggles && !isSameSearch) setSearchToggles(undefined);
  const toggled = isSameSearch ? searchToggles.toggled : NO_TOGGLES;

  // The groups a search leaves are known only after it filtered the rows, so
  // what is open during one is set on the table before it is read below.
  const searchedGroups = searchText ? table.getGroupedRowModel() : undefined;
  const hideNullGroups = Boolean(grouping?.hideNullGroups);
  const searchExpanded = useMemo(
    () =>
      searchedGroups &&
      expandedForSearch(searchedGroups, ownExpanded, toggled, hideNullGroups),
    [searchedGroups, ownExpanded, toggled, hideNullGroups]
  );
  if (searchExpanded) {
    table.setOptions((previous) => ({
      ...previous,
      state: { ...previous.state, expanded: searchExpanded },
    }));
  }

  const selectedRows = useMemo(
    () =>
      (subRows
        ? table.getSelectedRowModel().flatRows
        : table.getSelectedRowModel().rows
      ).map((row) => row.original),
    // rowSelectionState must be included so this recomputes whenever selection changes.
    // `table` is a stable reference and alone is not sufficient as a dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [table, rowSelectionState, Boolean(subRows)]
  );

  const handleExport = useCallback(
    async (format: string) => {
      try {
        const exportConfig = configWithDefaults.export;
        const options = {
          filename: exportConfig?.filename,
          t: configWithDefaults.t,
          delimiter: exportConfig?.delimiter,
          decimalSeparator: exportConfig?.decimalSeparator,
        };
        if (exportConfig?.customExport) {
          await exportConfig.customExport(data, format);
        } else if (format === "csv") {
          await exportToCSV(table, options);
        } else if (format === "excel") {
          await exportToExcel(table, options);
        } else if (format === "json") {
          exportToJSON(table, options);
        } else {
          logWarning(`Unsupported export format: ${format}`);
        }
      } catch (error) {
        logError("Export failed:", error);
      }
    },
    [table, data, configWithDefaults.export, configWithDefaults.t]
  );

  const handleReset = useCallback(() => {
    resetToDefaults();
    table.resetColumnOrder();
    table.resetColumnSizing();
    table.resetGlobalFilter();
    setGlobalFilter("");
  }, [table, resetToDefaults]);
  // A default grid's reset page reaches the URL through Pagination's effect.
  // The other modes keep the page outside table state, so move and report it.
  // A sort the server applied is reported too, or the app would go on sorting;
  // one in the URL leaves it together with the page, in one navigation.
  const onReset = () => {
    const firstPage = { pageIndex: 0, pageSize };
    const defaultSort = serverSorting?.defaultSort;
    const resetsSort =
      Boolean(serverSorting || configWithDefaults.manualSorting) &&
      !isSameSort(sorting[0], defaultSort);
    const sortInUrl = resetsSort && Boolean(serverSorting && address);
    handleReset();
    if (sortInUrl) {
      // A default grid without a pager has no page size in the URL.
      const hasPage = urlScope || enablePagination;
      writeUrlSort(undefined, hasPage ? firstPage : undefined);
    }
    if (resetsSort) {
      configWithDefaults.onSortingChange?.(defaultSort ? [defaultSort] : []);
    }
    if (isDefaultUrl) {
      // Its pager writes the page; only rows paged here are reported.
      if (
        enablePagination &&
        !manualPagination &&
        !samePage(firstPage, currentPagination)
      ) {
        configWithDefaults.onPaginationChange?.(firstPage);
      }
      return;
    }
    if (!sortInUrl) goToPage(firstPage);
    else if (!samePage(firstPage, currentPagination)) {
      configWithDefaults.onPaginationChange?.(firstPage);
    }
  };
  const groupRowLookup = useMemo(() => {
    const labelField = configWithDefaults.grouping?.groupLabelField;
    if (!labelField || !enableGrouping) return undefined;
    const map = new Map<string, unknown>();
    data.forEach((item) => {
      const id = (item as Record<string, unknown>)["id"];
      if (id != null)
        map.set(String(id), (item as Record<string, unknown>)[labelField]);
    });
    return map;
  }, [data, configWithDefaults.grouping?.groupLabelField, enableGrouping]);

  // With a server Search box, the box stays while the grid has no rows to show:
  // a search that finds nothing must not take the box from under the cursor.
  // Same tree as the full grid below, so React keeps the box and its focus.
  const withSearchBox = (content: React.ReactNode) => (
    <AddressWritesContext.Provider value={gridAddressWrites}>
      <LocalServerFiltersContext.Provider value={localServerFilters}>
        <div
          className={cn(
            "flex flex-col gap-2",
            configWithDefaults.containerClassName
          )}
        >
          <Toolbar
            table={table}
            config={configWithDefaults}
            selectedRows={selectedRows}
            searchFilter={searchFilter}
            searchOnly
          />
          {content}
        </div>
        {addressReaders}
      </LocalServerFiltersContext.Provider>
    </AddressWritesContext.Provider>
  );

  // Loading with no rows yet: the real frame and header over placeholder rows,
  // so nothing moves when the rows arrive. The toolbar waits for them, as before.
  if (configWithDefaults.loading && data.length === 0) {
    const skeleton = (
      <div
        aria-busy="true"
        className={cn(
          "relative w-full border rounded-md overflow-hidden flex",
          configWithDefaults.className
        )}
      >
        <Table
          className={cn("border-spacing-0", configWithDefaults.tableClassName)}
          wrapperClassName="overflow-auto size-full"
        >
          <GridHeader
            table={table}
            mode="normal"
            headerClassName={configWithDefaults.headerClassName}
          />
          <SkeletonBody
            table={table}
            cellClassName={
              typeof configWithDefaults.cellClassName === "string"
                ? configWithDefaults.cellClassName
                : undefined
            }
          />
        </Table>
      </div>
    );
    if (searchFilter) return withSearchBox(skeleton);
    return (
      <>
        <div
          className={cn(
            "flex flex-col gap-2",
            configWithDefaults.containerClassName
          )}
        >
          {skeleton}
        </div>
        {addressReaders}
      </>
    );
  }

  if (
    data.length === 0 &&
    !configWithDefaults.loading &&
    configWithDefaults.emptyComponent
  ) {
    if (searchFilter) {
      return withSearchBox(
        <div className="flex items-center justify-center h-96">
          {configWithDefaults.emptyComponent}
        </div>
      );
    }
    return (
      <>
        <div
          className={cn(
            "flex items-center justify-center h-96",
            configWithDefaults.containerClassName
          )}
        >
          {configWithDefaults.emptyComponent}
        </div>
        {addressReaders}
      </>
    );
  }

  const rows = table.getRowModel().rows;
  const groupCheckbox =
    enableRowSelection &&
    config.selection?.groupCheckbox &&
    config.selection.mode !== "single";
  // Windowed rows draw only the rows on screen in the normal markup. The
  // virtual mode wins, and grouping keeps the normal body (its group rows).
  const windowedRows =
    enableVirtualization || enableGrouping
      ? undefined
      : configWithDefaults.windowedRows;
  const headerRowCount = windowedRows ? table.getHeaderGroups().length : 0;

  return (
    <AddressWritesContext.Provider value={gridAddressWrites}>
      <LocalServerFiltersContext.Provider value={localServerFilters}>
        <div
          className={cn(
            "flex flex-col gap-2",
            configWithDefaults.containerClassName
          )}
        >
          <Toolbar
            table={table}
            serverFilters={
              serverFilterLocation === "toolbar" ? serverFilters : undefined
            }
            config={configWithDefaults}
            selectedRows={selectedRows}
            onExport={enableExport ? handleExport : undefined}
            onRefresh={configWithDefaults.onRefresh}
            onReset={onReset}
            isServerFiltered={isServerFiltered || onlySearchFilter}
            searchFilter={searchFilter}
          />

          {isServerFiltered && (
            <ServerFilterBar config={configWithDefaults} navigate={navigate} />
          )}

          <div
            aria-busy={showPending || undefined}
            className={cn(
              "relative w-full border rounded-md overflow-hidden flex",
              showPending &&
                !configWithDefaults.loadingComponent &&
                "**:data-[slot=table-body]:opacity-45 **:data-[slot=table-body]:pointer-events-none **:data-[slot=table-body]:transition-opacity",
              configWithDefaults.className
            )}
            style={{ height: enableVirtualization ? "600px" : "auto" }}
          >
            {enableVirtualization ? (
              <Table
                className={cn(
                  "border-separate border-spacing-0",
                  configWithDefaults.tableClassName
                )}
              >
                <GridHeader
                  table={table}
                  mode="virtual"
                  headerClassName={configWithDefaults.headerClassName}
                />
                <VirtualBody
                  rows={rows}
                  estimateSize={configWithDefaults.virtualization?.estimateSize}
                  overscan={configWithDefaults.virtualization?.overscan}
                  rowClassName={configWithDefaults.rowClassName}
                  cellClassName={configWithDefaults.cellClassName}
                  editingRows={tableState.editingRows}
                  getRowId={getRowId}
                  editingEnabled={configWithDefaults.editing?.enabled}
                  markEditedRows={cellEditing}
                  editingRules={configWithDefaults.editing}
                  expansionEnabled={configWithDefaults.expansion?.enabled}
                  expansionRenderContent={
                    configWithDefaults.expansion?.renderContent
                  }
                  tree={tree}
                  rowEvents={configWithDefaults.rowEvents}
                  memoizeRows={configWithDefaults.memoizeRows}
                />
                <GridFooter table={table} />
              </Table>
            ) : (
              <Table
                className={cn(
                  "border-spacing-0",
                  configWithDefaults.tableClassName
                )}
                wrapperClassName="overflow-auto size-full"
                aria-rowcount={
                  windowedRows ? headerRowCount + rows.length : undefined
                }
              >
                <GridHeader
                  table={table}
                  mode="normal"
                  headerClassName={configWithDefaults.headerClassName}
                  rowIndexes={windowedRows ? true : undefined}
                />
                {windowedRows ? (
                  <WindowedBody
                    table={table}
                    rows={rows}
                    windowedRows={windowedRows}
                    headerRowCount={headerRowCount}
                    rowClassName={configWithDefaults.rowClassName}
                    cellClassName={configWithDefaults.cellClassName}
                    editingRows={tableState.editingRows}
                    getRowId={getRowId}
                    editingEnabled={configWithDefaults.editing?.enabled}
                    markEditedRows={cellEditing}
                    editingRules={configWithDefaults.editing}
                    emptyMessage={getTranslations("table.noResults", t)}
                    expansionEnabled={configWithDefaults.expansion?.enabled}
                    expansionRenderContent={
                      configWithDefaults.expansion?.renderContent
                    }
                    bodyClassName={configWithDefaults.bodyClassName}
                    tree={tree}
                    rowEvents={configWithDefaults.rowEvents}
                    memoizeRows={configWithDefaults.memoizeRows}
                  />
                ) : (
                  <TableBodyRenderer
                    table={table}
                    rows={rows}
                    rowClassName={configWithDefaults.rowClassName}
                    cellClassName={configWithDefaults.cellClassName}
                    editingRows={tableState.editingRows}
                    getRowId={getRowId}
                    editingEnabled={configWithDefaults.editing?.enabled}
                    markEditedRows={cellEditing}
                    editingRules={configWithDefaults.editing}
                    emptyMessage={getTranslations("table.noResults", t)}
                    expansionEnabled={configWithDefaults.expansion?.enabled}
                    expansionRenderContent={
                      configWithDefaults.expansion?.renderContent
                    }
                    bodyClassName={configWithDefaults.bodyClassName}
                    hideNullGroups={configWithDefaults.grouping?.hideNullGroups}
                    groupRowLookup={groupRowLookup}
                    groupFallbackRenderer={
                      configWithDefaults.grouping?.groupFallbackRenderer
                    }
                    renderGroupLabel={
                      configWithDefaults.grouping?.renderGroupLabel
                    }
                    hideGroupParentRows={
                      configWithDefaults.grouping?.hideGroupParentRows
                    }
                    groupCheckbox={groupCheckbox}
                    t={t}
                    tree={tree}
                    rowEvents={configWithDefaults.rowEvents}
                    memoizeRows={configWithDefaults.memoizeRows}
                  />
                )}
                <GridFooter table={table} />
              </Table>
            )}
            {serverFilterLocation !== "toolbar" && !onlySearchFilter && (
              <div className="border-l hidden lg:block w-full max-w-xs">
                <ServerFilterContent table={table} config={configWithDefaults} />
              </div>
            )}
            {showPending && configWithDefaults.loadingComponent && (
              <div className="absolute inset-0 z-20 flex items-center justify-center bg-background/80">
                {configWithDefaults.loadingComponent}
              </div>
            )}
          </div>
          {enablePagination && !manualPagination && (
            <KeepPage
              kept={keptPage}
              table={table}
              rows={data}
              // Only what reorders or drops rows here: a server's sort or
              // filter comes back as new rows.
              own={[
                enableSorting && !serverSorting && !configWithDefaults.manualSorting
                  ? tableState.sorting
                  : null,
                configWithDefaults.manualFiltering
                  ? null
                  : tableState.columnFilters,
                configWithDefaults.manualFiltering ? null : globalFilter,
                enableGrouping ? tableState.grouping : null,
              ]}
              getRowId={getRowId}
              readsAddress={!isLocal}
              pagerFollows={isDefaultUrl}
              prefix={urlScope?.prefix}
              gridQuery={address && urlQuery}
            />
          )}
          {enablePagination && (
            <Pagination
              table={table}
              navigate={navigate}
              pending={showPending && !configWithDefaults.loadingComponent}
              pageSizeOptions={pageSizeOptions}
              t={t}
              localization={configWithDefaults.localization}
              unfilteredRowCount={configWithDefaults.unfilteredRowCount}
              showRowCount={configWithDefaults.enableRowCount !== false}
              syncsUrl={isDefaultUrl}
              sizeLeftOut={sizeLeftOut}
            />
          )}
        </div>
        {addressReaders}
      </LocalServerFiltersContext.Provider>
    </AddressWritesContext.Provider>
  );
}
