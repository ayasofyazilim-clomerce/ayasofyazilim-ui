import * as React from "react";
import * as ReactDOM from "react-dom";
import * as ReactDOMClient from "react-dom/client";
import * as JsxRuntime from "react/jsx-runtime";
import * as JsxDevRuntime from "react/jsx-dev-runtime";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import * as AlertDialogModule from "@ayasofyazilim-clomerce/ui/components/alert-dialog";
import * as DialogModule from "@ayasofyazilim-clomerce/ui/components/dialog";
import * as DropdownMenuModule from "@ayasofyazilim-clomerce/ui/components/dropdown-menu";
import * as PopoverModule from "@ayasofyazilim-clomerce/ui/components/popover";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from "@ayasofyazilim-clomerce/ui/components/drawer";
import * as SheetModule from "@ayasofyazilim-clomerce/ui/components/sheet";
import * as LauncherModule from "@ayasofyazilim-clomerce/ui/custom/feedback-launcher";
import type { FeedbackAttachmentTool } from "@ayasofyazilim-clomerce/ui/custom/feedback-launcher";

/**
 * The panel is put on `body`, above a modal layer that has made `body` inert. Radix keeps track of its layers per copy of
 * its `dismissable-layer` package, and an app often has two: the library takes `Popover` from the umbrella `radix-ui`, and
 * `Dialog` and `Sheet` (`@radix-ui/react-dialog`, as vaul does), `AlertDialog` (`@radix-ui/react-alert-dialog`) and
 * `DropdownMenu` (`@radix-ui/react-dropdown-menu`) from packages of their own, and the app's lockfile can resolve those to
 * different versions of it. Then the popover does not know that the dialog turned
 * `pointer-events` off on `body` (the panel stays inert), the dialog does not know that the panel is a layer above it (a
 * press on a menu in the panel, or Escape, reaches the dialog as if it were the top one), and each focus trap pulls focus
 * back from the other.
 *
 * A test run installs one copy, so the two-copy case is made here: the launcher (with its popover, its menus and the alert
 * dialog, which land on one copy in the app where this was seen) is loaded in an isolated module registry that shares only React. Everything here
 * drives the panel with user-event's pointer-events check ON (the other layer tests turn it off), at a desktop width.
 */

const { Dialog, DialogContent, DialogDescription, DialogTitle } = DialogModule;
const { Sheet, SheetContent, SheetDescription, SheetTitle } = SheetModule;
const { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } = DropdownMenuModule;
const { Popover, PopoverAnchor, PopoverContent } = PopoverModule;

/** A page's autocomplete: a popover that leaves focus in its input, as most do. */
function Autocomplete() {
  const [open, setOpen] = React.useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <input aria-label="City" onChange={(event) => setOpen(event.target.value.length > 0)} />
      </PopoverAnchor>
      <PopoverContent onOpenAutoFocus={(event) => event.preventDefault()}>
        <div role="listbox" aria-label="Cities">
          <div role="option" aria-selected="false">
            Somewhere
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}

jest.setTimeout(90000);

type Modules = {
  FeedbackLauncher: typeof LauncherModule.FeedbackLauncher;
  AlertDialog: typeof AlertDialogModule;
};

const oneCopy: Modules = { FeedbackLauncher: LauncherModule.FeedbackLauncher, AlertDialog: AlertDialogModule };

let twoCopies: Modules;
beforeAll(() => {
  jest.isolateModules(() => {
    jest.doMock("react", () => React);
    jest.doMock("react-dom", () => ReactDOM);
    jest.doMock("react-dom/client", () => ReactDOMClient);
    jest.doMock("react/jsx-runtime", () => JsxRuntime);
    jest.doMock("react/jsx-dev-runtime", () => JsxDevRuntime);
    // The library's own Dialog, Sheet and Drawer take `@radix-ui/react-dialog` directly, so the launcher's sheet is in the
    // dialog's copy, not the popover's: it is the popover, the menus and the alert dialog that are in the other one.
    jest.doMock("@ayasofyazilim-clomerce/ui/components/sheet", () => SheetModule);
    jest.doMock("@ayasofyazilim-clomerce/ui/components/dialog", () => DialogModule);
    /* eslint-disable @typescript-eslint/no-require-imports */
    twoCopies = {
      FeedbackLauncher: (require("@ayasofyazilim-clomerce/ui/custom/feedback-launcher") as typeof LauncherModule)
        .FeedbackLauncher,
      AlertDialog: require("@ayasofyazilim-clomerce/ui/components/alert-dialog") as typeof AlertDialogModule,
    };
    /* eslint-enable @typescript-eslint/no-require-imports */
  });
});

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

