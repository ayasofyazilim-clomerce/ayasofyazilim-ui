import * as React from "react";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import {
  FeedbackLauncher,
  type FeedbackLauncherProps,
} from "@ayasofyazilim-clomerce/ui/custom/feedback-launcher";
import {
  createDrawAction,
  createSnipTool,
} from "@ayasofyazilim-clomerce/ui/custom/feedback-image-tools";
import type { ImageMarkupEditorProps } from "@ayasofyazilim-clomerce/ui/custom/image-markup-editor";
import type { ScreenSnipProps } from "@ayasofyazilim-clomerce/ui/custom/screen-snip";
import { installCanvasStub } from "./helpers/canvas-test-kit";

/**
 * The two tools are glue between the launcher, the browser's screen capture and two overlays. The overlays have their
 * own tests, so here they are replaced by buttons that finish them in one way or another; what is tested is what the
 * launcher ends up with, and the order things happen in.
 */

jest.setTimeout(30000);

// jest.mock factories may only use variables named `mock…`.
let mockSnip: ScreenSnipProps | undefined;
let mockEditor: ImageMarkupEditorProps | undefined;
const mockFrameFromStream = jest.fn();
const mockLoadImage = jest.fn();

function mockCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

jest.mock("@ayasofyazilim-clomerce/ui/custom/screen-snip", () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const React = require("react") as typeof import("react");
  return {
    ScreenSnip: (props: ScreenSnipProps) => {
      mockSnip = props;
      return React.createElement(
        "div",
        { "data-testid": "snip" },
        React.createElement(
          "button",
          {
            onClick: () =>
              props.onDone({ canvas: mockCanvas(400, 200), action: "use" }),
          },
          "Mock use"
        ),
        React.createElement(
          "button",
          {
            onClick: () =>
              props.onDone({ canvas: mockCanvas(400, 200), action: "draw" }),
          },
          "Mock draw"
        ),
        React.createElement(
          "button",
          { onClick: () => props.onDone(null) },
          "Mock snip cancel"
        )
      );
    },
  };
});

jest.mock("@ayasofyazilim-clomerce/ui/custom/image-markup-editor", () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const React = require("react") as typeof import("react");
  return {
    ImageMarkupEditor: (props: ImageMarkupEditorProps) => {
      const [failed, setFailed] = React.useState(false);
      mockEditor = props;
      return React.createElement(
        "div",
        { "data-testid": "editor" },
        React.createElement(
          "button",
          {
            onClick: async () => {
              try {
                await props.onSave(mockCanvas(props.source.width, props.source.height));
              } catch {
                setFailed(true);
              }
            },
          },
          "Mock save"
        ),
        React.createElement(
          "button",
          { onClick: props.onCancel },
          "Mock editor cancel"
        ),
        failed ? React.createElement("p", null, "Mock save failed") : null
      );
    },
  };
});

jest.mock("@ayasofyazilim-clomerce/ui/lib/screen-capture", () => ({
  ...jest.requireActual("@ayasofyazilim-clomerce/ui/lib/screen-capture"),
  frameFromStream: (...args: unknown[]) => mockFrameFromStream(...args),
}));

jest.mock("@ayasofyazilim-clomerce/ui/lib/load-image", () => ({
  ...jest.requireActual("@ayasofyazilim-clomerce/ui/lib/load-image"),
  loadImage: (...args: unknown[]) => mockLoadImage(...args),
}));

const getDisplayMedia = jest.fn();
const STREAM = { getTracks: () => [] } as unknown as MediaStream;

/** What `toBlob` was asked for, and how big a picture it makes (by default 100 bytes, whatever the canvas). */
let toBlobCalls: { type: string; width: number }[] = [];
let blobBytes: (canvas: HTMLCanvasElement) => number = () => 100;

let canvasStub: ReturnType<typeof installCanvasStub>;
let originalToBlob: typeof HTMLCanvasElement.prototype.toBlob;
let urlSeed = 0;

