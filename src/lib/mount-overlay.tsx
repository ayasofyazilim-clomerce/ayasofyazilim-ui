"use client";

import * as React from "react";
import { createRoot } from "react-dom/client";

import { TooltipProvider } from "@ayasofyazilim-clomerce/ui/components/tooltip";

/**
 * Shows something over the page and waits for it to finish. It is how a tool that returns a promise (a screen capture,
 * an editor) puts a dialog on the screen without being part of the app's tree.
 *
 * `render` gets `done`; the first call to it resolves the promise with its value and takes the overlay away. The
 * overlay has none of the app's providers, so it must get everything as props; the theme comes from the classes on
 * `<html>`, as it does for any portal.
 */
export function mountOverlay<T>(
  render: (done: (value: T) => void) => React.ReactNode
): Promise<T> {
  return new Promise<T>((resolve) => {
    const container = document.createElement("div");
    container.dataset.slot = "mounted-overlay";
    document.body.appendChild(container);
    const root = createRoot(container);
    let finished = false;
    const done = (value: T) => {
      if (finished) return;
      finished = true;
      resolve(value);
      // Not inside the render that called `done`: React cannot unmount a root while it is rendering.
      setTimeout(() => {
        root.unmount();
        container.remove();
      }, 0);
    };
    root.render(<TooltipProvider>{render(done)}</TooltipProvider>);
  });
}
