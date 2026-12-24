import { navSections } from "../custom/app-shell/nav-sections.internal";
import {
  currentEntry,
  filterNav,
  firstHref,
  foldNavText,
  foldersAbove,
  navFolderIds,
  navHrefs,
  pruneNav,
} from "../custom/app-shell/nav-tree";
import type { AppShellNavGroup, AppShellNavItem } from "../custom/app-shell/types";

const NAV: AppShellNavGroup[] = [
  {
    id: "main",
    label: "Main",
    items: [
      { id: "home", href: "/", label: "Home" },
      {
        id: "sales",
        label: "Sales",
        items: [
          {
            id: "orders",
            href: "/sales/orders",
            label: "Orders",
            items: [
              {
                id: "drafts",
                href: "/sales/orders/drafts",
                label: "Drafts",
                keywords: ["unsent"],
              },
            ],
          },
          { id: "customers", href: "/sales/customers", label: "Customers" },
        ],
      },
    ],
  },
];

describe("foldersAbove", () => {
  it("lists the folders above the longest match, outermost first", () => {
    expect(foldersAbove(NAV, "/sales/orders/drafts/12")).toEqual([
      "sales",
      "orders",
    ]);
  });

  it("leaves out a folder whose own page is active", () => {
    expect(foldersAbove(NAV, "/sales/orders")).toEqual(["sales"]);
  });

  it("is empty for a top-level page and for no match", () => {
    expect(foldersAbove(NAV, "/")).toEqual([]);
    expect(foldersAbove(NAV, "/elsewhere")).toEqual([]);
  });

  it("asks isActive instead when it is given", () => {
    const isActive = (href: string) => href === "/sales/customers";
    expect(foldersAbove(NAV, "/anything", isActive)).toEqual(["sales"]);
  });
});

describe("filterNav", () => {
  it("is null below two characters", () => {
    expect(filterNav(NAV, "")).toBeNull();
    expect(filterNav(NAV, " d ")).toBeNull();
  });

  it("keeps matches, their folders, and a matching folder's items", () => {
    expect(filterNav(NAV, "draf")).toEqual([
      {
        id: "main",
        label: "Main",
        items: [
          {
            id: "sales",
            label: "Sales",
            items: [NAV[0]!.items[1]!.items![0]],
          },
        ],
      },
    ]);
  });

  it("matches keywords", () => {
    const result = filterNav(NAV, "UNSENT");
    expect(result?.[0]?.items[0]?.items?.[0]?.items?.[0]?.id).toBe("drafts");
  });

  it("returns no groups when nothing matches", () => {
    expect(filterNav(NAV, "zzzz")).toEqual([]);
  });
});

const page = (id: string, section?: string): AppShellNavItem => ({
  id,
  href: `/${id}`,
  label: id,
  section,
});

describe("navSections", () => {
  it("puts unsectioned items first and merges sections in first-seen order", () => {
    const items = [
      page("payslips", "Payroll"),
      page("employees", "People"),
      page("overview"),
      page("bonuses", "Payroll"),
      page("help", ""),
    ];
    const { loose, sections } = navSections(items);
    expect(loose.map((item) => item.id)).toEqual(["overview", "help"]);
    expect(
      sections.map(({ label, items: listed }) => [
        label,
        listed.map((item) => item.id),
      ])
    ).toEqual([
      ["Payroll", ["payslips", "bonuses"]],
      ["People", ["employees"]],
    ]);
  });
});

describe("navSections with spaces around the text", () => {
  it("trims a section, and counts one of only spaces as none", () => {
    const { loose, sections } = navSections([
      page("employees", "People"),
      page("teams", " People "),
      page("blank", "   "),
    ]);
    expect(loose.map((item) => item.id)).toEqual(["blank"]);
    expect(sections.map(({ label, items }) => [label, items.length])).toEqual([
      ["People", 2],
    ]);
  });
});

describe("filterNav with sections", () => {
  const nav: AppShellNavGroup[] = [
    {
      id: "main",
      label: "Main",
      items: [
        {
          id: "hr",
          label: "HR",
          items: [
            page("overview"),
            page("employees", "İnsan"),
            page("teams", "İnsan"),
            page("payslips", "Payroll"),
          ],
        },
      ],
    },
  ];

  it("finds the items of a section by its heading, folded, and keeps it on them", () => {
    const kept = filterNav(nav, "insan")?.[0]?.items[0]?.items;
    expect(kept?.map((item) => [item.id, item.section])).toEqual([
      ["employees", "İnsan"],
      ["teams", "İnsan"],
    ]);
  });
});

