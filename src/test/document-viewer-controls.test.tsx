import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect } from "react";

const PAGE_TEXT = "f(x) = a.b and axb [1] * 2";

jest.mock("react-pdf", () => ({
  pdfjs: { version: "5.4.296", GlobalWorkerOptions: { workerSrc: "" } },
  Document: ({
    children,
    onLoadSuccess,
  }: {
    children?: React.ReactNode;
    onLoadSuccess?: (pdf: { numPages: number }) => void;
  }) => {
    useEffect(() => {
      onLoadSuccess?.({ numPages: 1 });
    }, [onLoadSuccess]);
    return <div data-testid="pdf-document">{children}</div>;
  },
  // Renders what the text layer would get from `customTextRenderer`, as plain text.
  Page: ({
    customTextRenderer,
  }: {
    customTextRenderer?: (item: {
      str: string;
      itemIndex: number;
      pageIndex: number;
      pageNumber: number;
    }) => string;
  }) => (
    <div data-testid="text-layer">
      {customTextRenderer
        ? customTextRenderer({
            str: PAGE_TEXT,
            itemIndex: 0,
            pageIndex: 0,
            pageNumber: 1,
          })
        : PAGE_TEXT}
    </div>
  ),
  Thumbnail: () => null,
}));

import {
  Controllers,
  DocumentViewerLabelsProvider,
  stepZoom,
} from "../custom/document-viewer/controllers";
import CustomPDFRenderer, {
  highlightSearchText,
} from "../custom/document-viewer/renderers/pdf";

const mainState = {
  currentDocument: { uri: "/a.pdf", fileType: "pdf" },
} as never;

describe("DocumentViewer toolbar names", () => {
  it("names every icon-only control with the English defaults", () => {
    render(<CustomPDFRenderer mainState={mainState} />);
    expect(screen.getByRole("button", { name: "Zoom in" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Zoom out" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Show thumbnails" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Search" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Download" })).toBeTruthy();
  });

  it("names the thumbnails button by what it will do", () => {
    render(<CustomPDFRenderer mainState={mainState} />);
    fireEvent.click(screen.getByRole("button", { name: "Show thumbnails" }));
    expect(screen.getByRole("button", { name: "Hide thumbnails" })).toBeTruthy();
  });

  it("takes the labels from DocumentViewer's provider", async () => {
    render(
      <DocumentViewerLabelsProvider
        value={{
          zoomIn: "Yakınlaştır",
          zoomOut: "Uzaklaştır",
          showThumbnails: "Küçük resimleri göster",
          download: "İndir",
          search: "Ara",
          searchPlaceholder: "Belgede ara",
        }}
      >
        <CustomPDFRenderer mainState={mainState} />
      </DocumentViewerLabelsProvider>
    );
    expect(screen.getByRole("button", { name: "Yakınlaştır" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Uzaklaştır" })).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Küçük resimleri göster" })
    ).toBeTruthy();
    expect(screen.getByRole("link", { name: "İndir" })).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: "Ara" }));
    const input = screen.getByRole("textbox", { name: "Ara" });
    expect(input.getAttribute("placeholder")).toBe("Belgede ara");
    expect(input.hasAttribute("id")).toBe(false);
  }, 30000);

  it("lets the labels prop override the provider", () => {
    render(
      <DocumentViewerLabelsProvider value={{ zoomIn: "From provider" }}>
        <Controllers
          documentUri="/a.pdf"
          zoom={1}
          setZoom={() => {}}
          labels={{ zoomIn: "From prop" }}
        />
      </DocumentViewerLabelsProvider>
    );
    expect(screen.getByRole("button", { name: "From prop" })).toBeTruthy();
  });
});

