import {
  frameOfElement,
  isRegionCaptureSupported,
  NotThisTabError,
  overlapsPrivateRegion,
  pictureFile,
  placeCropTarget,
  visiblePart,
} from "@ayasofyazilim-clomerce/ui/lib/region-capture";

const encodeImageMock = jest.fn();
const frameFromStreamMock = jest.fn();
const releaseCanvasMock = jest.fn();

jest.mock("@ayasofyazilim-clomerce/ui/lib/encode-image", () => ({
  ...jest.requireActual("@ayasofyazilim-clomerce/ui/lib/encode-image"),
  encodeImage: (...args: unknown[]) => encodeImageMock(...args),
}));
jest.mock("@ayasofyazilim-clomerce/ui/lib/load-image", () => ({
  ...jest.requireActual("@ayasofyazilim-clomerce/ui/lib/load-image"),
  releaseCanvas: (...args: unknown[]) => releaseCanvasMock(...args),
}));
jest.mock("@ayasofyazilim-clomerce/ui/lib/screen-capture", () => ({
  ...jest.requireActual("@ayasofyazilim-clomerce/ui/lib/screen-capture"),
  frameFromStream: (...args: unknown[]) => frameFromStreamMock(...args),
}));

const g = globalThis as Record<string, unknown>;

function setBrowser(on: boolean) {
  if (on) {
    g.CropTarget = { fromElement: jest.fn(async (element: Element) => ({ element })) };
    g.BrowserCaptureMediaStreamTrack = { prototype: { cropTo: () => undefined } };
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: { getDisplayMedia: jest.fn() },
    });
  } else {
    delete g.CropTarget;
    delete g.BrowserCaptureMediaStreamTrack;
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: undefined,
    });
  }
}

function streamWith(track: Record<string, unknown> | null) {
  const stop = jest.fn();
  const full = track ? { ...track, stop } : null;
  const stream = {
    getVideoTracks: () => (full ? [full] : []),
    getTracks: () => (full ? [full] : []),
  } as unknown as MediaStream;
  return { stream, stop };
}

afterEach(() => {
  setBrowser(false);
  document.body.innerHTML = "";
  jest.clearAllMocks();
});

describe("isRegionCaptureSupported", () => {
  it("is false without screen capture, without CropTarget, and without a track that can be cropped", () => {
    expect(isRegionCaptureSupported()).toBe(false);
    setBrowser(true);
    expect(isRegionCaptureSupported()).toBe(true);
    delete g.CropTarget;
    expect(isRegionCaptureSupported()).toBe(false);
    g.CropTarget = { fromElement: jest.fn() };
    g.BrowserCaptureMediaStreamTrack = { prototype: {} };
    expect(isRegionCaptureSupported()).toBe(false);
    delete g.BrowserCaptureMediaStreamTrack;
    expect(isRegionCaptureSupported()).toBe(false);
  });
});

describe("visiblePart", () => {
  const view = { w: 1000, h: 800 };

  it("keeps a box that is inside the window as it is", () => {
    expect(visiblePart({ x: 10, y: 20, w: 300, h: 200 }, view)).toEqual({
      x: 10,
      y: 20,
      w: 300,
      h: 200,
    });
  });

  it("cuts what is outside the window, on every side", () => {
    expect(visiblePart({ x: -50, y: -20, w: 200, h: 100 }, view)).toEqual({
      x: 0,
      y: 0,
      w: 150,
      h: 80,
    });
    expect(visiblePart({ x: 900, y: 700, w: 300, h: 300 }, view)).toEqual({
      x: 900,
      y: 700,
      w: 100,
      h: 100,
    });
  });

  it("cuts to the scrolling region around it", () => {
    expect(
      visiblePart({ x: 100, y: 100, w: 400, h: 400 }, view, { x: 0, y: 0, w: 300, h: 250 })
    ).toEqual({ x: 100, y: 100, w: 200, h: 150 });
  });

  it("is null when nothing is visible, or less than a pixel", () => {
    expect(visiblePart({ x: 0, y: 900, w: 100, h: 100 }, view)).toBeNull();
    expect(visiblePart({ x: 1000, y: 0, w: 100, h: 100 }, view)).toBeNull();
    expect(visiblePart({ x: 0, y: 0, w: 100, h: 100 }, view, { x: 500, y: 500, w: 10, h: 10 })).toBeNull();
    expect(visiblePart({ x: 999.5, y: 0, w: 100, h: 100 }, view)).toBeNull();
  });
});

