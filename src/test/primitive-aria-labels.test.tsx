import React from "react";
import { render, screen } from "@testing-library/react";
import {
  Pagination,
  PaginationNext,
  PaginationPrevious,
} from "../components/pagination";
import { Breadcrumb } from "../components/breadcrumb";
import { Spinner } from "../components/spinner";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "../components/resizable";
import {
  DEFAULT_PLACE_AUTOCOMPLETE_TRANSLATIONS,
  PlaceAutocomplete,
} from "../components/place-autocomplete";

// react-resizable-panels ships ESM only, which Jest does not load. The stand-in
// renders the handle the way the library does: the passed props first, then a
// focusable separator role.
jest.mock("react-resizable-panels", () => ({
  __esModule: true,
  PanelGroup: ({ children }: { children?: React.ReactNode }) => (
    <div>{children}</div>
  ),
  Panel: ({ children }: { children?: React.ReactNode }) => (
    <div>{children}</div>
  ),
  PanelResizeHandle: ({
    children,
    ...rest
  }: React.HTMLAttributes<HTMLDivElement>) => (
    <div {...rest} role="separator" tabIndex={0}>
      {children}
    </div>
  ),
}));

beforeAll(() => {
  Element.prototype.scrollIntoView = () => {};
});

function ResizableCase(props: { label?: string; "aria-label"?: string }) {
  return (
    <ResizablePanelGroup direction="horizontal">
      <ResizablePanel>a</ResizablePanel>
      <ResizableHandle {...props} />
      <ResizablePanel>b</ResizablePanel>
    </ResizablePanelGroup>
  );
}

describe("primitive aria labels: defaults keep today's English", () => {
  it("Pagination", () => {
    render(
      <Pagination>
        <PaginationPrevious href="#" />
        <PaginationNext href="#" />
      </Pagination>
    );
    expect(
      screen.getByRole("navigation", { name: "pagination" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Go to previous page" })
    ).toHaveTextContent("Previous");
    expect(
      screen.getByRole("link", { name: "Go to next page" })
    ).toHaveTextContent("Next");
  });
  it("Breadcrumb", () => {
    render(<Breadcrumb />);
    expect(
      screen.getByRole("navigation", { name: "breadcrumb" })
    ).toBeInTheDocument();
  });
  it("Spinner", () => {
    render(<Spinner />);
    expect(screen.getByRole("status", { name: "Loading" })).toBeInTheDocument();
  });
  it("ResizableHandle is named", () => {
    render(<ResizableCase />);
    expect(
      screen.getByRole("separator", { name: "Resize" })
    ).toBeInTheDocument();
  });
  it("PlaceAutocomplete input is named", () => {
    render(<PlaceAutocomplete />);
    expect(
      screen.getByRole("textbox", { name: "Search for a place" })
    ).toHaveAttribute("placeholder", "Search for a place...");
  });
});

describe("primitive aria labels: each label prop replaces its default", () => {
  it("PaginationPrevious and PaginationNext label also names the link", () => {
    render(
      <Pagination label="Sayfalama">
        <PaginationPrevious href="#" label="Önceki" />
        <PaginationNext href="#" label="Sonraki" />
      </Pagination>
    );
    expect(
      screen.getByRole("navigation", { name: "Sayfalama" })
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Önceki" })).toHaveTextContent(
      "Önceki"
    );
    expect(screen.getByRole("link", { name: "Sonraki" })).toHaveTextContent(
      "Sonraki"
    );
    expect(screen.queryByLabelText("Go to previous page")).toBeNull();
    expect(screen.queryByLabelText("Go to next page")).toBeNull();
  });
  it("a passed aria-label still wins over label", () => {
    render(
      <>
        <PaginationPrevious href="#" label="Önceki" aria-label="Önceki sayfa" />
        <ResizableCase label="Boyutlandır" aria-label="Panelleri boyutlandır" />
      </>
    );
    expect(
      screen.getByRole("link", { name: "Önceki sayfa" })
    ).toHaveTextContent("Önceki");
    expect(
      screen.getByRole("separator", { name: "Panelleri boyutlandır" })
    ).toBeInTheDocument();
  });
  it("Breadcrumb label", () => {
    render(<Breadcrumb label="Konum" />);
    expect(screen.getByRole("navigation", { name: "Konum" })).toBeInTheDocument();
  });
  it("Spinner label", () => {
    render(<Spinner label="Yükleniyor" />);
    expect(
      screen.getByRole("status", { name: "Yükleniyor" })
    ).toBeInTheDocument();
  });
  it("ResizableHandle label", () => {
    render(<ResizableCase label="Boyutlandır" />);
    expect(
      screen.getByRole("separator", { name: "Boyutlandır" })
    ).toBeInTheDocument();
  });
  it("PlaceAutocomplete inputLabel translation", () => {
    render(
      <PlaceAutocomplete
        translations={{
          ...DEFAULT_PLACE_AUTOCOMPLETE_TRANSLATIONS,
          "PlaceAutocomplete.placeholder": "Yer ara...",
          "PlaceAutocomplete.inputLabel": "Yer arama",
        }}
      />
    );
    expect(
      screen.getByRole("textbox", { name: "Yer arama" })
    ).toBeInTheDocument();
  });
  it("PlaceAutocomplete without inputLabel is named by its translated placeholder", () => {
    render(
      <PlaceAutocomplete
        translations={{
          "PlaceAutocomplete.placeholder": "Yer ara...",
          "PlaceAutocomplete.searchFailed{0}": "Arama başarısız: {0}",
          "PlaceAutocomplete.noResults{0}": "Sonuç yok: {0}",
          "PlaceAutocomplete.unknownPlace": "Bilinmeyen yer",
        }}
      />
    );
    expect(
      screen.getByRole("textbox", { name: "Yer ara..." })
    ).toBeInTheDocument();
  });
});

describe("primitive aria labels: label is not forwarded to the DOM", () => {
  it("renders no label attributes", () => {
    const { container } = render(
      <>
        <Pagination label="L" />
        <Breadcrumb label="L" />
        <Spinner label="L" />
        <ResizableCase label="L" />
      </>
    );
    expect(container.querySelector("[label]")).toBeNull();
  });
});
