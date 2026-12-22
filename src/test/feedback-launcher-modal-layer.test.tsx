import * as React from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@ayasofyazilim-clomerce/ui/components/dialog";
import {
  FeedbackLauncher,
  type FeedbackAttachmentContext,
  type FeedbackAttachmentTool,
} from "@ayasofyazilim-clomerce/ui/custom/feedback-launcher";
import { createSelectOnPageTool } from "@ayasofyazilim-clomerce/ui/custom/feedback-select-tool";
import { findTopModalLayer } from "@ayasofyazilim-clomerce/ui/lib/modal-layer";
import { mountOverlay } from "@ayasofyazilim-clomerce/ui/lib/mount-overlay";

/**
 * The feedback button is on the page, not in the dialog or the drawer the person is in, and such a layer makes the page
 * behind it inert. These tests open the library's real `Dialog` next to the launcher and use it the way a person does.
 */

jest.setTimeout(30000);

let viewportWidth = 1024;
beforeEach(() => {
  viewportWidth = 1024;
  window.matchMedia = ((query: string) => {
    const maxWidth = /max-width:\s*(\d+)px/.exec(query);
    return {
      matches: maxWidth ? viewportWidth <= Number(maxWidth[1]) : false,
      media: query,
      onchange: null,
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
      addListener: jest.fn(),
      removeListener: jest.fn(),
      dispatchEvent: jest.fn(),
    };
  }) as unknown as typeof window.matchMedia;
});

function Record({
  open,
  onOpenChange,
  style,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  style?: React.CSSProperties;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent style={style}>
        <DialogTitle>Record</DialogTitle>
        <DialogDescription>Details</DialogDescription>
        <button type="button">Edit record</button>
      </DialogContent>
    </Dialog>
  );
}

function Page({
  open = true,
  onOpenChange = () => {},
  style,
  launcher,
}: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  style?: React.CSSProperties;
  launcher?: Partial<React.ComponentProps<typeof FeedbackLauncher>>;
}) {
  return (
    <>
      <main>
        <button type="button">On the page</button>
      </main>
      <FeedbackLauncher onSubmit={jest.fn().mockResolvedValue(undefined)} modalLayers {...launcher} />
      <Record open={open} onOpenChange={onOpenChange} style={style} />
    </>
  );
}

const layerOf = () => document.querySelector("[data-slot='dialog-content']") as HTMLElement;
const user = () => userEvent.setup({ delay: null, pointerEventsCheck: 0 });

/** Radix listens for a press outside the layer after a tick. */
const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 5));
  });

