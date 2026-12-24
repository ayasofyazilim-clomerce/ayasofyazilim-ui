// Import the helper FIRST: its jest.mock calls must register before the table loads.
import { setupGridMocks } from "./helpers/grid-test-setup";
import * as React from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogTitle,
} from "../components/alert-dialog";
import {
  CommandDialog,
  CommandInput,
  CommandList,
} from "../components/command";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "../components/dialog";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerTitle,
} from "../components/drawer";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "../components/dropdown-menu";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "../components/hover-card";
import { Popover, PopoverContent, PopoverTrigger } from "../components/popover";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetTitle,
} from "../components/sheet";
import {
  Sidebar,
  SidebarProvider,
  SidebarTrigger,
} from "../components/sidebar";
import { ConfirmProvider, useConfirm } from "../custom/confirm-provider";
import TanstackTable from "../custom/tanstack-table";
import { tanstackTableCreateColumnsByRowData } from "../custom/tanstack-table/utils";

/**
 * A dialog opened from state has no Radix trigger, so Radix focuses nothing
 * when it closes. These tests are about where focus goes then.
 */

setupGridMocks();

// The phone sidebar is a Sheet only on a narrow screen.
jest.mock("../hooks/use-mobile", () => ({ useIsMobile: () => true }));

beforeAll(() => {
  // vaul reads window.matchMedia, which jsdom does not implement.
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
    }),
  });
});

type User = ReturnType<typeof userEvent.setup>;
type SetOpen = (open: boolean) => void;
type Panel = {
  open: boolean;
  setOpen: SetOpen;
  children?: React.ReactNode;
  onOk?: () => void;
  onCloseAutoFocus?: (event: Event) => void;
};

const button = (name: string) => screen.getByRole("button", { name });
const press = (name: string) => (user: User) => user.click(button(name));
const escape = (user: User) => user.keyboard("{Escape}");
/** Radix sends its close event in a timeout; this runs after it. */
const settle = () => act(() => new Promise((done) => setTimeout(done, 20)));

function Alert({ open, setOpen, children, onOk, ...content }: Panel) {
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogContent aria-describedby={undefined} {...content}>
        <AlertDialogTitle>Alert</AlertDialogTitle>
        {children}
        <AlertDialogCancel>Cancel</AlertDialogCancel>
        <AlertDialogAction onClick={onOk}>OK</AlertDialogAction>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function Plain({
  open,
  setOpen,
  children,
  root,
  close = "Cancel",
  ...content
}: Omit<Panel, "onOk"> & {
  root?: { modal?: boolean };
  close?: string;
  "data-testid"?: string;
}) {
  return (
    <Dialog open={open} onOpenChange={setOpen} {...root}>
      <DialogContent
        aria-describedby={undefined}
        showCloseButton={false}
        {...content}
      >
        <DialogTitle>Dialog</DialogTitle>
        {children}
        <DialogClose>{close}</DialogClose>
      </DialogContent>
    </Dialog>
  );
}

function SidePanel({ open, setOpen, children }: Panel) {
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent aria-describedby={undefined} data-testid="sheet">
        <SheetTitle>Sheet</SheetTitle>
        {children}
        <SheetClose>Cancel</SheetClose>
      </SheetContent>
    </Sheet>
  );
}

function BottomDrawer({ open, setOpen, children }: Panel) {
  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerContent aria-describedby={undefined}>
        <DrawerTitle>Drawer</DrawerTitle>
        {children}
        <DrawerClose>Cancel</DrawerClose>
      </DrawerContent>
    </Drawer>
  );
}

/** A plain button that opens what `children` renders. */
function Opened({
  children,
  label = "Open",
}: {
  children: (open: boolean, setOpen: SetOpen) => React.ReactNode;
  label?: string;
}) {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>{label}</button>
      {children(open, setOpen)}
    </>
  );
}

