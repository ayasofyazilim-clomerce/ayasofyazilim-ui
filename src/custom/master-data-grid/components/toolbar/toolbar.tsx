"use no memo";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@ayasofyazilim-clomerce/ui/components/dropdown-menu";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import type {
  ColumnFilter,
  ColumnSort,
  Table as TanStackTable,
} from "@tanstack/react-table";
import {
  ChevronDown,
  Columns3,
  Download,
  Filter,
  Menu,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button, buttonVariants } from "../../../../components/button";
import { ButtonGroup } from "../../../../components/button-group";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "../../../../components/dialog";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "../../../../components/drawer";
import { Input } from "../../../../components/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "../../../../components/sheet";
import type { MasterDataGridConfig, ServerFilterConfig } from "../../types";
import type { SearchBoxFilter } from "../../utils/server-filter-utils";
import { activeServerSorting, isSameSort } from "../../utils/server-sorting";
import { getColumnName, getTranslations } from "../../utils/translation-utils";
import { MultiFilterDialog } from "../filters";
import { RowCountSummary } from "../row-count-summary";
import { ServerSearchBox } from "./server-search-box";

// The buttons stay level with the box when a message shows under it.
const SEARCH_ROW_CLASS =
  "flex items-center has-[[aria-invalid=true]]:items-start gap-2 w-full";

interface ToolbarProps<TData> {
  table: TanStackTable<TData>;
  config: MasterDataGridConfig<TData>;
  selectedRows: TData[];
  serverFilters?: ServerFilterConfig[];
  onExport?: (format: string) => void;
  onRefresh?: () => void;
  onReset?: () => void;
  isServerFiltered?: boolean;
  /** Draws this server filter as the Search box, in place of the local search. */
  searchFilter?: SearchBoxFilter;
  /** Only the Search box: the grid is loading its first rows or is empty. */
  searchOnly?: boolean;
}

