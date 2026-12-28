import type React from "react";
import type { z } from "@ayasofyazilim-clomerce/ui/lib/zod";
import { GenericObjectType } from "@rjsf/utils";
import type {
  CellContext,
  Column,
  ColumnDef,
  ColumnFiltersState,
  ColumnPinningState,
  ColumnSort,
  Row,
  RowSelectionState,
  SortingState,
  VisibilityState,
} from "@tanstack/react-table";
import type { LucideIcon } from "lucide-react";
import type { Localization } from "@ayasofyazilim-clomerce/ui/lib/format-date";
import { ButtonVariant } from "@ayasofyazilim-clomerce/ui/components/button";
import type { CellEditing } from "./hooks/use-editing";

export type { Localization };

export interface JSONSchemaProperty {
  type: "string" | "number" | "integer" | "boolean" | "array" | "object";
  format?:
    | "int32"
    | "date"
    | "date-time"
    | "email"
    | "uri"
    | "url"
    | "uuid"
    | "time"
    | "badge";
  enum?: Array<string | number>;
  title?: string;
  description?: string;
  minimum?: number;
  maximum?: number;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  items?: JSONSchemaProperty;
  properties?: Record<string, JSONSchemaProperty>;
  required?: string[];
  default?: unknown;
  readOnly?: boolean;
}

export interface JSONSchema {
  type: "object";
  properties: Record<string, JSONSchemaProperty>;
  required?: string[];
  title?: string;
  description?: string;
}

export type FilterOperator =
  | "equals"
  | "notEquals"
  | "contains"
  | "notContains"
  | "startsWith"
  | "endsWith"
  | "isEmpty"
  | "isNotEmpty"
  | "greaterThan"
  | "greaterThanOrEqual"
  | "lessThan"
  | "lessThanOrEqual"
  | "between"
  | "inRange"
  | "before"
  | "after"
  | "inList"
  | "notInList";

export interface ColumnFilter {
  id: string;
  operator: FilterOperator;
  value: unknown;
  value2?: unknown;
}

export interface CellEditConfig<TData = unknown> {
  enabled?: boolean;
  /**
   * `"row"`: a row's Edit button opens its cells, and Save or Cancel closes them.
   *
   * `"cell"`: every editable cell shows its editor at once, with no Edit button. Changes collect
   * per row. A changed row shows Save and Cancel, and carries `data-dirty` and a tint. Changing a
   * value back to the one the row was loaded with clears it, and a row with no change left is
   * clean again. A row with an unfinished date or an invalid value counts as changed, if the grid
   * has `getRowId`.
   */
  mode?: "cell" | "row";
  errorDisplayMode?: "tooltip" | "inline" | "both";
  /**
   * Saves a row's changes: only the changed keys. Return `false`, or reject, to keep the changes,
   * for example when the save failed; show the error yourself. Save is disabled while it runs.
   * To reload the rows here, await the reload and leave out `onDataChange`. Not called while a cell
   * of the row holds an unfinished date or an invalid value: Save then shows that on the cell.
   */
  onRowSave?: (
    row: TData,
    changes: Partial<TData>
  ) => void | boolean | Promise<void | boolean>;
  onRowCancel?: (row: TData) => void;
  isRowEditable?: (row: TData) => boolean;
  /**
   * Whether a column's cell can be edited for this row, in both modes. It gets the row as loaded,
   * not as edited, so a column that a row may only clear can be set again before saving.
   */
  isColumnEditable?: (columnId: string, row: TData) => boolean;
  /**
   * How boolean cells are edited. `"checkbox"` also shows a boolean cell that can't be edited as
   * a disabled checkbox rather than the yes and no badges. Default `"switch"`.
   */
  booleanEditor?: "switch" | "checkbox";
  /**
   * Opt-in: the accessible name of each editor, such as "Write, Viewer", so a screen reader tells
   * the rows apart. Without it an editor is named after its column. Keep it stable (memoize it),
   * like `getRowId`.
   */
  cellLabel?: (columnLabel: string, row: TData) => string;
  /**
   * With `mode: "cell"`: called with the ids of the changed rows, sorted, whenever that set
   * changes, for example to warn before leaving the page. A row with only an unfinished date or an
   * invalid value is one of them, if the grid has `getRowId`.
   */
  onDirtyChange?: (rowIds: string[]) => void;
}

