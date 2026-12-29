"use client";

import { defaultFilter, useCommandState } from "cmdk";
import * as React from "react";

/**
 * Put it on every element around app content inside a `Command`. cmdk picks the
 * marked item on `Enter` and prevents the default, so a focused link or button
 * would not work. Only `Enter` stops here: Radix needs `Tab` for its focus loop.
 */
export function keepEnterFromCommand(event: React.KeyboardEvent) {
  if (event.key !== "Enter") return;
  const control = (event.target as Element).closest("a[href],button");
  if (control && event.currentTarget.contains(control)) event.stopPropagation();
}

/**
 * The "nothing found" state, below the list so that it may hold a link and is
 * announced. The status element is always there; the content is not.
 */
export function CommandEmptyStatus({
  id,
  noItems,
  otherItems = [],
  content,
}: {
  id: string;
  /** The app gave no item to list. */
  noItems: boolean;
  /** Values of the list's items that are not the app's, such as "Close". */
  otherItems?: string[];
  content: React.ReactNode | ((search: string) => React.ReactNode);
}) {
  const search = useCommandState((state) => state.search);
  const count = useCommandState((state) => state.filtered.count);
  // Without a search, cmdk's count is still 0 on the first render.
  const empty = search
    ? count ===
      // cmdk trims an item's value before it filters.
      otherItems.filter((item) => defaultFilter!(item.trim(), search) > 0)
        .length
    : noItems;

  return (
    <div id={id} role="status" onKeyDown={keepEnterFromCommand}>
      {empty && (
        <div data-slot="command-empty" className="py-6 text-center text-sm">
          {typeof content === "function" ? content(search.trim()) : content}
        </div>
      )}
    </div>
  );
}
