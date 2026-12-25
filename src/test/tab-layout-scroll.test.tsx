import React from "react";
import { render } from "@testing-library/react";
import { defaultClassNames, TabLayout } from "../custom/tab-layout";

/**
 * A horizontal tab row wider than its container must scroll, and its first
 * tab must stay reachable.
 *
 * jsdom has no layout, so the classes that decide it are checked:
 * - `max-w-full` caps the row at its container, so `overflow-x-auto` scrolls
 *   it instead of the page clipping it;
 * - `justify-start` keeps the overflow on the right. A centred row that
 *   overflows also spills to the left, where it can't be scrolled to.
 */

jest.mock("next/navigation", () => ({
  usePathname: () => "/one",
  useSearchParams: () => new URLSearchParams(""),
}));

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({ children, ...props }: React.ComponentProps<"a">) => (
    <a {...props}>{children}</a>
  ),
}));

const tabs = Array.from({ length: 8 }, (_, i) => ({
  href: `/${["one", "two", "three", "four", "five", "six", "seven", "eight"][i]}`,
  label: `A rather long tab label ${i + 1}`,
}));

function tabListClasses(
  props: Partial<React.ComponentProps<typeof TabLayout>> = {}
) {
  const { container } = render(
    <TabLayout tabList={tabs} {...props}>
      <p>content</p>
    </TabLayout>
  );
  const list = container.querySelector('[role="tablist"]');
  return (list?.getAttribute("class") ?? "").split(/\s+/);
}

describe("TabLayout horizontal tab row", () => {
  it.each(["default", "simple"] as const)(
    "is capped at its container and scrolls from the start (%s)",
    (variant) => {
      const classes = tabListClasses({ variant });
      expect(classes).toEqual(
        expect.arrayContaining([
          "max-w-full",
          "overflow-x-auto",
          "justify-start",
        ])
      );
      expect(classes).not.toContain("justify-center");
    }
  );

  // Without a position the list does not clip an absolutely positioned child,
  // such as a badge's sr-only words, and that child widens the page.
  it.each(["horizontal", "vertical"] as const)(
    "clips positioned children of a %s list",
    (orientation) => {
      expect(tabListClasses({ orientation })).toContain("relative");
      expect(defaultClassNames[orientation].tabList.split(" ")).toContain(
        "relative"
      );
    }
  );

  it("has no unknown breakpoint prefix", () => {
    expect(tabListClasses().filter((c) => c.startsWith("mx:"))).toEqual([]);
  });

  it("still lets the app override the row's classes", () => {
    const classes = tabListClasses({
      classNames: { horizontal: { tabList: "justify-center" } },
    });
    expect(classes).toContain("justify-center");
    expect(classes).not.toContain("justify-start");
  });

  it("leaves the vertical list as it was", () => {
    const classes = tabListClasses({ orientation: "vertical" });
    expect(classes).toEqual(
      expect.arrayContaining(["flex-col", "justify-start", "md:max-w-[220px]"])
    );
    expect(classes).not.toContain("max-w-full");
  });
});
