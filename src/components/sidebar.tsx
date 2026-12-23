"use client";

import * as React from "react";
import { Slot } from "radix-ui/slot";
import { cva, type VariantProps } from "class-variance-authority";
import { PanelLeftIcon } from "lucide-react";
import { useIsMobile } from "../hooks/use-mobile";
import { cn } from "../lib/utils";
import { Button } from "./button";
import { Input } from "./input";
import { Separator } from "./separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "./sheet";
import { Skeleton } from "./skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "./tooltip";

const SIDEBAR_COOKIE_NAME = "sidebar_state";
const SIDEBAR_COOKIE_MAX_AGE = 60 * 60 * 24 * 7;
const SIDEBAR_WIDTH = "16rem";
const SIDEBAR_WIDTH_MOBILE = "18rem";
const SIDEBAR_WIDTH_ICON = "3rem";
const SIDEBAR_KEYBOARD_SHORTCUT = "b";
/** The width where the mobile sheet ends, as in `hooks/use-mobile`. */
const SIDEBAR_NARROW_MIN_WIDTH = 768;
/** The same, as Tailwind's `md`, for a `collapseBelow` given as a CSS length. */
const SIDEBAR_NARROW_MIN_REM = 48;

type SidebarState = {
  /** The saved (wide-screen) state: written to the cookie and reported by `onOpenChange`. */
  open: boolean;
  openMobile: boolean;
  /** The state while the screen is narrow (see `collapseBelow`); never saved. */
  openNarrow: boolean;
};

type SidebarStateUpdate =
  | Partial<SidebarState>
  | ((prev: SidebarState) => Partial<SidebarState>);

type SidebarContextProps = {
  sidebars: Record<string, SidebarState>;
  registerSidebar: (name: string, initialState?: Partial<SidebarState>) => void;
  unregisterSidebar: (name: string) => void;
  /**
   * Changes a sidebar's state. With `persist` (the default) the change is
   * saved to the cookie and reported through `onOpenChange` once it commits.
   */
  setSidebarState: (
    name: string,
    state: SidebarStateUpdate,
    persist?: boolean
  ) => void;
  toggleSidebar: (name: string) => void;
  /** Marks a sidebar that cannot collapse (`collapsible="none"`): ⌘B / Ctrl+B leaves it alone. */
  setSidebarFixed: (name: string, fixed: boolean) => void;
  getInitialOpen: (name: string) => boolean;
  isMobile: boolean;
  isNarrow: boolean;
  /** How an opened sidebar behaves while the screen is narrow. */
  narrowOpen: SidebarNarrowOpen;
  /** Whether the width is not known yet (the server, the first client render). */
  narrowPending: boolean;
  onNarrowToggle?: (name: string) => void;
};

/**
 * What opening a sidebar means while the screen is narrow (see `collapseBelow`):
 *
 * - `"push"`: it opens in the page's flow, so the page narrows (the default).
 * - `"peek"`: it opens over the page, which keeps its width.
 * - `"pinned"`: it stays open, and a toggle gesture is reported through
 *   `onNarrowToggle` instead of changing it.
 */
type SidebarNarrowOpen = "push" | "peek" | "pinned";

const SidebarContext = React.createContext<SidebarContextProps | null>(null);

function isEditableElement(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target.closest("input, textarea, select, [contenteditable]:not([contenteditable='false'])") !==
      null
  );
}

function useSidebar(name: string) {
  const context = React.useContext(SidebarContext);
  if (!context) {
    throw new Error("useSidebar must be used within a SidebarProvider.");
  }

  // Before a sidebar registers (always the case during SSR), fall back to the
  // provider's default so server markup matches the saved state.
  const sidebarState = context.sidebars[name] ?? {
    open: context.getInitialOpen(name),
    openMobile: false,
    openNarrow: false,
  };

  // On a narrow screen the sidebar follows its own unsaved state, so the
  // saved one keeps the wide-screen choice. A pinned provider keeps it open
  // there, and until the width is known it shows the state the narrow range
  // will have, which a layout corrects in CSS for a wide window.
  const pinned =
    context.narrowOpen === "pinned" && (context.isNarrow || context.narrowPending);
  const open = pinned
    ? true
    : context.isNarrow
      ? sidebarState.openNarrow
      : sidebarState.open;
  const state = open ? "expanded" : "collapsed";

  return {
    state,
    open,
    /** Open over the page: the narrow range, with `narrowOpen="peek"`. */
    peek: context.narrowOpen === "peek" && context.isNarrow && open,
    /** Whether the width is not known yet: the server, and the first client render. */
    narrowPending: context.narrowPending,
    setOpen: (next: boolean) =>
      context.isNarrow
        ? context.setSidebarState(name, { openNarrow: next }, false)
        : context.setSidebarState(name, { open: next }),
    openMobile: sidebarState.openMobile,
    setOpenMobile: (openMobile: boolean) =>
      context.setSidebarState(name, { openMobile }),
    isMobile: context.isMobile,
    /** Between the mobile breakpoint and the provider's `collapseBelow`. */
    isNarrow: context.isNarrow,
    toggleSidebar: () => context.toggleSidebar(name),
  };
}

