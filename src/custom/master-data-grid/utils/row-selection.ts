import type { Row, RowSelectionState, Table } from "@tanstack/react-table";

/** `rows` and everything below them that can be selected: no group headers, no locked rows. */
export function selectableRows<TData>(rows: Row<TData>[]): Row<TData>[] {
  const found: Row<TData>[] = [];
  const seen = new Set<string>();
  const visit = (row: Row<TData>) => {
    // An open group or tree row is followed by its rows, which it holds too.
    if (seen.has(row.id)) return;
    seen.add(row.id);
    if (!row.getIsGrouped() && row.getCanSelect()) found.push(row);
    row.subRows.forEach(visit);
  };
  rows.forEach(visit);
  return found;
}

/**
 * The rows select-all covers: every selectable row of the current page, at any
 * depth, open or not. One set drives the box's checked and disabled state and
 * what it toggles.
 *
 * TanStack's own page helpers do not fit: toggleAllPageRowsSelected also clears
 * the rows `rowSelectable` locks and, with enableSubRowSelection off, skips the
 * children of tree rows, while getIsAllPageRowsSelected loses every child once
 * a tree is filtered (filtering is top-level).
 */
export function selectablePageRows<TData>(table: Table<TData>): Row<TData>[] {
  return selectableRows(table.getRowModel().rows);
}

/** `selection` with each of `rows` set (or cleared), every other id kept. */
export function withRowsSelected<TData>(
  selection: RowSelectionState,
  rows: Row<TData>[],
  selected: boolean
): RowSelectionState {
  const next = { ...selection };
  rows.forEach((row) => {
    if (selected) next[row.id] = true;
    else delete next[row.id];
  });
  return next;
}
