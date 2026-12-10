/**
 * Table mode (`useTableForArrayFields`): the cell a field is drawn in tells its
 * widget, so a text-like input can drop its border and let the cell draw the
 * grid. Kept apart from the theme so the widgets can use it without a cycle.
 */
import { createContext, useContext } from "react";

/** True inside a table-mode cell. */
export const InTableCell = createContext(false);

/** A cell's text input is borderless, as a cell of a grid is. */
const TABLE_INPUT_CLASS = "border-0 bg-transparent px-1 dark:bg-transparent";

/** The `className` for a text-like input: borderless inside a table cell, the default outside. */
export function useCellInputClass(): string | undefined {
  return useContext(InTableCell) ? TABLE_INPUT_CLASS : undefined;
}
