/**
 * The saved pin of the app shell's rail, for a server layout to read.
 *
 * With `contentMin`, the rail folds to icons below a width and can be pinned
 * open there. The pin is its own cookie, so the wide-screen choice that
 * `sidebar_state_app-shell` keeps is neither read nor changed by it. A layout
 * reads it before it renders the shell:
 *
 * ```tsx
 * const pinned = parseRailPin((await cookies()).get(RAIL_PIN_COOKIE)?.value);
 * <AppShell contentMin={1000} defaultRailPinned={pinned} … />
 * ```
 *
 * This module has no `"use client"` and imports nothing, so a server component
 * can use it.
 */

/** The cookie the shell writes when the rail is pinned or unpinned. */
export const RAIL_PIN_COOKIE = "sidebar_pin_app-shell";

/** One year, in seconds. */
export const RAIL_PIN_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/**
 * Whether a cookie's value is a pin. Only `open` is; anything else (a missing
 * cookie, `none`, a value that someone made up) counts as no pin.
 */
export function parseRailPin(value: string | null | undefined): boolean {
  return value === "open";
}

/**
 * The cookie the shell writes, as a `document.cookie` string. A server that
 * sets the cookie itself (Safari caps a cookie written by script at 7 days)
 * sets the same name and value, with its own `Set-Cookie` attributes.
 */
export function railPinCookie(pinned: boolean): string {
  return `${RAIL_PIN_COOKIE}=${pinned ? "open" : "none"}; path=/; max-age=${RAIL_PIN_COOKIE_MAX_AGE}; SameSite=Lax`;
}
