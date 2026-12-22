import * as React from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@ayasofyazilim-clomerce/ui/components/dialog";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@ayasofyazilim-clomerce/ui/components/sheet";
import { useTopModalLayer } from "@ayasofyazilim-clomerce/ui/hooks/use-top-modal-layer";
import {
  findModalLayers,
  findTopModalLayer,
  layerZIndex,
  shieldFromModalLayer,
} from "@ayasofyazilim-clomerce/ui/lib/modal-layer";

/**
 * A modal layer makes the rest of the page inert: the page hears nothing, is hidden from screen readers, cannot take
 * focus, and a press outside closes the layer. These tests use the real Radix dialog of the library, so what they claim
 * about "the layer" is what the layer does, and each shielding test has a control without the shield that fails.
 */

function OpenDialog({
  onOpenChange = () => {},
  style,
  children,
}: {
  onOpenChange?: (open: boolean) => void;
  style?: React.CSSProperties;
  children?: React.ReactNode;
}) {
  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent style={style}>
        <DialogTitle>Record</DialogTitle>
        <DialogDescription>Details</DialogDescription>
        <button type="button">Inside</button>
        {children}
      </DialogContent>
    </Dialog>
  );
}

/** Something put on the page after the dialog opened, as a tool's overlay is. */
function addToBody(html: string): HTMLElement {
  const host = document.createElement("div");
  host.innerHTML = html;
  document.body.appendChild(host);
  return host;
}

afterEach(() => {
  document.body.innerHTML = "";
});

describe("findTopModalLayer", () => {
  it("is null while the page is live", () => {
    render(<button type="button">Page</button>);
    expect(findTopModalLayer()).toBeNull();
    expect(findModalLayers()).toEqual([]);
  });

  it("finds the content of an open Dialog, and nothing once it is closed", () => {
    const { rerender } = render(<OpenDialog />);
    const layer = findTopModalLayer();
    expect(layer).not.toBeNull();
    expect(layer?.getAttribute("data-slot")).toBe("dialog-content");
    rerender(
      <Dialog open={false}>
        <DialogContent>
          <DialogTitle>Record</DialogTitle>
          <DialogDescription>Details</DialogDescription>
        </DialogContent>
      </Dialog>
    );
    expect(findTopModalLayer()).toBeNull();
  });

  it("is the last of nested layers, and a Sheet counts too", () => {
    render(
      <OpenDialog>
        <Sheet open>
          <SheetContent>
            <SheetTitle>Nested</SheetTitle>
            <SheetDescription>Nested layer</SheetDescription>
          </SheetContent>
        </Sheet>
      </OpenDialog>
    );
    const layers = findModalLayers();
    expect(layers.map((layer) => layer.getAttribute("data-slot"))).toEqual([
      "dialog-content",
      "sheet-content",
    ]);
    expect(findTopModalLayer()).toBe(layers[1]);
  });

  it("leaves out a layer that `ignore` names", () => {
    render(
      <OpenDialog>
        <Sheet open>
          <SheetContent>
            <SheetTitle>Nested</SheetTitle>
            <SheetDescription>Nested layer</SheetDescription>
          </SheetContent>
        </Sheet>
      </OpenDialog>
    );
    const top = findTopModalLayer(
      document,
      (layer) => layer.getAttribute("data-slot") === "sheet-content"
    );
    expect(top?.getAttribute("data-slot")).toBe("dialog-content");
  });

  it("finds an element that says aria-modal, and not a native dialog that is not modal", () => {
    addToBody(`<div role="dialog" aria-modal="true" id="a">A</div>`);
    addToBody(`<dialog open id="b">B</dialog>`);
    // `show()` makes an open dialog that is not modal; a DOM that cannot tell is treated the same way.
    expect(findModalLayers().map((layer) => layer.id)).toEqual(["a"]);
  });

  it("reads the z-index of a layer", () => {
    render(<OpenDialog style={{ zIndex: 70 }} />);
    expect(layerZIndex(findTopModalLayer() as HTMLElement)).toBe(70);
  });
});

describe("what a Dialog does to the page (the premise of the shield)", () => {
  it("hides what was on the page when it opened from screen readers, and not what is added later", () => {
    const view = render(<OpenDialog />);
    // The container of the app, next to the portal of the dialog, is hidden...
    expect(view.container.closest("[aria-hidden='true']") ?? view.container).toHaveAttribute(
      "aria-hidden",
      "true"
    );
    // ...and what is put on the page afterwards is not.
    const later = addToBody(`<button type="button">Later</button>`);
    expect(later.closest("[aria-hidden='true']")).toBeNull();
    expect(screen.getByRole("button", { name: "Later" })).toBeInTheDocument();
  });
});

