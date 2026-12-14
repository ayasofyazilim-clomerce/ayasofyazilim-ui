import React from "react";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  NavigationGuardProvider,
  useGuardedNavigation,
  useNavigationGuard,
} from "../custom/navigation-guard";
import { AppShell, type AppShellNavGroup } from "../custom/app-shell";
import { PageSidebar } from "../custom/app-shell/page-sidebar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "../components/dropdown-menu";

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockRefresh = jest.fn();
const mockRouter = {
  push: mockPush,
  replace: mockReplace,
  refresh: mockRefresh,
  prefetch: jest.fn(),
};

jest.mock("next/navigation", () => ({
  usePathname: () => "/orders",
  useRouter: () => mockRouter,
}));

// Like next/link: a click is a client navigation. `onNavigate` runs first and
// can cancel it with preventDefault(); otherwise the router pushes the href.
jest.mock("next/link", () => ({
  __esModule: true,
  default: ({
    children,
    href,
    onNavigate,
    onClick,
    ...props
  }: React.ComponentProps<"a"> & {
    onNavigate?: (event: { preventDefault: () => void }) => void;
  }) => (
    <a
      {...props}
      href={href}
      onClick={(event) => {
        onClick?.(event);
        event.preventDefault();
        let cancelled = false;
        onNavigate?.({
          preventDefault: () => {
            cancelled = true;
          },
        });
        if (!cancelled) mockPush(href);
      }}
    >
      {children}
    </a>
  ),
}));

jest.mock("../hooks/use-mobile", () => ({
  useIsMobile: () => false,
}));

beforeAll(() => {
  window.matchMedia =
    window.matchMedia ||
    ((query: string) =>
      ({
        matches: false,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        dispatchEvent: () => false,
        onchange: null,
      }) as unknown as MediaQueryList);
});

function Editor({
  dirty,
  message,
}: {
  dirty: boolean;
  message?: string;
}) {
  useNavigationGuard({ when: dirty, message });
  const { onNavigate, push } = useGuardedNavigation();
  return (
    <>
      <Link href="/reports" onNavigate={onNavigate("/reports")}>
        Reports
      </Link>
      <Link
        href="/settings"
        onNavigate={onNavigate("/settings", { replace: true })}
      >
        Settings
      </Link>
      <button type="button" onClick={() => push("/archive")}>
        Archive
      </button>
      <button type="button" onClick={() => refreshPage()}>
        Save row
      </button>
    </>
  );
}

// What a row's Save does after a server action: refresh the page's data.
let refreshPage: () => void = () => {};
function RefreshBinder() {
  const router = useRouter();
  refreshPage = () => router.refresh();
  return null;
}

function renderGuarded(props: { dirty: boolean; message?: string }) {
  return render(
    <NavigationGuardProvider>
      <RefreshBinder />
      <Editor {...props} />
    </NavigationGuardProvider>
  );
}

