import * as React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import {
  DEFAULT_IMAGE_MARKUP_EDITOR_LABELS,
  DEFAULT_MARKUP_COLORS,
  ImageMarkupEditor,
  type ImageMarkupEditorProps,
} from "@ayasofyazilim-clomerce/ui/custom/image-markup-editor";
import { HIDE_FILL } from "@ayasofyazilim-clomerce/ui/lib/image-markup";
import { mockViewport } from "./helpers/viewport";
import {
  installCanvasStub,
  installPointerEventPolyfill,
  recorderOf,
} from "./helpers/canvas-test-kit";

// The picture is 800 × 600 and shown 400 × 300, so one screen pixel is two picture pixels.
const PICTURE = { width: 800, height: 600 };
const SHOWN = { width: 400, height: 300 };
const RED = DEFAULT_MARKUP_COLORS[0]!.value;

beforeAll(installPointerEventPolyfill);

let canvasStub: ReturnType<typeof installCanvasStub>;
let viewport: ReturnType<typeof mockViewport>;
beforeEach(() => {
  // jsdom has no matchMedia, which the editor's width check needs. A wide screen unless a test narrows it.
  viewport = mockViewport(1280);
  canvasStub = installCanvasStub();
  canvasStub.sizeElements("canvas", SHOWN);
});
afterEach(() => {
  canvasStub.restore();
  viewport.restore();
});

function setup(props: Partial<ImageMarkupEditorProps> = {}) {
  const onSave = jest.fn<void | Promise<void>, [HTMLCanvasElement]>();
  const onCancel = jest.fn();
  const image = document.createElement("canvas");
  const view = render(
    <ImageMarkupEditor
      source={{ image, ...PICTURE }}
      onSave={onSave}
      onCancel={onCancel}
      {...props}
    />
  );
  return { ...view, onSave, onCancel, image };
}

/** What was drawn on the canvas that was handed to `onSave` the `nth` time. */
function saved(onSave: jest.Mock, nth = 0) {
  const canvas = onSave.mock.calls[nth]?.[0] as HTMLCanvasElement;
  return { canvas, ...recorderOf(canvas) };
}

function surface() {
  return document.querySelector(
    "[data-slot='image-markup-surface']"
  ) as HTMLCanvasElement;
}