interface BaseRowAction<TData = unknown> {
  id: string;
  variant?: ButtonVariant;
  disabled?: boolean | ((row: TData) => boolean);
  hidden?: boolean | ((row: TData) => boolean);
  className?: string;
}

export interface StandardRowAction<TData = unknown>
  extends BaseRowAction<TData> {
  label: string | ((row: TData) => string);
  icon?: LucideIcon;
  onClick?: (row: TData, event: React.MouseEvent) => void | Promise<void>;
  render?: never;
}

export interface CustomRowAction<TData = unknown> extends BaseRowAction<TData> {
  /**
   * In the menu, one element that passes its props and `ref` on to its DOM
   * node (a button, a link, `Button`) becomes the menu item itself. Anything
   * else gets a menu item around it, and Enter or Space clicks the first
   * button or link inside: a second button is not reached, and a label with a
   * hidden file input does nothing. A component that passes nothing on mounts
   * twice each time the menu opens. `null` shows no item.
   *
   * A `DropdownMenuItem`, checkbox item or radio item returned here is the menu
   * item, and keeps its own `ref`. A group (`DropdownMenuRadioGroup`, a `<div>`)
   * around menu items gets no item of its own. A component may also bring a menu
   * item or submenu of its own, but must not pass the props it gets on to that
   * item: that holds the arrow keys there. The action's `disabled` covers both;
   * its `className` does not reach them, so set it on the items.
   */
  render: (row: TData) => React.ReactNode;
  onClick?: (row: TData, event: React.MouseEvent) => void | Promise<void>;
  label?: never;
  icon?: never;
}

export interface DialogRowAction<TData = unknown> extends BaseRowAction<TData> {
  type: "dialog";
  dialogType?: "dialog" | "sheet";
  label: string | ((row: TData) => string);
  icon?: LucideIcon;
  title?: string | ((row: TData) => string);
  description?: string | ((row: TData) => string);
  children: (props: {
    row: TData;
    preventClose: boolean;
    setPreventClose: (prevent: boolean) => void;
    close: () => void;
  }) => React.ReactNode;
  preventClose?: boolean;
  contentClassName?: string;
  showCloseButton?: boolean;
}

export type RowAction<TData = unknown> =
  | StandardRowAction<TData>
  | CustomRowAction<TData>
  | DialogRowAction<TData>;

interface BaseTableAction<TData = unknown> {
  id: string;
  label: string;
  icon?: LucideIcon;
  variant?: ButtonVariant;
  disabled?: boolean | ((selectedRows: TData[]) => boolean);
  hidden?: boolean | ((selectedRows: TData[]) => boolean);
  requiresSelection?: boolean;
  className?: string;
}
type LinkTableAction<TData = unknown> = BaseTableAction<TData> & {
  type: "link";
  href: string;
};
type ButtonTableAction<TData = unknown> = BaseTableAction<TData> & {
  type: "button";
  onClick: (selectedRows: TData[]) => void | Promise<void>;
};
type DialogTableAction<TData = unknown> = BaseTableAction<TData> & {
  type: "dialog";
  dialogType?: "dialog" | "sheet";
  title?: string;
  description?: string;
  children: (props: {
    selectedRows: TData[];
    preventClose: boolean;
    setPreventClose: (prevent: boolean) => void;
    close: () => void;
  }) => React.ReactNode;
  preventClose?: boolean;
  contentClassName?: string;
  showCloseButton?: boolean;
};
export type TableAction<TData = unknown> =
  | LinkTableAction<TData>
  | ButtonTableAction<TData>
  | DialogTableAction<TData>;

export interface RowExpansionConfig<TData = unknown> {
  enabled?: boolean;
  renderContent?: (row: TData) => React.ReactNode;
  defaultExpanded?: boolean;
  expanderColumns?: Array<keyof TData> | Array<string>;
}

export interface ColumnMeta {
  schemaProperty?: JSONSchemaProperty;
  filterOperators?: FilterOperator[];
  [key: string]: unknown;
}