describe("navigation-guard", () => {
  it("lets links and push through while no guard is on", async () => {
    renderGuarded({ dirty: false });
    await userEvent.click(screen.getByRole("link", { name: "Reports" }));
    await userEvent.click(screen.getByRole("button", { name: "Archive" }));
    expect(mockPush.mock.calls).toEqual([["/reports"], ["/archive"]]);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("asks before a guarded link navigates, and Stay keeps the page", async () => {
    renderGuarded({ dirty: true });
    await userEvent.click(screen.getByRole("link", { name: "Reports" }));
    const dialog = screen.getByRole("alertdialog", {
      name: "Leave this page?",
    });
    expect(dialog).toHaveTextContent(
      "You have unsaved changes. If you leave this page, they will be lost."
    );
    expect(mockPush).not.toHaveBeenCalled();
    expect(screen.getByTestId("navigation-guard-stay")).toHaveFocus();

    await userEvent.click(screen.getByTestId("navigation-guard-stay"));
    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
    );
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("navigates once to the link's href on Leave", async () => {
    renderGuarded({ dirty: true });
    await userEvent.click(screen.getByRole("link", { name: "Reports" }));
    await userEvent.click(screen.getByTestId("navigation-guard-leave"));
    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith("/reports");
    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
    );
  });

  it("keeps replace for a link that replaces", async () => {
    renderGuarded({ dirty: true });
    await userEvent.click(screen.getByRole("link", { name: "Settings" }));
    await userEvent.click(screen.getByTestId("navigation-guard-leave"));
    expect(mockReplace).toHaveBeenCalledWith("/settings");
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("asks before push navigates", async () => {
    renderGuarded({ dirty: true });
    await userEvent.click(screen.getByRole("button", { name: "Archive" }));
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect(mockPush).not.toHaveBeenCalled();
    await userEvent.click(screen.getByTestId("navigation-guard-leave"));
    expect(mockPush).toHaveBeenCalledWith("/archive");
  });

  it("shows the guard's message as it is when the dialog opens", async () => {
    const view = renderGuarded({ dirty: true, message: "1 rank has unsaved changes" });
    view.rerender(
      <NavigationGuardProvider>
        <RefreshBinder />
        <Editor dirty message="3 ranks have unsaved changes" />
      </NavigationGuardProvider>
    );
    await userEvent.click(screen.getByRole("link", { name: "Reports" }));
    expect(screen.getByRole("alertdialog")).toHaveTextContent(
      "3 ranks have unsaved changes"
    );
  });

  it("does not stop router.refresh (a row's Save)", async () => {
    renderGuarded({ dirty: true });
    await userEvent.click(screen.getByRole("button", { name: "Save row" }));
    expect(mockRefresh).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("stops guarding when `when` turns false", async () => {
    const view = renderGuarded({ dirty: true });
    view.rerender(
      <NavigationGuardProvider>
        <RefreshBinder />
        <Editor dirty={false} />
      </NavigationGuardProvider>
    );
    await userEvent.click(screen.getByRole("link", { name: "Reports" }));
    expect(mockPush).toHaveBeenCalledWith("/reports");
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("asks the browser before the tab closes only while guarded", () => {
    const view = renderGuarded({ dirty: true });
    const guarded = new Event("beforeunload", { cancelable: true });
    act(() => {
      window.dispatchEvent(guarded);
    });
    expect(guarded.defaultPrevented).toBe(true);

    view.rerender(
      <NavigationGuardProvider>
        <RefreshBinder />
        <Editor dirty={false} />
      </NavigationGuardProvider>
    );
    const free = new Event("beforeunload", { cancelable: true });
    act(() => {
      window.dispatchEvent(free);
    });
    expect(free.defaultPrevented).toBe(false);
  });

  it("takes its texts as labels", async () => {
    render(
      <NavigationGuardProvider
        labels={{
          title: "Sayfadan çıkılsın mı?",
          description: "Kaydedilmemiş değişiklikler var.",
          leave: "Çık",
          stay: "Kal",
        }}
      >
        <Editor dirty />
      </NavigationGuardProvider>
    );
    await userEvent.click(screen.getByRole("link", { name: "Reports" }));
    const dialog = screen.getByRole("alertdialog", {
      name: "Sayfadan çıkılsın mı?",
    });
    expect(dialog).toHaveTextContent("Kaydedilmemiş değişiklikler var.");
    expect(within(dialog).getByRole("button", { name: "Çık" })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Kal" })).toBeInTheDocument();
  });

  it("navigates as the router does outside a provider", async () => {
    render(<Editor dirty />);
    await userEvent.click(screen.getByRole("link", { name: "Reports" }));
    await userEvent.click(screen.getByRole("button", { name: "Archive" }));
    expect(mockPush.mock.calls).toEqual([["/reports"], ["/archive"]]);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });
});

const NAV: AppShellNavGroup[] = [
  {
    id: "main",
    label: "Main",
    items: [
      { id: "orders", href: "/orders", label: "Orders" },
      {
        id: "stock",
        href: "/stock",
        label: "Stock",
        actions: [{ id: "stock-new", href: "/stock/new", label: "New item" }],
      },
    ],
  },
];

function renderShell(dirty: boolean) {
  function Page() {
    useNavigationGuard({ when: dirty });
    return <p>Page body</p>;
  }
  return render(
    <NavigationGuardProvider>
      <AppShell
        nav={NAV}
        brand={null}
        userMenu={null}
        breadcrumbs={[
          { label: "Home", href: "/home" },
          { label: "Orders" },
        ]}
      >
        <Page />
      </AppShell>
    </NavigationGuardProvider>
  );
}

// An account menu in the header of a page with unsaved changes.
function GuardedAccountMenu() {
  useNavigationGuard({ when: true });
  const { push } = useGuardedNavigation();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger>Account</DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem onSelect={() => push("/profile")}>
          Profile
        </DropdownMenuItem>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>Language</DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            <DropdownMenuItem onSelect={() => push("/de/orders")}>
              Deutsch
            </DropdownMenuItem>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

async function stay() {
  await userEvent.click(screen.getByTestId("navigation-guard-stay"));
  await waitFor(() =>
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
  );
}

describe("navigation-guard focus after Stay", () => {
  it("gives focus back to the link that asked", async () => {
    renderGuarded({ dirty: true });
    const link = screen.getByRole("link", { name: "Reports" });
    await userEvent.click(link);
    await stay();
    await waitFor(() => expect(link).toHaveFocus());
  });

  it("gives focus to the menu's button when a menu item asked", async () => {
    render(
      <NavigationGuardProvider>
        <GuardedAccountMenu />
      </NavigationGuardProvider>
    );
    const account = screen.getByRole("button", { name: "Account" });
    await userEvent.click(account);
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Profile" })
    );
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    await stay();
    expect(mockPush).not.toHaveBeenCalled();
    await waitFor(() => expect(account).toHaveFocus());
  });

  it("gives focus to the outer menu's button when a submenu item asked", async () => {
    render(
      <NavigationGuardProvider>
        <GuardedAccountMenu />
      </NavigationGuardProvider>
    );
    const account = screen.getByRole("button", { name: "Account" });
    account.focus();
    await userEvent.keyboard("{Enter}");
    await screen.findByRole("menu");
    await userEvent.keyboard("{ArrowDown}");
    expect(screen.getByRole("menuitem", { name: "Language" })).toHaveFocus();
    await userEvent.keyboard("{ArrowRight}");
    await waitFor(() =>
      expect(screen.getByRole("menuitem", { name: "Deutsch" })).toHaveFocus()
    );
    await userEvent.keyboard("{Enter}");
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    await stay();
    await waitFor(() => expect(account).toHaveFocus());
  });
});

describe("navigation-guard in AppShell", () => {
  it("asks before a sidebar link leaves a guarded page", async () => {
    renderShell(true);
    const nav = screen.getByRole("navigation", { name: "Main navigation" });
    await userEvent.click(within(nav).getByRole("link", { name: "Stock" }));
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect(mockPush).not.toHaveBeenCalled();
    await userEvent.click(screen.getByTestId("navigation-guard-leave"));
    expect(mockPush).toHaveBeenCalledWith("/stock");
  });

  it("asks before a sidebar action leaves a guarded page", async () => {
    renderShell(true);
    await userEvent.click(screen.getByRole("link", { name: "New item" }));
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("asks before a breadcrumb link leaves a guarded page", async () => {
    renderShell(true);
    const trail = screen.getByRole("navigation", { name: "Breadcrumb" });
    await userEvent.click(within(trail).getByRole("link", { name: "Home" }));
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("asks before a ⌘K choice leaves a guarded page", async () => {
    renderShell(true);
    await userEvent.click(screen.getByRole("button", { name: "Search…" }));
    const menu = screen.getByRole("dialog", { name: "Command menu" });
    await userEvent.click(within(menu).getByRole("option", { name: "Stock" }));
    expect(
      await screen.findByRole("alertdialog", { name: "Leave this page?" })
    ).toBeInTheDocument();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("lets the shell's links through while the page is not guarded", async () => {
    renderShell(false);
    const nav = screen.getByRole("navigation", { name: "Main navigation" });
    await userEvent.click(within(nav).getByRole("link", { name: "Stock" }));
    expect(mockPush).toHaveBeenCalledWith("/stock");
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });
});

describe("navigation-guard in PageSidebar", () => {
  function Section({ dirty }: { dirty: boolean }) {
    useNavigationGuard({ when: dirty });
    return <p>Section body</p>;
  }

  function renderSections(dirty: boolean) {
    return render(
      <NavigationGuardProvider>
        <PageSidebar
          name="sections"
          items={[
            { id: "general", label: "General", href: "/orders" },
            { id: "history", label: "History", href: "/orders/history" },
          ]}
        >
          <Section dirty={dirty} />
        </PageSidebar>
      </NavigationGuardProvider>
    );
  }

  it("asks before a section link leaves a guarded page", async () => {
    renderSections(true);
    await userEvent.click(screen.getByRole("link", { name: "History" }));
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect(mockPush).not.toHaveBeenCalled();
    await userEvent.click(screen.getByTestId("navigation-guard-leave"));
    expect(mockPush).toHaveBeenCalledWith("/orders/history");
  });

  it("lets section links through while the page is not guarded", async () => {
    renderSections(false);
    await userEvent.click(screen.getByRole("link", { name: "History" }));
    expect(mockPush).toHaveBeenCalledWith("/orders/history");
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });
});
