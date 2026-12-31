import { QrCode, QrCodeProps } from "@ayasofyazilim-clomerce/ui/custom/qr-code";
import {
  BinaryBitmap,
  HybridBinarizer,
  QRCodeReader,
  RGBLuminanceSource,
} from "@zxing/library";
import "@testing-library/jest-dom";
import { act, fireEvent, render, screen } from "@testing-library/react";

// Made-up account and secret.
const AUTH =
  "otpauth://totp/Example%20App:person@example.com?secret=JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP&issuer=Example%20App&digits=6";
const TURKISH = "Şifre: ığüşöç İ 漢字";
const LOGO = "data:image/png;base64,AAAA";

const svgOf = () => document.querySelector("svg") as SVGSVGElement;
const paths = () => Array.from(svgOf().querySelectorAll("path"));
const modules = () => Number(svgOf().getAttribute("viewBox")!.split(" ")[2]);

/** Turns the drawn path into pixels and reads them. A logo counts as a black square. */
function readBack() {
  const n = modules();
  const scale = 4;
  const width = n * scale;
  const pixels = new Uint8ClampedArray(width * width).fill(255);
  const paint = (x: number, y: number, w: number, h: number) => {
    for (let row = y * scale; row < (y + h) * scale; row++)
      pixels.fill(0, row * width + x * scale, row * width + (x + w) * scale);
  };
  const d = paths()[1]!.getAttribute("d")!;
  for (const match of d.matchAll(/M(\d+)[ ,](\d+)\s*h(\d+)v1H\d+z/g))
    paint(Number(match[1]), Number(match[2]), Number(match[3]), 1);
  const image = svgOf().querySelector("image");
  if (image) {
    const at = (name: string) => Number(image.getAttribute(name));
    const x = Math.round(at("x"));
    const y = Math.round(at("y"));
    paint(x, y, Math.round(at("width")), Math.round(at("height")));
  }
  return new QRCodeReader()
    .decode(
      new BinaryBitmap(
        new HybridBinarizer(new RGBLuminanceSource(pixels, width, width)),
      ),
    )
    .getText();
}