/**
 * Whether the screen is narrow: from the mobile breakpoint (768px) up to just
 * below `collapseBelow`. False without `collapseBelow`, on the server and on
 * the first client render; `undefined` comes back until the first
 * measurement. `matchMedia` is only called with `collapseBelow`.
 *
 * A number is a width in px, decided by `window.innerWidth`. A string is a CSS
 * length (`calc(1000px + 26.625rem)`) that the browser compares itself, so a
 * rem sum follows the font size: `matches` decides, from `48rem` up.
 */
function useNarrowScreen(collapseBelow: number | string | undefined) {
  const [narrow, setNarrow] = React.useState<boolean | undefined>(undefined);

  React.useLayoutEffect(() => {
    if (collapseBelow === undefined) return;
    if (typeof collapseBelow === "string") {
      const mql = window.matchMedia(
        `(${SIDEBAR_NARROW_MIN_REM}rem <= width < ${collapseBelow})`
      );
      const onChange = () => setNarrow(mql.matches);
      mql.addEventListener("change", onChange);
      onChange();
      return () => mql.removeEventListener("change", onChange);
    }
    const mql = window.matchMedia(
      `(min-width: ${SIDEBAR_NARROW_MIN_WIDTH}px) and (max-width: ${collapseBelow - 1}px)`
    );
    // Like `useIsMobile`, the width decides; the query only says when to look.
    const onChange = () => {
      const width = window.innerWidth;
      setNarrow(width >= SIDEBAR_NARROW_MIN_WIDTH && width < collapseBelow);
    };
    mql.addEventListener("change", onChange);
    onChange();
    return () => mql.removeEventListener("change", onChange);
  }, [collapseBelow]);

  return collapseBelow === undefined ? false : narrow;
}

/**
 * True from the first render until two frames after the first narrow
 * measurement, with `collapseBelow` only. The server renders the saved state;
 * on a narrow screen hydration then collapses the sidebar, and its width
 * transitions stay off for that one change.
 */
function useNarrowSettling(
  collapseBelow: number | string | undefined,
  measured: boolean
) {
  const [settled, setSettled] = React.useState(false);

  React.useEffect(() => {
    if (collapseBelow === undefined || settled || !measured) return;
    // The collapsed width is painted, without a transition, in the frame
    // after the first one; the transitions come back after that.
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => setSettled(true));
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [collapseBelow, measured, settled]);

  return collapseBelow !== undefined && !settled;
}

