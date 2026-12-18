import {
  drawMarkup,
  drawShape,
  edgeColorFor,
  fontSizeFor,
  HIDE_FILL,
  isMeaningful,
  MARKUP_TOOLS,
  moveCrosshair,
  rectFromPoints,
  strokeWidthFor,
  thinPoints,
  type MarkupShape,
} from "@ayasofyazilim-clomerce/ui/lib/image-markup";
import { recordingContext } from "./helpers/recording-context";

const SIZE = { width: 1000, height: 500 };

describe("sizes follow the picture", () => {
  it("makes lines thicker on a bigger picture and never thinner than 2", () => {
    expect(strokeWidthFor({ width: 100, height: 60 })).toBe(2);
    expect(strokeWidthFor(SIZE)).toBe(4);
    expect(strokeWidthFor({ width: 4000, height: 2000 })).toBe(16);
  });

  it("makes text bigger on a bigger picture and never smaller than 14", () => {
    expect(fontSizeFor({ width: 200, height: 100 })).toBe(14);
    expect(fontSizeFor(SIZE)).toBe(33);
    expect(fontSizeFor({ width: 3000, height: 1000 })).toBe(100);
  });
});

describe("rectFromPoints", () => {
  it("gives the same rectangle whichever corner is dragged first", () => {
    const rect = { x: 10, y: 20, width: 30, height: 40 };
    expect(rectFromPoints({ x: 10, y: 20 }, { x: 40, y: 60 })).toEqual(rect);
    expect(rectFromPoints({ x: 40, y: 60 }, { x: 10, y: 20 })).toEqual(rect);
    expect(rectFromPoints({ x: 40, y: 20 }, { x: 10, y: 60 })).toEqual(rect);
  });
});

describe("thinPoints", () => {
  it("keeps the first and the last point and drops the ones too close to the last kept", () => {
    const points = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 2, y: 0 },
      { x: 10, y: 0 },
      { x: 11, y: 0 },
      { x: 20, y: 0 },
    ];
    expect(thinPoints(points, 5)).toEqual([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 20, y: 0 },
    ]);
  });

  it("leaves a short stroke as it is", () => {
    expect(thinPoints([{ x: 0, y: 0 }], 5)).toEqual([{ x: 0, y: 0 }]);
    expect(
      thinPoints(
        [
          { x: 0, y: 0 },
          { x: 1, y: 1 },
        ],
        5
      )
    ).toHaveLength(2);
  });
});

describe("edgeColorFor", () => {
  it("is light on dark colours and dark on light ones", () => {
    expect(edgeColorFor("#111827")).toBe("#ffffff");
    expect(edgeColorFor("#ef4444")).toBe("#ffffff");
    expect(edgeColorFor("#facc15")).toBe("#111827");
    expect(edgeColorFor("#fff")).toBe("#111827");
  });

  it("is light for a colour it cannot read", () => {
    expect(edgeColorFor("red")).toBe("#ffffff");
  });
});

describe("isMeaningful", () => {
  const rect = (width: number, height: number) => ({
    x: 0,
    y: 0,
    width,
    height,
  });

  it("drops a box that is only a click, in either direction", () => {
    expect(
      isMeaningful({ kind: "rectangle", color: "#f00", rect: rect(2, 50) }, 4)
    ).toBe(false);
    expect(
      isMeaningful({ kind: "ellipse", color: "#f00", rect: rect(50, 2) }, 4)
    ).toBe(false);
    expect(isMeaningful({ kind: "hide", rect: rect(50, 50) }, 4)).toBe(true);
  });

  it("needs an arrow with some length and a pen stroke that went somewhere", () => {
    const from = { x: 0, y: 0 };
    expect(
      isMeaningful({ kind: "arrow", color: "#f00", from, to: { x: 1, y: 1 } }, 4)
    ).toBe(false);
    expect(
      isMeaningful({ kind: "arrow", color: "#f00", from, to: { x: 30, y: 0 } }, 4)
    ).toBe(true);
    expect(isMeaningful({ kind: "pen", color: "#f00", points: [from] }, 4)).toBe(
      false
    );
    expect(
      isMeaningful(
        { kind: "pen", color: "#f00", points: [from, { x: 0, y: 10 }] },
        4
      )
    ).toBe(true);
  });

  it("needs a text with a letter in it", () => {
    const at = { x: 0, y: 0 };
    expect(isMeaningful({ kind: "text", color: "#f00", at, text: "  \n" }, 4)).toBe(
      false
    );
    expect(isMeaningful({ kind: "text", color: "#f00", at, text: "a" }, 4)).toBe(
      true
    );
  });
});

