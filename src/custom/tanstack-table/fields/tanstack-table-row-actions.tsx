"use client";

import { ArrowDown, ArrowUp, Copy, Trash2 } from "lucide-react";
import { Row, Table } from "@tanstack/react-table";
import { Button } from "@ayasofyazilim-clomerce/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@ayasofyazilim-clomerce/ui/components/dropdown-menu";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import { useTanstackTableLabels } from "../labels";
import { TanstackTableLabels, TanstackTableRowActionsType } from "../types";

interface TanstackTableRowActionsProps<TData> {
  actions: TanstackTableRowActionsType<TData>[];
  row: Row<TData>;
  setRowAction: (
    actions: TanstackTableRowActionsType<TData> & { row: TData }
  ) => void;
  table: Table<TData>;
  labels?: Pick<TanstackTableLabels, "actions" | "openMenu">;
}

export const TanstackTableRowActions = <TData,>({
  row,
  setRowAction,
  actions,
  table,
  labels: _labels,
}: TanstackTableRowActionsProps<TData>) => {
  const labels = useTanstackTableLabels(_labels);
  const availableActions = actions.filter(
    (i) => !i.condition || (i.condition && i.condition?.(row.original))
  );
  if (availableActions.length === 0) return null;

  if (availableActions.length === 1) {
    return (
      <ActionButton
        action={availableActions[0] as TanstackTableRowActionsType<TData>}
        className="h-9 justify-center rounded-none"
        setRowAction={setRowAction}
        table={table}
        row={row}
      />
    );
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="w-full justify-start" asChild>
        <Button
          variant="ghost"
          type="button"
          className="flex bg-background rounded-none"
        >
          {labels.actions}
          <span className="sr-only">{labels.openMenu}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {availableActions.map((action) => {
          if (action.condition && !action.condition?.(row.original))
            return null;
          if (
            (action.type === "move-row-down" &&
              row.index === table.getRowCount() - 1) ||
            (action.type === "move-row-up" && row.index === 0)
          )
            return null;
          return (
            <DropdownMenuItem
              key={action.cta}
              className="h-11"
              onSelect={() => runAction({ action, table, row, setRowAction })}
            >
              <ActionIcon action={action} />
              {action.cta}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

interface RowActionProps<TData> {
  action: TanstackTableRowActionsType<TData>;
  row: Row<TData>;
  setRowAction: (
    actions: TanstackTableRowActionsType<TData> & { row: TData }
  ) => void;
  table: Table<TData>;
}

function runAction<TData>({
  action,
  row,
  setRowAction,
  table,
}: RowActionProps<TData>) {
  if (action.type === "simple") {
    action.onClick(row.original);
    return;
  }
  if (action.type === "delete-row") {
    table.options.meta?.removeRow(row.index, "", null);
    return;
  }
  if (action.type === "duplicate-row") {
    table.options.meta?.duplicateRow(row.index + 1, row.original);
    return;
  }
  if (action.type === "move-row-up") {
    table.options.meta?.orderRow(row.index, row.index - 1);
    return;
  }
  if (action.type === "move-row-down") {
    table.options.meta?.orderRow(row.index, row.index + 1);
    return;
  }
  setRowAction({ ...action, row: row.original });
}

function ActionIcon<TData>({
  action,
}: {
  action: TanstackTableRowActionsType<TData>;
}) {
  if (action.icon) return <action.icon className="w-4 h-4" />;
  if (action.type === "move-row-down") return <ArrowDown className="w-4 h-4" />;
  if (action.type === "move-row-up") return <ArrowUp className="w-4 h-4" />;
  if (action.type === "duplicate-row") return <Copy className="w-4 h-4" />;
  if (action.type === "delete-row") return <Trash2 className="w-4 h-4" />;
  return null;
}

function ActionButton<TData>({
  row,
  setRowAction,
  table,
  action,
  className,
}: RowActionProps<TData> & { className?: string }) {
  if (action.type === "move-row-down" && row.index === table.getRowCount() - 1)
    return null;
  if (action.type === "move-row-up" && row.index === 0) return null;
  return (
    <Button
      variant="ghost"
      size="sm"
      type="button"
      className={cn("justify-start w-full", className)}
      onClick={() => runAction({ action, table, row, setRowAction })}
    >
      <ActionIcon action={action} />
      <span className="md:ml-2 hidden md:block">{action.cta}</span>
    </Button>
  );
}
