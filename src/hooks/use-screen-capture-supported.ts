"use client";

import { useSyncExternalStore } from "react";

import { isScreenCaptureSupported } from "@ayasofyazilim-clomerce/ui/lib/screen-capture";

const subscribe = () => () => {};

/**
 * Whether this browser can capture the screen. `false` on the server and while a server-rendered page hydrates, then
 * the real answer, so the toolbar is the same on the server and in the first client render. Use it to decide whether to
 * pass a Snip tool.
 */
export function useScreenCaptureSupported(): boolean {
  return useSyncExternalStore(subscribe, isScreenCaptureSupported, () => false);
}
