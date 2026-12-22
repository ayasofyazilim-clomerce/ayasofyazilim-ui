/* eslint-disable */
const JSDOMEnvironment = require("jest-environment-jsdom").default;

// Mock canvas before jsdom loads it
const mockCanvas = () => ({});
Object.defineProperty(mockCanvas, "createCanvas", {
  value: () => ({}),
});
Object.defineProperty(mockCanvas, "loadImage", {
  value: () => Promise.resolve({}),
});
// jsdom treats canvas as installed once `require("canvas")` returns anything, and then builds a
// `new Canvas.Image()` for every `<img src>`. Without this stub, rendering any image throws
// "Canvas.Image is not a constructor". It never decodes: natural size stays 0×0, as in jsdom
// without canvas.
Object.defineProperty(mockCanvas, "Image", {
  value: class Image {
    constructor() {
      this.naturalWidth = 0;
      this.naturalHeight = 0;
      this.onerror = null;
      this.src = "";
    }
  },
});

module.exports = class CustomJSDOMEnvironment extends JSDOMEnvironment {
  constructor(config, context) {
    // Mock canvas module globally before parent constructor
    if (typeof global !== "undefined") {
      const Module = require("module");
      const originalRequire = Module.prototype.require;

      Module.prototype.require = function (id) {
        if (id === "canvas") {
          return mockCanvas;
        }
        return originalRequire.apply(this, arguments);
      };
    }

    super(config, context);
    // A test file can run in another time zone with a `@time-zone <IANA name>`
    // docblock pragma. Node picks up a change of TZ at once; teardown puts the
    // worker's zone back for the next file.
    const timeZone = context?.docblockPragmas?.["time-zone"];
    this.timeZone = Array.isArray(timeZone) ? timeZone[0] : timeZone;
  }

  async setup() {
    if (this.timeZone) {
      this.previousTZ = process.env.TZ;
      this.previousZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      process.env.TZ = this.timeZone;
    }
    await super.setup();
    // jsdom's global leaves out Node's structuredClone, which browsers and Node
    // both have. RJSF 6.11 clones form data with it on every change; without it
    // each change throws and is dropped, so every typed value vanishes.
    if (typeof this.global.structuredClone === "undefined") {
      this.global.structuredClone = structuredClone;
    }
  }

  async teardown() {
    if (this.timeZone) {
      // Deleting TZ alone does not bring the zone back everywhere: on Windows
      // (Node 26) the process stays in the last zone it was given. Setting the
      // zone it had before does, on Windows and Linux; then TZ is removed
      // again if it was not set, which leaves the zone as it is.
      process.env.TZ = this.previousTZ ?? this.previousZone;
      if (this.previousTZ === undefined) delete process.env.TZ;
    }
    await super.teardown();
  }
};