describe("DocumentViewer PDF search", () => {
  it.each([
    ["(", "f<mark>(</mark>x) = a.b and axb [1] * 2"],
    ["a.b", "f(x) = <mark>a.b</mark> and axb [1] * 2"],
    ["*", "f(x) = a.b and axb [1] <mark>*</mark> 2"],
    ["[1]", "f(x) = a.b and axb <mark>[1]</mark> * 2"],
    ["A.B", "f(x) = <mark>a.b</mark> and axb [1] * 2"],
  ])("matches %s literally", (search, expected) => {
    expect(highlightSearchText(PAGE_TEXT, search)).toBe(expected);
  });

  it("returns the text unchanged without a search", () => {
    expect(highlightSearchText(PAGE_TEXT, "")).toBe(PAGE_TEXT);
    expect(highlightSearchText(PAGE_TEXT)).toBe(PAGE_TEXT);
  });

  // react-pdf puts what `customTextRenderer` returns into the page as HTML, so the PDF's own text
  // must come back escaped: only our `<mark>` may be read as markup.
  const parseAsHtml = (html: string) => {
    const template = document.createElement("template");
    template.innerHTML = html;
    return template.content;
  };

  it.each([
    ['<img src=x onerror="alert(1)">', undefined],
    ['<img src=x onerror="alert(1)">', "img"],
    ["<b>bold</b> & <i>italic</i>", "bold"],
    ["a < b && c > d", "b"],
    ["it's \"quoted\"", "quoted"],
  ])("keeps the PDF text %j as text (search %j)", (text, search) => {
    const fragment = parseAsHtml(highlightSearchText(text, search));
    expect(fragment.textContent).toBe(text);
    const tags = Array.from(fragment.querySelectorAll("*"), (el) => el.tagName);
    expect(tags.every((tag) => tag === "MARK")).toBe(true);
    if (search) expect(tags).toContain("MARK");
  });

  it("marks a search for a character that has to be escaped", () => {
    expect(highlightSearchText("a<b & c", "<")).toBe(
      "a<mark>&lt;</mark>b &amp; c"
    );
  });

  it("typing ( into the search field highlights it instead of throwing", async () => {
    render(<CustomPDFRenderer mainState={mainState} />);
    await userEvent.click(screen.getByRole("button", { name: "Search" }));
    await userEvent.type(
      screen.getByRole("textbox", { name: "Search" }),
      "(x"
    );
    expect(screen.getByTestId("text-layer").textContent).toBe(
      "f<mark>(x</mark>) = a.b and axb [1] * 2"
    );
  }, 30000);
});

describe("DocumentViewer zoom", () => {
  it("steps by 0.1 without floating-point drift and stays within the limits", () => {
    expect(stepZoom(0.7, -0.1, 0.5, 3)).toBe(0.6);
    expect(stepZoom(0.5, -0.1, 0.5, 3)).toBe(0.5);
    expect(stepZoom(0.55, -0.1, 0.5, 3)).toBe(0.5);
    expect(stepZoom(3, 0.1, 0.5, 3)).toBe(3);
  });

  it("disables zoom out at the minimum and never sets zoom below it", () => {
    const setZoom = jest.fn();
    const { rerender } = render(
      <Controllers documentUri="/a.pdf" zoom={0.55} setZoom={setZoom} />
    );
    fireEvent.click(screen.getByRole("button", { name: "Zoom out" }));
    expect(setZoom).toHaveBeenLastCalledWith(0.5);

    rerender(<Controllers documentUri="/a.pdf" zoom={0.5} setZoom={setZoom} />);
    expect(
      (screen.getByRole("button", { name: "Zoom out" }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
  });

  it("disables zoom in at the given maximum", () => {
    const setZoom = jest.fn();
    render(
      <Controllers
        documentUri="/a.png"
        zoom={2}
        setZoom={setZoom}
        minZoom={0.5}
        maxZoom={2}
      />
    );
    const zoomIn = screen.getByRole("button", {
      name: "Zoom in",
    }) as HTMLButtonElement;
    expect(zoomIn.disabled).toBe(true);
    act(() => {
      fireEvent.click(zoomIn);
    });
    expect(setZoom).not.toHaveBeenCalled();
  });
});
