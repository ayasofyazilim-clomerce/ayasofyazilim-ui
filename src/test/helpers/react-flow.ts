/**
 * What React Flow needs from a browser and jsdom doesn't have, after
 * https://reactflow.dev/learn/advanced-use/testing. Call it in `beforeAll`.
 */
export function mockReactFlow() {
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
  Object.defineProperty(global, "DOMMatrixReadOnly", {
    configurable: true,
    value: DOMMatrixReadOnlyStub,
  });
  Object.defineProperties(global.HTMLElement.prototype, {
    offsetHeight: {
      configurable: true,
      get(this: HTMLElement) {
        return parseFloat(this.style.height) || 1;
      },
    },
    offsetWidth: {
      configurable: true,
      get(this: HTMLElement) {
        return parseFloat(this.style.width) || 1;
      },
    },
  });
  Object.defineProperty(global.SVGElement.prototype, "getBBox", {
    configurable: true,
    value: () => ({ x: 0, y: 0, width: 0, height: 0 }),
  });
}
