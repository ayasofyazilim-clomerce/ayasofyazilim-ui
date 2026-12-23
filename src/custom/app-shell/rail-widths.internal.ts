/**
 * The widths the rail layout is built from, in rem, and the window widths
 * `contentMin` derives from them. One place, so the rail's CSS variables, the
 * page list's class and the folds cannot drift apart (a test pins the class).
 */

/** The rail, expanded. */
export const RAIL_EXPANDED_REM = 13.5;
/** The rail, as icons. */
export const RAIL_ICON_REM = 4.25;
/** The page list next to the rail. */
export const PAGE_LIST_REM = 13.125;
/** Tailwind's `md`: from here up the rail layout shows its desktop parts. */
export const DESKTOP_MIN = "48rem";

/** A rem count as CSS, without float noise (`13.5` → `13.5rem`). */
export const remText = (value: number) => `${Number(value.toFixed(4))}rem`;

/** The rail's CSS variables, set on the shell's root. */
export const RAIL_WIDTHS: Readonly<
  Record<"--sidebar-width" | "--sidebar-width-icon", string>
> = {
  "--sidebar-width": remText(RAIL_EXPANDED_REM),
  "--sidebar-width-icon": remText(RAIL_ICON_REM),
};

/** The page list's width class: a Tailwind class cannot be built from the number. */
export const PAGE_LIST_WIDTH_CLASS = "w-[13.125rem]";

/** `contentMin` must be a finite number above 0; anything else is not passed. */
export function isContentMin(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

/** The window widths, as CSS lengths, below which each part folds. */
export type ContentMinFolds = {
  /** Below it the expanded rail shows icons (rail expanded + page list). */
  railIcons: string;
  /** Below it the page list folds while the rail is icons. */
  pageList: string;
  /** Below it the page list folds while the rail stays open. */
  pageListRailOpen: string;
};

/**
 * The folds that keep `<main>` at `contentMin` px (its border box). rem follows
 * the browser's default font size, as Tailwind's breakpoints do.
 */
export function contentMinFolds(contentMin: number): ContentMinFolds {
  const sum = (rem: number) => `calc(${contentMin}px + ${remText(rem)})`;
  return {
    railIcons: sum(RAIL_EXPANDED_REM + PAGE_LIST_REM),
    pageList: sum(RAIL_ICON_REM + PAGE_LIST_REM),
    pageListRailOpen: sum(RAIL_EXPANDED_REM + PAGE_LIST_REM),
  };
}

/** The value as the attribute that scopes the generated CSS. */
export const contentMinAttribute = (contentMin: number) => String(contentMin);
