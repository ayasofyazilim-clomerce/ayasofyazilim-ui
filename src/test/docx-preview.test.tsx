import { act, render, screen, waitFor } from "@testing-library/react";

const mockParseAsync = jest.fn();
const mockRenderDocument = jest.fn();
jest.mock("docx-preview", () => ({
  parseAsync: (...args: unknown[]) => mockParseAsync(...args),
  renderDocument: (...args: unknown[]) => mockRenderDocument(...args),
}));

jest.mock("react-pdf", () => ({
  pdfjs: { version: "5.4.296", GlobalWorkerOptions: { workerSrc: "" } },
  Document: () => null,
  Page: () => null,
  Thumbnail: () => null,
}));

import { DocxPreview } from "../custom/docx-preview";
import DocumentViewer, { DocxRenderer } from "../custom/document-viewer";

/** What `renderDocument` gives: nodes that are not on the page. */
function nodes(text: string, className = "") {
  const node = document.createElement("div");
  node.className = className;
  node.textContent = text;
  return [node];
}

const OPTIONS = {
  className: "docx",
  inWrapper: true,
  useBase64URL: true,
  ignoreLastRenderedPageBreak: true,
  h: expect.any(Function),
};

function bytes(...values: number[]) {
  return new Uint8Array(values).buffer;
}

