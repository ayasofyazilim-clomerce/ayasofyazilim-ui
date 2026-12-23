import type { AppShellNavItem } from "./types";

/** The items listed under one heading. */
export type NavItemSection = { label: string; items: AppShellNavItem[] };

/**
 * The items of one module or folder as the nav lists them: the ones without a
 * `section`, then the sections in first-seen order. Items of one section are
 * together even when they are apart in `items`, and a section always has an
 * item. An empty `section` counts as none.
 */
export function navSections(items: readonly AppShellNavItem[]): {
  loose: AppShellNavItem[];
  sections: NavItemSection[];
} {
  const loose: AppShellNavItem[] = [];
  const sections = new Map<string, AppShellNavItem[]>();
  for (const item of items) {
    if (!item.section) {
      loose.push(item);
      continue;
    }
    const section = sections.get(item.section);
    if (section) section.push(item);
    else sections.set(item.section, [item]);
  }
  return {
    loose,
    sections: Array.from(sections, ([label, listed]) => ({
      label,
      items: listed,
    })),
  };
}

/** The items of one module or folder in the order `navSections` lists them. */
export function inSectionOrder(
  items: readonly AppShellNavItem[]
): AppShellNavItem[] {
  const { loose, sections } = navSections(items);
  return [...loose, ...sections.flatMap((section) => section.items)];
}
