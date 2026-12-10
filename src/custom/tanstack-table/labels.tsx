"use client";

import { createContext, ReactNode, useContext } from "react";
import { TanstackTableLabels } from "./types";

/** The English defaults for {@link TanstackTableLabels}. */
export const DEFAULT_TANSTACK_TABLE_LABELS: Required<TanstackTableLabels> = {
  noResults: "No data results",
  resizeColumn: "Resize column",
  selectAll: "Select all",
  selectRow: "Select row",
  sortAscending: "Asc",
  sortDescending: "Desc",
  actions: "Actions",
  openMenu: "Open Menu",
  moreActions: "More actions",
  cleanFilter: "Clean Filter",
  noFilterResults: "No Filter results",
  selectedCount: (count) => `${count} Selected`,
  goToFirstPage: "Go to first page",
  goToPreviousPage: "Go to previous page",
  goToNextPage: "Go to next page",
  goToLastPage: "Go to last page",
  rowsPerPage: "Rows per page",
  pageOf: (page, pageCount) => `Page ${page} of ${pageCount}`,
  rowsSelected: (selected, total) => `${selected} of ${total} row(s) selected.`,
};

const TanstackTableLabelsContext = createContext<
  TanstackTableLabels | undefined
>(undefined);

/** The context `TanstackTable` uses to hand its `labels` to its parts and to the columns it renders. */
export function TanstackTableLabelsProvider({
  value,
  children,
}: {
  value?: TanstackTableLabels;
  children?: ReactNode;
}) {
  return (
    <TanstackTableLabelsContext.Provider value={value}>
      {children}
    </TanstackTableLabelsContext.Provider>
  );
}

/** The labels from the nearest provider and then `labels`, merged over the English defaults. */
export function useTanstackTableLabels(
  labels?: TanstackTableLabels
): Required<TanstackTableLabels> {
  const fromContext = useContext(TanstackTableLabelsContext);
  return {
    ...DEFAULT_TANSTACK_TABLE_LABELS,
    ...definedOnly(fromContext),
    ...definedOnly(labels),
  };
}

/** Drops the keys set to `undefined`, so they keep the label below them. */
function definedOnly(labels?: TanstackTableLabels): TanstackTableLabels {
  if (!labels) return {};
  return Object.fromEntries(
    Object.entries(labels).filter(([, value]) => value !== undefined)
  );
}