function SidebarProvider({
  defaultOpen = true,
  open: openProp,
  onOpenChange: setOpenProp,
  collapseBelow,
  narrowOpen = "push",
  onNarrowToggle,
  className,
  style,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  defaultOpen?: boolean | string[];
  open?: string[];
  onOpenChange?: (open: string[]) => void;
  /**
   * A width in px, or a CSS length. From the mobile breakpoint (768px) up to
   * just below it, every sidebar in the provider starts collapsed (an icon rail
   * with `collapsible="icon"`), whatever the saved state. Opening one there is
   * not saved: the cookie and `onOpenChange` keep the wide-screen state, which
   * comes back when the screen grows past `collapseBelow`.
   *
   * A string is a CSS length such as `calc(1000px + 26.625rem)`; the range then
   * runs from `48rem`, and the browser's media query decides, so a length in
   * rem follows the browser's font size. A string without a unit (`"1280"`) is
   * not a length: the query is invalid and never matches.
   */
  collapseBelow?: number | string;
  /**
   * With `collapseBelow`: what opening a sidebar does while the screen is
   * narrow. `"push"` (the default) opens it in the page's flow. `"peek"` opens
   * it over the page, which keeps its width (the sidebar's gap stays at the
   * icon width). `"pinned"` keeps it open: the toggle gestures (⌘B / Ctrl+B and
   * the edge strip) do not change it but call `onNarrowToggle`, which is where
   * the app decides what unpinning means. Until the width is known (the server,
   * the first client render) a pinned provider shows its sidebars open, the
   * state the narrow range has; a layout whose wide state differs corrects it
   * in CSS. Not saved, and ignored outside the narrow range.
   */
  narrowOpen?: SidebarNarrowOpen;
  /**
   * With `narrowOpen="pinned"`: called with the sidebar's name for a toggle
   * gesture on a narrow screen (⌘B / Ctrl+B, the edge strip, a trigger).
   */
  onNarrowToggle?: (name: string) => void;
}) {
  const isMobile = useIsMobile();
  const narrowScreen = useNarrowScreen(collapseBelow);
  const isNarrow = narrowScreen === true && !isMobile;
  const settling = useNarrowSettling(
    collapseBelow,
    narrowScreen !== undefined
  );
  const [sidebars, setSidebars] = React.useState<Record<string, SidebarState>>(
    {}
  );
  const initialRegistrations = React.useRef<Set<string>>(new Set());
  const pendingNotify = React.useRef(false);

  const getInitialOpen = React.useCallback(
    (name: string) => {
      if (openProp) return openProp.includes(name);
      if (Array.isArray(defaultOpen)) return defaultOpen.includes(name);
      return defaultOpen;
    },
    [defaultOpen, openProp]
  );

  const registerSidebar = React.useCallback(
    (name: string, initialState?: Partial<SidebarState>) => {
      setSidebars((prev) => {
        if (prev[name]) return prev;

        const open = getInitialOpen(name);
        if (!initialRegistrations.current.has(name)) {
          initialRegistrations.current.add(name);
        }

        return {
          ...prev,
          [name]: {
            open,
            openMobile: false,
            openNarrow: false,
            ...initialState,
          },
        };
      });
    },
    [getInitialOpen]
  );

  const unregisterSidebar = React.useCallback((name: string) => {
    setSidebars((prev) => {
      const next = { ...prev };
      delete next[name];
      return next;
    });
    initialRegistrations.current.delete(name);
  }, []);

  React.useEffect(() => {
    if (openProp) {
      setSidebars((prev) => {
        const next = { ...prev };
        Object.keys(next).forEach((name) => {
          if (next[name]) {
            next[name] = {
              ...next[name],
              open: openProp.includes(name),
            };
          }
        });
        return next;
      });
    }
  }, [openProp]);

  const setSidebarState = React.useCallback(
    (name: string, state: SidebarStateUpdate, persist = true) => {
      if (persist) pendingNotify.current = true;
      setSidebars((prev) => {
        const currentState = prev[name] ?? {
          open: getInitialOpen(name),
          openMobile: false,
          openNarrow: false,
        };
        const newState =
          typeof state === "function" ? state(currentState) : state;
        return {
          ...prev,
          [name]: { ...currentState, ...newState },
        };
      });
    },
    [getInitialOpen]
  );

  // Side effects of a user-driven change run after the state commits, once per
  // change: persist every sidebar's state and notify the consumer.
  React.useEffect(() => {
    if (!pendingNotify.current) return;
    pendingNotify.current = false;
    Object.entries(sidebars).forEach(([sidebarName, sidebarState]) => {
      document.cookie = `${SIDEBAR_COOKIE_NAME}_${sidebarName}=${sidebarState.open}; path=/; max-age=${SIDEBAR_COOKIE_MAX_AGE}`;
    });
    setOpenProp?.(
      Object.entries(sidebars)
        .filter(([, sidebarState]) => sidebarState.open === true)
        .map(([sidebarName]) => sidebarName)
    );
  }, [sidebars, setOpenProp]);

  const toggleSidebar = React.useCallback(
    (name: string) => {
      if (isNarrow) {
        // A pinned sidebar has no state of its own to flip: the app decides.
        if (narrowOpen === "pinned") {
          onNarrowToggle?.(name);
          return;
        }
        setSidebarState(
          name,
          (prev: SidebarState) => ({ openNarrow: !prev.openNarrow }),
          false
        );
        return;
      }
      setSidebarState(name, (prev: SidebarState) => {
        return isMobile
          ? { openMobile: !prev.openMobile }
          : { open: !prev.open };
      });
    },
    [isMobile, isNarrow, narrowOpen, onNarrowToggle, setSidebarState]
  );

  // A narrow screen starts with every sidebar collapsed, and leaving the
  // narrow range drops what was opened there. Nothing is saved.
  React.useEffect(() => {
    setSidebars((prev) => {
      if (!Object.values(prev).some((sidebar) => sidebar.openNarrow)) {
        return prev;
      }
      const next: Record<string, SidebarState> = {};
      Object.entries(prev).forEach(([name, sidebar]) => {
        next[name] = { ...sidebar, openNarrow: false };
      });
      return next;
    });
  }, [isNarrow]);

  const fixedSidebars = React.useRef<Set<string>>(new Set());
  const setSidebarFixed = React.useCallback((name: string, fixed: boolean) => {
    if (fixed) fixedSidebars.current.add(name);
    else fixedSidebars.current.delete(name);
  }, []);

  React.useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.key === SIDEBAR_KEYBOARD_SHORTCUT &&
        (event.metaKey || event.ctrlKey)
      ) {
        if (
          isEditableElement(event.target) ||
          isEditableElement(document.activeElement)
        ) {
          return;
        }
        event.preventDefault();
        // A sidebar that cannot collapse would only flip a state nobody sees, and save it.
        Object.keys(sidebars)
          .filter((name) => !fixedSidebars.current.has(name))
          .forEach((name) => toggleSidebar(name));
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [toggleSidebar, sidebars]);

  const contextValue = React.useMemo<SidebarContextProps>(
    () => ({
      sidebars,
      registerSidebar,
      unregisterSidebar,
      setSidebarState,
      toggleSidebar,
      setSidebarFixed,
      getInitialOpen,
      isMobile,
      isNarrow,
      narrowOpen,
      narrowPending: narrowScreen === undefined,
      onNarrowToggle,
    }),
    [
      sidebars,
      registerSidebar,
      unregisterSidebar,
      setSidebarState,
      toggleSidebar,
      setSidebarFixed,
      getInitialOpen,
      isMobile,
      isNarrow,
      narrowOpen,
      narrowScreen,
      onNarrowToggle,
    ]
  );

  return (
    <SidebarContext.Provider value={contextValue}>
      <TooltipProvider delayDuration={0}>
        <div
          data-slot="sidebar-wrapper"
          data-sidebar-settling={settling ? "true" : undefined}
          style={
            {
              "--sidebar-width": SIDEBAR_WIDTH,
              "--sidebar-width-icon": SIDEBAR_WIDTH_ICON,
              ...style,
            } as React.CSSProperties
          }
          className={cn(
            "group/sidebar-wrapper has-data-[variant=inset]:bg-sidebar flex min-h-svh w-full",
            // While settling, the sidebar's parts take their size without a
            // transition (see `useNarrowSettling`).
            collapseBelow !== undefined &&
              "data-[sidebar-settling=true]:[&_[data-slot=sidebar]_*]:transition-none",
            className
          )}
          {...props}
        >
          {children}
        </div>
      </TooltipProvider>
    </SidebarContext.Provider>
  );
}

