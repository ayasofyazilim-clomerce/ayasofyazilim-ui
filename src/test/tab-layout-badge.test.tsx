import React from "react";
import { render } from "@testing-library/react";
import { TabLayout } from "../custom/tab-layout";

/**
 * Pins the exact markup of tabs without a badge. The strings were captured on
 * `main` at 0.7.0, before tabs could have a badge, so a diff here means a tab
 * without a badge renders differently: the change has to go, not the string.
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

function Dot({ className }: { className?: string }) {
  return <svg className={className} />;
}

type Orientation = "horizontal" | "vertical";

const TRIGGER: Record<Orientation, string> = {
  horizontal:
    "inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium focus-visible:outline-none focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 px-3 py-1 ring-offset-background transition-all focus-visible:ring-2 focus-visible:ring-offset-2 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow",
  vertical:
    "inline-flex items-center whitespace-nowrap rounded-md text-sm font-medium focus-visible:outline-none focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 px-3 py-1 ring-offset-background transition-all focus-visible:ring-2 focus-visible:ring-offset-2 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow justify-start md:max-w-lg overflow-hidden w-full",
};

const CONTENT =
  "w-full overflow-hidden text-ellipsis data-[state=active]:sticky data-[state=active]:left-0 data-[state=active]:right-0";

const plainTabs = [
  { href: "/overview", label: "Overview", icon: Dot },
  { href: "/tasks", label: "Tasks" },
  { href: "/archive", label: "Archive", disabled: true },
];

function pinnedMarkup(orientation: Orientation) {
  const trigger = TRIGGER[orientation];
  return [
    `<span role="tab" aria-selected="true" data-state="active" class="${trigger}"><a href="/overview" class="${CONTENT}"><svg class="block md:hidden"></svg>Overview</a></span>`,
    `<span role="tab" aria-selected="false" data-state="inactive" class="${trigger}"><a href="/tasks" class="${CONTENT}">Tasks</a></span>`,
    `<span role="tab" aria-selected="false" data-state="inactive" class="${trigger} text-muted-foreground cursor-not-allowed"><span class="${CONTENT}">Archive</span></span>`,
  ];
}

function tabMarkup(
  tabList: React.ComponentProps<typeof TabLayout>["tabList"],
  orientation: Orientation
) {
  const { container, unmount } = render(
    <TabLayout tabList={tabList} orientation={orientation}>
      <div />
    </TabLayout>
  );
  const markup = Array.from(
    container.querySelector('[role="tablist"]')?.children ?? []
  ).map((tab) => tab.outerHTML);
  unmount();
  return markup;
}

describe.each(["horizontal", "vertical"] as const)(
  "TabLayout tabs, %s",
  (orientation) => {
    it("renders a tab without a badge as before", () => {
      expect(tabMarkup(plainTabs, orientation)).toEqual(
        pinnedMarkup(orientation)
      );
    });
  }
);
