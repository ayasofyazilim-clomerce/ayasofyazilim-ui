import React from "react";
import { render, within } from "@testing-library/react";
import { TabLayout } from "../custom/tab-layout";

// Issue #1088: with a tab whose href is a prefix of another's, the parent tab
// stayed active on the child's page, because "?" was appended to the path even
// with no query string and the prefix walk then matched the parent first.

let mockPathname = "/";
let mockQuery = "";

jest.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
  useSearchParams: () => new URLSearchParams(mockQuery),
}));

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({ children, ...props }: React.ComponentProps<"a">) => (
    <a {...props}>{children}</a>
  ),
}));

function activeTabs(
  tabList: { href: string; label: string }[],
  pathname: string,
  query = ""
) {
  mockPathname = pathname;
  mockQuery = query;
  const { container, unmount } = render(
    <TabLayout tabList={tabList}>
      <div />
    </TabLayout>
  );
  const active = within(container)
    .getAllByRole("tab")
    .filter((tab) => tab.getAttribute("data-state") === "active")
    .map((tab) => tab.textContent);
  unmount();
  return active;
}

describe("TabLayout active tab", () => {
  const nested = [
    { href: "/a", label: "Parent" },
    { href: "/a/b", label: "Child" },
  ];

  it("activates the exact match over a parent prefix", () => {
    expect(activeTabs(nested, "/a/b")).toEqual(["Child"]);
  });

  it("activates the parent on its own page", () => {
    expect(activeTabs(nested, "/a")).toEqual(["Parent"]);
  });

  it("falls back to the closest parent on a deeper page", () => {
    expect(activeTabs(nested, "/a/b/c")).toEqual(["Child"]);
    expect(activeTabs(nested, "/a/x")).toEqual(["Parent"]);
  });

  it("keeps the exact match when the URL has a query string", () => {
    expect(activeTabs(nested, "/a/b", "page=2")).toEqual(["Child"]);
  });

  it("matches a tab whose href includes the query string", () => {
    const byQuery = [
      { href: "/list?view=table", label: "Table" },
      { href: "/list?view=cards", label: "Cards" },
    ];
    expect(activeTabs(byQuery, "/list", "view=cards")).toEqual(["Cards"]);
  });

  it("prefers the href with the query string over the bare path", () => {
    const tabs = [
      { href: "/list", label: "All" },
      { href: "/list?status=open", label: "Open" },
    ];
    expect(activeTabs(tabs, "/list", "status=open")).toEqual(["Open"]);
    expect(activeTabs(tabs, "/list", "status=closed")).toEqual(["All"]);
  });

  it("falls back to the first tab when nothing matches", () => {
    expect(activeTabs(nested, "/elsewhere")).toEqual(["Parent"]);
  });

  it.each([
    ["another value of its parameter", ["/x", "/a?p=1"], "/a", "p=2", "/a?p=1"],
    ["parameters no tab names", ["/a", "/a?view=map"], "/a", "view=map&page=2", "/a?view=map"],
    ["none of the parameters", ["/a?view=list", "/a?view=map"], "/a", "", "/a?view=list"],
    ["a page below a tab with a query", ["/x", "/a?view=map"], "/a/b", "", "/a?view=map"],
    ["a page two levels below", ["/x", "/a", "/a/b"], "/a/b/c/d", "p=1", "/a/b"],
    ["the most parameters that fit", ["/a?p=1", "/a?p=1&q=2"], "/a", "q=2&p=1", "/a?p=1&q=2"],
    ["one of a repeated parameter", ["/a", "/a?p=2"], "/a", "p=1&p=2", "/a?p=2"],
    ["the same value written otherwise", ["/a", "/a?p=a%20b"], "/a", "p=a+b", "/a?p=a%20b"],
    ["an empty value", ["/a", "/a?p="], "/a", "p=", "/a?p="],
    ["a hash in the tab", ["/x", "/a?p=1#part"], "/a", "p=1", "/a?p=1#part"],
    ["the deepest path before parameters", ["/a?p=1", "/a/b"], "/a/b", "p=1", "/a/b"],
    ["a slash at the end of the address", ["/x", "/a"], "/a/", "", "/a"],
    ["a slash at the end of the tab", ["/x", "/a/"], "/a", "", "/a/"],
    ["a page below a tab that ends in a slash", ["/x", "/a/"], "/a/b", "", "/a/"],
    ["whole segments only", ["/x", "/a"], "/ab", "", "/x"],
    ["the root only on itself", ["/x", "/"], "/a", "", "/x"],
    ["the root", ["/x", "/"], "/", "p=1", "/"],
    ["no tab that is only a query", ["/x", "?view=map"], "/a", "view=map", "/x"],
  ])("matches %s", (_, hrefs, pathname, query, expected) => {
    const tabs = hrefs.map((href) => ({ href, label: href }));
    expect(activeTabs(tabs, pathname, query)).toEqual([expected]);
  });

  // Issue #1182: the active tab was marked only with data-state.
  it("marks the active tab with aria-selected", () => {
    mockPathname = "/a/b";
    mockQuery = "";
    const { getByRole } = render(
      <TabLayout tabList={nested}>
        <div />
      </TabLayout>
    );

    expect(getByRole("tab", { selected: true })).toHaveTextContent("Child");
    expect(getByRole("tab", { name: "Parent" })).toHaveAttribute(
      "aria-selected",
      "false"
    );
  });
});
