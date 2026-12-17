/**
 * The last query a grid wrote to the address (its filters or its page) that is
 * not there yet. `useSearchParams` does not advance until a navigation commits,
 * which on a server-paged grid means a round-trip to the backend.
 *
 * One write is enough: the router drops a navigation that a newer one
 * overtakes, so only the last can still land.
 */
export interface PendingWrites {
  /** The address's query when it was written. */
  from: string;
  query: string;
  /** It adds a history entry (`push`), rather than replacing the current one. */
  adds: boolean;
}

/**
 * What is left of `pending` while the address holds `urlQuery`: nothing once
 * the address has moved, whether the write landed or Back or a link went
 * elsewhere, since what is in the address wins over a stale optimistic value.
 * Nothing either for a write back to where the address already is, which moves
 * nothing and so would never land.
 */
export function settleWrites(
  pending: PendingWrites | null,
  urlQuery: string,
): PendingWrites | null {
  return pending?.from === urlQuery && pending.query !== urlQuery
    ? pending
    : null;
}

/** The query as it will be once the write in flight has landed. */
export function effectiveQuery(
  pending: PendingWrites | null,
  urlQuery: string,
): string {
  return settleWrites(pending, urlQuery)?.query ?? urlQuery;
}

/**
 * The write of `query`, made while the address held `urlQuery`. A replace that
 * overtakes a push has to add the entry itself: the push is dropped, and
 * without its entry Back would skip the page the user was on.
 */
export function addWrite(
  pending: PendingWrites | null,
  urlQuery: string,
  query: string,
  replace = false,
): PendingWrites {
  const overtaken = settleWrites(pending, urlQuery);
  return {
    from: urlQuery,
    query,
    adds: !replace || Boolean(overtaken?.adds),
  };
}