export function Toolbar<TData>({
  table,
  config,
  selectedRows,
  onExport,
  onRefresh,
  onReset,
  isServerFiltered = false,
  searchFilter,
  searchOnly = false,
}: ToolbarProps<TData>) {
  const { t, tableActions, enableExport } = config;
  const exportFormats = config.export?.formats ?? [];

  const [searchValue, setSearchValue] = useState<string>("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);

  const initialStateRef = useRef<{
    globalFilter: string | undefined;
    columnFilters: ColumnFilter[];
    sorting: ColumnSort[];
    columnVisibility: Record<string, boolean>;
    columnPinning: { left?: string[]; right?: string[] };
  } | null>(null);

  useEffect(() => {
    if (!initialStateRef.current) {
      const state = table.getState();
      initialStateRef.current = {
        globalFilter: state.globalFilter as string | undefined,
        columnFilters: [...state.columnFilters],
        sorting: [...state.sorting],
        columnVisibility: { ...state.columnVisibility },
        columnPinning: {
          left: state.columnPinning?.left ? [...state.columnPinning.left] : [],
          right: state.columnPinning?.right
            ? [...state.columnPinning.right]
            : [],
        },
      };
    }
  }, [table]);

  const handleSearchChange = useCallback(
    (value: string) => {
      setSearchValue(value);

      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }

      debounceTimerRef.current = setTimeout(() => {
        table.setGlobalFilter(value);
      }, 300);
    },
    [table]
  );

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  // Reset clears the local search, so its text (and a search still waiting to
  // run) goes too. A server search is a filter: Reset filters clears that one.
  const clearLocalSearch = () => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    setSearchValue("");
  };

  const hasTableChanges = () => {
    const state = table.getState();
    // A link can open a grid already sorted by the server, so that sort is
    // compared with the default one and not with the sort at mount.
    const serverSorting = activeServerSorting(config);
    if (
      serverSorting &&
      !isSameSort(state.sorting[0], serverSorting.defaultSort)
    ) {
      return true;
    }

    if (!initialStateRef.current) return false;

    const initial = initialStateRef.current;

    const hasGlobalFilterChanged = state.globalFilter !== initial.globalFilter;

    const hasColumnFiltersChanged =
      state.columnFilters.length !== initial.columnFilters.length ||
      JSON.stringify(state.columnFilters) !==
        JSON.stringify(initial.columnFilters);

    const hasSortingChanged =
      !serverSorting &&
      (state.sorting.length !== initial.sorting.length ||
        JSON.stringify(state.sorting) !== JSON.stringify(initial.sorting));

    const hasColumnVisibilityChanged =
      JSON.stringify(state.columnVisibility) !==
      JSON.stringify(initial.columnVisibility);

    const currentPinning = {
      left: state.columnPinning?.left || [],
      right: state.columnPinning?.right || [],
    };
    const initialPinning = {
      left: initial.columnPinning?.left || [],
      right: initial.columnPinning?.right || [],
    };
    const hasColumnPinningChanged =
      JSON.stringify(currentPinning) !== JSON.stringify(initialPinning);

    return (
      hasGlobalFilterChanged ||
      hasColumnFiltersChanged ||
      hasSortingChanged ||
      hasColumnVisibilityChanged ||
      hasColumnPinningChanged
    );
  };

  const renderTableButtons = (isMobile = false) => (
    <>
      {config.enableFiltering && !isServerFiltered && (
        <MultiFilterDialog table={table} config={config}>
          <Button
            size={"sm"}
            variant="outline"
            className={isMobile ? "w-full justify-start" : ""}
          >
            <Filter className="h-4 w-4" />
            <span>{getTranslations("toolbar.filters", t)}</span>
            {table.getState().columnFilters.length > 0 && (
              <span
                className={
                  (isMobile ? "ml-auto" : "ml-2") +
                  " rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground"
                }
              >
                {table.getState().columnFilters.length}
              </span>
            )}
          </Button>
        </MultiFilterDialog>
      )}
      {config.enableColumnVisibility && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              className={isMobile ? "w-full justify-start" : ""}
            >
              <Columns3 />
              <span className="hidden lg:inline">
                {getTranslations("toolbar.columns", t)}
              </span>
              <span className="lg:hidden">
                {getTranslations("toolbar.columns", t)}
              </span>
              <ChevronDown />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-56">
            {table
              .getAllColumns()
              .filter(
                (column) =>
                  typeof column.accessorFn !== "undefined" &&
                  column.getCanHide()
              )
              .map((column) => {
                return (
                  <DropdownMenuCheckboxItem
                    key={column.id}
                    className="capitalize"
                    checked={column.getIsVisible()}
                    onCheckedChange={(value) =>
                      column.toggleVisibility(!!value)
                    }
                  >
                    {getColumnName(column, t)}
                  </DropdownMenuCheckboxItem>
                );
              })}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {enableExport && onExport && exportFormats.length === 0 && (
        <Button
          variant="outline"
          size={"sm"}
          onClick={() => {
            onExport("csv");
            if (isMobile) setMobileMenuOpen(false);
          }}
          className={isMobile ? "w-full justify-start" : ""}
        >
          <Download className="h-4 w-4" />
          <span>{getTranslations("toolbar.export", t)}</span>
        </Button>
      )}
      {enableExport && onExport && exportFormats.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              size={"sm"}
              className={isMobile ? "w-full justify-start" : ""}
            >
              <Download className="h-4 w-4" />
              <span>{getTranslations("toolbar.export", t)}</span>
              <ChevronDown />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {exportFormats.map((format) => (
              <DropdownMenuItem
                key={format}
                onSelect={() => {
                  onExport(format);
                  if (isMobile) setMobileMenuOpen(false);
                }}
              >
                {getTranslations(`toolbar.export.${format}`, t)}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {onRefresh && (
        <Button
          variant="outline"
          size={"sm"}
          onClick={() => {
            onRefresh();
            if (isMobile) setMobileMenuOpen(false);
          }}
          className={isMobile ? "w-full justify-start" : ""}
        >
          <RefreshCw className="h-4 w-4" />
          <span>{getTranslations("toolbar.refresh", t)}</span>
        </Button>
      )}
      {onReset && hasTableChanges() && (
        <Button
          variant="outline"
          size={"sm"}
          onClick={() => {
            clearLocalSearch();
            onReset();
            if (isMobile) setMobileMenuOpen(false);
          }}
          className={isMobile ? "w-full justify-start" : ""}
        >
          <RotateCcw className="h-4 w-4" />
          <span>{getTranslations("toolbar.reset", t)}</span>
        </Button>
      )}
    </>
  );

  const [dialogOpenStates, setDialogOpenStates] = useState<
    Record<string, boolean>
  >({});
  const [preventCloseStates, setPreventCloseStates] = useState<
    Record<string, boolean>
  >({});

  // The box keeps this toolbar mounted without rows. A dialog or menu that went
  // with the buttons must not reopen when they come back.
  useEffect(() => {
    if (!searchOnly) return;
    setMobileMenuOpen(false);
    setDialogOpenStates({});
    setPreventCloseStates({});
  }, [searchOnly]);

  const renderTableActions = (isMobile = false) =>
    tableActions?.map((action) => {
      const disabled =
        typeof action.disabled === "function"
          ? action.disabled(selectedRows)
          : action.disabled;

      const hidden =
        typeof action.hidden === "function"
          ? action.hidden(selectedRows)
          : action.hidden;

      if (hidden) return null;

      if (action.requiresSelection && selectedRows.length === 0) {
        return null;
      }

      const Icon = action.icon;
      if (action.type === "link") {
        return (
          <Link
            key={action.id}
            href={action.href}
            className={cn(
              buttonVariants({
                variant: action.variant || "outline",
                size: "sm",
              }),
              isMobile ? "w-full justify-start" : action.className
            )}
          >
            {Icon && <Icon className="h-4 w-4" />}
            {action.label}
          </Link>
        );
      }
      if (action.type === "dialog") {
        const isOpen = dialogOpenStates[action.id] ?? false;
        const isPreventClose =
          action.preventClose || (preventCloseStates[action.id] ?? false);

        const setOpen = (open: boolean) => {
          if (!open && isPreventClose) return;
          setDialogOpenStates((prev) => ({ ...prev, [action.id]: open }));
          if (!open) {
            setPreventCloseStates((prev) => ({
              ...prev,
              [action.id]: false,
            }));
          }
        };

        const setPreventClose = (prevent: boolean) => {
          setPreventCloseStates((prev) => ({
            ...prev,
            [action.id]: prevent,
          }));
        };

        const close = () => {
          setPreventCloseStates((prev) => ({ ...prev, [action.id]: false }));
          setDialogOpenStates((prev) => ({ ...prev, [action.id]: false }));
        };

        const triggerButton = (
          <Button
            variant={action.variant || "outline"}
            disabled={disabled}
            size={"sm"}
            className={isMobile ? "w-full justify-start" : action.className}
          >
            {Icon && <Icon className="h-4 w-4" />}
            {action.label}
          </Button>
        );

        const childrenContent = action.children({
          selectedRows,
          preventClose: isPreventClose,
          setPreventClose,
          close,
        });

        const interactionProps = {
          onPointerDownOutside: (e: Event) => {
            if (isPreventClose) e.preventDefault();
          },
          onEscapeKeyDown: (e: Event) => {
            if (isPreventClose) e.preventDefault();
          },
        };

        if (action.dialogType === "sheet") {
          return (
            <Sheet key={action.id} open={isOpen} onOpenChange={setOpen}>
              <SheetTrigger asChild>{triggerButton}</SheetTrigger>
              <SheetContent {...interactionProps}>
                {(action.title || action.description) && (
                  <SheetHeader className="pb-0">
                    {action.title && <SheetTitle>{action.title}</SheetTitle>}
                    {action.description && (
                      <SheetDescription>{action.description}</SheetDescription>
                    )}
                  </SheetHeader>
                )}
                <div className={cn("px-4", action.contentClassName)}>
                  {childrenContent}
                </div>
              </SheetContent>
            </Sheet>
          );
        }

        return (
          <Dialog key={action.id} open={isOpen} onOpenChange={setOpen}>
            <DialogTrigger asChild>{triggerButton}</DialogTrigger>
            <DialogContent
              className={action.contentClassName}
              showCloseButton={action.showCloseButton}
              {...interactionProps}
            >
              {(action.title || action.description) && (
                <DialogHeader>
                  {action.title && <DialogTitle>{action.title}</DialogTitle>}
                  {action.description && (
                    <DialogDescription>{action.description}</DialogDescription>
                  )}
                </DialogHeader>
              )}
              {childrenContent}
            </DialogContent>
          </Dialog>
        );
      }
      return (
        <Button
          key={action.id}
          variant={action.variant || "outline"}
          disabled={disabled}
          size={"sm"}
          onClick={() => {
            action.onClick?.(selectedRows);
            if (isMobile) setMobileMenuOpen(false);
          }}
          className={isMobile ? "w-full justify-start" : action.className}
        >
          {Icon && <Icon className="h-4 w-4" />}
          {action.label}
        </Button>
      );
    });

  const hasVisibleTableActions =
    tableActions?.some((action) => {
      const hidden =
        typeof action.hidden === "function"
          ? action.hidden(selectedRows)
          : action.hidden;
      if (hidden) return false;
      if (action.requiresSelection && selectedRows.length === 0) return false;
      return true;
    }) ?? false;

  const showsRowCount = config.enablePagination === false;

  const hasAnyEnabledFeature =
    config.enableSearch ||
    config.enableFiltering ||
    config.enableColumnVisibility ||
    enableExport ||
    onRefresh ||
    hasVisibleTableActions ||
    showsRowCount;

  if (!hasAnyEnabledFeature) {
    return null;
  }
  const searchBox = searchFilter && (
    <ServerSearchBox filter={searchFilter} urlState={config.urlState} t={t} />
  );
  // The same place in the tree as below, so the box keeps its text and focus
  // when the grid moves between its rows, its skeleton and its empty state.
  if (searchOnly) {
    return <div className={SEARCH_ROW_CLASS}>{searchBox}</div>;
  }
  return (
    <div
      className={
        searchFilter ? SEARCH_ROW_CLASS : "flex items-center gap-2 w-full"
      }
    >
      {searchBox}
      {config.enableSearch && !searchFilter && (
        <Input
          aria-label={getTranslations("toolbar.searchLabel", t)}
          placeholder={getTranslations("toolbar.search", t)}
          value={searchValue}
          onChange={(event) => handleSearchChange(event.target.value)}
          className="md:max-w-sm h-8"
        />
      )}
      {showsRowCount && (
        <RowCountSummary
          table={table}
          t={t}
          localization={config.localization}
          unfilteredRowCount={config.unfilteredRowCount}
        />
      )}
      {selectedRows.length > 0 && (
        <div className="text-sm text-muted-foreground">
          {selectedRows.length} {getTranslations("toolbar.selected", t)}
        </div>
      )}

      <ButtonGroup className="hidden ml-auto md:flex">
        {renderTableButtons(false)}
      </ButtonGroup>
      <ButtonGroup className="hidden md:has-first:flex">
        {renderTableActions(false)}
      </ButtonGroup>
      <Drawer open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
        <DrawerTrigger asChild>
          <Button
            variant="outline"
            size="icon-sm"
            className="md:hidden"
            aria-label={getTranslations("toolbar.actions", t)}
          >
            <Menu className="h-4 w-4" />
          </Button>
        </DrawerTrigger>
        <DrawerContent className="p-2">
          <DrawerHeader>
            <DrawerTitle>{getTranslations("toolbar.actions", t)}</DrawerTitle>
          </DrawerHeader>
          <div className="flex flex-col gap-2 mt-4">
            {renderTableButtons(true)}
            {renderTableActions(true)}
          </div>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
