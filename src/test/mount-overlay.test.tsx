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
});
