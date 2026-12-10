"use client";

import { useCallback } from "react";
import { useGuardedNavigation } from "@ayasofyazilim-clomerce/ui/custom/navigation-guard";

/**
 * Client-side navigation for the ⌘K menu and shortcuts: `router.push(href)`,
 * after asking while a `NavigationGuardProvider` guard is on.
 */
export function useAppShellNavigate(): (href: string) => void {
  const { push } = useGuardedNavigation();
  return useCallback((href: string) => push(href), [push]);
}
