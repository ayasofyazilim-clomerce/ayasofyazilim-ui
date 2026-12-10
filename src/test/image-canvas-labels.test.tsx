import { act, render, screen } from "@testing-library/react";
import ImageCanvas from "@ayasofyazilim-clomerce/ui/custom/image-canvas";

// Capture the <img> the component loads so the test can fail it.
let created: HTMLImageElement[] = [];

beforeEach(() => {
  created = [];
  jest.spyOn(window, "Image").mockImplementation(() => {
    const img = document.createElement("img");
    created.push(img);
    return img;
  });
  // jsdom has no 2D canvas context.
  jest
    .spyOn(HTMLCanvasElement.prototype, "getContext")
    .mockImplementation(() => null);
});

afterEach(() => {
  jest.restoreAllMocks();
});

function failLoad() {
  const img = created.at(-1);
  if (!img) throw new Error("ImageCanvas did not create an image");
  act(() => {
    img.dispatchEvent(new Event("error"));
  });
}

describe("ImageCanvas labels", () => {
  it("names the canvas as an image, in English by default", () => {
    render(<ImageCanvas imageUrl="/missing.png" />);
    expect(screen.getByRole("img", { name: "Image" })).toBeInTheDocument();
  });

  it("announces a load error as text with theme tokens", () => {
    render(<ImageCanvas imageUrl="/missing.png" />);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    failLoad();
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Failed to load image");
    expect(alert).toHaveClass("text-destructive", "bg-destructive/10");
  });

  it("takes the canvas name and error message from the labels prop", () => {
    render(
      <ImageCanvas
        imageUrl="/missing.png"
        labels={{ image: "Belge görseli", loadError: "Görsel yüklenemedi" }}
      />,
    );
    expect(
      screen.getByRole("img", { name: "Belge görseli" }),
    ).toBeInTheDocument();
    failLoad();
    expect(screen.getByRole("alert")).toHaveTextContent("Görsel yüklenemedi");
  });

  it("clears the error when a new image url loads", () => {
    const { rerender } = render(<ImageCanvas imageUrl="/missing.png" />);
    failLoad();
    expect(screen.getByRole("alert")).toBeInTheDocument();
    rerender(<ImageCanvas imageUrl="/other.png" />);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