export interface ColumnConfig<TData = unknown> {
  id: string;
  header?: string | ((info: { column: Column<TData> }) => React.ReactNode);
  extendHeader?: boolean;
  accessorKey?: string;
  accessorFn?: (row: TData) => unknown;
  enableSorting?: boolean;
  enableFiltering?: boolean;
  enableGrouping?: boolean;
  enablePinning?: boolean;
  enableResizing?: boolean;
  enableHiding?: boolean;
  width?: number;
  minWidth?: number;
  maxWidth?: number;
  cell?: (info: {
    getValue: () => unknown;
    row: Row<TData>;
  }) => React.ReactNode;
  footer?: (info: { column: { id: string } }) => React.ReactNode;
  meta?: ColumnMeta;
  isExpanderColumn?: boolean;
}

export interface GroupingConfig {
  enabled?: boolean;
  groupBy?: string[];
  /**
   * The groups that start open: `true` for all, or ids such as `{ "kind:A": true }`
   * (`<column id>:<value>`; a nested group is `kind:A>shelf:x`). Read once, but live
   * together with `onExpandedChange`.
   */
  expanded?: Record<string, boolean> | true;
  /**
   * Called when a group is opened or folded. With `expanded` the app owns what is open: the
   * grid always shows `expanded`, so a button outside the grid can open every group. The
   * record may also hold row ids. What a search opens, and the groups folded during one, are
   * not reported.
   */
  onExpandedChange?: (expanded: Record<string, boolean> | true) => void;
  hideNullGroups?: boolean;
  /** Field on the matched parent row (where row.id === groupingValue) to display as group label */
  groupLabelField?: string;
  /** Hide leaf rows whose `id` appears as a group value (they are already shown as group headers) */
  hideGroupParentRows?: boolean;
  /**
   * What a group header says, in place of the group's value and count. The grid draws the
   * button that opens and folds the group, with its arrow, around it, so the header works with
   * the keyboard and tells a screen reader whether the group is open. Return text or icons,
   * never a button or a link: it sits inside a button. `label` is the group's name as the grid
   * gives it: its `groupLabelField` label or its value, or the `table.noGroupValue` resource
   * ("No value") for the group without a value, where `hasValue` is false and `groupValue` is
   * "null" or "". `subRows` holds the group's rows that are in the list at that moment; `depth`
   * is 0 for the outer group. Wins over `groupFallbackRenderer`.
   */
  renderGroupLabel?: (props: {
    label: string;
    hasValue: boolean;
    groupValue: string;
    subRows: Record<string, unknown>[];
    subRowCount: number;
    isExpanded: boolean;
    depth: number;
  }) => React.ReactNode;
  /**
   * Custom renderer for the fallback group header (used when the parent row is not in the current page). `subRows` contains the original data of all child rows - use them to derive labels or any other display fields.
   * @deprecated Use `renderGroupLabel`, which keeps the grid's button, so the header works with
   * the keyboard. A header drawn here has no button unless it draws its own: one with
   * `aria-expanded={isExpanded}` whose click calls `toggle` and stops propagation.
   */
  groupFallbackRenderer?: (props: {
    groupValue: string;
    subRows: Record<string, unknown>[];
    subRowCount: number;
    isExpanded: boolean;
    toggle: () => void;
  }) => React.ReactNode;
}

export interface VirtualizationConfig {
  enabled?: boolean;
  estimateSize?: number;
  overscan?: number;
}

/**
 * Opt-in windowed rows: only the body rows on screen (plus `overscan`) are in
 * the DOM, inside the normal table markup. See "Windowed rows" in
 * docs/components/master-data-grid.md.
 */
export interface WindowedRowsConfig {
  /** A row's height in px until it is measured. Default 36. */
  estimateSize?: number;
  /** Rows drawn beyond the visible ones, each side. Default 12. */
  overscan?: number;
  /** The element that scrolls the table. Default: the nearest ancestor whose computed
   *  `overflow-y` is auto, scroll or overlay and whose content is taller than it,
   *  else the document. Returning `null` falls back to that default. */
  scrollElement?: () => HTMLElement | null;
  /** Ids (as `getRowId` yields them) of rows that must stay drawn wherever the window is, for example a pinned row. */
  keepMountedIds?: readonly string[];
}

