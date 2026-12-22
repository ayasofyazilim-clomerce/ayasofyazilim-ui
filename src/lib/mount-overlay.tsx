"use client";

import * as React from "react";
import { createRoot } from "react-dom/client";

import { TooltipProvider } from "@ayasofyazilim-clomerce/ui/components/tooltip";
import { shieldFromModalLayer } from "@ayasofyazilim-clomerce/ui/lib/modal-layer";

export interface MountOverlayOptions {
  /**
   * Keep a modal layer that is open (a dialog, a drawer) from treating the overlay as outside of itself: pressing the
   * overlay does not close the layer, the layer's focus trap does not pull focus away from it, and its scroll lock does
   * not cancel the wheel in it. It acts only while such a layer is open; with none, the overlay behaves as without the
   * option. Off by default, for an overlay that is a layer of its own. See `shieldFromModalLayer` in `lib/modal-layer`:
   * the page's own `focusout` handlers (React's `onBlur`) do not run when focus moves from the layer into the overlay.
   */
  shield?: boolean;
}

/** What React does with an uncaught render error by default: the page's error report, or the console without one. */
function reportRenderError(error: unknown) {
  if (typeof reportError === "function") reportError(error);
  else console.error(error);
}

/**
 * Shows something over the page and waits for it to finish. It is how a tool that returns a promise (a screen capture,
 * an editor) puts a dialog on the screen without being part of the app's tree.
 *
 * `render` gets `done`; the first call to it takes the overlay away and then resolves the promise with its value. The
 * overlay has none of the app's providers, so it must get everything as props; the theme comes from the classes on
 * `<html>`, as it does for any portal.
 *
 * If the overlay throws while it renders, the error is reported as React would have reported it, the overlay is taken
 * away and the promise rejects with it, so the caller is never left waiting for something that is no longer there.
 */
export function mountOverlay<T>(
  render: (done: (value: T) => void) => React.ReactNode,
  options: MountOverlayOptions = {}
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const container = document.createElement("div");
    container.dataset.slot = "mounted-overlay";
    document.body.appendChild(container);
    // React listens for the overlay's events on this container, so the shield is on it too, after React's own.
    const unshield = options.shield ? shieldFromModalLayer(container, { whileLayerOpen: true }) : null;
    let finished = false;
    // The promise settles once the overlay is gone, not when it finishes: a caller that frees what the overlay drew
    // from (a canvas) or brings its own dialog back must not do it while the overlay can still render.
    const takeAway = (settle: () => void) => {
      // Not inside the render that finished it: React cannot unmount a root while it is rendering.
      setTimeout(() => {
        try {
          root.unmount();
        } finally {
          // However the cleanup of the overlay ends, it is out of the page and the caller hears about it.
          unshield?.();
          container.remove();
          settle();
        }
      }, 0);
    };
    const root = createRoot(container, {
      // An error unmounts the tree by itself. This reports it (React's own report is replaced by this handler), also
      // when the overlay had already finished, and, if it had not, settles the promise and removes the container.
      onUncaughtError: (error) => {
        reportRenderError(error);
        if (finished) return;
        finished = true;
        takeAway(() => reject(error));
      },
    });
    const done = (value: T) => {
      if (finished) return;
      finished = true;
      takeAway(() => resolve(value));
    };
    root.render(<TooltipProvider>{render(done)}</TooltipProvider>);
  });
}
