import * as React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import {
  DEFAULT_SCREEN_SNIP_LABELS,
  ScreenSnip,
  type ScreenSnipProps,
} from "@ayasofyazilim-clomerce/ui/custom/screen-snip";
import {
  installCanvasStub,
  installPointerEventPolyfill,
  recorderOf,
} from "./helpers/canvas-test-kit";

// The frozen picture is 1600 × 900 and shown 800 × 450, so one screen pixel is two picture pixels.
const FRAME = { width: 1600, height: 900 };
const SHOWN = { width: 800, height: 450 };

beforeAll(installPointerEventPolyfill);

let canvasStub: ReturnType<typeof installCanvasStub>;
beforeEach(() => {
  canvasStub = installCanvasStub();
  canvasStub.sizeElements("[aria-label='Picture of your screen']", SHOWN);
});
afterEach(() => canvasStub.restore());

function setup(props: Partial<ScreenSnipProps> = {}) {
  const onDone = jest.fn();
  const frame = document.createElement("canvas");
  frame.width = FRAME.width;
  frame.height = FRAME.height;
  const view = render(<ScreenSnip frame={frame} onDone={onDone} {...props} />);
  return { ...view, onDone, frame };
}

function box() {
  return screen.getByRole("group", { name: "Picture of your screen" });
}

function pointer(type: "Down" | "Move" | "Up", target: Element, x: number, y: number) {
  const init = { clientX: x, clientY: y, pointerId: 1, pointerType: "mouse", button: 0 };
  if (type === "Down") fireEvent.pointerDown(target, init);
  else if (type === "Move") fireEvent.pointerMove(target, init);
  else fireEvent.pointerUp(target, init);
}

/** A drag over the picture, from one screen point to another. */
function select(from: [number, number], to: [number, number]) {
  pointer("Down", box(), ...from);
  pointer("Move", box(), (from[0] + to[0]) / 2, (from[1] + to[1]) / 2);
  pointer("Move", box(), ...to);
  pointer("Up", box(), ...to);
}

function sizeLabel() {
  return document.querySelector("[data-slot='snip-size']")?.textContent;
}

