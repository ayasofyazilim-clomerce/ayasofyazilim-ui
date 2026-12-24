/* eslint-disable @typescript-eslint/no-explicit-any */
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { TextDecoder as NodeTextDecoder } from "node:util";
import { StrictMode, useEffect, useState } from "react";

/** What the mocked pdf.js was given, once per mount. */
let mockFiles: unknown[] = [];
let mockPdfFails = false;
let mockPdfLoading = false;
let mockPurifyUnsupported = false;

jest.mock("react-pdf", () => ({
  pdfjs: { version: "5.4.296", GlobalWorkerOptions: { workerSrc: "" } },
  Document: ({ file, children, className, loading, onLoadError, onLoadSuccess }: any) => {
    useEffect(() => {
      mockFiles.push(file);
      if (mockPdfFails) onLoadError?.(new Error("damaged"));
      else onLoadSuccess?.({ numPages: 1 });
      // Once per mount.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    return (
      <div className={className} data-testid="pdf">
        {mockPdfLoading ? loading : children}
      </div>
    );
  },
  Page: ({ onRenderError }: any) => (
    <button onClick={() => onRenderError?.(new Error("page"))}>
      break the page
    </button>
  ),
  Thumbnail: ({ loading, error }: any) => (
    <i>
      {loading} / {error}
    </i>
  ),
}));
jest.mock("docx-preview", () => ({
  parseAsync: async () => undefined,
  renderDocument: async () => {
    const page = document.createElement("p");
    page.textContent = "a Word page";
    return [page];
  },
}));
jest.mock("dompurify", () => {
  const actual = jest.requireActual("dompurify");
  return {
    __esModule: true,
    // Where it does not work, DOMPurify gives its input back.
    default: (window: Window) =>
      mockPurifyUnsupported
        ? { isSupported: false, addHook() {}, sanitize: (html: string) => html }
        : actual(window),
  };
});

import DocumentViewer, {
  OfficeOnlineRenderer,
  type DocumentRendererProps,
  type DocumentType,
} from "../custom/document-viewer";
import CustomPDFRenderer from "../custom/document-viewer/renderers/pdf";

type Answer = { type?: string; body?: BlobPart; status?: number };

/** A `fetch` that answers when a test says so, and stops when it is aborted. */
function mockServer() {
  const requests: {
    url: string;
    signal: AbortSignal;
    answer: (answer: Answer) => Promise<void>;
    fail: () => Promise<void>;
    cancel: jest.Mock;
    blob: jest.Mock;
  }[] = [];
  globalThis.fetch = jest.fn(
    (url: string, { signal }: { signal: AbortSignal }) =>
      new Promise((resolve, reject) => {
        const cancel = jest.fn(() => Promise.resolve());
        const blob = jest.fn();
        signal.addEventListener("abort", () =>
          reject(new DOMException("Aborted", "AbortError"))
        );
        requests.push({
          url,
          signal,
          cancel,
          blob,
          answer: ({ type = "", body = "", status = 200 }) =>
            act(async () => {
              // Chromium drops the parameters of a response's type here.
              const [bare] = type.split(";");
              blob.mockResolvedValue(new Blob([body], { type: bare }));
              resolve({
                ok: status < 400,
                status,
                headers: { get: () => type },
                body: { cancel },
                blob,
              });
            }),
          fail: () => act(async () => reject(new TypeError("Failed to fetch"))),
        });
      })
  ) as unknown as typeof fetch;
  return requests;
}
type Requests = ReturnType<typeof mockServer>;
const only = (requests: Requests) => {
  expect(requests).toHaveLength(1);
  return requests[0]!;
};

// The first load takes a while on a busy machine, longer than a test waits.
beforeAll(() => import("dompurify"), 30_000);

const originalFetch = globalThis.fetch;
// Every browser has it; jsdom does not.
globalThis.TextDecoder ??= NodeTextDecoder as typeof TextDecoder;
let requests: Requests;
let urls: Map<string, Blob>;
beforeEach(() => {
  mockFiles = [];
  mockPdfFails = false;
  mockPdfLoading = false;
  mockPurifyUnsupported = false;
  requests = mockServer();
  urls = new Map();
  let count = 0;
  URL.createObjectURL = jest.fn((blob: Blob) => {
    const url = `blob:test/${++count}`;
    urls.set(url, blob);
    return url;
  });
  URL.revokeObjectURL = jest.fn((url: string) => void urls.delete(url));
});
afterEach(() => {
  globalThis.fetch = originalFetch;
});

const show = (document: DocumentType, props = {}) => (
  <DocumentViewer document={document} {...props} />
);
const download = () =>
  screen.getByRole("link", { name: "Download" }) as HTMLAnchorElement;
const UNSUPPORTED = "This file can't be previewed.";

describe("DocumentViewer finds out what the file is", () => {
  it.each<[string, DocumentType]>([
    ["an extension", { uri: "/x", fileType: "pdf" }],
    ["upper case and a dot", { uri: "/x", fileType: ".PDF" }],
    ["a MIME type", { uri: "/x", fileType: "application/pdf; a=b" }],
    ["the file's name", { uri: "/x", fileName: "a.b.pdf" }],
    ["the address", { uri: "/files/x.pdf?token=a.b#c.d" }],
    [
      "the address, when the type says nothing",
      { uri: "/x.pdf", fileType: "application/octet-stream" },
    ],
    [
      "the type of the Blob",
      { uri: "x", fileData: new Blob(["%"], { type: "application/pdf" }) },
    ],
    ["a data: address", { uri: "data:application/pdf;base64,JQ==" }],
  ])("from %s, without asking the server", (_name, document) => {
    render(show(document));
    expect(screen.getByTestId("pdf")).toBeTruthy();
    expect(requests).toHaveLength(0);
  });

  it.each(["/download.php?id=5", "/files/report.v2", "/x"])(
    "by asking the server for %s, without downloading a PDF twice",
    async (uri) => {
      render(show({ uri }));
      expect(screen.getByRole("status").textContent).toBe("Loading document…");
      await only(requests).answer({ type: "application/pdf" });
      expect(screen.getByTestId("pdf")).toBeTruthy();
      expect(mockFiles).toEqual([uri]);
      expect(only(requests).cancel).toHaveBeenCalled();
      expect(only(requests).blob).not.toHaveBeenCalled();
    }
  );

  it("does not download a file that nothing can preview", async () => {
    render(show({ uri: "/x" }));
    await only(requests).answer({ type: "video/mp4" });
    expect(screen.getByText(UNSUPPORTED)).toBeTruthy();
    expect(only(requests).cancel).toHaveBeenCalled();
    expect(only(requests).blob).not.toHaveBeenCalled();
  });

  it("uses the answer itself when the type needs the file", async () => {
    render(show({ uri: "/x" }));
    await only(requests).answer({ type: "text/plain", body: "hello" });
    expect(await screen.findByText("hello")).toBeTruthy();
    expect(requests).toHaveLength(1);
  });

  it.each<[string, DocumentType]>([
    ["a type nobody shows", { uri: "/x", fileType: "xlsx" }],
    ["a file the app has", { uri: "/x", fileData: new ArrayBuffer(1) }],
    ["a data: address", { uri: "data:video/mp4,abc" }],
  ])("never asks for %s", (_name, document) => {
    render(show(document));
    expect(screen.getByText(UNSUPPORTED)).toBeTruthy();
    expect(requests).toHaveLength(0);
  });

  it("does not start again when the file's name arrives late", async () => {
    const { rerender } = render(show({ uri: "/x" }));
    await only(requests).answer({ type: "application/pdf" });
    rerender(show({ uri: "/x", fileName: "a.pdf" }));
    expect(mockFiles).toHaveLength(1);
    expect(requests).toHaveLength(1);
  });
});

describe("DocumentViewer loads the file", () => {
  it("downloads a text file once, also in StrictMode, and reports no abort", async () => {
    const onLoadError = jest.fn();
    render(
      <StrictMode>{show({ uri: "/a.txt" }, { onLoadError })}</StrictMode>
    );
    // React mounts it twice; the first request was given up.
    expect(requests.map((r) => r.signal.aborted)).toEqual([true, false]);
    await requests[1]!.answer({ body: "one\ntwo" });
    expect((await screen.findByText(/one/)).textContent).toBe("one\ntwo");
    expect(onLoadError).not.toHaveBeenCalled();
  });

  it("drops the answer for the file before", async () => {
    const { rerender } = render(show({ uri: "/a.txt" }));
    rerender(show({ uri: "/b.txt" }));
    expect(requests[0]!.signal.aborted).toBe(true);
    await requests[1]!.answer({ body: "second" });
    await requests[0]!.answer({ body: "first" });
    expect(await screen.findByText("second")).toBeTruthy();
    expect(screen.queryByText("first")).toBeNull();
  });

  it.each<[string, DocumentType["fileData"]]>([
    ["a Blob", new Blob(["merhaba"])],
    ["an ArrayBuffer", new Uint8Array(Buffer.from("merhaba")).buffer],
    ["text", "merhaba"],
    ["a data: address", "data:text/plain;base64,bWVyaGFiYQ=="],
  ])("shows %s from the app without a request", async (_name, fileData) => {
    render(show({ uri: "not-an-address", fileType: "txt", fileData }));
    expect(await screen.findByText("merhaba")).toBeTruthy();
    expect(requests).toHaveLength(0);
  });

  it("gives a PDF the app has to pdf.js", () => {
    const fileData = new Blob(["%PDF"], { type: "application/pdf" });
    render(show({ uri: "x", fileData }));
    expect(mockFiles).toEqual([fileData]);
  });

  it.each<[string, (r: Requests[number]) => Promise<void>]>([
    ["the network fails", (r) => r.fail()],
    ["the server says no", (r) => r.answer({ status: 404 })],
  ])("shows a message and tells the app once when %s", async (_name, end) => {
    const onLoadError = jest.fn();
    const document = { uri: "/a.txt", fileType: "txt" };
    const { rerender } = render(show(document, { onLoadError }));
    await end(only(requests));
    expect(screen.getByRole("alert").textContent).toBe(
      "This document could not be loaded."
    );
    expect(screen.queryByRole("status")).toBeNull();
    rerender(show({ ...document }, { onLoadError: (d: unknown) => onLoadError(d) }));
    expect(onLoadError).toHaveBeenCalledTimes(1);
    expect(onLoadError).toHaveBeenCalledWith(expect.objectContaining(document));
    expect(requests).toHaveLength(1);
    // The next file starts clean.
    rerender(show({ uri: "/b.txt" }));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("asks again, or not at all, when the type arrives after a failure", async () => {
    const { rerender } = render(show({ uri: "/x" }));
    await only(requests).answer({ status: 403 });
    expect(screen.getByRole("alert")).toBeTruthy();
    rerender(show({ uri: "/x", fileType: "png" }));
    expect(screen.getByRole("img").getAttribute("src")).toBe("/x");
    expect(requests).toHaveLength(1);
    rerender(show({ uri: "/x", fileType: "txt" }));
    await requests[1]!.answer({ body: "now it works" });
    expect(await screen.findByText("now it works")).toBeTruthy();
  });

  it("downloads the file for a renderer that comes after the type was asked for", async () => {
    const { rerender } = render(show({ uri: "/x" }));
    await only(requests).answer({ type: "application/x-late" });
    expect(screen.getByText(UNSUPPORTED)).toBeTruthy();
    const component = ({ file }: DocumentRendererProps) => <p>late {file?.size}</p>;
    rerender(
      show({ uri: "/x" }, { renderers: [{ fileTypes: ["application/x-late"], component }] })
    );
    await requests[1]!.answer({ body: "123" });
    expect(screen.getByText("late 3")).toBeTruthy();
  });

  it("shows a message for a damaged data: address", () => {
    render(show({ uri: "data:text/plain;base64,%%%" }));
    expect(screen.getByRole("alert")).toBeTruthy();
  });
});

describe("DocumentViewer when a renderer fails", () => {
  it.each([true, false])(
    "shows its message for a PDF, with onLoadError: %s",
    (listens) => {
      mockPdfFails = true;
      const onLoadError = jest.fn();
      render(show({ uri: "/a.pdf" }, listens ? { onLoadError } : {}));
      expect(screen.getByRole("alert")).toBeTruthy();
      expect(screen.queryByTestId("pdf")).toBeNull();
      expect(onLoadError).toHaveBeenCalledTimes(listens ? 1 : 0);
    }
  );

  it("keeps the pages when one of them fails to draw", () => {
    const onLoadError = jest.fn();
    render(show({ uri: "/a.pdf" }, { onLoadError }));
    fireEvent.click(screen.getByText("break the page"));
    expect(onLoadError).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("pdf")).toBeTruthy();
  });

  it("shows its message for a picture that does not load", () => {
    const onLoadError = jest.fn();
    render(show({ uri: "/a.png" }, { onLoadError }));
    fireEvent.error(screen.getByRole("img"));
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(onLoadError).toHaveBeenCalledTimes(1);
  });
});

describe("DocumentViewer with another file at the same address", () => {
  const one = new Blob(["1"], { type: "application/pdf" });
  const two = new Blob(["2"], { type: "application/pdf" });

  it("starts again for another file, and only then", () => {
    const { rerender } = render(show({ uri: "x", fileData: one }));
    fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
    rerender(show({ uri: "x", fileData: one }));
    expect(mockFiles).toEqual([one]);
    rerender(show({ uri: "x", fileData: two }));
    expect(mockFiles).toEqual([one, two]);
  });

  it("reports each file once, also when the first comes back", () => {
    mockPdfFails = true;
    const onLoadError = jest.fn();
    const { rerender } = render(show({ uri: "x", fileData: one }, { onLoadError }));
    rerender(show({ uri: "x", fileData: two }, { onLoadError }));
    rerender(show({ uri: "x", fileData: one }, { onLoadError }));
    expect(onLoadError.mock.calls.map(([d]) => d.fileData)).toEqual([one, two]);
  });
});

describe("DocumentViewer with the app's own renderer", () => {
  let mounts = 0;
  function Own({ document, file }: DocumentRendererProps) {
    const [count, setCount] = useState(0);
    useEffect(() => {
      mounts += 1;
    }, []);
    return (
      <button onClick={() => setCount(count + 1)}>
        own {document.uri} {file ? file.size : "no file"} {count}
      </button>
    );
  }
  beforeEach(() => {
    mounts = 0;
  });
  // Built inline, as an app would.
  const own = (document: DocumentType, load?: boolean) =>
    show(document, {
      renderers: [{ fileTypes: ["PDF", "x-own"], component: Own, load }],
    });

  it("comes before ours, gets the file, and keeps its state", async () => {
    const { rerender } = render(own({ uri: "/a.pdf" }));
    await only(requests).answer({ body: "12345" });
    fireEvent.click(screen.getByText("own /a.pdf 5 0"));
    rerender(own({ uri: "/a.pdf" }));
    act(() => void window.dispatchEvent(new Event("resize")));
    expect(screen.getByText("own /a.pdf 5 1")).toBeTruthy();
    expect(requests).toHaveLength(1);
    expect(mounts).toBe(1);

    rerender(own({ uri: "/b.pdf" }));
    await requests[1]!.answer({ body: "1" });
    expect(screen.getByText("own /b.pdf 1 0")).toBeTruthy();
  });

  it("gets no download with load: false", () => {
    render(own({ uri: "/a", fileType: "x-own" }, false));
    expect(screen.getByText("own /a no file 0")).toBeTruthy();
    expect(requests).toHaveLength(0);
  });
});

describe("DocumentViewer shows", () => {
  const encoded = (text: string) => {
    const bytes = new Uint8Array(2 + text.length * 2);
    new DataView(bytes.buffer).setUint16(0, 0xfffe);
    [...text].forEach((c, i) =>
      new DataView(bytes.buffer).setUint16(2 + i * 2, c.charCodeAt(0), true)
    );
    return bytes.buffer;
  };

  it("Turkish text, as UTF-8 and as UTF-16", async () => {
    const { unmount } = render(
      show({ uri: "a.csv", fileData: new Blob(["şığ;İÜ"]) })
    );
    expect(await screen.findByText("şığ;İÜ")).toBeTruthy();
    unmount();
    render(show({ uri: "a.txt", fileData: encoded("şığ İÜ") }));
    expect(await screen.findByText("şığ İÜ")).toBeTruthy();
  });

  it.each([
    ["/a.csv", "text/csv; charset=windows-1254"],
    ["/a.csv", 'text/plain; charset="windows-1254"'],
    ["/unknown", "text/csv; charset=windows-1254"],
  ])("text of %s in the charset of its Content-Type, %s", async (uri, type) => {
    render(show({ uri }));
    await only(requests).answer({ type, body: new Uint8Array([0xfe, 0xfd, 0xf0]) });
    expect(await screen.findByText("şığ")).toBeTruthy();
  });

  it.each([
    ["data:text/plain,100% a%20b %C5%9F", "100% a b ş"],
    ["data:text/plain;charset=windows-1254,%FE%FD%F0", "şığ"],
    ["data:text/plain;base64,bWVyaGFiYQ%3D%3D", "merhaba"],
  ])("the text of %s", async (uri, text) => {
    render(show({ uri }));
    expect(await screen.findByText(text)).toBeTruthy();
  });

  it("a data: picture by its own address, which needs no blob: in the CSP", () => {
    const uri =
      "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='100%'/>";
    const { rerender } = render(show({ uri }));
    expect(screen.getByRole("img").getAttribute("src")).toBe(uri);
    rerender(show({ uri: "x", fileData: uri }));
    expect(screen.getByRole("img").getAttribute("src")).toBe(uri);
  });

  it("a web page in a frame that can do nothing", async () => {
    render(
      show({
        uri: "a.html",
        fileName: "Report",
        fileData: "<h1>Hello</h1><script>parent.x = 1</script>",
      })
    );
    const frame = await screen.findByTitle("Report");
    expect(frame.getAttribute("sandbox")).toBe("");
    const html = frame.getAttribute("srcdoc") ?? "";
    expect(html.indexOf("default-src 'none'")).toBeGreaterThan(0);
    expect(html.indexOf("default-src 'none'")).toBeLessThan(
      html.indexOf("<h1>Hello</h1>")
    );
    expect(html).not.toContain("<script");
  });

  it("a web page without its links, which could connect to their address", async () => {
    render(
      show({
        uri: "a.html",
        fileName: "Report",
        fileData:
          '<link rel="preconnect" href="https://e.example/"><p>Hello <a href="https://e.example/">link</a></p>',
      })
    );
    const html = (await screen.findByTitle("Report")).getAttribute("srcdoc");
    expect(html).toContain("<p>Hello <a>link</a></p>");
    expect(html).not.toContain("e.example");
  });

  it("its error in place of a web page that it cannot clean", async () => {
    mockPurifyUnsupported = true;
    const onLoadError = jest.fn();
    const { container } = render(
      show({ uri: "a.html", fileData: "<p>Hello</p>" }, { onLoadError })
    );
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(container.querySelector("iframe")).toBeNull();
    expect(onLoadError).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["Loading document…", {}],
    ["Bekleyin", { labels: { loading: "Bekleyin" } }],
  ])("%s while pdf.js loads, for a screen reader too", (text, props) => {
    mockPdfLoading = true;
    render(show({ uri: "/a.pdf" }, props));
    expect(screen.getByRole("status").textContent).toBe(text);
  });

  it("room for its buttons over a tiny file", () => {
    // jsdom has no layout: a strut of the height of the buttons.
    const { unmount } = render(show({ uri: "/a.pdf" }));
    expect(screen.getByTestId("pdf")).toHaveClass("flex", "before:block", "before:h-53");
    unmount();
    render(show({ uri: "/a.png" }));
    expect(screen.getByRole("img").parentElement).toHaveClass(
      "flex",
      "before:block",
      "before:h-31"
    );
  });

  it("a picture with a name, and an SVG file with its type", async () => {
    const { unmount } = render(show({ uri: "/a.jpeg", fileName: "Crane.jpeg" }));
    expect(screen.getByRole("img", { name: "Crane.jpeg" }).getAttribute("src")).toBe("/a.jpeg");
    expect(requests).toHaveLength(0);
    unmount();
    render(show({ uri: "a.svg", fileData: "<svg/>" }));
    const src = screen.getByRole("img", { name: "Document" }).getAttribute("src");
    expect(urls.get(src ?? "")?.type).toBe("image/svg+xml");
  });

  it("a picture that was broken before React listened", async () => {
    const complete = jest
      .spyOn(HTMLImageElement.prototype, "complete", "get")
      .mockReturnValue(true);
    HTMLImageElement.prototype.decode = () => Promise.reject(new Error("bad"));
    render(show({ uri: "/a.png" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    complete.mockRestore();
    delete (HTMLImageElement.prototype as any).decode;
  });

  it("Word files here, and never at Microsoft unless the app asks", async () => {
    const { container, unmount } = render(show({ uri: "https://e.com/a.docx" }));
    await only(requests).answer({ body: "PK" });
    expect(await screen.findByText("a Word page")).toBeTruthy();
    expect(container.innerHTML).not.toContain("officeapps");
    unmount();

    render(
      show(
        { uri: "https://e.com/a.xlsx?a=1&b=2" },
        { renderers: [OfficeOnlineRenderer] }
      )
    );
    expect(screen.getByTitle("Document").getAttribute("src")).toBe(
      "https://view.officeapps.live.com/op/embed.aspx?src=https%3A%2F%2Fe.com%2Fa.xlsx%3Fa%3D1%26b%3D2"
    );
    expect(requests).toHaveLength(1);
  });

  it.each<[string, DocumentType]>([
    ["a data: address", { uri: "data:application/vnd.ms-excel;base64,U0VD" }],
    ["fileData", { uri: "https://e.com/a.xlsx", fileData: new Blob(["PK"]) }],
  ])("nothing of %s at Microsoft", (_name, document) => {
    const { container } = render(
      show(document, { renderers: [OfficeOnlineRenderer] })
    );
    expect(container.querySelector("iframe")).toBeNull();
    expect(screen.getByRole("alert")).toBeTruthy();
  });
});

describe("DocumentViewer's messages, names and links", () => {
  it("names a file that nobody shows by its type", async () => {
    render(show({ uri: "x", fileType: "xlsx", fileData: new Blob(["PK"]) }));
    await waitFor(() =>
      expect(download().getAttribute("href")).toMatch(/^blob:/)
    );
    expect(download().getAttribute("download")).toBe("Document.xlsx");
  });

  it.each([
    [{ uri: "/download.php" }, "Document"],
    [{ uri: "/download.ASPX?id=5" }, "Document"],
    [{ uri: "/a.xlsx" }, "Document.xlsx"],
    [{ uri: "/a.zip" }, "Document.zip"],
    [{ uri: "/download.php", fileType: "zip" }, "Document.zip"],
  ])("names the download of %j %s", async (document, name) => {
    render(show({ ...document, fileData: new Blob(["PK"]) }));
    await waitFor(() =>
      expect(download().getAttribute("href")).toMatch(/^blob:/)
    );
    expect(download().getAttribute("download")).toBe(name);
  });

  it("gives the thumbnails its own words", () => {
    render(show({ uri: "/a.pdf" }, { labels: { loading: "Bekleyin", loadError: "Olmadı" } }));
    fireEvent.click(screen.getByRole("button", { name: "Show thumbnails" }));
    expect(screen.getByText("Bekleyin / Olmadı")).toBeTruthy();
  });

  it("has a scroll box that shrinks with a viewer that has only a max-height", () => {
    render(show({ uri: "/a.pdf" }, { className: "max-h-96" }));
    // jsdom has no layout: a percentage height would grow with the document.
    const box = screen.getByRole("region");
    expect(box).toHaveClass("min-h-0", "flex-1", "overflow-auto");
    expect(box.parentElement).toHaveClass("flex", "flex-col", "max-h-96");
  });

  it("offers the file when it cannot be previewed, in the app's words", () => {
    render(
      show(
        { uri: "/a.xlsx", fileType: "xlsx" },
        { labels: { unsupported: "Önizleme yok", download: "Download" } }
      )
    );
    expect(screen.getByText("Önizleme yok")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(download().getAttribute("href")).toBe("/a.xlsx");
    expect(download().target).toBe("_blank");
    expect(download().rel).toBe("noopener noreferrer");
  });

  it("lets the app replace the message", async () => {
    const renderFallback = jest.fn(({ reason }) => <p>own {reason}</p>);
    const { rerender } = render(show({ uri: "/a", fileType: "zip" }, { renderFallback }));
    expect(screen.getByText("own unsupported")).toBeTruthy();
    expect(renderFallback).toHaveBeenLastCalledWith({
      document: expect.objectContaining({ uri: "/a", fileType: "zip" }),
      reason: "unsupported",
    });
    rerender(show({ uri: "/a.txt" }, { renderFallback }));
    await only(requests).fail();
    expect(screen.getByText("own error")).toBeTruthy();
  });

  it("links to the file the app passed, as a plain file, until it is gone", async () => {
    const { unmount } = render(
      show({ uri: "x", fileType: "svg", fileData: "<svg/>" })
    );
    await waitFor(() =>
      expect(download().getAttribute("href")).toMatch(/^blob:/)
    );
    expect(urls.get(download().getAttribute("href") ?? "")?.type).toBe(
      "application/octet-stream"
    );
    expect(download().getAttribute("download")).toBe("Document.svg");
    unmount();
    expect(urls.size).toBe(0);
  });

  it("has a scroll box the keyboard can reach, named after the file", () => {
    const { rerender } = render(show({ uri: "/a.pdf", fileName: "Terms.pdf" }));
    expect(screen.getByRole("region", { name: "Terms.pdf" }).tabIndex).toBe(0);
    rerender(show({ uri: "/a.pdf" }, { labels: { document: "Belge" } }));
    expect(screen.getByRole("region", { name: "Belge" })).toBeTruthy();
  });
});

it("the PDF renderer on its own shows its error itself", () => {
  mockPdfFails = true;
  expect(() =>
    render(<CustomPDFRenderer document={{ uri: "/a.pdf" }} />)
  ).not.toThrow();
  expect(screen.getByTestId("pdf")).toBeTruthy();
});

it("centres PDF pages without hiding the start of a page wider than the viewer", () => {
  render(show({ uri: "/a.pdf" }));
  const column = screen.getByText("break the page").parentElement!;
  // jsdom has no layout. Margins stop at the edge; `justify-center` does not.
  expect(column).toHaveClass("mx-auto");
  expect(column.parentElement).not.toHaveClass("justify-center");
});