function Sidebar({
  name,
  side = "left",
  variant = "sidebar",
  collapsible = "offcanvas",
  mobileTitle = "Sidebar",
  mobileDescription = "Displays the mobile sidebar.",
  className,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  name: string;
  side?: "left" | "right";
  variant?: "sidebar" | "floating" | "inset";
  collapsible?: "offcanvas" | "icon" | "none";
  mobileTitle?: string;
  mobileDescription?: string;
}) {
  const context = React.useContext(SidebarContext);
  if (!context) {
    throw new Error("Sidebar must be used within a SidebarProvider.");
  }

  const { registerSidebar, unregisterSidebar, setSidebarFixed } = context;

  React.useLayoutEffect(() => {
    registerSidebar(name);
    return () => unregisterSidebar(name);
  }, [name, registerSidebar, unregisterSidebar]);

  React.useLayoutEffect(() => {
    setSidebarFixed(name, collapsible === "none");
    return () => setSidebarFixed(name, false);
  }, [name, collapsible, setSidebarFixed]);

  const { state, peek, openMobile, setOpenMobile } = useSidebar(name);
  // Only a provider that peeks has the class and the attribute: nothing else
  // changes the markup of a sidebar.
  const peeks = context.narrowOpen === "peek";

  if (collapsible === "none") {
    return (
      <div
        data-slot="sidebar"
        className={cn(
          "group/sidebar bg-sidebar text-sidebar-foreground flex h-full w-(--sidebar-width) flex-col",
          className
        )}
        {...props}
      >
        {children}
      </div>
    );
  }

  if (context.isMobile) {
    return (
      <Sheet open={openMobile} onOpenChange={setOpenMobile} {...props}>
        <SheetContent
          data-sidebar="sidebar"
          data-slot="sidebar"
          data-mobile="true"
          className={cn(
            "group/sidebar bg-sidebar text-sidebar-foreground w-(--sidebar-width) p-0 [&>button]:hidden",
            className
          )}
          style={
            {
              "--sidebar-width": SIDEBAR_WIDTH_MOBILE,
            } as React.CSSProperties
          }
          side={side}
        >
          <SheetHeader className="sr-only">
            <SheetTitle>{mobileTitle}</SheetTitle>
            <SheetDescription>{mobileDescription}</SheetDescription>
          </SheetHeader>
          <div className="flex h-full w-full flex-col">{children}</div>
        </SheetContent>
      </Sheet>
    );
  }

  // A collapsed offcanvas sidebar is only moved off-screen, so its controls
  // stay mounted. `inert` takes them out of the tab order and the
  // accessibility tree. Rails are rendered next to the inert part, so a click
  // on the strip a rail leaves at the screen edge still reopens the sidebar.
  // Only direct `SidebarRail` children are found; a rail inside a fragment or
  // another component goes inert with the rest.
  const isOffcanvas = collapsible === "offcanvas";
  const childList = isOffcanvas ? React.Children.toArray(children) : [];
  const rails = childList.filter(isSidebarRail);
  const content = isOffcanvas
    ? childList.filter((child) => !isSidebarRail(child))
    : children;

  return (
    <div
      className="group peer text-sidebar-foreground hidden md:block"
      data-state={state}
      data-collapsible={state === "collapsed" ? collapsible : ""}
      data-variant={variant}
      data-side={side}
      data-peek={peek ? "true" : undefined}
      data-slot="sidebar"
    >
      <div
        data-slot="sidebar-gap"
        className={cn(
          "relative w-(--sidebar-width) bg-transparent transition-[width] duration-200 ease-linear",
          "group-data-[collapsible=offcanvas]:w-0",
          "group-data-[side=right]:rotate-180",
          variant === "floating" || variant === "inset"
            ? "group-data-[collapsible=icon]:w-[calc(var(--sidebar-width-icon)+(--spacing(4)))]"
            : "group-data-[collapsible=icon]:w-(--sidebar-width-icon)",
          // A peeking sidebar is open over the page: the page keeps the room
          // of the icons.
          peeks &&
            (variant === "floating" || variant === "inset"
              ? "group-data-[peek=true]:w-[calc(var(--sidebar-width-icon)+(--spacing(4)))]"
              : "group-data-[peek=true]:w-(--sidebar-width-icon)")
        )}
      />
      <div
        data-slot="sidebar-container"
        className={cn(
          "fixed inset-y-0 z-10 hidden h-svh w-(--sidebar-width) transition-[left,right,width] duration-200 ease-linear md:flex",
          side === "left"
            ? "left-0 group-data-[collapsible=offcanvas]:left-[calc(var(--sidebar-width)*-1)]"
            : "right-0 group-data-[collapsible=offcanvas]:right-[calc(var(--sidebar-width)*-1)]",
          variant === "floating" || variant === "inset"
            ? "p-2 group-data-[collapsible=icon]:w-[calc(var(--sidebar-width-icon)+(--spacing(4))+2px)]"
            : "group-data-[collapsible=icon]:w-(--sidebar-width-icon) group-data-[side=left]:border-r group-data-[side=right]:border-l",
          peeks && "group-data-[peek=true]:shadow-xl",
          className
        )}
        {...props}
      >
        <div
          data-sidebar="sidebar"
          data-slot="sidebar-inner"
          inert={isOffcanvas && state === "collapsed"}
          className="bg-sidebar group-data-[variant=floating]:border-sidebar-border flex h-full w-full flex-col group-data-[variant=floating]:rounded-lg group-data-[variant=floating]:border group-data-[variant=floating]:shadow-sm"
        >
          {content}
        </div>
        {rails}
      </div>
    </div>
  );
}

