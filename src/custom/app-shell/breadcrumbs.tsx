"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import {
  breadcrumbTrail,
  type BreadcrumbSegmentTitle,
  type BreadcrumbTrailOptions,
} from "./breadcrumb-trail";
import type { AppShellBreadcrumb, AppShellNavGroup } from "./types";

export type { BreadcrumbSegmentTitle } from "./breadcrumb-trail";

export type BreadcrumbsLabels = {
  /** The first crumb. Default "Home". */
  home?: string;
};

export type BreadcrumbsProviderProps = Pick<
  BreadcrumbTrailOptions,
  "nav" | "rootPath" | "segmentLabels" | "itemPath" | "isIdSegment"
> & {
  labels?: BreadcrumbsLabels;
  children: React.ReactNode;
};

type BreadcrumbsContextValue = {
  breadcrumbs: AppShellBreadcrumb[];
  setSegmentTitle: (title: BreadcrumbSegmentTitle) => void;
};

const BreadcrumbsContext = React.createContext<
  BreadcrumbsContextValue | undefined
>(undefined);

/**
 * Builds the breadcrumb trail from the nav and the current path. Titles that
 * pages set with `BreadcrumbTitle` are kept by segment for as long as the
 * provider is mounted, so a record's name survives on its child pages.
 */
export function BreadcrumbsProvider({
  nav,
  rootPath,
  segmentLabels,
  itemPath,
  isIdSegment,
  labels,
  children,
}: BreadcrumbsProviderProps): React.JSX.Element {
  const pathname = usePathname();
  const [titles, setTitles] = React.useState<
    ReadonlyMap<string, BreadcrumbSegmentTitle>
  >(() => new Map());
  // The first render, on the server and while hydrating, runs before any page
  // has set its titles, so an id segment keeps a placeholder crumb: the trail
  // is the same HTML on the server and the client, and it does not lose a
  // step and then gain it. Once mounted, an id segment no page names is left
  // out again.
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => {
    // On a hard load the response may still be streaming: a page under a
    // loading boundary has not reached the client yet, and its title would
    // come after the placeholder was dropped. The document is complete once
    // everything the server sent has arrived, so wait for that.
    if (document.readyState === "complete") {
      setMounted(true);
      return;
    }
    const onLoad = () => setMounted(true);
    window.addEventListener("load", onLoad, { once: true });
    return () => window.removeEventListener("load", onLoad);
  }, []);

  const setSegmentTitle = React.useCallback(
    (title: BreadcrumbSegmentTitle) => {
      setTitles((previous) => {
        const known = previous.get(title.segment);
        if (known?.title === title.title && known.href === title.href) {
          return previous;
        }
        const next = new Map(previous);
        next.set(title.segment, title);
        return next;
      });
    },
    []
  );

  const breadcrumbs = React.useMemo(
    () =>
      breadcrumbTrail({
        pathname: pathname ?? "/",
        nav,
        rootPath,
        segmentLabels,
        titles,
        itemPath,
        isIdSegment,
        homeLabel: labels?.home,
        pendingIds: !mounted,
      }),
    [
      pathname,
      nav,
      rootPath,
      segmentLabels,
      titles,
      itemPath,
      isIdSegment,
      labels?.home,
      mounted,
    ]
  );

  const value = React.useMemo(
    () => ({ breadcrumbs, setSegmentTitle }),
    [breadcrumbs, setSegmentTitle]
  );

  return (
    <BreadcrumbsContext.Provider value={value}>
      {children}
    </BreadcrumbsContext.Provider>
  );
}

/** The trail and the setter for page titles. Must be used inside `BreadcrumbsProvider`. */
export function useBreadcrumbs(): BreadcrumbsContextValue {
  const context = React.useContext(BreadcrumbsContext);
  if (!context) {
    throw new Error("useBreadcrumbs must be used inside a BreadcrumbsProvider");
  }
  return context;
}

/**
 * Names one path segment in the trail, e.g. a record's name for its id.
 * Renders nothing; it may sit in a page or a layout.
 */
export function BreadcrumbTitle({
  segment,
  title,
  href,
}: BreadcrumbSegmentTitle): null {
  const { setSegmentTitle } = useBreadcrumbs();

  React.useEffect(() => {
    setSegmentTitle({ segment, title, href });
  }, [segment, title, href, setSegmentTitle]);

  return null;
}
