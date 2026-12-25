"use client";

import { Skeleton } from "@ayasofyazilim-clomerce/ui/components/skeleton";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import { cva, VariantProps } from "class-variance-authority";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  ComponentType,
  ReactNode,
  RefObject,
  Suspense,
  useLayoutEffect,
  useRef,
} from "react";

type DeepPartial<T> = T extends object
  ? {
      [P in keyof T]?: DeepPartial<T[P]>;
    }
  : T;
export const defaultClassNames = {
  vertical: {
    tabs: "flex h-full overflow-clip md:overflow-hidden block gap-2",
    tabList:
      "relative flex flex-col h-full justify-start max-w-sm overflow-hidden border-b-2 pb-2 mb-2 md:mb-0 mb:border-b-0",
    tabTrigger: "justify-start md:max-w-lg overflow-hidden w-full",
    tabContent: "mx-2 my-0 w-full h-full overflow-auto flex-1",
  },
  horizontal: {
    tabs: "flex h-full overflow-hidden flex-col",
    // `relative`: a list clips its positioned children (a badge's `sr-only`
    // words) only when it has a position itself.
    tabList:
      "relative w-max max-w-full justify-start overflow-x-auto overflow-y-hidden min-h-max",
    tabTrigger: "min-w-max",
    tabContent: "h-full my-2 overflow-auto",
  },
};

const tabsVariants = cva("", {
  variants: {
    variant: {
      default: "",
      simple: "",
    },
    orientation: {
      horizontal: "md:flex md:h-full md:overflow-hidden flex-col",
      vertical: "md:flex md:h-full",
    },
  },
  defaultVariants: {
    orientation: "horizontal",
    variant: "default",
  },
});

const tabListVariants = cva("", {
  variants: {
    variant: {
      default:
        "inline-flex h-9 items-center justify-center rounded-lg bg-muted p-1 text-muted-foreground",
      simple: "",
    },
    orientation: {
      horizontal:
        "relative w-max max-w-full justify-start overflow-x-auto overflow-y-hidden min-h-max",
      vertical:
        "relative flex flex-col md:h-full justify-start md:max-w-[220px] w-full md:overflow-hidden md:pr-3 md:border-r border-muted",
    },
  },
  defaultVariants: {
    orientation: "horizontal",
    variant: "default",
  },
});

const tabTriggerVariants = cva(
  "inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        default:
          "px-3 py-1 ring-offset-background transition-all focus-visible:ring-2 focus-visible:ring-offset-2 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow",
        simple:
          "px-3 py-2 ring-offset-background transition-all rounded-lg focus-visible:ring-2 focus-visible:ring-offset-2 data-[state=active]:bg-muted data-[state=active]:text-foreground",
      },
      orientation: {
        horizontal: "",
        vertical: "justify-start md:max-w-lg overflow-hidden w-full",
      },
    },
    defaultVariants: {
      orientation: "horizontal",
      variant: "default",
    },
  }
);

const tabContentVariants = cva("", {
  variants: {
    variant: {
      default:
        "mt-2 ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
      simple: "",
    },
    orientation: {
      horizontal: "h-full my-2 overflow-auto",
      vertical: "my-0 w-full h-full overflow-auto flex-1",
    },
  },
  defaultVariants: {
    orientation: "horizontal",
    variant: "default",
  },
});

/** Without a slash at the end, so that `/a/` and `/a` are the same path. */
const comparable = (path: string) =>
  path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path;

/** An `href` in its parts: `/a?p=1#part`. */
function partsOf(href: string) {
  const [address = "", ...hash] = href.split("#");
  const [path = "", ...query] = address.split("?");
  return {
    path,
    params: new URLSearchParams(query.join("?")),
    hash: hash.length ? `#${hash.join("#")}` : "",
  };
}

/**
 * Picks the tab to highlight for the current URL.
 *
 * 1. Of the tabs whose path is the page's or a parent of it, those with the
 *    deepest path. `/` is a parent of nothing.
 * 2. Of those, the tab with the most parameters that are all in the address.
 * 3. When none fits, the first tab with that path.
 *
 * With tabs `/a` and `/a/b` the `/a/b` tab is the active one on `/a/b`, and
 * `/a` is active on `/a/c`. Parameters that no tab names decide nothing.
 */
function findActiveTab(
  tabList: { href: string }[],
  path: string,
  current: URLSearchParams
): string | undefined {
  const page = comparable(path);
  let best = { href: undefined as string | undefined, depth: 0, fit: -1 };
  for (const { href } of tabList) {
    const { path: tabPath, params } = partsOf(href);
    const parent = comparable(tabPath);
    const isParent = parent !== "/" && page.startsWith(`${parent}/`);
    if (!parent || (page !== parent && !isParent)) continue;

    const own = Array.from(params);
    const fit = own.every(([name, value]) =>
      current.getAll(name).includes(value)
    )
      ? own.length
      : -1;
    const depth = parent.length;
    if (depth > best.depth || (depth === best.depth && fit > best.fit)) {
      best = { href, depth, fit };
    }
  }
  return best.href;
}