function deferred() {
  let resolve!: () => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

beforeEach(() => {
  mockParseAsync.mockReset();
  mockRenderDocument.mockReset();
});

describe("DocxPreview", () => {
  it("passes the ArrayBuffer and the studio's options to the library", async () => {
    mockParseAsync.mockResolvedValue("the parsed file");
    mockRenderDocument.mockImplementation(async () => nodes("rendered"));
    const buffer = bytes(1, 2, 3);
    render(<DocxPreview file={buffer} />);
    await screen.findByText("rendered");
    expect(mockParseAsync.mock.calls).toEqual([[buffer, OPTIONS]]);
    expect(mockParseAsync.mock.calls[0][0]).toBe(buffer);
    expect(mockRenderDocument.mock.calls).toEqual([["the parsed file", OPTIONS]]);
  });

  it("reads a Blob into an ArrayBuffer", async () => {
    mockRenderDocument.mockImplementation(async () => nodes("from blob"));
    render(<DocxPreview file={new Blob([new Uint8Array([9, 8, 7])])} />);
    await screen.findByText("from blob");
    const data = mockParseAsync.mock.calls[0][0] as ArrayBuffer;
    expect(Array.from(new Uint8Array(data))).toEqual([9, 8, 7]);
  });

  it("shows the loading label, then the rendered content", async () => {
    const d = deferred();
    mockRenderDocument.mockImplementation(async () => {
      await d.promise;
      return nodes("page one");
    });
    render(<DocxPreview file={bytes(1)} />);
    expect(await screen.findByText("Rendering preview…")).toBeTruthy();
    await act(async () => {
      d.resolve();
    });
    await screen.findByText("page one");
    expect(screen.queryByText("Rendering preview…")).toBeNull();
  });

  it("lays the page out left to right in a right-to-left app", async () => {
    mockRenderDocument.mockImplementation(async () => nodes("page one"));
    render(
      <div dir="rtl">
        <DocxPreview file={bytes(1)} />
      </div>
    );
    const page = await screen.findByText("page one");
    expect(page.closest("[dir]")).toHaveAttribute("dir", "ltr");
  });

  it("uses custom labels", async () => {
    mockRenderDocument.mockReturnValue(new Promise(() => {}));
    render(<DocxPreview file={bytes(1)} labels={{ loading: "Yükleniyor" }} />);
    expect(await screen.findByText("Yükleniyor")).toBeTruthy();
  });

  it("keeps the English default for a label passed as undefined", async () => {
    mockRenderDocument.mockReturnValue(new Promise(() => {}));
    render(<DocxPreview file={bytes(1)} labels={{ loading: undefined }} />);
    expect(await screen.findByText("Rendering preview…")).toBeTruthy();
  });

  it("shows the error label and calls onError on a rejection", async () => {
    const boom = new Error("corrupt");
    mockParseAsync.mockRejectedValue(boom);
    const onError = jest.fn();
    render(<DocxPreview file={bytes(1)} onError={onError} />);
    expect(
      await screen.findByText("This document could not be previewed."),
    ).toBeTruthy();
    expect(onError).toHaveBeenCalledWith(boom);
  });

  it("keeps only the newest render when file changes mid-render", async () => {
    const first = deferred();
    const second = deferred();
    mockRenderDocument
      .mockImplementationOnce(async () => {
        await first.promise;
        return nodes("first output");
      })
      .mockImplementationOnce(async () => {
        await second.promise;
        return nodes("second output");
      });
    const { rerender } = render(<DocxPreview file={bytes(1)} />);
    await waitFor(() => expect(mockRenderDocument).toHaveBeenCalledTimes(1));
    rerender(<DocxPreview file={bytes(2)} />);
    await waitFor(() => expect(mockRenderDocument).toHaveBeenCalledTimes(2));
    await act(async () => {
      second.resolve();
    });
    await screen.findByText("second output");
    await act(async () => {
      first.resolve();
    });
    expect(screen.queryByText("first output")).toBeNull();
    expect(screen.getByText("second output")).toBeTruthy();
  });
});

describe("DocxPreview fit", () => {
  const restore: Array<() => void> = [];
  function stub(
    prop: "offsetWidth" | "offsetHeight" | "clientWidth",
    fn: (el: HTMLElement) => number,
  ) {
    const orig =
      Object.getOwnPropertyDescriptor(HTMLElement.prototype, prop) ??
      Object.getOwnPropertyDescriptor(Element.prototype, prop);
    Object.defineProperty(HTMLElement.prototype, prop, {
      configurable: true,
      get(this: HTMLElement) {
        return fn(this);
      },
    });
    restore.push(() => {
      if (orig) Object.defineProperty(HTMLElement.prototype, prop, orig);
      else
        delete (HTMLElement.prototype as unknown as Record<string, unknown>)[
          prop
        ];
    });
  }
  afterEach(() => restore.splice(0).forEach((r) => r()));

  it("scales the page-width wrapper to the container", async () => {
    mockRenderDocument.mockImplementation(async () => nodes("", "docx-wrapper"));
    stub("offsetWidth", (el) =>
      el.classList.contains("docx-wrapper") ? 1000 : 0,
    );
    stub("offsetHeight", (el) =>
      el.classList.contains("docx-wrapper") ? 1400 : 0,
    );
    stub("clientWidth", () => 524);
    const { container } = render(<DocxPreview file={bytes(1)} />);
    await waitFor(() =>
      expect(container.querySelector("[data-status=ready]")).not.toBeNull(),
    );
    const wrap = container.querySelector<HTMLElement>(".docx-wrapper")!;
    expect(wrap.style.transform).toBe("scale(0.5)");
    expect(wrap.style.width).toBe("max-content");
    expect(wrap.parentElement?.style.width).toBe("500px");
    expect(wrap.parentElement?.style.height).toBe("700px");
  });

  it("does not scale with fit=none", async () => {
    mockRenderDocument.mockImplementation(async () => nodes("", "docx-wrapper"));
    stub("offsetWidth", () => 1000);
    stub("clientWidth", () => 524);
    const { container } = render(<DocxPreview file={bytes(1)} fit="none" />);
    await waitFor(() =>
      expect(container.querySelector("[data-status=ready]")).not.toBeNull(),
    );
    expect(
      container.querySelector<HTMLElement>(".docx-wrapper")!.style.transform,
    ).toBe("none");
  });
});

describe("DocxRenderer", () => {
  beforeAll(() => {
    // jsdom has neither; the viewer's download link uses them.
    URL.createObjectURL = () => "blob:test/1";
    URL.revokeObjectURL = () => undefined;
  });
  const document = {
    uri: "x.docx",
    fileType: "docx",
    fileData: bytes(1, 2),
  };

  it.each([
    ["by default", undefined],
    ["when the app passes it, as before", [DocxRenderer]],
  ])("shows Word files in the browser %s", async (_name, renderers) => {
    mockRenderDocument.mockImplementation(async () => nodes("a Word page"));
    render(<DocumentViewer document={document} renderers={renderers} />);
    expect(await screen.findByText("a Word page")).toBeTruthy();
  });

  it("uses the viewer's labels, and its message for a damaged file", async () => {
    mockParseAsync.mockRejectedValue(new Error("corrupt"));
    const onLoadError = jest.fn();
    render(
      <DocumentViewer
        document={document}
        labels={{ loading: "Yükleniyor", loadError: "Açılamadı" }}
        onLoadError={onLoadError}
      />
    );
    expect(screen.getByText("Yükleniyor")).toBeTruthy();
    expect((await screen.findByRole("alert")).textContent).toBe("Açılamadı");
    expect(onLoadError).toHaveBeenCalledTimes(1);
  });
});