describe("a dialog without a trigger gives focus back to its opener", () => {
  describe.each([
    ["Dialog", Plain],
    ["AlertDialog", Alert],
    ["Sheet", SidePanel],
    ["Drawer", BottomDrawer],
  ])("%s", (_name, Component: React.ComponentType<Panel>) => {
    it.each([
      ["Cancel", "{Enter}"],
      ["Escape", "{Escape}"],
    ])("on %s", async (_how, key) => {
      const user = userEvent.setup();
      render(
        <Opened>
          {(open, setOpen) => <Component open={open} setOpen={setOpen} />}
        </Opened>,
      );
      await user.click(button("Open"));
      // A drawer leaves focus on its opener until the person moves it.
      act(() => button("Cancel").focus());
      await user.keyboard(key);
      expect(screen.queryByText("Cancel")).toBeNull();
      await waitFor(() => expect(button("Open")).toHaveFocus());
    });
  });

  it("does not scroll the page to the opener", async () => {
    const user = userEvent.setup();
    render(
      <Opened>
        {(open, setOpen) => <Plain open={open} setOpen={setOpen} />}
      </Opened>,
    );
    const opener = button("Open");
    await user.click(opener);
    const focus = jest.spyOn(opener, "focus");
    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(focus).toHaveBeenCalledWith({ preventScroll: true }),
    );
    expect(focus).toHaveBeenCalledTimes(1);
  });

  it("goes to the opener on Cancel, and where the app says when Confirm removed it", async () => {
    const user = userEvent.setup();
    function Page() {
      const [rows, setRows] = React.useState(true);
      const heading = React.useRef<HTMLHeadingElement>(null);
      return (
        <>
          <h1 tabIndex={-1} ref={heading}>
            Rows
          </h1>
          <Opened label="unused">
            {(open, setOpen) => (
              <>
                {rows && <button onClick={() => setOpen(true)}>Delete</button>}
                <Alert
                  open={open}
                  setOpen={setOpen}
                  onOk={() => setRows(false)}
                  onCloseAutoFocus={(event) => {
                    if (rows) return;
                    event.preventDefault();
                    heading.current?.focus();
                  }}
                />
              </>
            )}
          </Opened>
        </>
      );
    }
    render(<Page />);
    await user.click(button("Delete"));
    await user.click(button("Cancel"));
    await waitFor(() => expect(button("Delete")).toHaveFocus());

    await user.click(button("Delete"));
    await user.click(button("OK"));
    await waitFor(() => expect(screen.getByRole("heading")).toHaveFocus());
  });

  it("works when a field in the dialog has autoFocus", async () => {
    const user = userEvent.setup();
    render(
      <Opened>
        {(open, setOpen) => (
          <Plain open={open} setOpen={setOpen}>
            <input aria-label="Name" autoFocus />
          </Plain>
        )}
      </Opened>,
    );
    await user.click(button("Open"));
    expect(screen.getByRole("textbox")).toHaveFocus();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(button("Open")).toHaveFocus());
  });

  it("goes to the popover's button when the popover closed behind the dialog", async () => {
    const user = userEvent.setup();
    function Page() {
      const [open, setOpen] = React.useState(false);
      return (
        <>
          <Popover>
            <PopoverTrigger>More</PopoverTrigger>
            {/* A slot name of its own, as the calendar's day list has. */}
            <PopoverContent data-slot="day-list">
              <button onClick={() => setOpen(true)}>Delete</button>
            </PopoverContent>
          </Popover>
          <Alert open={open} setOpen={setOpen} />
        </>
      );
    }
    render(<Page />);
    await user.click(button("More"));
    await user.click(button("Delete"));
    await user.click(button("Cancel"));
    await waitFor(() => expect(button("More")).toHaveFocus());
  });

  it("takes no unrelated element for the button of a layer without an id", async () => {
    // Radix gives a hover card no id, and nothing points to it.
    function Page() {
      const [card, setCard] = React.useState(true);
      const [open, setOpen] = React.useState(false);
      return (
        <>
          <button aria-controls="">Unrelated</button>
          <HoverCard open={card}>
            <HoverCardTrigger>Card</HoverCardTrigger>
            <HoverCardContent>
              <button onClick={() => setOpen(true)}>Open</button>
            </HoverCardContent>
          </HoverCard>
          <Plain
            open={open}
            setOpen={(next) => {
              setCard(false);
              setOpen(next);
            }}
          />
        </>
      );
    }
    const user = userEvent.setup();
    render(<Page />);
    await user.click(button("Open"));
    await user.click(button("Cancel"));
    await settle();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.body).toHaveFocus();
  });

  it("goes back to an opener in an SVG drawing", async () => {
    function Page() {
      const [open, setOpen] = React.useState(false);
      return (
        <>
          <svg>
            <g
              role="button"
              aria-label="Shape"
              tabIndex={0}
              onClick={() => setOpen(true)}
            />
          </svg>
          <Plain open={open} setOpen={setOpen} />
        </>
      );
    }
    const user = userEvent.setup();
    render(<Page />);
    act(() => button("Shape").focus());
    expect(button("Shape")).toHaveFocus();
    await user.click(button("Shape"));
    await user.click(button("Cancel"));
    await waitFor(() => expect(button("Shape")).toHaveFocus());
  });

  it("looks past a portalled popover that is open from the start", async () => {
    const user = userEvent.setup();
    render(
      <Opened>
        {(open, setOpen) => (
          <Plain open={open} setOpen={setOpen}>
            <Popover defaultOpen>
              <PopoverTrigger>Pick</PopoverTrigger>
              <PopoverContent>
                <input aria-label="Search" autoFocus />
              </PopoverContent>
            </Popover>
          </Plain>
        )}
      </Opened>,
    );
    await user.click(button("Open"));
    await settle();
    await user.keyboard("{Escape}");
    await settle();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(button("Open")).toHaveFocus());
  });
});

