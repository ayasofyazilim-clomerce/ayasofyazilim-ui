/* eslint-disable @typescript-eslint/no-explicit-any */
import { act, render, screen, waitFor } from "@testing-library/react";
import { useEffect, useState } from "react";

/** How many times the PDF's Document component was mounted (so, loaded) so far. */
let mounts = 0;
/** How many pages the mocked PDF has. */
let numPages = 1;

jest.mock("react-pdf", () => ({
  pdfjs: { version: "5.4.296", GlobalWorkerOptions: { workerSrc: "" } },
  Document: ({ children, onLoadSuccess }: any) => {
    useEffect(() => {
      mounts += 1;
      onLoadSuccess?.({ numPages });
      // Counts mounts, not renders.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    return <div data-testid="pdf-document">{children}</div>;
  },
  Page: ({ pageNumber, onRenderSuccess }: any) => {
    useEffect(() => {
      onRenderSuccess?.({ pageNumber });
      // Draws once.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    return <div data-page-number={pageNumber} />;
  },
  Thumbnail: () => null,
}));

import DocumentViewer from "../custom/document-viewer";

const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
  });

/**
 * An IntersectionObserver for the pages and the end marker of the viewer. `page(n)` shows page n in
 * full, `end()` shows the end marker. With `showFirstPage` page 1 shows as soon as it is watched.
 * The toolbar's own link makes observers too; they watch neither.
 */
function watchPages({ showFirstPage = false } = {}) {
  const original = globalThis.IntersectionObserver;
  type Fake = {
    callback: IntersectionObserverCallback;
    targets: Element[];
    disconnected: boolean;
  };
  const observers: Fake[] = [];
  globalThis.IntersectionObserver = class {
    fake: Fake;
    constructor(callback: IntersectionObserverCallback) {
      this.fake = { callback, targets: [], disconnected: false };
      observers.push(this.fake);
    }
    observe(target: Element) {
      this.fake.targets.push(target);
      if (showFirstPage && target.getAttribute("data-page-number") === "1") {
        this.fake.callback(
          [entryFor(target, 1)],
          this as unknown as IntersectionObserver
        );
      }
    }
    unobserve() {}
    disconnect() {
      this.fake.disconnected = true;
    }
  } as unknown as typeof IntersectionObserver;

  const entryFor = (target: Element, ratio: number) =>
    ({
      target,
      isIntersecting: ratio > 0,
      intersectionRatio: ratio,
      intersectionRect: { height: 800 * ratio },
      rootBounds: { height: 600 },
    }) as unknown as IntersectionObserverEntry;
  const live = (match: (target: Element) => boolean) =>
    observers.filter((o) => !o.disconnected && o.targets.some(match));

  return {
    page(n: number) {
      act(() => {
        for (const o of live((t) => t.getAttribute("data-page-number") === String(n))) {
          const target = o.targets.find(
            (t) => t.getAttribute("data-page-number") === String(n)
          );
          if (target) o.callback([entryFor(target, 1)], o as never);
        }
      });
    },
    end() {
      act(() => {
        for (const o of live((t) => t.getAttribute("data-slot") === "document-viewer-end")) {
          o.callback([{ isIntersecting: true } as IntersectionObserverEntry], o as never);
        }
      });
    },
    restore() {
      globalThis.IntersectionObserver = original;
    },
  };
}

describe("DocumentViewer keeps the document it shows", () => {
  const originalFetch = globalThis.fetch;
  beforeEach(() => {
    mounts = 0;
    numPages = 1;
    globalThis.fetch = jest.fn(() =>
      Promise.resolve({ blob: () => Promise.resolve(new Blob(["%PDF-"])) })
    ) as unknown as typeof fetch;
  });
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("does not load the PDF again when the app re-renders with an equal document", async () => {
    const { rerender } = render(
      <DocumentViewer document={{ uri: "/a.pdf", fileType: "pdf" }} />
    );
    await waitFor(() => expect(mounts).toBeGreaterThan(0));
    await settle();
    const loaded = mounts;

    for (let i = 0; i < 3; i++) {
      // A new object each time, as an app that builds the prop inline does.
      rerender(<DocumentViewer document={{ uri: "/a.pdf", fileType: "pdf" }} />);
      await settle();
    }
    expect(mounts).toBe(loaded);
  });

  it("loads the PDF again for another file", async () => {
    const { rerender } = render(
      <DocumentViewer document={{ uri: "/a.pdf", fileType: "pdf" }} />
    );
    await waitFor(() => expect(mounts).toBeGreaterThan(0));
    await settle();
    const loaded = mounts;

    rerender(<DocumentViewer document={{ uri: "/b.pdf", fileType: "pdf" }} />);
    await settle();
    expect(mounts).toBeGreaterThan(loaded);
  });

  // The way an app uses `onReachEnd`: it sets state, which renders the viewer's
  // parent again just as the PDF has been read to the end.
  it("does not load the PDF again when the app sets state in onReachEnd", async () => {
    const original = globalThis.IntersectionObserver;
    // Sees every end marker at once; the toolbar's own link observers are ignored.
    globalThis.IntersectionObserver = class {
      constructor(private callback: IntersectionObserverCallback) {}
      observe(target: Element) {
        if (target.getAttribute("data-slot") !== "document-viewer-end") return;
        this.callback(
          [{ isIntersecting: true } as IntersectionObserverEntry],
          this as unknown as IntersectionObserver
        );
      }
      unobserve() {}
      disconnect() {}
    } as unknown as typeof IntersectionObserver;

    try {
      function Terms({ setsState }: { setsState: boolean }) {
        const [read, setRead] = useState(false);
        return (
          <>
            <DocumentViewer
              document={{ uri: "/a.pdf", fileType: "pdf" }}
              onReachEnd={() => setsState && setRead(true)}
            />
            <p>{read ? "Terms read" : "Terms not read"}</p>
          </>
        );
      }

      // How often the PDF loads when nothing re-renders the app is the baseline.
      const first = render(<Terms setsState={false} />);
      await waitFor(() => expect(mounts).toBeGreaterThan(0));
      await settle();
      const baseline = mounts;
      first.unmount();

      mounts = 0;
      render(<Terms setsState />);
      await screen.findByText("Terms read");
      await settle();
      expect(mounts).toBe(baseline);
    } finally {
      globalThis.IntersectionObserver = original;
    }
  });

  it("does not load the PDF again when the window is resized", async () => {
    render(<DocumentViewer document={{ uri: "/a.pdf", fileType: "pdf" }} />);
    await waitFor(() => expect(mounts).toBeGreaterThan(0));
    await settle();
    const loaded = mounts;

    window.dispatchEvent(new Event("resize"));
    await settle();
    expect(mounts).toBe(loaded);
  });

  it("does not load the PDF again when the app sets state in onReadProgress", async () => {
    const sees = watchPages({ showFirstPage: true });
    try {
      function Reader({ setsState }: { setsState: boolean }) {
        const [page, setPage] = useState(0);
        return (
          <>
            <DocumentViewer
              document={{ uri: "/a.pdf", fileType: "pdf" }}
              onReadProgress={({ furthestPage }) =>
                setsState && setPage(furthestPage)
              }
            />
            <p>{page > 0 ? `Read to page ${page}` : "Not read"}</p>
          </>
        );
      }

      // How often the PDF loads when nothing re-renders the app is the baseline.
      const first = render(<Reader setsState={false} />);
      await waitFor(() => expect(mounts).toBeGreaterThan(0));
      await settle();
      const baseline = mounts;
      first.unmount();

      mounts = 0;
      render(<Reader setsState />);
      await screen.findByText("Read to page 1");
      await settle();
      expect(mounts).toBe(baseline);
    } finally {
      sees.restore();
    }
  });
});
