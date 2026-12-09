import type { Cell, Column, Header } from "@tanstack/react-table";
import type { CSSProperties } from "react";

export function getPinningHeaderStyles<TData>(
  header: Header<TData, unknown>
): CSSProperties {
  const pinned = header.column.getIsPinned();
  const isSelect = header.column.id === "select";
  return {
    left: pinned === "left" ? `${header.column.getStart("left")}px` : undefined,
    right:
      pinned === "right" ? `${header.column.getAfter("right")}px` : undefined,
    position: pinned ? "sticky" : "relative",
    zIndex: pinned ? 1 : 0,
    maxWidth: isSelect ? "40px" : undefined,
  };
}

export function getPinningHeaderClassNames<TData>(
  header: Header<TData, unknown>
): string {
  const pinned = header.column.getIsPinned();
  const classes: string[] = [];

  if (pinned) {
    classes.push("bg-background");
  }
  if (pinned === "left") {
    classes.push("shadow-[2px_0_4px_-2px_rgba(0,0,0,0.1)]");
  }
  if (pinned === "right") {
    classes.push("shadow-[-2px_0_4px_-2px_rgba(0,0,0,0.1)]");
  }

  return classes.join(" ");
}

/**
 * A body cell's width, bounds and sticky offset, read from its column alone, so
 * a row that has no data yet (the loading skeleton) lines up with the header
 * and with the rows that replace it.
 */
export function getPinningColumnStyles<TData>(
  column: Column<TData, unknown>
): CSSProperties {
  const pinned = column.getIsPinned();
  const isSelect = column.id === "select";
  if (isSelect) {
    return {
      width: "40px",
      minWidth: "40px",
      maxWidth: "40px",
      left: pinned === "left" ? `${column.getStart("left")}px` : undefined,
      right: pinned === "right" ? `${column.getAfter("right")}px` : undefined,
      position: pinned ? "sticky" : "relative",
      zIndex: pinned ? 1 : 0,
    };
  }
  return {
    width: column.getSize(),
    minWidth: pinned
      ? column.getSize()
      : column.columnDef.minSize || column.getSize(),
    maxWidth: pinned
      ? column.columnDef.maxSize
      : column.columnDef.maxSize || column.getSize(),
    left: pinned === "left" ? `${column.getStart("left")}px` : undefined,
    right: pinned === "right" ? `${column.getAfter("right")}px` : undefined,
    position: pinned ? "sticky" : "relative",
    zIndex: pinned ? 1 : 0,
  };
}

export function getPinningCellStyles<TData>(
  cell: Cell<TData, unknown>
): CSSProperties {
  return getPinningColumnStyles(cell.column);
}

/** A body cell's pinned background and edge shadow, read from its column alone. */
export function getPinningColumnClassNames<TData>(
  column: Column<TData, unknown>
): string {
  const pinned = column.getIsPinned();
  const classes: string[] = [];

  if (pinned) {
    classes.push("bg-background", "overflow-hidden", "text-ellipsis");
  }
  if (pinned === "left") {
    classes.push("shadow-[2px_0_4px_-2px_rgba(0,0,0,0.1)]");
  }
  if (pinned === "right") {
    classes.push("shadow-[-2px_0_4px_-2px_rgba(0,0,0,0.1)]");
  }

  return classes.join(" ");
}

export function getPinningCellClassNames<TData>(
  cell: Cell<TData, unknown>
): string {
  return getPinningColumnClassNames(cell.column);
}
