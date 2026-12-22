import React from "react";
import { render, screen } from "@testing-library/react";
import { Badge } from "../components/badge";
import { TabLayout } from "../custom/tab-layout";
import { describeElement, findAnchor } from "../lib/page-anchors";

/**
 * The optional `testId` on a tab: where it is written, and that page notes
 * find a tab by it when its label no longer says which one it is.
 */

jest.mock("next/navigation", () => ({
  usePathname: () => "/overview",
  useSearchParams: () => new URLSearchParams(""),
}));

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({ children, ...props }: React.ComponentProps<"a">) => (
    <a {...props}>{children}</a>
  ),
}));

type Props = React.ComponentProps<typeof TabLayout>;

const tabs: Props["tabList"] = [
  { href: "/overview", label: "Overview", testId: "item-tab-overview" },
  {
    href: "/files",
    label: "Files",
    fallback: <p>Loading</p>,
    testId: "item-tab-files",
  },
  {
    href: "/archive",
    label: "Archive",
    disabled: true,
    testId: "item-tab-archive",
  },
  { href: "/history", label: "History" },
];

function tabMarkup(props: Omit<Props, "children">) {
  const { unmount } = render(
    <TabLayout {...props}>
      <div />
    </TabLayout>
  );
  const markup = screen.getAllByRole("tab").map((tab) => tab.outerHTML);
  unmount();
  return markup;
}

describe.each([
  ["horizontal", "default"],
  ["horizontal", "simple"],
  ["vertical", "default"],
  ["vertical", "simple"],
] as const)("TabLayout testId, %s %s", (orientation, variant) => {
  it.each([
    ["the active tab", "Overview", "item-tab-overview"],
    ["a tab with a fallback", "Files", "item-tab-files"],
    ["a disabled tab", "Archive", "item-tab-archive"],
  ])("is on the role=tab element of %s", (_, name, testId) => {
    render(
      <TabLayout tabList={tabs} orientation={orientation} variant={variant}>
        <div />
      </TabLayout>
    );
    expect(screen.getByTestId(testId)).toBe(screen.getByRole("tab", { name }));
  });

  it("writes no attribute for an empty testId", () => {
    const tabList = [{ href: "/overview", label: "Overview", testId: "" }];
    expect(tabMarkup({ tabList, orientation, variant }).join("")).not.toContain(
      "data-testid"
    );
  });

  it("adds that attribute and nothing else, and only to the tabs that have it", () => {
    const without = tabMarkup({
      tabList: tabs.map((tab) => ({ ...tab, testId: undefined })),
      orientation,
      variant,
    });
    expect(without.join("")).not.toContain("data-testid");

    expect(tabMarkup({ tabList: tabs, orientation, variant })).toEqual(
      without.map((markup, index) => {
        const testId = tabs[index]?.testId;
        return testId
          ? markup.replace(
              '<span role="tab"',
              `<span role="tab" data-testid="${testId}"`
            )
          : markup;
      })
    );
  });
});

describe("a page note on a tab with a testId", () => {
  function page(files: { label: string; count?: number }, elsewhere?: string) {
    return (
      <main aria-label="Item">
        {elsewhere && (
          <span role="tab" aria-selected="false">
            {elsewhere}
          </span>
        )}
        <TabLayout
          tabList={[
            { href: "/overview", label: "Overview" },
            {
              href: "/files",
              label: files.label,
              badge: files.count && <Badge>{files.count}</Badge>,
              testId: "item-tab-files",
            },
          ]}
        >
          <div />
        </TabLayout>
      </main>
    );
  }

  it("holds the test id as the tab's own", () => {
    render(page({ label: "Files", count: 2 }));
    expect(
      describeElement(screen.getByRole("tab", { name: /^Files/ })).testId
    ).toEqual({ id: "item-tab-files", inside: false, unique: true });
  });

  it("finds the tab after its label and badge have changed", () => {
    const { unmount } = render(page({ label: "Files", count: 2 }));
    const anchor = describeElement(screen.getByRole("tab", { name: /^Files/ }));
    unmount();

    render(page({ label: "Documents", count: 3 }));
    expect(findAnchor(anchor, document)).toBe(
      screen.getByRole("tab", { name: /^Documents/ })
    );
  });

  it("finds the tab when another tab on the page has the same label", () => {
    render(page({ label: "Files" }, "Files"));
    const [other, tab] = screen.getAllByRole("tab", { name: "Files" });
    const anchor = describeElement(tab as Element);
    // The name alone does not say which one it is.
    expect(anchor.nameUnique).not.toBe(true);
    expect(findAnchor(anchor, document)).toBe(tab);
    expect(tab).not.toBe(other);
  });
});
