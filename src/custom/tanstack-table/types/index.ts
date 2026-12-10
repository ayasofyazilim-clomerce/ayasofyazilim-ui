import { SchemaFormProps } from "@ayasofyazilim-clomerce/ui/custom/schema-form";
import {
  ColumnDef,
  ColumnFiltersState,
  OnChangeFn,
  PaginationState,
  Row,
  RowData,
  TableMeta,
} from "@tanstack/react-table";
import { ComponentType, JSX } from "react";

declare module "@tanstack/react-table" {
  interface TableMeta<TData extends RowData> {
    addRow: (rowIndex: number, columnId: string, value: unknown) => void;
    removeRow: (rowIndex: number, columnId: string, value: unknown) => void;
    updateData: (rowIndex: number, columnId: string, value: unknown) => void;
    duplicateRow: (rowIndex: number, value: TData) => void;
    orderRow: (newIndex: number, oldIndex: number) => void;
  }
}

/** Every user-visible string the table renders. Each one defaults to English. */
export type TanstackTableLabels = {
  /** The empty table's message. */
  noResults?: string;
  /** The column resize handle's `aria-label`. */
  resizeColumn?: string;
  /** The header checkbox's `aria-label` when rows are selectable. */
  selectAll?: string;
  /** Each row checkbox's `aria-label` when rows are selectable. */
  selectRow?: string;
  /** The sort menu's ascending item. */
  sortAscending?: string;
  /** The sort menu's descending item. */
  sortDescending?: string;
  /** The row actions menu button's visible text. */
  actions?: string;
  /** The row actions menu button's sr-only text. */
  openMenu?: string;
  /** The name of the button that opens the extra table actions. */
  moreActions?: string;
  /** The button that clears a text, date or faceted filter. */
  cleanFilter?: string;
  /** The faceted filter's message when its search matches nothing. */
  noFilterResults?: string;
  /** The faceted filter's badge when more than two values are selected. */
  selectedCount?: (count: number) => string;
  /** The pagination buttons' sr-only text. */
  goToFirstPage?: string;
  goToPreviousPage?: string;
  goToNextPage?: string;
  goToLastPage?: string;
  /** The text next to the page size select. */
  rowsPerPage?: string;
  /** `page` is 1-based. */
  pageOf?: (page: number, pageCount: number) => string;
  /** Shown while some rows are selected. */
  rowsSelected?: (selected: number, total: number) => string;
};

export type NonEditableTanstackTableProps<TData> = {
  rowCount: number;
  data: TData[];
  columnFilters: ColumnFiltersState;
  pagination: PaginationState;
  onPaginationChange?: OnChangeFn<PaginationState>;
  onColumnFiltersChange?: OnChangeFn<ColumnFiltersState>;
};
export type EditableTanstackTableProps<TData> = {
  data: TData[];
  meta?: TableMeta<TData>;
};
export type TanstackBaseProps<TData, TValue> = {
  title?: string;
  resizeable?: boolean;
  labels?: TanstackTableLabels;
  columns: ColumnDef<TData, TValue>[];
  columnOrder?: (keyof TData)[];
  data: TData[];
  columnVisibility?:
    | {
        columns: ("select" | keyof TData)[];
        type: "show" | "hide";
      }
    | undefined;
  pinColumns?: (keyof TData)[];
  rowActions?: TanstackTableRowActionsType<TData>[];
  rowCount?: number;
  selectedRowAction?: TanstackTableSelectedRowActionType<TData>;
  tableActions?: TanstackTableTableActionsType<TData>[] | undefined;
  excludeColumns?: (keyof TData)[];
  showPagination?: boolean;
  expandedRowComponent?: (
    row: TData,
    toggleExpanded: () => void
  ) => JSX.Element;
  fillerColumn?: keyof TData;
  editable: boolean;
  onPaginationChange?: OnChangeFn<PaginationState>;
  onColumnFiltersChange?: OnChangeFn<ColumnFiltersState>;
  columnFilters?: ColumnFiltersState;
  pagination?: PaginationState;
  filters?: TanstackTableFiltersType;
  meta?: TableMeta<TData>;
};
export type TanstackTablePropsType<TData, TValue> = {
  title?: string;
  resizeable?: boolean;
  /** The table's text, for translation. Each label defaults to English. */
  labels?: TanstackTableLabels;

  data: TData[];
  columns: ColumnDef<TData, TValue>[];
  fillerColumn?: keyof TData;
  pinColumns?: (keyof TData)[] | undefined;
  columnOrder?: (keyof TData)[] | undefined;
  columnVisibility?:
    | {
        columns: (keyof TData | "select")[];
        type: "show" | "hide";
      }
    | undefined;
  excludeColumns?: (keyof TData)[];
  rowActions?: TanstackTableRowActionsType<TData>[] | undefined;
  selectedRowAction?: TanstackTableSelectedRowActionType<TData> | undefined;
  tableActions?: TanstackTableTableActionsType<TData>[] | undefined;
  filters?: TanstackTableFiltersType | undefined;
  showPagination?: boolean;
  expandedRowComponent?:
    | ((row: TData, toggleExpanded: () => void) => JSX.Element)
    | undefined;
} & (
  | {
      rowCount?: number;
      editable?: undefined;
      onTableDataChange?: undefined;
    }
  | {
      editable: true;
      rowCount?: undefined;
      onTableDataChange?: (data: TData[]) => void;
    }
);

