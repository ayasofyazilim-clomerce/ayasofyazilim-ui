"use client";
"use no memo";

import type { Table } from "@tanstack/react-table";
import isEqualWith from "lodash/isEqualWith";
import { useSearchParams } from "next/navigation";
import {
  isValidElement,
  useEffect,
  useLayoutEffect,
  useRef,
  type RefObject,
} from "react";
import { readUrlPage } from "../utils/grid-url-params";

/** What the grid last saw, kept by the grid while its pager is not drawn. */
export interface KeptPage {
  rows: unknown[];
  /** The getRowId those rows came with: it may only know that render's rows. */
  getRowId?: (row: never, index: number) => string;
  cleared?: boolean;
  /** The grid's own sorting, filters and grouping; null where it has none. */
  own: unknown[];
  /** The page and page size the address named. */
  address: string;
  /** The last move made, so that it is made once. */
  moved?: { rows: unknown[]; urlQuery: string; page: string };
}

type GetRowId<TData> = (row: TData, index: number) => string;

/** A `getRowId` that answers with the row's position gives no id. */
export const returnsIndex = <TData,>(
  getRowId: GetRowId<TData>,
  rows: TData[],
) =>
  // Below two rows, index 1 may not exist in a list the app looks the id up in.
  rows.length > 1 &&
  rows.every((row) => getRowId(row, 0) === "0" && getRowId(row, 1) === "1");

/** True when `long`, without one row from `j` on, is `short` from `i` on. */
function fitsButOne<T>(
  short: T[],
  i: number,
  long: T[],
  j: number,
  same: (a: T, b: T) => boolean,
) {
  if (long.length - j !== short.length - i + 1) return false;
  while (i < short.length && same(short[i]!, long[j]!)) {
    i++;
    j++;
  }
  while (i < short.length && same(short[i]!, long[j + 1]!)) {
    i++;
    j++;
  }
  return i === short.length;
}

/** Equal, in order, after leaving out at most one row from each list. */
function sameButOne<T>(a: T[], b: T[], same: (a: T, b: T) => boolean) {
  let start = 0;
  while (start < a.length && start < b.length && same(a[start]!, b[start]!)) {
    start++;
  }
  if (a.length === b.length) {
    return (
      start === a.length ||
      fitsButOne(a, start + 1, b, start, same) ||
      fitsButOne(b, start + 1, a, start, same)
    );
  }
  const [short, long] = a.length < b.length ? [a, b] : [b, a];
  return fitsButOne(short, start, long, start, same);
}

// Elements by reference: comparing what is inside them is slow in development.
const equalRows = (a: unknown, b: unknown) =>
  isEqualWith(a, b, (x, y) =>
    isValidElement(x) || isValidElement(y) ? x === y : undefined,
  );

function nearlySameRows<TData>(
  before: TData[],
  now: TData[],
  getRowId?: GetRowId<TData>,
  beforeRowId?: GetRowId<TData>,
) {
  if (getRowId && beforeRowId && !returnsIndex(getRowId, now)) {
    return sameButOne(before.map(beforeRowId), now.map(getRowId), Object.is);
  }
  return sameButOne<unknown>(before, now, equalRows);
}

/**
 * The grid's memory of what it last saw. It notes rows cleared outside loading,
 * also while `emptyComponent` hides the pager: after that only the same array
 * keeps the page.
 */
export function useKeptPage(rows: unknown[], loading: boolean | undefined) {
  const kept = useRef<KeptPage>(undefined);
  useEffect(() => {
    if (!rows.length && !loading && kept.current) kept.current.cleared = true;
  }, [rows, loading]);
  return kept;
}

/**
 * Says which page a grid that pages its own rows is on after they, or what it
 * does with them, changed; TanStack alone would go to page one every time.
 * Rendered next to the pager. In order:
 * 1. the grid's own sorting, filters or grouping changed: page one;
 * 2. new rows together with a new page in the address: the address's page;
 * 3. new rows that are not nearly the same: page one;
 * 4. a page past the last one: the last one.
 */
export function KeepPage<TData>({
  kept,
  table,
  rows,
  own,
  getRowId,
  readsAddress,
  pagerFollows,
  prefix,
  gridQuery,
}: {
  kept: RefObject<KeptPage | undefined>;
  table: Table<TData>;
  rows: TData[];
  own: unknown[];
  getRowId?: GetRowId<TData>;
  /** Off for `urlState: "none"`, whose page is in no address. */
  readsAddress: boolean;
  /** A default grid's pager moves the table to the address's page itself. */
  pagerFollows: boolean;
  prefix?: string;
  /** The address as the grid reads it, where it does: the two must agree. */
  gridQuery?: string;
}) {
  const ownQuery = useSearchParams()?.toString() ?? "";
  const urlQuery = gridQuery ?? ownQuery;

  // Before paint, so that no other page shows for a moment.
  useLayoutEffect(() => {
    const before = kept.current;
    if (!before && !rows.length) return;
    const named = readUrlPage(new URLSearchParams(urlQuery), prefix);
    const address = readsAddress
      ? `${named.skipCount}/${named.maxResultCount}`
      : "";
    const { pagination } = table.getState();
    const { pageIndex, pageSize } = pagination;
    const last = table.getPageCount() - 1;
    let target = last < 0 ? pageIndex : Math.min(pageIndex, last);
    let leftToPager = false;
    const ownChanged = Boolean(
      before && own.some((value, i) => !Object.is(value, before.own[i])),
    );
    if (before) {
      if (ownChanged) {
        target = 0;
      } else if (rows !== before.rows) {
        if (address !== before.address) {
          leftToPager =
            pagerFollows &&
            Math.floor(named.skipCount / pageSize) !== pageIndex;
        } else if (
          pageIndex > 0 &&
          (before.cleared ||
            !nearlySameRows(
              before.rows as TData[],
              rows,
              getRowId,
              before.getRowId as GetRowId<TData> | undefined,
            ))
        ) {
          target = 0;
        }
      }
    }
    // Once per page, rows and address: not again in StrictMode's second run,
    // nor when an address that did not take the move shows the old page again.
    // An own change always moves; without an address, another page ends it.
    const page = `${pageIndex}/${pageSize}`;
    let moved = before?.moved?.urlQuery === urlQuery ? before.moved : undefined;
    if (!readsAddress && moved?.page !== page) moved = undefined;
    const done = !ownChanged && moved?.rows === rows && moved.page === page;
    const move = !done && (leftToPager || target !== pageIndex);
    if (move) moved = { rows, urlQuery, page };
    // Recorded before the move, which renders at once.
    kept.current = {
      rows,
      getRowId,
      own,
      address: rows.length || !before ? address : before.address,
      moved,
    };
    if (move && !leftToPager) table.setPageIndex(target);
  });

  return null;
}
