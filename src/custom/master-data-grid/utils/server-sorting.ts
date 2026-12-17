import type { ColumnSort } from "@tanstack/react-table";
import type { ServerSortingConfig } from "../types";
import { scopedKey } from "./url-scope";

/** The URL key of a grid's server sort. */
export const sortingKey = (prefix?: string) => scopedKey("sorting", prefix);

/** The server sorting a config turns on; undefined when it is off. */
export function activeServerSorting(config: {
  serverSorting?: boolean | ServerSortingConfig;
  enableSorting?: boolean;
}): ServerSortingConfig | undefined {
  const { serverSorting, enableSorting = true } = config;
  if (!serverSorting || !enableSorting) return undefined;
  return serverSorting === true ? {} : serverSorting;
}

export function isSameSort(a?: ColumnSort, b?: ColumnSort): boolean {
  return a?.id === b?.id && a?.desc === b?.desc;
}

/**
 * The sort a URL names as `<column id> asc` or `<column id> desc`, else the
 * default one. The last word is the direction, so an id may hold spaces; an id
 * alone is ascending.
 */
export function readSort(
  params: URLSearchParams,
  prefix?: string,
  defaultSort?: ColumnSort,
): ColumnSort | undefined {
  const value = params.get(sortingKey(prefix))?.trim();
  if (!value) return defaultSort;
  const space = value.lastIndexOf(" ");
  const direction = value.slice(space + 1).toLowerCase();
  return space > 0 && (direction === "asc" || direction === "desc")
    ? { id: value.slice(0, space).trimEnd(), desc: direction === "desc" }
    : { id: value, desc: false };
}

/**
 * `params` with the sort set, from page one. The default sort stays out of the
 * URL, as the grid's own pageSize does.
 */
export function applySortToParams(
  params: URLSearchParams,
  sort: ColumnSort | undefined,
  prefix?: string,
  defaultSort?: ColumnSort,
): URLSearchParams {
  const next = new URLSearchParams(params.toString());
  if (!sort || isSameSort(sort, defaultSort)) next.delete(sortingKey(prefix));
  else next.set(sortingKey(prefix), `${sort.id} ${sort.desc ? "desc" : "asc"}`);
  next.delete(scopedKey("skipCount", prefix));
  return next;
}