describe("opened inside a sheet", () => {
  function Nested({ after }: { after: "keep" | "remove" | "disable" }) {
    const [done, setDone] = React.useState(false);
    return (
      <Opened label="Open sheet">
        {(open, setOpen) => (
          <SidePanel open={open} setOpen={setOpen}>
            <Opened label="unused">
              {(alert, setAlert) => (
                <>
                  {!(done && after === "remove") && (
                    <button
                      disabled={done && after === "disable"}
                      onClick={() => setAlert(true)}
                    >
                      Delete
                    </button>
                  )}
                  <Alert
                    open={alert}
                    setOpen={setAlert}
                    onOk={() => setDone(true)}
                  />
                </>
              )}
            </Opened>
          </SidePanel>
        )}
      </Opened>
    );
  }

  it.each(["keep", "remove", "disable"] as const)(
    "stays in the sheet, then goes to the sheet's opener: %s",
    async (after) => {
      const user = userEvent.setup();
      render(<Nested after={after} />);
      await user.click(button("Open sheet"));
      await user.click(button("Delete"));
      await user.click(button("OK"));
      await waitFor(() =>
        expect(
          after === "keep" ? button("Delete") : screen.getByTestId("sheet"),
        ).toHaveFocus(),
      );
      // The panel took focus: Escape reaches the sheet.
      await user.keyboard("{Escape}");
      await waitFor(() => expect(button("Open sheet")).toHaveFocus());
    },
  );
});

describe("opened from a menu", () => {
  it.each([
    ["an item", "Rename"],
    ["an item, a moment after the menu closed", "Later"],
    ["a submenu item", "Sub"],
  ])("goes to the menu's button: %s", async (_name, item) => {
    const user = userEvent.setup();
    render(
      <Opened label="unused">
        {(open, setOpen) => (
          <>
            <DropdownMenu>
              <DropdownMenuTrigger>Menu</DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem onSelect={() => setOpen(true)}>
                  Rename
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => {
                    setTimeout(() => setOpen(true), 10);
                  }}
                >
                  Later
                </DropdownMenuItem>
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger>More</DropdownMenuSubTrigger>
                  <DropdownMenuSubContent>
                    <DropdownMenuItem onSelect={() => setOpen(true)}>
                      Sub
                    </DropdownMenuItem>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
              </DropdownMenuContent>
            </DropdownMenu>
            <Alert open={open} setOpen={setOpen} />
          </>
        )}
      </Opened>,
    );
    button("Menu").focus();
    await user.keyboard("{Enter}");
    if (item === "Sub") {
      act(() => screen.getByRole("menuitem", { name: "More" }).focus());
      await user.keyboard("{ArrowRight}");
    }
    const choice = await screen.findByRole("menuitem", { name: item });
    act(() => choice.focus());
    await user.keyboard("{Enter}");
    await user.click(await screen.findByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(button("Menu")).toHaveFocus());
  });
});

