/* eslint-disable @typescript-eslint/no-explicit-any */
import { act, render, screen, waitFor } from "@testing-library/react";
import { useEffect, useState } from "react";

/** How many times the PDF's Document component was mounted (so, loaded) so far. */
let mounts = 0;

jest.mock("react-pdf", () => ({
  pdfjs: { version: "5.4.296", GlobalWorkerOptions: { workerSrc: "" } },
  Document: ({ children, onLoadSuccess }: any) => {
    useEffect(() => {
      mounts += 1;
      onLoadSuccess?.({ numPages: 1 });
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
    return <div />;
  },
  Thumbnail: () => null,
}));

// react-doc-viewer's own PDF plugin loads a second pdf.js that Jest cannot read, and the
// viewer's `CustomPDFRenderer` replaces it anyway. Everything else in the package is real.
jest.mock("react-doc-viewer/build/plugins/pdf", () => ({
  __esModule: true,
  default: { fileTypes: [], weight: 0 },
}));

import DocumentViewer from "../custom/document-viewer";

const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
  });

// This runs the real `react-doc-viewer`: it resets its state, and mounts the
// renderer again, whenever it is given a new `documents` array.
describe("DocumentViewer with the real react-doc-viewer", () => {
  const originalFetch = globalThis.fetch;
  beforeEach(() => {
    mounts = 0;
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
});
