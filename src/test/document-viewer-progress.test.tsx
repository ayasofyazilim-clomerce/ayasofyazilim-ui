/* eslint-disable @typescript-eslint/no-explicit-any */
import { act, fireEvent, render, screen } from "@testing-library/react";
import { ReactElement, useEffect, useRef, useState } from "react";

/** What the mocked pdf.js does for the next document: its page count, and whether it loads. */
const mockPdf = {
  numPages: 2,
  loadError: false,
  pages: [] as Array<{ number: number; ok: () => void; fail: () => void }>,
};

jest.mock("react-pdf", () => ({
  pdfjs: { version: "5.4.296", GlobalWorkerOptions: { workerSrc: "" } },
  // In react-pdf's order: the children render as soon as the file has resolved
  // and `onLoadSuccess` follows in a later effect.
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
  // Like react-pdf's Page, the element carries `data-page-number`. A page is drawn
  // when the test says so, through `mockPdf.pages`.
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
    return (
      <div
        data-page-number={props.pageNumber}
        data-testid={`pdf-page-${props.pageNumber}`}
      />
    );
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
        <Renderer key={mount} mainState={{ currentDocument: documents[0] }} />
      </div>
    );
  },
}));

import DocumentViewer, {
  ReadProgressProvider,
  ReachEndProvider,
} from "../custom/document-viewer";
import {
  ReadProgressObserver,
  showsPage,
} from "../custom/document-viewer/read-progress";
import CustomPDFRenderer from "../custom/document-viewer/renderers/pdf";

type Shown = {
  /** The share of the page that shows, 0 to 1. */
  ratio: number;
  /** The height of what shows, in px. */
  height?: number;
  /** True for a page that only touches the viewer's edge. */
  touching?: boolean;
};

/**
 * An IntersectionObserver that sees nothing until a test says what shows. It keeps its
 * options, and a test emits entries for the pages it watches. The toolbar's Next.js link
 * makes observers of its own, and so do the end markers: `pageObservers` skips them.
 */
class MockObserver {
  static all: MockObserver[] = [];
  disconnected = false;
  targets: Element[] = [];
  constructor(
    private callback: IntersectionObserverCallback,
    public options?: IntersectionObserverInit
  ) {
    MockObserver.all.push(this);
  }
  observe(target: Element) {
    this.targets.push(target);
  }
  unobserve() {}
  disconnect() {
    this.disconnected = true;
  }
  /** Emits one entry for the page element with this number. */
  show(pageNumber: number, shown: Shown) {
    const target = this.targets.find(
      (t) => t.getAttribute("data-page-number") === String(pageNumber)
    );
    if (!target) throw new Error(`page ${pageNumber} is not watched`);
    this.emit(target, shown);
  }
  emit(target: Element, { ratio, height = 0, touching }: Shown) {
    if (this.disconnected) return;
    this.callback(
      [
        {
          target,
          isIntersecting: ratio > 0 || Boolean(touching),
          intersectionRatio: ratio,
          intersectionRect: { height },
        } as unknown as IntersectionObserverEntry,
      ],
      this as unknown as IntersectionObserver
    );
  }
  /** For a marker, as in the end-of-document tests. */
  see(isIntersecting = true) {
    if (this.disconnected) return;
    this.callback(
      [{ isIntersecting } as IntersectionObserverEntry],
      this as unknown as IntersectionObserver
    );
  }
}

const watchesPages = (observer: MockObserver) =>
  observer.targets.some((t) => t.hasAttribute("data-page-number"));
const pageObservers = () => MockObserver.all.filter(watchesPages);
const pageObserver = (): MockObserver => {
  const observer = pageObservers()[pageObservers().length - 1];
  if (!observer) throw new Error("no pages are being watched");
  return observer;
};
const markerObserver = (): MockObserver => {
  const observers = MockObserver.all.filter((o) =>
    o.targets.some((t) => t.getAttribute("data-slot") === "document-viewer-end")
  );
  const observer = observers[observers.length - 1];
  if (!observer) throw new Error("no end marker is being watched");
  return observer;
};

