"use no memo";
import type { Column, ColumnDef, Row, Header } from "@tanstack/react-table";
import { HeaderCell, CellRenderer } from "../components/table";
import type {
  ColumnConfig,
  CustomRenderers,
  GeneratedColumn,
  JSONSchema,
  JSONSchemaProperty,
  Localization,
  MasterDataGridResources,
  SchemaColumns,
} from "../types";
import {
  renderContent,
  sourceKey,
} from "../components/table/column-content.internal";
import { getFilterOperators, masterFilter } from "./filter-fns";
import { getColumnName } from "./translation-utils";
import { GenericObjectType } from "@rjsf/utils";
import type { CellUpdateOptions, RowEditors } from "../hooks/use-editing";

/** What the generated cells read of the grid's editing (see CellEditConfig). */
export interface EditingContext<TData> {
  readonly editingRows: Record<string, Record<string, unknown>>;
  onCellUpdate: (
    rowId: string,
    columnId: string,
    value: unknown,
    options?: CellUpdateOptions
  ) => void;
  getRowId: (row: TData, index: number) => string;
  /** Set with tree rows: editing is keyed by row id, not row.index. */
  treeRows?: boolean;
  mode?: "cell" | "row";
  isRowEditable?: (row: TData) => boolean;
  isColumnEditable?: (columnId: string, row: TData) => boolean;
  /** Whether the row's save is running: its editors are shown, but disabled. */
  isRowSaving?: (rowId: string) => boolean;
  rowEditors?: RowEditors;
  booleanEditor?: "switch" | "checkbox";
  cellLabel?: (columnLabel: string, row: TData) => string;
}

/** The editing a merged custom column reads: everything but the cell update. */
export type MergeEditingContext<TData> = Omit<
  EditingContext<TData>,
  "onCellUpdate"
>;

export function editingRowIdOf<TData>(
  context: MergeEditingContext<TData>,
  row: Row<TData>
): string {
  return context.treeRows
    ? row.id
    : context.getRowId(row.original, row.index) || String(row.index);
}

/**
 * Whether a cell shows its editor. In cell mode that depends only on the row
 * and column rules, never on the row's changes, so the first change doesn't
 * remount the cell. In row mode the row must be open. Both read the row as
 * loaded.
 */
export function canEditCell<TData>(
  context: MergeEditingContext<TData>,
  columnId: string,
  row: Row<TData>,
  rowId: string
): boolean {
  if (context.mode === "cell") {
    if (context.isRowEditable && !context.isRowEditable(row.original)) {
      return false;
    }
  } else if (context.editingRows[rowId] === undefined) {
    return false;
  }
  return (
    !context.isColumnEditable ||
    context.isColumnEditable(columnId, row.original)
  );
}

export function generateColumnsFromSchema<TData = unknown>(
  schema: JSONSchema | GenericObjectType,
  localization: Localization,
  t?: MasterDataGridResources,
  editingContext?: EditingContext<TData>,
  cellClassName?: string | ((cell: { row: TData; columnId: string }) => string),
  dateOptions?: Intl.DateTimeFormatOptions,
  customRenderers?: CustomRenderers<TData>,
  errorDisplayMode?: "tooltip" | "inline" | "both",
  enableColumnVisibility?: boolean,
  expanderColumns?: Array<keyof TData> | Array<string>,
  schemaColumns?: SchemaColumns<TData>
): GeneratedColumn<TData>[] {
  if (!schema.properties) return [];

  const columns: GeneratedColumn<TData>[] = [];

  Object.entries(schema.properties).forEach(([key, property]) => {
    // Handle schema column filtering
    if (schemaColumns) {
      const isInList = schemaColumns.columns.includes(
        key as keyof TData & string
      );
      const shouldSkip =
        (schemaColumns.mode === "include" && !isInList) ||
        (schemaColumns.mode === "exclude" && isInList);

      if (shouldSkip) {
        return;
      }
    }

    const column = createColumnFromProperty<TData>(
      key,
      property as JSONSchemaProperty,
      localization,
      t,
      editingContext,
      cellClassName,
      dateOptions,
      customRenderers,
      errorDisplayMode,
      enableColumnVisibility,
      expanderColumns
    );
    if (column) {
      columns.push(column);
    }
  });

  if (schemaColumns?.mode === "include" && schemaColumns.sort) {
    const sortOrder = schemaColumns.columns;
    columns.sort((a, b) => {
      const aIndex = sortOrder.indexOf(a.id as keyof TData & string);
      const bIndex = sortOrder.indexOf(b.id as keyof TData & string);
      const aPos = aIndex === -1 ? Infinity : aIndex;
      const bPos = bIndex === -1 ? Infinity : bIndex;
      return aPos - bPos;
    });
  }

  return columns;
}