export interface SelectionConfig<TData = unknown> {
  enabled?: boolean;
  mode?: "single" | "multiple";
  defaultSelectedIds?: string[];
  /** Controlled selection - grid always reflects this array; update it in onSelectionChange to keep in sync */
  selectedIds?: string[];
  /**
   * Called on every change with the whole selection, whatever is folded, filtered out or on
   * another page. `selectedRows` are the selected rows in `data`, in that order. `selectedIds`
   * are all selected ids, in no set order, also of rows `data` does not hold (any more), such
   * as those of a server-paged list's other pages. Save the ids, and pass `getRowId`: without
   * it an id is a position.
   */
  onSelectionChange?: (selectedRows: TData[], selectedIds: string[]) => void;
  rowSelectable?: (row: TData) => boolean;
  /**
   * Opt-in: the accessible name of a row's checkbox, such as "Select Invoice 42", so a screen
   * reader tells the rows apart. Without it every row's checkbox reads the `column.selectRow`
   * resource. Keep it stable (memoize it): a new function rebuilds the columns, which draws
   * every row again, also memoized ones. Without `getRowId` it also remounts every cell.
   */
  rowLabel?: (row: TData) => string;
  /** `false` hides the header's select-all checkbox. Default `true`. */
  selectAll?: boolean;
  /**
   * Opt-in: a checkbox in every group header, before its label. It sets the rows of its group
   * that are in the list, so during a search only those that match. Named by the
   * `column.selectGroup` resource. Not with `mode: "single"`, nor on a group that
   * `grouping.hideGroupParentRows` draws as its parent row, which has its own checkbox.
   */
  groupCheckbox?: boolean;
}

export interface PinningConfig {
  left?: string[];
  right?: string[];
}

export interface ExportConfig<TData = unknown> {
  /** `false` hides export, like `enableExport: false`. Export shows only when
   *  neither turns it off. Default `true`. */
  enabled?: boolean;
  formats?: Array<"csv" | "excel" | "json">;
  /** The downloaded file's name without its extension. Default `"export"`. */
  filename?: string;
  /** CSV only: the character between cells, `","` or `";"`. Pass `";"` for a
   *  spreadsheet whose region uses a decimal comma, such as Excel in Turkish,
   *  so it splits the file into columns. Default `","`. */
  delimiter?: "," | ";";
  /** CSV only: the decimal mark of number cells, `"."` or `","`. Pass `","`
   *  with `delimiter: ";"` so such a spreadsheet reads them as numbers. Only
   *  number values change; text stays as it is. Default `"."`. */
  decimalSeparator?: "." | ",";
  /** Replaces the built-in export: called with the grid's `data` and the
   *  picked format (`"csv"`, `"excel"` or `"json"`). */
  customExport?: (data: TData[], format: string) => void | Promise<void>;
}

interface BaseServerFilterConfig {
  key: string;
  label: string;
  placeholder: string;
  when?: boolean;
}

interface StringServerFilterConfig extends BaseServerFilterConfig {
  type: "string";
  validator?: z.ZodType<string | undefined>;
  /**
   * Opt-in: draw this filter as the grid's Search box instead of a chip, so
   * the box searches on the server (every page) and not only the loaded rows.
   * The box replaces the local search. Only a visible string filter can have
   * it, and only one for each grid (the first wins). It needs `enableSearch`
   * (default on); with `enableSearch: false` the filter stays a chip.
   */
  searchBox?: boolean;
}

interface NumberServerFilterConfig extends BaseServerFilterConfig {
  type: "number";
  validator?: z.ZodType<number | undefined>;
}

interface SelectServerFilterConfig extends BaseServerFilterConfig {
  type: "select";
  options: { label: string; value: string }[];
  validator?: z.ZodType<string | undefined>;
}

interface ArrayServerFilterConfig extends BaseServerFilterConfig {
  type: "array";
  options: { label: string; value: string }[];
  validator?: z.ZodType<string[] | undefined>;
}

interface StringArrayServerFilterConfig extends BaseServerFilterConfig {
  type: "string-array";
  validator?: z.ZodType<string[] | undefined>;
}

interface BooleanServerFilterConfig extends BaseServerFilterConfig {
  type: "boolean";
  options: { label: string; value: boolean }[];
  validator?: z.ZodType<boolean | undefined>;
}

