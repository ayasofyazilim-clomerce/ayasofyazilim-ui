"use no memo";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import type { ButtonVariant } from "@ayasofyazilim-clomerce/ui/components/button";
import { GenericObjectType } from "@rjsf/utils";
import type { ColumnDef } from "@tanstack/react-table";
import { MoreHorizontal, Pencil, Save, X } from "lucide-react";
import { useMemo, useRef, useState, type RefObject } from "react";
import { Button } from "../../../components/button";
import { Checkbox } from "../../../components/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../../../components/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../../../components/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "../../../components/tooltip";
import type {
  CellProps,
  ColumnConfig,
  DialogRowAction,
  ExpandableColumnMeta,
  JSONSchema,
  MasterDataGridConfig,
  MasterDataGridResources,
} from "../types";
import {
  generateColumnsFromSchema,
  mergeColumns,
} from "../utils/column-generator";
import { getTranslations } from "../utils/translation-utils";
import type { UseEditingReturn } from "./use-editing";
import {
  activeSubRows,
  selectablePageTreeRows,
  withRowsSelected,
} from "../utils/tree-rows";

// Maps a ButtonVariant to the DropdownMenuItem's supported variant + extra className.
/**
 * Puts the columns listed in `order` first, in that order, followed by the
 * rest in their original order. Ids that match no column are skipped.
 */
function orderColumns<TData>(
  columns: ColumnDef<TData>[],
  order: ReadonlyArray<PropertyKey>
): ColumnDef<TData>[] {
  const remaining = new Map(columns.map((col) => [col.id, col]));
  const ordered: ColumnDef<TData>[] = [];
  for (const id of order) {
    const col = remaining.get(String(id));
    if (col) {
      ordered.push(col);
      remaining.delete(String(id));
    }
  }
  return [...ordered, ...remaining.values()];
}

function getDropdownItemProps(variant: ButtonVariant | undefined): {
  variant?: "default" | "destructive";
  extraClassName?: string;
} {
  switch (variant) {
    case "destructive":
    case "destructive-outline":
      // DropdownMenuItem's built-in destructive variant handles text color;
      // force the icon color too since the base class uses muted-foreground for svgs.
      return {
        variant: "destructive",
        extraClassName: "[&_svg]:!text-destructive",
      };
    case "constructive":
    case "constructive-outline":
      return {
        extraClassName:
          "text-success focus:text-success focus:bg-success/10 [&_svg]:!text-success",
      };
    default:
      return {};
  }
}

// Used in dropdown mode - avoids nesting a Button inside a DropdownMenuItem
function DropdownDialogMenuItem<TData>({
  action,
  row,
  disabled,
}: {
  action: DialogRowAction<TData>;
  row: TData;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [preventClose, setPreventClose] = useState(
    action.preventClose ?? false
  );

  const label =
    typeof action.label === "function" ? action.label(row) : action.label;
  const title =
    typeof action.title === "function" ? action.title(row) : action.title;
  const description =
    typeof action.description === "function"
      ? action.description(row)
      : action.description;
  const Icon = action.icon;

  const close = () => {
    setPreventClose(action.preventClose ?? false);
    setOpen(false);
  };

  const { variant: dmVariant, extraClassName } = getDropdownItemProps(
    action.variant
  );

  return (
    <>
      <DropdownMenuItem
        variant={dmVariant}
        disabled={disabled}
        className={cn(extraClassName, action.className)}
        onSelect={(e) => {
          e.preventDefault();
          setOpen(true);
        }}
      >
        {Icon && <Icon className="size-3.5" />}
        {label}
      </DropdownMenuItem>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!next && preventClose) return;
          setOpen(next);
        }}
      >
        <DialogContent
          className={cn("flex flex-col", action.contentClassName)}
          showCloseButton={action.showCloseButton}
          onPointerDownOutside={(e) => {
            if (preventClose) e.preventDefault();
          }}
          onEscapeKeyDown={(e) => {
            if (preventClose) e.preventDefault();
          }}
        >
          {(title || description) && (
            <DialogHeader>
              {title && <DialogTitle>{title}</DialogTitle>}
              {description && (
                <DialogDescription>{description}</DialogDescription>
              )}
            </DialogHeader>
          )}
          {action.children({ row, preventClose, setPreventClose, close })}
        </DialogContent>
      </Dialog>
    </>
  );
}

