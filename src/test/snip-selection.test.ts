import {
  clampPoint,
  cropFrame,
  fitFrame,
  frameToView,
  isSelection,
  moveRect,
  nudgeSelection,
  resizeRect,
  startingSelection,
  viewToFrame,
  wholeRect,
} from "@ayasofyazilim-clomerce/ui/lib/snip-selection";

const BOUNDS = { width: 1000, height: 500 };
const RECT = { x: 100, y: 100, width: 200, height: 100 };

describe("fitFrame", () => {
  it("fits a wide picture to the width and centres it", () => {
    const box = fitFrame({ width: 2000, height: 1000 }, { width: 1000, height: 800 });
    expect(box.scale).toBe(0.5);
    expect([box.x, box.y, box.width, box.height]).toEqual([0, 150, 1000, 500]);
  });

  it("fits a tall picture to the height and centres it", () => {
    const box = fitFrame({ width: 1000, height: 2000 }, { width: 1000, height: 500 });
    expect(box.scale).toBe(0.25);
    expect([box.x, box.y, box.width, box.height]).toEqual([375, 0, 250, 500]);
  });

  it("makes a small picture bigger, to fill the view", () => {
    expect(fitFrame({ width: 100, height: 100 }, { width: 400, height: 400 }).scale).toBe(4);
  });
});

describe("view and picture coordinates", () => {
  const box = fitFrame({ width: 2000, height: 1000 }, { width: 1000, height: 800 });

  it("maps a point on screen to a point on the picture and back", () => {
    expect(viewToFrame({ x: 500, y: 400 }, box)).toEqual({ x: 1000, y: 500 });
    expect(
      frameToView({ x: 1000, y: 500, width: 200, height: 100 }, box)
    ).toEqual({ x: 500, y: 400, width: 100, height: 50 });
  });

  it("can leave the picture, and clampPoint brings it back", () => {
    const outside = viewToFrame({ x: -50, y: 0 }, box);
    expect(outside.x).toBeLessThan(0);
    expect(clampPoint(outside, { width: 2000, height: 1000 })).toEqual({ x: 0, y: 0 });
    expect(clampPoint({ x: 9999, y: 9999 }, BOUNDS)).toEqual({ x: 1000, y: 500 });
  });
});

describe("resizeRect", () => {
  it("moves the edge a side handle holds", () => {
    expect(resizeRect(RECT, "e", { x: 400, y: 0 }, BOUNDS, 10)).toEqual({ x: 100, y: 100, width: 300, height: 100 });
    expect(resizeRect(RECT, "w", { x: 50, y: 0 }, BOUNDS, 10)).toEqual({ x: 50, y: 100, width: 250, height: 100 });
    expect(resizeRect(RECT, "n", { x: 0, y: 60 }, BOUNDS, 10)).toEqual({ x: 100, y: 60, width: 200, height: 140 });
    expect(resizeRect(RECT, "s", { x: 0, y: 300 }, BOUNDS, 10)).toEqual({ x: 100, y: 100, width: 200, height: 200 });
  });

  it("moves two edges for a corner handle", () => {
    expect(resizeRect(RECT, "nw", { x: 20, y: 30 }, BOUNDS, 10)).toEqual({ x: 20, y: 30, width: 280, height: 170 });
    expect(resizeRect(RECT, "se", { x: 500, y: 400 }, BOUNDS, 10)).toEqual({ x: 100, y: 100, width: 400, height: 300 });
    expect(resizeRect(RECT, "ne", { x: 500, y: 50 }, BOUNDS, 10)).toEqual({ x: 100, y: 50, width: 400, height: 150 });
    expect(resizeRect(RECT, "sw", { x: 60, y: 400 }, BOUNDS, 10)).toEqual({ x: 60, y: 100, width: 240, height: 300 });
  });

  it("never goes smaller than the minimum, or flips over the other edge", () => {
    const smaller = resizeRect(RECT, "e", { x: 90, y: 0 }, BOUNDS, 10);
    expect(smaller.width).toBe(10);
    expect(smaller.x).toBe(100);
    const higher = resizeRect(RECT, "s", { x: 0, y: 50 }, BOUNDS, 10);
    expect(higher.height).toBe(10);
  });

  it("never leaves the picture", () => {
    expect(resizeRect(RECT, "se", { x: 5000, y: 5000 }, BOUNDS, 10)).toEqual({ x: 100, y: 100, width: 900, height: 400 });
    expect(resizeRect(RECT, "nw", { x: -5, y: -5 }, BOUNDS, 10)).toEqual({ x: 0, y: 0, width: 300, height: 200 });
  });
});

describe("moveRect", () => {
  it("moves, and stops at each edge", () => {
    expect(moveRect(RECT, 10, -20, BOUNDS)).toEqual({ x: 110, y: 80, width: 200, height: 100 });
    expect(moveRect(RECT, -500, -500, BOUNDS)).toMatchObject({ x: 0, y: 0 });
    expect(moveRect(RECT, 5000, 5000, BOUNDS)).toMatchObject({ x: 800, y: 400 });
  });
});

describe("nudgeSelection", () => {
  it("moves with an arrow key and resizes from the corner with Shift", () => {
    expect(nudgeSelection(RECT, "ArrowRight", false, 10, BOUNDS, 10)).toMatchObject({ x: 110, width: 200 });
    expect(nudgeSelection(RECT, "ArrowRight", true, 10, BOUNDS, 10)).toMatchObject({ x: 100, width: 210 });
    expect(nudgeSelection(RECT, "ArrowUp", true, 10, BOUNDS, 10)).toMatchObject({ y: 100, height: 90 });
  });

  it("leaves the selection for another key", () => {
    expect(nudgeSelection(RECT, "a", false, 10, BOUNDS, 10)).toBe(RECT);
  });
});

describe("selections", () => {
  it("starts with the middle half, and 'whole' is everything", () => {
    expect(startingSelection(BOUNDS)).toEqual({ x: 250, y: 125, width: 500, height: 250 });
    expect(wholeRect(BOUNDS)).toEqual({ x: 0, y: 0, width: 1000, height: 500 });
  });

  it("tells a selection from a click", () => {
    expect(isSelection({ x: 0, y: 0, width: 20, height: 20 }, 10)).toBe(true);
    expect(isSelection({ x: 0, y: 0, width: 20, height: 5 }, 10)).toBe(false);
  });
});

describe("cropFrame", () => {
  it("copies the rectangle at the frame's own resolution", () => {
    const drawImage = jest.fn();
    jest
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockReturnValue({ drawImage } as unknown as CanvasRenderingContext2D);
    const frame = document.createElement("canvas");
    frame.width = 1000;
    frame.height = 500;
    const out = cropFrame(frame, { x: 10.4, y: 20.6, width: 300.2, height: 100.1 });
    // The edges are rounded, not the corner and the size: 10.4 to 310.6 is 10 to 311, and 20.6 to 120.7 is 21 to 121.
    expect([out.width, out.height]).toEqual([301, 100]);
    expect(drawImage).toHaveBeenCalledWith(frame, 10, 21, 301, 100, 0, 0, 301, 100);
  });

  it("keeps the crop inside the frame", () => {
    jest
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockReturnValue({ drawImage: jest.fn() } as unknown as CanvasRenderingContext2D);
    const frame = document.createElement("canvas");
    frame.width = 100;
    frame.height = 100;
    const out = cropFrame(frame, { x: 90, y: 90, width: 500, height: 500 });
    expect([out.width, out.height]).toEqual([10, 10]);
  });
});
