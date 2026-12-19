import {
  blobToFile,
  canvasToBlob,
  editedFileName,
  encodeImage,
  extensionFor,
  ImageTooLargeError,
  snipFileName,
} from "@ayasofyazilim-clomerce/ui/lib/encode-image";

interface Attempt {
  width: number;
  type: string;
  quality?: number;
}

/**
 * A canvas that answers `toBlob` with a blob whose size the test decides. `webp` false makes it answer a PNG for a WebP
 * request, as Safari does.
 */
function fakeCanvas(
  width: number,
  height: number,
  options: {
    attempts: Attempt[];
    size: (attempt: Attempt) => number;
    webp?: boolean;
    nullFor?: string;
  }
): HTMLCanvasElement {
  const canvas = {
    width,
    height,
    getContext: () => ({ drawImage: jest.fn(), imageSmoothingQuality: "" }),
    toBlob: (
      callback: (blob: Blob | null) => void,
      type: string,
      quality?: number
    ) => {
      const attempt = { width: canvas.width, type, quality };
      options.attempts.push(attempt);
      if (options.nullFor === type) return callback(null);
      const made = type === "image/webp" && options.webp === false ? "image/png" : type;
      callback(new Blob([new Uint8Array(options.size(attempt))], { type: made }));
    },
  };
  return canvas as unknown as HTMLCanvasElement;
}

function setup(
  size: (attempt: Attempt) => number,
  extra: { webp?: boolean; nullFor?: string } = {}
) {
  const attempts: Attempt[] = [];
  const make = (w: number, h: number) =>
    fakeCanvas(w, h, { attempts, size, ...extra });
  return { attempts, canvas: make(1000, 500), createCanvas: make };
}