// Used in inline/responsive mode - icon-only button with tooltip that opens a dialog
function InlineDialogActionItem<TData>({
  action,
  row,
  disabled,
}: {
  action: DialogRowAction<TData>;
  row: TData;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [preventClose, setPreventClose] = useState(
    action.preventClose ?? false
  );

  const label =
    typeof action.label === "function" ? action.label(row) : action.label;
  const title =
    typeof action.title === "function" ? action.title(row) : action.title;
  const description =
    typeof action.description === "function"
      ? action.description(row)
      : action.description;
  const Icon = action.icon;

  const close = () => {
    setPreventClose(action.preventClose ?? false);
    setOpen(false);
  };

  return (
    <>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant={action.variant ?? "ghost"}
            size="icon-xs"
            disabled={disabled}
            aria-label={Icon ? label : undefined}
            className={cn("shrink-0", action.className)}
            onClick={() => setOpen(true)}
          >
            {Icon ? (
              <Icon className="size-3.5" />
            ) : (
              <span className="text-xs">{label}</span>
            )}
          </Button>
        </TooltipTrigger>
        <TooltipContent>{label}</TooltipContent>
      </Tooltip>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!next && preventClose) return;
          setOpen(next);
        }}
      >
        <DialogContent
          className={cn("flex flex-col", action.contentClassName)}
          showCloseButton={action.showCloseButton}
          onPointerDownOutside={(e) => {
            if (preventClose) e.preventDefault();
          }}
          onEscapeKeyDown={(e) => {
            if (preventClose) e.preventDefault();
          }}
        >
          {(title || description) && (
            <DialogHeader>
              {title && <DialogTitle>{title}</DialogTitle>}
              {description && (
                <DialogDescription>{description}</DialogDescription>
              )}
            </DialogHeader>
          )}
          {action.children({ row, preventClose, setPreventClose, close })}
        </DialogContent>
      </Dialog>
    </>
  );
}

/**
 * A row's Edit, or its Save and Cancel. Save is disabled while it runs; the
 * row keeps its changes when the save is refused (see CellEditConfig.onRowSave).
 */
