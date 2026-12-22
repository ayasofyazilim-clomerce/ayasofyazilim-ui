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
      "flex flex-col h-full justify-start max-w-sm overflow-hidden border-b-2 pb-2 mb-2 md:mb-0 mb:border-b-0",
    tabTrigger: "justify-start md:max-w-lg overflow-hidden w-full",
    tabContent: "mx-2 my-0 w-full h-full overflow-auto flex-1",
  },
  horizontal: {
    tabs: "flex h-full overflow-hidden flex-col",
    tabList:
      "w-max max-w-full justify-start overflow-x-auto overflow-y-hidden min-h-max",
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
        "w-max max-w-full justify-start overflow-x-auto overflow-y-hidden min-h-max",
      vertical:
        "flex flex-col md:h-full justify-start md:max-w-[220px] w-full md:overflow-hidden md:pr-3 md:border-r border-muted",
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
  },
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

/**
 * Picks the tab to highlight for the current URL.
 *
 * 1. A tab whose `href` is the path plus the query string, when there is one.
 * 2. A tab whose `href` is exactly the path.
 * 3. The tab with the longest `href` that is a parent of the path, walking up
 *    one segment at a time.
 *
 * Exact matches always win, so with tabs `/a` and `/a/b` the `/a/b` tab is the
 * active one on `/a/b`, and `/a` is active on `/a/c`.
 */
function findActiveTab(
  tabList: { href: string }[],
  path: string,
  query = "",
): string | undefined {
  const hasHref = (href: string) => tabList.some((tab) => tab.href === href);

  if (query && hasHref(`${path}?${query}`)) {
    return `${path}?${query}`;
  }
  if (hasHref(path)) {
    return path;
  }
  const segments = path.split("/");
  for (let end = segments.length - 1; end > 0; end -= 1) {
    const parent = segments.slice(0, end).join("/");
    if (parent && hasHref(parent)) {
      return parent;
    }
  }
  return undefined;
}

/** Pixels left beside a tab the row scrolls to, so its neighbour shows. */
const ROOM_BESIDE_TAB = 32;

/**
 * Scrolls the row, and nothing else, the shortest way that shows `tab`.
 * `scrollIntoView` would scroll the row's ancestors too.
 */
function revealTab(
  list: HTMLElement,
  tab: Element | null | undefined,
  behavior: ScrollBehavior,
) {
  const width = list.clientWidth;
  if (!tab || !width) return;
  const box = list.getBoundingClientRect();
  const tabBox = tab.getBoundingClientRect();
  // Rects shrink while an ancestor is scaled (a dialog zooming in).
  const scale = list.offsetWidth ? box.width / list.offsetWidth : 1;
  const start = (tabBox.left - box.left) / scale - list.clientLeft;
  const tabWidth = tabBox.width / scale;
  const end = start + tabWidth;
  if (start >= -1 && end <= width + 1) return;

  const room = Math.max(0, Math.min(ROOM_BESIDE_TAB, (width - tabWidth) / 2));
  let by = start < 0 ? start - room : end + room - width;
  if (tabWidth > width) {
    // Too wide to fit: show where its text starts.
    by = getComputedStyle(list).direction === "rtl" ? end - width : start;
  }
  list.scrollTo({ left: list.scrollLeft + by, behavior });
}

/**
 * Keeps the active tab of a scrolling row in view: on mount, when the active tab
 * or the tabs change, and when a size changes (the row is shown, resized or
 * rotated, a font loads, a badge grows). A size change leaves a row the person
 * scrolled where they put it.
 */
