import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Webcam, type WebcamProps } from "../custom/webcam";

// The shared camera manager is replaced with one stable stream that is ready at once.
jest.mock("../custom/camera-stream", () => {
  const camera = { stream: {}, status: "ready" };
  return { useCameraStream: () => camera };
});

class FakeMediaRecorder {
  static throwOnCreate: Error | null = null;

  ondataavailable: ((event: { data: Blob }) => void) | null = null;

  onstop: (() => void) | null = null;

  constructor() {
    if (FakeMediaRecorder.throwOnCreate) throw FakeMediaRecorder.throwOnCreate;
  }

  start() {}

  stop() {
    this.onstop?.();
  }
}

const restorers: (() => void)[] = [];

function stubGetter(proto: object, key: string, value: unknown) {
  const original = Object.getOwnPropertyDescriptor(proto, key);
  Object.defineProperty(proto, key, { configurable: true, get: () => value });
  restorers.push(() => {
    if (original) Object.defineProperty(proto, key, original);
  });
}

beforeEach(() => {
  // jsdom has no frames: report a playing 640x480 video so the webcam becomes ready.
  stubGetter(HTMLMediaElement.prototype, "readyState", 4);
  stubGetter(HTMLVideoElement.prototype, "videoWidth", 640);
  stubGetter(HTMLVideoElement.prototype, "videoHeight", 480);
  jest
    .spyOn(HTMLMediaElement.prototype, "play")
    .mockImplementation(() => Promise.resolve());
  FakeMediaRecorder.throwOnCreate = null;
  (globalThis as { MediaRecorder?: unknown }).MediaRecorder = FakeMediaRecorder;
});

afterEach(() => {
  while (restorers.length) restorers.pop()?.();
  jest.restoreAllMocks();
  delete (globalThis as { MediaRecorder?: unknown }).MediaRecorder;
});

function renderWebcam(props: Partial<WebcamProps> = {}) {
  return render(
    <Webcam
      videoRecording={{ hasInterface: true }}
      autoCapture={{ hasInterface: true, captureInterval: 60 }}
      videoCheckInterval={5}
      {...props}
    />
  );
}

async function readyButton(name: string) {
  const button = screen.getByRole("button", { name });
  await waitFor(() => expect(button).toBeEnabled());
  return button;
}

describe("Webcam button names", () => {
  it("names the recording and pause buttons with the English defaults", async () => {
    const user = userEvent.setup();
    renderWebcam();

    await user.click(await readyButton("Start Recording"));
    expect(
      screen.getByRole("button", { name: "Stop Recording" })
    ).toBeInTheDocument();

    await user.click(await readyButton("Start Auto Capture"));
    expect(
      screen.getByRole("button", { name: "Stop Auto Capture" })
    ).toBeInTheDocument();
  });

  it("names them with the labels passed in", async () => {
    const user = userEvent.setup();
    renderWebcam({
      labels: {
        startRecording: "Record",
        stopRecording: "End recording",
        startAutoCapture: "Auto",
        stopAutoCapture: "Pause auto",
      },
    });

    await user.click(await readyButton("Record"));
    expect(
      screen.getByRole("button", { name: "End recording" })
    ).toBeInTheDocument();

    await user.click(await readyButton("Auto"));
    expect(
      screen.getByRole("button", { name: "Pause auto" })
    ).toBeInTheDocument();
  });

  it("keeps the English default when a label is passed as undefined", async () => {
    renderWebcam({
      labels: { startRecording: undefined, startAutoCapture: undefined },
    });

    expect(await readyButton("Start Recording")).toBeInTheDocument();
    expect(await readyButton("Start Auto Capture")).toBeInTheDocument();
  });
});

describe("Webcam captured image and errors", () => {
  const image = "data:image/jpeg;base64,AAAA";

  it("gives the captured image an English alt by default", () => {
    renderWebcam({ showCapturedImage: true, capturedImage: image });
    expect(screen.getByRole("img", { name: "Captured" })).toBeInTheDocument();
  });

  it("takes the captured image alt from the labels", () => {
    renderWebcam({
      showCapturedImage: true,
      capturedImage: image,
      labels: { capturedImageAlt: "Last photo" },
    });
    expect(screen.getByRole("img", { name: "Last photo" })).toBeInTheDocument();
  });

  it("prefixes the recording error with the recordingFailed label", async () => {
    const user = userEvent.setup();
    const onError = jest.fn();
    FakeMediaRecorder.throwOnCreate = new Error("boom");
    renderWebcam({
      callbacks: { onError },
      labels: { recordingFailed: "Recording could not start" },
    });

    await user.click(await readyButton("Start Recording"));
    expect(onError).toHaveBeenCalledWith(
      "Recording could not start: Error: boom"
    );
  });

  it("uses the English recording error prefix by default", async () => {
    const user = userEvent.setup();
    const onError = jest.fn();
    FakeMediaRecorder.throwOnCreate = new Error("boom");
    renderWebcam({ callbacks: { onError } });

    await user.click(await readyButton("Start Recording"));
    expect(onError).toHaveBeenCalledWith(
      "Failed to start video recording: Error: boom"
    );
  });
});