const original = globalThis.IntersectionObserver;
beforeEach(() => {
  mockPdf.numPages = 2;
  mockPdf.loadError = false;
  mockPdf.pages.length = 0;
  MockObserver.all = [];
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
const view = (
  props: {
    onReadProgress?: (progress: any) => void;
    onReachEnd?: (document: any) => void;
  },
  document = terms
) => <DocumentViewer document={document} {...props} />;

/**
 * Renders `ui` inside a box that scrolls (`overflow-y: auto`) and is `height` px tall. jsdom
 * has no layout, so the height is given; the viewer's own scroll box is such a box.
 */
const inBox = (height: number, ui: ReactElement) => {
  const result = render(<div style={{ overflowY: "auto" }}>{ui}</div>);
  Object.defineProperty(result.container.firstElementChild, "clientHeight", {
    configurable: true,
    get: () => height,
  });
  return result;
};

describe("DocumentViewer onReadProgress", () => {
  it("watches the pages only once every page has been drawn", () => {
    mockPdf.numPages = 3;
    render(view({ onReadProgress: jest.fn() }));
    expect(pageObservers()).toHaveLength(0);
    drawPage(1);
    drawPage(3);
    // Page 2 is still loading: a nearly empty page would count at once.
    expect(pageObservers()).toHaveLength(0);
    drawPage(2);
    expect(pageObservers()).toHaveLength(1);
    expect(pageObserver().targets).toHaveLength(3);
  });

  it("reports page 1 for the scene of the board: page 1 in full, the top of page 2 showing", () => {
    const onReadProgress = jest.fn();
    inBox(340, view({ onReadProgress }));
    drawAll();
    act(() => {
      pageObserver().show(1, { ratio: 1, height: 235 });
      // 100px of page 2 show: not half of it, and not half of the 340px viewer.
      pageObserver().show(2, { ratio: 0.42, height: 100 });
    });
    expect(onReadProgress).toHaveBeenCalledTimes(1);
    expect(onReadProgress).toHaveBeenCalledWith({
      document: expect.objectContaining({ uri: "/terms.pdf" }),
      furthestPage: 1,
      pageCount: 2,
    });
  });

  it("reports the furthest page as it moves on, and never goes back", () => {
    mockPdf.numPages = 3;
    const onReadProgress = jest.fn();
    render(view({ onReadProgress }));
    drawAll();
    act(() => pageObserver().show(1, { ratio: 1, height: 800 }));
    act(() => pageObserver().show(2, { ratio: 0.6, height: 480 }));
    act(() => pageObserver().show(1, { ratio: 0.4, height: 320 }));
    expect(onReadProgress.mock.calls.map(([p]) => p.furthestPage)).toEqual([
      1, 2,
    ]);

    // Back up the document, and down again to a page already counted.
    act(() => pageObserver().show(2, { ratio: 0 }));
    act(() => pageObserver().show(1, { ratio: 1, height: 800 }));
    act(() => pageObserver().show(2, { ratio: 0.9, height: 720 }));
    expect(onReadProgress).toHaveBeenCalledTimes(2);

    act(() => pageObserver().show(3, { ratio: 0.5, height: 400 }));
    expect(onReadProgress).toHaveBeenLastCalledWith(
      expect.objectContaining({ furthestPage: 3, pageCount: 3 })
    );
  });

  it("counts a page taller than the viewer once it shows half of the viewer", () => {
    const onReadProgress = jest.fn();
    inBox(600, view({ onReadProgress }));
    drawAll();
    // 299 of 600px is less than half of the viewer, and 12% of the page is less than half of it.
    act(() => pageObserver().show(1, { ratio: 0.12, height: 299 }));
    expect(onReadProgress).not.toHaveBeenCalled();
    act(() => pageObserver().show(1, { ratio: 0.13, height: 300 }));
    expect(onReadProgress).toHaveBeenCalledTimes(1);

    act(() => pageObserver().show(2, { ratio: 0.12, height: 299 }));
    expect(onReadProgress).toHaveBeenCalledTimes(1);
    act(() => pageObserver().show(2, { ratio: 0.13, height: 300 }));
    expect(onReadProgress).toHaveBeenCalledTimes(2);
  });

  it("does not count a thin slice of the next page when the page scrolls past the viewer", () => {
    // Scrolling the record page makes the browser clip page 1 away first: for a moment only
    // 90px of page 2 show. It is not half of the viewer, which is 340px however far it has
    // scrolled, so page 2 does not count. (The viewer's height must not be taken from what
    // is visible: 90 would then be all of it.)
    const onReadProgress = jest.fn();
    inBox(340, view({ onReadProgress }));
    drawAll();
    act(() => {
      pageObserver().show(1, { ratio: 1, height: 235 });
      pageObserver().show(2, { ratio: 0.42, height: 100 });
    });
    act(() => {
      pageObserver().show(1, { ratio: 0, height: 0 });
      pageObserver().show(2, { ratio: 0.38, height: 90 });
    });
    expect(onReadProgress).toHaveBeenCalledTimes(1);
    expect(onReadProgress).toHaveBeenLastCalledWith(
      expect.objectContaining({ furthestPage: 1 })
    );
  });

  it("takes the smallest box that clips the pages for the viewer's height", () => {
    // A viewer that grows to fit its pages (2400px) in a scroller of 400px: the viewer is 400px.
    const onReadProgress = jest.fn();
    const { container } = render(
      <div style={{ overflowY: "auto" }}>
        <div style={{ overflowY: "auto" }}>
          {view({ onReadProgress })}
        </div>
      </div>
    );
    const outer = container.firstElementChild as HTMLElement;
    const inner = outer.firstElementChild as HTMLElement;
    Object.defineProperty(outer, "clientHeight", { configurable: true, get: () => 400 });
    Object.defineProperty(inner, "clientHeight", { configurable: true, get: () => 2400 });
    drawAll();
    act(() => pageObserver().show(1, { ratio: 0.2, height: 199 }));
    expect(onReadProgress).not.toHaveBeenCalled();
    act(() => pageObserver().show(1, { ratio: 0.2, height: 200 }));
    expect(onReadProgress).toHaveBeenCalledTimes(1);
  });

  it("takes the browser window for the viewer's height when the viewer is taller than it", () => {
    const onReadProgress = jest.fn();
    inBox(5000, view({ onReadProgress }));
    drawAll();
    act(() =>
      pageObserver().show(1, { ratio: 0.2, height: window.innerHeight / 2 - 1 })
    );
    expect(onReadProgress).not.toHaveBeenCalled();
    act(() =>
      pageObserver().show(1, { ratio: 0.2, height: window.innerHeight / 2 })
    );
    expect(onReadProgress).toHaveBeenCalledTimes(1);
  });

  it("does not count a page that only touches the edge of the viewer", () => {
    const onReadProgress = jest.fn();
    render(view({ onReadProgress }));
    drawAll();
    act(() => pageObserver().show(1, { ratio: 1, height: 800 }));
    act(() => pageObserver().show(2, { ratio: 0, height: 0, touching: true }));
    expect(onReadProgress).toHaveBeenCalledTimes(1);
  });

  it("watches the pages against the browser window, whatever scrolls around the viewer", () => {
    // The browser clips the pages by every scroller above them, and by the window, when the
    // observer has no root. A root of the viewer's own scroll box is wrong: it ignores
    // everything above it (a viewer without a fixed height would show every page at once,
    // and one scrolled out of sight would count). Checked in a real browser, not here.
    render(
      <div style={{ overflowY: "auto" }}>{view({ onReadProgress: jest.fn() })}</div>
    );
    drawAll();
    expect(pageObserver().options?.root).toBeUndefined();
    expect(pageObserver().options?.rootMargin).toBeUndefined();
    expect(pageObserver().options?.threshold).toHaveLength(101);
  });

  it("reports nothing and watches no page without a callback", () => {
    render(view({ onReachEnd: jest.fn() }));
    drawAll();
    expect(pageObservers()).toHaveLength(0);
  });

  it("reports nothing for a PDF that fails to load", () => {
    mockPdf.loadError = true;
    const onReadProgress = jest.fn();
    render(view({ onReadProgress }));
    drawAll();
    expect(pageObservers()).toHaveLength(0);
    expect(onReadProgress).not.toHaveBeenCalled();
  });

  it("reports nothing for a PDF with a page that failed to draw", () => {
    const onReadProgress = jest.fn();
    render(view({ onReadProgress }));
    drawPage(1);
    act(() => mockPdf.pages.find((p) => p.number === 2)?.fail());
    fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
    drawAll();
    expect(pageObservers()).toHaveLength(0);
    expect(onReadProgress).not.toHaveBeenCalled();
  });

  it("starts again for another document, whose pages are drawn anew", () => {
    const onReadProgress = jest.fn();
    const { rerender } = render(view({ onReadProgress }));
    drawAll();
    act(() => pageObserver().show(2, { ratio: 1, height: 800 }));
    expect(onReadProgress).toHaveBeenLastCalledWith(
      expect.objectContaining({ furthestPage: 2 })
    );
    const watching = pageObservers().length;

    rerender(view({ onReadProgress }, { uri: "/other.pdf", fileType: "pdf" }));
    // The first document's pages say nothing about this one (same page count).
    expect(pageObservers()).toHaveLength(watching);
    drawAll();
    expect(pageObservers()).toHaveLength(watching + 1);
    act(() => pageObserver().show(1, { ratio: 1, height: 800 }));
    expect(onReadProgress).toHaveBeenLastCalledWith({
      document: expect.objectContaining({ uri: "/other.pdf" }),
      furthestPage: 1,
      pageCount: 2,
    });
  });

  it("does not take the progress back when the renderer is mounted again", () => {
    const onReadProgress = jest.fn();
    render(view({ onReadProgress }));
    drawAll();
    act(() => pageObserver().show(2, { ratio: 1, height: 800 }));
    expect(onReadProgress).toHaveBeenCalledTimes(1);

    // A window resize makes react-doc-viewer mount the renderer again, at page 1.
    fireEvent.click(screen.getByRole("button", { name: "mount again" }));
    drawAll();
    act(() => pageObserver().show(1, { ratio: 1, height: 800 }));
    act(() => pageObserver().show(2, { ratio: 1, height: 800 }));
    expect(onReadProgress).toHaveBeenCalledTimes(1);
  });

  it("calls the latest callback, so an inline function does not need to be stable", () => {
    const first = jest.fn();
    const second = jest.fn();
    const { rerender } = render(view({ onReadProgress: first }));
    drawAll();
    rerender(view({ onReadProgress: second }));
    act(() => pageObserver().show(1, { ratio: 1, height: 800 }));
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it("reports the last page before the end, once the end of the last page is seen", () => {
    const calls: string[] = [];
    render(
      view({
        onReadProgress: ({ furthestPage }) => calls.push(`page ${furthestPage}`),
        onReachEnd: () => calls.push("end"),
      })
    );
    drawAll();
    act(() => pageObserver().show(1, { ratio: 1, height: 800 }));
    expect(calls).toEqual(["page 1"]);

    // The end of the last page is in view, though the observer has not yet counted page 2.
    act(() => markerObserver().see(true));
    expect(calls).toEqual(["page 1", "page 2", "end"]);
  });

  it("reports page 1 of 1 and the end of a one-page PDF that fits", () => {
    mockPdf.numPages = 1;
    const calls: string[] = [];
    render(
      view({
        onReadProgress: ({ furthestPage, pageCount }) =>
          calls.push(`page ${furthestPage} of ${pageCount}`),
        onReachEnd: () => calls.push("end"),
      })
    );
    drawAll();
    act(() => {
      pageObserver().show(1, { ratio: 1, height: 500 });
      markerObserver().see(true);
    });
    expect(calls).toEqual(["page 1 of 1", "end"]);
  });
});

describe("ReadProgressProvider", () => {
  it("hands the callback to the PDF renderer used on its own", () => {
    const onProgress = jest.fn();
    render(
      <ReadProgressProvider value={onProgress}>
        <CustomPDFRenderer mainState={{ currentDocument: terms } as never} />
      </ReadProgressProvider>
    );
    drawAll();
    act(() => pageObserver().show(1, { ratio: 1, height: 800 }));
    expect(onProgress).toHaveBeenCalledWith(1, 2);
  });

  it("does not hand over the last page twice when the end follows it", () => {
    const onProgress = jest.fn();
    render(
      <ReachEndProvider value={jest.fn()}>
        <ReadProgressProvider value={onProgress}>
          <CustomPDFRenderer mainState={{ currentDocument: terms } as never} />
        </ReadProgressProvider>
      </ReachEndProvider>
    );
    drawAll();
    act(() => pageObserver().show(2, { ratio: 1, height: 800 }));
    expect(onProgress).toHaveBeenCalledTimes(1);
    expect(onProgress).toHaveBeenLastCalledWith(2, 2);
    // The end of page 2 comes into view: page 2 has been reported, so no second call.
    act(() => markerObserver().see(true));
    expect(onProgress).toHaveBeenCalledTimes(1);
  });

  it("hands over the pages of another document again, from page 1", () => {
    const onProgress = jest.fn();
    const renderer = (document: typeof terms) => (
      <ReadProgressProvider value={onProgress}>
        <CustomPDFRenderer mainState={{ currentDocument: document } as never} />
      </ReadProgressProvider>
    );
    const { rerender } = render(renderer(terms));
    drawAll();
    act(() => pageObserver().show(2, { ratio: 1, height: 800 }));
    expect(onProgress).toHaveBeenLastCalledWith(2, 2);

    rerender(renderer({ uri: "/other.pdf", fileType: "pdf" }));
    drawAll();
    act(() => pageObserver().show(1, { ratio: 1, height: 800 }));
    expect(onProgress).toHaveBeenCalledTimes(2);
    expect(onProgress).toHaveBeenLastCalledWith(1, 2);
  });

  it("works next to the end of the document, each with its own callback", () => {
    const onProgress = jest.fn();
    const onEnd = jest.fn();
    render(
      <ReachEndProvider value={onEnd}>
        <ReadProgressProvider value={onProgress}>
          <CustomPDFRenderer mainState={{ currentDocument: terms } as never} />
        </ReadProgressProvider>
      </ReachEndProvider>
    );
    drawAll();
    act(() => markerObserver().see(true));
    expect(onProgress).toHaveBeenCalledWith(2, 2);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });
});

describe("ReadProgressObserver", () => {
  function Pages({ armed, count = 3 }: { armed: boolean; count?: number }) {
    const pages = useRef<HTMLDivElement>(null);
    return (
      <div ref={pages}>
        {Array.from({ length: count }, (_, i) => (
          <div data-page-number={i + 1} key={i} />
        ))}
        <ReadProgressObserver
          armed={armed}
          onProgress={onProgress}
          pageCount={count}
          pages={pages}
        />
      </div>
    );
  }
  const onProgress = jest.fn();
  beforeEach(() => onProgress.mockClear());

  it("watches nothing until it is armed", () => {
    const { rerender } = render(<Pages armed={false} />);
    expect(pageObservers()).toHaveLength(0);
    rerender(<Pages armed />);
    expect(pageObservers()).toHaveLength(1);
  });

  it("reports the last page as soon as it is armed where there is no IntersectionObserver", () => {
    globalThis.IntersectionObserver =
      undefined as unknown as typeof IntersectionObserver;
    const { rerender } = render(<Pages armed={false} />);
    expect(onProgress).not.toHaveBeenCalled();
    rerender(<Pages armed />);
    expect(onProgress).toHaveBeenCalledTimes(1);
    expect(onProgress).toHaveBeenCalledWith(3, 3);
  });

  it("stops watching when it unmounts", () => {
    const { unmount } = render(<Pages armed />);
    const observer = pageObserver();
    unmount();
    expect(observer.disconnected).toBe(true);
  });
});

describe("showsPage", () => {
  const entry = (ratio: number, height: number, isIntersecting = ratio > 0) =>
    ({
      isIntersecting,
      intersectionRatio: ratio,
      intersectionRect: { height },
    }) as unknown as IntersectionObserverEntry;

  it.each([
    ["half of the page", entry(0.5, 400), 900, true],
    ["less than half of the page and of the viewer", entry(0.49, 200), 900, false],
    ["half of the viewer, of a tall page", entry(0.1, 450), 900, true],
    ["a hair under half of the viewer", entry(0.1, 449), 900, false],
    ["nothing", entry(0, 0, false), 900, false],
    ["only the edge", entry(0, 0, true), 900, false],
    ["a viewer with no height", entry(0.2, 50), 0, false],
    ["half of the page, in a viewer with no height", entry(0.5, 50), 0, true],
  ])("%s", (_name, e, viewerHeight, expected) => {
    expect(showsPage(e, viewerHeight)).toBe(expected);
  });
});
