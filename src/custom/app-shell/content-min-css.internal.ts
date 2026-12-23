import {
  DESKTOP_MIN,
  RAIL_ICON_REM,
  contentMinAttribute,
  contentMinFolds,
  remText,
} from "./rail-widths.internal";

/**
 * The CSS `contentMin` generates. A pixel value from a prop cannot be a
 * Tailwind class, and `var()` does not work in a media condition, so the
 * shell renders this as one `<style>`.
 *
 * Every rule is scoped by `data-app-shell-content-min="<value>"`, which the
 * shell's root, its page list and the page list's button carry themselves, so
 * a shell nested in the page is not matched by an outer shell's rules.
 */

/** The shell's own rail, never the page list or a sidebar inside the page. */
export const RAIL_SELECTOR =
  '> [data-slot="app-shell-body"] > [data-slot="sidebar"]';

export const PAGE_LIST_SELECTOR = '[data-slot="app-shell-page-list"]';
export const PAGE_LIST_BUTTON_SELECTOR =
  '[data-slot="app-shell-page-list-button"]';

export type ContentMinCssOptions = {
  contentMin: number;
  /**
   * `"icon"`: the rail folds to icons, so the page list folds at the icon
   * rail's sum and the first paint is clamped. `"none"`: the rail never
   * folds, so the page list folds at the open rail's sum.
   */
  rail: "icon" | "none";
};

/**
 * - Above the page list's threshold (and from `md` up) the list shows and its
 *   header button hides. The list and the button keep `hidden` and
 *   `hidden md:inline-flex` in their classes: if the policy blocks this
 *   element, the list never shows and the button does, so the pages stay
 *   reachable. The rule is unlayered, so it wins over Tailwind's layers.
 * - From `md` up to the rail's threshold the server's HTML still has the saved
 *   state, and hydration then folds the rail. While the wrapper says it is
 *   settling, the rail takes its icon look in CSS, so nothing moves when the
 *   script arrives.
 */
export function contentMinCss({ contentMin, rail }: ContentMinCssOptions) {
  const folds = contentMinFolds(contentMin);
  const root = `[data-app-shell-content-min="${contentMinAttribute(contentMin)}"]`;
  const pageListFrom =
    rail === "none" ? folds.pageListRailOpen : folds.pageList;

  const css = [
    `@media (width >= ${DESKTOP_MIN}) and (width >= ${pageListFrom}) {`,
    `${root}${PAGE_LIST_SELECTOR}{display:flex}`,
    `${root}${PAGE_LIST_BUTTON_SELECTOR}{display:none}`,
    `}`,
  ];

  if (rail === "icon") {
    const settling = `${root}[data-sidebar-settling="true"]`;
    const own = `${settling} ${RAIL_SELECTOR}`;
    css.push(
      `@media (${DESKTOP_MIN} <= width < ${folds.railIcons}) {`,
      // `--sidebar-width` is an inline style on the wrapper.
      `${settling}{--sidebar-width:${remText(RAIL_ICON_REM)}!important}`,
      `${own} [data-sidebar="content"]{overflow-x:hidden;scrollbar-width:none}`,
      `${own} [data-sidebar="group-label"]{margin-top:-2rem;opacity:0}`,
      `${own} [data-sidebar="menu-button"]{width:2rem;height:2rem;padding:.5rem}`,
      `${own} [data-sidebar="menu-button"]>span:last-child{opacity:0}`,
      `${own} [data-sidebar="menu-action"],${own} [data-sidebar="menu-badge"]{display:none}`,
      `}`,
    );
  }
  return css.join("\n");
}
