"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@ayasofyazilim-clomerce/ui/components/alert-dialog";

export type NavigationGuardLabels = {
  /** Dialog title. Default: "Leave this page?" */
  title?: string;
  /** Dialog text when the active guard passes no `message`. */
  description?: string;
  /** The button that leaves the page. Default: "Leave" */
  leave?: string;
  /** The button that closes the dialog. Default: "Stay" */
  stay?: string;
};

export type NavigationGuardProviderProps = {
  labels?: NavigationGuardLabels;
  children: React.ReactNode;
};

export type UseNavigationGuardOptions = {
  /** Guards while true, typically "the page has unsaved changes". */
  when: boolean;
  /**
   * The dialog text for this guard. It may change while the guard is on; the
   * value at the moment the dialog opens is shown.
   */
  message?: string;
};

export type GuardedNavigateOptions = {
  /** Replace the current history entry instead of pushing one. */
  replace?: boolean;
  /** Passed to the router. Default: Next's default (true). */
  scroll?: boolean;
};

/** The event `next/link` passes to `onNavigate`. */
export type LinkNavigateEvent = { preventDefault: () => void };

export type GuardedNavigation = {
  /**
   * The `onNavigate` handler for a `next/link` to `href`:
   * `<Link href={href} onNavigate={onNavigate(href)} />`. Outside a
   * `NavigationGuardProvider` it returns `undefined`, so the link behaves as
   * before.
   */
  onNavigate: (
    href: string,
    options?: GuardedNavigateOptions
  ) => ((event: LinkNavigateEvent) => void) | undefined;
  /** `router.push(href)` (or `replace`), after asking while a guard is on. */
  push: (href: string, options?: GuardedNavigateOptions) => void;
};

const DEFAULT_LABELS: Required<NavigationGuardLabels> = {
  title: "Leave this page?",
  description:
    "You have unsaved changes. If you leave this page, they will be lost.",
  leave: "Leave",
  stay: "Stay",
};

type GuardState = { message?: string };

type NavigationGuardContextValue = {
  register: (id: string, guard: React.RefObject<GuardState>) => () => void;
  isGuarded: () => boolean;
  request: (href: string, options?: GuardedNavigateOptions) => void;
};

const NavigationGuardContext =
  React.createContext<NavigationGuardContextValue | null>(null);

type Router = ReturnType<typeof useRouter>;

function navigate(
  router: Router,
  href: string,
  options: GuardedNavigateOptions | undefined
) {
  // Without `scroll` the router gets the href alone, as a plain push would.
  if (options?.scroll === undefined) {
    if (options?.replace) router.replace(href);
    else router.push(href);
    return;
  }
  const routerOptions = { scroll: options.scroll };
  if (options.replace) router.replace(href, routerOptions);
  else router.push(href, routerOptions);
}

/**
 * Where focus goes when the dialog closes: the element that asked to leave.
 * A menu closes as the dialog opens and takes its items with it, so for a
 * choice made in a menu it is the button that opened the menu, the element
 * whose `aria-controls` names it (for a submenu, the outer menu's button).
 */
function focusReturnTarget(): HTMLElement | null {
  if (typeof document === "undefined") return null;
  let target =
    document.activeElement instanceof HTMLElement &&
    document.activeElement !== document.body
      ? document.activeElement
      : null;
  // A few levels cover nested submenus; the limit stops a loop in odd markup.
  for (let depth = 0; target && depth < 5; depth += 1) {
    const menu = target.closest<HTMLElement>('[role="menu"]');
    if (!menu?.id) break;
    const opener = Array.from(
      document.querySelectorAll<HTMLElement>("[aria-controls]")
    ).find((element) =>
      element.getAttribute("aria-controls")?.split(/\s+/).includes(menu.id)
    );
    if (!opener) break;
    target = opener;
  }
  return target;
}

type PendingNavigation = {
  href: string;
  options?: GuardedNavigateOptions;
  message?: string;
};

/**
 * Holds the page's navigation guards and shows one "Leave this page?" dialog
 * when a guarded link or `push` runs. While a guard is on, closing or
 * reloading the tab gets the browser's own warning too. Back and Forward are
 * not intercepted: the App Router cannot cancel them.
 */