/**
 * Two focus traps that fight call `focus()` on each other until the stack overflows, and a test that has that to wait for
 * hangs for minutes instead of failing. A test that calls `focus()` this often has such a fight: the call after the limit
 * throws, which ends the fight, and the test fails.
 */
const FOCUS_CALL_LIMIT = 2000;
let focusCalls = 0;
const realFocus = HTMLElement.prototype.focus;
beforeEach(() => {
  focusCalls = 0;
  HTMLElement.prototype.focus = function focus(this: HTMLElement, options?: FocusOptions) {
    focusCalls += 1;
    if (focusCalls > FOCUS_CALL_LIMIT) {
      throw new Error("Focus is being pulled back and forth: two focus traps are fighting each other");
    }
    return realFocus.call(this, options);
  };
});
afterEach(() => {
  HTMLElement.prototype.focus = realFocus;
  expect(focusCalls).toBeLessThanOrEqual(FOCUS_CALL_LIMIT);
});

const user = () => userEvent.setup({ delay: null });

/** Radix listens for a press outside the layer after a tick. */
const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 5));
  });

type Kind = "dialog" | "alert-dialog" | "sheet" | "drawer";

function Layer({
  kind,
  modules,
  onOpenChange,
  onEscapeKeyDown,
}: {
  kind: Kind;
  modules: Modules;
  onOpenChange: (open: boolean) => void;
  onEscapeKeyDown?: (event: KeyboardEvent) => void;
}) {
  const { AlertDialog, AlertDialogContent, AlertDialogTitle, AlertDialogDescription, AlertDialogCancel } =
    modules.AlertDialog;
  switch (kind) {
    case "dialog":
      return (
        <Dialog open onOpenChange={onOpenChange}>
          <DialogContent onEscapeKeyDown={onEscapeKeyDown}>
            <DialogTitle>Record</DialogTitle>
            <DialogDescription>Details</DialogDescription>
            <button type="button">Edit record</button>
            <Autocomplete />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button">App menu</button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem>App item</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </DialogContent>
        </Dialog>
      );
    case "alert-dialog":
      return (
        <AlertDialog open onOpenChange={onOpenChange}>
          <AlertDialogContent>
            <AlertDialogTitle>Delete</AlertDialogTitle>
            <AlertDialogDescription>This cannot be undone</AlertDialogDescription>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
          </AlertDialogContent>
        </AlertDialog>
      );
    case "sheet":
      return (
        <Sheet open onOpenChange={onOpenChange}>
          <SheetContent>
            <SheetTitle>Record</SheetTitle>
            <SheetDescription>Details</SheetDescription>
            <button type="button">Edit record</button>
          </SheetContent>
        </Sheet>
      );
    default:
      return (
        <Drawer open onOpenChange={onOpenChange} direction="right">
          <DrawerContent>
            <DrawerTitle>Record</DrawerTitle>
            <DrawerDescription>Details</DrawerDescription>
            <button type="button">Edit record</button>
          </DrawerContent>
        </Drawer>
      );
  }
}

const VISIBILITY = [
  { value: "Private", label: "Only me" },
  { value: "Public", label: "Everyone" },
];

function Page({
  kind,
  modules,
  onOpenChange,
  onSubmit = jest.fn().mockResolvedValue(undefined),
  tools,
  onLayerEscape,
  children,
}: {
  kind: Kind;
  modules: Modules;
  onOpenChange: (open: boolean) => void;
  onSubmit?: () => Promise<void>;
  tools?: FeedbackAttachmentTool[];
  /** The layer's own `onEscapeKeyDown` (a dialog only). */
  onLayerEscape?: (event: KeyboardEvent) => void;
  children?: React.ReactNode;
}) {
  const { FeedbackLauncher } = modules;
  return (
    <>
      <main>
        <button type="button">On the page</button>
      </main>
      <FeedbackLauncher
        onSubmit={onSubmit}
        modalLayers
        visibilityOptions={VISIBILITY}
        defaultVisibility="Private"
        attachmentTools={tools}
      />
      <Layer kind={kind} modules={modules} onOpenChange={onOpenChange} onEscapeKeyDown={onLayerEscape} />
      {children}
    </>
  );
}