export type TanstackTableConfig = {
  dateOptions?: Intl.DateTimeFormatOptions;
  locale?: Intl.LocalesArgument;
};
export type TanstackTableCellCondition = {
  conditionAccessorKey: string;
  when: (value: string | boolean | number | Date) => boolean;
};
export type TanstackTableColumnClassNames = {
  className?: string;
  conditions?: TanstackTableCellCondition[];
};
export type TanstackTableFacetedFilterType = {
  className?: string;
  icon?: ComponentType<{ className?: string }>;
  iconClassName?: string;
  label: string;
  when?: (value: string | boolean | number | Date) => boolean;
  value: string;
  hideColumnValue?: boolean;
};
export type TanstackTableDateFilterType = {
  endAccessorKey?: string;
  label: string;
  startAccessorKey: string;
  canFilteredBySingleDate?: boolean;
};

export type TanstackTableFiltersType = {
  locale?: string;
  dateFilters?: TanstackTableDateFilterType[];
  facetedFilters?: Record<
    string,
    {
      options: TanstackTableFacetedFilterType[];
      title: string;
    }
  >;
  textFilters?: string[];
  filterTitles?: Record<string, string>;
};

export type TanstackTableColumnLink = {
  conditions?: TanstackTableCellCondition[];
  prefix: string;
  suffix?: string;
  targetAccessorKey?: string;
};
export type TanstackTableColumnBadge = {
  className?: string;
  hideColumnValue?: boolean;
  values: {
    position?: "before" | "after";
    badgeClassName?: string;
    conditions?: TanstackTableCellCondition[];
    label: string;
  }[];
};
export type TanstackTableColumnIcon = {
  icon?: ComponentType<{ className?: string }>;
  iconClassName?: string;
  position?: "before" | "after";
};
export type TanstackTableColumCell<TData> = {
  conditions?: TanstackTableCellCondition[];
  content: (row: TData, rowModel: Row<TData>) => JSX.Element | string | null;
  showHeader?: boolean;
};
export type TanstackTableRowActionsDeleteRow = {
  type: "delete-row";
};
export type TanstackTableRowActionsDuplicateRow = {
  type: "duplicate-row";
};
export type TanstackTableRowActionsMoveRowUp = {
  type: "move-row-up";
};
export type TanstackTableRowActionsMoveRowDown = {
  type: "move-row-down";
};
export type TanstackTableRowActionsSimple<TData> = {
  onClick: (row: TData) => void;
  type: "simple";
};

export type TanstackTableRowDialog<TData> = {
  cancelText?: string;
  confirmationText?: string;
  onCancel?: (row: TData) => void;
  onConfirm?: (row: TData) => void;
  title: string | ((row: TData) => string | JSX.Element);
};
export type TanstackTableRowActionsCustomDialog<TData> =
  TanstackTableRowDialog<TData> & {
    cancelText?: string;
    confirmationText?: string;
    content:
      | JSX.Element
      | ((row: TData, closeDialog?: () => void) => JSX.Element);
    type: "custom-dialog";
  };
export type TanstackTableRowActionsConfirmationDialog<TData> =
  TanstackTableRowDialog<TData> & {
    cancelText: string;
    confirmationText: string;
    description: string;
    onCancel?: (row: TData) => void;
    onConfirm: (row: TData) => void;
    type: "confirmation-dialog";
  };