export function NavigationGuardProvider({
  labels,
  children,
}: NavigationGuardProviderProps): React.JSX.Element {
  const router = useRouter();
  const routerRef = React.useRef(router);
  React.useEffect(() => {
    routerRef.current = router;
  }, [router]);
  const guards = React.useRef(new Map<string, React.RefObject<GuardState>>());
  const [guardCount, setGuardCount] = React.useState(0);
  // `pending` outlives `open`, so the text doesn't change while the dialog
  // animates out.
  const [pending, setPending] = React.useState<PendingNavigation | null>(null);
  const [open, setOpen] = React.useState(false);
  // Found when the dialog opens, while a menu that asked is still open.
  const returnFocus = React.useRef<HTMLElement | null>(null);
  const text = { ...DEFAULT_LABELS, ...labels };

  const value = React.useMemo<NavigationGuardContextValue>(
    () => ({
      register: (id, guard) => {
        guards.current.set(id, guard);
        setGuardCount(guards.current.size);
        return () => {
          guards.current.delete(id);
          setGuardCount(guards.current.size);
        };
      },
      isGuarded: () => guards.current.size > 0,
      request: (href, options) => {
        if (guards.current.size === 0) {
          navigate(routerRef.current, href, options);
          return;
        }
        // The message is read now, when the dialog opens, so a guard can
        // show a count that changed since it was turned on.
        const message = Array.from(guards.current.values()).find(
          (guard) => guard.current.message
        )?.current.message;
        returnFocus.current = focusReturnTarget();
        setPending({ href, options, message });
        setOpen(true);
      },
    }),
    []
  );

  React.useEffect(() => {
    if (guardCount === 0) return undefined;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      // Older browsers show the prompt only when `returnValue` is set.
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [guardCount]);

  const leave = () => {
    setOpen(false);
    if (pending) navigate(routerRef.current, pending.href, pending.options);
  };

  return (
    <NavigationGuardContext.Provider value={value}>
      {children}
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent
          data-slot="navigation-guard-dialog"
          onCloseAutoFocus={(event) => {
            const target = returnFocus.current;
            returnFocus.current = null;
            // Radix gives focus back to the dialog's trigger, and this dialog
            // has none: it opens from code. Focus would fall to the page.
            if (target?.isConnected) {
              event.preventDefault();
              target.focus();
            }
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>{text.title}</AlertDialogTitle>
            <AlertDialogDescription>
              {pending?.message ?? text.description}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="navigation-guard-stay">
              {text.stay}
            </AlertDialogCancel>
            <AlertDialogAction
              data-testid="navigation-guard-leave"
              onClick={leave}
            >
              {text.leave}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </NavigationGuardContext.Provider>
  );
}

/**
 * Guards the page while `when` is true: guarded links and `push` ask first,
 * and the browser warns before the tab closes or reloads. Does nothing outside
 * a `NavigationGuardProvider`. `router.refresh()` and server actions are not
 * affected.
 */
export function useNavigationGuard({
  when,
  message,
}: UseNavigationGuardOptions): void {
  const context = React.useContext(NavigationGuardContext);
  const id = React.useId();
  const guard = React.useRef<GuardState>({ message });
  React.useEffect(() => {
    guard.current.message = message;
  }, [message]);
  React.useEffect(() => {
    if (!context || !when) return undefined;
    return context.register(id, guard);
  }, [context, when, id]);
}

/**
 * Navigation that respects the page's guards: `onNavigate(href)` for a
 * `next/link`, and `push(href)` for code that navigates. Outside a
 * `NavigationGuardProvider` it navigates as the router does.
 */
export function useGuardedNavigation(): GuardedNavigation {
  const context = React.useContext(NavigationGuardContext);
  const router = useRouter();
  return React.useMemo<GuardedNavigation>(
    () => ({
      onNavigate: (href, options) => {
        if (!context) return undefined;
        return (event) => {
          if (!context.isGuarded()) return;
          event.preventDefault();
          context.request(href, options);
        };
      },
      push: (href, options) => {
        if (context) context.request(href, options);
        else navigate(router, href, options);
      },
    }),
    [context, router]
  );
}