function isSidebarRail(child: React.ReactNode) {
  return React.isValidElement(child) && child.type === SidebarRail;
}

function SidebarTrigger({
  className,
  onClick,
  name,
  label = "Toggle Sidebar",
  ...props
}: React.ComponentProps<typeof Button> & {
  name: string;
  label?: string;
}) {
  const { toggleSidebar, open, openMobile, isMobile } = useSidebar(name);

  return (
    <Button
      data-sidebar="trigger"
      data-slot="sidebar-trigger"
      variant="ghost"
      size="icon"
      aria-expanded={isMobile ? openMobile : open}
      className={cn("size-7", className)}
      onClick={(event) => {
        onClick?.(event);
        toggleSidebar();
      }}
      {...props}
    >
      <PanelLeftIcon />
      <span className="sr-only">{label}</span>
    </Button>
  );
}

function SidebarRail({
  className,
  name,
  label = "Toggle Sidebar",
  ...props
}: React.ComponentProps<"button"> & {
  name: string;
  label?: string;
}) {
  const { toggleSidebar } = useSidebar(name);

  return (
    <button
      data-sidebar="rail"
      data-slot="sidebar-rail"
      aria-label={label}
      tabIndex={-1}
      onClick={toggleSidebar}
      title={label}
      className={cn(
        "hover:after:bg-sidebar-border absolute inset-y-0 z-20 hidden w-4 -translate-x-1/2 transition-all ease-linear group-data-[side=left]:-right-4 group-data-[side=right]:left-0 after:absolute after:inset-y-0 after:left-1/2 after:w-0.5 sm:flex",
        "in-data-[side=left]:cursor-w-resize in-data-[side=right]:cursor-e-resize!",
        "[[data-side=left][data-state=collapsed]_&]:cursor-e-resize [[data-side=right][data-state=collapsed]_&]:cursor-w-resize",
        "hover:group-data-[collapsible=offcanvas]:bg-sidebar group-data-[collapsible=offcanvas]:translate-x-0 group-data-[collapsible=offcanvas]:after:left-full",
        "[[data-side=left][data-collapsible=offcanvas]_&]:-right-2",
        "[[data-side=right][data-collapsible=offcanvas]_&]:-left-2",
        className
      )}
      {...props}
    />
  );
}