/**
 * A tool that opens a dialog of its own without hiding the panel. A modal dialog is a new layer, so the launcher brings the
 * panel above it (the draft stays): what is on top is what Escape closes first.
 */
function ToolDialogPage({ modules, onOpenChange }: { modules: Modules; onOpenChange: (open: boolean) => void }) {
  const [toolOpen, setToolOpen] = React.useState(false);
  const finish = React.useRef<(value: null) => void>(() => undefined);
  const tools = React.useMemo<FeedbackAttachmentTool[]>(
    () => [
      {
        id: "ask",
        label: "Ask a question",
        needsFileRoom: false,
        run: () => {
          setToolOpen(true);
          return new Promise<null>((resolve) => {
            finish.current = resolve;
          });
        },
      },
    ],
    []
  );
  return (
    <Page kind="dialog" modules={modules} onOpenChange={onOpenChange} tools={tools}>
      <Dialog
        open={toolOpen}
        onOpenChange={(next) => {
          setToolOpen(next);
          if (!next) finish.current(null);
        }}
      >
        <DialogContent>
          <DialogTitle>Tool dialog</DialogTitle>
          <DialogDescription>Opened by a tool</DialogDescription>
          <button type="button">Inside the tool dialog</button>
        </DialogContent>
      </Dialog>
    </Page>
  );
}

const field = () => screen.findByLabelText("What happened?");
const panelGone = () => waitFor(() => expect(screen.queryByLabelText("What happened?")).toBeNull());
const menuButton = () => screen.getByRole("button", { name: /Who can see this\?/ });
const escape = async () => {
  await act(async () => {
    document.activeElement?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })
    );
  });
};
async function openPanel(
  onOpenChange: jest.Mock,
  kind: Kind,
  modules: Modules,
  onLayerEscape?: (event: KeyboardEvent) => void
) {
  render(<Page kind={kind} modules={modules} onOpenChange={onOpenChange} onLayerEscape={onLayerEscape} />);
  await settle();
  const u = user();
  await u.click(await screen.findByRole("button", { name: "Send feedback" }));
  return { u, text: await field() };
}

const KINDS: Kind[] = ["dialog", "alert-dialog", "sheet", "drawer"];

