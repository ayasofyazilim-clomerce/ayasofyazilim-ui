/**
 * Takes one picture of the screen with the browser's own screen-capture picker. The person chooses what to share (a
 * tab, a window or a screen); this module only asks, takes one frame and lets go at once, so nothing keeps recording.
 *
 * `getDisplayMedia` works in a secure context only, and only from a click: call `openScreenStream()` in the click
 * handler, before any `await`.
 */

/** What is asked of the browser. `min` and `exact` constraints are not allowed here, so every size is an `ideal`. */
export const SCREEN_CAPTURE_OPTIONS = {
  audio: false,
  video: { width: { ideal: 3840 }, height: { ideal: 2160 } },
  // Hints. Chromium offers the current tab first and includes it; others ignore what they do not know.
  preferCurrentTab: true,
  selfBrowserSurface: "include",
  surfaceSwitching: "exclude",
} as const;

/** Whether this browser can capture the screen: a secure context with `getDisplayMedia`. False on the server. */
export function isScreenCaptureSupported(): boolean {
  return (
    typeof navigator !== "undefined" &&
    typeof navigator.mediaDevices?.getDisplayMedia === "function"
  );
}

function isCancel(error: unknown): boolean {
  return error instanceof DOMException && error.name === "NotAllowedError";
}

/**
 * Opens the browser's picker. Resolves the stream, or `null` when the person closed the picker or the browser or a
 * policy refused. Rejects for anything else (no click behind the call, no sources, an operating-system lock).
 *
 * `getDisplayMedia` is called before this function returns, so call it from the click handler before any `await`.
 */
export function openScreenStream(): Promise<MediaStream | null> {
  let pending: Promise<MediaStream>;
  try {
    pending = navigator.mediaDevices.getDisplayMedia(
      SCREEN_CAPTURE_OPTIONS as unknown as DisplayMediaStreamOptions
    );
  } catch (error) {
    return Promise.reject(error);
  }
  return pending.catch((error: unknown) => {
    if (isCancel(error)) return null;
    throw error;
  });
}

/** Stops every track of a stream, which ends the browser's "sharing" indicator. */
export function stopStream(stream: MediaStream): void {
  for (const track of stream.getTracks()) track.stop();
}

export interface FrameOptions {
  /**
   * How long to wait after the video starts, in milliseconds. A shared tab can get a "sharing this tab" bar that
   * resizes the page; the frame is taken after it has settled. Default 250.
   */
  settleMs?: number;
  /** How many video frames to let go by before the one that is kept, where the browser can count them. Default 3. */
  frames?: number;
  /** Give up after this long, in milliseconds. Default 5000. */
  timeoutMs?: number;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

type FrameCallbackVideo = HTMLVideoElement & {
  requestVideoFrameCallback?: (callback: () => void) => number;
};

/** Lets `count` video frames go by. Where the browser cannot tell, a short wait instead. */
function letFramesPass(video: FrameCallbackVideo, count: number): Promise<void> {
  const request = video.requestVideoFrameCallback?.bind(video);
  if (!request) return delay(200);
  return new Promise<void>((resolve) => {
    let left = count;
    const tick = () => {
      left -= 1;
      if (left <= 0) resolve();
      else request(tick);
    };
    request(tick);
  });
}

/**
 * Draws one frame of the stream on a canvas, at the stream's own size, and stops every track whatever happens.
 * Rejects when the stream gives no picture within `timeoutMs` (for example the person stopped sharing at once).
 */
export async function frameFromStream(
  stream: MediaStream,
  { settleMs = 250, frames = 3, timeoutMs = 5000 }: FrameOptions = {}
): Promise<HTMLCanvasElement> {
  const video = document.createElement("video") as FrameCallbackVideo;
  video.muted = true;
  video.playsInline = true;
  video.srcObject = stream;
  try {
    await withTimeout(video.play(), timeoutMs, "The screen capture did not start.");
    await delay(settleMs);
    await withTimeout(
      letFramesPass(video, frames),
      timeoutMs,
      "The screen capture gave no picture."
    );
    const width = video.videoWidth;
    const height = video.videoHeight;
    if (!width || !height) throw new Error("The screen capture gave no picture.");
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("A picture cannot be drawn in this browser.");
    context.drawImage(video, 0, 0, width, height);
    return canvas;
  } finally {
    stopStream(stream);
    video.srcObject = null;
  }
}

/**
 * Opens the picker and takes one frame. `null` when the person cancelled. Call it from a click handler, before any
 * `await`.
 */
export async function grabScreenFrame(
  options?: FrameOptions
): Promise<HTMLCanvasElement | null> {
  const stream = await openScreenStream();
  return stream ? frameFromStream(stream, options) : null;
}
