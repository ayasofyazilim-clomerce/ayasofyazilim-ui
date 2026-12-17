"use client";

import { useSearchParams } from "next/navigation";
import { useEffect } from "react";
import type { FilterPushes } from "../../context/filter-pushes";

/**
 * Ends the grid's filter pushes as they land. Rendered only while one is in
 * flight, also when the skeleton or `emptyComponent` hides the filters: a push
 * that landed unseen would otherwise come back to life on Back.
 */
export function SettleFilterPushes({
  settle,
}: {
  settle: FilterPushes["settle"];
}) {
  const urlQuery = useSearchParams()?.toString() ?? "";
  useEffect(() => settle(urlQuery), [settle, urlQuery]);
  return null;
}