function createColumnFromProperty<TData = unknown>(
  key: string,
  property: JSONSchemaProperty,
  localization: Localization,
  t?: MasterDataGridResources,
  editingContext?: EditingContext<TData>,
  cellClassName?: string | ((cell: { row: TData; columnId: string }) => string),
  dateOptions?: Intl.DateTimeFormatOptions,
  customRenderers?: CustomRenderers<TData>,
  errorDisplayMode?: "tooltip" | "inline" | "both",
  enableColumnVisibility?: boolean,
  expanderColumns?: Array<keyof TData> | Array<string>
): GeneratedColumn<TData> | null {
  // if (property.type === "object") {
  //   return null;
  // }

  const filterOperators = getFilterOperators(property.type, property.format);

  return {
    id: key,
    accessorKey: key,
    header: ({
      column,
      header,
    }: {
      column: Column<TData>;
      header: Header<TData, unknown>;
    }) => (
      <HeaderCell<TData>
        column={column}
        header={header}
        label={getColumnName(key, t, property.title)}
        t={t}
      />
    ),
    cell: ({
      getValue,
      row,
      column,
    }: {
      getValue: () => unknown;
      row: Row<TData>;
      column: Column<TData>;
    }) => {
      const rowId = editingContext
        ? editingRowIdOf(editingContext, row)
        : String(row.index);
      const isEditing = editingContext?.editingRows[rowId] !== undefined;
      const editable = editingContext
        ? canEditCell(editingContext, key, row, rowId)
        : false;
      const editedValue = editingContext?.editingRows[rowId]?.[key];
      const displayValue =
        isEditing && editedValue !== undefined ? editedValue : getValue();

      const className =
        typeof cellClassName === "function"
          ? cellClassName({ row: row.original, columnId: key })
          : cellClassName;
      const ariaLabel = editingContext?.cellLabel?.(
        getColumnName(key, t, property.title ?? key),
        row.original
      );

      return (
        <CellRenderer
          key={sourceKey(customRenderers?.[key as keyof TData & string])}
          value={displayValue}
          row={row}
          column={column}
          columnId={key}
          schemaProperty={property}
          t={t}
          editable={editable}
          disabled={editable && !!editingContext?.isRowSaving?.(rowId)}
          isEditing={isEditing}
          editing={
            editable && editingContext?.rowEditors
              ? { row: editingContext.rowEditors, rowId, loaded: getValue() }
              : undefined
          }
          onUpdate={
            editable
              ? (value: unknown) =>
                  editingContext?.onCellUpdate(rowId, key, value, {
                    original: getValue(),
                  })
              : undefined
          }
          className={className}
          dateOptions={dateOptions}
          localization={localization}
          fieldName={key as keyof TData & string}
          customRenderers={customRenderers}
          errorDisplayMode={errorDisplayMode}
          booleanEditor={editingContext?.booleanEditor}
          ariaLabel={ariaLabel}
        />
      );
    },
    enableSorting: !property.readOnly,
    enableFiltering: !property.readOnly,
    enableHiding: enableColumnVisibility ?? true,
    filterFn: masterFilter,
    meta: {
      schemaProperty: property,
      filterOperators,
      isExpanderColumn:
        expanderColumns?.includes(key as keyof TData & string) ?? false,
    },
  } as GeneratedColumn<TData>;
}

