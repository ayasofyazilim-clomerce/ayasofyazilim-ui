import React from "react";
import { render, screen } from "@testing-library/react";
import { TabLayout } from "../custom/tab-layout";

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

/** Where each tab leads on a page; the query is compared by its values. */
function linksOn(address: string, hrefs: string[], keepParams?: string[]) {
  [mockPathname = "", mockQuery = ""] = address.split("?");
  const { unmount } = render(
    <TabLayout
      keepParams={keepParams}
      tabList={hrefs.map((href) => ({ href, label: href }))}
    >
      <div />
    </TabLayout>
  );
  const links = screen
    .getAllByRole("link")
    .map((link) => link.getAttribute("href"));
  unmount();
  return links;
}

describe("TabLayout keepParams", () => {
  it.each<[string, string, string[], string[] | undefined, string[]]>([
    ["leaves links alone without the prop", "/a?p=1&q=2", ["/a", "/b?v=x y"], undefined, ["/a", "/b?v=x y"]],
    ["adds the kept parameters only", "/a?p=1&q=2", ["/b", "/c?v=1"], ["p"], ["/b?p=1", "/c?v=1&p=1"]],
    ["leaves out one the address does not have", "/a?q=2", ["/b", "/c?v=1"], ["p"], ["/b", "/c?v=1"]],
    ["lets the tab's own parameter win", "/a?p=1", ["/b?p=2"], ["p"], ["/b?p=2"]],
    ["keeps every value of a repeated one", "/a?p=1&p=2", ["/b"], ["p"], ["/b?p=1&p=2"]],
    ["keeps values that need encoding", "/a?p=x%26y%3D1", ["/b"], ["p"], ["/b?p=x%26y%3D1"]],
    ["keeps a hash last", "/a?p=1", ["/b#part"], ["p"], ["/b?p=1#part"]],
    ["keeps the path as the tab has it", "/a?p=1", ["/b/"], ["p"], ["/b/?p=1"]],
    [
      "does not add a name that another tab of the path uses",
      "/a?status=open",
      ["/a", "/a?status=open", "/b"],
      ["status"],
      ["/a", "/a?status=open", "/b?status=open"],
    ],
    ["keeps the whole address on the active tab's page", "/a?p=1&q=2&q=3", ["/a", "/b"], ["p"], ["/a?p=1&q=2&q=3", "/b?p=1"]],
    ["does so with an empty list too", "/a?q=2", ["/a", "/b"], [], ["/a?q=2", "/b"]],
    ["does so with the tab's own parameter in the address", "/a?q=2&v=1", ["/a?v=1"], [], ["/a?q=2&v=1"]],
    ["adds the active tab's own parameter when it is missing", "/a?q=2", ["/a?v=1", "/a?v=2"], [], ["/a?q=2&v=1", "/a?v=2"]],
    ["leads back from another value of its own parameter", "/a?v=3&q=2&p=1", ["/a?v=1"], ["p"], ["/a?v=1&p=1"]],
    ["leads back to the tab from a page below it", "/a/7?p=1&q=2", ["/a", "/b"], ["p"], ["/a?p=1", "/b?p=1"]],
    ["takes a slash at the end of the address for the same page", "/a/?p=1&q=2", ["/a"], ["p"], ["/a?p=1&q=2"]],
    ["takes a slash at the end of a tab for the same path", "/x?s=1", ["/a", "/a/?s=2"], ["s"], ["/a", "/a/?s=2"]],
    ["reads a question mark inside a value", "/x?p=1", ["/a?next=/b?c"], ["p"], ["/a?next=%2Fb%3Fc&p=1"]],
    ["keeps a hash with another one in it", "/x?p=1", ["/a#b#c"], ["p"], ["/a?p=1#b#c"]],
    ["gives nothing to links out of the app", "/x?p=1", ["https://example.com/a?v=1", "//example.com/a", "mailto:a@example.com"], ["p"], ["https://example.com/a?v=1", "//example.com/a", "mailto:a@example.com"]],
    ["leaves the first tab its own path when no tab matches", "/x?p=1&q=2", ["/a", "/b"], ["p"], ["/a?p=1", "/b?p=1"]],
  ])("%s", (_, address, hrefs, keepParams, expected) => {
    expect(linksOn(address, hrefs, keepParams)).toEqual(expected);
  });

  it("has no link on a disabled tab", () => {
    mockPathname = "/a";
    mockQuery = "p=1";
    render(
      <TabLayout keepParams={["p"]} tabList={[{ href: "/b", label: "B", disabled: true }]}>
        <div />
      </TabLayout>
    );
    expect(screen.queryByRole("link")).toBeNull();
  });
});