describe("overlapsPrivateRegion", () => {
  function region(rect: { left: number; top: number; right: number; bottom: number }) {
    const element = document.createElement("section");
    element.setAttribute("data-feedback-private", "");
    element.getBoundingClientRect = () =>
      ({
        ...rect,
        x: rect.left,
        y: rect.top,
        width: rect.right - rect.left,
        height: rect.bottom - rect.top,
      }) as DOMRect;
    document.body.appendChild(element);
  }

  it("is true when the box touches a private region, even a corner of it", () => {
    region({ left: 100, top: 100, right: 200, bottom: 200 });
    expect(overlapsPrivateRegion({ x: 150, y: 150, w: 300, h: 300 })).toBe(true);
    expect(overlapsPrivateRegion({ x: 0, y: 0, w: 120, h: 120 })).toBe(true);
    expect(overlapsPrivateRegion({ x: 120, y: 120, w: 10, h: 10 })).toBe(true);
  });

  it("is false for a box beside it, edge to edge, or when there is no private region", () => {
    expect(overlapsPrivateRegion({ x: 0, y: 0, w: 500, h: 500 })).toBe(false);
    region({ left: 100, top: 100, right: 200, bottom: 200 });
    expect(overlapsPrivateRegion({ x: 200, y: 100, w: 50, h: 50 })).toBe(false);
    expect(overlapsPrivateRegion({ x: 0, y: 0, w: 100, h: 100 })).toBe(false);
    expect(overlapsPrivateRegion({ x: 300, y: 300, w: 50, h: 50 })).toBe(false);
  });
});

describe("placeCropTarget", () => {
  it("puts a transparent block over the box inside the scroller, absolute and not fixed", () => {
    const scroller = document.createElement("div");
    document.body.appendChild(scroller);
    const holder = placeCropTarget({ x: 40, y: 60, w: 200.4, h: 100.6 }, scroller);
    expect(holder.element.parentElement).toBe(scroller);
    expect(holder.element.style.position).toBe("absolute");
    expect(holder.element.style.width).toBe("200px");
    expect(holder.element.style.height).toBe("101px");
    expect(holder.element.style.pointerEvents).toBe("none");
    expect(holder.element.getAttribute("aria-hidden")).toBe("true");
    holder.remove();
    expect(scroller.children).toHaveLength(0);
    expect(() => holder.remove()).not.toThrow();
  });

  it("corrects its place by where it landed, whichever ancestor is its containing block", () => {
    const scroller = document.createElement("div");
    document.body.appendChild(scroller);
    const original = HTMLElement.prototype.getBoundingClientRect;
    // The containing block is 25 px to the right of, and 10 px above, the window's origin.
    HTMLElement.prototype.getBoundingClientRect = function () {
      const left = 25 + (parseFloat(this.style.left) || 0);
      const top = -10 + (parseFloat(this.style.top) || 0);
      return { left, top, right: left, bottom: top, width: 0, height: 0, x: left, y: top } as DOMRect;
    };
    try {
      const holder = placeCropTarget({ x: 100, y: 50, w: 10, h: 10 }, scroller);
      // Dropped at (0, 0) it lands at (25, -10); to reach (100, 50) it moves by the difference.
      expect(holder.element.style.left).toBe("75px");
      expect(holder.element.style.top).toBe("60px");
    } finally {
      HTMLElement.prototype.getBoundingClientRect = original;
    }
  });

  it("goes to the body for the window, and for an element that cannot hold a drawn child", () => {
    expect(placeCropTarget({ x: 0, y: 0, w: 10, h: 10 }, null).element.parentElement).toBe(
      document.body
    );
    expect(
      placeCropTarget({ x: 0, y: 0, w: 10, h: 10 }, document.documentElement).element
        .parentElement
    ).toBe(document.body);
    const area = document.createElement("textarea");
    document.body.appendChild(area);
    const holder = placeCropTarget({ x: 0, y: 0, w: 10, h: 10 }, area);
    expect(holder.element.parentElement).toBe(document.body);
    expect(area.children).toHaveLength(0);
  });
});