describe("foldNavText", () => {
  it("folds case, accents and the dotless i", () => {
    expect(foldNavText("İstanbul")).toBe("istanbul");
    expect(foldNavText("IŞIK")).toBe("isik");
    expect(foldNavText("Café")).toBe("cafe");
    expect(foldNavText("ışık")).toBe("isik");
  });
});

describe("pruneNav", () => {
  it("keeps a nav that needs no pruning as it is", () => {
    const pruned = pruneNav(NAV);
    expect(pruned[0]).toBe(NAV[0]);
  });

  it("drops items and folders with nothing to show, and empty groups", () => {
    const pruned = pruneNav([
      {
        id: "g",
        label: "G",
        items: [
          { id: "nothing", label: "Nothing" },
          { id: "empty", label: "Empty", items: [] },
          { id: "page", label: "Page", href: "/page", items: [] },
          {
            id: "outer",
            label: "Outer",
            items: [{ id: "inner", label: "Inner", items: [] }],
          },
        ],
      },
      { id: "gone", label: "Gone", items: [{ id: "x", label: "X" }] },
    ]);
    expect(pruned).toEqual([
      {
        id: "g",
        label: "G",
        items: [{ id: "page", label: "Page", href: "/page", items: [] }],
      },
    ]);
  });
});

describe("navFolderIds", () => {
  it("lists every folder in tree order", () => {
    expect(navFolderIds(NAV)).toEqual(["sales", "orders"]);
  });
});

describe("firstHref", () => {
  it("is the item's own href, else the first href under it in tree order", () => {
    expect(
      firstHref({
        id: "a",
        label: "A",
        href: "/a",
        items: [{ id: "b", label: "B", href: "/b" }],
      })
    ).toBe("/a");
    expect(
      firstHref({
        id: "a",
        label: "A",
        items: [
          { id: "b", label: "B", items: [{ id: "c", label: "C", href: "/c" }] },
          { id: "d", label: "D", href: "/d" },
        ],
      })
    ).toBe("/c");
  });

  it("is the first page the list shows: unsectioned before sectioned", () => {
    const hr: AppShellNavItem = {
      id: "hr",
      label: "HR",
      items: [page("employees", "People"), page("overview")],
    };
    expect(firstHref(hr)).toBe("/overview");
    // The other helpers keep the order the app gave.
    expect(navHrefs([{ id: "g", label: "G", items: [hr] }])).toEqual([
      "/employees",
      "/overview",
    ]);
  });

  it("skips items with nothing to show, as the shell does", () => {
    const x: AppShellNavItem = {
      id: "hr",
      label: "HR",
      items: [
        // Dropped by `pruneNav`, so its section is not the first one shown.
        { id: "x", label: "X", section: "B" },
        page("a", "A"),
        page("b", "B"),
      ],
    };
    expect(firstHref(x)).toBe("/a");
    const [pruned] = pruneNav([{ id: "g", label: "G", items: [x] }]);
    expect(firstHref(pruned!.items[0]!)).toBe("/a");
  });

  it("follows the sections of a nested folder too", () => {
    expect(
      firstHref({
        id: "hr",
        label: "HR",
        items: [
          page("employees", "People"),
          {
            id: "reports",
            label: "Reports",
            items: [page("yearly", "Archive"), page("monthly")],
          },
        ],
      })
    ).toBe("/monthly");
  });

  it("is undefined for an item with no href anywhere", () => {
    expect(firstHref({ id: "a", label: "A", items: [] })).toBeUndefined();
  });
});

describe("currentEntry", () => {
  it("is the top-level item that is, or holds, the current page", () => {
    expect(currentEntry(NAV, (href) => href === "/")?.id).toBe("home");
    expect(
      currentEntry(NAV, (href) => href === "/sales/orders/drafts")?.id
    ).toBe("sales");
    expect(currentEntry(NAV, () => false)).toBeUndefined();
  });

  it("takes the longest href when the test accepts several", () => {
    const nav: AppShellNavGroup[] = [
      {
        id: "main",
        label: "Main",
        items: [
          { id: "a", href: "/a", label: "A" },
          {
            id: "b",
            label: "B",
            items: [{ id: "ab", href: "/a/b", label: "AB" }],
          },
        ],
      },
    ];
    const prefix = (href: string) =>
      "/a/b" === href || "/a/b".startsWith(`${href}/`);
    expect(currentEntry(nav, prefix)?.id).toBe("b");
  });
});