function EditActions({
  isEditing,
  isSaving,
  canSave = true,
  onStart,
  onSave,
  onCancel,
  t,
}: {
  isEditing: boolean;
  isSaving: boolean;
  /** False for a row with changes that the app has since made read-only: it can only cancel. */
  canSave?: boolean;
  onStart: () => void;
  onSave: () => Promise<boolean>;
  onCancel: () => void;
  t?: MasterDataGridResources;
}) {
  const [clickedSave, setClickedSave] = useState(false);
  const saving = clickedSave || isSaving;
  const save = async () => {
    setClickedSave(true);
    try {
      await onSave();
    } finally {
      setClickedSave(false);
    }
  };
  return (
    <div className="flex gap-1 px-2">
      {isEditing ? (
        <>
          {canSave && (
            <Button
              variant="ghost"
              size="sm"
              onClick={save}
              disabled={saving}
              className="h-7 px-2"
              aria-label={getTranslations("column.save", t)}
            >
              <Save className="size-3.5" />
              {getTranslations("column.save", t)}
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            onClick={onCancel}
            disabled={saving}
            className="h-7 px-2"
            aria-label={getTranslations("column.cancel", t)}
          >
            <X className="size-3.5" />
            {getTranslations("column.cancel", t)}
          </Button>
        </>
      ) : (
        <Button
          variant="ghost"
          size="sm"
          onClick={onStart}
          className="h-7 px-2"
          aria-label={getTranslations("column.edit", t)}
        >
          <Pencil className="size-3.5" />
          {getTranslations("column.edit", t)}
        </Button>
      )}
    </div>
  );
}

export interface UseColumnsProps<TData> {
  config: MasterDataGridConfig<TData>;
  configRef: RefObject<MasterDataGridConfig<TData>>;
  schema?: JSONSchema | GenericObjectType;
  customColumns?: ColumnConfig<TData>[];
  enableColumnVisibility: boolean;
  editingRowsRef: RefObject<Record<string, Record<string, unknown>>>;
  isRowSaving: UseEditingReturn<TData>["isRowSaving"];
  updateCellValue: UseEditingReturn<TData>["updateCellValue"];
  getRowId?: (row: TData, index: number) => string;
  t?: MasterDataGridResources;
  startEditingRow: (rowId: string, row: TData) => void;
  cancelEditingRow: (rowId: string, row: TData) => void;
  saveEditingRow: (rowId: string, row: TData) => Promise<boolean>;
}

export function useColumns<TData>({
  config,
  configRef,
  schema,
  customColumns,
  enableColumnVisibility,
  editingRowsRef,
  isRowSaving,
  updateCellValue,
  getRowId,
  t,
  startEditingRow,
  cancelEditingRow,
  saveEditingRow,
}: UseColumnsProps<TData>): ColumnDef<TData>[] {
  const { localization, cellClassName, dateOptions, customRenderers } = config;
  const errorDisplayMode = config.editing?.errorDisplayMode;
  // With tree rows, editing is keyed by row id (row.index repeats per parent)
  // and a row rowSelectable rejects gets no checkbox at all.
  const treeRows = activeSubRows(config) !== undefined;
  const rowLabel = config.selection?.rowLabel;
  // Only these editing fields change what the columns are. The callbacks are
  // read from configRef when a cell renders, and getRowId through a ref, so an
  // app that writes them inline doesn't rebuild the columns, which would
  // remount every cell under the keyboard's focus.
  const editingEnabled = Boolean(config.editing?.enabled);
  const editMode = editingEnabled ? config.editing?.mode : undefined;
  const booleanEditor = config.editing?.booleanEditor;
  // Assigned while rendering, like configRef: the cells read it as they render.
  const getRowIdRef = useRef(getRowId);
  getRowIdRef.current = getRowId;
  return useMemo<ColumnDef<TData>[]>(() => {
    const rowIdOf = (row: TData, index: number) =>
      getRowIdRef.current?.(row, index) ?? String(index);
    const editingContext = editingEnabled
      ? {
          get editingRows() {
            return editingRowsRef.current;
          },
          onCellUpdate: updateCellValue,
          getRowId: rowIdOf,
          ...(treeRows && { treeRows }),
          mode: editMode,
          get isRowEditable() {
            return configRef.current.editing?.isRowEditable;
          },
          get isColumnEditable() {
            return configRef.current.editing?.isColumnEditable;
          },
          isRowSaving,
          booleanEditor,
          get cellLabel() {
            return configRef.current.editing?.cellLabel;
          },
        }
      : undefined;

    const generatedColumns = schema
      ? generateColumnsFromSchema<TData>(
          schema,
          localization,
          t,
          editingContext,
          cellClassName,
          dateOptions,
          customRenderers,
          errorDisplayMode,
          enableColumnVisibility,
          config.expansion?.expanderColumns,
          config.schemaColumns
        )
      : [];

    // Auto-generate groupBy columns that were excluded by schemaColumns.
    // These are non-toggleable hidden columns required for grouping to work.
    const groupByKeys =
      (config.grouping?.groupBy as string[] | undefined) || [];
    const missingGroupByKeys = groupByKeys.filter(
      (key) => !generatedColumns.find((col) => col.id === key)
    );
    const groupByColumns =
      schema && missingGroupByKeys.length > 0
        ? generateColumnsFromSchema<TData>(
            schema,
            localization,
            t,
            editingContext,
            undefined,
            undefined,
            undefined,
            undefined,
            false,
            undefined,
            {
              mode: "include",
              columns: missingGroupByKeys as (keyof TData & string)[],
            }
          ).map((col) => ({
            ...col,
            enableHiding: false,
            enableColumnFilter: false,
          }))
        : [];

    // The same context: its rules are getters, read when a cell renders.
    const mergeContext = editingContext;

    const merged = mergeColumns<TData>(
      [...generatedColumns, ...groupByColumns],
      customColumns,
      mergeContext,
      enableColumnVisibility,
      t
    );

    const mergedWithExpansion = merged.map((col) => {
      const shouldExpandOnClick =
        (col.meta as ExpandableColumnMeta)?.isExpanderColumn ||
        customColumns?.find((c) => c.id === col.id)?.isExpanderColumn;

      if (!shouldExpandOnClick || !configRef.current.expansion?.enabled) {
        return col;
      }

      const originalCell = col.cell;
      return {
        ...col,
        cell: (props: CellProps<TData>) => {
          const content =
            typeof originalCell === "function"
              ? originalCell(props)
              : originalCell;

          return (
            <div
              onClick={(e) => {
                e.stopPropagation();
                props.row.toggleExpanded();
              }}
              className="cursor-pointer hover:bg-muted/50 h-full flex items-center px-2 expander"
            >
              {content}
            </div>
          );
        },
      };
    });

    // The select column stays first and the row-action columns stay last,
    // whatever columnOrder or columnVisibility say; those reorder only the
    // data columns between them.
    const leadingColumns: ColumnDef<TData>[] = [];
    const trailingColumns: ColumnDef<TData>[] = [];

    if (config.selection?.enabled) {
      leadingColumns.push({
        id: "select",
        header: ({ table }) => {
          if (treeRows) {
            // One row set (the page's selectable rows at every depth) drives
            // checked, disabled and the toggle; see selectablePageTreeRows.
            const rows = selectablePageTreeRows(table);
            const selectedCount = rows.filter((row) =>
              row.getIsSelected()
            ).length;
            return (
              <Checkbox
                checked={
                  rows.length > 0 && selectedCount === rows.length
                    ? true
                    : selectedCount > 0
                      ? "indeterminate"
                      : false
                }
                disabled={rows.length === 0}
                onCheckedChange={(value) =>
                  table.setRowSelection((selection) =>
                    withRowsSelected(
                      selection,
                      selectablePageTreeRows(table),
                      !!value
                    )
                  )
                }
                aria-label={getTranslations("column.selectAll", t)}
              />
            );
          }
          return (
            <Checkbox
              checked={
                table.getIsAllPageRowsSelected()
                  ? true
                  : table.getIsSomePageRowsSelected()
                    ? "indeterminate"
                    : false
              }
              // Without this the select-all box stays lit while every row
              // underneath it is unselectable, so pressing it does nothing.
              disabled={
                !table.getRowModel().rows.some((row) => row.getCanSelect())
              }
              onCheckedChange={(value) =>
                table.toggleAllPageRowsSelected(!!value)
              }
              aria-label={getTranslations("column.selectAll", t)}
            />
          );
        },
        cell: ({ row }) =>
          treeRows && !row.getCanSelect() ? null : (
            <Checkbox
              checked={row.getIsSelected()}
              disabled={!row.getCanSelect()}
              onCheckedChange={(value) => row.toggleSelected(!!value)}
              aria-label={
                rowLabel?.(row.original) ??
                getTranslations("column.selectRow", t)
              }
            />
          ),
        enableSorting: false,
        enableHiding: false,
      });
    }

    if (config.rowActions && config.rowActions.length > 0) {
      const displayMode = config.rowActionsDisplay ?? "dropdown";
      const isInline = displayMode === "inline";
      const isResponsive = displayMode === "responsive";
      trailingColumns.push({
        id: "actions",
        header: getTranslations("column.actions", t),
        size: isInline || isResponsive ? 120 : 40,
        minSize: isInline || isResponsive ? 80 : 40,
        maxSize: isInline || isResponsive ? undefined : 40,
        cell: ({ row }) => {
          const rowActions = config.rowActions?.filter((action) => {
            if (typeof action.hidden === "function") {
              return !action.hidden(row.original);
            }
            return !action.hidden;
          });

          if (!rowActions || rowActions.length === 0) return null;

          // Shared renderer helpers (used by inline and responsive modes)
          const renderInlineButtons = () =>
            rowActions.map((action) => {
              const disabled =
                typeof action.disabled === "function"
                  ? action.disabled(row.original)
                  : action.disabled;
              const Icon = action.icon;

              if ("type" in action && action.type === "dialog") {
                return (
                  <InlineDialogActionItem
                    key={action.id}
                    action={action}
                    row={row.original}
                    disabled={disabled}
                  />
                );
              }
              if ("render" in action && action.render) {
                return <div key={action.id}>{action.render(row.original)}</div>;
              }
              if ("label" in action && "onClick" in action) {
                const label =
                  typeof action.label === "function"
                    ? action.label(row.original)
                    : action.label;
                return (
                  <Tooltip key={action.id}>
                    <TooltipTrigger asChild>
                      <Button
                        variant={action.variant ?? "ghost"}
                        size="icon-xs"
                        disabled={disabled}
                        aria-label={Icon ? label : undefined}
                        className={cn("shrink", action.className)}
                        onClick={(e) => action.onClick?.(row.original, e)}
                      >
                        {Icon ? (
                          <Icon className="size-3.5" />
                        ) : (
                          <span className="text-xs">{label}</span>
                        )}
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>{label}</TooltipContent>
                  </Tooltip>
                );
              }
              return null;
            });

          const renderDropdown = () => (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  className="w-full h-full rounded-none"
                  aria-label={getTranslations("column.openMenu", t)}
                >
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {rowActions.map((action) => {
                  const disabled =
                    typeof action.disabled === "function"
                      ? action.disabled(row.original)
                      : action.disabled;

                  if ("type" in action && action.type === "dialog") {
                    return (
                      <DropdownDialogMenuItem
                        key={action.id}
                        action={action}
                        row={row.original}
                        disabled={disabled}
                      />
                    );
                  }
                  if ("render" in action && action.render) {
                    return (
                      <DropdownMenuItem
                        key={action.id}
                        disabled={disabled}
                        className={cn("w-full", action.className)}
                        onSelect={(e) => e.preventDefault()}
                        asChild
                      >
                        {action.render(row.original)}
                      </DropdownMenuItem>
                    );
                  }
                  if ("label" in action && "onClick" in action) {
                    const { variant: dmVariant2, extraClassName: extraCn2 } =
                      getDropdownItemProps(action.variant);
                    return (
                      <DropdownMenuItem
                        key={action.id}
                        variant={dmVariant2}
                        onClick={(e) => action.onClick?.(row.original, e)}
                        disabled={disabled}
                        className={cn(extraCn2, action.className)}
                      >
                        {action.icon && <action.icon className="size-3.5" />}
                        {typeof action.label === "function"
                          ? action.label(row.original)
                          : action.label}
                      </DropdownMenuItem>
                    );
                  }
                  return null;
                })}
              </DropdownMenuContent>
            </DropdownMenu>
          );

          // ── Responsive mode ───────────────────────────────────────────────
          if (isResponsive) {
            return (
              <>
                <div className="md:hidden">{renderDropdown()}</div>
                <div className="hidden md:flex items-center gap-1 px-2">
                  {renderInlineButtons()}
                </div>
              </>
            );
          }

          // ── Inline mode ──────────────────────────────────────────────────
          if (isInline) {
            return (
              <div className="flex items-center gap-1 px-2">
                {renderInlineButtons()}
              </div>
            );
          }

          // ── Dropdown mode (default) ───────────────────────────────────────
          return renderDropdown();
        },
        enableSorting: false,
        enableHiding: false,
      });
    }

    if (editMode === "row" || editMode === "cell") {
      trailingColumns.push({
        id: "edit-actions",
        header: getTranslations("column.edit", t),
        cell: ({ row }) => {
          const rowId = treeRows ? row.id : rowIdOf(row.original, row.index);
          const isEditing = !!editingRowsRef.current[rowId];
          const rowEditable = configRef.current.editing?.isRowEditable;
          const isRowEditable = !rowEditable || rowEditable(row.original);

          // A clean row the app doesn't let edit has nothing here; one with
          // changes keeps Cancel, so its changes can always be dropped.
          if (!isRowEditable && !isEditing) return null;
          // In cell mode a clean row has nothing to save or cancel.
          if (editMode === "cell" && !isEditing) return null;

          return (
            <EditActions
              isEditing={isEditing}
              isSaving={isRowSaving(rowId)}
              canSave={isRowEditable}
              onStart={() => startEditingRow(rowId, row.original)}
              onSave={() => saveEditingRow(rowId, row.original)}
              onCancel={() => cancelEditingRow(rowId, row.original)}
              t={t}
            />
          );
        },
        enableSorting: false,
        enableHiding: false,
      });
    }

    // columnOrder wins; without it, a "show" list orders the columns it names.
    let order: ReadonlyArray<PropertyKey> | undefined;
    if (config.columnOrder && config.columnOrder.length > 0) {
      order = config.columnOrder;
    } else if (
      !config.columnOrder &&
      config.columnVisibility?.mode === "show" &&
      config.columnVisibility.columns.length > 0
    ) {
      order = config.columnVisibility.columns;
    }
    const dataColumns = order
      ? orderColumns(mergedWithExpansion, order)
      : mergedWithExpansion;

    return [...leadingColumns, ...dataColumns, ...trailingColumns];
  }, [
    schema,
    customColumns,
    enableColumnVisibility,
    // Fields of `config` read while building (directly or inside cell/header
    // closures). `config` itself is a fresh object every render, so depending
    // on it would rebuild the columns every time.
    editingEnabled,
    editMode,
    booleanEditor,
    config.expansion,
    config.grouping?.groupBy,
    config.selection?.enabled,
    rowLabel,
    config.rowActions,
    config.rowActionsDisplay,
    config.columnOrder,
    config.columnVisibility,
    config.schemaColumns,
    treeRows,
    // Passed to generateColumnsFromSchema by value (not via a ref),
    // so they are captured at build time and must invalidate the columns.
    localization,
    cellClassName,
    dateOptions,
    customRenderers,
    errorDisplayMode,
    configRef,
    editingRowsRef,
    isRowSaving,
    updateCellValue,
    t,
    startEditingRow,
    cancelEditingRow,
    saveEditingRow,
  ]);
}