describe("shieldFromModalLayer", () => {
  it("does not let a press in the shielded node close the layer, and does let a press elsewhere", async () => {
    const onOpenChange = jest.fn();
    render(<OpenDialog onOpenChange={onOpenChange} />);
    const tool = addToBody(`<button type="button" id="tool">Tool</button>`);
    const other = addToBody(`<button type="button" id="other">Other</button>`);
    const unshield = shieldFromModalLayer(tool);
    const user = userEvent.setup({ pointerEventsCheck: 0 });

    // Radix listens for a press outside after a tick.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
    });
    await user.click(tool.querySelector("#tool") as HTMLElement);
    expect(onOpenChange).not.toHaveBeenCalled();

    // The control: the same press on something that is not shielded closes the layer.
    await user.click(other.querySelector("#other") as HTMLElement);
    expect(onOpenChange).toHaveBeenCalledWith(false);
    unshield();
  });

  it("lets focus move from the layer into the shielded node, where the layer would pull it back", async () => {
    render(<OpenDialog />);
    const tool = addToBody(
      `<input id="tool-field" aria-label="Tool field" /><button id="free">Free</button>`
    );
    const field = tool.querySelector("#tool-field") as HTMLInputElement;
    const free = tool.querySelector("#free") as HTMLButtonElement;
    const inside = screen.getByRole("button", { name: "Inside" });

    // The control: focus that goes out of the layer to something that is not shielded comes back.
    act(() => inside.focus());
    act(() => free.focus());
    expect(document.activeElement).not.toBe(free);

    const unshield = shieldFromModalLayer(field);
    act(() => inside.focus());
    act(() => field.focus());
    expect(document.activeElement).toBe(field);

    // Focus within the node, and out of it, is not touched.
    act(() => inside.focus());
    expect(document.activeElement).toBe(inside);
    unshield();
  });

  it("lets focus move from one control of the shielded node to another", () => {
    render(<OpenDialog />);
    const tool = addToBody(
      `<button id="picker">Picker</button><textarea id="note" aria-label="Note"></textarea>`
    );
    const picker = tool.querySelector("#picker") as HTMLButtonElement;
    const note = tool.querySelector("#note") as HTMLTextAreaElement;
    const inside = screen.getByRole("button", { name: "Inside" });

    // The control: without the shield the layer takes each of these moves for leaving it and pulls focus back.
    act(() => inside.focus());
    act(() => picker.focus());
    expect(document.activeElement).toBe(inside);

    const unshield = shieldFromModalLayer(tool);
    act(() => inside.focus());
    act(() => picker.focus());
    expect(document.activeElement).toBe(picker);
    act(() => note.focus());
    expect(document.activeElement).toBe(note);
    unshield();
  });

  it("takes the shield away", async () => {
    const onOpenChange = jest.fn();
    render(<OpenDialog onOpenChange={onOpenChange} />);
    const tool = addToBody(`<button type="button" id="tool">Tool</button>`);
    shieldFromModalLayer(tool)();
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
    });
    await user.click(tool.querySelector("#tool") as HTMLElement);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("with `whileLayerOpen`, acts only while a layer is open", async () => {
    const onOpenChange = jest.fn();
    const seen = jest.fn();
    document.addEventListener("pointerdown", seen);
    const tool = addToBody(`<button type="button" id="tool">Tool</button>`);
    const unshield = shieldFromModalLayer(tool, { whileLayerOpen: true });
    const user = userEvent.setup({ pointerEventsCheck: 0 });

    // No layer: a press in the node reaches the page as if there were no shield.
    await user.click(tool.querySelector("#tool") as HTMLElement);
    expect(seen).toHaveBeenCalledTimes(1);

    // A layer opens: now the press is kept from it, and the layer stays open.
    const view = render(<OpenDialog onOpenChange={onOpenChange} />);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
    });
    seen.mockClear();
    await user.click(tool.querySelector("#tool") as HTMLElement);
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(seen).not.toHaveBeenCalled();

    // The layer goes: events pass again.
    view.unmount();
    await user.click(tool.querySelector("#tool") as HTMLElement);
    expect(seen).toHaveBeenCalledTimes(1);
    document.removeEventListener("pointerdown", seen);
    unshield();
  });

  it("with `whileLayerOpen`, lets the page see focus leave a field for the node while no layer is open", () => {
    // `focusout` is what React's `onBlur` listens to; the shield would stop it for a move into the node.
    const field = addToBody(`<input id="field" aria-label="Field" />`).querySelector("#field") as HTMLInputElement;
    const tool = addToBody(`<button type="button" id="tool">Tool</button>`);
    const left = jest.fn();
    field.addEventListener("focusout", left);
    const unshield = shieldFromModalLayer(tool, { whileLayerOpen: true });
    field.focus();
    (tool.querySelector("#tool") as HTMLElement).focus();
    expect(left).toHaveBeenCalledTimes(1);
    unshield();
    // The control: with the shield always on, that move is kept from the page.
    const always = shieldFromModalLayer(tool);
    (tool.querySelector("#tool") as HTMLElement).blur();
    field.focus();
    left.mockClear();
    (tool.querySelector("#tool") as HTMLElement).focus();
    expect(left).not.toHaveBeenCalled();
    always();
  });

  it("with `whileLayerOpen`, does not take the node itself for a layer", async () => {
    const seen = jest.fn();
    document.addEventListener("pointerdown", seen);
    const tool = addToBody(`<div aria-modal="true"><button type="button" id="tool">Tool</button></div>`);
    const unshield = shieldFromModalLayer(tool, { whileLayerOpen: true });
    await userEvent.setup({ pointerEventsCheck: 0 }).click(tool.querySelector("#tool") as HTMLElement);
    expect(seen).toHaveBeenCalledTimes(1);
    document.removeEventListener("pointerdown", seen);
    unshield();
  });

  it("stops events at the host after the handlers of what React rendered there have run", async () => {
    // A portal into `host`, as the launcher's button is: React listens on `host`, so the shield is put on it too.
    const host = document.createElement("div");
    document.body.appendChild(host);
    const { createPortal } = await import("react-dom");
    const seen: string[] = [];
    const documentSaw = jest.fn();
    document.addEventListener("pointerdown", documentSaw);
    function Portaled() {
      const [node, setNode] = React.useState<HTMLElement | null>(null);
      React.useEffect(() => (node ? shieldFromModalLayer(node, { host }) : undefined), [node]);
      return createPortal(
        <span ref={setNode}>
          <button type="button" onPointerDown={() => seen.push("react")}>
            In the portal
          </button>
        </span>,
        host
      );
    }
    render(<Portaled />);
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    await user.click(screen.getByRole("button", { name: "In the portal" }));
    expect(seen).toEqual(["react"]);
    expect(documentSaw).not.toHaveBeenCalled();
    document.removeEventListener("pointerdown", documentSaw);
  });
});