describe.each([
  ["one copy of Radix", oneCopy],
  ["two copies of Radix", undefined],
])("the panel above a layer, with %s", (_name, fixed) => {
  const modules = () => fixed ?? twoCopies;

  describe.each(KINDS)("a %s at desktop width", (kind) => {
    it("can be clicked and typed into, and the layer stays open", async () => {
      const onOpenChange = jest.fn();
      const { u, text } = await openPanel(onOpenChange, kind, modules());
      expect(document.querySelector("[data-slot='popover-content']")).toBeInTheDocument();
      // Focus goes to the text box on open: a layer of another copy of Radix must not pull it back.
      await waitFor(() => expect(text).toHaveFocus());
      await u.click(text);
      await u.type(text, "The save button does nothing");
      expect(text).toHaveValue("The save button does nothing");
      expect(onOpenChange).not.toHaveBeenCalled();
    });

    it("closes with Escape on its own, and the layer with the next one", async () => {
      const onOpenChange = jest.fn();
      const { u, text } = await openPanel(onOpenChange, kind, modules());
      await u.click(text);
      await escape();
      await panelGone();
      expect(onOpenChange).not.toHaveBeenCalled();
      // Focus is back in the layer, on the launcher's button, so the next Escape is the layer's.
      await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Send feedback" })));
      await escape();
      await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
      expect(onOpenChange).toHaveBeenCalledTimes(1);
    });
  });

  describe.each(KINDS)("Escape with focus on the panel's own container, in a %s", (kind) => {
    // Radix makes the content that holds the panel focusable (`tabindex="-1"`), and a press on its blank part, or the
    // close button of the sheet, puts focus there: it is outside the panel's own wrapper but still the panel.
    it("closes the panel, not the layer", async () => {
      const onOpenChange = jest.fn();
      await openPanel(onOpenChange, kind, modules());
      const content = document.querySelector("[data-slot='popover-content']") as HTMLElement;
      expect(content.getAttribute("tabindex")).toBe("-1");
      act(() => content.focus());
      expect(content).toHaveFocus();
      await escape();
      await panelGone();
      expect(onOpenChange).not.toHaveBeenCalled();
    });
  });

  describe("a menu in the panel, in a dialog", () => {
    it("takes a choice without closing the dialog or the panel", async () => {
      const onOpenChange = jest.fn();
      const { u } = await openPanel(onOpenChange, "dialog", modules());
      await u.click(menuButton());
      await u.click(await screen.findByRole("menuitemradio", { name: "Everyone" }));
      expect(screen.getByRole("button", { name: "Who can see this? Everyone" })).toBeInTheDocument();
      expect(onOpenChange).not.toHaveBeenCalled();
      expect(await field()).toBeInTheDocument();
    });

    it("closes with Escape first, then the panel, then the dialog", async () => {
      const onOpenChange = jest.fn();
      const { u } = await openPanel(onOpenChange, "dialog", modules());
      await u.click(menuButton());
      await screen.findByRole("menu");
      await escape();
      await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
      expect(await field()).toBeInTheDocument();
      expect(onOpenChange).not.toHaveBeenCalled();
      await escape();
      await panelGone();
      expect(onOpenChange).not.toHaveBeenCalled();
      await escape();
      await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    });
  });

  describe("Escape and the layers around the panel", () => {
    it("does not run the layer's own onEscapeKeyDown for the key that closes the panel", async () => {
      const onOpenChange = jest.fn();
      const onLayerEscape = jest.fn();
      await openPanel(onOpenChange, "dialog", modules(), onLayerEscape);
      await escape();
      await panelGone();
      expect(onLayerEscape).not.toHaveBeenCalled();
      expect(onOpenChange).not.toHaveBeenCalled();
      await escape();
      await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
      expect(onLayerEscape).toHaveBeenCalledTimes(1);
    });
  });

  describe("the panel while one of its menus is open", () => {
    it("is inert, as Radix makes it without a layer under it, and takes pointer events again when the menu closes", async () => {
      const onOpenChange = jest.fn();
      const { u } = await openPanel(onOpenChange, "dialog", modules());
      const content = document.querySelector("[data-slot='popover-content']") as HTMLElement;
      expect(content.style.pointerEvents).toBe("auto");
      await u.click(menuButton());
      await screen.findByRole("menu");
      await waitFor(() => expect(content.style.pointerEvents).not.toBe("auto"));
      await escape();
      await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
      await waitFor(() => expect(content.style.pointerEvents).toBe("auto"));
    });
  });

  describe("a press inside a menu of the panel that does not choose anything", () => {
    it("leaves the next press on the layer's overlay able to close the menu", async () => {
      const onOpenChange = jest.fn();
      const { u } = await openPanel(onOpenChange, "dialog", modules());
      await u.click(menuButton());
      const menu = await screen.findByRole("menu");
      await settle();
      const label = Array.from(menu.querySelectorAll<HTMLElement>("*")).find(
        (element) => element.textContent === "Who can see this?" && element.children.length === 0
      ) as HTMLElement;
      expect(label).toBeDefined();
      await u.pointer({ keys: "[MouseLeft]", target: label });
      await settle();
      expect(screen.queryByRole("menu")).toBeInTheDocument();
      const overlay = document.querySelector("[data-slot='dialog-overlay']") as HTMLElement;
      await u.pointer({ keys: "[MouseLeft]", target: overlay });
      await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    });

    it("refuses the dismissal that a layer asks for on a press inside the menu, and only there", async () => {
      // What the layer's copy of Radix dispatches on the target of a press it takes for outside it, and closes on unless
      // it is prevented. jsdom does not make a layer ask for it on this press, so it is sent by hand.
      const { u } = await openPanel(jest.fn(), "dialog", modules());
      await u.click(menuButton());
      const menu = await screen.findByRole("menu");
      await settle();
      const ask = (target: Element) => {
        const event = new CustomEvent("dismissableLayer.pointerDownOutside", {
          bubbles: false,
          cancelable: true,
          detail: { originalEvent: new MouseEvent("pointerdown") },
        });
        target.dispatchEvent(event);
        return event.defaultPrevented;
      };
      expect(ask(menu)).toBe(true);
      expect(ask(screen.getByText("Edit record"))).toBe(false);
    });

    it("does not let the layer take a press inside the menu for one outside it", async () => {
      const onOpenChange = jest.fn();
      const { u } = await openPanel(onOpenChange, "dialog", modules());
      await u.click(menuButton());
      const menu = await screen.findByRole("menu");
      await settle();
      const label = Array.from(menu.querySelectorAll<HTMLElement>("*")).find(
        (element) => element.textContent === "Who can see this?" && element.children.length === 0
      ) as HTMLElement;
      await u.pointer({ keys: "[MouseLeft]", target: label });
      await settle();
      expect(onOpenChange).not.toHaveBeenCalled();
      expect(screen.queryByRole("menu")).toBeInTheDocument();
    });
  });

  describe("a dialog that a tool opens without hiding the panel", () => {
    it("has the panel above it: Escape closes the panel, then the dialog, then the layer", async () => {
      const onOpenChange = jest.fn();
      render(<ToolDialogPage modules={modules()} onOpenChange={onOpenChange} />);
      await settle();
      const u = user();
      await u.click(await screen.findByRole("button", { name: "Send feedback" }));
      await field();
      await u.click(await screen.findByRole("button", { name: "Ask a question" }));
      await screen.findByRole("dialog", { name: "Tool dialog" });
      // The panel was brought above the new layer, and its draft box has focus again.
      await waitFor(() => expect(screen.getByLabelText("What happened?")).toHaveFocus());
      await escape();
      await panelGone();
      expect(screen.getByRole("dialog", { name: "Tool dialog" })).toBeInTheDocument();
      expect(onOpenChange).not.toHaveBeenCalled();
      await escape();
      await waitFor(() => expect(screen.queryByRole("dialog", { name: "Tool dialog" })).toBeNull());
      expect(onOpenChange).not.toHaveBeenCalled();
      await escape();
      await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
      expect(onOpenChange).toHaveBeenCalledTimes(1);
    });
  });

  describe.each(KINDS)("on a narrow screen, where the panel is a sheet, in a %s", (kind) => {
    beforeEach(() => {
      viewportWidth = 375;
    });

    it("can be typed into, takes a menu choice, and closes with Escape on its own", async () => {
      const onOpenChange = jest.fn();
      const { u, text } = await openPanel(onOpenChange, kind, modules());
      await u.click(text);
      await u.type(text, "Narrow");
      expect(text).toHaveValue("Narrow");
      await u.click(menuButton());
      await u.click(await screen.findByRole("menuitemradio", { name: "Everyone" }));
      expect(onOpenChange).not.toHaveBeenCalled();
      await u.click(menuButton());
      await screen.findByRole("menu");
      await escape();
      await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
      expect(await field()).toBeInTheDocument();
      await escape();
      await panelGone();
      expect(onOpenChange).not.toHaveBeenCalled();
    });
  });

  describe.each(KINDS)("on a narrow screen, with focus on the sheet itself, in a %s", (kind) => {
    beforeEach(() => {
      viewportWidth = 375;
    });

    it("closes the sheet with Escape when focus is on its container or its own close button, not the layer", async () => {
      const onOpenChange = jest.fn();
      const { text } = await openPanel(onOpenChange, kind, modules());
      const sheet = text.closest("[data-slot='sheet-content']") as HTMLElement;
      expect(sheet.getAttribute("tabindex")).toBe("-1");
      act(() => sheet.focus());
      expect(sheet).toHaveFocus();
      await escape();
      await panelGone();
      expect(onOpenChange).not.toHaveBeenCalled();
    });

    it("does the same from the close button that the sheet brings", async () => {
      const onOpenChange = jest.fn();
      const { text } = await openPanel(onOpenChange, kind, modules());
      const sheet = text.closest("[data-slot='sheet-content']") as HTMLElement;
      const close = Array.from(sheet.querySelectorAll("button")).find(
        (button) => button.closest("[data-slot='feedback-launcher-panel']") === null
      ) as HTMLElement;
      expect(close).toBeDefined();
      act(() => close.focus());
      expect(close).toHaveFocus();
      await escape();
      await panelGone();
      expect(onOpenChange).not.toHaveBeenCalled();
    });
  });

  describe("on a narrow screen, in a dialog", () => {
    beforeEach(() => {
      viewportWidth = 375;
    });

    it("closes with the first press on the overlay, also after a press inside the sheet", async () => {
      const onOpenChange = jest.fn();
      const { u, text } = await openPanel(onOpenChange, "dialog", modules());
      await u.click(text);
      const overlays = Array.from(document.querySelectorAll<HTMLElement>("[data-slot='sheet-overlay']"));
      const overlay = overlays[overlays.length - 1] as HTMLElement;
      await u.click(overlay);
      await panelGone();
      expect(onOpenChange).not.toHaveBeenCalled();
    });
  });
});