beforeEach(() => {
  mockSnip = undefined;
  mockEditor = undefined;
  toBlobCalls = [];
  blobBytes = () => 100;
  urlSeed = 0;
  canvasStub = installCanvasStub();
  originalToBlob = HTMLCanvasElement.prototype.toBlob;
  HTMLCanvasElement.prototype.toBlob = function (
    this: HTMLCanvasElement,
    callback: BlobCallback,
    type = "image/png"
  ) {
    toBlobCalls.push({ type, width: this.width });
    callback(new Blob([new Uint8Array(blobBytes(this))], { type }));
  };
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getDisplayMedia },
  });
  getDisplayMedia.mockReset().mockResolvedValue(STREAM);
  mockFrameFromStream.mockReset().mockResolvedValue(mockCanvas(1600, 900));
  mockLoadImage.mockReset();
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
    addListener: jest.fn(),
    removeListener: jest.fn(),
    dispatchEvent: jest.fn(),
  })) as unknown as typeof window.matchMedia;
  URL.createObjectURL = jest.fn(() => `blob:preview-${++urlSeed}`);
  URL.revokeObjectURL = jest.fn();
});

afterEach(() => {
  canvasStub.restore();
  HTMLCanvasElement.prototype.toBlob = originalToBlob;
  // An overlay a test left open sits outside the rendered tree, so the next test would find its buttons too.
  document
    .querySelectorAll("[data-slot='mounted-overlay']")
    .forEach((overlay) => overlay.remove());
});

function image(name: string, type = "image/png"): File {
  return new File(["x"], name, { type });
}

function setup(props: Partial<FeedbackLauncherProps> = {}) {
  const user = userEvent.setup({ applyAccept: false, delay: null });
  const view = render(<FeedbackLauncher onSubmit={jest.fn()} {...props} />);
  return { user, ...view };
}

async function openPanel(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "Send feedback" }));
  await screen.findByRole("dialog");
}

