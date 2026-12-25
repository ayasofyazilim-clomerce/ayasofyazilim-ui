import { recordingContext } from "./recording-context";

/**
 * jsdom has no PointerEvent, so `fireEvent.pointerDown(el, { clientX })` would build a plain Event and drop the
 * coordinates. A MouseEvent subclass carries them, with the two fields the drawing components read on top.
 */
export function installPointerEventPolyfill() {
  if ("PointerEvent" in window) return;
  class PointerEventPolyfill extends MouseEvent {
    pointerId: number;
    pointerType: string;
    constructor(type: string, init: MouseEventInit & PointerEventInit = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 0;
      this.pointerType = init.pointerType ?? "mouse";
    }
  }
  Object.defineProperty(window, "PointerEvent", {
    configurable: true,
    value: PointerEventPolyfill,
  });
}

const recorders = new WeakMap<
  HTMLCanvasElement,
  ReturnType<typeof recordingContext>
>();

/** The recording context a canvas drew into while `installCanvasStub` was active. */
export function recorderOf(canvas: HTMLCanvasElement) {
  let recorder = recorders.get(canvas);
  if (!recorder) {
    recorder = recordingContext();
    recorders.set(canvas, recorder);
  }
  return recorder;
}

/**
 * Gives every canvas a recording 2D context (jsdom has none). Call `sizeElements` to also give the elements that match
 * a selector a fixed on-screen rectangle, so pointer positions map to picture pixels in a way a test can compute; the
 * other elements keep jsdom's empty rectangle. Call `restore` after the test.
 */
export function installCanvasStub() {
  const getContext = HTMLCanvasElement.prototype.getContext;
  const getBoundingClientRect = HTMLElement.prototype.getBoundingClientRect;
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement) {
    return recorderOf(this).context;
  } as unknown as typeof HTMLCanvasElement.prototype.getContext;
  return {
    sizeElements(selector: string, shown: { width: number; height: number }) {
      HTMLElement.prototype.getBoundingClientRect = function (
        this: HTMLElement,
      ) {
        return this.matches(selector)
          ? ({
              left: 0,
              top: 0,
              right: shown.width,
              bottom: shown.height,
              x: 0,
              y: 0,
              ...shown,
              toJSON() {},
            } as DOMRect)
          : getBoundingClientRect.call(this);
      };
    },
    restore() {
      HTMLCanvasElement.prototype.getContext = getContext;
      HTMLElement.prototype.getBoundingClientRect = getBoundingClientRect;
    },
  };
}
