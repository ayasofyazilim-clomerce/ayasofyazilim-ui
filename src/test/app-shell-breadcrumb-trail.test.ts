import {
  breadcrumbTrail,
  isGuidSegment,
  type BreadcrumbSegmentTitle,
} from "../custom/app-shell/breadcrumb-trail";
import type { AppShellNavGroup } from "../custom/app-shell/types";

const GUID = "3f2c9a1e-7b4d-4e8a-9c1f-2a6b5d8e0f11";
const ROOT = "/en";

const nav: AppShellNavGroup[] = [
  {
    id: "main",
    label: "Main",
    items: [
      {
        id: "operations",
        label: "Operations",
        items: [
          { id: "orders", href: "/en/ops/orders", label: "Orders" },
          { id: "stock", href: "/en/ops/stock", label: "Stock" },
        ],
      },
    ],
  },
];

const folderNav: AppShellNavGroup[] = [
  {
    id: "main",
    label: "Main",
    items: [
      {
        id: "/en/reports",
        label: "Reports",
        items: [{ id: "daily", href: "/en/reports/daily", label: "Daily" }],
      },
    ],
  },
];

function titles(
  ...entries: BreadcrumbSegmentTitle[]
): ReadonlyMap<string, BreadcrumbSegmentTitle> {
  return new Map(entries.map((entry) => [entry.segment, entry]));
}

describe("isGuidSegment", () => {
  it("accepts GUIDs with or without dashes, in either case", () => {
    expect(isGuidSegment(GUID)).toBe(true);
    expect(isGuidSegment(GUID.replace(/-/g, ""))).toBe(true);
    expect(isGuidSegment(GUID.toUpperCase())).toBe(true);
  });

  it("rejects other segments", () => {
    expect(isGuidSegment("orders")).toBe(false);
    expect(isGuidSegment("42-new")).toBe(false);
  });
});

