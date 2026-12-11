"use client";

import {
  useCallback,
  useState,
  useTransition,
  type TransitionStartFunction,
} from "react";

export type ListTransition = {
  /** Any action is still running, a row action or a side action: what disables the page's buttons. */
  pending: boolean;
  /**
   * A read or write that replaces the rows is still running: what a grid's `config.loading` takes,
   * so `MasterDataGrid` keeps the rows and dims them.
   */
  reloading: boolean;
  /**
   * Start a read or write whose answer replaces the rows (a filter, a sort, a page, a refresh, a
   * delete). Call it from an event, an effect or after an `await`, never synchronously inside
   * another transition's callback: there the count's rise would join that transition, and the rows
   * would not dim for this action (the count still returns to 0).
   */
  startRows: TransitionStartFunction;
  /**
   * Start an action that leaves the rows as they are (a connection test, an export, a background
   * poll). It sets `pending` and never `reloading`.
   */
  startSide: TransitionStartFunction;
};

/**
 * One list's actions in one transition, with two flags: `pending` for the buttons and `reloading`
 * for the rows.
 *
 * ```tsx
 * const { pending, reloading, startRows, startSide } = useListTransition();
 * <Button disabled={pending} onClick={() => startSide(testConnection)}>Test</Button>
 * <MasterDataGrid data={rows} config={{ loading: reloading }} />
 * ```
 *
 * Why not a second `useTransition` for the side actions: React runs async actions that overlap as
 * one, so every transition's pending flag holds until the last of them ends. A list read that had
 * landed would stay dimmed for as long as a side action ran beside it. `reloading` counts the row
 * actions still running instead.
 *
 * Where the count changes is the point. It goes up before the transition starts, as an ordinary
 * update: one made inside the action would join the transition and show only when every overlapping
 * action had ended. It goes down once the awaited action has settled, which is after an `await` and
 * so outside the transition: it lands with the rows the action set and does not wait for the other
 * actions. A plain function that throws before its first `await` brings the count down inside the
 * transition instead, so it ends with the last overlapping action.
 *
 * Each action should catch its own errors. One that throws or rejects goes to the nearest error
 * boundary, as with any transition; the count still returns.
 */
export function useListTransition(): ListTransition {
  const [pending, start] = useTransition();
  const [rowActions, setRowActions] = useState(0);
  const startRows = useCallback<TransitionStartFunction>((action) => {
    setRowActions((count) => count + 1);
    start(async () => {
      try {
        await action();
      } finally {
        setRowActions((count) => count - 1);
      }
    });
  }, []);
  return { pending, reloading: rowActions > 0, startRows, startSide: start };
}
