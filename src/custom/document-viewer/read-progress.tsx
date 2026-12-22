"use client";

import {
  createContext,
  ReactNode,
  RefObject,
  useContext,
  useEffect,
} from "react";

/**
 * What a renderer calls when the furthest page that has been on screen moves
 * on: that page's number, and how many pages the document has.
 */
export type ReportReadProgress = (
  furthestPage: number,
  pageCount: number
) => void;

const ReadProgressContext = createContext<ReportReadProgress | undefined>(
  undefined
);

/**
 * Hands the "read progress" callback of `DocumentViewer` to its renderers. It
 * is `undefined` when the app did not ask for it, and then a renderer observes
 * nothing. Use the provider directly if you render the PDF renderer yourself.
 */
export function ReadProgressProvider({
  value,
  children,
}: {
  value?: ReportReadProgress;
  children?: ReactNode;
}) {
  return (
    <ReadProgressContext.Provider value={value}>
      {children}
    </ReadProgressContext.Provider>
  );
}

export function useReadProgress(): ReportReadProgress | undefined {
  return useContext(ReadProgressContext);
}

/**
 * One step per percent: the browser calls back each time the share of a page
 * that shows crosses one, so a page much taller than the viewer is noticed when
 * it fills the viewer (a few percent of the page), not only at half of it.
 */
const THRESHOLDS = Array.from({ length: 101 }, (_, step) => step / 100);

/**
 * A page is on screen when at least half of it shows, or when it shows at least
 * half of the viewer (`viewerHeight`): a page taller than the viewer, at high
 * zoom, can never show half of itself. A page that only touches the edge of the
 * viewer does not count.
 */
export function showsPage(
  entry: IntersectionObserverEntry,
  viewerHeight: number
): boolean {
  if (!entry.isIntersecting) return false;
  if (entry.intersectionRatio >= 0.5) return true;
  const height = entry.intersectionRect.height;
  return height > 0 && viewerHeight > 0 && height >= viewerHeight / 2;
}

/** The values of `overflow-y` that make a box clip what is inside it. */
const CLIPS = /^(auto|scroll|overlay|hidden|clip)$/;

/**
 * The boxes that clip the pages: every ancestor of `column` whose vertical
 * overflow clips (the viewer's scroll box, and any scroller around it).
 */
function clippingAncestors(column: HTMLElement): HTMLElement[] {
  const boxes: HTMLElement[] = [];
  for (
    let box = column.parentElement;
    box && box !== document.documentElement;
    box = box.parentElement
  ) {
    if (CLIPS.test(getComputedStyle(box).overflowY)) boxes.push(box);
  }
  return boxes;
}

/**
 * How tall the viewer is: the smaller of the browser window and every box that
 * clips the pages. It is the height the viewer can show at most, so it does not
 * change as the page scrolls (a viewer that is half out of the window still
 * counts as the whole of it), and it is the window's for a viewer that grows to
 * fit its pages.
 */
function viewerHeightOf(clips: HTMLElement[]): number {
  return Math.min(window.innerHeight, ...clips.map((box) => box.clientHeight));
}

/**
 * Watches the pages (`[data-page-number]`) inside `pages` and reports the
 * furthest one that has been on screen, each time it moves on. Renders nothing.
 *
 * Arm it only when the document has its real size: a page that is still
 * loading is nearly empty, and every page would count at once. Where there is
 * no `IntersectionObserver` the pages cannot be seen, so the last page is
 * reported as soon as it is armed.
 */
export function ReadProgressObserver({
  pages,
  armed,
  pageCount,
  onProgress,
}: {
  pages: RefObject<HTMLElement | null>;
  armed: boolean;
  pageCount: number;
  onProgress: ReportReadProgress;
}) {
  useEffect(() => {
    const column = pages.current;
    if (!armed || !column) return;
    if (typeof IntersectionObserver === "undefined") {
      onProgress(pageCount, pageCount);
      return;
    }
    let furthest = 0;
    const clips = clippingAncestors(column);
    const observer = new IntersectionObserver(
      (entries) => {
        const viewerHeight = viewerHeightOf(clips);
        let next = furthest;
        for (const entry of entries) {
          const pageNumber = Number(
            (entry.target as HTMLElement).dataset.pageNumber
          );
          if (pageNumber > next && showsPage(entry, viewerHeight)) {
            next = pageNumber;
          }
        }
        if (next > furthest) {
          furthest = next;
          onProgress(furthest, pageCount);
        }
      },
      // No root, as for the end marker: the browser clips the pages by every
      // scroller around them and by the window, so only what a person can see counts.
      { threshold: THRESHOLDS }
    );
    column
      .querySelectorAll<HTMLElement>("[data-page-number]")
      .forEach((page) => observer.observe(page));
    return () => observer.disconnect();
  }, [armed, pageCount, onProgress, pages]);

  return null;
}