/**
 * Where a tab leads when parameters of the address are kept: its own `href`
 * with the kept ones added. The active tab, on its own page, leads to the whole
 * address, so that clicking it changes nothing.
 */
function hrefKeeping(
  keepParams: string[],
  href: string,
  tabList: { href: string }[],
  active: string,
  page: string,
  current: URLSearchParams
) {
  const { path, params: own, hash } = partsOf(href);
  const isHere =
    href === active &&
    comparable(path) === comparable(page) &&
    Array.from(own).every(
      ([name, value]) =>
        !current.has(name) || current.getAll(name).includes(value)
    );
  // A name that tells tabs of one path apart: added to the others, it would
  // make them the same tab.
  const isTold = (name: string) =>
    tabList.some((tab) => {
      const other = partsOf(tab.href);
      return (
        comparable(other.path) === comparable(path) && other.params.has(name)
      );
    });

  const params = new URLSearchParams(isHere ? current : own);
  for (const [name, value] of Array.from(isHere ? own : current)) {
    if (isHere ? !current.has(name) : keepParams.includes(name) && !isTold(name))
      params.append(name, value);
  }
  const query = params.toString();
  return `${path}${query && "?"}${query}${hash}`;
}

/** Pixels left beside a tab the row scrolls to, so its neighbour shows. */
const ROOM_BESIDE_TAB = 32;

/**
 * Scrolls the row, and nothing else, the shortest way that shows `tab`.
 * `scrollIntoView` would scroll the row's ancestors too.
 */
function revealTab(list: HTMLElement, tab: Element | null | undefined) {
  const width = list.clientWidth;
  if (!tab || !width) return;
  const box = list.getBoundingClientRect();
  const tabBox = tab.getBoundingClientRect();
  // Rects shrink while an ancestor is scaled (a dialog zooming in).
  const scale = box.width / list.offsetWidth;
  const start = (tabBox.left - box.left) / scale - list.clientLeft;
  const tabWidth = tabBox.width / scale;
  const end = start + tabWidth;
  if (start >= -1 && end <= width + 1) return;

  const room = Math.min(ROOM_BESIDE_TAB, (width - tabWidth) / 2);
  let by = start < 0 ? start - room : end + room - width;
  if (tabWidth > width) {
    // Too wide to fit: show where its text starts.
    by = getComputedStyle(list).direction === "rtl" ? end - width : start;
  }
  // Never animated: a second change during an animation could leave the row
  // short of its tab. Said explicitly, as `core.css` makes every scroll smooth.
  list.scrollTo({ left: list.scrollLeft + by, behavior: "instant" });
}

/**
 * Keeps the active tab of a scrolling row in view: on mount, when the active tab
 * or the tabs' links change, and when a size changes (the row is shown, resized
 * or rotated, a font loads, a badge grows). A size change leaves a row the
 * person scrolled where they put it.
 */
function useActiveTabInView(
  listRef: RefObject<HTMLElement | null>,
  enabled: boolean,
  tabsKey: string
) {
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!enabled || !list) return;
    // Starts over with each new set of tabs or active tab.
    let scrolledByHand = false;

    // Where the row was last left, and at which size.
    let left = 0;
    let size = "";
    const sizeNow = () => `${list.clientWidth} ${list.scrollWidth}`;
    const note = () => {
      left = list.scrollLeft;
      size = sizeNow();
    };
    const follow = () => {
      if (!scrolledByHand) {
        revealTab(
          list,
          Array.from(list.children).find(
            (tab) => tab.getAttribute("data-state") === "active"
          )
        );
      }
      note();
    };
    follow();

    // A scroll that is neither ours nor the browser's answer to a new size is
    // the person's: wheel, touch, scrollbar or keys.
    const onScroll = () => {
      if (size !== sizeNow()) note();
      // The sizes are whole numbers and `scrollLeft` is not: a clamp of under a
      // pixel can leave them as they were.
      else if (Math.abs(list.scrollLeft - left) > 1) scrolledByHand = true;
    };
    // `focusin` also fires when the window gets focus back, or on a click, and
    // moving the row then would undo a scroll or lose the click. So the row
    // follows focus only while Tab is held.
    let tabbing = false;
    const onKey = (event: KeyboardEvent) => {
      tabbing = event.type === "keydown" && event.key === "Tab";
    };
    const onWindowBlur = () => {
      tabbing = false;
    };
    const onFocus = (event: FocusEvent) => {
      if (!tabbing) return;
      revealTab(list, (event.target as Element).closest('[role="tab"]'));
    };
    list.addEventListener("scroll", onScroll, { passive: true });
    list.addEventListener("focusin", onFocus);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("keyup", onKey, true);
    window.addEventListener("blur", onWindowBlur);

    const observer =
      typeof ResizeObserver === "function"
        ? new ResizeObserver(follow)
        : undefined;
    for (const element of [list, ...Array.from(list.children)]) {
      observer?.observe(element);
    }

    return () => {
      observer?.disconnect();
      list.removeEventListener("scroll", onScroll);
      list.removeEventListener("focusin", onFocus);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("keyup", onKey, true);
      window.removeEventListener("blur", onWindowBlur);
    };
  }, [listRef, enabled, tabsKey]);
}

