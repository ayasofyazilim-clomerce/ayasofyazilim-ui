import { fireEvent, render, screen } from "@testing-library/react";
import { CornerAdjustment } from "@ayasofyazilim-clomerce/ui/custom/document-scanner/corner-adjustment";
import type { DocumentCorners } from "@ayasofyazilim-clomerce/ui/custom/document-scanner/types";

const corners: DocumentCorners = {
  topLeftCorner: { x: 10, y: 10 },
  topRightCorner: { x: 90, y: 10 },
  bottomRightCorner: { x: 90, y: 90 },
  bottomLeftCorner: { x: 10, y: 90 },
};

function renderCornerAdjustment(
  props: Partial<Parameters<typeof CornerAdjustment>[0]> = {},
) {
  return render(
    <CornerAdjustment
      capturedImage="data:image/png;base64,AAAA"
      detectedCorners={corners}
      videoDimensions={{ width: 100, height: 100 }}
      onCornersChange={jest.fn()}
      onCrop={jest.fn()}
      onRetry={jest.fn()}
      showMagnifier={false}
      {...props}
    />,
  );
}

describe("document scanner corner adjustment labels", () => {
  it("names the corner handles and images in English by default", () => {
    renderCornerAdjustment();
    expect(
      screen.getByRole("button", { name: "Drag the top-left corner" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Drag the top-right corner" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Drag the bottom-right corner" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Drag the bottom-left corner" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Original" })).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: "Document preview" }),
    ).toBeInTheDocument();
  });

  it("takes the names and alt texts from the labels prop", () => {
    renderCornerAdjustment({
      labels: {
        dragTopLeftCorner: "Sol üst köşeyi sürükle",
        originalImage: "Orijinal",
        documentPreview: "Belge önizlemesi",
      },
    });
    expect(
      screen.getByRole("button", { name: "Sol üst köşeyi sürükle" }),
    ).toBeInTheDocument();
    // Keys left out keep their English default.
    expect(
      screen.getByRole("button", { name: "Drag the top-right corner" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Orijinal" })).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: "Belge önizlemesi" }),
    ).toBeInTheDocument();
  });

  it("uses theme tokens, not palette colours, for the dragged handle and backdrop", () => {
    const { container } = renderCornerAdjustment();
    expect(container.innerHTML).not.toMatch(/bg-(red|blue)-\d+/);
    const handle = screen.getByRole("button", {
      name: "Drag the top-left corner",
    });
    fireEvent.pointerDown(handle);
    expect(handle).toHaveClass("bg-primary/80");
    expect(container.innerHTML).not.toMatch(/bg-(red|blue)-\d+/);
  });
});
