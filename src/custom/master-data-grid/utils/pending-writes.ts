/** One query a grid wrote to the address: its filters or its page. */
export interface AddressWrite {
  query: string;
  /** It adds a history entry (`push`), rather than replacing the current one. */
  adds: boolean;
}

/**
 * The queries a grid wrote that are not in the address yet. `useSearchParams`
 * does not advance until a navigation commits, which on a server-paged grid
 * means a round-trip to the backend.
 */
export interface PendingWrites {
  /** The address's query when the first of `sent` was written. */
  from: string;
  /** The writes in flight, oldest first. Never empty. */
  sent: AddressWrite[];
}

/**
 * What is left of `pending` once the address holds `urlQuery`. The address at
 * the last write ends it, and at an earlier one drops the writes up to there. A
 * query the grid never wrote (Back, a link) ends it too: whatever landed wins
 * over a stale optimistic value.
 */
export function settleWrites(
  pending: PendingWrites | null,
  urlQuery: string,
): PendingWrites | null {
  if (!pending) return null;
  const landed = pending.sent.map(({ query }) => query).lastIndexOf(urlQuery);
  if (landed === pending.sent.length - 1) return null;
  if (landed >= 0) {
    return { from: urlQuery, sent: pending.sent.slice(landed + 1) };
  }
  return urlQuery === pending.from ? pending : null;
}

/** The query as it will be once the writes in flight have landed. */
export function effectiveQuery(
  pending: PendingWrites | null,
  urlQuery: string,
): string {
  return settleWrites(pending, urlQuery)?.sent.at(-1)?.query ?? urlQuery;
}

/**
 * `pending` with one more write, made while the address held `urlQuery`. The
 * router drops a navigation that a newer one overtakes, so a replace that
 * overtakes a push has to add the entry itself: without it Back would skip the
 * page the user was on.
 */
export function addWrite(
  pending: PendingWrites | null,
  urlQuery: string,
  query: string,
  replace = false,
): PendingWrites {
  const current = settleWrites(pending, urlQuery);
  const sent = current?.sent ?? [];
  const adds = !replace || sent.some((write) => write.adds);
  return {
    from: current?.from ?? urlQuery,
    sent: [...sent, { query, adds }],
  };
}