describe("Escape and a popover of the page that opened after the panel and left focus in the layer, with one copy of Radix", () => {
  it("closes the popover first, then the panel, then the layer", async () => {
    const onOpenChange = jest.fn();
    const { u } = await openPanel(onOpenChange, "dialog", oneCopy);
    const city = screen.getByRole("textbox", { name: "City" });
    await u.click(city);
    await u.keyboard("a");
    await screen.findByRole("listbox", { name: "Cities" });
    // The popover did not take focus (as an autocomplete does not): it is still in the layer, and the popover is the top layer.
    expect(city).toHaveFocus();
    await escape();
    await waitFor(() => expect(screen.queryByRole("listbox", { name: "Cities" })).toBeNull());
    expect(await field()).toBeInTheDocument();
    await escape();
    await panelGone();
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});

describe.each([
  ["one copy of Radix", oneCopy],
  ["two copies of Radix", undefined],
])("Escape and a layer that the page keeps on `body` after the panel, with %s", (_name, fixed) => {
  const modules = () => fixed ?? twoCopies;

  /** A list of options that a page's own widget puts on `body` and keeps there, hidden while it is closed. */
  function keepList(hide: (list: HTMLElement) => void): HTMLElement {
    const list = document.createElement("div");
    list.setAttribute("role", "listbox");
    list.textContent = "Kept list";
    hide(list);
    document.body.append(list);
    return list;
  }
  let list: HTMLElement | null = null;
  afterEach(() => list?.remove());

  it.each<[string, (list: HTMLElement) => void]>([
    ["display: none", (kept) => (kept.style.display = "none")],
    ["visibility: hidden", (kept) => (kept.style.visibility = "hidden")],
    ["the hidden attribute", (kept) => (kept.hidden = true)],
  ])("closes the panel, not the layer, when that one is not drawn (%s)", async (_how, hide) => {
    const onOpenChange = jest.fn();
    await openPanel(onOpenChange, "dialog", modules());
    list = keepList(hide);
    act(() => screen.getByRole("button", { name: "Edit record" }).focus());
    await escape();
    await panelGone();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("does not take the key while that one is drawn, `aria-hidden` or not", async () => {
    await openPanel(jest.fn(), "dialog", modules());
    // The panel's claim would stop the key at the window: one that is not taken gets to the document.
    const heard = jest.fn();
    document.addEventListener("keydown", heard, true);
    try {
      list = keepList((kept) => kept.setAttribute("aria-hidden", "true"));
      act(() => screen.getByRole("button", { name: "Edit record" }).focus());
      await escape();
      expect(heard).toHaveBeenCalledTimes(1);
    } finally {
      document.removeEventListener("keydown", heard, true);
    }
  });
});

describe("Escape and a menu of the page that opened in the layer after the panel, with one copy of Radix", () => {
  // With two copies, which of the menu and the panel closes is Radix's to say, with the panel's claim as without it: the
  // copies do not know each other's layers. With one, the menu is the top layer, as it is without the claim.
  it("is left to a menu of the page that opened in the layer after the panel", async () => {
    const onOpenChange = jest.fn();
    const { u } = await openPanel(onOpenChange, "dialog", oneCopy);
    await u.click(screen.getByRole("button", { name: "App menu" }));
    await screen.findByRole("menuitem", { name: "App item" });
    // Focus is in the menu, which is above the panel: it is what Escape closes, as it is without the panel's claim.
    await escape();
    await waitFor(() => expect(screen.queryByRole("menuitem", { name: "App item" })).toBeNull());
    expect(await field()).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
    // Focus is back on the menu's button, in the layer: the panel is the top one again.
    await escape();
    await panelGone();
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});

describe.each([
  ["one copy of Radix", oneCopy],
  ["two copies of Radix", undefined],
])("the layer's own handlers for what is outside it, with %s", (_name, fixed) => {
  async function openAbove() {
    const { FeedbackLauncher } = fixed ?? twoCopies;
    const pointer = jest.fn();
    const focus = jest.fn();
    const interact = jest.fn();
    render(
      <>
        <FeedbackLauncher onSubmit={jest.fn().mockResolvedValue(undefined)} modalLayers />
        <Dialog open>
          <DialogContent
            onPointerDownOutside={pointer}
            onFocusOutside={focus}
            onInteractOutside={interact}
          >
            <DialogTitle>Record</DialogTitle>
            <DialogDescription>Details</DialogDescription>
          </DialogContent>
        </Dialog>
      </>
    );
    await settle();
    const u = user();
    // The handlers are heard: a press on the layer's overlay is outside it.
    await u.click(document.querySelector("[data-slot='dialog-overlay']") as HTMLElement);
    await settle();
    expect(pointer).toHaveBeenCalledTimes(1);
    expect(interact).toHaveBeenCalled();
    for (const handler of [pointer, focus, interact]) handler.mockClear();
    await u.click(await screen.findByRole("button", { name: "Send feedback" }));
    return { u, text: await field(), pointer, focus, interact };
  }

  it("does not run them for a press or focus on the panel", async () => {
    const { u, text, pointer, focus, interact } = await openAbove();
    await u.click(text);
    await settle();
    expect(text).toHaveFocus();
    expect(pointer).not.toHaveBeenCalled();
    expect(focus).not.toHaveBeenCalled();
    expect(interact).not.toHaveBeenCalled();
  });
});

describe("the stacking of the panel and its menus above a layer", () => {
  it("puts the panel one above the layer and a menu of the panel one above the panel", async () => {
    const { FeedbackLauncher } = oneCopy;
    render(
      <>
        <FeedbackLauncher
          onSubmit={jest.fn().mockResolvedValue(undefined)}
          modalLayers
          visibilityOptions={VISIBILITY}
          defaultVisibility="Private"
        />
        <Dialog open>
          <DialogContent style={{ zIndex: 70 }}>
            <DialogTitle>Record</DialogTitle>
            <DialogDescription>Details</DialogDescription>
          </DialogContent>
        </Dialog>
      </>
    );
    await settle();
    const u = user();
    await u.click(await screen.findByRole("button", { name: "Send feedback" }));
    await field();
    expect((document.querySelector("[data-slot='popover-content']") as HTMLElement).style.zIndex).toBe("71");
    await u.click(menuButton());
    expect(((await screen.findByRole("menu")) as HTMLElement).style.zIndex).toBe("72");
  });
});

describe("the panel without a layer, or with `modalLayers` off", () => {
  it("is left as it was: no `pointer-events` of its own, and Escape is Radix's", async () => {
    const { FeedbackLauncher } = oneCopy;
    render(
      <>
        <main>
          <button type="button">On the page</button>
        </main>
        <FeedbackLauncher onSubmit={jest.fn().mockResolvedValue(undefined)} modalLayers />
      </>
    );
    await settle();
    const u = user();
    await u.click(await screen.findByRole("button", { name: "Send feedback" }));
    const text = await field();
    const panel = document.querySelector("[data-slot='popover-content']") as HTMLElement;
    expect(panel.style.pointerEvents).toBe("");
    await u.type(text, "Plain");
    await escape();
    await panelGone();
  });

  it("does not take `pointer-events` with the option off, even above a layer", async () => {
    // With two copies the popover does not know the layer, so its content has none of its own unless the launcher gives it.
    const { FeedbackLauncher } = twoCopies;
    render(
      <>
        <FeedbackLauncher open onSubmit={jest.fn().mockResolvedValue(undefined)} />
        <Dialog open>
          <DialogContent>
            <DialogTitle>Record</DialogTitle>
            <DialogDescription>Details</DialogDescription>
          </DialogContent>
        </Dialog>
      </>
    );
    await field();
    const panel = document.querySelector("[data-slot='popover-content']") as HTMLElement;
    expect(panel).toBeInTheDocument();
    expect(panel.style.pointerEvents).toBe("");
  });
});
