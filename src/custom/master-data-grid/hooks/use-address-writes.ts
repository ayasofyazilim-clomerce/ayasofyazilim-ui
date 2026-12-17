"use client";

import { useCallback, useRef, useState } from "react";
import type { AddressWrites } from "../context/address-writes";
import {
  addWrite,
  settleWrites,
  type PendingWrites,
} from "../utils/pending-writes";

/** Holds what a grid wrote to the address and has not seen land yet. */
export function useAddressWrites(): AddressWrites {
  // Render reads the state. The ref is for a second write in the same tick.
  const [pending, setPending] = useState<PendingWrites | null>(null);
  const pendingRef = useRef<PendingWrites | null>(null);
  const syncedPage = useRef<string | null>(null);
  const [resetCount, setResetCount] = useState(0);

  const set = useCallback((next: PendingWrites | null) => {
    pendingRef.current = next;
    setPending(next);
  }, []);
  const getPending = useCallback(() => pendingRef.current, []);
  const record = useCallback<AddressWrites["record"]>(
    (urlQuery, query, options) => {
      const next = addWrite(
        pendingRef.current,
        urlQuery,
        query,
        options?.replace,
      );
      // A write back to where the address is (a change undone before it landed)
      // moves nothing, so no landing would ever end it.
      set(settleWrites(next, urlQuery));
      return next.sent.at(-1)?.adds ? undefined : { replace: true };
    },
    [set],
  );
  const settle = useCallback(
    (urlQuery: string) => {
      const next = settleWrites(pendingRef.current, urlQuery);
      if (next !== pendingRef.current) set(next);
    },
    [set],
  );
  const notifyReset = useCallback(() => setResetCount((n) => n + 1), []);

  return {
    pending,
    getPending,
    record,
    settle,
    syncedPage,
    resetCount,
    notifyReset,
  };
}
