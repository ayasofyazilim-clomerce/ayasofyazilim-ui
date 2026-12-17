"use client";

import { useSearchParams } from "next/navigation";
import { useEffect } from "react";
import type { AddressWrites } from "../context/address-writes";

/**
 * Ends the grid's address writes as they land. Rendered only while one is in
 * flight, also when the skeleton or `emptyComponent` hides the filters: a write
 * that landed unseen would otherwise come back to life on Back.
 */
export function SettleAddressWrites({
  settle,
}: {
  settle: AddressWrites["settle"];
}) {
  const urlQuery = useSearchParams()?.toString() ?? "";
  useEffect(() => settle(urlQuery), [settle, urlQuery]);
  return null;
}
