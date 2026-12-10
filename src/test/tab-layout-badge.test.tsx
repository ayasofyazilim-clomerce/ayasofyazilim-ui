import React from "react";
import { render, within } from "@testing-library/react";
import { Badge } from "../components/badge";
import { TabLayout } from "../custom/tab-layout";

/**
 * The optional `badge` on a tab, in both orientations.
 *
 * The exact markup of tabs without a badge is pinned. The strings were
 * captured on `main` at 0.7.0, before tabs could have a badge, so a diff there
 * means a tab without a badge renders differently: the change has to go, not
 * the string.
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

    it.each([false, null, undefined])(
      "renders a badge of %s as no badge",
      (badge) => {
        const tabs = plainTabs.map((tab) => ({ ...tab, badge }));
        expect(tabMarkup(tabs, orientation)).toEqual(
          pinnedMarkup(orientation)
        );
      }
    );

    it("renders the badge inside a link tab, after the label", () => {
      const { getByRole } = render(
        <TabLayout
          orientation={orientation}
          tabList={[
            { href: "/overview", label: "Overview", icon: Dot },
            {
              href: "/tasks",
              label: "Tasks",
              badge: <Badge variant="destructive">2</Badge>,
            },
          ]}
        >
          <div />
        </TabLayout>
      );

      const tab = getByRole("tab", { name: /Tasks/ });
      const link = within(tab).getByRole("link");
      expect(link).toHaveAttribute("href", "/tasks");
      expect(link).toHaveTextContent(/^Tasks2$/);

      const label = within(link).getByText("Tasks");
      const badge = within(link).getByText("2");
      expect(label).toHaveClass("truncate");
      expect(badge).toHaveAttribute("data-slot", "badge");
      expect(badge.parentElement).toHaveClass("shrink-0");
      expect(
        label.compareDocumentPosition(badge) & Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();

      expect(getByRole("tab", { name: "Overview" })).not.toHaveTextContent(
        "2"
      );
    });

    it("renders the badge inside a disabled tab", () => {
      const { getByRole } = render(
        <TabLayout
          orientation={orientation}
          tabList={[
            { href: "/overview", label: "Overview" },
            {
              href: "/archive",
              label: "Archive",
              disabled: true,
              badge: <Badge>!</Badge>,
            },
          ]}
        >
          <div />
        </TabLayout>
      );

      const tab = getByRole("tab", { name: /Archive/ });
      expect(within(tab).queryByRole("link")).not.toBeInTheDocument();
      expect(tab).toHaveTextContent(/^Archive!$/);
      expect(within(tab).getByText("Archive")).toHaveClass("truncate");
      expect(within(tab).getByText("!").parentElement).toHaveClass(
        "shrink-0"
      );
    });

    it("keeps the active tab when a tab has a badge", () => {
      const { getByRole } = render(
        <TabLayout
          orientation={orientation}
          tabList={[
            { href: "/tasks", label: "Tasks", badge: <Badge>3</Badge> },
            { href: "/overview", label: "Overview", badge: <Badge>1</Badge> },
          ]}
        >
          <div />
        </TabLayout>
      );

      expect(getByRole("tab", { selected: true })).toHaveTextContent(
        /^Overview1$/
      );
    });
  }
);
