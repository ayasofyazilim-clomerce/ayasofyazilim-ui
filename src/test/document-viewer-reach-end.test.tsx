/* eslint-disable @typescript-eslint/no-explicit-any */
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useCallback, useEffect, useRef, useState } from "react";

/** What the mocked pdf.js does for the next document: its page count, and whether it loads. */
const mockPdf = {
  numPages: 2,
  loadError: false,
  pages: [] as Array<{ number: number; ok: () => void; fail: () => void }>,
};

jest.mock("react-pdf", () => ({
  pdfjs: { version: "5.4.296", GlobalWorkerOptions: { workerSrc: "" } },
  // In react-pdf's order: the children render as soon as the file has resolved,
  // `onLoadSuccess` follows in a later effect, and the pages of the file before
  // stay on screen until the new file has resolved.
  Document: ({ children, file, onLoadSuccess, onLoadError }: any) => {
    const [resolved, setResolved] = useState<string>();
    useEffect(() => {
      if (mockPdf.loadError) {
        onLoadError?.(new Error("The file could not be loaded"));
        return;
      }
      setResolved(file);
      // A new load per file, not per render.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [file]);
    useEffect(() => {
      if (resolved !== undefined) onLoadSuccess?.({ numPages: mockPdf.numPages });
      // Once for each file that resolves.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [resolved]);
    return (
      <div data-testid="pdf-document">
        {resolved !== undefined ? children : null}
      </div>
    );
  },
  // A page is drawn when the test says so, through `mockPdf.pages`.
  Page: (props: any) => {
    const latest = useRef(props);
    useEffect(() => {
      latest.current = props;
    });
    useEffect(() => {
      const page = {
        number: props.pageNumber,
        ok: () =>
          latest.current.onRenderSuccess?.({ pageNumber: props.pageNumber }),
        fail: () => latest.current.onRenderError?.(new Error("bad page")),
      };
      mockPdf.pages.push(page);
      return () => {
        mockPdf.pages.splice(mockPdf.pages.indexOf(page), 1);
      };
    }, [props.pageNumber]);
    return <div data-testid={`pdf-page-${props.pageNumber}`} />;
  },
  Thumbnail: () => null,
}));

// react-doc-viewer mounts the renderer again whenever it re-renders; the mock lets
// a test cause that. (`document-viewer-stable-documents.test.tsx` runs the real one.)
jest.mock("react-doc-viewer", () => ({
  __esModule: true,
  DocViewerRenderers: [],
  default: function MockDocViewer({ documents, pluginRenderers }: any) {
    const [mount, setMount] = useState(0);
    const Renderer = pluginRenderers.find((renderer: any) =>
      renderer.fileTypes?.includes("pdf")
    );
    return (
      <div>
        <button onClick={() => setMount((n) => n + 1)} type="button">
          mount again
        </button>
        <Renderer
          key={mount}
          mainState={{ currentDocument: documents[0] }}
        />
      </div>
    );
  },
}));

import DocumentViewer, {
  ReachEndProvider,
} from "../custom/document-viewer";
import { ReachEndMarker } from "../custom/document-viewer/reach-end";
import CustomPDFRenderer from "../custom/document-viewer/renderers/pdf";

/**
 * An IntersectionObserver that sees nothing until a test says the marker is in
 * view. `all` lists only the observers that watch an end marker: the toolbar's
 * Next.js link makes observers of its own.
 */
class MockObserver {
  static all: MockObserver[] = [];
  static seeAtOnce = false;
  disconnected = false;
  targets: Element[] = [];
  constructor(private callback: IntersectionObserverCallback) {}
  observe(target: Element) {
    if (target.getAttribute("data-slot") !== "document-viewer-end") return;
    this.targets.push(target);
    MockObserver.all.push(this);
    if (MockObserver.seeAtOnce) this.see();
  }
  unobserve() {}
  disconnect() {
    this.disconnected = true;
  }
  see(isIntersecting = true) {
    if (this.disconnected) return;
    this.callback(
      [{ isIntersecting } as IntersectionObserverEntry],
      this as unknown as IntersectionObserver
    );
  }
}

const original = globalThis.IntersectionObserver;
beforeEach(() => {
  mockPdf.numPages = 2;
  mockPdf.loadError = false;
  mockPdf.pages.length = 0;
  MockObserver.all = [];
  MockObserver.seeAtOnce = false;
  globalThis.IntersectionObserver =
    MockObserver as unknown as typeof IntersectionObserver;
});
afterEach(() => {
  globalThis.IntersectionObserver = original;
});

const terms = { uri: "/terms.pdf", fileType: "pdf" };
const drawAll = () => act(() => mockPdf.pages.slice().forEach((p) => p.ok()));
const drawPage = (number: number) =>
  act(() => mockPdf.pages.find((p) => p.number === number)?.ok());
const lastObserver = (): MockObserver => {
  const observer = MockObserver.all[MockObserver.all.length - 1];
  if (!observer) throw new Error("no end marker is being watched");
  return observer;
};
const view = (onReachEnd?: (document: unknown) => void, document = terms) => (
  <DocumentViewer document={document} onReachEnd={onReachEnd} />
);

describe("DocumentViewer onReachEnd", () => {
  it("reports the document once, when the end of the last page is seen", () => {
    const onReachEnd = jest.fn();
    render(view(onReachEnd));
    drawAll();
    expect(MockObserver.all).toHaveLength(1);
    const marker = lastObserver().targets[0];
    expect(marker?.getAttribute("data-slot")).toBe("document-viewer-end");
    expect(marker?.getAttribute("aria-hidden")).toBe("true");

    act(() => lastObserver().see(false));
    expect(onReachEnd).not.toHaveBeenCalled();

    act(() => lastObserver().see(true));
    expect(onReachEnd).toHaveBeenCalledTimes(1);
    expect(onReachEnd).toHaveBeenCalledWith(
      expect.objectContaining({ uri: "/terms.pdf", fileType: "pdf" })
    );

    // Zoom draws every page again; the end was reported already.
    fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
    drawAll();
    act(() => MockObserver.all.forEach((observer) => observer.see(true)));
    expect(onReachEnd).toHaveBeenCalledTimes(1);
  });

  it("watches nothing until every page has been drawn", () => {
    mockPdf.numPages = 3;
    const onReachEnd = jest.fn();
    render(view(onReachEnd));
    expect(MockObserver.all).toHaveLength(0);
    drawPage(1);
    drawPage(3);
    // Page 2 is still loading: a nearly empty page puts the end in view at once.
    expect(MockObserver.all).toHaveLength(0);
    drawPage(2);
    expect(MockObserver.all).toHaveLength(1);
    expect(onReachEnd).not.toHaveBeenCalled();
  });

  it("counts a page once however often it is drawn", () => {
    mockPdf.numPages = 2;
    render(view(jest.fn()));
    drawPage(1);
    drawPage(1);
    drawPage(1);
    expect(MockObserver.all).toHaveLength(0);
  });

  it("reports a PDF that fits the viewer as soon as it is drawn", () => {
    mockPdf.numPages = 1;
    MockObserver.seeAtOnce = true;
    const onReachEnd = jest.fn();
    render(view(onReachEnd));
    expect(onReachEnd).not.toHaveBeenCalled();
    drawAll();
    expect(onReachEnd).toHaveBeenCalledTimes(1);
  });

  it("never reports a PDF that fails to load", () => {
    mockPdf.loadError = true;
    MockObserver.seeAtOnce = true;
    const onReachEnd = jest.fn();
    render(view(onReachEnd));
    drawAll();
    expect(MockObserver.all).toHaveLength(0);
    expect(onReachEnd).not.toHaveBeenCalled();
  });

  it("never reports a PDF with a page that failed to draw", () => {
    MockObserver.seeAtOnce = true;
    const onReachEnd = jest.fn();
    render(view(onReachEnd));
    drawPage(1);
    act(() => mockPdf.pages.find((p) => p.number === 2)?.fail());
    // Zooming draws page 2 again, and that does not heal the load.
    fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
    drawAll();
    expect(MockObserver.all).toHaveLength(0);
    expect(onReachEnd).not.toHaveBeenCalled();
  });

  it("watches nothing and adds no marker without a callback", () => {
    const { container } = render(view());
    drawAll();
    expect(MockObserver.all).toHaveLength(0);
    expect(container.querySelector("[data-slot=document-viewer-end]")).toBeNull();
  });

  it("does not report again when the app re-renders with an equal document", () => {
    const onReachEnd = jest.fn();
    const { rerender } = render(view(onReachEnd));
    drawAll();
    act(() => lastObserver().see(true));
    expect(onReachEnd).toHaveBeenCalledTimes(1);

    // The app sets state in `onReachEnd` and renders with an equal document.
    rerender(view(onReachEnd, { ...terms }));
    rerender(view(jest.fn(), { ...terms }));
    expect(onReachEnd).toHaveBeenCalledTimes(1);
  });

  it("starts again for another document, whose pages are drawn anew", () => {
    const onReachEnd = jest.fn();
    const { rerender } = render(view(onReachEnd));
    drawAll();
    act(() => lastObserver().see(true));
    expect(onReachEnd).toHaveBeenCalledTimes(1);
    const watching = MockObserver.all.length;

    rerender(view(onReachEnd, { uri: "/other.pdf", fileType: "pdf" }));
    // The first document's pages say nothing about this one (same page count).
    expect(MockObserver.all).toHaveLength(watching);
    drawAll();
    expect(MockObserver.all).toHaveLength(watching + 1);
    act(() => lastObserver().see(true));
    expect(onReachEnd).toHaveBeenCalledTimes(2);
    expect(onReachEnd).toHaveBeenLastCalledWith(
      expect.objectContaining({ uri: "/other.pdf" })
    );
  });

  it("reports a document once even when the renderer is mounted again", () => {
    const onReachEnd = jest.fn();
    render(view(onReachEnd));
    drawAll();
    act(() => lastObserver().see(true));
    expect(onReachEnd).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "mount again" }));
    drawAll();
    act(() => lastObserver().see(true));
    expect(onReachEnd).toHaveBeenCalledTimes(1);
  });

  it("calls the latest callback, so an inline function does not need to be stable", () => {
    const first = jest.fn();
    const second = jest.fn();
    const { rerender } = render(view(first));
    drawAll();
    rerender(view(second));
    act(() => lastObserver().see(true));
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });
});

describe("ReachEndProvider", () => {
  it("hands the callback to the PDF renderer used on its own", () => {
    const onReach = jest.fn();
    render(
      <ReachEndProvider value={onReach}>
        <CustomPDFRenderer mainState={{ currentDocument: terms } as never} />
      </ReachEndProvider>
    );
    drawAll();
    act(() => lastObserver().see(true));
    expect(onReach).toHaveBeenCalledTimes(1);
  });

  // react-pdf shows the pages of a new file before it reports the load, so for a
  // commit the renderer holds the pages and the count of the file before. A
  // callback made for each file (as `DocumentViewer`'s is) makes the marker
  // watch again in that commit, and a fully drawn old file must not arm it.
  it("does not arm the marker for a new file with the pages of the one before", () => {
    const onReach = jest.fn();
    function Standalone({ uri }: { uri: string }) {
      const report = useCallback(() => onReach(uri), [uri]);
      return (
        <ReachEndProvider value={report}>
          <CustomPDFRenderer
            mainState={{ currentDocument: { uri, fileType: "pdf" } } as never}
          />
        </ReachEndProvider>
      );
    }
    const { rerender } = render(<Standalone uri="/a.pdf" />);
    drawAll();
    expect(MockObserver.all).toHaveLength(1);
    expect(onReach).not.toHaveBeenCalled();

    // The next file has as many pages, and the marker sees the end of anything at once.
    MockObserver.seeAtOnce = true;
    rerender(<Standalone uri="/b.pdf" />);
    expect(onReach).not.toHaveBeenCalled();

    drawAll();
    expect(onReach).toHaveBeenCalledTimes(1);
    expect(onReach).toHaveBeenCalledWith("/b.pdf");
  });
});

describe("ReachEndMarker", () => {
  it("watches nothing until it is armed, then reports once", () => {
    const onReach = jest.fn();
    const { rerender } = render(<ReachEndMarker armed={false} onReach={onReach} />);
    expect(MockObserver.all).toHaveLength(0);

    rerender(<ReachEndMarker armed onReach={onReach} />);
    expect(MockObserver.all).toHaveLength(1);
    act(() => lastObserver().see(false));
    expect(onReach).not.toHaveBeenCalled();
    act(() => lastObserver().see(true));
    expect(onReach).toHaveBeenCalledTimes(1);
    // The observer stopped: the same marker cannot report again.
    expect(lastObserver().disconnected).toBe(true);
  });

  it("reports as soon as it is armed where there is no IntersectionObserver", () => {
    globalThis.IntersectionObserver =
      undefined as unknown as typeof IntersectionObserver;
    const onReach = jest.fn();
    const { rerender } = render(<ReachEndMarker armed={false} onReach={onReach} />);
    expect(onReach).not.toHaveBeenCalled();
    rerender(<ReachEndMarker armed onReach={onReach} />);
    expect(onReach).toHaveBeenCalledTimes(1);
  });
});