describe("frameOfElement", () => {
  const target = document.createElement("div");

  it("crops the track to the element, then takes the frame", async () => {
    setBrowser(true);
    const cropTo = jest.fn(async () => undefined);
    const { stream } = streamWith({ cropTo });
    const canvas = document.createElement("canvas");
    frameFromStreamMock.mockResolvedValue(canvas);
    const frame = await frameOfElement(stream, target, { settleMs: 0 });
    expect(frame).toBe(canvas);
    expect((g.CropTarget as { fromElement: jest.Mock }).fromElement).toHaveBeenCalledWith(target);
    expect(cropTo).toHaveBeenCalledWith({ element: target });
    expect(frameFromStreamMock).toHaveBeenCalledWith(stream, { settleMs: 0 });
    // The crop comes before the frame.
    expect(cropTo.mock.invocationCallOrder[0]).toBeLessThan(
      frameFromStreamMock.mock.invocationCallOrder[0] as number
    );
  });

  it("says it is not this tab, and stops the share, when the track cannot be cropped", async () => {
    setBrowser(true);
    const { stream, stop } = streamWith({});
    await expect(frameOfElement(stream, target)).rejects.toBeInstanceOf(NotThisTabError);
    expect(stop).toHaveBeenCalledTimes(1);
    expect(frameFromStreamMock).not.toHaveBeenCalled();
  });

  it("says the same when there is no track, or the browser has no CropTarget", async () => {
    setBrowser(true);
    const none = streamWith(null);
    await expect(frameOfElement(none.stream, target)).rejects.toBeInstanceOf(NotThisTabError);
    delete g.CropTarget;
    const { stream, stop } = streamWith({ cropTo: jest.fn() });
    await expect(frameOfElement(stream, target)).rejects.toBeInstanceOf(NotThisTabError);
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it("says it is not this tab when cropping is refused, for example for another tab", async () => {
    setBrowser(true);
    const cropTo = jest.fn(async () => {
      throw new DOMException("not this tab", "AbortError");
    });
    const { stream, stop } = streamWith({ cropTo });
    await expect(frameOfElement(stream, target)).rejects.toBeInstanceOf(NotThisTabError);
    expect(stop).toHaveBeenCalledTimes(1);
    expect(frameFromStreamMock).not.toHaveBeenCalled();
  });

  it("says it is not this tab when the element cannot be a crop target", async () => {
    setBrowser(true);
    (g.CropTarget as { fromElement: jest.Mock }).fromElement.mockRejectedValue(
      new Error("nope")
    );
    const { stream, stop } = streamWith({ cropTo: jest.fn() });
    await expect(frameOfElement(stream, target)).rejects.toBeInstanceOf(NotThisTabError);
    expect(stop).toHaveBeenCalledTimes(1);
  });
});

describe("pictureFile", () => {
  it("makes a named file under the app's limits and frees the canvas", async () => {
    encodeImageMock.mockResolvedValue(new Blob(["x"], { type: "image/png" }));
    const canvas = document.createElement("canvas");
    const file = await pictureFile(canvas, {
      types: ["image/png"],
      maxBytes: 1234,
      fileNamePrefix: "area",
      now: new Date(2026, 11, 21, 9, 5, 3),
    });
    expect(file.name).toBe("area-20261221-090503.png");
    expect(file.type).toBe("image/png");
    expect(encodeImageMock).toHaveBeenCalledWith(canvas, {
      type: "image/png",
      types: ["image/png"],
      maxBytes: 1234,
    });
    expect(releaseCanvasMock).toHaveBeenCalledWith(canvas);
  });

  it("frees the canvas and passes the error on when the picture does not fit", async () => {
    encodeImageMock.mockRejectedValue(new Error("too big"));
    const canvas = document.createElement("canvas");
    await expect(pictureFile(canvas)).rejects.toThrow("too big");
    expect(releaseCanvasMock).toHaveBeenCalledWith(canvas);
  });
});
