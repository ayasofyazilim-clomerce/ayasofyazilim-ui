"use client";

import { createContext, useContext } from "react";
import type { PendingPushes } from "../utils/pending-pushes";

/**
 * The grid's memory of the filter queries it pushed, shared by every part that
 * reads or writes them (the chip bar, the Search box, the side panel and the
 * pager), so that two quick writes never lose one another. Each part still
 * reads the address itself: a grid without filters or a pager must not call
 * `useSearchParams`, which needs a Suspense boundary on a static page.
 */
export interface FilterPushes {
  pending: PendingPushes | null;
  /** `pending` at call time, for timers and handlers. */
  getPending: () => PendingPushes | null;
  record: (urlQuery: string, query: string) => void;
  /** Drops the pushes that the address, now at `urlQuery`, has overtaken. */
  settle: (urlQuery: string) => void;
  /** Counts Reset filters, so the Search box can drop text it has not sent. */
  resetCount: number;
  notifyReset: () => void;
}

export interface GridFilterPushes extends FilterPushes {
  navigate: (url: string, options?: { replace?: boolean }) => void;
  /** Default mode only: a filter change moves the table to page one. */
  goToFirstPage?: () => void;
}

export const FilterPushesContext = createContext<GridFilterPushes | null>(null);

/** The grid's filter pushes; null for a filter UI rendered outside a grid. */
export function useGridFilterPushes(): GridFilterPushes | null {
  return useContext(FilterPushesContext);
}
