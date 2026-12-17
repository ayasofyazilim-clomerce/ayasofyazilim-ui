"use client";

import { createContext, useContext, type RefObject } from "react";
import type { PendingWrites } from "../utils/pending-writes";

/** How to navigate for a write: with `replace`, or `undefined` for a push. */
export type WriteOptions = { replace: true } | undefined;

/**
 * The grid's memory of what it wrote to the address, shared by every part that
 * reads or writes it (the chip bar, the Search box, the side panel and the
 * pager), so that two quick writes never lose one another. Each part still
 * reads the address itself: a grid without filters or a pager must not call
 * `useSearchParams`, which needs a Suspense boundary on a static page.
 */
export interface AddressWrites {
  pending: PendingWrites | null;
  /** `pending` at call time, for timers, handlers and effects. */
  getPending: () => PendingWrites | null;
  /** Notes a write, and returns the options to navigate with. */
  record: (
    urlQuery: string,
    query: string,
    options?: { replace?: boolean },
  ) => WriteOptions;
  /** Drops the writes that the address, now at `urlQuery`, has overtaken. */
  settle: (urlQuery: string) => void;
  /** The table page that a default grid's pager last matched to the address.
   *  Kept here because the pager unmounts while the grid has no rows. */
  syncedPage: RefObject<string | null>;
  /** Counts Reset filters, so the Search box can drop text it has not sent. */
  resetCount: number;
  notifyReset: () => void;
}

export interface GridAddressWrites extends AddressWrites {
  navigate: (url: string, options?: { replace?: boolean }) => void;
  /** Default mode only: a filter change moves the table to page one. */
  goToFirstPage?: () => void;
}

export const AddressWritesContext = createContext<GridAddressWrites | null>(
  null,
);

/** The grid's address writes; null for a part rendered outside a grid. */
export function useGridAddressWrites(): GridAddressWrites | null {
  return useContext(AddressWritesContext);
}