describe("ScreenSnip", () => {
  it("opens as a dialog over the picture, asking for an area, with nothing chosen yet", () => {
    const { frame } = setup();
    expect(
      screen.getByRole("dialog", { name: "Select an area" })
    ).toBeInTheDocument();
    expect(screen.getByText("Drag over the area you want to keep.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Use whole picture" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Use as it is" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Draw on it" })).toBeNull();
    // The frozen picture is painted for the person to look at.
    const preview = document.querySelector("canvas") as HTMLCanvasElement;
    const draw = recorderOf(preview).calls.find((call) => call.name === "drawImage");
    expect(draw?.args).toEqual([frame, 0, 0, 1600, 900]);
  });

  it("uses the labels it is given and keeps English for the ones it is not given", () => {
    setup({
      labels: { title: "Alan seç", use: "Olduğu gibi kullan", hint: "Alanı sürükleyin." },
    });
    expect(screen.getByRole("dialog", { name: "Alan seç" })).toBeInTheDocument();
    expect(screen.getByText("Alanı sürükleyin.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Use whole picture" })).toBeInTheDocument();
    select([100, 100], [300, 200]);
    expect(screen.getByRole("button", { name: "Olduğu gibi kullan" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Draw on it" })).toBeInTheDocument();
  });

  it("chooses an area by dragging, and says how big it is in the picture's own pixels", () => {
    setup();
    select([100, 100], [300, 200]);
    expect(sizeLabel()).toBe("400 × 200 px");
    expect(screen.getByRole("group", { name: "Selected area" })).toHaveAccessibleDescription("400 × 200 px");
    expect(
      screen.getByText("Drag the corners to change it, or drag inside it to move it.")
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Use as it is" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Draw on it" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Select again" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Use whole picture" })).toBeNull();
  });

  it("works whichever way the area is dragged", () => {
    const { onDone, frame } = setup();
    select([300, 200], [100, 100]);
    expect(sizeLabel()).toBe("400 × 200 px");
    fireEvent.click(screen.getByRole("button", { name: "Use as it is" }));
    const result = onDone.mock.calls[0][0];
    expect(recorderOf(result.canvas).named("drawImage")[0]?.args).toEqual([
      frame, 200, 200, 400, 200, 0, 0, 400, 200,
    ]);
  });

  it("stops the area at the edge of the picture", () => {
    setup();
    select([100, 100], [900, 900]);
    // From (200, 200) to the corner (1600, 900).
    expect(sizeLabel()).toBe("1400 × 700 px");
  });

  it("ignores a click that did not drag an area", () => {
    setup();
    select([100, 100], [101, 101]);
    expect(screen.queryByRole("group", { name: "Selected area" })).toBeNull();
    expect(screen.getByRole("button", { name: "Use whole picture" })).toBeInTheDocument();
  });

  it("answers with the cropped picture and 'use' for Use as it is", () => {
    const { onDone } = setup();
    select([100, 100], [300, 200]);
    fireEvent.click(screen.getByRole("button", { name: "Use as it is" }));
    expect(onDone).toHaveBeenCalledTimes(1);
    const result = onDone.mock.calls[0][0];
    expect(result.action).toBe("use");
    expect(result.canvas.width).toBe(400);
    expect(result.canvas.height).toBe(200);
  });

  it("answers with the cropped picture and 'draw' for Draw on it", () => {
    const { onDone } = setup();
    select([100, 100], [300, 200]);
    fireEvent.click(screen.getByRole("button", { name: "Draw on it" }));
    expect(onDone.mock.calls[0][0].action).toBe("draw");
  });

  it("does not offer Draw on it when the app has no editor", () => {
    setup({ allowDraw: false });
    select([100, 100], [300, 200]);
    expect(screen.queryByRole("button", { name: "Draw on it" })).toBeNull();
    expect(screen.getByRole("button", { name: "Use as it is" })).toBeInTheDocument();
  });

  it("chooses the whole picture with one button", () => {
    const { onDone } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Use whole picture" }));
    expect(sizeLabel()).toBe("1600 × 900 px");
    fireEvent.click(screen.getByRole("button", { name: "Use as it is" }));
    const result = onDone.mock.calls[0][0];
    expect(result.canvas.width).toBe(1600);
    expect(result.canvas.height).toBe(900);
  });

  it("puts focus back on the picture when Use whole picture or Select again replaces the focused button", () => {
    setup();
    const picture = () => screen.getByRole("group", { name: "Picture of your screen" });
    const whole = screen.getByRole("button", { name: "Use whole picture" });
    whole.focus();
    fireEvent.click(whole);
    expect(picture()).toHaveFocus();
    const again = screen.getByRole("button", { name: "Select again" });
    again.focus();
    fireEvent.click(again);
    expect(picture()).toHaveFocus();
  });

  it("Select again throws the area away", () => {
    setup();
    select([100, 100], [300, 200]);
    fireEvent.click(screen.getByRole("button", { name: "Select again" }));
    expect(screen.queryByRole("group", { name: "Selected area" })).toBeNull();
    expect(screen.getByText("Drag over the area you want to keep.")).toBeInTheDocument();
    select([10, 10], [60, 40]);
    expect(sizeLabel()).toBe("100 × 60 px");
  });

  it("resizes from a corner handle", () => {
    setup();
    select([100, 100], [300, 200]);
    const handle = document.querySelector("[data-handle='se']") as HTMLElement;
    pointer("Down", handle, 300, 200);
    pointer("Move", box(), 400, 300);
    pointer("Up", box(), 400, 300);
    // The top-left corner stays at (200, 200); the bottom-right moves to (800, 600).
    expect(sizeLabel()).toBe("600 × 400 px");
  });

  it("resizes from an edge handle in one direction only", () => {
    setup();
    select([100, 100], [300, 200]);
    const handle = document.querySelector("[data-handle='e']") as HTMLElement;
    pointer("Down", handle, 300, 150);
    pointer("Move", box(), 350, 250);
    pointer("Up", box(), 350, 250);
    expect(sizeLabel()).toBe("500 × 200 px");
  });

  it("moves the area by dragging inside it, without changing its size", () => {
    const { onDone, frame } = setup();
    select([100, 100], [300, 200]);
    const area = document.querySelector("[data-slot='snip-selection']") as HTMLElement;
    pointer("Down", area, 200, 150);
    pointer("Move", box(), 250, 175);
    pointer("Up", box(), 250, 175);
    expect(sizeLabel()).toBe("400 × 200 px");
    fireEvent.click(screen.getByRole("button", { name: "Use as it is" }));
    expect(recorderOf(onDone.mock.calls[0][0].canvas).named("drawImage")[0]?.args).toEqual([
      frame, 300, 250, 400, 200, 0, 0, 400, 200,
    ]);
  });

  it("keeps a moved area inside the picture", () => {
    const { onDone, frame } = setup();
    select([100, 100], [300, 200]);
    const area = document.querySelector("[data-slot='snip-selection']") as HTMLElement;
    pointer("Down", area, 200, 150);
    pointer("Move", box(), 5000, 5000);
    pointer("Up", box(), 5000, 5000);
    fireEvent.click(screen.getByRole("button", { name: "Use as it is" }));
    // Flush against the bottom-right corner: 1600 − 400 and 900 − 200.
    expect(recorderOf(onDone.mock.calls[0][0].canvas).named("drawImage")[0]?.args).toEqual([
      frame, 1200, 700, 400, 200, 0, 0, 400, 200,
    ]);
  });

  describe("with the keyboard", () => {
    it("describes how to choose an area with the keys", () => {
      setup();
      expect(box()).toHaveAccessibleDescription(DEFAULT_SCREEN_SNIP_LABELS.help);
    });

    it("starts the box in the focus of the dialog", () => {
      setup();
      expect(box()).toHaveFocus();
    });

    it("makes an area in the middle with the first arrow key, then moves and resizes it", async () => {
      const { onDone, frame } = setup();
      await userEvent.keyboard("{ArrowRight}");
      // Half the picture each way, in the middle.
      expect(sizeLabel()).toBe("800 × 450 px");
      // A key moves it 1% of the long side: 16 pixels.
      await userEvent.keyboard("{ArrowRight}");
      await userEvent.keyboard("{Shift>}{ArrowRight}{ArrowDown}{/Shift}");
      expect(sizeLabel()).toBe("816 × 466 px");
      await userEvent.keyboard("{Enter}");
      expect(onDone).toHaveBeenCalledTimes(1);
      expect(onDone.mock.calls[0][0].action).toBe("use");
      expect(recorderOf(onDone.mock.calls[0][0].canvas).named("drawImage")[0]?.args).toEqual([
        frame, 416, 225, 816, 466, 0, 0, 816, 466,
      ]);
    });

    it("does nothing for Enter while no area is chosen", async () => {
      const { onDone } = setup();
      await userEvent.keyboard("{Enter}");
      expect(onDone).not.toHaveBeenCalled();
    });
  });

  describe("leaving", () => {
    it("Cancel answers with nothing", () => {
      const { onDone } = setup();
      select([100, 100], [300, 200]);
      fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
      expect(onDone).toHaveBeenCalledWith(null);
    });

    it("Esc answers with nothing", async () => {
      const { onDone } = setup();
      await userEvent.keyboard("{Escape}");
      expect(onDone).toHaveBeenCalledWith(null);
    });

    it("answers only once", async () => {
      const { onDone } = setup();
      select([100, 100], [300, 200]);
      fireEvent.click(screen.getByRole("button", { name: "Use as it is" }));
      fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
      await userEvent.keyboard("{Escape}");
      expect(onDone).toHaveBeenCalledTimes(1);
    });

    it("a click outside does not close it", async () => {
      const { onDone } = setup();
      // Radix starts listening for an outside press a moment after it opens; a press sooner than that proves nothing.
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 50));
      });
      act(() => {
        fireEvent.pointerDown(document.body);
        fireEvent.click(document.body);
      });
      expect(onDone).not.toHaveBeenCalled();
    });
  });
});
