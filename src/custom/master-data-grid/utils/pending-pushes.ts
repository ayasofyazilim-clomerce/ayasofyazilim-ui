/**
 * The queries a grid pushed that are not in the address yet. `useSearchParams`
 * does not advance until a navigation commits, which on a server-paged grid
 * means a round-trip to the backend.
 */
export interface PendingPushes {
  /** The address's query when the first of `sent` was pushed. */
  from: string;
  /** The pushed queries, oldest first. Never empty. */
  sent: string[];
}

/**
 * What is left of `pending` once the address holds `urlQuery`. The address at
 * the last push ends it, and at an earlier one drops the pushes up to there. A
 * query that was never pushed (Back, a link, paging) ends it too: whatever
 * landed wins over a stale optimistic value.
 */
export function settlePushes(
  pending: PendingPushes | null,
  urlQuery: string,
): PendingPushes | null {
  if (!pending) return null;
  const landed = pending.sent.lastIndexOf(urlQuery);
  if (landed === pending.sent.length - 1) return null;
  if (landed >= 0) {
    return { from: urlQuery, sent: pending.sent.slice(landed + 1) };
  }
  return urlQuery === pending.from ? pending : null;
}

/** The query as it will be once the pushes in flight have landed. */
export function effectiveQuery(
  pending: PendingPushes | null,
  urlQuery: string,
): string {
  return settlePushes(pending, urlQuery)?.sent.at(-1) ?? urlQuery;
}

/** `pending` with one more push, made while the address held `urlQuery`. */
export function addPush(
  pending: PendingPushes | null,
  urlQuery: string,
  query: string,
): PendingPushes {
  const current = settlePushes(pending, urlQuery) ?? {
    from: urlQuery,
    sent: [],
  };
  return { from: current.from, sent: [...current.sent, query] };
}
