/**
 * The overlays are heavy (a dialog, the drawing editor) and most people never press the buttons, so they are loaded
 * when a tool runs, not when it is made. Here they are replaced by modules that count how often they are loaded.
 * `jest.resetModules` gives each test a registry in which nothing has been loaded yet.
 */

// jest.mock factories may only use variables named `mock…`.
const mockLoads = { snip: 0, editor: 0 };
const getDisplayMedia = jest.fn();

jest.mock("@ayasofyazilim-clomerce/ui/custom/screen-snip", () => {
  mockLoads.snip += 1;
  return { ScreenSnip: () => null };
});
jest.mock("@ayasofyazilim-clomerce/ui/custom/image-markup-editor", () => {
  mockLoads.editor += 1;
  return { ImageMarkupEditor: () => null };
});

type Tools =
  typeof import("@ayasofyazilim-clomerce/ui/custom/feedback-image-tools");

const noop = () => undefined;
const context = {
  files: [],
  hidePanel: noop,
  showPanel: noop,
  filesLeft: 5,
  details: [],
  textBudget: 4000,
};

beforeEach(() => {
  jest.resetModules();
  mockLoads.snip = 0;
  mockLoads.editor = 0;
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getDisplayMedia },
  });
  // The picker is closed at once: all these tests look at is which modules were asked for.
  getDisplayMedia
    .mockReset()
    .mockRejectedValue(new DOMException("closed", "NotAllowedError"));
});

afterEach(() => {
  // `jest.resetModules` does not forget a `doMock`: a test that mocks a library must not leave it behind.
  jest.dontMock("@ayasofyazilim-clomerce/ui/lib/screen-capture");
  jest.dontMock("@ayasofyazilim-clomerce/ui/lib/mount-overlay");
  jest.dontMock("@ayasofyazilim-clomerce/ui/lib/load-image");
});

function tools(): Tools {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require("@ayasofyazilim-clomerce/ui/custom/feedback-image-tools");
}

describe("the image tools load their overlays lazily", () => {
  it("loads nothing when the tools are made", () => {
    const { createSnipTool, createDrawAction } = tools();
    createSnipTool();
    createDrawAction();
    expect(mockLoads).toEqual({ snip: 0, editor: 0 });
  });

  it("loads the snip overlay and the editor when the snip tool is first used", async () => {
    await tools().createSnipTool().run(context);
    expect(mockLoads).toEqual({ snip: 1, editor: 1 });
  });

  it("loads only the snip overlay when drawing is off", async () => {
    await tools().createSnipTool({ allowDraw: false }).run(context);
    expect(mockLoads).toEqual({ snip: 1, editor: 0 });
  });

  it("frees the whole-screen picture when an overlay module fails to load", async () => {
    const frame = document.createElement("canvas");
    frame.width = 640;
    frame.height = 360;
    jest.doMock("@ayasofyazilim-clomerce/ui/lib/screen-capture", () => ({
      openScreenStream: () => Promise.resolve({}),
      frameFromStream: () => Promise.resolve(frame),
    }));
    jest.doMock("@ayasofyazilim-clomerce/ui/lib/mount-overlay", () => {
      throw new Error("the module did not load");
    });
    await expect(tools().createSnipTool().run(context)).rejects.toThrow(
      "the module did not load"
    );
    // Freed: a canvas that is emptied takes no memory.
    expect([frame.width, frame.height]).toEqual([0, 0]);
  });

  it("loads only the editor when the draw action is first used", async () => {
    const mockLoadImage = jest.fn().mockRejectedValue(new Error("stop here"));
    jest.doMock("@ayasofyazilim-clomerce/ui/lib/load-image", () => ({
      loadImage: mockLoadImage,
      DEFAULT_WORKING_SIZE: 4096,
    }));
    const action = tools().createDrawAction();
    await expect(
      action.run(new File(["x"], "a.png", { type: "image/png" }), context)
    ).rejects.toThrow("stop here");
    expect(mockLoads).toEqual({ snip: 0, editor: 1 });
  });
});