interface DateServerFilterConfig extends BaseServerFilterConfig {
  type: "date";
  validator?: z.ZodType<string | undefined>;
}

interface DateRangeServerFilterConfig extends BaseServerFilterConfig {
  type: "date-range";
  keyFrom: string;
  keyTo: string;
  validator?: z.ZodType<{ from?: string; to?: string } | undefined>;
}

/** A committed server filter value, as read back from the URL. */
export type ServerFilterValue =
  | string
  | number
  | boolean
  | string[]
  | { from?: string; to?: string };

/**
 * Where a grid keeps its page and its server filters.
 * - absent: un-prefixed URL keys (`skipCount`, `maxResultCount`, each filter's
 *   key). The grid opens on the page and page size the URL names. A page size
 *   other than 10 is always written to the URL.
 * - `{ omitPageSize: true }`: as absent, but the URL leaves `maxResultCount`
 *   out while it equals the grid's `pageSize`, so the first load writes
 *   nothing. The server page must know that size: pass the same `pageSize` to
 *   `getGridUrlParams`.
 * - `{ prefix }`: every key becomes `<prefix>.<key>`, so several grids can
 *   share one URL, and the grid starts on the page the URL names. A missing
 *   `<prefix>.maxResultCount` means the grid's `pageSize`. An empty or
 *   whitespace prefix is treated as absent (with a development warning).
 * - `"none"`: component state only; the grid never navigates. Read changes
 *   from `onPaginationChange` and `onServerFiltersChange`.
 */
export type GridUrlState =
  | { prefix: string }
  | { omitPageSize: boolean; prefix?: undefined }
  | "none";

export type ServerFilterConfig =
  | StringServerFilterConfig
  | NumberServerFilterConfig
  | SelectServerFilterConfig
  | ArrayServerFilterConfig
  | StringArrayServerFilterConfig
  | BooleanServerFilterConfig
  | DateServerFilterConfig
  | DateRangeServerFilterConfig;

/**
 * Opt-in tree rows: a row may carry child rows of the same shape, drawn under
 * it with a toggle and an indent in one column. Export, the row counts and
 * filtering stay top-level. See docs/components/master-data-grid.md.
 */
export type SubRowsConfig<TData> = {
  /** A row's children; `undefined` or `[]` for a leaf. */
  getSubRows: (row: TData) => TData[] | undefined;
  /** Id of the column that carries the toggle and the indentation. */
  expanderColumn: string;
  /** Rows expanded on first render and after Reset: `true` for every row, or
   *  a record keyed by row id. Default: all collapsed. */
  defaultExpanded?: boolean | Record<string, boolean>;
  /** Indentation per depth level, in rem. Default 1.25. */
  indent?: number;
  /** Toggle labels. Default "Expand row" / "Collapse row". */
  labels?: { expand?: string; collapse?: string };
};

/**
 * Opt-in row callbacks. Handlers, and the `data-row-click-ignore` mark on the
 * select and actions cells, attach only when given, so a grid without
 * `rowEvents` adds no handlers or attributes. (The tri-state select-all
 * checkbox is a separate, default change.)
 */
export type RowEventsConfig<TData> = {
  /** Pointer enters a row: the row; pointer leaves it: `null`. */
  onRowHover?: (row: TData | null) => void;
  /**
   * A click on a row. Not fired when the click starts inside `a`, `button`,
   * `input`, `select`, `textarea`, `label`, `[role=checkbox]`,
   * `[role=menuitem]` or `[data-row-click-ignore]`.
   */
  onRowClick?: (row: TData) => void;
};

/** A grid without tree rows: today's grid. */
interface FlatRowsConfig {
  subRows?: undefined;
}

/**
 * A grid with tree rows. Grouping and expansion detail rows draw rows of their
 * own, so neither combines with `subRows`: the types refuse it, and a config
 * that slips through warns once in development and renders as if `subRows`
 * were absent.
 */
interface TreeRowsConfig<TData> {
  subRows: SubRowsConfig<TData>;
  grouping?: GroupingConfig & { enabled?: false };
  expansion?: RowExpansionConfig<TData> & { renderContent?: undefined };
}

export type MasterDataGridConfig<TData = unknown> =
  MasterDataGridBaseConfig<TData> & (FlatRowsConfig | TreeRowsConfig<TData>);