function useActiveTabInView(
  listRef: RefObject<HTMLElement | null>,
  enabled: boolean,
  tabsKey: string,
) {
  const shownKey = useRef<string>(undefined);
  const scrolledByHand = useRef(false);

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!enabled || !list) return;

    const activeTab = () =>
      Array.from(list.children).find(
        (tab) => tab.getAttribute("data-state") === "active",
      );
    const sizes = () =>
      [list, ...Array.from(list.children)]
        .map((element) => element.getBoundingClientRect().width)
        .join();

    const changed =
      shownKey.current !== undefined && shownKey.current !== tabsKey;
    if (shownKey.current !== tabsKey) scrolledByHand.current = false;
    shownKey.current = tabsKey;
    let lastSizes = sizes();
    if (!scrolledByHand.current) {
      const smooth =
        changed &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ===
          false;
      // Said explicitly: `core.css` sets `scroll-behavior: smooth` on `*`.
      revealTab(list, activeTab(), smooth ? "smooth" : "instant");
    }

    const onWheel = (event: WheelEvent) => {
      if (event.deltaX || event.shiftKey) scrolledByHand.current = true;
    };
    const onTouchMove = () => {
      scrolledByHand.current = true;
    };
    // The row itself, not a tab: its scrollbar.
    const onPointerDown = (event: PointerEvent) => {
      if (event.target === list) scrolledByHand.current = true;
    };
    // Keyboard only: moving the row under a pointer would lose its click.
    const onFocus = (event: FocusEvent) => {
      const target = event.target as Element;
      if (!target.matches(":focus-visible")) return;
      scrolledByHand.current = true;
      revealTab(list, target.closest('[role="tab"]'), "instant");
    };
    list.addEventListener("wheel", onWheel, { passive: true });
    list.addEventListener("touchmove", onTouchMove, { passive: true });
    list.addEventListener("pointerdown", onPointerDown);
    list.addEventListener("focusin", onFocus);

    let observer: ResizeObserver | undefined;
    if (typeof ResizeObserver === "function") {
      observer = new ResizeObserver(() => {
        const next = sizes();
        // Also fires once on `observe`, which must not cut a smooth scroll off.
        if (next === lastSizes) return;
        lastSizes = next;
        if (!scrolledByHand.current) revealTab(list, activeTab(), "instant");
      });
      for (const element of [list, ...Array.from(list.children)]) {
        observer.observe(element);
      }
    }

    return () => {
      observer?.disconnect();
      list.removeEventListener("wheel", onWheel);
      list.removeEventListener("touchmove", onTouchMove);
      list.removeEventListener("pointerdown", onPointerDown);
      list.removeEventListener("focusin", onFocus);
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
  }[];
  children: ReactNode;
  orientation?: "horizontal" | "vertical";
  classNames?: DeepPartial<typeof defaultClassNames>;
  variant?: VariantProps<typeof tabsVariants>["variant"];
}) {
  const tabsClassNames = tabsVariants({ orientation, variant });
  const tabListClassNames = tabListVariants({ orientation, variant });
  const tabTriggerClassNames = tabTriggerVariants({ orientation, variant });
  const tabContentClassNames = tabContentVariants({ orientation, variant });
  const path = usePathname();

  const query = useSearchParams().toString();
  const active = findActiveTab(tabList, path, query) || tabList[0]?.href || "";
  const listRef = useRef<HTMLDivElement>(null);
  useActiveTabInView(
    listRef,
    orientation === "horizontal",
    JSON.stringify([active, ...tabList.map((tab) => [tab.href, tab.label])]),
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
            aria-selected={tab.href === active}
            data-state={tab.href === active ? "active" : "inactive"}
            className={cn(
              tabTriggerClassNames,
              classNames?.[orientation]?.tabTrigger,
              tab.disabled && "text-muted-foreground cursor-not-allowed",
            )}
          >
            {tab.disabled ? (
              <span className="w-full overflow-hidden text-ellipsis data-[state=active]:sticky data-[state=active]:left-0 data-[state=active]:right-0">
                {tab.icon && <tab.icon className="block md:hidden" />}
                <TabText label={tab.label} badge={tab.badge} />
              </span>
            ) : (
              <Link
                href={tab.href}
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
          classNames?.[orientation]?.tabContent,
        )}
      >
        <Suspense fallback={<Skeleton className="flex-1 size-full" />}>
          {children}
        </Suspense>
      </div>
    </div>
  );
}
