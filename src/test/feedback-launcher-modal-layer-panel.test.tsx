import * as React from "react";
import * as ReactDOM from "react-dom";
import * as ReactDOMClient from "react-dom/client";
import * as JsxRuntime from "react/jsx-runtime";
import * as JsxDevRuntime from "react/jsx-dev-runtime";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import * as AlertDialogModule from "@ayasofyazilim-clomerce/ui/components/alert-dialog";
import * as DialogModule from "@ayasofyazilim-clomerce/ui/components/dialog";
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
 * its `dismissable-layer` package, and an app often has two: the library takes `Dialog` and `Sheet` from
 * `@radix-ui/react-dialog` (and so does vaul) and `Popover` and `DropdownMenu` from the umbrella `radix-ui`, and the app's
 * lockfile can resolve those to different versions of it. Then the popover does not know that the dialog turned
 * `pointer-events` off on `body` (the panel stays inert), the dialog does not know that the panel is a layer above it (a
 * press on a menu in the panel, or Escape, reaches the dialog as if it were the top one), and each focus trap pulls focus
 * back from the other.
 *
 * A test run installs one copy, so the two-copy case is made here: the launcher (with the popover, the menus and the alert
 * dialog that come from the umbrella) is loaded in an isolated module registry that shares only React. Everything here
 * drives the panel with user-event's pointer-events check ON (the other layer tests turn it off), at a desktop width.
 */

const { Dialog, DialogContent, DialogDescription, DialogTitle } = DialogModule;
const { Sheet, SheetContent, SheetDescription, SheetTitle } = SheetModule;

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
    // dialog's copy, not the umbrella's: it is the popover, the menus and the alert dialog that are in the other one.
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

const user = () => userEvent.setup({ delay: null });

/** Radix listens for a press outside the layer after a tick. */
const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 5));
  });

type Kind = "dialog" | "alert-dialog" | "sheet" | "drawer";

function Layer({ kind, modules, onOpenChange }: { kind: Kind; modules: Modules; onOpenChange: (open: boolean) => void }) {
  const { AlertDialog, AlertDialogContent, AlertDialogTitle, AlertDialogDescription, AlertDialogCancel } =
    modules.AlertDialog;
  switch (kind) {
    case "dialog":
      return (
        <Dialog open onOpenChange={onOpenChange}>
          <DialogContent>
            <DialogTitle>Record</DialogTitle>
            <DialogDescription>Details</DialogDescription>
            <button type="button">Edit record</button>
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
  children,
}: {
  kind: Kind;
  modules: Modules;
  onOpenChange: (open: boolean) => void;
  onSubmit?: () => Promise<void>;
  tools?: FeedbackAttachmentTool[];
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
      <Layer kind={kind} modules={modules} onOpenChange={onOpenChange} />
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
async function openPanel(onOpenChange: jest.Mock, kind: Kind, modules: Modules) {
  render(<Page kind={kind} modules={modules} onOpenChange={onOpenChange} />);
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
    const { FeedbackLauncher } = oneCopy;
    render(
      <>
        <FeedbackLauncher onSubmit={jest.fn().mockResolvedValue(undefined)} />
        <Dialog open>
          <DialogContent>
            <DialogTitle>Record</DialogTitle>
            <DialogDescription>Details</DialogDescription>
          </DialogContent>
        </Dialog>
      </>
    );
    // The button stays on the page behind the layer; the panel is not used, so nothing of the panel is on the page.
    expect(document.querySelector("[data-slot='popover-content']")).toBeNull();
  });
});
