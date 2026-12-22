/* eslint-disable @typescript-eslint/no-explicit-any */
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useEffect, useRef, useState } from "react";

/** What the mocked pdf.js does for the next document. */
const mockPdf = {
  numPages: 2,
  loadError: false,
  sourceError: false,
  pages: [] as Array<{ number: number; ok: () => void; fail: () => void }>,
};

jest.mock("react-pdf", () => ({
  pdfjs: { version: "5.4.296", GlobalWorkerOptions: { workerSrc: "" } },
  Document: ({
    children,
    file,
    onLoadSuccess,
    onLoadError,
    onSourceError,
  }: any) => {
    const [resolved, setResolved] = useState<string>();
    useEffect(() => {
      if (mockPdf.loadError) {
        onLoadError?.(new Error("The file could not be loaded"));
        return;
      }
      if (mockPdf.sourceError) {
        onSourceError?.(new Error("The file could not be read"));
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

// react-doc-viewer mounts the renderer again whenever it re-renders; the mock
// lets a test cause that.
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

import DocumentViewer, { LoadErrorProvider } from "../custom/document-viewer";
// From the public subpath, as an app's own renderer would import it.
import {
  useLoadError,
  type ReportLoadError,
} from "@ayasofyazilim-clomerce/ui/custom/document-viewer";
import CustomPDFRenderer from "../custom/document-viewer/renderers/pdf";

beforeEach(() => {
  mockPdf.numPages = 2;
  mockPdf.loadError = false;
  mockPdf.sourceError = false;
  mockPdf.pages.length = 0;
});

const report = { uri: "/report.pdf", fileType: "pdf" };
const drawAll = () => act(() => mockPdf.pages.slice().forEach((p) => p.ok()));
const view = (
  onLoadError?: (document: unknown) => void,
  document: { uri: string; fileType: string } = report
) => <DocumentViewer document={document} onLoadError={onLoadError} />;

describe("DocumentViewer onLoadError", () => {
  it("reports a PDF that fails to load, with the document", () => {
    mockPdf.loadError = true;
    const onLoadError = jest.fn();
    render(view(onLoadError));
    expect(onLoadError).toHaveBeenCalledTimes(1);
    expect(onLoadError).toHaveBeenCalledWith(
      expect.objectContaining({ uri: "/report.pdf" })
    );
  });

  it("reports a PDF whose source could not be read", () => {
    mockPdf.sourceError = true;
    const onLoadError = jest.fn();
    render(view(onLoadError));
    expect(onLoadError).toHaveBeenCalledTimes(1);
  });

  it("reports a PDF with a page that fails to draw, once, however many fail", () => {
    const onLoadError = jest.fn();
    render(view(onLoadError));
    act(() => mockPdf.pages.forEach((p) => p.fail()));
    // Zooming draws the pages again, and they can fail again.
    fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
    act(() => mockPdf.pages.forEach((p) => p.fail()));
    expect(onLoadError).toHaveBeenCalledTimes(1);
  });

  it("reports nothing for a PDF that loads and draws", () => {
    const onLoadError = jest.fn();
    render(view(onLoadError));
    drawAll();
    expect(onLoadError).not.toHaveBeenCalled();
  });

  it("reports once even when the renderer is mounted again", () => {
    mockPdf.loadError = true;
    const onLoadError = jest.fn();
    render(view(onLoadError));
    fireEvent.click(screen.getByRole("button", { name: "mount again" }));
    expect(onLoadError).toHaveBeenCalledTimes(1);
  });

  it("reports again for another document", () => {
    mockPdf.loadError = true;
    const onLoadError = jest.fn();
    const { rerender } = render(view(onLoadError));
    rerender(view(onLoadError, { uri: "/other.pdf", fileType: "pdf" }));
    expect(onLoadError).toHaveBeenCalledTimes(2);
    expect(onLoadError).toHaveBeenLastCalledWith(
      expect.objectContaining({ uri: "/other.pdf" })
    );
  });

  it("does nothing without a callback", () => {
    mockPdf.loadError = true;
    expect(() => render(view())).not.toThrow();
  });

  it("calls the latest callback, so an inline function does not need to be stable", () => {
    mockPdf.loadError = true;
    const first = jest.fn();
    const second = jest.fn();
    const { rerender } = render(view(first));
    expect(first).toHaveBeenCalledTimes(1);
    // The same file is not reported again, whichever callback is current.
    rerender(view(second));
    fireEvent.click(screen.getByRole("button", { name: "mount again" }));
    expect(second).not.toHaveBeenCalled();
    // A file that fails later reaches the callback the app passes now.
    rerender(view(second, { uri: "/next.pdf", fileType: "pdf" }));
    expect(second).toHaveBeenCalledTimes(1);
    expect(first).toHaveBeenCalledTimes(1);
  });
});

describe("LoadErrorProvider", () => {
  it("hands the callback to the PDF renderer used on its own", () => {
    mockPdf.loadError = true;
    const onFail = jest.fn();
    render(
      <LoadErrorProvider value={onFail}>
        <CustomPDFRenderer
          {...({ mainState: { currentDocument: report } } as any)}
        />
      </LoadErrorProvider>
    );
    expect(onFail).toHaveBeenCalled();
  });

  it("hands an app's own renderer a callback it can name as ReportLoadError", () => {
    const onFail = jest.fn();
    // `pnpm type-check` fails here if the subpath stops exporting the type.
    function OwnRenderer() {
      const reportLoadError: ReportLoadError | undefined = useLoadError();
      useEffect(() => reportLoadError?.(), [reportLoadError]);
      return null;
    }
    render(
      <LoadErrorProvider value={onFail}>
        <OwnRenderer />
      </LoadErrorProvider>
    );
    expect(onFail).toHaveBeenCalledTimes(1);
  });
});
