import type { ExpandedState, RowData, RowModel } from "@tanstack/react-table";

/** The groups a person opened or folded during one search, by row id. */
export type SearchToggles = Record<string, boolean>;

/**
 * What is open while a search has text. Rows are filtered before they are
 * grouped, so every group left holds a match: all of them are open, but for
 * those the person folded since (`toggled`). `own`, what was open before the
 * search, still decides for the rows' own details.
 */
export function expandedForSearch<TData extends RowData>(
  grouped: RowModel<TData>,
  own: ExpandedState,
  toggled: SearchToggles
): Record<string, boolean> {
  const expanded: Record<string, boolean> = own === true ? {} : { ...own };
  grouped.flatRows.forEach((row) => {
    if (own === true || row.getIsGrouped()) expanded[row.id] = true;
  });
  return { ...expanded, ...toggled };
}

/** `toggled` with every id that `next` opens or folds against `current`. */
export function withToggles(
  toggled: SearchToggles,
  current: Record<string, boolean>,
  next: ExpandedState
): SearchToggles {
  const result = { ...toggled };
  new Set([...Object.keys(current), ...Object.keys(next)]).forEach((id) => {
    const isOpen = next === true || Boolean(next[id]);
    if (isOpen !== Boolean(current[id])) result[id] = isOpen;
  });
  return result;
}