describe("breadcrumbTrail", () => {
  it("takes the deepest nav entry, then the remaining segments", () => {
    expect(
      breadcrumbTrail({
        pathname: "/en/ops/orders/42-new",
        nav,
        rootPath: ROOT,
      })
    ).toEqual([
      { label: "Operations" },
      { label: "Orders", href: "/en/ops/orders" },
      { label: "42-new" },
    ]);
  });

  it("gives the entry as the last crumb when nothing follows", () => {
    expect(
      breadcrumbTrail({ pathname: "/en/ops/stock", nav, rootPath: ROOT })
    ).toEqual([{ label: "Operations" }, { label: "Stock" }]);
  });

  it("matches a folder only through itemPath", () => {
    expect(
      breadcrumbTrail({ pathname: "/en/reports", nav: folderNav, rootPath: ROOT })
    ).toEqual([
      { label: "Home", href: "/en" },
      { label: "reports" },
    ]);
    expect(
      breadcrumbTrail({
        pathname: "/en/reports",
        nav: folderNav,
        rootPath: ROOT,
        itemPath: (item) => item.href ?? item.id,
      })
    ).toEqual([{ label: "Reports" }]);
  });

  it("shows Home and the segments outside the nav", () => {
    expect(
      breadcrumbTrail({ pathname: "/en/other/page", nav, rootPath: ROOT })
    ).toEqual([
      { label: "Home", href: "/en" },
      { label: "other", href: "/en/other" },
      { label: "page" },
    ]);
  });

  it("does not match a root item for a page under it", () => {
    expect(
      breadcrumbTrail({ pathname: "/en/home", nav: [], rootPath: ROOT })
    ).toEqual([{ label: "Home", href: "/en" }, { label: "home" }]);
  });

  it("skips GUID segments, and shows a titled GUID", () => {
    expect(
      breadcrumbTrail({
        pathname: `/en/ops/orders/${GUID}`,
        nav,
        rootPath: ROOT,
      })
    ).toEqual([{ label: "Operations" }, { label: "Orders" }]);
    expect(
      breadcrumbTrail({
        pathname: `/en/ops/orders/${GUID}`,
        nav,
        rootPath: ROOT,
        titles: titles({ segment: GUID, title: "Alpha" }),
      })
    ).toEqual([
      { label: "Operations" },
      { label: "Orders", href: "/en/ops/orders" },
      { label: "Alpha" },
    ]);
  });

  it("keeps a pending crumb for an id no title names, with pendingIds", () => {
    expect(
      breadcrumbTrail({
        pathname: `/en/ops/orders/${GUID}`,
        nav,
        rootPath: ROOT,
        pendingIds: true,
      })
    ).toEqual([
      { label: "Operations" },
      { label: "Orders", href: "/en/ops/orders" },
      { label: "", pending: true },
    ]);
    expect(
      breadcrumbTrail({
        pathname: `/en/ops/orders/${GUID}/claims`,
        nav,
        rootPath: ROOT,
        pendingIds: true,
      })
    ).toEqual([
      { label: "Operations" },
      { label: "Orders", href: "/en/ops/orders" },
      { label: "", href: `/en/ops/orders/${GUID}`, pending: true },
      { label: "claims" },
    ]);
  });

  it("names an id by its title even with pendingIds", () => {
    expect(
      breadcrumbTrail({
        pathname: `/en/ops/orders/${GUID}`,
        nav,
        rootPath: ROOT,
        pendingIds: true,
        titles: titles({ segment: GUID, title: "Alpha" }),
      })
    ).toEqual([
      { label: "Operations" },
      { label: "Orders", href: "/en/ops/orders" },
      { label: "Alpha" },
    ]);
  });

  it("replaces the label of a segment that is not an id", () => {
    expect(
      breadcrumbTrail({
        pathname: "/en/audit/details",
        nav: [],
        rootPath: ROOT,
        titles: titles({ segment: "details", title: "Details of the log" }),
      })
    ).toEqual([
      { label: "Home", href: "/en" },
      { label: "audit", href: "/en/audit" },
      { label: "Details of the log" },
    ]);
  });

  it("uses a title's href, except on the last crumb", () => {
    const withHref = titles({
      segment: GUID,
      title: "Alpha",
      href: "/en/ops/alpha-view",
    });
    expect(
      breadcrumbTrail({
        pathname: `/en/ops/orders/${GUID}/claims`,
        nav,
        rootPath: ROOT,
        titles: withHref,
      })
    ).toEqual([
      { label: "Operations" },
      { label: "Orders", href: "/en/ops/orders" },
      { label: "Alpha", href: "/en/ops/alpha-view" },
      { label: "claims" },
    ]);
    expect(
      breadcrumbTrail({
        pathname: `/en/ops/orders/${GUID}`,
        nav,
        rootPath: ROOT,
        titles: withHref,
      })
    ).toEqual([
      { label: "Operations" },
      { label: "Orders", href: "/en/ops/orders" },
      { label: "Alpha" },
    ]);
  });

  it("ignores query strings, hashes and trailing slashes", () => {
    expect(
      breadcrumbTrail({
        pathname: "/en/ops/orders/?tab=2#top",
        nav,
        rootPath: ROOT,
      })
    ).toEqual([{ label: "Operations" }, { label: "Orders" }]);
  });

  it("translates a segment with segmentLabels", () => {
    expect(
      breadcrumbTrail({
        pathname: "/en/ops/extra",
        nav,
        rootPath: ROOT,
        segmentLabels: { extra: "Extra", ops: "Operations" },
      })
    ).toEqual([
      { label: "Home", href: "/en" },
      { label: "Operations", href: "/en/ops" },
      { label: "Extra" },
    ]);
  });

  it("names Home 'Home' by default and uses homeLabel when given", () => {
    expect(
      breadcrumbTrail({ pathname: "/en/x", nav, rootPath: ROOT })[0]?.label
    ).toBe("Home");
    expect(
      breadcrumbTrail({
        pathname: "/en/x",
        nav,
        rootPath: ROOT,
        homeLabel: "Start page",
      })[0]
    ).toEqual({ label: "Start page", href: "/en" });
  });

  it("ignores a rootPath that does not prefix the path", () => {
    expect(
      breadcrumbTrail({ pathname: "/fr/ops/orders", nav, rootPath: ROOT })
    ).toEqual([
      { label: "Home", href: "/" },
      { label: "fr", href: "/fr" },
      { label: "ops", href: "/fr/ops" },
      { label: "orders" },
    ]);
  });

  it("ignores entries outside the root", () => {
    const mixed: AppShellNavGroup[] = [
      {
        id: "main",
        label: "Main",
        items: [
          { id: "fr", href: "/fr/ops", label: "French" },
          { id: "ops", href: "/en/ops", label: "Operations" },
        ],
      },
    ];
    expect(
      breadcrumbTrail({ pathname: "/en/ops/x", nav: mixed, rootPath: ROOT })
    ).toEqual([{ label: "Operations", href: "/en/ops" }, { label: "x" }]);
  });

  it("overrides isIdSegment", () => {
    expect(
      breadcrumbTrail({
        pathname: `/en/ops/orders/${GUID}`,
        nav,
        rootPath: ROOT,
        isIdSegment: () => false,
      })
    ).toEqual([
      { label: "Operations" },
      { label: "Orders", href: "/en/ops/orders" },
      { label: GUID },
    ]);
  });
});
