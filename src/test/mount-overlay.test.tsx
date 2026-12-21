import * as React from "react";
import { act, screen, waitFor } from "@testing-library/react";

import { mountOverlay } from "@ayasofyazilim-clomerce/ui/lib/mount-overlay";

describe("mountOverlay", () => {
  it("puts the overlay on the page, resolves with what it finishes with, and takes it away", async () => {
    let finish: (value: string) => void = () => {};
    let promise!: Promise<string>;
    act(() => {
      promise = mountOverlay<string>((done) => {
        finish = done;
        return <button onClick={() => done("picked")}>Pick</button>;
      });
    });
    expect(await screen.findByRole("button", { name: "Pick" })).toBeInTheDocument();
    expect(document.querySelector("[data-slot='mounted-overlay']")).not.toBeNull();
    await act(async () => {
      screen.getByRole("button", { name: "Pick" }).click();
    });
    await expect(promise).resolves.toBe("picked");
    await waitFor(() =>
      expect(document.querySelector("[data-slot='mounted-overlay']")).toBeNull()
    );
    // A second finish changes nothing.
    finish("late");
    await expect(promise).resolves.toBe("picked");
  });

  it("gives the overlay a tooltip provider, which the app's providers do not reach", async () => {
    // A Tooltip outside a provider throws; this must render.
    const { Tooltip, TooltipContent, TooltipTrigger } = await import(
      "@ayasofyazilim-clomerce/ui/components/tooltip"
    );
    let promise!: Promise<void>;
    act(() => {
      promise = mountOverlay<void>((done) => (
        <Tooltip>
          <TooltipTrigger onClick={() => done()}>Tip</TooltipTrigger>
          <TooltipContent>Tip text</TooltipContent>
        </Tooltip>
      ));
    });
    await act(async () => {
      (await screen.findByText("Tip")).click();
    });
    await expect(promise).resolves.toBeUndefined();
  });

  it("rejects and takes the overlay away when it throws while rendering, so the caller is not left waiting", async () => {
    // Outside `act`, as in a browser: inside it React hands a render error back to the test as well.
    const scope = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
    const before = scope.IS_REACT_ACT_ENVIRONMENT;
    scope.IS_REACT_ACT_ENVIRONMENT = false;
    try {
      const Broken = () => {
        throw new Error("the overlay broke");
      };
      const settled = mountOverlay<void>(() => <Broken />).then(
        () => "resolved",
        (error: Error) => error.message
      );
      await expect(settled).resolves.toBe("the overlay broke");
      // The promise settles after the overlay is gone.
      expect(document.querySelector("[data-slot='mounted-overlay']")).toBeNull();
    } finally {
      scope.IS_REACT_ACT_ENVIRONMENT = before;
    }
  });

  describe("an overlay that throws is reported, as React would have reported it", () => {
    const scope = globalThis as {
      IS_REACT_ACT_ENVIRONMENT?: boolean;
      reportError?: (error: unknown) => void;
    };
    const Broken = () => {
      throw new Error("reported");
    };
    let before: boolean | undefined;
    let reportBefore: ((error: unknown) => void) | undefined;
    beforeEach(() => {
      before = scope.IS_REACT_ACT_ENVIRONMENT;
      reportBefore = scope.reportError;
      scope.IS_REACT_ACT_ENVIRONMENT = false;
    });
    afterEach(() => {
      scope.IS_REACT_ACT_ENVIRONMENT = before;
      scope.reportError = reportBefore;
      jest.restoreAllMocks();
    });

    it("with the page's reportError where there is one", async () => {
      const report = jest.fn();
      scope.reportError = report;
      await mountOverlay<void>(() => <Broken />).catch(() => undefined);
      expect(report).toHaveBeenCalledTimes(1);
      expect((report.mock.calls[0]?.[0] as Error).message).toBe("reported");
    });

    it("also when it had already finished: the promise stays resolved and the error is not lost", async () => {
      const report = jest.fn();
      scope.reportError = report;
      const BreaksAfterDone = ({ done }: { done: (value: string) => void }) => {
        const [broken, setBroken] = React.useState(false);
        if (broken) throw new Error("reported late");
        return (
          <button
            onClick={() => {
              done("ok");
              setBroken(true);
            }}
          >
            Finish
          </button>
        );
      };
      const promise = mountOverlay<string>((done) => (
        <BreaksAfterDone done={done} />
      ));
      (await screen.findByRole("button", { name: "Finish" })).click();
      await expect(promise).resolves.toBe("ok");
      expect(report).toHaveBeenCalledTimes(1);
      expect((report.mock.calls[0]?.[0] as Error).message).toBe("reported late");
    });

    it("with console.error where there is none", async () => {
      scope.reportError = undefined;
      const log = jest.spyOn(console, "error").mockImplementation(() => undefined);
      await mountOverlay<void>(() => <Broken />).catch(() => undefined);
      expect(log.mock.calls.some((call) => (call[0] as Error)?.message === "reported")).toBe(true);
    });
  });

  it("still removes the overlay and settles when unmounting it throws", async () => {
    let mounted!: typeof import("@ayasofyazilim-clomerce/ui/lib/mount-overlay");
    jest.isolateModules(() => {
      jest.doMock("react-dom/client", () => ({
        createRoot: () => ({
          render: () => undefined,
          unmount: () => {
            throw new Error("unmount failed");
          },
        }),
      }));
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      mounted = require("@ayasofyazilim-clomerce/ui/lib/mount-overlay");
    });
    // The throw from the timer is reported to the page, as any uncaught error is; here it is only noted.
    const reported: string[] = [];
    const note = (event: ErrorEvent) => {
      reported.push(event.message);
      event.preventDefault();
    };
    window.addEventListener("error", note);
    try {
      const promise = mounted.mountOverlay<string>((done) => {
        done("finished");
        return null;
      });
      const outcome = await Promise.race([
        promise,
        new Promise((resolve) => setTimeout(() => resolve("never settled"), 500)),
      ]);
      expect(outcome).toBe("finished");
      expect(document.querySelector("[data-slot='mounted-overlay']")).toBeNull();
      expect(reported.some((message) => message.includes("unmount failed"))).toBe(true);
    } finally {
      window.removeEventListener("error", note);
      jest.dontMock("react-dom/client");
    }
  });

  it("settles only after the overlay is gone, so what it drew from can be freed", async () => {
    let promise!: Promise<string>;
    act(() => {
      promise = mountOverlay<string>((done) => (
        <button onClick={() => done("picked")}>Pick</button>
      ));
    });
    let inDom: boolean | undefined;
    const settled = promise.then((value) => {
      inDom = document.querySelector("[data-slot='mounted-overlay']") !== null;
      return value;
    });
    await act(async () => {
      (await screen.findByRole("button", { name: "Pick" })).click();
    });
    await expect(settled).resolves.toBe("picked");
    expect(inDom).toBe(false);
  });
});
