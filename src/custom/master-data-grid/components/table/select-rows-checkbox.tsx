"use no memo";
import type { Row, Table } from "@tanstack/react-table";
import { Checkbox } from "../../../../components/checkbox";
import { withRowsSelected } from "../../utils/row-selection";

interface SelectRowsCheckboxProps<TData> {
  table: Table<TData>;
  /** The rows the box stands for: all of them selectable. */
  rows: Row<TData>[];
  "aria-label": string;
}

/** One box for many rows: it shows how many are selected, and sets or clears them. */
export function SelectRowsCheckbox<TData>({
  table,
  rows,
  "aria-label": ariaLabel,
}: SelectRowsCheckboxProps<TData>) {
  const selectedCount = rows.filter((row) => row.getIsSelected()).length;
  return (
    <Checkbox
      checked={
        rows.length > 0 && selectedCount === rows.length
          ? true
          : selectedCount > 0
            ? "indeterminate"
            : false
      }
      // Without this the box stays lit while nothing under it can be selected,
      // so pressing it does nothing.
      disabled={rows.length === 0}
      onCheckedChange={(value) =>
        table.setRowSelection((selection) =>
          withRowsSelected(selection, rows, !!value)
        )
      }
      aria-label={ariaLabel}
    />
  );
}