describe("mounted already open", () => {
  // Suspends until `finish` is called, as a route that loads does.
  function slowRoute() {
    let finish = () => {};
    const ready = new Promise<void>((done) => {
      finish = done;
    });
    const Slow = () => {
      React.use(ready);
      return null;
    };
    return { Slow, finish: () => finish() };
  }

  function Route({ Slow }: { Slow?: React.ComponentType }) {
    const [shown, setShown] = React.useState(false);
    return (
      <>
        <button onClick={() => setShown(true)}>Row</button>
        {shown && (
          <React.Suspense fallback={<p>Loading</p>}>
            {Slow && <Slow />}
            <RouteSheet leave={() => setShown(false)} />
          </React.Suspense>
        )}
      </>
    );
  }
  function RouteSheet({ leave }: { leave: () => void }) {
    const [open, setOpen] = React.useState(true);
    return (
      <SidePanel open={open} setOpen={setOpen}>
        <button onClick={leave}>Leave</button>
      </SidePanel>
    );
  }

  const cases = [false, true].flatMap((strict) =>
    [false, true].flatMap((slow) =>
      ["Cancel", "Leave"].map((close) => ({ strict, slow, close })),
    ),
  );
  it.each(cases)(
    "strict: $strict, after Suspense: $slow, closed by $close",
    async ({ strict, slow, close }) => {
      const user = userEvent.setup();
      const { Slow, finish } = slowRoute();
      const route = <Route Slow={slow ? Slow : undefined} />;
      render(strict ? <React.StrictMode>{route}</React.StrictMode> : route);
      act(() => button("Row").focus());
      await act(async () => button("Row").click());
      if (slow) {
        expect(screen.getByText("Loading")).toBeInTheDocument();
        await act(async () => finish());
      }
      await user.click(button(close));
      await waitFor(() => expect(button("Row")).toHaveFocus());
    },
  );

  it("two dialogs open from the start: the inner one, then the outer one", async () => {
    const user = userEvent.setup();
    function Two() {
      const [outer, setOuter] = React.useState(true);
      const [inner, setInner] = React.useState(true);
      return (
        <Plain open={outer} setOpen={setOuter} close="Close outer">
          <Plain open={inner} setOpen={setInner} close="Close inner" />
        </Plain>
      );
    }
    render(<Opened>{(open) => open && <Two />}</Opened>);
    await user.click(button("Open"));
    await user.click(button("Close inner"));
    await waitFor(() => expect(button("Close outer")).toHaveFocus());
    await user.click(button("Close outer"));
    await waitFor(() => expect(button("Open")).toHaveFocus());
  });

  it("server-rendered open: focus stays on the page, without an error", async () => {
    const user = userEvent.setup();
    const container = document.createElement("div");
    document.body.append(container);
    const page = <RouteSheet leave={() => {}} />;
    container.innerHTML = renderToString(page);
    const onRecoverableError = jest.fn();
    const root = await act(async () =>
      hydrateRoot(container, page, { onRecoverableError }),
    );
    await user.click(button("Cancel"));
    await settle();
    expect(document.body).toHaveFocus();
    expect(onRecoverableError).not.toHaveBeenCalled();
    act(() => root.unmount());
    container.remove();
  });
});

