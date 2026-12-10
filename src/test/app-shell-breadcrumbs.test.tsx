import React from "react";
import { act, render, screen } from "@testing-library/react";
import {
  BreadcrumbTitle,
  BreadcrumbsProvider,
  useBreadcrumbs,
} from "../custom/app-shell/breadcrumbs";
import type { AppShellNavGroup } from "../custom/app-shell/types";

const GUID = "3f2c9a1e-7b4d-4e8a-9c1f-2a6b5d8e0f11";

let mockPathname = `/en/ops/orders/${GUID}`;

jest.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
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

function Crumbs() {
  const { breadcrumbs } = useBreadcrumbs();
  return (
    <ol>
      {breadcrumbs.map((crumb) => (
        <li key={`${crumb.label}-${crumb.href ?? ""}`}>{crumb.label}</li>
      ))}
    </ol>
  );
}

function renderTrail(children: React.ReactNode = null, rootPath = "/en") {
  return render(
    <BreadcrumbsProvider nav={nav} rootPath={rootPath}>
      <Crumbs />
      {children}
    </BreadcrumbsProvider>
  );
}

function labels() {
  return screen.getAllByRole("listitem").map((item) => item.textContent);
}

describe("BreadcrumbsProvider", () => {
  beforeEach(() => {
    mockPathname = `/en/ops/orders/${GUID}`;
  });

  it("gives the trail of the nav and the path", () => {
    renderTrail();
    expect(labels()).toEqual(["Operations", "Orders"]);
  });

  it("names a record by the title BreadcrumbTitle sets for its id", () => {
    renderTrail(
      <BreadcrumbTitle segment={GUID} title="Alpha" />
    );
    expect(labels()).toEqual(["Operations", "Orders", "Alpha"]);
  });

  it("keeps a remembered title on a child page", () => {
    const { rerender } = renderTrail(
      <BreadcrumbTitle segment={GUID} title="Alpha" />
    );
    mockPathname = `/en/ops/orders/${GUID}/claims`;
    rerender(
      <BreadcrumbsProvider nav={nav} rootPath="/en">
        <Crumbs />
      </BreadcrumbsProvider>
    );
    expect(labels()).toEqual(["Operations", "Orders", "Alpha", "claims"]);
  });

  it("updates the crumb when the title changes", () => {
    const { rerender } = renderTrail(
      <BreadcrumbTitle segment={GUID} title="Alpha" />
    );
    rerender(
      <BreadcrumbsProvider nav={nav} rootPath="/en">
        <Crumbs />
        <BreadcrumbTitle segment={GUID} title="Beta" />
      </BreadcrumbsProvider>
    );
    expect(labels()).toEqual(["Operations", "Orders", "Beta"]);
  });

  it("uses labels.home for the Home crumb", () => {
    mockPathname = "/en/unknown";
    render(
      <BreadcrumbsProvider nav={nav} rootPath="/en" labels={{ home: "Start" }}>
        <Crumbs />
      </BreadcrumbsProvider>
    );
    expect(labels()[0]).toBe("Start");
  });

  it("throws outside the provider", () => {
    const spy = jest.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<Crumbs />)).toThrow(
      "useBreadcrumbs must be used inside a BreadcrumbsProvider"
    );
    spy.mockRestore();
  });

  it("does not re-render when the same title is set again", () => {
    let renders = 0;
    function Counter() {
      const { setSegmentTitle } = useBreadcrumbs();
      renders += 1;
      return (
        <button
          type="button"
          onClick={() =>
            setSegmentTitle({ segment: GUID, title: "Alpha" })
          }
        >
          set
        </button>
      );
    }
    render(
      <BreadcrumbsProvider nav={nav} rootPath="/en">
        <Counter />
      </BreadcrumbsProvider>
    );
    const before = renders;
    act(() => {
      screen.getByRole("button").click();
    });
    const afterFirst = renders;
    act(() => {
      screen.getByRole("button").click();
    });
    expect(afterFirst).toBeGreaterThan(before);
    expect(renders).toBe(afterFirst);
  });
});
