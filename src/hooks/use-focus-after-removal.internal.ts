"use client";

import * as React from "react";

const DIALOG = '[role="dialog"], [role="alertdialog"]';
/** The confirm dialog. It stays in the page until its exit animation ends. */
const CONFIRM = '[data-slot="alert-dialog-content"]';

/** Focus is on the page's body, or on the drawer around `place`, where Radix puts it when its element goes. */
function isFocusLost(place: HTMLElement): boolean {
  const active = document.activeElement;
  return (
    !active || active === document.body || active === place.closest(DIALOG)
  );
}

/**
 * Moves focus when an item of a list is really gone, and only if focus was lost
 * with it: to the next item's button, else to the one before, else to
 * `fallback`. The item can go long after the confirm dialog has closed, or
 * before the end of its exit animation.
 *
 * Call `start` when the removal is confirmed and `cancel` when it failed.
 * `isRemoving` is true from the first to the item's end.
 */
export function useFocusAfterRemoval({
  ids,
  buttonAt,
  fallback,
}: {
  /** The items on screen, in order. */
  ids: readonly string[];
  /** The remove button of the item at this place. */
  buttonAt: (index: number) => HTMLElement | null | undefined;
  fallback?: React.RefObject<HTMLElement | null>;
}) {
  /** What is being removed, with the list as it was. */
  const removals = React.useRef(new Map<string, readonly string[]>());

  // On every render: it does nothing unless a removed item has gone.
  React.useLayoutEffect(() => {
    const gone = [...removals.current.keys()].filter((id) => !ids.includes(id));
    const last = gone.at(-1);
    if (last === undefined) return;

    const moveFocus = () => {
      const before = removals.current.get(last) ?? [];
      for (const id of gone) removals.current.delete(id);
      const place = before.indexOf(last);
      const neighbour = [
        ...before.slice(place + 1),
        ...before.slice(0, place).reverse(),
      ].find((id) => ids.includes(id));
      const target =
        (neighbour === undefined ? null : buttonAt(ids.indexOf(neighbour))) ??
        fallback?.current;
      if (target && isFocusLost(target)) target.focus();
    };

    if (!document.querySelector(CONFIRM)) {
      moveFocus();
      return;
    }
    const observer = new MutationObserver(() => {
      if (document.querySelector(CONFIRM)) return;
      observer.disconnect();
      moveFocus();
    });
    observer.observe(document.body, { childList: true });
    return () => observer.disconnect();
  });

  return {
    isRemoving: (id: string) => removals.current.has(id),
    start: (id: string) => void removals.current.set(id, ids),
    cancel: (id: string) => void removals.current.delete(id),
  };
}