describe("modal or not", () => {
  const overlay = () =>
    document.querySelector<HTMLElement>('[data-slot="dialog-overlay"]')!;

  it.each([
    ["no modal prop", undefined],
    ["modal={undefined}", { modal: undefined }],
  ])("a click on the overlay returns focus: %s", async (_name, root) => {
    const user = userEvent.setup();
    render(
      <Opened>
        {(open, setOpen) => <Plain open={open} setOpen={setOpen} root={root} />}
      </Opened>,
    );
    await user.click(button("Open"));
    await user.click(overlay());
    await waitFor(() => expect(button("Open")).toHaveFocus());
  });

  function NonModal({ keepOpen = false }: { keepOpen?: boolean }) {
    // A dialog that asks first ignores the first request to close.
    const asked = React.useRef(!keepOpen);
    return (
      <>
        <p>Page</p>
        <Opened>
          {(open, setOpen) => (
            <Plain
              open={open}
              setOpen={(next) => {
                if (asked.current) setOpen(next);
                asked.current = true;
              }}
              root={{ modal: false }}
            />
          )}
        </Opened>
      </>
    );
  }

  it("modal={false}: Escape returns focus", async () => {
    const user = userEvent.setup();
    render(<NonModal />);
    await user.click(button("Open"));
    await user.keyboard("{Escape}");
    await waitFor(() => expect(button("Open")).toHaveFocus());
  });

  it("modal={false}: a click on the page keeps focus where the click left it", async () => {
    const user = userEvent.setup();
    render(<NonModal />);
    await user.click(button("Open"));
    await user.click(screen.getByText("Page"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await settle();
    expect(document.body).toHaveFocus();
  });

  it.each([
    ["Escape", escape],
    ["the close button", press("Cancel")],
  ])(
    "modal={false}: still open after a click on the page, then %s",
    async (_name, close) => {
      const user = userEvent.setup();
      render(<NonModal keepOpen />);
      await user.click(button("Open"));
      await user.click(screen.getByText("Page"));
      expect(screen.getByRole("dialog")).toBeInTheDocument();
      await close(user);
      await waitFor(() => expect(button("Open")).toHaveFocus());
    },
  );

  it.each([
    ["Drawer", BottomDrawer, "drawer-overlay"],
    ["AlertDialog", Alert, "alert-dialog-overlay"],
  ])(
    "%s in a modal={false} dialog is still modal",
    async (_name, Inner: React.ComponentType<Panel>, slot) => {
      const user = userEvent.setup();
      render(
        <Opened>
          {(open, setOpen) => (
            <Plain
              open={open}
              setOpen={setOpen}
              root={{ modal: false }}
              close="Close outer"
            >
              <Opened label="Open inner">
                {(inner, setInner) => <Inner open={inner} setOpen={setInner} />}
              </Opened>
            </Plain>
          )}
        </Opened>,
      );
      await user.click(button("Open"));
      await user.click(button("Open inner"));
      // The overlay closes a drawer; an alert stays open and Escape closes it.
      await user.click(
        document.querySelector<HTMLElement>(`[data-slot="${slot}"]`)!,
      );
      if (slot.startsWith("alert")) await user.keyboard("{Escape}");
      await waitFor(() => expect(button("Open inner")).toHaveFocus());
    },
  );
});

describe("the components built on them", () => {
  it("the phone sidebar", async () => {
    const user = userEvent.setup();
    render(
      <SidebarProvider>
        <SidebarTrigger name="nav" />
        <Sidebar name="nav">
          <a href="#orders">Orders</a>
        </Sidebar>
      </SidebarProvider>,
    );
    const trigger = screen.getByRole("button");
    await user.click(trigger);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it("useConfirm", async () => {
    const user = userEvent.setup();
    function Remove() {
      const confirm = useConfirm();
      return (
        <button onClick={() => void confirm({ title: "Sure?" })}>Remove</button>
      );
    }
    render(
      <ConfirmProvider>
        <Remove />
      </ConfirmProvider>,
    );
    await user.click(button("Remove"));
    await user.click(button("Cancel"));
    await waitFor(() => expect(button("Remove")).toHaveFocus());
  });

  it("CommandDialog, opened by a shortcut in a field", async () => {
    const user = userEvent.setup();
    function Page() {
      const [open, setOpen] = React.useState(false);
      return (
        <>
          <input
            aria-label="Filter"
            onKeyDown={(event) => {
              if (event.ctrlKey && event.key === "k") setOpen(true);
            }}
          />
          <CommandDialog open={open} onOpenChange={setOpen}>
            <CommandInput />
            <CommandList />
          </CommandDialog>
        </>
      );
    }
    render(<Page />);
    const field = screen.getByRole("textbox", { name: "Filter" });
    await user.click(field);
    await user.keyboard("{Control>}k{/Control}");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(field).toHaveFocus());
  });

  type Row = { id: string };
  const rows: Row[] = [{ id: "1" }];
  const columns = tanstackTableCreateColumnsByRowData<Row>({
    rows: { id: { type: "string" } },
    localization: { locale: "en", timeZone: "UTC", lang: "en" },
  });
  const dialogText = {
    title: "Sure?",
    confirmationText: "Yes",
    cancelText: "No",
    onConfirm: () => {},
  };
  const table = () =>
    render(
      <TanstackTable<Row, unknown>
        data={rows}
        rowCount={1}
        columns={columns}
        rowActions={[
          {
            actionLocation: "row",
            cta: "Remove",
            type: "confirmation-dialog",
            description: "It goes away.",
            ...dialogText,
          },
          {
            actionLocation: "row",
            cta: "Edit",
            type: "simple",
            onClick: () => {},
          },
        ]}
        tableActions={[
          {
            actionLocation: "table",
            cta: "Import",
            type: "custom-dialog",
            content: <p>Import</p>,
            ...dialogText,
          },
        ]}
      />,
    );

  it("a TanstackTable row dialog, opened from the row's menu", async () => {
    const user = userEvent.setup();
    table();
    const menu = screen.getByRole("button", { name: /^Actions/ });
    menu.focus();
    await user.keyboard("{Enter}");
    await user.click(screen.getByRole("menuitem", { name: "Remove" }));
    await user.click(button("No"));
    await waitFor(() => expect(menu).toHaveFocus());
  });

  it("a TanstackTable table dialog", async () => {
    const user = userEvent.setup();
    table();
    const opener = button("Import");
    await user.click(opener);
    await user.keyboard("{Escape}");
    await waitFor(() => expect(opener).toHaveFocus());
  });
});

describe("what does not change", () => {
  it("a trigger gets focus, not the field whose shortcut opened the dialog", async () => {
    const user = userEvent.setup();
    const onFieldFocus = jest.fn();
    function Page() {
      const [open, setOpen] = React.useState(false);
      return (
        <>
          <input onFocus={onFieldFocus} onKeyDown={() => setOpen(true)} />
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger>Trigger</DialogTrigger>
            <DialogContent aria-describedby={undefined}>
              <DialogTitle>Dialog</DialogTitle>
            </DialogContent>
          </Dialog>
        </>
      );
    }
    render(<Page />);
    await user.click(screen.getByRole("textbox"));
    await user.keyboard("k");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(button("Trigger")).toHaveFocus());
    await settle();
    expect(button("Trigger")).toHaveFocus();
    expect(onFieldFocus).toHaveBeenCalledTimes(1);
  });

  it("preventDefault() alone leaves focus on the page", async () => {
    const user = userEvent.setup();
    render(
      <Opened>
        {(open, setOpen) => (
          <Plain
            open={open}
            setOpen={setOpen}
            onCloseAutoFocus={(event) => event.preventDefault()}
          />
        )}
      </Opened>,
    );
    await user.click(button("Open"));
    await user.keyboard("{Escape}");
    await settle();
    expect(document.body).toHaveFocus();
  });

  it("focus the app moved without preventDefault() stays", async () => {
    const user = userEvent.setup();
    render(
      <>
        <button>Next</button>
        <Opened>
          {(open, setOpen) => (
            <Plain
              open={open}
              setOpen={setOpen}
              onCloseAutoFocus={() => button("Next").focus()}
            />
          )}
        </Opened>
      </>,
    );
    await user.click(button("Open"));
    await user.keyboard("{Escape}");
    await waitFor(() => expect(button("Next")).toHaveFocus());
    await settle();
    expect(button("Next")).toHaveFocus();
  });

  it("an opener that opens on focus closes for good with preventDefault()", async () => {
    const user = userEvent.setup();
    function Page() {
      const [open, setOpen] = React.useState(false);
      return (
        <>
          <input readOnly onFocus={() => setOpen(true)} />
          <Plain
            open={open}
            setOpen={setOpen}
            onCloseAutoFocus={(event) => event.preventDefault()}
          />
        </>
      );
    }
    render(<Page />);
    await user.click(screen.getByRole("textbox"));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await settle();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("an opener that left the page: focus stays on the page", async () => {
    const user = userEvent.setup();
    function Page() {
      const [open, setOpen] = React.useState(false);
      const [row, setRow] = React.useState(true);
      return (
        <>
          {row && <button onClick={() => setOpen(true)}>Delete</button>}
          <Alert open={open} setOpen={setOpen} onOk={() => setRow(false)} />
        </>
      );
    }
    render(<Page />);
    await user.click(button("Delete"));
    await user.click(button("OK"));
    await settle();
    expect(document.body).toHaveFocus();
  });

  it("the link of a route sheet that left the page: focus stays on the page", async () => {
    const user = userEvent.setup();
    function Page() {
      const [route, setRoute] = React.useState("list");
      if (route === "next") return <p>Next page</p>;
      return (
        <>
          <button onClick={() => setRoute("sheet")}>Row</button>
          {route === "sheet" && (
            <SidePanel open setOpen={() => setRoute("next")} />
          )}
        </>
      );
    }
    render(<Page />);
    await user.click(button("Row"));
    await user.click(button("Cancel"));
    await settle();
    expect(document.body).toHaveFocus();
  });
});
