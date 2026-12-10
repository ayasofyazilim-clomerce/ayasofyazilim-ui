import { render, screen } from "@testing-library/react";
import { createRef } from "react";
import * as cameraStream from "../custom/camera-stream";
import {
  CameraSurface,
  type CameraSurfaceLabels,
  type UseCameraStreamResult,
} from "../custom/camera-stream";
import { BarcodeCameraScanner } from "../custom/barcode-camera-scanner";
import { CreditCardScanner } from "../custom/credit-card-scanner";
import { MrzCameraScanner } from "../custom/mrz-camera-scanner";

// A ready camera with two devices and a torch, but no stream: the selector and
// the torch render, and the scanners' decode loops (which need a stream) stay off.
const READY_CAMERA: UseCameraStreamResult = {
  stream: null,
  streamId: 1,
  status: "ready",
  cameras: [
    { deviceId: "back", rawLabel: "", facingMode: "environment" },
    { deviceId: "front", rawLabel: "", facingMode: "user" },
  ],
  activeDeviceId: "back",
  facingMode: "environment",
  torchSupported: true,
  torchOn: false,
  selectCamera: jest.fn(),
  toggleTorch: jest.fn(),
  retry: jest.fn(),
};

const SURFACE_LABELS: CameraSurfaceLabels = {
  requesting: "Requesting camera access…",
  permissionDenied: "Camera access was denied.",
  noCamera: "No camera found on this device.",
  backCamera: "Back Camera",
  frontCamera: "Front Camera",
  camera: "Camera",
  torch: "Toggle flashlight",
  retry: "Try again",
};

function renderSurface(
  labels: CameraSurfaceLabels,
  debugLogs?: cameraStream.CameraDebugEntry[]
) {
  return render(
    <CameraSurface
      camera={READY_CAMERA}
      videoRef={createRef<HTMLVideoElement>()}
      labels={labels}
      testIdPrefix="surface"
      debugLogs={debugLogs}
      onClearDebugLogs={jest.fn()}
    />
  );
}

describe("CameraSurface labels", () => {
  it("names the camera selector in English by default", () => {
    renderSurface(SURFACE_LABELS);
    expect(
      screen.getByRole("combobox", { name: "Select camera" })
    ).toBeTruthy();
  });

  it("names the camera selector with labels.selectCamera", () => {
    renderSurface({ ...SURFACE_LABELS, selectCamera: "Kamera seç" });
    expect(screen.getByRole("combobox", { name: "Kamera seç" })).toBeTruthy();
  });

  it("shows the debug log texts in English by default", () => {
    renderSurface(SURFACE_LABELS, []);
    expect(screen.getByText("Scanner debug · 0")).toBeTruthy();
    expect(screen.getByRole("button", { name: "clear" })).toBeTruthy();
    expect(screen.getByText("Waiting for events…")).toBeTruthy();
  });

  it("shows the debug log texts passed in labels", () => {
    renderSurface(
      {
        ...SURFACE_LABELS,
        debugTitle: "Tarayıcı günlüğü",
        debugClear: "temizle",
        debugWaiting: "Olaylar bekleniyor…",
      },
      []
    );
    expect(screen.getByText("Tarayıcı günlüğü · 0")).toBeTruthy();
    expect(screen.getByRole("button", { name: "temizle" })).toBeTruthy();
    expect(screen.getByText("Olaylar bekleniyor…")).toBeTruthy();
  });
});

describe.each([
  [
    "BarcodeCameraScanner",
    (labels: Record<string, string | undefined>) => (
      <BarcodeCameraScanner onScan={jest.fn()} labels={labels} />
    ),
  ],
  [
    "CreditCardScanner",
    (labels: Record<string, string | undefined>) => (
      <CreditCardScanner onScan={jest.fn()} labels={labels} />
    ),
  ],
  [
    "MrzCameraScanner",
    (labels: Record<string, string | undefined>) => (
      <MrzCameraScanner onCapture={jest.fn()} labels={labels} />
    ),
  ],
])("%s labels", (_name, renderScanner) => {
  beforeEach(() => {
    jest.spyOn(cameraStream, "useCameraStream").mockReturnValue(READY_CAMERA);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("names the camera switcher with labels.selectCamera", () => {
    render(renderScanner({ selectCamera: "Kamera seç" }));
    expect(screen.getByRole("combobox", { name: "Kamera seç" })).toBeTruthy();
  });

  it("names the camera switcher in English by default", () => {
    render(renderScanner({}));
    expect(
      screen.getByRole("combobox", { name: "Select camera" })
    ).toBeTruthy();
  });

  it("keeps the English default for a label passed as undefined", () => {
    render(renderScanner({ torch: undefined, selectCamera: undefined }));
    expect(
      screen.getByRole("button", { name: "Toggle flashlight" })
    ).toBeTruthy();
    expect(
      screen.getByRole("combobox", { name: "Select camera" })
    ).toBeTruthy();
  });
});
