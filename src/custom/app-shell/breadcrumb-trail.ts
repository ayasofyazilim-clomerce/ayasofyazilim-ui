import { matchActiveHref, pathOf } from "./match-active-href";
import { walkNav } from "./nav-tree";
import type {
  AppShellBreadcrumb,
  AppShellNavGroup,
  AppShellNavItem,
} from "./types";

/** A page's own title for one path segment, e.g. a record's name for its id. */
export type BreadcrumbSegmentTitle = {
  segment: string;
  title: string;
  href?: string;
};

export type BreadcrumbTrailOptions = {
  pathname: string;
  nav: AppShellNavGroup[];
  /** The path the trail starts below, e.g. a locale segment "/en". Home links here. Default "". */
  rootPath?: string;
  /** Segment (or label key) -> text. A segment without one is shown as is. */
  segmentLabels?: Readonly<Record<string, string | undefined>>;
  /** Titles pages set, by segment (BreadcrumbTitle). */
  titles?: ReadonlyMap<string, BreadcrumbSegmentTitle>;
  /** The page a nav entry stands for. Default: item.href. */
  itemPath?: (item: AppShellNavItem) => string | undefined;
  /** Segments to leave out when no title names them. Default: isGuidSegment. */
  isIdSegment?: (segment: string) => boolean;
  /** Default "Home". */
  homeLabel?: string;
  /**
   * Keep a place for an id segment that no title names yet, as a crumb with
   * `pending: true`, instead of leaving it out. Default false.
   */
  pendingIds?: boolean;
};

const GUID =
  /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i;

/** True for a GUID, with or without dashes, in either case. */
export function isGuidSegment(segment: string): boolean {
  return GUID.test(segment);
}

/**
 * The breadcrumb trail for `pathname`: the nav folders and entry that best
 * match the page, then one crumb per remaining segment. Outside the nav the
 * trail is Home followed by the segments. Paths are compared below `rootPath`.
 */
export function breadcrumbTrail(
  options: BreadcrumbTrailOptions
): AppShellBreadcrumb[] {
  const rootPath = pathOf(options.rootPath ?? "");
  const path = pathOf(options.pathname);
  const root = relativeTo(path, rootPath) === null ? "" : rootPath;
  const relative = relativeTo(path, root) ?? "/";
  const segments = relative.split("/").filter(Boolean);
  const itemPath = options.itemPath ?? ((item) => item.href);
  const isId = options.isIdSegment ?? isGuidSegment;
  const titles = options.titles ?? new Map();
  const labels = options.segmentLabels ?? {};

  const entries = new Map<
    string,
    { item: AppShellNavItem; ancestors: AppShellNavItem[] }
  >();
  walkNav(options.nav, (item, ancestors) => {
    const entryPath = itemPath(item);
    if (!entryPath) return;
    const key = relativeTo(pathOf(entryPath), root);
    if (key === null || entries.has(key)) return;
    entries.set(key, { item, ancestors: [...ancestors] });
  });

  const best = matchActiveHref([...entries.keys()], relative);
  const hit = best === null ? undefined : entries.get(best);
  const trail: AppShellBreadcrumb[] = [];
  let rest = segments;

  if (hit && best !== null) {
    for (const item of [...hit.ancestors, hit.item]) {
      trail.push({ label: item.label, href: itemPath(item) });
    }
    rest = segments.slice(best.split("/").filter(Boolean).length);
  } else {
    trail.push({ label: options.homeLabel ?? "Home", href: root || "/" });
  }

  trail.push(
    ...segmentCrumbs(
      rest,
      root,
      labels,
      titles,
      isId,
      segments,
      options.pendingIds ?? false
    )
  );
  return withoutLastHref(trail);
}

/** The part of `path` below `root`, starting with "/". Null when `path` is not under `root`. */
function relativeTo(path: string, root: string): string | null {
  if (!root) return path;
  if (path === root) return "/";
  return path.startsWith(`${root}/`) ? path.slice(root.length) : null;
}

function segmentCrumbs(
  rest: string[],
  root: string,
  labels: Readonly<Record<string, string | undefined>>,
  titles: ReadonlyMap<string, BreadcrumbSegmentTitle>,
  isId: (segment: string) => boolean,
  all: string[],
  pendingIds: boolean
): AppShellBreadcrumb[] {
  const crumbs: AppShellBreadcrumb[] = [];
  const offset = all.length - rest.length;
  rest.forEach((segment, index) => {
    const href = `${root}/${all.slice(0, offset + index + 1).join("/")}`;
    const title = titles.get(segment);
    if (title) {
      crumbs.push({ label: title.title, href: title.href ?? href });
      return;
    }
    if (isId(segment)) {
      if (pendingIds) crumbs.push({ label: "", href, pending: true });
      return;
    }
    crumbs.push({ label: labels[segment] || segment, href });
  });
  return crumbs;
}

function withoutLastHref(trail: AppShellBreadcrumb[]): AppShellBreadcrumb[] {
  if (trail.length === 0) return trail;
  const last = trail[trail.length - 1]!;
  return [
    ...trail.slice(0, -1),
    last.pending ? { label: last.label, pending: true } : { label: last.label },
  ];
}
