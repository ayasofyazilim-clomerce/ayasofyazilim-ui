/** @jest-environment jsdom */
import * as React from "react";
import { render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";

import { useScreenCaptureSupported } from "@ayasofyazilim-clomerce/ui/hooks/use-screen-capture-supported";
import {
  frameFromStream,
  grabScreenFrame,
  isScreenCaptureSupported,
  openScreenStream,
  SCREEN_CAPTURE_OPTIONS,
  stopStream,
} from "@ayasofyazilim-clomerce/ui/lib/screen-capture";

function stream() {
  const stop = jest.fn();
  return {
    stop,
    stream: { getTracks: () => [{ stop }, { stop }] } as unknown as MediaStream,
  };
}

function setMediaDevices(value: unknown) {
  Object.defineProperty(navigator, "mediaDevices", {
    value,
    configurable: true,
  });
}

afterEach(() => {
  setMediaDevices(undefined);
  jest.restoreAllMocks();
});

describe("support", () => {
  it("is true where getDisplayMedia exists and false where it does not", () => {
    setMediaDevices(undefined);
    expect(isScreenCaptureSupported()).toBe(false);
    setMediaDevices({});
    expect(isScreenCaptureSupported()).toBe(false);
    setMediaDevices({ getDisplayMedia: jest.fn() });
    expect(isScreenCaptureSupported()).toBe(true);
  });

  it("is false in the server render and the real answer on the client", () => {
    function Probe() {
      return <p>{useScreenCaptureSupported() ? "yes" : "no"}</p>;
    }
    setMediaDevices({ getDisplayMedia: jest.fn() });
    expect(renderToString(<Probe />)).toContain("no");
    render(<Probe />);
    expect(screen.getByText("yes")).toBeInTheDocument();
  });
});

describe("openScreenStream", () => {
  it("calls getDisplayMedia at once, with only ideal sizes, so the click still counts", () => {
    const { stream: made } = stream();
    const getDisplayMedia = jest.fn().mockResolvedValue(made);
    setMediaDevices({ getDisplayMedia });
    const pending = openScreenStream();
    // Nothing has been awaited yet.
    expect(getDisplayMedia).toHaveBeenCalledTimes(1);
    const options = getDisplayMedia.mock.calls[0][0];
    expect(options).toEqual(SCREEN_CAPTURE_OPTIONS);
    expect(options.audio).toBe(false);
    expect(options.selfBrowserSurface).toBe("include");
    expect(JSON.stringify(options.video)).not.toMatch(/"(min|exact)"/);
    return expect(pending).resolves.toBe(made);
  });

  it("resolves null when the person closes the picker or the browser refuses", async () => {
    setMediaDevices({
      getDisplayMedia: jest
        .fn()
        .mockRejectedValue(new DOMException("denied", "NotAllowedError")),
    });
    await expect(openScreenStream()).resolves.toBeNull();
  });

  it("rejects for AbortError, which a browser throws for a failure that no other name fits, so it is not taken for a cancel", async () => {
    setMediaDevices({
      getDisplayMedia: jest
        .fn()
        .mockRejectedValue(new DOMException("stopped", "AbortError")),
    });
    await expect(openScreenStream()).rejects.toMatchObject({
      name: "AbortError",
    });
  });

  it("rejects for anything else, such as a call that was not from a click", async () => {
    setMediaDevices({
      getDisplayMedia: jest
        .fn()
        .mockRejectedValue(new DOMException("no click", "InvalidStateError")),
    });
    await expect(openScreenStream()).rejects.toMatchObject({
      name: "InvalidStateError",
    });
  });

  it("rejects when the call throws at once", async () => {
    setMediaDevices({
      getDisplayMedia: () => {
        throw new TypeError("bad options");
      },
    });
    await expect(openScreenStream()).rejects.toThrow("bad options");
  });
});

describe("frameFromStream", () => {
  function stubVideo(size: { w: number; h: number }, play = () => Promise.resolve()) {
    jest.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(play);
    Object.defineProperty(HTMLVideoElement.prototype, "videoWidth", {
      configurable: true,
      get: () => size.w,
    });
    Object.defineProperty(HTMLVideoElement.prototype, "videoHeight", {
      configurable: true,
      get: () => size.h,
    });
  }

  function stubCanvas() {
    const drawImage = jest.fn();
    jest
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockReturnValue({ drawImage } as unknown as CanvasRenderingContext2D);
    return drawImage;
  }

  it("draws the video's frame at its own size and stops every track", async () => {
    const { stream: made, stop } = stream();
    stubVideo({ w: 1920, h: 1080 });
    const drawImage = stubCanvas();
    const canvas = await frameFromStream(made, { settleMs: 0 });
    expect([canvas.width, canvas.height]).toEqual([1920, 1080]);
    expect(drawImage).toHaveBeenCalledWith(expect.any(HTMLVideoElement), 0, 0, 1920, 1080);
    expect(stop).toHaveBeenCalledTimes(2);
  });

  it("waits for the video frames the browser can count", async () => {
    const { stream: made } = stream();
    stubVideo({ w: 10, h: 10 });
    stubCanvas();
    const request = jest.fn((callback: () => void) => {
      setTimeout(callback, 0);
      return 1;
    });
    (HTMLVideoElement.prototype as unknown as { requestVideoFrameCallback: unknown }).requestVideoFrameCallback =
      request;
    try {
      await frameFromStream(made, { settleMs: 0, frames: 3 });
      expect(request).toHaveBeenCalledTimes(3);
    } finally {
      delete (HTMLVideoElement.prototype as unknown as Record<string, unknown>)
        .requestVideoFrameCallback;
    }
  });

  it("takes the frame anyway when a still picture sends no new frames, instead of failing", async () => {
    const { stream: made, stop } = stream();
    stubVideo({ w: 640, h: 360 });
    const drawImage = stubCanvas();
    // The video never calls back, as a page that is not changing may not.
    const request = jest.fn(() => 1);
    (HTMLVideoElement.prototype as unknown as { requestVideoFrameCallback: unknown }).requestVideoFrameCallback =
      request;
    try {
      const canvas = await frameFromStream(made, {
        settleMs: 0,
        frames: 3,
        frameWaitMs: 30,
      });
      expect([canvas.width, canvas.height]).toEqual([640, 360]);
      expect(drawImage).toHaveBeenCalled();
      expect(stop).toHaveBeenCalledTimes(2);
    } finally {
      delete (HTMLVideoElement.prototype as unknown as Record<string, unknown>)
        .requestVideoFrameCallback;
    }
  });

  it("stops the tracks and rejects when the stream has no picture", async () => {
    const { stream: made, stop } = stream();
    stubVideo({ w: 0, h: 0 });
    stubCanvas();
    await expect(frameFromStream(made, { settleMs: 0 })).rejects.toThrow(
      "no picture"
    );
    expect(stop).toHaveBeenCalled();
  });

  it("gives up when the video never starts", async () => {
    const { stream: made, stop } = stream();
    stubVideo({ w: 10, h: 10 }, () => new Promise(() => {}));
    await expect(
      frameFromStream(made, { settleMs: 0, timeoutMs: 20 })
    ).rejects.toThrow("did not start");
    expect(stop).toHaveBeenCalled();
  });
});

describe("grabScreenFrame", () => {
  it("is null when the person cancels the picker", async () => {
    setMediaDevices({
      getDisplayMedia: jest
        .fn()
        .mockRejectedValue(new DOMException("denied", "NotAllowedError")),
    });
    await expect(grabScreenFrame()).resolves.toBeNull();
  });
});

describe("stopStream", () => {
  it("stops every track", () => {
    const { stream: made, stop } = stream();
    stopStream(made);
    expect(stop).toHaveBeenCalledTimes(2);
  });
});