/**
 * The content area next to a `Sidebar`; a `<main>` landmark by default. A page
 * has one `main` landmark, so a sidebar nested inside another sidebar's inset
 * (a record's section menu inside the app shell) passes `asChild` with a
 * `<div>` (or a `<section>`) child to keep the outer inset the only one.
 */
function SidebarInset({
  className,
  asChild = false,
  ...props
}: React.ComponentProps<"main"> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "main";

  return (
    <Comp
      data-slot="sidebar-inset"
      className={cn(
        "bg-background relative flex w-full flex-1 flex-col",
        "md:peer-data-[variant=inset]:m-2 md:peer-data-[variant=inset]:ml-0 md:peer-data-[variant=inset]:rounded-xl md:peer-data-[variant=inset]:shadow-sm md:peer-data-[variant=inset]:peer-data-[state=collapsed]:ml-2",
        className
      )}
      {...props}
    />
  );
}

function SidebarInput({
  className,
  ...props
}: React.ComponentProps<typeof Input>) {
  return (
    <Input
      data-slot="sidebar-input"
      data-sidebar="input"
      className={cn("bg-background h-8 w-full shadow-none", className)}
      {...props}
    />
  );
}

function SidebarHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sidebar-header"
      data-sidebar="header"
      className={cn("flex flex-col gap-2 p-2", className)}
      {...props}
    />
  );
}

function SidebarFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sidebar-footer"
      data-sidebar="footer"
      className={cn("flex flex-col gap-2 p-2", className)}
      {...props}
    />
  );
}

function SidebarSeparator({
  className,
  ...props
}: React.ComponentProps<typeof Separator>) {
  return (
    <Separator
      data-slot="sidebar-separator"
      data-sidebar="separator"
      className={cn("bg-sidebar-border mx-2 w-auto", className)}
      {...props}
    />
  );
}

function SidebarContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sidebar-content"
      data-sidebar="content"
      className={cn(
        // The icon rail scrolls (wheel, touch, keyboard) without a scrollbar.
        "flex min-h-0 flex-1 flex-col gap-2 overflow-auto group-data-[collapsible=icon]:overflow-x-hidden group-data-[collapsible=icon]:[scrollbar-width:none] group-data-[collapsible=icon]:[&::-webkit-scrollbar]:hidden",
        className
      )}
      {...props}
    />
  );
}

function SidebarGroup({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sidebar-group"
      data-sidebar="group"
      className={cn("relative flex w-full min-w-0 flex-col p-2", className)}
      {...props}
    />
  );
}

function SidebarGroupLabel({
  className,
  asChild = false,
  ...props
}: React.ComponentProps<"div"> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "div";

  return (
    <Comp
      data-slot="sidebar-group-label"
      data-sidebar="group-label"
      className={cn(
        "text-sidebar-foreground/70 ring-sidebar-ring flex h-8 shrink-0 items-center rounded-md px-2 text-xs font-medium outline-hidden transition-[margin,opacity] duration-200 ease-linear focus-visible:ring-2 [&>svg]:size-4 [&>svg]:shrink-0",
        "group-data-[collapsible=icon]:-mt-8 group-data-[collapsible=icon]:opacity-0",
        className
      )}
      {...props}
    />
  );
}