describe("drawShape", () => {
  it("strokes a rectangle in its colour at the picture's line width", () => {
    const { context, named } = recordingContext();
    drawShape(
      context,
      { kind: "rectangle", color: "#ef4444", rect: { x: 5, y: 6, width: 70, height: 80 } },
      SIZE
    );
    expect(named("rect")[0]?.args).toEqual([5, 6, 70, 80]);
    const stroke = named("stroke")[0];
    expect(stroke?.state.strokeStyle).toBe("#ef4444");
    expect(stroke?.state.lineWidth).toBe(4);
  });

  it("strokes an ellipse around the middle of its box", () => {
    const { context, named } = recordingContext();
    drawShape(
      context,
      { kind: "ellipse", color: "#2563eb", rect: { x: 0, y: 0, width: 100, height: 60 } },
      SIZE
    );
    expect(named("ellipse")[0]?.args).toEqual([50, 30, 50, 30, 0, 0, Math.PI * 2]);
  });

  it("fills a Hide box solid whatever colour is chosen, with no stroke", () => {
    const { context, named } = recordingContext();
    drawShape(
      context,
      { kind: "hide", rect: { x: 1, y: 2, width: 30, height: 40 } },
      SIZE
    );
    const fill = named("fillRect")[0];
    expect(fill?.args).toEqual([1, 2, 30, 40]);
    expect(fill?.state.fillStyle).toBe(HIDE_FILL);
    expect(named("stroke")).toHaveLength(0);
  });

  it("draws an arrow as a shaft and a filled head ending at its tip", () => {
    const { context, named } = recordingContext();
    drawShape(
      context,
      { kind: "arrow", color: "#111827", from: { x: 0, y: 0 }, to: { x: 100, y: 0 } },
      SIZE
    );
    expect(named("stroke")).toHaveLength(1);
    const head = named("fill")[0];
    expect(head?.state.fillStyle).toBe("#111827");
    // The head starts at the tip.
    const moves = named("moveTo");
    expect(moves[moves.length - 1]?.args).toEqual([100, 0]);
  });

  it("draws nothing for an arrow with no length", () => {
    const { context, calls } = recordingContext();
    drawShape(
      context,
      { kind: "arrow", color: "#111827", from: { x: 5, y: 5 }, to: { x: 5, y: 5 } },
      SIZE
    );
    expect(calls.filter((c) => c.name === "stroke" || c.name === "fill")).toHaveLength(0);
  });

  it("draws a pen stroke as one smooth path through its points", () => {
    const { context, named } = recordingContext();
    drawShape(
      context,
      {
        kind: "pen",
        color: "#facc15",
        points: [
          { x: 0, y: 0 },
          { x: 10, y: 10 },
          { x: 20, y: 0 },
          { x: 30, y: 10 },
        ],
      },
      SIZE
    );
    expect(named("moveTo")).toHaveLength(1);
    expect(named("quadraticCurveTo")).toHaveLength(2);
    expect(named("lineTo")[0]?.args).toEqual([30, 10]);
    expect(named("stroke")).toHaveLength(1);
  });

  it("draws a single pen point as a dot", () => {
    const { context, named } = recordingContext();
    drawShape(context, { kind: "pen", color: "#f00", points: [{ x: 3, y: 4 }] }, SIZE);
    expect(named("arc")[0]?.args).toEqual([3, 4, 2, 0, Math.PI * 2]);
    expect(named("fill")).toHaveLength(1);
  });

  it("strokes each line of a text first and fills it after, so it reads on any background", () => {
    const { context, calls } = recordingContext();
    drawShape(
      context,
      { kind: "text", color: "#ef4444", at: { x: 10, y: 20 }, text: "one\ntwo" },
      SIZE
    );
    const order = calls
      .filter((c) => c.name === "strokeText" || c.name === "fillText")
      .map((c) => [c.name, c.args[0], c.args[2]]);
    expect(order).toEqual([
      ["strokeText", "one", 20],
      ["fillText", "one", 20],
      ["strokeText", "two", 20 + 33 * 1.2],
      ["fillText", "two", 20 + 33 * 1.2],
    ]);
    const fill = calls.find((c) => c.name === "fillText")!;
    expect(fill?.state.fillStyle).toBe("#ef4444");
    const edge = calls.find((c) => c.name === "strokeText")!;
    expect(edge.state.strokeStyle).toBe("#ffffff");
    expect(String(fill.state.font)).toContain("33px");
  });

  it("covers a Hide box out to whole pixels, so no edge pixel is left half showing", () => {
    const { context, named } = recordingContext();
    drawShape(
      context,
      { kind: "hide", rect: { x: 10.5, y: 20.25, width: 20, height: 10.5 } },
      SIZE
    );
    // 10.5 to 30.5 becomes 10 to 31; 20.25 to 30.75 becomes 20 to 31.
    expect(named("fillRect")[0]?.args).toEqual([10, 20, 21, 11]);
  });

  it("leaves the context as it found it", () => {
    const { context, calls } = recordingContext();
    drawShape(context, { kind: "hide", rect: { x: 0, y: 0, width: 5, height: 5 } }, SIZE);
    const names = calls.map((c) => c.name);
    expect(names[0]).toBe("save");
    expect(names[names.length - 1]).toBe("restore");
  });
});