export interface ServerSortingConfig {
  /**
   * The order the rows come in when the URL names none: its arrow shows, it
   * stays out of the URL, and Reset returns to it. Give `getGridUrlParams` the
   * same one.
   */
  defaultSort?: ColumnSort;
}

/** Every MasterDataGridConfig option except the tree-row switch. */
export interface MasterDataGridBaseConfig<TData = unknown> {
  /** Opt-in row hover and click callbacks. */
  rowEvents?: RowEventsConfig<TData>;
  /**
   * Opt-in: a body row re-renders only when something it tracks changes.
   * Default false: every row re-renders with the grid, as before.
   *
   * Tracked: the row's data (its row object and `original`), selection,
   * expansion and depth; its resolved `rowClassName` and `cellClassName`; its
   * editing state; per cell, the column's definition, visibility, pinning,
   * size, filter value, sort and grouping; the `rowEvents` handlers; and the
   * `subRows` options. React state or context a cell subscribes to re-renders
   * that cell on its own.
   *
   * NOT tracked, so a cell must not render from it: anything read through
   * `getContext().table` (other columns' state, other rows, the global
   * filter), column facets, refs and module variables. Callbacks called while
   * a row draws (`rowActions[].hidden/disabled/label/render`,
   * `editing.isRowEditable`, `expansion.renderContent`, `customRenderers`)
   * are not called again for a row that is skipped.
   *
   * Set it once: toggling it at runtime remounts every row, losing cell state
   * such as edit values and open menus. See "Memoized rows" in
   * docs/components/master-data-grid.md for the inputs to keep stable.
   */
  memoizeRows?: boolean;
  schema: JSONSchema | GenericObjectType;
  columns?: ColumnConfig<TData>[];

  locale?: string;
  t?: MasterDataGridResources;

  serverFilters?: ServerFilterConfig[];
  serverFilterLocation?: "left" | "right" | "top" | "bottom" | "toolbar";
  /** Where paging and server filters live. Absent keeps today's behaviour;
   *  see GridUrlState. */
  urlState?: GridUrlState;
  /** With `urlState: "none"`, called in place of navigating, with every
   *  applied server filter keyed by its `key`. */
  onServerFiltersChange?: (values: Record<string, ServerFilterValue>) => void;
  enableSorting?: boolean;
  /**
   * Opt-in: the server sorts. A sort picked in a column's menu is written to
   * the URL as `sorting=<column id> asc|desc` (`<prefix>.sorting` for a prefix
   * grid), from page one, and the grid leaves the rows in the order they come.
   * The server page reads it with `getGridUrlParams`. With `urlState: "none"`
   * the sort stays in the grid and goes to `onSortingChange`. One column at a
   * time. Off: the grid sorts the loaded rows. `enableSorting: false` turns
   * this off too. Set it once: toggling it can remount the grid.
   */
  serverSorting?: boolean | ServerSortingConfig;
  enableFiltering?: boolean;
  enablePinning?: boolean;
  enableResizing?: boolean;
  enableColumnVisibility?: boolean;
  enableVirtualization?: boolean;
  enableExport?: boolean;
  enableSearch?: boolean;

  selection?: SelectionConfig<TData>;
  virtualization?: VirtualizationConfig;
  /**
   * Opt-in: draw only the body rows on screen, in the normal markup, scrolled
   * by an ancestor (the presence of the object turns it on). Ignored when
   * `enableVirtualization` is on (that mode wins) or `grouping.enabled` is set.
   */
  windowedRows?: WindowedRowsConfig;
  grouping?: GroupingConfig;
  pinning?: PinningConfig;
  editing?: CellEditConfig<TData>;
  expansion?: RowExpansionConfig<TData>;
  export?: ExportConfig<TData>;

  rowActions?: RowAction<TData>[];
  /** Controls how row actions are displayed. Defaults to "dropdown".
   *  - "dropdown": single ⋯ button that opens a menu
   *  - "inline": each action as its own icon button
   *  - "responsive": dropdown on small screens, inline on md+ screens
   */
  rowActionsDisplay?: "dropdown" | "inline" | "responsive";
  tableActions?: TableAction<TData>[];