function SidebarGroupAction({
  className,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "button";

  return (
    <Comp
      data-slot="sidebar-group-action"
      data-sidebar="group-action"
      className={cn(
        "text-sidebar-foreground ring-sidebar-ring hover:bg-sidebar-accent hover:text-sidebar-accent-foreground absolute top-3.5 right-3 flex aspect-square w-5 items-center justify-center rounded-md p-0 outline-hidden transition-transform focus-visible:ring-2 [&>svg]:size-4 [&>svg]:shrink-0",
        "after:absolute after:-inset-2 md:after:hidden",
        "group-data-[collapsible=icon]:hidden",
        className
      )}
      {...props}
    />
  );
}

function SidebarGroupContent({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sidebar-group-content"
      data-sidebar="group-content"
      className={cn("w-full text-sm", className)}
      {...props}
    />
  );
}

function SidebarMenu({ className, ...props }: React.ComponentProps<"ul">) {
  return (
    <ul
      data-slot="sidebar-menu"
      data-sidebar="menu"
      className={cn("flex w-full min-w-0 flex-col gap-1", className)}
      {...props}
    />
  );
}

function SidebarMenuItem({ className, ...props }: React.ComponentProps<"li">) {
  return (
    <li
      data-slot="sidebar-menu-item"
      data-sidebar="menu-item"
      className={cn("group/menu-item relative", className)}
      {...props}
    />
  );
}

const sidebarMenuButtonVariants = cva(
  "peer/menu-button flex w-full items-center gap-2 overflow-hidden rounded-md p-2 text-left text-sm outline-hidden ring-sidebar-ring transition-[width,height,padding] hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 active:bg-sidebar-accent active:text-sidebar-accent-foreground disabled:pointer-events-none disabled:opacity-50 group-has-data-[sidebar=menu-action]/menu-item:pr-8 aria-disabled:pointer-events-none aria-disabled:opacity-50 data-[active=true]:bg-sidebar-accent data-[active=true]:font-medium data-[active=true]:text-sidebar-accent-foreground data-[state=open]:hover:bg-sidebar-accent data-[state=open]:hover:text-sidebar-accent-foreground group-data-[collapsible=icon]:size-8! group-data-[collapsible=icon]:p-2! [&>span:last-child]:truncate [&>svg]:size-4 [&>svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
        primary:
          "bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground active:bg-primary/90 active:text-primary-foreground",
        outline:
          "ring-1 ring-border bg-background hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
      },
      size: {
        default: "h-8 text-sm",
        sm: "h-7 text-xs",
        lg: "h-12 text-sm group-data-[collapsible=icon]:p-0!",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

function SidebarMenuButton({
  asChild = false,
  isActive = false,
  variant = "default",
  size = "default",
  tooltip,
  className,
  name,
  ...props
}: React.ComponentProps<"button"> & {
  asChild?: boolean;
  isActive?: boolean;
  tooltip?: string | React.ComponentProps<typeof TooltipContent>;
  name: string;
} & VariantProps<typeof sidebarMenuButtonVariants>) {
  const Comp = asChild ? Slot : "button";
  const { isMobile, state, peek } = useSidebar(name);

  const button = (
    <Comp
      data-slot="sidebar-menu-button"
      data-sidebar="menu-button"
      data-size={size}
      data-active={isActive}
      className={cn(sidebarMenuButtonVariants({ variant, size }), className)}
      {...props}
    />
  );

  if (!tooltip) {
    return button;
  }

  if (typeof tooltip === "string") {
    tooltip = {
      children: tooltip,
    };
  }

  // A tooltip that cannot show still takes the first Escape: while the sidebar
  // peeks open over the page, Escape must close it, so none opens, and one that
  // is still closing goes at once: hidden, its exit animation may never end.
  return (
    <Tooltip open={peek ? false : undefined}>
      <TooltipTrigger asChild>{button}</TooltipTrigger>
      {peek ? null : (
        <TooltipContent
          side="right"
          align="center"
          hidden={state !== "collapsed" || isMobile}
          {...tooltip}
        />
      )}
    </Tooltip>
  );
}

function SidebarMenuAction({
  className,
  asChild = false,
  showOnHover = false,
  ...props
}: React.ComponentProps<"button"> & {
  asChild?: boolean;
  showOnHover?: boolean;
}) {
  const Comp = asChild ? Slot : "button";

  return (
    <Comp
      data-slot="sidebar-menu-action"
      data-sidebar="menu-action"
      className={cn(
        "text-sidebar-foreground ring-sidebar-ring hover:bg-sidebar-accent hover:text-sidebar-accent-foreground peer-hover/menu-button:text-sidebar-accent-foreground absolute top-1.5 right-1 flex aspect-square w-5 items-center justify-center rounded-md p-0 outline-hidden transition-transform focus-visible:ring-2 [&>svg]:size-4 [&>svg]:shrink-0",
        "after:absolute after:-inset-2 md:after:hidden",
        "peer-data-[size=sm]/menu-button:top-1",
        "peer-data-[size=default]/menu-button:top-1.5",
        "peer-data-[size=lg]/menu-button:top-2.5",
        "group-data-[collapsible=icon]:hidden",
        showOnHover &&
          "peer-data-[active=true]/menu-button:text-sidebar-accent-foreground group-focus-within/menu-item:opacity-100 group-hover/menu-item:opacity-100 data-[state=open]:opacity-100 md:opacity-0",
        className
      )}
      {...props}
    />
  );
}

function SidebarMenuBadge({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sidebar-menu-badge"
      data-sidebar="menu-badge"
      className={cn(
        "text-sidebar-foreground pointer-events-none absolute right-1 flex h-5 min-w-5 items-center justify-center rounded-md px-1 text-xs font-medium tabular-nums select-none",
        "peer-hover/menu-button:text-sidebar-accent-foreground peer-data-[active=true]/menu-button:text-sidebar-accent-foreground",
        "peer-data-[size=sm]/menu-button:top-1",
        "peer-data-[size=default]/menu-button:top-1.5",
        "peer-data-[size=lg]/menu-button:top-2.5",
        "group-data-[collapsible=icon]:hidden",
        className
      )}
      {...props}
    />
  );
}

function SidebarMenuSkeleton({
  className,
  showIcon = false,
  ...props
}: React.ComponentProps<"div"> & {
  showIcon?: boolean;
}) {
  const width = React.useMemo(() => {
    return `${Math.floor(Math.random() * 40) + 50}%`;
  }, []);

  return (
    <div
      data-slot="sidebar-menu-skeleton"
      data-sidebar="menu-skeleton"
      className={cn("flex h-8 items-center gap-2 rounded-md px-2", className)}
      {...props}
    >
      {showIcon && (
        <Skeleton
          className="size-4 rounded-md"
          data-sidebar="menu-skeleton-icon"
        />
      )}
      <Skeleton
        className="h-4 max-w-(--skeleton-width) flex-1"
        data-sidebar="menu-skeleton-text"
        style={
          {
            "--skeleton-width": width,
          } as React.CSSProperties
        }
      />
    </div>
  );
}

function SidebarMenuSub({ className, ...props }: React.ComponentProps<"ul">) {
  return (
    <ul
      data-slot="sidebar-menu-sub"
      data-sidebar="menu-sub"
      className={cn(
        "border-sidebar-border mx-3.5 flex min-w-0 translate-x-px flex-col gap-1 border-l px-2.5 py-0.5",
        "group-data-[collapsible=icon]:hidden",
        className
      )}
      {...props}
    />
  );
}

function SidebarMenuSubItem({
  className,
  ...props
}: React.ComponentProps<"li">) {
  return (
    <li
      data-slot="sidebar-menu-sub-item"
      data-sidebar="menu-sub-item"
      className={cn("group/menu-sub-item relative", className)}
      {...props}
    />
  );
}

function SidebarMenuSubButton({
  asChild = false,
  size = "md",
  isActive = false,
  className,
  ...props
}: React.ComponentProps<"a"> & {
  asChild?: boolean;
  size?: "sm" | "md";
  isActive?: boolean;
}) {
  const Comp = asChild ? Slot : "a";

  return (
    <Comp
      data-slot="sidebar-menu-sub-button"
      data-sidebar="menu-sub-button"
      data-size={size}
      data-active={isActive}
      className={cn(
        "text-sidebar-foreground ring-sidebar-ring hover:bg-sidebar-accent hover:text-sidebar-accent-foreground active:bg-sidebar-accent active:text-sidebar-accent-foreground [&>svg]:text-sidebar-accent-foreground flex h-7 min-w-0 -translate-x-px items-center gap-2 overflow-hidden rounded-md px-2 outline-hidden focus-visible:ring-2 disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 [&>span:last-child]:truncate [&>svg]:size-4 [&>svg]:shrink-0",
        "data-[active=true]:bg-sidebar-accent data-[active=true]:text-sidebar-accent-foreground",
        size === "sm" && "text-xs",
        size === "md" && "text-sm",
        "group-data-[collapsible=icon]:hidden",
        className
      )}
      {...props}
    />
  );
}

export {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInput,
  SidebarInset,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSkeleton,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarProvider,
  SidebarRail,
  SidebarSeparator,
  SidebarTrigger,
  useSidebar,
};
