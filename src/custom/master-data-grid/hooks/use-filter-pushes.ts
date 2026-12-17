"use client";

import { useCallback, useRef, useState } from "react";
import type { FilterPushes } from "../context/filter-pushes";
import {
  addPush,
  settlePushes,
  type PendingPushes,
} from "../utils/pending-pushes";

/** Holds the filter queries pushed and not yet in the address. */
export function useFilterPushes(): FilterPushes {
  // Render reads the state. The ref is for a second write in the same tick.
  const [pending, setPending] = useState<PendingPushes | null>(null);
  const pendingRef = useRef<PendingPushes | null>(null);
  const [resetCount, setResetCount] = useState(0);

  const set = useCallback((next: PendingPushes | null) => {
    pendingRef.current = next;
    setPending(next);
  }, []);
  const getPending = useCallback(() => pendingRef.current, []);
  const record = useCallback(
    (urlQuery: string, query: string) =>
      set(addPush(pendingRef.current, urlQuery, query)),
    [set],
  );
  const settle = useCallback(
    (urlQuery: string) => {
      const next = settlePushes(pendingRef.current, urlQuery);
      if (next !== pendingRef.current) set(next);
    },
    [set],
  );
  const notifyReset = useCallback(() => setResetCount((n) => n + 1), []);

  return { pending, getPending, record, settle, resetCount, notifyReset };
}