async function addByPicker(
  user: ReturnType<typeof userEvent.setup>,
  ...files: File[]
) {
  const input = document.querySelector<HTMLInputElement>(
    "[data-slot='feedback-launcher-file-input']"
  ) as HTMLInputElement;
  await user.upload(input, files);
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

function thumbnails() {
  const strip = screen.queryByRole("list", { name: "Attachments" });
  return within(strip ?? document.body)
    .queryAllByRole("img")
    .map((img) => img.getAttribute("alt"));
}

const SNIP_NAME = /^screenshot-\d{8}-\d{6}\.png$/;

describe("createSnipTool", () => {
  it("has the id and the label of a toolbar button, and takes both from the options", () => {
    expect(createSnipTool()).toMatchObject({ id: "snip", label: "Snip" });
    expect(createSnipTool({ id: "capture", label: "Kes" })).toMatchObject({
      id: "capture",
      label: "Kes",
    });
  });

  it("opens the browser's picker and hides the panel before anything is awaited, in the click itself", async () => {
    const { user } = setup({ attachmentTools: [createSnipTool()] });
    await openPanel(user);
    fireEvent.click(screen.getByRole("button", { name: "Snip" }));
    // No `await` since the click: a browser lets a page share a screen only from a click that has not yielded.
    expect(getDisplayMedia).toHaveBeenCalledTimes(1);
    expect(
      screen.queryByRole("button", { name: "Send feedback" })
    ).not.toBeInTheDocument();
    await waitFor(() => expect(mockSnip).toBeDefined());
    await user.click(
      await screen.findByRole("button", { name: "Mock snip cancel" })
    );
  });

  it("adds nothing when the picker is closed, brings the panel back with the cursor in the text box and says nothing is wrong", async () => {
    getDisplayMedia.mockRejectedValue(
      new DOMException("closed", "NotAllowedError")
    );
    const { user } = setup({ attachmentTools: [createSnipTool()] });
    await openPanel(user);
    await user.click(screen.getByRole("button", { name: "Snip" }));
    expect(
      await screen.findByRole("button", { name: "Send feedback" })
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.getByRole("textbox", { name: /what happened/i })
      ).toHaveFocus()
    );
    expect(thumbnails()).toEqual([]);
    expect(screen.queryByText(/did not work/)).not.toBeInTheDocument();
    expect(mockFrameFromStream).not.toHaveBeenCalled();
  });

  // `AbortError` is what a browser throws for a failure no other name fits, so it is shown, not taken for a cancel.
  it.each(["NotFoundError", "AbortError"])(
    "says so when the capture fails for another reason (%s), and brings the panel back with the cursor in the text box",
    async (name) => {
      getDisplayMedia.mockRejectedValue(new DOMException("none", name));
      const { user } = setup({ attachmentTools: [createSnipTool()] });
      await openPanel(user);
      await user.click(screen.getByRole("button", { name: "Snip" }));
      expect(
        await screen.findByText("Snip did not work. Try again.")
      ).toBeInTheDocument();
      await waitFor(() =>
        expect(
          screen.getByRole("textbox", { name: /what happened/i })
        ).toHaveFocus()
      );
      expect(thumbnails()).toEqual([]);
      expect(mockFrameFromStream).not.toHaveBeenCalled();
    }
  );

  it("puts the chosen area in the strip as a PNG named after the time, when it is used as it is", async () => {
    const { user } = setup({ attachmentTools: [createSnipTool()] });
    await openPanel(user);
    await user.click(screen.getByRole("button", { name: "Snip" }));
    await user.click(await screen.findByRole("button", { name: "Mock use" }));
    await waitFor(() => expect(thumbnails()).toHaveLength(1));
    expect(thumbnails()[0]).toMatch(SNIP_NAME);
    expect(toBlobCalls[0]?.type).toBe("image/png");
    // The panel is back with the picture in it.
    expect(screen.getByText("1/5 images")).toBeInTheDocument();
  });

  it("gives the overlay the frame it took, and its labels", async () => {
    const frame = mockCanvas(1600, 900);
    mockFrameFromStream.mockResolvedValue(frame);
    const snipLabels = { title: "Alan seç" };
    const { user } = setup({
      attachmentTools: [createSnipTool({ snipLabels })],
    });
    await openPanel(user);
    await user.click(screen.getByRole("button", { name: "Snip" }));
    await screen.findByTestId("snip");
    expect(mockSnip?.frame).toBe(frame);
    expect(mockSnip?.labels).toBe(snipLabels);
    expect(mockSnip?.allowDraw).toBe(true);
    expect(mockFrameFromStream).toHaveBeenCalledWith(STREAM, undefined);
  });

  it("adds nothing when the overlay is cancelled", async () => {
    const { user } = setup({ attachmentTools: [createSnipTool()] });
    await openPanel(user);
    await user.click(screen.getByRole("button", { name: "Snip" }));
    await user.click(
      await screen.findByRole("button", { name: "Mock snip cancel" })
    );
    expect(
      await screen.findByRole("button", { name: "Send feedback" })
    ).toBeInTheDocument();
    expect(thumbnails()).toEqual([]);
  });

  it("opens the chosen area in the editor for Draw on it, and keeps what is drawn", async () => {
    const editorLabels = { title: "Çiz" };
    const colors = [{ value: "#00ff00", label: "Green" }];
    const tools = ["pen", "hide"] as const;
    const { user } = setup({
      attachmentTools: [
        createSnipTool({ editorLabels, colors, tools, breakpoint: 600 }),
      ],
    });
    await openPanel(user);
    await user.click(screen.getByRole("button", { name: "Snip" }));
    await user.click(await screen.findByRole("button", { name: "Mock draw" }));
    await user.click(await screen.findByRole("button", { name: "Mock save" }));
    await waitFor(() => expect(thumbnails()).toHaveLength(1));
    expect(thumbnails()[0]).toMatch(SNIP_NAME);
    // The editor drew on the 400 × 200 area, with the app's texts, tools and colours.
    expect(mockEditor?.source).toMatchObject({ width: 400, height: 200 });
    expect(mockEditor?.labels).toBe(editorLabels);
    expect(mockEditor?.colors).toBe(colors);
    expect(mockEditor?.tools).toBe(tools);
    expect(mockEditor?.breakpoint).toBe(600);
    // Exactly one picture: the area is not also added as it was.
    expect(screen.getByText("1/5 images")).toBeInTheDocument();
  });

  it("makes a chosen area smaller before the editor opens it when it is bigger than maxWorkingSize", async () => {
    const { user } = setup({
      attachmentTools: [createSnipTool({ maxWorkingSize: 100 })],
    });
    await openPanel(user);
    await user.click(screen.getByRole("button", { name: "Snip" }));
    await user.click(await screen.findByRole("button", { name: "Mock draw" }));
    await screen.findByTestId("editor");
    // 400 × 200 on the long side 100 is 100 × 50, the same shape.
    expect(mockEditor?.source).toMatchObject({ width: 100, height: 50 });
  });

  it("gives the screen's picture back as soon as the area is chosen, and the area when the file is made", async () => {
    const frame = mockCanvas(1600, 900);
    mockFrameFromStream.mockResolvedValue(frame);
    const { user } = setup({ attachmentTools: [createSnipTool()] });
    await openPanel(user);
    await user.click(screen.getByRole("button", { name: "Snip" }));
    await user.click(await screen.findByRole("button", { name: "Mock use" }));
    await waitFor(() => expect(thumbnails()).toHaveLength(1));
    expect([frame.width, frame.height]).toEqual([0, 0]);
  });

  it("adds nothing when the editor is cancelled after Draw on it", async () => {
    const { user } = setup({ attachmentTools: [createSnipTool()] });
    await openPanel(user);
    await user.click(screen.getByRole("button", { name: "Snip" }));
    await user.click(await screen.findByRole("button", { name: "Mock draw" }));
    await user.click(
      await screen.findByRole("button", { name: "Mock editor cancel" })
    );
    expect(
      await screen.findByRole("button", { name: "Send feedback" })
    ).toBeInTheDocument();
    expect(thumbnails()).toEqual([]);
  });

  it("makes a picture that fits the app's size limit, smaller if it has to", async () => {
    // 1 byte for every 50 pixels: a 400 × 200 area is 1600 bytes, and a quarter of it less than 1000.
    blobBytes = (canvas) => Math.ceil((canvas.width * canvas.height) / 50);
    const { user } = setup({
      attachmentTools: [createSnipTool({ maxBytes: 1000 })],
      maxImageBytes: 1000,
    });
    await openPanel(user);
    await user.click(screen.getByRole("button", { name: "Snip" }));
    await user.click(await screen.findByRole("button", { name: "Mock use" }));
    await waitFor(() => expect(thumbnails()).toHaveLength(1));
    expect(screen.queryByText(/is larger than/)).not.toBeInTheDocument();
    // It tried the full size first, and a smaller picture after.
    expect(toBlobCalls[0]?.width).toBe(400);
    expect(toBlobCalls.some((call) => call.width < 400)).toBe(true);
  });

  it("reports a picture that cannot fit in the editor, with the drawing kept, instead of losing it", async () => {
    blobBytes = () => 5000;
    const { user } = setup({
      attachmentTools: [createSnipTool({ maxBytes: 100 })],
    });
    await openPanel(user);
    await user.click(screen.getByRole("button", { name: "Snip" }));
    await user.click(await screen.findByRole("button", { name: "Mock draw" }));
    await user.click(await screen.findByRole("button", { name: "Mock save" }));
    expect(await screen.findByText("Mock save failed")).toBeInTheDocument();
    // The editor is still open for another try, and nothing was added.
    expect(screen.getByTestId("editor")).toBeInTheDocument();
    expect(thumbnails()).toEqual([]);
  });
});

