"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState, type RefObject } from "react";
import { readUrlPage } from "../utils/grid-url-params";
import { effectiveQuery, type PendingWrites } from "../utils/pending-writes";

/**
 * Makes `move` once for `moveKey`, also in StrictMode. Rendered only while the
 * grid is on an empty page past the last one. The grid keeps `moved`, so that
 * this part coming back can't repeat a move, and clears it when rows show.
 */
export function LeaveEmptyPage({
  moved,
  moveKey,
  move,
}: {
  moved: RefObject<string | undefined>;
  moveKey: string;
  move: () => void;
}) {
  useEffect(() => {
    if (moved.current === moveKey) return;
    moved.current = moveKey;
    move();
  }, [moved, moveKey, move]);
  return null;
}

type AddressPageProps = Parameters<typeof ReadEmptyAddressPage>[0];

/**
 * LeaveEmptyPage for a default grid, which reads the page from the URL itself:
 * with `emptyComponent` no pager has given the table that page. It waits for
 * mount for two reasons: prerendering an empty grid then needs no Suspense
 * boundary, and the pager has by then let go of the address's page, so the
 * first Next and later links still work after the move.
 */
export function LeaveEmptyAddressPage(props: AddressPageProps) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted ? <ReadEmptyAddressPage {...props} /> : null;
}

function ReadEmptyAddressPage({
  moved,
  rowCount,
  sizeLeftOut,
  tablePageSize,
  pending,
  move,
}: {
  moved: RefObject<string | undefined>;
  rowCount: number;
  sizeLeftOut: number;
  tablePageSize: number;
  pending: PendingWrites | null;
  move: (
    lastPage: { pageIndex: number; pageSize: number },
    pathname: string,
    urlQuery: string,
  ) => void;
}) {
  const pathname = usePathname();
  const urlQuery = useSearchParams()?.toString() ?? "";
  const named = readUrlPage(
    new URLSearchParams(effectiveQuery(pending, urlQuery)),
  );
  // As Pagination reads it.
  const pageSize =
    named.maxResultCount ?? (named.skipCount > 0 ? sizeLeftOut : tablePageSize);
  const pageIndex = Math.floor(named.skipCount / pageSize);
  const lastPage = Math.ceil(rowCount / pageSize) - 1;
  if (pageIndex <= lastPage) return null;
  return (
    <LeaveEmptyPage
      moved={moved}
      moveKey={`${urlQuery}|${pageIndex}|${rowCount}`}
      move={() => move({ pageIndex: lastPage, pageSize }, pathname, urlQuery)}
    />
  );
}
