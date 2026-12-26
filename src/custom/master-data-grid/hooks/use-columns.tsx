"use no memo";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import type { ButtonVariant } from "@ayasofyazilim-clomerce/ui/components/button";
import { GenericObjectType } from "@rjsf/utils";
import { flexRender, type ColumnDef } from "@tanstack/react-table";
import { MoreHorizontal, Pencil, Save, X } from "lucide-react";
import { useComposedRefs } from "radix-ui/internal";
import {
  cloneElement,
  Fragment,
  isValidElement,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";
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
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioItem,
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
  renderContent,
  sourceKey,
} from "../components/table/column-content.internal";
import { SelectRowsCheckbox } from "../components/table/select-rows-checkbox";
import { selectablePageRows } from "../utils/row-selection";
import { activeSubRows } from "../utils/tree-rows";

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

/** On the element `render` returns, to see whether it reached the page. */
const ITEM_MARKER = { "data-row-action-item": "" };
const MENU_ITEM = "[role^=menuitem]";
const ITEM_CONTROL = "button, a[href], [role=button]";

/**
 * A dialog inside the menu item sends its events here through React. Radix
 * skips its own handler for a prevented one; it would focus the item instead.
 */
function ignoreFromOutside(event: React.PointerEvent) {
  if (!event.currentTarget.contains(event.target as Node)) {
    event.preventDefault();
  }
}

/** A class instance or an imperative handle in the ref is not an element. */
function elementOf(item: unknown) {
  return item instanceof HTMLElement ? item : null;
}

/** Menu items already. Two on one element would hold the arrow keys there. */
const MENU_ITEMS: unknown[] = [
  DropdownMenuItem,
  DropdownMenuCheckboxItem,
  DropdownMenuRadioItem,
];

type RenderedItemMode = "child" | "wrapped" | "bare";

/**
 * The menu item of a `render` action. An element that takes the item's props
 * and ref is the item itself ("child"). Radix cannot focus anything else, so
 * that gets an item around it ("wrapped"). What brings its own menu items, a
 * group of them included, gets a plain element around it that is no stop
 * ("bare"): it carries `disabled`, which cannot be set on items found inside.
 */