describe("QrCode", () => {
  it.each([AUTH, TURKISH])("draws a code that reads back: %s", (value) => {
    render(<QrCode value={value} />);
    expect(readBack()).toBe(value);
  });

  it("is black on white with a quiet zone of 4 modules", () => {
    render(<QrCode value={AUTH} />);
    const [background, code] = paths();
    expect(background).toHaveAttribute("fill", "#FFFFFF");
    expect(code).toHaveAttribute("fill", "#000000");
    const starts = Array.from(
      code!.getAttribute("d")!.matchAll(/M(\d+)[ ,](\d+)/g),
    );
    expect(Math.min(...starts.map((m) => Number(m[1])))).toBe(4);
    expect(Math.min(...starts.map((m) => Number(m[2])))).toBe(4);
  });

  it("takes a size and can get smaller", () => {
    const { rerender } = render(<QrCode value={AUTH} />);
    expect(svgOf()).toHaveAttribute("width", "192");
    expect(svgOf()).toHaveClass("h-auto", "max-w-full");
    rerender(<QrCode value={AUTH} size={256} />);
    expect(svgOf()).toHaveAttribute("width", "256");
  });

  it("has an accessible name and no tooltip", () => {
    const { container, rerender } = render(
      <QrCode value={AUTH} className="mine" />,
    );
    expect(screen.getByRole("img", { name: "QR code" })).toBe(svgOf());
    expect(container.firstChild).toHaveClass("mine");
    rerender(<QrCode value={AUTH} label="Scan with app" />);
    expect(screen.getByRole("img", { name: "Scan with app" })).toBe(svgOf());
    expect(svgOf().querySelector("title")).toBeNull();
  });

  it("keeps the text out of the markup and the console", () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map(
      (method) => jest.spyOn(console, method),
    );
    const { container, rerender } = render(
      <QrCode value={AUTH} downloadName="code" />,
    );
    expect(container.innerHTML).not.toContain("JBSWY3DP");
    expect(container.innerHTML).not.toContain("otpauth");
    const tooLong = "secret-".repeat(400);
    rerender(<QrCode value={tooLong} />);
    expect(container.innerHTML).not.toContain("secret-");
    for (const spy of spies) {
      expect(spy).not.toHaveBeenCalled();
      spy.mockRestore();
    }
  });

  it.each([
    ["an empty text", ""],
    ["2,332 bytes", "x".repeat(2332)],
    ["2,332 bytes of two-byte letters", "ş".repeat(1166)],
    ["half a surrogate pair", "a\uD800"],
  ])("shows a message for %s", (_, value) => {
    const { container, rerender } = render(
      <QrCode value={value} className="mine" downloadName="code" />,
    );
    expect(screen.getByText("The QR code can't be shown.")).toBeVisible();
    expect(svgOf()).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(container.firstChild).toHaveClass("mine");
    rerender(<QrCode value={value} errorText="Kod yok" />);
    expect(screen.getByText("Kod yok")).toBeVisible();
  });

  it("draws exactly 2,331 bytes", () => {
    render(<QrCode value={"x".repeat(2331)} />);
    expect(modules()).toBe(177 + 8);
  });

  it.each(["#1d4ed8", "#036"])("draws in the dark colour %s", (color) => {
    render(<QrCode value={AUTH} color={color} />);
    expect(paths()[1]).toHaveAttribute("fill", color);
    expect(paths()[0]).toHaveAttribute("fill", "#FFFFFF");
  });

  it.each([
    "#eeeeee",
    "#f00",
    "#0000001a",
    "rgba(0,0,0,.1)",
    "hsl(220 90% 20%)",
    "navy",
    "var(--primary)",
    "nonsense",
    "",
  ])("draws in black instead of %s", (color) => {
    render(<QrCode value={AUTH} color={color} />);
    expect(paths()[1]).toHaveAttribute("fill", "#000000");
  });

  describe("with a logo", () => {
    it("puts it over a fifth of the width and still reads back", () => {
      render(<QrCode value={AUTH} logo={LOGO} color="#036" />);
      const image = svgOf().querySelector("image")!;
      expect(image).toHaveAttribute("href", LOGO);
      expect(image).toHaveAttribute("crossorigin", "anonymous");
      expect(Number(image.getAttribute("width")) / modules()).toBeCloseTo(0.2);
      expect(screen.getByRole("img", { name: "QR code" })).toBe(svgOf());
      expect(readBack()).toBe(AUTH);
    });

    it("draws no square under it", () => {
      render(<QrCode value={AUTH} logo={LOGO} />);
      const image = svgOf().querySelector("image")!;
      const at = (name: string) => Number(image.getAttribute(name));
      const [left, top] = [at("x"), at("y")];
      const [right, bottom] = [left + at("width"), top + at("height")];
      const runs = Array.from(
        paths()[1]!
          .getAttribute("d")!
          .matchAll(/M(\d+)[ ,](\d+)\s*h(\d+)v1H\d+z/g),
        (match) => match.slice(1).map(Number) as [number, number, number],
      );
      const under = runs.filter(
        ([x, y, w]) => x < right && x + w > left && y < bottom && y + 1 > top,
      );
      expect(runs.length).toBeGreaterThan(0);
      expect(under).toEqual([]);
    });

    it("uses at least version 2, so a short text reads back", () => {
      render(<QrCode value="abc" logo={LOGO} />);
      expect(modules()).toBe(25 + 8);
      expect(readBack()).toBe("abc");
    });

    it("draws 1,273 bytes and shows the message for 1,274", () => {
      const { rerender } = render(
        <QrCode value={"x".repeat(1273)} logo={LOGO} />,
      );
      expect(modules()).toBe(177 + 8);
      rerender(<QrCode value={"x".repeat(1274)} logo={LOGO} />);
      expect(screen.getByText("The QR code can't be shown.")).toBeVisible();
    });
  });

  describe("download", () => {
    type Canvas = {
      element: HTMLCanvasElement;
      width: number;
      height: number;
      ops: unknown[][];
    };
    const canvases: Canvas[] = [];
    const saved: { name: string; href: string }[] = [];
    const revoked: string[] = [];
    let logoLoad: "load" | "error" | "never";
    let failure: "drawImage" | "tainted" | "noBlob" | undefined;
    const crossOrigins: string[] = [];
    const OriginalImage = window.Image;
    const spies: jest.SpyInstance[] = [];

    beforeAll(() => {
      Object.assign(global, {
        Path2D: class {
          constructor(public d: string) {}
        },
      });
      URL.createObjectURL = () => "blob:code";
      URL.revokeObjectURL = (url: string) => void revoked.push(url);
      window.Image = class {
        onload: (() => void) | null = null;
        onerror: (() => void) | null = null;
        crossOrigin = "";
        set src(_: string) {
          crossOrigins.push(this.crossOrigin);
          if (logoLoad !== "never")
            queueMicrotask(() =>
              logoLoad === "load" ? this.onload?.() : this.onerror?.(),
            );
        }
      } as unknown as typeof Image;
    });

    beforeEach(() => {
      canvases.length = saved.length = revoked.length = 0;
      crossOrigins.length = 0;
      logoLoad = "load";
      failure = undefined;
      spies.push(
        jest
          .spyOn(HTMLCanvasElement.prototype, "getContext")
          .mockImplementation(function (this: HTMLCanvasElement) {
            const canvas = {
              element: this,
              width: this.width,
              height: this.height,
              ops: [],
            };
            const ops: unknown[][] = canvas.ops;
            canvases.push(canvas);
            let fillStyle = "";
            return {
              set fillStyle(value: string) {
                fillStyle = value;
              },
              scale: (x: number) => ops.push(["scale", x]),
              fillRect: () => ops.push(["rect", fillStyle]),
              fill: (path: { d: string }) =>
                ops.push(["path", fillStyle, path.d]),
              drawImage: (_: unknown, ...at: number[]) => {
                if (failure === "drawImage") throw new Error("no");
                ops.push(["image", ...at]);
              },
            } as unknown as never;
          }),
        jest
          .spyOn(HTMLCanvasElement.prototype, "toBlob")
          .mockImplementation(function (callback) {
            const withLogo = canvases
              .at(-1)!
              .ops.some((op) => op[0] === "image");
            if (withLogo && failure === "tainted") throw new Error("tainted");
            callback(withLogo && failure === "noBlob" ? null : new Blob());
          }),
        jest
          .spyOn(HTMLAnchorElement.prototype, "click")
          .mockImplementation(function (this: HTMLAnchorElement) {
            saved.push({ name: this.download, href: this.href });
          }),
      );
    });

    afterEach(() => {
      spies.splice(0).forEach((spy) => spy.mockRestore());
      jest.useRealTimers();
    });

    afterAll(() => {
      window.Image = OriginalImage;
      Reflect.deleteProperty(global, "Path2D");
      Reflect.deleteProperty(URL, "createObjectURL");
      Reflect.deleteProperty(URL, "revokeObjectURL");
    });

    const setup = (props: Partial<QrCodeProps> = {}) =>
      render(<QrCode value={AUTH} downloadName="my-code" {...props} />);
    const click = () =>
      act(async () => void fireEvent.click(screen.getByRole("button")));
    const ops = (name: string) =>
      canvases.at(-1)!.ops.filter((op) => op[0] === name);

    it("has no button unless a file name is given", () => {
      render(<QrCode value={AUTH} />);
      expect(screen.queryByRole("button")).toBeNull();
    });

    it("names the button after the code and hides it in print", () => {
      render(
        <>
          <QrCode value="one" downloadName="a" label="First" />
          <QrCode
            value="two"
            downloadName="b"
            label="Second"
            downloadLabel="İndir"
          />
        </>,
      );
      const first = screen.getByRole("button", { name: "Download First" });
      expect(first).toHaveClass("print:hidden");
      expect(first).toHaveAttribute("type", "button");
      expect(
        screen.getByRole("button", { name: "İndir Second" }),
      ).toBeVisible();
    });

    it("saves the drawn code as a PNG with whole pixels per module", async () => {
      jest.useFakeTimers();
      setup({ color: "#036" });
      const n = modules();
      const d = paths()[1]!.getAttribute("d");
      await click();
      expect(saved).toEqual([{ name: "my-code.png", href: "blob:code" }]);
      const scale = ops("scale")[0]![1] as number;
      expect(Number.isInteger(scale)).toBe(true);
      expect(canvases[0]!.width).toBe(n * scale);
      expect(canvases[0]!.width).toBeGreaterThanOrEqual(1024);
      expect(canvases[0]!.element.width).toBe(0);
      expect(ops("rect")).toEqual([["rect", "#FFFFFF"]]);
      expect(ops("path")).toEqual([["path", "#036", d]]);
      expect(ops("image")).toHaveLength(0);
      expect(revoked).toEqual([]);
      act(() => void jest.runAllTimers());
      expect(revoked).toEqual(["blob:code"]);
    });

    it("draws the logo where the screen shows it", async () => {
      setup({ logo: LOGO });
      const image = svgOf().querySelector("image")!;
      const at = ["x", "y", "width", "height"].map((name) =>
        Number(image.getAttribute(name)),
      );
      await click();
      expect(crossOrigins).toEqual(["anonymous"]);
      expect(ops("image")).toEqual([["image", ...at]]);
      expect(saved).toHaveLength(1);
    });

    it.each(["error", "drawImage", "tainted", "noBlob"] as const)(
      "saves the code without the logo after %s",
      async (problem) => {
        if (problem === "error") logoLoad = "error";
        else failure = problem;
        setup({ logo: LOGO });
        await click();
        expect(ops("image")).toHaveLength(0);
        expect(ops("path")).toHaveLength(1);
        expect(saved).toHaveLength(1);
      },
    );

    it("gives the logo 5 seconds and ignores clicks meanwhile", async () => {
      jest.useFakeTimers();
      logoLoad = "never";
      setup({ logo: LOGO });
      await click();
      await click();
      await act(() => jest.advanceTimersByTimeAsync(4999));
      expect(saved).toHaveLength(0);
      await act(() => jest.advanceTimersByTimeAsync(1));
      expect(saved).toHaveLength(1);
      expect(canvases).toHaveLength(1);
      await click();
      await act(() => jest.advanceTimersByTimeAsync(5000));
      expect(saved).toHaveLength(2);
    });

    it("saves nothing after an unmount", async () => {
      jest.useFakeTimers();
      logoLoad = "never";
      const { unmount } = setup({ logo: LOGO });
      await click();
      unmount();
      await act(() => jest.advanceTimersByTimeAsync(5000));
      expect(saved).toHaveLength(0);
    });
  });
});
