/**
 * @jest-environment node
 */
import React, { Suspense } from "react";
import { Writable } from "node:stream";
import { renderToPipeableStream } from "react-dom/server";
import {
  BreadcrumbTitle,
  BreadcrumbsProvider,
  useBreadcrumbs,
} from "../custom/app-shell/breadcrumbs";
import type { AppShellNavGroup } from "../custom/app-shell/types";

// A hard load renders the trail on the server before any page has set a
// title: the header comes ahead of the page, and a page under a loading
// boundary is not even rendered yet. These tests run without a DOM, as a
// server render does, and read the HTML the way a browser first gets it.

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

/** The whole render (every boundary done), or a failure if it hangs. */
function renderAll(tree: React.ReactNode, timeoutMs = 3000): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: string[] = [];
    const sink = new Writable({
      write(chunk, _encoding, done) {
        chunks.push(chunk.toString());
        done();
      },
    });
    sink.on("finish", () => resolve(chunks.join("")));
    const timer = setTimeout(
      () => reject(new Error(`the render did not finish in ${timeoutMs} ms`)),
      timeoutMs
    );
    const stream = renderToPipeableStream(tree, {
      onAllReady() {
        clearTimeout(timer);
        stream.pipe(sink);
      },
      onError(error) {
        clearTimeout(timer);
        reject(error);
      },
    });
  });
}

function trail(html: string) {
  return [...html.matchAll(/<li( data-pending="true")?>([^<]*)<\/li>/g)].map(
    (match) => (match[1] ? "…" : match[2])
  );
}

let ready = false;
let waiting: Promise<void> | null = null;
/** Suspends until a timer fires, like a page that fetches its record. */
function Fetching({ children }: { children: React.ReactNode }) {
  if (!ready) {
    waiting ??= new Promise<void>((resolve) =>
      setTimeout(() => {
        ready = true;
        resolve();
      }, 30)
    );
    throw waiting;
  }
  return <>{children}</>;
}

describe("BreadcrumbsProvider on the server", () => {
  beforeEach(() => {
    ready = false;
    waiting = null;
  });

  it("keeps the record's step in the first HTML while its title is not known", async () => {
    const html = await renderAll(
      <BreadcrumbsProvider nav={nav} rootPath="/en">
        <Header />
        <main>
          <BreadcrumbTitle segment={GUID} title="Alpha" />
        </main>
      </BreadcrumbsProvider>
    );
    expect(trail(html)).toEqual(["Operations", "Orders", "…"]);
  });

  it("does the same when the page sits under a loading boundary", async () => {
    const html = await renderAll(
      <BreadcrumbsProvider nav={nav} rootPath="/en">
        <Header />
        <Suspense fallback={<p>Loading</p>}>
          <Fetching>
            <BreadcrumbTitle segment={GUID} title="Alpha" />
          </Fetching>
        </Suspense>
      </BreadcrumbsProvider>
    );
    expect(trail(html)).toEqual(["Operations", "Orders", "…"]);
  });

  it("finishes when no page names the record", async () => {
    const html = await renderAll(
      <BreadcrumbsProvider nav={nav} rootPath="/en">
        <Header />
        <main>Page</main>
      </BreadcrumbsProvider>
    );
    expect(trail(html)).toEqual(["Operations", "Orders", "…"]);
  });
});
