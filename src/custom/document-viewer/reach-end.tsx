"use client";

import { createContext, ReactNode, useContext, useEffect, useRef } from "react";

/** What a renderer calls once the end of its document has been in view. */
export type ReportReachEnd = () => void;

const ReachEndContext = createContext<ReportReachEnd | undefined>(undefined);

/**
 * Hands the "end reached" callback of `DocumentViewer` to its renderers. It is
 * `undefined` when the app did not ask for the event, and then a renderer adds
 * no marker and no observer. Use the provider directly if you render the PDF
 * renderer yourself.
 */
export function ReachEndProvider({
  value,
  children,
}: {
  value?: ReportReachEnd;
  children?: ReactNode;
}) {
  return (
    <ReachEndContext.Provider value={value}>
      {children}
    </ReachEndContext.Provider>
  );
}

export function useReachEnd(): ReportReachEnd | undefined {
  return useContext(ReachEndContext);
}

/**
 * A 1px marker for the end of a scrolling document. While `armed`, the first
 * time any part of it is visible, `onReach` is called once and the observer
 * stops. The browser clips the marker by every scrolling ancestor, so it counts
 * only when the person can see it inside the viewer.
 *
 * Arm it only when the document has its real size: a page that is still
 * loading is nearly empty, and the marker under it would count at once.
 *
 * Where there is no `IntersectionObserver` the end cannot be seen, so it is
 * reported as soon as the marker is armed.
 */
export function ReachEndMarker({
  armed,
  onReach,
}: {
  armed: boolean;
  onReach: ReportReachEnd;
}) {
  const marker = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const target = marker.current;
    if (!armed || !target) return;
    if (typeof IntersectionObserver === "undefined") {
      onReach();
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      onReach();
    });
    observer.observe(target);
    return () => observer.disconnect();
  }, [armed, onReach]);

  return (
    <div
      aria-hidden="true"
      className="h-px shrink-0"
      data-slot="document-viewer-end"
      ref={marker}
    />
  );
}