describe("encodeImage", () => {
  it("returns the PNG when it fits, with one attempt", async () => {
    const { attempts, canvas, createCanvas } = setup(() => 100);
    const blob = await encodeImage(canvas, { maxBytes: 1000, createCanvas });
    expect(blob.type).toBe("image/png");
    expect(attempts).toEqual([{ width: 1000, type: "image/png", quality: undefined }]);
  });

  it("tries WebP at a lower quality when the PNG is too big", async () => {
    const { attempts, canvas, createCanvas } = setup((a) =>
      a.type === "image/png" ? 5000 : 400
    );
    const blob = await encodeImage(canvas, { maxBytes: 1000, createCanvas });
    expect(blob.type).toBe("image/webp");
    expect(attempts.map((a) => [a.type, a.quality])).toEqual([
      ["image/png", undefined],
      ["image/webp", 0.85],
    ]);
  });

  it("falls to JPEG where the browser cannot make WebP, and does not ask for WebP again", async () => {
    const { attempts, canvas, createCanvas } = setup(
      (a) => (a.type === "image/png" ? 5000 : a.quality! >= 0.8 ? 1500 : 500),
      { webp: false }
    );
    const blob = await encodeImage(canvas, { maxBytes: 1000, createCanvas });
    expect(blob.type).toBe("image/jpeg");
    expect(attempts.filter((a) => a.type === "image/webp")).toHaveLength(1);
    expect(attempts.map((a) => [a.type, a.quality])).toEqual([
      ["image/png", undefined],
      ["image/webp", 0.85],
      ["image/jpeg", 0.85],
      ["image/jpeg", 0.7],
    ]);
  });

  it("makes the picture smaller when quality alone is not enough", async () => {
    // Size is proportional to the width: only a picture of at most 500 pixels fits.
    const { attempts, canvas, createCanvas } = setup((a) => a.width * 3);
    const blob = await encodeImage(canvas, {
      maxBytes: 1500,
      createCanvas,
    });
    expect(blob.size).toBeLessThanOrEqual(1500);
    const widths = attempts.map((a) => a.width);
    expect(Math.min(...widths)).toBeLessThanOrEqual(500);
    expect(widths.filter((w) => w < 1000).length).toBeGreaterThan(0);
  });

  it("only makes the picture smaller when PNG is the only type allowed", async () => {
    const { attempts, canvas, createCanvas } = setup((a) => a.width * 4);
    const blob = await encodeImage(canvas, {
      types: ["image/png"],
      maxBytes: 2500,
      createCanvas,
    });
    expect(blob.type).toBe("image/png");
    expect(attempts.every((a) => a.type === "image/png")).toBe(true);
    expect(attempts.map((a) => a.width)).toEqual([1000, 750, 500]);
  });

  it("never makes a type that is not allowed", async () => {
    const { attempts, canvas, createCanvas } = setup(() => 5000);
    await expect(
      encodeImage(canvas, {
        types: ["image/png", "image/jpeg"],
        maxBytes: 1000,
        createCanvas,
      })
    ).rejects.toBeInstanceOf(ImageTooLargeError);
    expect(attempts.some((a) => a.type === "image/webp")).toBe(false);
  });

  it("starts from the type asked for, when it is allowed", async () => {
    const { attempts, canvas, createCanvas } = setup(() => 100);
    const blob = await encodeImage(canvas, {
      type: "image/jpeg",
      maxBytes: 1000,
      createCanvas,
    });
    expect(blob.type).toBe("image/jpeg");
    expect(attempts[0]).toEqual({ width: 1000, type: "image/jpeg", quality: 0.92 });
  });

  it("keeps a JPEG a JPEG while it can, and does not turn it into WebP just because the first try was too big", async () => {
    const { attempts, canvas, createCanvas } = setup((a) =>
      a.type === "image/jpeg" && a.quality === 0.85 ? 500 : 5000
    );
    const blob = await encodeImage(canvas, {
      type: "image/jpeg",
      maxBytes: 1000,
      createCanvas,
    });
    expect(blob.type).toBe("image/jpeg");
    expect(attempts.map((a) => `${a.type}@${a.quality}`)).toEqual([
      "image/jpeg@0.92",
      "image/jpeg@0.85",
    ]);
  });

  it("stands for PNG, JPEG and WebP when types has `image/*`, the launcher's own default", async () => {
    const { attempts, canvas, createCanvas } = setup((a) =>
      a.type === "image/png" ? 5000 : 500
    );
    const blob = await encodeImage(canvas, {
      types: ["image/*"],
      maxBytes: 1000,
      createCanvas,
    });
    expect(blob.type).toBe("image/webp");
    expect(attempts[0]?.type).toBe("image/png");
  });

  it("stands for the three types when types is `*/*` or `*`, as the launcher reads them", async () => {
    for (const types of [["*/*"], ["*"]]) {
      const { canvas, createCanvas } = setup(() => 100);
      const blob = await encodeImage(canvas, { types, maxBytes: 1000, createCanvas });
      expect(blob.type).toBe("image/png");
    }
  });

  it("makes a PNG when types is `image/*` and the PNG fits", async () => {
    const { canvas, createCanvas } = setup(() => 100);
    const blob = await encodeImage(canvas, {
      types: ["image/*"],
      maxBytes: 1000,
      createCanvas,
    });
    expect(blob.type).toBe("image/png");
  });

  it("ignores a family it cannot make", async () => {
    const { canvas, createCanvas } = setup(() => 100);
    await expect(
      encodeImage(canvas, { types: ["video/*"], maxBytes: 1000, createCanvas })
    ).rejects.toThrow("No image type is allowed.");
  });

  it("starts from the first allowed type when the one asked for is not allowed", async () => {
    const { attempts, canvas, createCanvas } = setup(() => 100);
    await encodeImage(canvas, {
      type: "image/png",
      types: ["image/webp", "image/jpeg"],
      maxBytes: 1000,
      createCanvas,
    });
    expect(attempts[0]?.type).toBe("image/webp");
  });

  it("rejects with ImageTooLargeError, saying the limit, when nothing fits", async () => {
    const { canvas, createCanvas } = setup(() => 9999);
    const error = await encodeImage(canvas, { maxBytes: 100, createCanvas }).catch(
      (e: unknown) => e
    );
    expect(error).toBeInstanceOf(ImageTooLargeError);
    expect((error as ImageTooLargeError).maxBytes).toBe(100);
  });

  it("rejects with a plain error when the browser makes no image at all", async () => {
    const { canvas, createCanvas } = setup(() => 1, { nullFor: "image/png" });
    const error = await encodeImage(canvas, {
      types: ["image/png"],
      createCanvas,
    }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(ImageTooLargeError);
  });

  it("rejects when no type is allowed", async () => {
    const { canvas, createCanvas } = setup(() => 1);
    await expect(encodeImage(canvas, { types: [], createCanvas })).rejects.toThrow();
  });
});

describe("canvasToBlob", () => {
  it("resolves null when the browser throws", async () => {
    const canvas = {
      toBlob: () => {
        throw new Error("tainted");
      },
    } as unknown as HTMLCanvasElement;
    await expect(canvasToBlob(canvas, "image/png")).resolves.toBeNull();
  });
});

describe("file names", () => {
  it("gives an edited picture the original's name with a suffix and the new extension", () => {
    expect(editedFileName("shot.png", "image/png")).toBe("shot-edited.png");
    expect(editedFileName("photo.jpeg", "image/jpeg")).toBe("photo-edited.jpg");
    expect(editedFileName("a.b.png", "image/webp")).toBe("a.b-edited.webp");
  });

  it("does not add the suffix twice", () => {
    expect(editedFileName("shot-edited.png", "image/png")).toBe("shot-edited.png");
  });

  it("copes with no extension, an empty name and a suffix of ''", () => {
    expect(editedFileName("shot", "image/png")).toBe("shot-edited.png");
    expect(editedFileName("", "image/png")).toBe("image-edited.png");
    expect(editedFileName(".png", "image/png")).toBe(".png-edited.png");
    expect(editedFileName("shot.png", "image/png", "")).toBe("shot.png");
  });

  it("names a snip after the local date and time", () => {
    const date = new Date(2026, 11, 18, 9, 5, 7);
    expect(snipFileName(date, "image/png")).toBe("screenshot-20261218-090507.png");
    expect(snipFileName(date, "image/webp", "snip")).toBe("snip-20261218-090507.webp");
  });

  it("uses png for a type it does not know", () => {
    expect(extensionFor("image/gif")).toBe("png");
    expect(extensionFor("IMAGE/JPEG")).toBe("jpg");
  });

  it("makes a file that keeps the blob's type", () => {
    const file = blobToFile(new Blob(["x"], { type: "image/webp" }), "a.webp");
    expect(file).toBeInstanceOf(File);
    expect(file.type).toBe("image/webp");
    expect(file.name).toBe("a.webp");
  });
});