describe("createDrawAction", () => {
  function loaded(width = 300, height = 200) {
    const close = jest.fn();
    mockLoadImage.mockResolvedValue({
      image: mockCanvas(width, height),
      width,
      height,
      close,
    });
    return close;
  }

  async function withOneImage(
    options = {},
    file = image("shot.png"),
    props: Partial<FeedbackLauncherProps> = {}
  ) {
    const view = setup({
      attachmentActions: [createDrawAction(options)],
      ...props,
    });
    await openPanel(view.user);
    await addByPicker(view.user, file);
    return { ...view, file };
  }

  it("has the id and the label of a thumbnail button, and takes both from the options", () => {
    expect(createDrawAction()).toMatchObject({ id: "draw", label: "Draw" });
    expect(createDrawAction({ id: "markup", label: "Çiz" })).toMatchObject({
      id: "markup",
      label: "Çiz",
    });
  });

  it("opens the picture in the editor with the panel out of the way, and brings the panel back", async () => {
    loaded();
    const { user, file } = await withOneImage();
    await user.click(screen.getByRole("button", { name: "Draw: shot.png" }));
    await screen.findByTestId("editor");
    expect(
      screen.queryByRole("button", { name: "Send feedback" })
    ).not.toBeInTheDocument();
    expect(mockLoadImage).toHaveBeenCalledWith(file, 4096);
    expect(mockEditor?.source).toMatchObject({ width: 300, height: 200 });
    await user.click(screen.getByRole("button", { name: "Mock editor cancel" }));
    expect(
      await screen.findByRole("button", { name: "Send feedback" })
    ).toBeInTheDocument();
  });

  it("replaces the picture with the drawn one, in the same type, with -edited in its name", async () => {
    const close = loaded();
    const { user } = await withOneImage({}, image("photo.jpg", "image/jpeg"));
    await user.click(screen.getByRole("button", { name: "Draw: photo.jpg" }));
    await user.click(await screen.findByRole("button", { name: "Mock save" }));
    await waitFor(() => expect(thumbnails()).toEqual(["photo-edited.jpg"]));
    expect(toBlobCalls[0]?.type).toBe("image/jpeg");
    expect(screen.getByText("1/5 images")).toBeInTheDocument();
    expect(close).toHaveBeenCalled();
  });

  it("keeps the original when the editor is cancelled, and frees the picture it opened", async () => {
    const close = loaded();
    const { user } = await withOneImage();
    await user.click(screen.getByRole("button", { name: "Draw: shot.png" }));
    await user.click(await screen.findByRole("button", { name: "Mock editor cancel" }));
    await waitFor(() => expect(close).toHaveBeenCalled());
    expect(thumbnails()).toEqual(["shot.png"]);
  });

  it("passes the app's texts, tools, colours and breakpoint to the editor", async () => {
    loaded();
    const editorLabels = { title: "Çiz" };
    const colors = [{ value: "#00ff00", label: "Green" }];
    const { user } = await withOneImage({
      editorLabels,
      colors,
      tools: ["arrow"],
      breakpoint: 500,
    });
    await user.click(screen.getByRole("button", { name: "Draw: shot.png" }));
    await screen.findByTestId("editor");
    expect(mockEditor?.labels).toBe(editorLabels);
    expect(mockEditor?.colors).toBe(colors);
    expect(mockEditor?.tools).toEqual(["arrow"]);
    expect(mockEditor?.breakpoint).toBe(500);
  });

  it("opens a large picture at the working size it is given, and names the edit with the suffix it is given", async () => {
    loaded();
    const { user } = await withOneImage({
      maxWorkingSize: 2048,
      editedSuffix: "-drawn",
    });
    await user.click(screen.getByRole("button", { name: "Draw: shot.png" }));
    await user.click(await screen.findByRole("button", { name: "Mock save" }));
    await waitFor(() => expect(thumbnails()).toEqual(["shot-drawn.png"]));
    expect(mockLoadImage).toHaveBeenCalledWith(expect.any(File), 2048);
  });

  it("re-encodes under the limit, and says in the editor when it cannot", async () => {
    loaded();
    blobBytes = () => 5000;
    const { user } = await withOneImage({ maxBytes: 100 });
    await user.click(screen.getByRole("button", { name: "Draw: shot.png" }));
    await user.click(await screen.findByRole("button", { name: "Mock save" }));
    expect(await screen.findByText("Mock save failed")).toBeInTheDocument();
    expect(screen.getByTestId("editor")).toBeInTheDocument();
    expect(thumbnails()).toEqual([]);
  });

  it("says so, and keeps the original, when the file cannot be opened as a picture", async () => {
    mockLoadImage.mockRejectedValue(new Error("not an image"));
    const { user } = await withOneImage();
    await user.click(screen.getByRole("button", { name: "Draw: shot.png" }));
    expect(
      await screen.findByText("Draw did not work. Try again.")
    ).toBeInTheDocument();
    expect(thumbnails()).toEqual(["shot.png"]);
    expect(mockEditor).toBeUndefined();
  });
});
