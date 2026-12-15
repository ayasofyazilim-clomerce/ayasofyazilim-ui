import React from "react";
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