  className?: string;
  containerClassName?: string;
  tableClassName?: string;
  headerClassName?: string;
  bodyClassName?: string;
  rowClassName?: string | ((row: TData) => string);
  cellClassName?: string | ((cell: { row: TData; columnId: string }) => string);

  enablePagination?: boolean;
  /** `false` hides the total, in the footer and, without pagination, in the toolbar. Default `true`. */
  enableRowCount?: boolean;
  pageSize?: number;
  pageSizeOptions?: number[];
  loading?: boolean;
  loadingComponent?: React.ReactNode;
  emptyComponent?: React.ReactNode;

  dateOptions?: Intl.DateTimeFormatOptions;
  localization: Localization;

  customRenderers?: CustomRenderers<TData>;

  columnVisibility?: {
    mode: "show" | "hide";
    columns: Array<keyof TData>;
  };
  /**
   * Order of the data columns; unlisted ones follow. The `select` column stays
   * first and the row-action columns stay last whatever this says.
   */
  columnOrder?: Array<keyof TData>;
  schemaColumns?: SchemaColumns<TData>;

  enableMultiSort?: boolean;
  enableMultiFilter?: boolean;
  manualSorting?: boolean;
  manualFiltering?: boolean;
  manualPagination?: boolean;
  rowCount?: number;
  /** Row count before server-side filtering, when the API reports one.
   *  Turns the row-count summary into "filtered of total". */
  unfilteredRowCount?: number;
  onSortingChange?: (sorting: SortingState) => void;
  onFilteringChange?: (filters: ColumnFiltersState) => void;
  onPaginationChange?: (pagination: {
    pageIndex: number;
    pageSize: number;
  }) => void;
  onRefresh?: () => void;

  getRowId?: (row: TData, index: number) => string;
}
interface BaseSchemaColumns<T> {
  columns: Array<keyof T & string>;
}
interface IncludeSchemaColumns<T> extends BaseSchemaColumns<T> {
  mode: "include";
  sort?: boolean;
}
interface ExcludeSchemaColumns<T> extends BaseSchemaColumns<T> {
  mode: "exclude";
}
export type SchemaColumns<T> =
  | IncludeSchemaColumns<T>
  | ExcludeSchemaColumns<T>;
export interface MasterDataGridProps<TData = unknown> {
  data: TData[];
  config: MasterDataGridConfig<TData>;
  /**
   * Called after a row with changes is saved, with the current rows and the saved changes in them.
   * Not called when, during the save, the row left the data or a new row object changed all its
   * edited fields (without `getRowId`: any of its fields). After a sub-row's save it is always
   * called, with the current rows but without the sub-row's changes: write those yourself.
   * Leave it out when `onRowSave` reloads the rows.
   */
  onDataChange?: (data: TData[]) => void;
}

export interface TableState {
  sorting: SortingState;
  columnFilters: ColumnFiltersState;
  columnVisibility: VisibilityState;
  rowSelection: RowSelectionState;
  columnPinning: ColumnPinningState;
  grouping: string[];
  expanded: Record<string, boolean> | true;
  pagination: {
    pageIndex: number;
    pageSize: number;
  };
  editingRows?: Record<string, Record<string, unknown>>;
}

export interface CustomCellRendererProps<TData = unknown> {
  value: unknown;
  row: Row<TData>;
  column: Column<TData>;
  onUpdate?: (value: unknown) => void;
  /** Set while the row's save runs: show the editor, but don't let it change. */
  disabled?: boolean;
  error?: string;
  schemaProperty?: JSONSchemaProperty;
  t?: MasterDataGridResources;
}

export type CustomCellRenderer<TData = unknown> = (
  props: CustomCellRendererProps<TData>
) => React.ReactNode;

export type CustomRenderers<TData> = Partial<
  Record<keyof TData & string, CustomCellRenderer<TData>>
>;

export type GeneratedColumn<TData = unknown> = ColumnDef<TData> & {
  meta?: {
    schemaProperty?: JSONSchemaProperty;
    filterOperators?: FilterOperator[];
    [key: string]: unknown;
  };
};

export type CellProps<TData = unknown, TValue = unknown> = CellContext<
  TData,
  TValue
>;

export interface ExpandableColumnMeta extends ColumnMeta {
  isExpanderColumn?: boolean;
}