/**
 * A tab's text. Without a badge it is the bare label, as it always was. With
 * one, the label truncates and the badge keeps its full width after it.
 */
function TabText({ label, badge }: { label: string; badge?: ReactNode }) {
  if (badge === undefined || badge === null || typeof badge === "boolean") {
    return label;
  }
  return (
    <span className="inline-flex max-w-full items-center gap-1.5">
      <span className="min-w-0 truncate">{label}</span>
      <span className="inline-flex shrink-0">{badge}</span>
    </span>
  );
}

export function TabLayout({
  tabList,
  children,
  orientation = "horizontal",
  classNames,
  variant = "default",
  keepParams,
}: {
  tabList: {
    label: string;
    href: string;
    icon?: ComponentType<{ className?: string }>;
    fallback?: ReactNode;
    disabled?: boolean;
    /**
     * Shown after the label, e.g. `<Badge variant="destructive">2</Badge>`.
     * The label truncates first, so the badge stays visible. `false`, `null`
     * and `undefined` show nothing, so `count > 0 && <Badge …/>` works. The
     * badge's text joins the tab's accessible name: when a bare number is
     * unclear, add context inside it, such as `<span className="sr-only">`.
     */
    badge?: ReactNode;
    /**
     * Written as `data-testid` on the `role="tab"` element, the anchor that
     * page notes and tests find the tab by when its label or badge changes.
     * A page note on the tab's text, icon or badge is then about the tab.
     * Keep it the same across releases, without counts or names that change,
     * and unique on the page. Without it the tab has no `data-testid`.
     */
    testId?: string;
  }[];
  children: ReactNode;
  orientation?: "horizontal" | "vertical";
  classNames?: DeepPartial<typeof defaultClassNames>;
  variant?: VariantProps<typeof tabsVariants>["variant"];
  /**
   * Names of parameters that every tab's link takes over from the current
   * address, such as `["filter"]`. A tab's own parameter wins, and a name that
   * another tab with the same path uses is not added. Also turns on that the
   * active tab, on its own page, links to the whole address: clicking it then
   * keeps every filter and no longer resets the page or the sorting. Without
   * it, each link is exactly the tab's `href`.
   */
  keepParams?: string[];
}) {
  const tabsClassNames = tabsVariants({ orientation, variant });
  const tabListClassNames = tabListVariants({ orientation, variant });
  const tabTriggerClassNames = tabTriggerVariants({ orientation, variant });
  const tabContentClassNames = tabContentVariants({ orientation, variant });
  const path = usePathname();

  // The hook's own object can't be written to, but reads the same.
  const params = new URLSearchParams(useSearchParams());
  const active = findActiveTab(tabList, path, params) || tabList[0]?.href || "";
  const listRef = useRef<HTMLDivElement>(null);
  useActiveTabInView(
    listRef,
    orientation === "horizontal",
    JSON.stringify([active, ...tabList.map((tab) => tab.href)])
  );

  return (
    <div
      className={cn(tabsClassNames, classNames?.[orientation]?.tabs)}
      role="tabpanel"
    >
      <div
        ref={listRef}
        role="tablist"
        className={cn(tabListClassNames, classNames?.[orientation]?.tabList)}
        style={{
          scrollbarWidth: "thin",
        }}
      >
        {tabList.map((tab) => (
          <span
            role="tab"
            key={tab.href}
            data-testid={tab.testId || undefined}
            aria-selected={tab.href === active}
            data-state={tab.href === active ? "active" : "inactive"}
            className={cn(
              tabTriggerClassNames,
              classNames?.[orientation]?.tabTrigger,
              tab.disabled && "text-muted-foreground cursor-not-allowed"
            )}
          >
            {tab.disabled ? (
              <span className="w-full overflow-hidden text-ellipsis data-[state=active]:sticky data-[state=active]:left-0 data-[state=active]:right-0">
                {tab.icon && <tab.icon className="block md:hidden" />}
                <TabText label={tab.label} badge={tab.badge} />
              </span>
            ) : (
              <Link
                href={
                  keepParams
                    ? hrefKeeping(
                        keepParams,
                        tab.href,
                        tabList,
                        active,
                        path,
                        params
                      )
                    : tab.href
                }
                className="w-full overflow-hidden text-ellipsis data-[state=active]:sticky data-[state=active]:left-0 data-[state=active]:right-0"
              >
                {tab.icon && <tab.icon className="block md:hidden" />}
                <TabText label={tab.label} badge={tab.badge} />
              </Link>
            )}
          </span>
        ))}
      </div>
      <div
        className={cn(
          tabContentClassNames,
          classNames?.[orientation]?.tabContent
        )}
      >
        <Suspense fallback={<Skeleton className="flex-1 size-full" />}>
          {children}
        </Suspense>
      </div>
    </div>
  );
}