describe("useTopModalLayer", () => {
  function Probe({ enabled = true }: { enabled?: boolean }) {
    const layer = useTopModalLayer(enabled);
    return (
      <output data-testid="probe">
        {layer ? `${layer.element.getAttribute("data-slot")}:${layer.zIndex}` : "none"}
      </output>
    );
  }

  it("follows layers as they open and close", async () => {
    function Page({ open }: { open: boolean }) {
      return (
        <>
          <Probe />
          <Dialog open={open}>
            <DialogContent style={{ zIndex: 40 }}>
              <DialogTitle>Record</DialogTitle>
              <DialogDescription>Details</DialogDescription>
            </DialogContent>
          </Dialog>
        </>
      );
    }
    const { rerender } = render(<Page open={false} />);
    expect(screen.getByTestId("probe")).toHaveTextContent("none");
    rerender(<Page open />);
    await waitFor(() => expect(screen.getByTestId("probe")).toHaveTextContent("dialog-content:40"));
    rerender(<Page open={false} />);
    await waitFor(() => expect(screen.getByTestId("probe")).toHaveTextContent("none"));
  });

  it("finds a layer that was already open when it mounted", async () => {
    render(
      <>
        <OpenDialog style={{ zIndex: 55 }} />
        <Probe />
      </>
    );
    await waitFor(() => expect(screen.getByTestId("probe")).toHaveTextContent("dialog-content:55"));
  });

  it("watches nothing when it is off", () => {
    render(
      <>
        <OpenDialog />
        <Probe enabled={false} />
      </>
    );
    expect(screen.getByTestId("probe")).toHaveTextContent("none");
  });
});