export interface ExportColumnDef<TData = unknown> {
  accessorKey?: string;
  accessorFn?: (row: TData, index: number) => unknown;
  header?: string | ((info: TData) => React.ReactNode);
  id?: string;
  meta?: ColumnMeta;
}

export interface CellRendererProps<TData = unknown> {
  value: unknown;
  row: Row<TData>;
  column: Column<TData>;
  columnId: string;
  schemaProperty?: JSONSchemaProperty;
  onUpdate?: (value: unknown) => void;
  isEditing: boolean;
  /** The grid gives it, so that the row's Save and Cancel reach this editor. */
  editing?: CellEditing;
  editable?: boolean;
  /** An editor that is shown but locked, while its row's save runs. */
  disabled?: boolean;
  error?: string;
  t?: MasterDataGridResources;
  errorDisplayMode?: "tooltip" | "inline" | "both";
  className?: string;
  dateOptions?: Intl.DateTimeFormatOptions;
  localization?: Localization;
  fieldName?: keyof TData & string;
  customRenderers?: CustomRenderers<TData>;
  /** `editing.booleanEditor`. */
  booleanEditor?: "switch" | "checkbox";
  /** The editor's accessible name, from `editing.cellLabel`; the column's name without it. */
  ariaLabel?: string;
}

/**
 * Every key MasterDataGrid looks up statically, all required, so a consumer that
 * omits one fails to compile.
 *
 * The index signature is deliberate and load-bearing: getColumnName resolves
 * per-column labels as `column.${column.id}`, an open namespace keyed by whatever
 * columns the consuming app renders. Closing this interface makes that legitimate
 * pattern uncompilable (86 errors across ~42 call sites when tried).
 *
 * It does mean a typo in a static read still type-checks. scripts/check-grid-keys.mjs
 * in the web-app repo guards that instead.
 */
export interface MasterDataGridResources extends Record<string, string> {
  "cell.boolean.no": string;
  "cell.boolean.yes": string;
  "column.actions": string;
  "column.cancel": string;
  "column.edit": string;
  "column.filter": string;
  "column.hide": string;
  "column.openMenu": string;
  "column.pinLeft": string;
  "column.pinRight": string;
  "column.resetSize": string;
  "column.save": string;
  "column.selectAll": string;
  "column.selectRow": string;
  "column.sortAsc": string;
  "column.sortDesc": string;
  "column.unpin": string;
  "filter.addFilter": string;
  "filter.and": string;
  "filter.apply": string;
  "filter.clear": string;
  "filter.clearFilter": string;
  "filter.false": string;
  "filter.max": string;
  "filter.min": string;
  "filter.resetFilters": string;
  "filter.selectColumn": string;
  "filter.title": string;
  "filter.to": string;
  "filter.true": string;
  "filter.value": string;
  "filter.where": string;
  "pagination.firstPage": string;
  "pagination.lastPage": string;
  "pagination.nextPage": string;
  "pagination.of": string;
  "pagination.page": string;
  "pagination.previousPage": string;
  "pagination.rowsPerPage": string;
  "pagination.rowsSelected": string;
  "pagination.totalItems": string;
  "table.noResults": string;
  "toolbar.actions": string;
  "toolbar.columns": string;
  "toolbar.export": string;
  "toolbar.filters": string;
  "toolbar.refresh": string;
  "toolbar.reset": string;
  "toolbar.search": string;
  "toolbar.selected": string;
  /** A day the picker changed, on Save. `{typed}`: what the user typed, `{date}`: what the cell shows. */
  "validation.dateAdjusted": string;
  /** No such day. `{typed}`: what the user typed. */
  "validation.dateImpossible": string;
  "validation.dateIncomplete": string;
  "validation.dateTimeIncomplete": string;
  "validation.invalidBoolean": string;
  "validation.invalidEmail": string;
  "validation.invalidEnum": string;
  "validation.invalidInteger": string;
  "validation.invalidNumber": string;
  "validation.invalidString": string;
  "validation.invalidUrl": string;
  "validation.invalidUuid": string;
  "validation.maxLength": string;
  "validation.maxValue": string;
  "validation.minLength": string;
  "validation.minValue": string;
  "validation.mustBeInteger": string;
}