/** A drag from one point on the screen to another, as a mouse would make it. */
function drag(
  from: [number, number],
  to: [number, number],
  pointerId = 1
) {
  const init = (point: [number, number]) => ({
    clientX: point[0],
    clientY: point[1],
    pointerId,
    pointerType: "mouse",
    button: 0,
  });
  fireEvent.pointerDown(surface(), init(from));
  fireEvent.pointerMove(surface(), init([(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]));
  fireEvent.pointerMove(surface(), init(to));
  fireEvent.pointerUp(surface(), init(to));
}

async function chooseTool(name: string) {
  await userEvent.click(screen.getByRole("radio", { name }));
}

async function done() {
  await userEvent.click(screen.getByRole("button", { name: "Done" }));
}

describe("ImageMarkupEditor", () => {
  it("opens with its English labels, the Rectangle tool chosen and nothing to undo", () => {
    setup();
    expect(
      screen.getByRole("dialog", { name: "Draw on image" })
    ).toBeInTheDocument();
    for (const name of ["Pen", "Arrow", "Rectangle", "Ellipse", "Text", "Hide"]) {
      expect(screen.getByRole("radio", { name })).toBeInTheDocument();
    }
    expect(screen.getByRole("radio", { name: "Rectangle" })).toBeChecked();
    for (const color of DEFAULT_MARKUP_COLORS) {
      expect(screen.getByRole("radio", { name: color.label })).toBeInTheDocument();
    }
    expect(screen.getByRole("radio", { name: "Red" })).toBeChecked();
    expect(screen.getByRole("button", { name: "Undo" })).toBeDisabled();
    expect(screen.getByText(/Drag to draw a rectangle\./)).toBeInTheDocument();
    expect(screen.getByText("800 × 600 px")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Done" })).toBeInTheDocument();
  });

  it("paints the picture in as soon as it opens, before anything is drawn on it", () => {
    // The dialog's content mounts a render after the editor does: the picture must still arrive without a mark.
    const { image } = setup();
    const base = document.querySelector("canvas") as HTMLCanvasElement;
    const draw = recorderOf(base).calls.find((call) => call.name === "drawImage");
    expect(draw?.args).toEqual([image, 0, 0, 800, 600]);
  });

  it("uses the labels it is given and keeps English for the ones it is not given", () => {
    setup({
      labels: {
        title: "Resme çiz",
        done: "Bitti",
        tools: { pen: "Kalem" },
        hints: { pen: "Serbest çizin." },
        size: "{0} × {1} piksel",
      },
    });
    expect(screen.getByRole("dialog", { name: "Resme çiz" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Bitti" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Kalem" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Arrow" })).toBeInTheDocument();
    expect(screen.getByText("800 × 600 piksel")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument();
  });

  it("shows only the tools and colours it is given", () => {
    setup({
      tools: ["arrow", "hide"],
      colors: [{ value: "#00ff00", label: "Green" }],
      initialTool: "hide",
    });
    expect(screen.getAllByRole("radio")).toHaveLength(3);
    expect(screen.getByRole("radio", { name: "Arrow" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Hide" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Green" })).toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: "Pen" })).toBeNull();
  });

  it("draws a rectangle from a drag, in the picture's own pixels and the chosen colour", async () => {
    const { onSave } = setup();
    drag([100, 100], [300, 200]);
    await done();
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    const { canvas, named } = saved(onSave);
    expect(canvas.width).toBe(800);
    expect(canvas.height).toBe(600);
    expect(named("rect").map((call) => call.args)).toContainEqual([
      200, 200, 400, 200,
    ]);
    expect(named("stroke")[0]?.state.strokeStyle).toBe(RED);
  });

  it("paints the picture first on an opaque background, so a transparent picture saves without turning black", async () => {
    const { onSave, image } = setup();
    await done();
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    const { calls } = saved(onSave);
    expect(calls[0]).toMatchObject({ name: "fillRect", args: [0, 0, 800, 600] });
    expect(calls[0]?.state.fillStyle).toBe("#ffffff");
    const draw = calls.find((call) => call.name === "drawImage");
    expect(draw?.args).toEqual([image, 0, 0, 800, 600]);
  });

  it("draws the colour that was chosen", async () => {
    const { onSave } = setup();
    await userEvent.click(screen.getByRole("radio", { name: "Blue" }));
    drag([50, 50], [150, 150]);
    await done();
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(saved(onSave).named("stroke")[0]?.state.strokeStyle).toBe("#2563eb");
  });

  it("draws an ellipse in the middle of its box", async () => {
    const { onSave } = setup();
    await chooseTool("Ellipse");
    drag([0, 0], [100, 60]);
    await done();
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(saved(onSave).named("ellipse")[0]?.args).toEqual([
      100, 60, 100, 60, 0, 0, Math.PI * 2,
    ]);
  });

  it("draws an arrow with a filled head at the end of the drag", async () => {
    const { onSave } = setup();
    await chooseTool("Arrow");
    drag([10, 10], [210, 10]);
    await done();
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    const { named } = saved(onSave);
    expect(named("fill").length).toBeGreaterThan(0);
    // The head's tip is where the pointer was let go: (210, 10) on the screen is (420, 20) in the picture.
    expect(named("moveTo").map((call) => call.args)).toContainEqual([420, 20]);
  });

  it("draws a free line with the pen", async () => {
    const { onSave } = setup();
    await chooseTool("Pen");
    drag([10, 10], [110, 60]);
    await done();
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    const { named } = saved(onSave);
    expect(named("moveTo")[0]?.args).toEqual([20, 20]);
    expect(named("lineTo").at(-1)?.args).toEqual([220, 120]);
  });

  it("covers an area solid with Hide, and ignores the colour", async () => {
    const { onSave } = setup();
    await chooseTool("Hide");
    expect(screen.getByRole("radio", { name: "Red" })).toBeDisabled();
    drag([50, 50], [150, 100]);
    await done();
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    const { named } = saved(onSave);
    // The first fillRect is the white background; the second is the cover.
    const cover = named("fillRect")[1];
    expect(cover?.args).toEqual([100, 100, 200, 100]);
    expect(cover?.state.fillStyle).toBe(HIDE_FILL);
  });

  it("ignores a stray click that is smaller than a few pixels", async () => {
    const { onSave } = setup();
    drag([100, 100], [101, 101]);
    expect(screen.getByRole("button", { name: "Undo" })).toBeDisabled();
    await done();
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(saved(onSave).named("rect")).toHaveLength(0);
  });

  it("drops a shape when a second finger touches down", async () => {
    const { onSave } = setup();
    const init = (id: number, x: number, y: number) => ({
      clientX: x,
      clientY: y,
      pointerId: id,
      pointerType: "touch",
    });
    fireEvent.pointerDown(surface(), init(1, 10, 10));
    fireEvent.pointerMove(surface(), init(1, 100, 100));
    fireEvent.pointerDown(surface(), init(2, 200, 200));
    fireEvent.pointerUp(surface(), init(1, 100, 100));
    await done();
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(saved(onSave).named("rect")).toHaveLength(0);
  });

  it("undoes the last mark with the button and with Ctrl+Z", async () => {
    const { onSave } = setup();
    drag([10, 10], [100, 100]);
    drag([150, 150], [250, 250]);
    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    await userEvent.keyboard("{Control>}z{/Control}");
    expect(screen.getByRole("button", { name: "Undo" })).toBeDisabled();
    await done();
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(saved(onSave).named("rect")).toHaveLength(0);
  });

  describe("the Text tool", () => {
    async function openText(at: [number, number] = [40, 40]) {
      await chooseTool("Text");
      fireEvent.pointerDown(surface(), {
        clientX: at[0],
        clientY: at[1],
        pointerId: 1,
        pointerType: "mouse",
        button: 0,
      });
      return await screen.findByRole("textbox", { name: "Text on the picture" });
    }

    it("puts typed text on the picture where it was clicked, when Enter is pressed", async () => {
      const { onSave } = setup();
      const box = await openText([40, 40]);
      await userEvent.type(box, "Leak here{Enter}");
      expect(screen.queryByRole("textbox")).toBeNull();
      await done();
      await waitFor(() => expect(onSave).toHaveBeenCalled());
      const { named } = saved(onSave);
      expect(named("fillText")).toHaveLength(1);
      expect(named("fillText")[0]?.args).toEqual(["Leak here", 80, 80]);
      expect(named("fillText")[0]?.state.fillStyle).toBe(RED);
    });

    it("keeps a line break made with Shift+Enter", async () => {
      const { onSave } = setup();
      const box = await openText();
      await userEvent.type(box, "one{Shift>}{Enter}{/Shift}two{Enter}");
      await done();
      await waitFor(() => expect(onSave).toHaveBeenCalled());
      expect(saved(onSave).named("fillText").map((call) => call.args[0])).toEqual([
        "one",
        "two",
      ]);
    });

    it("gives focus back to the picture after Enter and after Esc, so the keyboard carries on from there", async () => {
      setup();
      const picture = () =>
        screen.getByRole("group", { name: "Picture to draw on" });
      const box = await openText();
      await userEvent.type(box, "Note{Enter}");
      expect(picture()).toHaveFocus();
      const second = await openText([80, 80]);
      await userEvent.type(second, "Dropped{Escape}");
      expect(screen.queryByRole("textbox")).toBeNull();
      expect(picture()).toHaveFocus();
    });

    it("puts the text on the picture when the box loses focus, once", async () => {
      const { onSave } = setup();
      const box = await openText();
      await userEvent.type(box, "Blur");
      // Two blurs before React has re-rendered, as when a browser also blurs a box that is being removed.
      act(() => {
        fireEvent.blur(box);
        fireEvent.blur(box);
      });
      await done();
      await waitFor(() => expect(onSave).toHaveBeenCalled());
      expect(saved(onSave).named("fillText")).toHaveLength(1);
    });

    it("puts the text typed so far on the picture when Done is chosen", async () => {
      const { onSave } = setup();
      const box = await openText();
      await userEvent.type(box, "Last words");
      await done();
      await waitFor(() => expect(onSave).toHaveBeenCalled());
      expect(saved(onSave).named("fillText")[0]?.args[0]).toBe("Last words");
    });

    it("drops the text with Esc and leaves the editor open", async () => {
      const { onSave, onCancel } = setup();
      const box = await openText();
      await userEvent.type(box, "Never mind");
      await userEvent.keyboard("{Escape}");
      expect(screen.queryByRole("textbox")).toBeNull();
      expect(onCancel).not.toHaveBeenCalled();
      expect(screen.getByRole("dialog")).toBeInTheDocument();
      await done();
      await waitFor(() => expect(onSave).toHaveBeenCalled());
      expect(saved(onSave).named("fillText")).toHaveLength(0);
    });

    it("adds nothing for a text of spaces", async () => {
      const { onSave } = setup();
      const box = await openText();
      await userEvent.type(box, "   {Enter}");
      await done();
      await waitFor(() => expect(onSave).toHaveBeenCalled());
      expect(saved(onSave).named("fillText")).toHaveLength(0);
    });
  });

  describe("with the keyboard", () => {
    function stage() {
      return screen.getByRole("group", { name: "Picture to draw on" });
    }

    it("describes how to draw with the keys", () => {
      setup();
      expect(stage()).toHaveAccessibleDescription(
        DEFAULT_IMAGE_MARKUP_EDITOR_LABELS.canvasHelp
      );
    });

    it("draws a rectangle: Enter, arrow keys, Enter", async () => {
      const { onSave } = setup();
      act(() => stage().focus());
      // The cross starts in the middle (400, 300); an arrow key moves it 8 pixels (1% of the long side).
      await userEvent.keyboard("{Enter}");
      await userEvent.keyboard("{ArrowRight>5/}{ArrowDown>5/}");
      await userEvent.keyboard("{Enter}");
      await done();
      await waitFor(() => expect(onSave).toHaveBeenCalled());
      expect(saved(onSave).named("rect").map((call) => call.args)).toContainEqual([
        400, 300, 40, 40,
      ]);
    });

    it("moves five times as far with Shift", async () => {
      const { onSave } = setup();
      act(() => stage().focus());
      await userEvent.keyboard("{Enter}");
      await userEvent.keyboard("{Shift>}{ArrowRight}{ArrowDown}{/Shift}");
      await userEvent.keyboard("{Enter}");
      await done();
      await waitFor(() => expect(onSave).toHaveBeenCalled());
      expect(saved(onSave).named("rect").map((call) => call.args)).toContainEqual([
        400, 300, 40, 40,
      ]);
    });

    it("drops a shape that was started with Esc, and leaves the editor open", async () => {
      const { onSave, onCancel } = setup();
      act(() => stage().focus());
      // Start at the middle, move right, then Esc: the start is dropped but the cross stays where it is.
      await userEvent.keyboard("{Enter}{ArrowRight>5/}{Escape}");
      expect(onCancel).not.toHaveBeenCalled();
      expect(screen.getByRole("dialog")).toBeInTheDocument();
      // Had the start been kept, this Enter would finish a 40 × 40 rectangle from the middle.
      await userEvent.keyboard("{ArrowDown>5/}{Enter}");
      await done();
      await waitFor(() => expect(onSave).toHaveBeenCalled());
      expect(saved(onSave).named("rect")).toHaveLength(0);
    });

    it("Ctrl+Z drops a shape that was only started, and leaves the one before it", async () => {
      const { onSave } = setup();
      drag([50, 50], [150, 150]);
      act(() => stage().focus());
      // The start of a second shape, then undo: only the start goes.
      await userEvent.keyboard("{Enter}");
      await userEvent.keyboard("{Control>}z{/Control}");
      expect(screen.getByRole("button", { name: "Undo" })).toBeEnabled();
      await done();
      await waitFor(() => expect(onSave).toHaveBeenCalled());
      expect(saved(onSave).named("rect")).toHaveLength(1);
    });

    it("opens a text box at the cross for the Text tool", async () => {
      setup();
      await chooseTool("Text");
      act(() => stage().focus());
      await userEvent.keyboard("{ArrowRight}{Enter}");
      expect(
        await screen.findByRole("textbox", { name: "Text on the picture" })
      ).toBeInTheDocument();
    });
  });

  describe("leaving", () => {
    it("Cancel leaves the picture alone", async () => {
      const { onSave, onCancel } = setup();
      drag([10, 10], [100, 100]);
      await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
      expect(onCancel).toHaveBeenCalledTimes(1);
      expect(onSave).not.toHaveBeenCalled();
    });

    it("Esc leaves the picture alone", async () => {
      const { onSave, onCancel } = setup();
      await userEvent.keyboard("{Escape}");
      expect(onCancel).toHaveBeenCalledTimes(1);
      expect(onSave).not.toHaveBeenCalled();
    });

    it("a click outside does not close it", async () => {
      const { onCancel } = setup();
      // Radix starts listening for an outside press a moment after it opens; a press sooner than that proves nothing.
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 50));
      });
      // The dialog makes the page behind it inert, so the click is sent straight to the page.
      fireEvent.pointerDown(document.body);
      fireEvent.click(document.body);
      expect(onCancel).not.toHaveBeenCalled();
      expect(screen.getByRole("dialog")).toBeInTheDocument();
    });
  });

  describe("saving", () => {
    it("is busy while it saves, and stops the person leaving or drawing", async () => {
      let finish: () => void = () => {};
      const { onSave, onCancel } = setup({});
      onSave.mockImplementation(
        () => new Promise<void>((resolve) => (finish = resolve))
      );
      await done();
      const busy = await screen.findByRole("button", { name: "Saving…" });
      expect(busy).toBeDisabled();
      expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
      await userEvent.keyboard("{Escape}");
      expect(onCancel).not.toHaveBeenCalled();
      await act(async () => finish());
      await waitFor(() =>
        expect(screen.queryByRole("button", { name: "Saving…" })).toBeNull()
      );
    });

    it("keeps the drawing and says so when saving fails, and saves it again on a retry", async () => {
      const { onSave } = setup({});
      onSave.mockRejectedValueOnce(new Error("too big"));
      drag([10, 10], [100, 100]);
      await done();
      expect(await screen.findByRole("alert")).toHaveTextContent(
        DEFAULT_IMAGE_MARKUP_EDITOR_LABELS.saveFailed
      );
      onSave.mockResolvedValue(undefined);
      await done();
      await waitFor(() => expect(onSave).toHaveBeenCalledTimes(2));
      expect(saved(onSave, 1).named("rect")).toHaveLength(1);
    });

    it("shows the failure text it is given", async () => {
      const { onSave } = setup({ labels: { saveFailed: "Kaydedilemedi." } });
      onSave.mockRejectedValueOnce(new Error("no"));
      await done();
      expect(await screen.findByRole("alert")).toHaveTextContent("Kaydedilemedi.");
    });
  });

  describe("on a narrow screen", () => {
    beforeEach(() => viewport.setWidth(400));

    it("shows the title in a bar with Cancel and Done, and keeps every tool", () => {
      setup();
      const title = screen.getByText("Draw on image");
      expect(title).not.toHaveClass("sr-only");
      expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Done" })).toBeInTheDocument();
      expect(screen.getAllByRole("radio")).toHaveLength(6 + DEFAULT_MARKUP_COLORS.length);
    });

    it("draws the same way", async () => {
      const { onSave } = setup();
      drag([100, 100], [300, 200]);
      await done();
      await waitFor(() => expect(onSave).toHaveBeenCalled());
      expect(saved(onSave).named("rect").map((call) => call.args)).toContainEqual([
        200, 200, 400, 200,
      ]);
    });
  });

  it("keeps the title for screen readers only on a wide screen", () => {
    setup();
    expect(screen.getByText("Draw on image")).toHaveClass("sr-only");
  });
});
