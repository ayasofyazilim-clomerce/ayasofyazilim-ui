import type {
  ExpandedState,
  Row,
  RowData,
  RowModel,
} from "@tanstack/react-table";

/** The groups a person opened or folded during one search, by row id. */
export type SearchToggles = Record<string, boolean>;

/**
 * Whether an id of the expanded state is a group's: TanStack names one
 * `<column id>:<value>`, with its parent's id before it when nested. The rows
 * cannot tell, since the state also keeps ids of rows on another page.
 */
const isGroupId = (id: string, grouping: string[]) =>
  grouping.some((columnId) => id.startsWith(`${columnId}:`));

/** Whether a group header stands for the rows that have no value to group by. */
export function isNullGroup<TData extends RowData>(row: Row<TData>): boolean {
  const value = row.groupingValue;
  return value == null || value === "null" || value === "";
}

/** The ids of the open groups: an expanded state without the app's own rows. */
export function openGroups(own: ExpandedState, grouping: string[]) {
  if (own === true) return own;
  return Object.keys(own)
    .filter((id) => own[id] && isGroupId(id, grouping))
    .sort();
}

/**
 * What is open while a search has text. Rows are filtered before they are
 * grouped, so every group left holds a match: all of them are open, but for
 * those the person folded since (`toggled`), and for a group whose header is
 * hidden, whose rows would read as part of the group above. `own`, what is open
 * without the search, still decides for the rows' own details.
 */
export function expandedForSearch<TData extends RowData>(
  grouped: RowModel<TData>,
  own: ExpandedState,
  toggled: SearchToggles,
  hideNullGroups: boolean
): Record<string, boolean> {
  const expanded: Record<string, boolean> = own === true ? {} : { ...own };
  grouped.flatRows.forEach((row) => {
    const opens = row.getIsGrouped() && !(hideNullGroups && isNullGroup(row));
    if (own === true || opens) expanded[row.id] = true;
  });
  return { ...expanded, ...toggled };
}

/**
 * Splits a change made during a search: a group's goes to `toggled`, which ends
 * with the search, a row's details to `own`, which stays. `own` is the same
 * object when only groups changed.
 */
export function changeDuringSearch(
  own: ExpandedState,
  toggled: SearchToggles,
  current: Record<string, boolean>,
  next: ExpandedState,
  grouping: string[]
): { own: ExpandedState; toggled: SearchToggles } {
  const result = { own, toggled: { ...toggled } };
  new Set([...Object.keys(current), ...Object.keys(next)]).forEach((id) => {
    const isOpen = next === true || Boolean(next[id]);
    if (isOpen === Boolean(current[id])) return;
    // `true` names no row, so nothing can be taken out of it.
    if (result.own === true || isGroupId(id, grouping)) {
      result.toggled[id] = isOpen;
      return;
    }
    result.own = { ...result.own, [id]: true };
    if (!isOpen) delete result.own[id];
  });
  return result;
}
