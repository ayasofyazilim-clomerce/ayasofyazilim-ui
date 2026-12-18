import {
  fitWithin,
  loadImage,
} from "@ayasofyazilim-clomerce/ui/lib/load-image";

describe("fitWithin", () => {
  it("leaves a size that fits", () => {
    expect(fitWithin({ width: 800, height: 600 }, 4096)).toEqual({ width: 800, height: 600 });
  });

  it("shrinks the long side to the limit and keeps the shape", () => {
    expect(fitWithin({ width: 8000, height: 4000 }, 4000)).toEqual({ width: 4000, height: 2000 });
    expect(fitWithin({ width: 3000, height: 9000 }, 4500)).toEqual({ width: 1500, height: 4500 });
  });

  it("never makes a side zero", () => {
    expect(fitWithin({ width: 10000, height: 1 }, 100)).toEqual({ width: 100, height: 1 });
  });
});

describe("loadImage", () => {
  const original = globalThis.createImageBitmap;
  afterEach(() => {
    globalThis.createImageBitmap = original;
  });

  function bitmap(width: number, height: number) {
    return { width, height, close: jest.fn() } as unknown as ImageBitmap;
  }

  it("opens a picture upright with createImageBitmap", async () => {
    const made = bitmap(1200, 800);
    globalThis.createImageBitmap = jest.fn().mockResolvedValue(made);
    const loaded = await loadImage(new Blob(["x"], { type: "image/png" }), 4096);
    expect(loaded.image).toBe(made);
    expect([loaded.width, loaded.height]).toEqual([1200, 800]);
    expect(globalThis.createImageBitmap).toHaveBeenCalledWith(expect.any(Blob), {
      imageOrientation: "from-image",
    });
    loaded.close();
    expect(made.close).toHaveBeenCalled();
  });

  it("asks for a smaller picture when it is over the working size, and frees the big one", async () => {
    const big = bitmap(8000, 4000);
    const small = bitmap(4000, 2000);
    globalThis.createImageBitmap = jest
      .fn()
      .mockResolvedValueOnce(big)
      .mockResolvedValueOnce(small);
    const loaded = await loadImage(new Blob(["x"]), 4000);
    expect([loaded.width, loaded.height]).toEqual([4000, 2000]);
    expect(big.close).toHaveBeenCalled();
    expect(globalThis.createImageBitmap).toHaveBeenLastCalledWith(expect.any(Blob), {
      imageOrientation: "from-image",
      resizeWidth: 4000,
      resizeHeight: 2000,
      resizeQuality: "high",
    });
  });

  it("rejects a file that is not an image, when there is no other way to open it", async () => {
    globalThis.createImageBitmap = jest.fn().mockRejectedValue(new Error("not an image"));
    const decode = jest.fn().mockRejectedValue(new Error("not an image"));
    const OriginalImage = globalThis.Image;
    globalThis.Image = class {
      src = "";
      decode = decode;
    } as unknown as typeof Image;
    URL.createObjectURL = jest.fn(() => "blob:x");
    URL.revokeObjectURL = jest.fn();
    try {
      await expect(loadImage(new Blob(["nope"]))).rejects.toThrow("not an image");
      expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:x");
    } finally {
      globalThis.Image = OriginalImage;
    }
  });
});