export function mergeColumns<TData = unknown>(
  schemaColumns: GeneratedColumn<TData>[],
  customColumns?: ColumnConfig<TData>[],
  editingContext?: MergeEditingContext<TData>,
  enableColumnVisibility?: boolean,
  t?: MasterDataGridResources
): ColumnDef<TData>[] {
  if (!customColumns || customColumns.length === 0) {
    return schemaColumns;
  }

  const merged: ColumnDef<TData>[] = [];
  const customColumnMap = new Map(customColumns.map((c) => [c.id, c]));

  schemaColumns.forEach((schemaCol) => {
    if (!schemaCol.id) return;

    const custom = customColumnMap.get(schemaCol.id);

    if (custom) {
      const customCell = custom.cell;
      const schemaCell = schemaCol.cell;

      let finalCell = customCell || schemaCell;

      if (
        customCell &&
        schemaCell &&
        typeof schemaCell === "function" &&
        editingContext
      ) {
        finalCell = (props) => {
          const rowId = editingRowIdOf(editingContext, props.row);
          // The schema cell edits; the custom cell shows. In cell mode an
          // editable cell keeps the schema cell before and after a change.
          if (
            canEditCell(editingContext, String(schemaCol.id), props.row, rowId)
          ) {
            return renderContent(schemaCell, props);
          }

          return renderContent(customCell, props);
        };
      }

      let finalHeader = custom.header || schemaCol.header;

      if (
        custom.header &&
        custom.extendHeader !== false &&
        typeof custom.header === "string"
      ) {
        finalHeader = ({
          column,
          header,
        }: {
          column: Column<TData>;
          header: Header<TData, unknown>;
        }) => (
          <HeaderCell<TData>
            column={column}
            header={header}
            label={custom.header as string}
            t={t}
          />
        );
      } else if (custom.header && custom.extendHeader === false) {
        finalHeader = custom.header;
      }

      merged.push({
        ...schemaCol,
        ...custom,
        // TanStack reads size/minSize/maxSize; the config names them
        // width/minWidth/maxWidth, as in the custom-only branch below. Set
        // only the ones given: an explicit undefined would replace TanStack's
        // default minSize and maxSize.
        ...(custom.width !== undefined && { size: custom.width }),
        ...(custom.minWidth !== undefined && { minSize: custom.minWidth }),
        ...(custom.maxWidth !== undefined && { maxSize: custom.maxWidth }),
        header: finalHeader,
        cell: finalCell,
        enableHiding: custom.enableHiding ?? enableColumnVisibility ?? true,
        meta: {
          ...schemaCol.meta,
          ...custom.meta,
        },
      } as ColumnDef<TData>);
      if (schemaCol.id) customColumnMap.delete(schemaCol.id);
    } else {
      merged.push(schemaCol);
    }
  });

  customColumnMap.forEach((custom) => {
    let header:
      | string
      | ((info: {
          column: Column<TData>;
          header: Header<TData, unknown>;
        }) => React.ReactNode);

    if (custom.extendHeader !== false) {
      header = ({
        column,
        header: headerObj,
      }: {
        column: Column<TData>;
        header: Header<TData, unknown>;
      }) => {
        const label =
          typeof custom.header === "string" ? custom.header : custom.id;

        return (
          <HeaderCell<TData>
            column={column}
            header={headerObj}
            label={label}
            t={t}
          />
        );
      };
    } else if (typeof custom.header === "function") {
      header = custom.header;
    } else {
      header = custom.header || custom.id;
    }

    merged.push({
      id: custom.id,
      accessorKey: custom.accessorKey,
      accessorFn: custom.accessorFn,
      header,
      cell: custom.cell,
      enableSorting: custom.enableSorting ?? true,
      enableFiltering: custom.enableFiltering ?? true,
      enableGrouping: custom.enableGrouping ?? false,
      enablePinning: custom.enablePinning ?? true,
      enableResizing: custom.enableResizing ?? true,
      enableHiding: custom.enableHiding ?? enableColumnVisibility ?? true,
      size: custom.width,
      minSize: custom.minWidth,
      maxSize: custom.maxWidth,
      footer: custom.footer,
      filterFn: masterFilter,
      meta: custom.meta,
    } as ColumnDef<TData>);
  });

  return merged;
}