function RenderedMenuItem<TData>({
  render,
  row,
  disabled,
  className,
}: {
  render: (row: TData) => React.ReactNode;
  row: TData;
  disabled?: boolean;
  className?: string;
}) {
  // Called here, so the hooks it may use are this item's own.
  const children = render(row);
  const itemRef = useRef<HTMLDivElement>(null);
  const shownRef = useRef<HTMLElement | null>(null);
  const bareRef = useRef<HTMLDivElement>(null);
  const bareHadItemsRef = useRef(false);
  const menuRef = useRef<HTMLElement | null>(null);
  const element =
    isValidElement(children) && children.type !== Fragment ? children : null;
  const type = element?.type ?? null;
  const own =
    element && MENU_ITEMS.includes(type)
      ? (element as React.ReactElement<
          React.ComponentProps<typeof DropdownMenuItem>
        >)
      : null;
  const ownRef = useComposedRefs(itemRef, own?.props.ref);
  // What the page showed about this element type; another type starts over.
  const [found, setFound] = useState<{
    type: typeof type;
    mode: RenderedItemMode;
  } | null>(null);
  const mode =
    found && found.type === type ? found.mode : element ? "child" : "wrapped";

  // After every commit: what `render` returns can change in an open menu.
  // "bare" is left only after its items were seen, so this ends.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const node = elementOf(itemRef.current);
    if (node) menuRef.current = node.closest("[role=menu]");
    if (own) return;
    const bare = bareRef.current;
    if (!bare) {
      bareHadItemsRef.current = false;
    } else if (bare.querySelector(MENU_ITEM)) {
      bareHadItemsRef.current = true;
      // The focus moves on to an item that still works. A submenu in a portal
      // is outside `bare`; it closes when the menu takes the focus.
      if (
        disabled &&
        (bare.contains(document.activeElement) ||
          bare.querySelector(`${MENU_ITEM}[aria-expanded=true]`))
      ) {
        menuRef.current?.focus();
      }
    } else if (
      bareHadItemsRef.current &&
      (type === null || typeof type === "string")
    ) {
      // Not for a component: it would mount again and lose its state.
      setFound({ type, mode: element ? "child" : "wrapped" });
    }
    if (bare) return;
    if (mode === "child" && !node?.matches("[data-row-action-item]")) {
      setFound({ type, mode: "wrapped" });
    } else if (node?.querySelector(MENU_ITEM)) {
      setFound({ type, mode: "bare" });
    }
  });

  // The item that had focus may be the one just replaced. Not every Radix
  // version brings the focus back then. The items have registered by now.
  useEffect(() => {
    const now = elementOf(itemRef.current);
    // `setFound` is about to replace this commit's item; wait for the next one.
    if (mode === "child" && !own && !now) return;
    const before = shownRef.current;
    shownRef.current = now ?? bareRef.current;
    if (
      before?.isConnected === false &&
      document.activeElement === document.body
    ) {
      const inside = disabled
        ? null
        : bareRef.current?.querySelector<HTMLElement>(
            `${MENU_ITEM}:not([data-disabled])`
          );
      (now ?? inside ?? menuRef.current)?.focus();
    }
  });

  if (children == null || typeof children === "boolean") return null;
  if (own) {
    return cloneElement(own, {
      ref: ownRef,
      disabled: disabled || own.props.disabled,
      className: cn("w-full", className, own.props.className),
    });
  }
  if (mode === "bare") {
    return (
      <div
        key="bare"
        ref={bareRef}
        inert={disabled}
        className={disabled ? "opacity-50" : "contents"}
      >
        {children}
      </div>
    );
  }
  if (mode === "child") {
    return (
      <DropdownMenuItem
        key="child"
        ref={itemRef}
        {...ITEM_MARKER}
        disabled={disabled}
        className={cn("w-full", className)}
        onSelect={(e) => e.preventDefault()}
        asChild
      >
        {children}
      </DropdownMenuItem>
    );
  }
  return (
    <DropdownMenuItem
      key="wrapped"
      ref={itemRef}
      disabled={disabled}
      className={cn("w-full p-0 has-[>div:empty]:hidden", className)}
      onSelect={(e) => e.preventDefault()}
      onClick={(e) => {
        if (e.target !== e.currentTarget) return;
        e.currentTarget.querySelector<HTMLElement>(ITEM_CONTROL)?.click();
      }}
      // The arrow keys work from the item only, so it takes the focus its
      // control gets, such as when the control's dialog closes.
      onFocus={(e) => {
        if (
          e.target !== e.currentTarget &&
          e.currentTarget.contains(e.target) &&
          e.target.matches(ITEM_CONTROL)
        ) {
          e.currentTarget.focus();
        }
      }}
      onPointerMove={ignoreFromOutside}
      onPointerLeave={ignoreFromOutside}
      onPointerUp={ignoreFromOutside}
    >
      <div
        className="contents"
        // Radix prevents mousedown on a disabled item, which would keep the
        // inputs of a dialog that is still open from taking focus.
        onMouseDown={
          disabled
            ? (e) => {
                if (!e.currentTarget.contains(e.target as Node)) {
                  e.stopPropagation();
                }
              }
            : undefined
        }
      >
        {children}
      </div>
    </DropdownMenuItem>
  );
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
  const openerRef = useRef<HTMLDivElement>(null);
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
        ref={openerRef}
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
          // Radix returns focus to a DialogTrigger, and there is none.
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            openerRef.current?.focus();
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
  const openerRef = useRef<HTMLButtonElement>(null);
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
            ref={openerRef}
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
          // Radix returns focus to a DialogTrigger, and there is none.
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            openerRef.current?.focus();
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
  rowEditors?: UseEditingReturn<TData>["rowEditors"];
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
  rowEditors,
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
  // app that writes them inline doesn't rebuild the columns. A rebuild draws
  // every row again, also memoized ones, and without getRowId it remounts every
  // cell under the keyboard's focus.
  const editingEnabled = Boolean(config.editing?.enabled);
  const editMode = editingEnabled ? config.editing?.mode : undefined;
  const booleanEditor = config.editing?.booleanEditor;
  // Assigned while rendering, like configRef: the cells read it as they render.
  const getRowIdRef = useRef(getRowId);
  getRowIdRef.current = getRowId;
  const hasRowId = Boolean(getRowId);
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
          rowEditors,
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
          return (
            <div
              onClick={(e) => {
                e.stopPropagation();
                props.row.toggleExpanded();
              }}
              className="cursor-pointer hover:bg-muted/50 h-full flex items-center px-2 expander"
            >
              {renderContent(originalCell, props)}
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
          const selection = configRef.current.selection;
          if (selection?.selectAll === false) return null;
          // A grid that selects one row keeps TanStack's own toggle.
          if (treeRows || selection?.mode !== "single") {
            return (
              <SelectRowsCheckbox
                table={table}
                rows={selectablePageRows(table)}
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
              disabled={selectablePageRows(table).length === 0}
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
                    key={`${action.id}-${sourceKey(action.children)}-${action.preventClose ?? false}`}
                    action={action}
                    row={row.original}
                    disabled={disabled}
                  />
                );
              }
              if ("render" in action && action.render) {
                return (
                  <div key={action.id}>
                    {renderContent(action.render, row.original)}
                  </div>
                );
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
                        key={`${action.id}-${sourceKey(action.children)}-${action.preventClose ?? false}`}
                        action={action}
                        row={row.original}
                        disabled={disabled}
                      />
                    );
                  }
                  if ("render" in action && action.render) {
                    return (
                      <RenderedMenuItem
                        key={`${action.id}-${sourceKey(action.render)}`}
                        render={action.render}
                        row={row.original}
                        disabled={disabled}
                        className={action.className}
                      />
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

    const columns = [...leadingColumns, ...dataColumns, ...trailingColumns];
    if (hasRowId) return columns;
    // Without `getRowId` a refresh can put another record in a row's place. An
    // open menu or a focused button that stayed would then act on that record,
    // so the cells mount again with every rebuild, as flexRender does it.
    return columns.map((column) => {
      const { cell } = column;
      if (!cell) return column;
      return {
        ...column,
        cell: (props: CellProps<TData>) => flexRender(cell, props),
      };
    });
  }, [
    schema,
    customColumns,
    enableColumnVisibility,
    hasRowId,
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
    rowEditors,
    updateCellValue,
    t,
    startEditingRow,
    cancelEditingRow,
    saveEditingRow,
  ]);
}