describe("drawMarkup", () => {
  it("scales the canvas once and draws every shape in order", () => {
    const { context, calls, named } = recordingContext();
    const shapes: MarkupShape[] = [
      { kind: "hide", rect: { x: 0, y: 0, width: 10, height: 10 } },
      { kind: "rectangle", color: "#f00", rect: { x: 0, y: 0, width: 10, height: 10 } },
    ];
    drawMarkup(context, shapes, SIZE, 0.5);
    expect(named("scale")[0]?.args).toEqual([0.5, 0.5]);
    const kinds = calls
      .filter((c) => c.name === "fillRect" || c.name === "rect")
      .map((c) => c.name);
    expect(kinds).toEqual(["fillRect", "rect"]);
  });

  it("draws nothing for no shapes", () => {
    const { context, calls } = recordingContext();
    drawMarkup(context, [], SIZE);
    expect(calls.map((c) => c.name)).toEqual(["save", "scale", "restore"]);
  });
});

describe("moveCrosshair", () => {
  it("moves by the step and stops at the edge of the picture", () => {
    expect(moveCrosshair({ x: 50, y: 50 }, "ArrowRight", 10, SIZE)).toEqual({ x: 60, y: 50 });
    expect(moveCrosshair({ x: 50, y: 50 }, "ArrowUp", 10, SIZE)).toEqual({ x: 50, y: 40 });
    expect(moveCrosshair({ x: 3, y: 3 }, "ArrowLeft", 10, SIZE)).toEqual({ x: 0, y: 3 });
    expect(moveCrosshair({ x: 995, y: 495 }, "ArrowDown", 10, SIZE)).toEqual({ x: 995, y: 500 });
    expect(moveCrosshair({ x: 995, y: 495 }, "ArrowRight", 10, SIZE)).toEqual({ x: 1000, y: 495 });
  });

  it("ignores other keys", () => {
    expect(moveCrosshair({ x: 5, y: 5 }, "a", 10, SIZE)).toEqual({ x: 5, y: 5 });
  });
});

describe("MARKUP_TOOLS", () => {
  it("lists the six tools in toolbar order", () => {
    expect(MARKUP_TOOLS).toEqual(["pen", "arrow", "rectangle", "ellipse", "text", "hide"]);
  });
});
