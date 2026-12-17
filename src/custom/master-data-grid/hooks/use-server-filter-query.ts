"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef } from "react";
import { useGridFilterPushes } from "../context/filter-pushes";
import { useLocalServerFilters } from "../context/local-server-filters";
import type { GridUrlState } from "../types";
import { effectiveQuery } from "../utils/pending-pushes";
import { useFilterPushes } from "./use-filter-pushes";
import { useGridNavigation } from "./use-grid-navigation";

type Navigate = (url: string, options?: { replace?: boolean }) => void;

export interface ServerFilterQuery {
  /** The grid's query as it will be once its pushes have landed. */
  query: string;
  /** The same at call time, for timers and handlers. */
  getQuery: () => string;
  /**
   * Applies a new query. The URL modes navigate, and a default grid goes to
   * page one; "none" mode commits to the grid's own store instead.
   */
  push: (
    next: URLSearchParams,
    options?: { replace?: boolean; navigate?: Navigate },
  ) => void;
  resetCount: number;
  notifyReset: () => void;
}

/**
 * Reads and writes the query that holds a grid's server filters, for any
 * `urlState`. Outside a grid it keeps its own memory of what it pushed.
 */
export function useServerFilterQuery(
  urlState: GridUrlState | undefined,
  navigateProp?: Navigate,
): ServerFilterQuery {
  const isLocal = urlState === "none";
  const localFilters = useLocalServerFilters();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { navigate: ownNavigate } = useGridNavigation();
  const grid = useGridFilterPushes();
  const own = useFilterPushes();
  const { pending, getPending, record, resetCount, notifyReset } = grid ?? own;
  const navigate = navigateProp ?? grid?.navigate ?? ownNavigate;

  const urlQuery = isLocal
    ? (localFilters?.query ?? "")
    : (searchParams?.toString() ?? "");
  // A grid settles its own pushes (SettleFilterPushes).
  const { settle: settleOwn } = own;
  useEffect(() => settleOwn(urlQuery), [settleOwn, urlQuery]);

  const latest = useRef({ urlQuery, pathname, localFilters, navigate, grid });
  useEffect(() => {
    latest.current = { urlQuery, pathname, localFilters, navigate, grid };
  });

  const getQuery = useCallback(
    () => effectiveQuery(getPending(), latest.current.urlQuery),
    [getPending],
  );

  const push = useCallback<ServerFilterQuery["push"]>(
    (next, options) => {
      const now = latest.current;
      if (isLocal) {
        now.localFilters?.commit(next);
        return;
      }
      const query = next.toString();
      record(now.urlQuery, query);
      now.grid?.goToFirstPage?.();
      (options?.navigate ?? now.navigate)(
        query ? `${now.pathname}?${query}` : now.pathname,
        options?.replace ? { replace: true } : undefined,
      );
    },
    [isLocal, record],
  );

  return {
    query: effectiveQuery(pending, urlQuery),
    getQuery,
    push,
    resetCount,
    notifyReset,
  };
}
