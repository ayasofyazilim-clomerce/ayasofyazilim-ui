import * as React from "react";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@ayasofyazilim-clomerce/ui/components/dialog";
import { ImageMarkupEditor } from "@ayasofyazilim-clomerce/ui/custom/image-markup-editor";
import { ScreenSnip } from "@ayasofyazilim-clomerce/ui/custom/screen-snip";
import { mountOverlay } from "@ayasofyazilim-clomerce/ui/lib/mount-overlay";
import { mockViewport } from "./helpers/viewport";
import { installCanvasStub, installPointerEventPolyfill } from "./helpers/canvas-test-kit";

/**
 * The Snip tool and the Draw action mount a dialog of their own with `mountOverlay`, without the shield the select
 * tool passes. They are used from the feedback panel, which can now be opened inside a dialog or a drawer of the app.
 * These tests mount them as the tools do, over the library's real `Dialog`, and press them the way a person does: the
 * app's dialog must stay open.
 */

jest.setTimeout(30000);

beforeAll(installPointerEventPolyfill);

let canvasStub: ReturnType<typeof installCanvasStub>;
let viewport: ReturnType<typeof mockViewport>;
beforeEach(() => {
  viewport = mockViewport(1280);
  canvasStub = installCanvasStub();
  canvasStub.sizeElements("canvas", { width: 400, height: 300 });
});
afterEach(() => {
  canvasStub.restore();
  viewport.restore();
});

function AppDialog({ onOpenChange }: { onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle>Record</DialogTitle>
        <DialogDescription>Details</DialogDescription>
        <button type="button">Edit record</button>
      </DialogContent>
    </Dialog>
  );
}

const user = () => userEvent.setup({ delay: null, pointerEventsCheck: 0 });

/** Radix listens for a press outside the layer after a tick. */
const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 5));
  });

function canvasOf(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

describe("Snip and Draw above a modal layer", () => {
  it("opens the snip over the app's dialog, and pressing it does not close the dialog", async () => {
    const onOpenChange = jest.fn();
    render(<AppDialog onOpenChange={onOpenChange} />);
    await settle();
    let result!: Promise<unknown>;
    act(() => {
      result = mountOverlay((done) => <ScreenSnip frame={canvasOf(1600, 900)} onDone={done} />);
    });
    const u = user();
    await u.click(await screen.findByRole("button", { name: "Use whole picture" }));
    expect(onOpenChange).not.toHaveBeenCalled();
    await u.click(await screen.findByRole("button", { name: "Use as it is" }));
    expect(onOpenChange).not.toHaveBeenCalled();
    await expect(result).resolves.toBeTruthy();
    await settle();
    // The app's dialog is where it was.
    expect(screen.getByRole("dialog", { name: "Record" })).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("opens the snip over the app's dialog, and Cancel and Escape leave the dialog open", async () => {
    const onOpenChange = jest.fn();
    render(<AppDialog onOpenChange={onOpenChange} />);
    await settle();
    let result!: Promise<unknown>;
    act(() => {
      result = mountOverlay((done) => <ScreenSnip frame={canvasOf(1600, 900)} onDone={done} />);
    });
    await screen.findByRole("dialog", { name: "Select an area" });
    await user().keyboard("{Escape}");
    await expect(result).resolves.toBeNull();
    await settle();
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: "Record" })).toBeInTheDocument();
  });

  it("opens the drawing editor over the app's dialog, and pressing it does not close the dialog", async () => {
    const onOpenChange = jest.fn();
    render(<AppDialog onOpenChange={onOpenChange} />);
    await settle();
    let result!: Promise<unknown>;
    act(() => {
      result = mountOverlay((done) => (
        <ImageMarkupEditor
          source={{ image: canvasOf(800, 600), width: 800, height: 600 }}
          onSave={() => done("saved")}
          onCancel={() => done(null)}
        />
      ));
    });
    const u = user();
    const surface = await screen.findByRole("dialog");
    expect(surface).toBeInTheDocument();
    const drawing = document.querySelector("[data-slot='image-markup-surface']") as HTMLElement;
    await u.click(drawing);
    expect(onOpenChange).not.toHaveBeenCalled();
    await u.keyboard("{Escape}");
    await expect(result).resolves.toBeNull();
    await settle();
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: "Record" })).toBeInTheDocument();
  });
});