describe("FeedbackLauncher above a modal layer", () => {
  it("puts the button inside the layer, where it is reachable and not hidden", async () => {
    render(<Page />);
    const button = await screen.findByRole("button", { name: "Send feedback" });
    expect(layerOf().contains(button)).toBe(true);
    // The page behind is hidden from screen readers, so this would not be found if the button had stayed there.
    expect(screen.queryByRole("button", { name: "On the page" })).toBeNull();
  });

  it("is in tab order after the layer's own controls", async () => {
    render(<Page />);
    const button = await screen.findByRole("button", { name: "Send feedback" });
    const edit = screen.getByRole("button", { name: "Edit record" });
    expect(edit.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("opens the panel without closing the layer, and keeps focus in the text box", async () => {
    const onOpenChange = jest.fn();
    render(<Page onOpenChange={onOpenChange} />);
    await settle();
    const u = user();
    await u.click(await screen.findByRole("button", { name: "Send feedback" }));
    const field = await screen.findByLabelText("What happened?");
    await waitFor(() => expect(document.activeElement).toBe(field));
    await u.type(field, "The save button does nothing");
    expect(field).toHaveValue("The save button does nothing");
    expect(document.activeElement).toBe(field);
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(layerOf()).toBeInTheDocument();
  });

  it("puts the panel above the layer", async () => {
    render(<Page style={{ zIndex: 70 }} />);
    await settle();
    await user().click(await screen.findByRole("button", { name: "Send feedback" }));
    await screen.findByLabelText("What happened?");
    const panel = document.querySelector("[data-slot='popover-content']") as HTMLElement;
    expect(panel.style.zIndex).toBe("71");
  });

  it("closes only the panel on the first Escape, and the layer on the second", async () => {
    const onOpenChange = jest.fn();
    render(<Page onOpenChange={onOpenChange} />);
    await settle();
    const u = user();
    await u.click(await screen.findByRole("button", { name: "Send feedback" }));
    await screen.findByLabelText("What happened?");
    await u.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByLabelText("What happened?")).toBeNull());
    expect(onOpenChange).not.toHaveBeenCalled();
    // Focus is back on the button, which is in the layer, so the next Escape is the layer's.
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole("button", { name: "Send feedback" }))
    );
    await u.keyboard("{Escape}");
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("takes the button back to the page when the layer closes", async () => {
    const { rerender } = render(<Page />);
    const inside = await screen.findByRole("button", { name: "Send feedback" });
    expect(layerOf().contains(inside)).toBe(true);
    rerender(<Page open={false} />);
    await waitFor(() => expect(document.querySelector("[data-slot='dialog-content']")).toBeNull());
    const button = await screen.findByRole("button", { name: "Send feedback" });
    expect(document.querySelector("[data-slot='feedback-launcher-layer']")).toBeNull();
    expect(button.closest("main, body")).not.toBeNull();
  });

  it("keeps the text that was typed when a layer opens while the panel is open", async () => {
    const { rerender } = render(<Page open={false} />);
    const u = user();
    await u.click(await screen.findByRole("button", { name: "Send feedback" }));
    await u.type(await screen.findByLabelText("What happened?"), "Typed first");
    rerender(<Page open />);
    await waitFor(() => expect(layerOf()).toBeInTheDocument());
    await waitFor(() =>
      expect(layerOf().contains(screen.getByRole("button", { name: "Send feedback" }))).toBe(true)
    );
    expect(await screen.findByLabelText("What happened?")).toHaveValue("Typed first");
  });

  it("puts the round button in place of the app's own trigger while the layer is open", async () => {
    const trigger = <button type="button">Help</button>;
    const { rerender } = render(<Page open={false} launcher={{ trigger }} />);
    expect(await screen.findByRole("button", { name: "Help" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Send feedback" })).toBeNull();
    rerender(<Page open launcher={{ trigger }} />);
    const round = await screen.findByRole("button", { name: "Send feedback" });
    expect(layerOf().contains(round)).toBe(true);
    expect(screen.queryByRole("button", { name: "Help" })).toBeNull();
    rerender(<Page open={false} launcher={{ trigger }} />);
    expect(await screen.findByRole("button", { name: "Help" })).toBeInTheDocument();
  });

  it("does not join its own sheet on a narrow screen", async () => {
    viewportWidth = 400;
    const onOpenChange = jest.fn();
    render(<Page onOpenChange={onOpenChange} />);
    await settle();
    const u = user();
    await u.click(await screen.findByRole("button", { name: "Send feedback" }));
    expect(await screen.findByLabelText("What happened?")).toBeInTheDocument();
    // The sheet is a layer of its own, above the dialog, and the button stays where it was.
    expect(layerOf().contains(screen.queryAllByRole("button", { name: "Send feedback" })[0] ?? layerOf())).toBe(true);
    expect(document.querySelectorAll("[data-slot='feedback-launcher-layer']")).toHaveLength(1);
    expect(layerOf().querySelector("[data-slot='feedback-launcher-layer']")).not.toBeNull();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("stays on the page, as before, unless `modalLayers` is on", async () => {
    // The default, which the other tests in this file switch on: the button stays on the page, behind the layer.
    const { container } = render(<Page launcher={{ modalLayers: undefined }} />);
    expect(document.querySelector("[data-slot='feedback-launcher-layer']")).toBeNull();
    expect(container.querySelector("button[aria-label='Send feedback']")).not.toBeNull();
    expect(layerOf().querySelector("button[aria-label='Send feedback']")).toBeNull();
  });

  it("does nothing different while no layer is open", async () => {
    const { container } = render(<Page open={false} />);
    await screen.findByRole("button", { name: "Send feedback" });
    expect(container.querySelector("button[aria-label='Send feedback']")).not.toBeNull();
    expect(document.querySelector("[data-slot='feedback-launcher-layer']")).toBeNull();
  });
});

describe("where the button sits in a layer", () => {
  const buttonIn = () => layerOf().querySelector("button[aria-label='Send feedback']") as HTMLElement;

  it("is the last row of the layer, and not `fixed`, so it has a place of its own and covers nothing", async () => {
    render(<Page />);
    await screen.findByRole("button", { name: "Send feedback" });
    const wrapper = layerOf().lastElementChild as HTMLElement;
    expect(wrapper.dataset.slot).toBe("feedback-launcher-layer");
    expect(wrapper.contains(buttonIn())).toBe(true);
    // Not taken out of the layer's flow: that is what covered the layer's own buttons.
    expect(buttonIn().className).not.toMatch(/(^|\s)(fixed|absolute|sticky)(\s|$)/);
    expect(buttonIn().className).not.toMatch(/(^|\s)(top|right|bottom|left)-/);
  });

  it("is aligned to the end with an auto margin, which holds in a grid, a flex column and a block", async () => {
    render(<Page />);
    await screen.findByRole("button", { name: "Send feedback" });
    expect(buttonIn().className).toMatch(/(^|\s)ml-auto(\s|$)/);
    expect(buttonIn().className).not.toMatch(/(^|\s)mr-auto(\s|$)/);
  });

  it.each(["top-left", "bottom-left"] as const)(
    "maps the left placement %s to the left, and every placement goes last",
    async (placement) => {
      render(<Page launcher={{ placement }} />);
      await screen.findByRole("button", { name: "Send feedback" });
      expect(buttonIn().className).toMatch(/(^|\s)mr-auto(\s|$)/);
      expect(buttonIn().className).not.toMatch(/(^|\s)ml-auto(\s|$)/);
      expect((layerOf().lastElementChild as HTMLElement).dataset.slot).toBe("feedback-launcher-layer");
    }
  );

  it("puts the round button in for an `inline` one, on the right as the last row, and gives the inline one back after", async () => {
    const { container, rerender } = render(<Page launcher={{ placement: "inline" }} />);
    await screen.findByRole("button", { name: "Send feedback" });
    // Not the inline button, which is a ghost one: the round one, as for "bottom-right".
    expect(buttonIn().dataset.variant).toBe("default");
    expect(buttonIn().className).toMatch(/(^|\s)rounded-full(\s|$)/);
    expect(buttonIn().className).toMatch(/(^|\s)ml-auto(\s|$)/);
    expect((layerOf().lastElementChild as HTMLElement).dataset.slot).toBe("feedback-launcher-layer");
    // Where the app rendered it, there is no button while the layer is open.
    expect(container.querySelector("button[aria-label='Send feedback']")).toBeNull();

    rerender(<Page open={false} launcher={{ placement: "inline" }} />);
    await waitFor(() => expect(document.querySelector("[data-slot='dialog-content']")).toBeNull());
    const inline = container.querySelector("button[aria-label='Send feedback']") as HTMLElement;
    expect(inline).not.toBeNull();
    expect(inline.dataset.variant).toBe("ghost");
  });

  it("puts the round button in for a `trigger` on the side its left placement names", async () => {
    const trigger = <button type="button">Help</button>;
    render(<Page launcher={{ trigger, placement: "bottom-left" }} />);
    await screen.findByRole("button", { name: "Send feedback" });
    expect(screen.queryByRole("button", { name: "Help" })).toBeNull();
    expect(buttonIn().className).toMatch(/(^|\s)mr-auto(\s|$)/);
    expect(buttonIn().className).not.toMatch(/(^|\s)ml-auto(\s|$)/);
    expect((layerOf().lastElementChild as HTMLElement).dataset.slot).toBe("feedback-launcher-layer");
  });

  it("lets `panelSide` decide where the panel opens, as outside a layer", async () => {
    render(<Page launcher={{ panelSide: "bottom" }} />);
    await settle();
    await user().click(await screen.findByRole("button", { name: "Send feedback" }));
    await screen.findByLabelText("What happened?");
    expect(document.querySelector("[data-slot='popover-content']")).toHaveAttribute("data-side", "bottom");
  });

  it("leaves out the app's `className`, which was written for a button fixed to the screen", async () => {
    render(<Page launcher={{ className: "app-fixed-corner" }} />);
    await screen.findByRole("button", { name: "Send feedback" });
    expect(buttonIn().className).not.toContain("app-fixed-corner");
  });

  it("opens the panel above the button, whatever the placement, as the button is at the end of the layer", async () => {
    render(<Page launcher={{ placement: "top-right" }} />);
    await settle();
    await user().click(await screen.findByRole("button", { name: "Send feedback" }));
    await screen.findByLabelText("What happened?");
    expect(document.querySelector("[data-slot='popover-content']")).toHaveAttribute("data-side", "top");
  });

  it("stays in the layer, invisible and out of the tab order, while a tool hides the panel, so the layer keeps its size", async () => {
    let finish: (file: File | null) => void = () => {};
    const run: FeedbackAttachmentTool["run"] = (context) => {
      context.hidePanel();
      return new Promise((resolve) => (finish = resolve));
    };
    render(
      <Page
        launcher={{ attachmentTools: [{ id: "snip", label: "Tool snip", run }] }}
      />
    );
    await settle();
    const u = user();
    await u.click(await screen.findByRole("button", { name: "Send feedback" }));
    await u.click(await screen.findByRole("button", { name: "Tool snip" }));
    await waitFor(() => expect(buttonIn().className).toMatch(/(^|\s)invisible(\s|$)/));
    expect(buttonIn()).toHaveAttribute("aria-hidden", "true");
    expect(buttonIn()).toHaveAttribute("tabindex", "-1");
    await act(async () => finish(null));
    await waitFor(() => expect(buttonIn().className).not.toMatch(/(^|\s)invisible(\s|$)/));
    expect(buttonIn()).not.toHaveAttribute("aria-hidden");
    expect(buttonIn()).not.toHaveAttribute("tabindex");
  });
});

describe("a tool's overlay above a modal layer", () => {
  function Overlay({ done }: { done: (value: string) => void }) {
    return (
      <div data-testid="overlay-root">
        <textarea aria-label="Note" />
        <button type="button" onClick={() => done("done")}>
          Finish
        </button>
      </div>
    );
  }

  it("is not taken for something outside the layer: a press does not close it, and the note box keeps focus", async () => {
    const onOpenChange = jest.fn();
    render(<Page onOpenChange={onOpenChange} />);
    await settle();
    let result!: Promise<string>;
    act(() => {
      result = mountOverlay<string>((done) => <Overlay done={done} />, { shield: true });
    });
    const note = await screen.findByLabelText("Note");
    const u = user();
    await u.click(note);
    expect(document.activeElement).toBe(note);
    await u.type(note, "Here");
    expect(note).toHaveValue("Here");
    expect(onOpenChange).not.toHaveBeenCalled();
    await u.click(screen.getByRole("button", { name: "Finish" }));
    await expect(result).resolves.toBe("done");
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("is a control for the above: without the shield the layer closes", async () => {
    const onOpenChange = jest.fn();
    render(<Page onOpenChange={onOpenChange} />);
    await settle();
    let result!: Promise<string>;
    act(() => {
      result = mountOverlay<string>((done) => <Overlay done={done} />);
    });
    await user().click(await screen.findByLabelText("Note"));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    await act(async () => {
      screen.getByRole("button", { name: "Finish" }).click();
    });
    await result;
  });

  it("leaves the page as it is while no layer is open: its blur handlers run when focus moves into the overlay", async () => {
    const blurred = jest.fn();
    render(<input aria-label="Page field" onBlur={blurred} />);
    let result!: Promise<string>;
    act(() => {
      result = mountOverlay<string>((done) => <Overlay done={done} />, { shield: true });
    });
    const note = await screen.findByLabelText("Note");
    const u = user();
    await u.click(screen.getByLabelText("Page field"));
    await u.click(note);
    expect(blurred).toHaveBeenCalledTimes(1);
    await u.click(screen.getByRole("button", { name: "Finish" }));
    await expect(result).resolves.toBe("done");
  });

  it("takes its shield away with it", async () => {
    const onOpenChange = jest.fn();
    render(<Page onOpenChange={onOpenChange} />);
    await settle();
    let result!: Promise<string>;
    act(() => {
      result = mountOverlay<string>((done) => <Overlay done={done} />, { shield: true });
    });
    await act(async () => {
      (await screen.findByRole("button", { name: "Finish" })).click();
    });
    await result;
    expect(document.querySelector("[data-slot='mounted-overlay']")).toBeNull();
  });
});

describe("select on page with no modal layer", () => {
  it("is not a modal layer itself, so its shield stays off and the page is as without it", async () => {
    render(<input aria-label="Page field" />);
    const tool = createSelectOnPageTool({ offerPicture: false });
    const context: FeedbackAttachmentContext = {
      files: [],
      hidePanel: jest.fn(),
      showPanel: jest.fn(),
      filesLeft: 5,
      details: [],
      textBudget: 4000,
    };
    let result!: ReturnType<FeedbackAttachmentTool["run"]>;
    await act(async () => {
      result = tool.run(context);
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    await waitFor(() => expect(document.querySelector("[data-page-notes-overlay]")).not.toBeNull());
    // Nothing the real overlay renders is a layer that makes the page inert.
    expect(findTopModalLayer(document)).toBeNull();
    await user().keyboard("{Escape}");
    await act(async () => {
      await result;
    });
  });
});

describe("select on page above a modal layer", () => {
  it("opens its overlay over the layer, and Escape ends the tool before it closes the layer", async () => {
    const onOpenChange = jest.fn();
    render(<Page onOpenChange={onOpenChange} />);
    await settle();
    const tool = createSelectOnPageTool({ offerPicture: false });
    const context: FeedbackAttachmentContext = {
      files: [],
      hidePanel: jest.fn(),
      showPanel: jest.fn(),
      filesLeft: 5,
      details: [],
      textBudget: 4000,
    };
    let result!: ReturnType<FeedbackAttachmentTool["run"]>;
    await act(async () => {
      result = tool.run(context);
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    const bar = await waitFor(() => {
      const found = document.querySelector("[data-page-notes-overlay]");
      if (!found) throw new Error("no overlay yet");
      return found;
    });
    expect(bar).toBeInTheDocument();
    const u = user();
    // A press on the tool's own bar is not a press outside the layer.
    const done = bar.querySelector("button") as HTMLElement;
    await u.pointer({ keys: "[MouseLeft>]", target: done });
    await u.pointer({ keys: "[/MouseLeft]", target: done });
    expect(onOpenChange).not.toHaveBeenCalled();
    // Escape: the tool ends (with no notes), and the layer is still open.
    await u.keyboard("{Escape}");
    await act(async () => {
      await result;
    });
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(layerOf()).toBeInTheDocument();
    await waitFor(() => expect(document.querySelector("[data-page-notes-overlay]")).toBeNull());
    // And the next Escape is the layer's own.
    await u.keyboard("{Escape}");
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
