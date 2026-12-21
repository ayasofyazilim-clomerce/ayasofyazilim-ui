"use client";

import * as React from "react";

import {
  findTopModalLayer,
  layerZIndex,
} from "@ayasofyazilim-clomerce/ui/lib/modal-layer";

export interface TopModalLayer {
  /** The layer's content element: put what must stay usable inside it. */
  element: HTMLElement;
  /** The layer's `z-index`, so something that has to sit above it can be given the next one. */
  zIndex: number;
  /** Changes when another layer is on top, so a component can start afresh above it. */
  key: number;
}

let layerCount = 0;
const layerKeys = new WeakMap<Element, number>();
function keyOf(element: Element): number {
  let key = layerKeys.get(element);
  if (key === undefined) {
    layerCount += 1;
    key = layerCount;
    layerKeys.set(element, key);
  }
  return key;
}

/**
 * The modal layer that is on top right now (see `lib/modal-layer`), kept up to date as layers open and close. `null` on
 * the server, on the first render, and while the page itself is live. `enabled: false` turns it off, with nothing
 * watched.
 *
 * It watches the children of `body` (where the layers of the library's components are put) and the open state of the
 * layer it found. A layer rendered somewhere else than `body` is found when something at `body` changes.
 *
 * `ignore` leaves a layer out, for a component that is itself a layer and must not join itself.
 */
export function useTopModalLayer(
  enabled = true,
  ignore?: (layer: HTMLElement) => boolean
): TopModalLayer | null {
  const [layer, setLayer] = React.useState<TopModalLayer | null>(null);
  const ignoreRef = React.useRef(ignore);
  React.useEffect(() => {
    ignoreRef.current = ignore;
  });

  React.useEffect(() => {
    if (!enabled || typeof MutationObserver === "undefined") {
      setLayer(null);
      return undefined;
    }
    let watched: HTMLElement | null = null;
    const stateObserver = new MutationObserver(() => update());
    function update() {
      const element = findTopModalLayer(document, ignoreRef.current);
      if (element !== watched) {
        stateObserver.disconnect();
        watched = element;
        if (element) {
          stateObserver.observe(element, {
            attributes: true,
            attributeFilter: ["data-state", "open"],
          });
        }
      }
      setLayer((held) =>
        held?.element === element
          ? held
          : element
            ? {
                element,
                zIndex: layerZIndex(element),
                key: keyOf(element),
              }
            : null
      );
    }
    const bodyObserver = new MutationObserver(update);
    bodyObserver.observe(document.body, { childList: true });
    update();
    return () => {
      bodyObserver.disconnect();
      stateObserver.disconnect();
    };
  }, [enabled]);

  return enabled ? layer : null;
}