export type TanstackTableRowActionsType<TData> = {
  actionLocation: "row";
  cta: string;
  condition?: (row: TData) => boolean;
  icon?: ComponentType<{ className?: string }>;
} & (
  | TanstackTableRowActionsConfirmationDialog<TData>
  | TanstackTableRowActionsSimple<TData>
  | TanstackTableRowActionsDeleteRow
  | TanstackTableRowActionsDuplicateRow
  | TanstackTableRowActionsMoveRowUp
  | TanstackTableRowActionsMoveRowDown
  | TanstackTableRowActionsCustomDialog<TData>
);

export type TanstackTableActionsSimple = {
  actionLocation: "table";
  onClick: () => void;
  type: "simple";
};
export type TanstackTableCreateRowAction = {
  actionLocation: "table";
  onClick?: () => void;
  type: "create-row";
};
export type TanstackTableActionsDialog = {
  cancelText?: string;
  confirmationText?: string;
  onCancel?: () => void;
  onConfirm?: () => void;
  title: string;
};

export type TanstackTableActionsSchemaFormDialog<TData> = Omit<
  TanstackTableActionsDialog,
  "cancelText" | "onCancel" | "confirmationText" | "onConfirm"
> & {
  className?: { autoform: string; submit: string };
  onSubmit: (values: TData | undefined) => void;
  type: "schemaform-dialog";
} & Omit<SchemaFormProps<TData>, "onSubmit">;
export type TanstackTableActionsCustomDialog = TanstackTableActionsDialog & {
  content: JSX.Element | ((closeDialog?: () => void) => JSX.Element);
  type: "custom-dialog";
  dialogClassNames?: {
    content?: string;
    header?: string;
    title?: string;
    footer?: string;
  };
};

export type TanstackTableTableActionsType<TData> = {
  actionLocation: "table";
  cta: string;
  icon?: ComponentType<{ className?: string }>;
  condition?: (data: TData[]) => boolean;
} & (
  | TanstackTableActionsSimple
  | TanstackTableActionsCustomDialog
  | TanstackTableCreateRowAction
  | TanstackTableActionsSchemaFormDialog<TData>
);

export type TanstackTableSelectedRowActionType<TData> = {
  actionLocation: "table";
  cta: string;
  icon?: ComponentType<{ className?: string }>;
  onClick: (selectedIds: string[], selectedRows: TData[]) => void;
};

export type TanstackTableLanguageDataTypeWithConstantKey = {
  constantKey: string;
  languageData: Record<string, string>;
};
export type TanstackTableLanguageDataType =
  | Record<string, string>
  | TanstackTableLanguageDataTypeWithConstantKey;

export type TanstackTableCreateColumnsByRowId<T> = {
  badges?: Partial<Record<keyof T, TanstackTableColumnBadge>>;
  classNames?: Partial<Record<keyof T, TanstackTableColumnClassNames[]>>;
  config?: TanstackTableConfig;
  custom?: Partial<Record<keyof T, TanstackTableColumCell<T>>>;
  excludeColumns?: Partial<keyof T>[];
  expandRowTrigger?: keyof T;
  faceted?: Partial<
    Record<keyof T, { options: TanstackTableFacetedFilterType[] }>
  >;
  icons?: Partial<Record<keyof T, TanstackTableColumnIcon>>;
  languageData?: TanstackTableLanguageDataType;
  links?: Partial<Record<keyof T, TanstackTableColumnLink>>;
  rows: Record<
    keyof T,
    {
      format?: string;
      type: string;
    }
  >;
  selectableRows?: boolean;
  onSelectedRowChange?: (selectedRows: T[]) => void;
  disabledRowIds?: string[];
  localization: { locale: string; timeZone: string; lang: string };
};

export type TanstacktableEditableColumnsByRowId<T> = {
  excludeColumns?: Partial<keyof T>[];
  editableColumns?: Partial<keyof T>[];
  locale?: string;
  languageData?: TanstackTableLanguageDataType;
  rows: Record<
    string,
    {
      enum?: Array<{
        label: string;
        value: string;
      }>;
      format?: string;
      type: string;
    }
  >;
};

export type TanstackTableCreationProps<T> = Omit<
  TanstackTablePropsType<T, string>,
  "columns" | "data" | "rowCount" | "editable" | "onTableDataChange"
>;
