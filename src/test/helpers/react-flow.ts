/** jsdom lays nothing out: the size React Flow measures its canvas as. */
let canvas = { width: 0, height: 0 };

/** Sets the canvas's size, and tells a canvas already on the page. */
export function setCanvasSize(width: number, height: number) {
  canvas = { width, height };
  window.dispatchEvent(new Event("resize"));
}

let panelHeight = 1;

/** The details panel's measured height; jsdom has none of its own. */
export function setPanelHeight(height: number) {
  panelHeight = height;
}

let chipsHeight = 40;

/** The measured height of the group chips; 40 is one row. */
export function setChipsHeight(height: number) {
  chipsHeight = height;
}

const isCanvas = (element: HTMLElement) =>
  element.classList.contains("react-flow__renderer");

/**
 * What React Flow needs from a browser and jsdom doesn't have, after
 * https://reactflow.dev/learn/advanced-use/testing. Call it in `beforeAll`.
 */
export function mockReactFlow() {
  setCanvasSize(1200, 800);
  class ResizeObserverStub implements ResizeObserver {
    constructor(private readonly callback: ResizeObserverCallback) {}
    observe(target: Element) {
      setTimeout(() => {
        this.callback([{ target } as ResizeObserverEntry], this);
      }, 0);
    }
    unobserve() {}
    disconnect() {}
  }

  class DOMMatrixReadOnlyStub {
    readonly m22: number;
    constructor(transform?: string) {
      const scale = transform?.match(/scale\(([1-9.])\)/)?.[1];
      this.m22 = scale === undefined ? 1 : Number(scale);
    }
  }

  global.ResizeObserver = ResizeObserverStub;
  // React Flow takes no size from a canvas that is not shown.
  Object.defineProperty(global.HTMLElement.prototype, "checkVisibility", {
    configurable: true,
    value(this: HTMLElement) {
      return !isCanvas(this) || canvas.width > 0;
    },
  });
  Object.defineProperty(global, "DOMMatrixReadOnly", {
    configurable: true,
    value: DOMMatrixReadOnlyStub,
  });
  Object.defineProperties(global.HTMLElement.prototype, {
    offsetHeight: {
      configurable: true,
      get(this: HTMLElement) {
        if (this.dataset.slot === "relation-canvas-panel") return panelHeight;
        if (this.dataset.slot === "relation-canvas-groups") return chipsHeight;
        return isCanvas(this)
          ? canvas.height
          : parseFloat(this.style.height) || 1;
      },
    },
    offsetWidth: {
      configurable: true,
      get(this: HTMLElement) {
        return isCanvas(this)
          ? canvas.width
          : parseFloat(this.style.width) || 1;
      },
    },
  });
  Object.defineProperty(global.SVGElement.prototype, "getBBox", {
    configurable: true,
    value: () => ({ x: 0, y: 0, width: 0, height: 0 }),
  });
}
