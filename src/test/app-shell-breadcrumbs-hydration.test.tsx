import React, { Suspense } from "react";
import { act } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import {
  BreadcrumbTitle,
  BreadcrumbsProvider,
  useBreadcrumbs,
} from "../custom/app-shell/breadcrumbs";
import type { AppShellNavGroup } from "../custom/app-shell/types";

const GUID = "3f2c9a1e-7b4d-4e8a-9c1f-2a6b5d8e0f11";

jest.mock("next/navigation", () => ({
  usePathname: () => `/en/ops/orders/${GUID}`,
}));

const nav: AppShellNavGroup[] = [
  {
    id: "main",
    label: "Main",
    items: [
      {
        id: "operations",
        label: "Operations",
        items: [{ id: "orders", href: "/en/ops/orders", label: "Orders" }],
      },
    ],
  },
];

function Header() {
  const { breadcrumbs } = useBreadcrumbs();
  return (
    <ol>
      {breadcrumbs.map((crumb, index) => (
        <li key={index} data-pending={crumb.pending ? "true" : undefined}>
          {crumb.label}
        </li>
      ))}
    </ol>
  );
}

function app(withTitle: boolean) {
  return (
    <BreadcrumbsProvider nav={nav} rootPath="/en">
      <Header />
      <main>
        {withTitle ? <BreadcrumbTitle segment={GUID} title="Alpha" /> : null}
      </main>
    </BreadcrumbsProvider>
  );
}

const items = (container: HTMLElement) =>
  [...container.querySelectorAll("li")].map((li) =>
    li.dataset.pending ? "…" : li.textContent
  );

async function hydrate(withTitle: boolean) {
  // The server's HTML, taken before any effect has run.
  const container = document.createElement("div");
  container.innerHTML = renderToString(app(withTitle));
  document.body.append(container);
  const before = items(container);
  const onRecoverableError = jest.fn();
  const errors = jest.spyOn(console, "error").mockImplementation(() => {});
  await act(async () => {
    hydrateRoot(container, app(withTitle), { onRecoverableError });
  });
  const logged = errors.mock.calls.length;
  errors.mockRestore();
  return { container, before, onRecoverableError, logged };
}

describe("BreadcrumbsProvider hydration", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("hydrates the placeholder without a mismatch and then shows the title", async () => {
    const { container, before, onRecoverableError, logged } =
      await hydrate(true);
    expect(before).toEqual(["Operations", "Orders", "…"]);
    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(logged).toBe(0);
    expect(items(container)).toEqual(["Operations", "Orders", "Alpha"]);
  });

  it("drops the placeholder once mounted when no page names the record", async () => {
    const { container, before, onRecoverableError, logged } =
      await hydrate(false);
    expect(before).toEqual(["Operations", "Orders", "…"]);
    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(logged).toBe(0);
    expect(items(container)).toEqual(["Operations", "Orders"]);
  });
});

// A page under a loading boundary hydrates after the shell: the boundary is
// still dehydrated when the provider mounts. The trail must go from the
// placeholder straight to the title, and React must keep the server's page.
describe("BreadcrumbsProvider hydration under a pending boundary", () => {
  let gate: { promise: Promise<void>; open: () => void; opened: boolean } | null;

  function Fetching({ children }: { children: React.ReactNode }) {
    if (gate && !gate.opened) throw gate.promise;
    return <>{children}</>;
  }

  function LoggedHeader({ log }: { log: string[] }) {
    const { breadcrumbs } = useBreadcrumbs();
    const key = breadcrumbs.map((c) => (c.pending ? "…" : c.label)).join(" > ");
    React.useLayoutEffect(() => {
      log.push(key);
    }, [log, key]);
    return <Header />;
  }

  function pageApp(log: string[]) {
    return (
      <BreadcrumbsProvider nav={nav} rootPath="/en">
        <LoggedHeader log={log} />
        <Suspense fallback={<p>Loading</p>}>
          <Fetching>
            <main>
              <BreadcrumbTitle segment={GUID} title="Alpha" />
            </main>
          </Fetching>
        </Suspense>
      </BreadcrumbsProvider>
    );
  }

  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("goes from the placeholder to the title without dropping the step", async () => {
    gate = null;
    const container = document.createElement("div");
    container.innerHTML = renderToString(pageApp([]));
    document.body.append(container);
    const serverMain = container.querySelector("main");
    expect(serverMain).not.toBeNull();

    let open = () => {};
    gate = {
      promise: new Promise<void>((resolve) => {
        open = resolve;
      }),
      open: () => {},
      opened: false,
    };
    gate.open = () => {
      gate!.opened = true;
      open();
    };

    const log: string[] = [];
    const onRecoverableError = jest.fn();
    const errors = jest.spyOn(console, "error").mockImplementation(() => {});
    // A hard load: the document is still loading while the shell hydrates.
    const readyState = jest
      .spyOn(document, "readyState", "get")
      .mockReturnValue("loading");
    await act(async () => {
      hydrateRoot(container, pageApp(log), { onRecoverableError });
    });
    // The shell has hydrated; the page has not.
    expect(log).toEqual(["Operations > Orders > …"]);
    await act(async () => {
      gate!.open();
      await gate!.promise;
    });
    // The page has hydrated and named the record; then the document loads.
    expect(log.at(-1)).toBe("Operations > Orders > Alpha");
    readyState.mockRestore();
    await act(async () => {
      window.dispatchEvent(new Event("load"));
    });
    const logged = errors.mock.calls.length;
    errors.mockRestore();

    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(logged).toBe(0);
    expect(log).not.toContain("Operations > Orders");
    expect(log[0]).toBe("Operations > Orders > …");
    expect(log.at(-1)).toBe("Operations > Orders > Alpha");
    expect(container.querySelector("main")).toBe(serverMain);
  });
});
