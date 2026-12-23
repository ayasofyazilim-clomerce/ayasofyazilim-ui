// Import the helper FIRST: its jest.mock calls must register before the grid loads.
import { renderGrid, setupGridMocks } from "./helpers/grid-test-setup";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as React from "react";
import { Button } from "../components/button";
import {
  DropdownMenuCheckboxItem,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "../components/dropdown-menu";
import ConfirmDialog from "../custom/confirm-dialog";
import { MasterDataGrid } from "../custom/master-data-grid/components/master-data-grid";
import type {
  MasterDataGridConfig,
  RowAction,
} from "../custom/master-data-grid/types";
import TanstackTable from "../custom/tanstack-table";
import { tanstackTableCreateColumnsByRowData } from "../custom/tanstack-table/utils";

setupGridMocks();

interface Row {
  id: string;
  name: string;
}
const data: Row[] = [{ id: "1", name: "One" }];
const columns = [{ id: "name", accessorKey: "name" }];
// One object: a new one rebuilds the columns and closes an open menu.
const localization = { locale: "en-US", timeZone: "UTC", lang: "en" };
const go = jest.fn();
const last = jest.fn();
const onConfirm = jest.fn();
beforeEach(() => jest.clearAllMocks());

const lastAction: RowAction<Row> = { id: "last", label: "Last", onClick: last };

function Nothing() {
  return (
    <button type="button" onClick={go}>
      Go
    </button>
  );
}
const goButton = () => <Button onClick={go}>Go</Button>;
class ClassButton extends React.Component {
  render() {
    return <Nothing />;
  }
}
const HandleButton = React.forwardRef<{ open: () => void }>((_, ref) => {
  React.useImperativeHandle(ref, () => ({ open: () => undefined }));
  return <Nothing />;
});
HandleButton.displayName = "HandleButton";

function Confirm({ confirm = onConfirm }: { confirm?: () => void }) {
  return (
    <ConfirmDialog
      type="with-trigger"
      title="Sure?"
      description={<input aria-label="Reason" />}
      triggerProps={{ children: "Go" }}
      confirmProps={{ onConfirm: confirm, closeAfterConfirm: true }}
    />
  );
}

const menuButton = () =>
  screen.getByRole("button", { name: "column.openMenu" });

async function openMenu(rowActions: RowAction<Row>[]) {
  const user = userEvent.setup();
  renderGrid(data, { columns, rowActions });
  menuButton().focus();
  await user.keyboard("{Enter}");
  return user;
}

describe("a render action in the row menu", () => {
  it.each<[string, () => React.ReactNode]>([
    ["a button", () => <Button onClick={go}>Go</Button>],
    ["ConfirmDialog", () => <Confirm />],
    ["a component that passes nothing on", () => <Nothing />],
    ["a class component", () => <ClassButton />],
    ["a component with an imperative handle", () => <HandleButton />],
    ["a fragment", () => <>{<Nothing />}</>],
    ["a string", () => "Go"],
    ["null", () => null],
  ])("leaves the other actions reachable: %s", async (_name, content) => {
    const user = await openMenu([{ id: "r", render: content }, lastAction]);

    await user.keyboard("{End}{Enter}");

    expect(last).toHaveBeenCalledTimes(1);
  });

  it.each<[string, () => React.ReactNode]>([
    ["a button", () => <Button onClick={go}>Go</Button>],
    ["a component that passes nothing on", () => <Nothing />],
    ["a class component", () => <ClassButton />],
    ["a component with an imperative handle", () => <HandleButton />],
    ["a fragment", () => <>{<Nothing />}</>],
  ])("runs once for Enter, Space and a click: %s", async (_name, content) => {
    const user = await openMenu([{ id: "r", render: content }]);
    expect(screen.getByRole("menuitem")).toHaveFocus();

    await user.keyboard("{Enter}");
    expect(go).toHaveBeenCalledTimes(1);
    await user.keyboard(" ");
    expect(go).toHaveBeenCalledTimes(2);
    await user.click(screen.getByText("Go"));
    expect(go).toHaveBeenCalledTimes(3);
    expect(screen.getByRole("menu")).toBeInTheDocument();
  });

  it("keeps an element that takes the props as the menu item, whatever its role", async () => {
    await openMenu([
      {
        id: "r",
        render: () => (
          <Button role="button" onClick={go}>
            Go
          </Button>
        ),
      },
    ]);

    const button = within(screen.getByRole("menu")).getByRole("button");
    expect(button).toHaveAttribute("data-row-action-item");
    expect(screen.queryByRole("menuitem")).toBeNull();
  });

  it("follows what render returns while the menu is open", async () => {
    const user = userEvent.setup();
    let content: React.ReactNode = <Button onClick={go}>Go</Button>;
    const rowActions: RowAction<Row>[] = [
      { id: "r", render: () => content },
      lastAction,
    ];
    const grid = () => (
      <MasterDataGrid
        data={data}
        config={
          {
            columns,
            rowActions,
            localization,
          } as unknown as MasterDataGridConfig<Row>
        }
      />
    );
    const { rerender } = render(grid());
    screen.getByRole("button", { name: "Open menu" }).focus();
    await user.keyboard("{Enter}");

    for (const next of ["Working", <Nothing key="n" />, null, <Confirm key="c" />]) {
      content = next;
      rerender(grid());
      await user.keyboard("{Home}{End}");
      expect(screen.getByRole("menuitem", { name: "Last" })).toHaveFocus();
    }
    content = <Button onClick={go}>Go</Button>;
    rerender(grid());
    expect(screen.getByRole("menuitem", { name: "Go" })).toHaveAttribute(
      "data-row-action-item"
    );
  });

  it.each<[string, () => React.ReactNode, () => React.ReactNode]>([
    ["a button to a component", goButton, () => <Nothing />],
    ["a component to a button", () => <Nothing />, goButton],
    ["a button to a text", goButton, () => "Go"],
  ])("keeps the focus when render goes from %s", async (_name, from, to) => {
    const user = userEvent.setup();
    let content = from;
    const config = {
      columns,
      rowActions: [{ id: "r", render: () => content() }, lastAction],
      localization,
    } as unknown as MasterDataGridConfig<Row>;
    const grid = () => <MasterDataGrid data={data} config={{ ...config }} />;
    const { rerender } = render(grid());
    screen.getByRole("button", { name: "Open menu" }).focus();
    await user.keyboard("{Enter}");
    const before = screen.getByRole("menuitem", { name: "Go" });
    expect(before).toHaveFocus();

    content = to;
    rerender(grid());

    const item = screen.getByRole("menuitem", { name: "Go" });
    expect(before).not.toBeInTheDocument();
    expect(item).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(go).toHaveBeenCalledTimes(to() === "Go" ? 0 : 1);
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("menuitem", { name: "Last" })).toHaveFocus();
  });

  describe("a menu item that render returns itself", () => {
    const first = jest.fn();
    const firstAction: RowAction<Row> = {
      id: "first",
      label: "First",
      onClick: first,
    };
    const select = (e: Event) => {
      e.preventDefault();
      go();
    };
    const item = () => <DropdownMenuItem onSelect={select}>Go</DropdownMenuItem>;
    const checkbox = () => (
      <DropdownMenuCheckboxItem checked={false} onSelect={select}>
        Go
      </DropdownMenuCheckboxItem>
    );
    const radio = () => (
      <DropdownMenuRadioItem value="go" onSelect={select}>
        Go
      </DropdownMenuRadioItem>
    );
    const goItem = () => screen.getByText("Go").closest("[role^=menuitem]");

    /** The menu opened from the keyboard, with a `render` a test can change. */
    async function openChanging(from: () => React.ReactNode) {
      const user = userEvent.setup();
      let content = from;
      const config = {
        columns,
        rowActions: [
          firstAction,
          { id: "r", render: () => content() },
          lastAction,
        ],
        localization,
      } as unknown as MasterDataGridConfig<Row>;
      const grid = () => <MasterDataGrid data={data} config={{ ...config }} />;
      const { rerender } = render(grid());
      screen.getByRole("button", { name: "Open menu" }).focus();
      await user.keyboard("{Enter}");
      const show = (next: () => React.ReactNode) => {
        content = next;
        rerender(grid());
      };
      return { user, show };
    }

    it.each<[string, () => React.ReactNode, () => React.ReactNode]>([
      ["a button to a menu item", goButton, item],
      ["a menu item to a button", item, goButton],
      ["a button to a checkbox item", goButton, checkbox],
      ["a checkbox item to a button", checkbox, goButton],
      ["a button to a radio item", goButton, radio],
      ["a radio item to a button", radio, goButton],
      ["a menu item to a component", item, () => <Nothing />],
      ["a component to a menu item", () => <Nothing />, item],
      ["a menu item to a checkbox item", item, checkbox],
    ])("keeps the focus when it goes from %s", async (_name, from, to) => {
      const { user, show } = await openChanging(from);
      await user.keyboard("{ArrowDown}");
      const before = goItem();
      expect(before).toHaveFocus();

      show(to);

      expect(before).not.toBeInTheDocument();
      expect(goItem()).toHaveFocus();
      await user.keyboard("{Enter}");
      expect(go).toHaveBeenCalledTimes(1);
      expect(first).not.toHaveBeenCalled();
      await user.keyboard("{ArrowDown}");
      expect(screen.getByRole("menuitem", { name: "Last" })).toHaveFocus();
    });

    it("keeps its own ref too", async () => {
      const object = React.createRef<HTMLDivElement>();
      const cleanup = jest.fn();
      const callback = jest.fn<() => void, [HTMLDivElement | null]>(
        () => cleanup
      );
      const { user, show } = await openChanging(() => (
        <DropdownMenuItem ref={object} onSelect={select}>
          Go
        </DropdownMenuItem>
      ));
      await user.keyboard("{ArrowDown}");
      expect(object.current).toBe(goItem());

      show(goButton);
      expect(object.current).toBeNull();
      expect(goItem()).toHaveFocus();

      show(() => (
        <DropdownMenuItem ref={callback} onSelect={select}>
          Go
        </DropdownMenuItem>
      ));
      expect(callback).toHaveBeenLastCalledWith(goItem());
      expect(goItem()).toHaveFocus();
      const cleaned = cleanup.mock.calls.length;
      show(goButton);
      expect(cleanup).toHaveBeenCalledTimes(cleaned + 1);
    });

    const twoItems = (
      <>
        <DropdownMenuRadioItem value="a">A</DropdownMenuRadioItem>
        <DropdownMenuRadioItem value="b">B</DropdownMenuRadioItem>
      </>
    );
    const radioGroup = () => (
      <DropdownMenuRadioGroup value="a">{twoItems}</DropdownMenuRadioGroup>
    );
    const div = () => <div>{twoItems}</div>;
    const PassingGroup = (props: React.ComponentProps<"div">) => (
      <div {...props}>{twoItems}</div>
    );

    async function expectOneStopEach(user: ReturnType<typeof userEvent.setup>) {
      const stops: (string | null | undefined)[] = [];
      await user.keyboard("{Home}");
      for (let i = 0; i < 4; i++) {
        stops.push(document.activeElement?.textContent);
        await user.keyboard("{ArrowDown}");
      }
      expect(stops).toEqual(["First", "A", "B", "Last"]);
    }

    it.each<[string, () => React.ReactNode]>([
      ["a radio group", radioGroup],
      ["a div", div],
      ["a component that passes its props on", () => <PassingGroup />],
    ])("adds no stop for a group around menu items: %s", async (_name, group) => {
      const { user } = await openChanging(group);

      await expectOneStopEach(user);
    });

    const OwnItem = () => <DropdownMenuItem>Own</DropdownMenuItem>;

    it.each<[string, () => React.ReactNode]>([
      ["a radio group", radioGroup],
      ["a div", div],
      ["a component with its own item", () => <OwnItem />],
    ])("keeps the focus when it goes from %s to a button", async (_name, from) => {
      const { user, show } = await openChanging(from);
      await user.keyboard("{ArrowDown}");
      expect(screen.getByRole("menuitem", { name: "First" })).not.toHaveFocus();

      show(goButton);

      expect(goItem()).toHaveFocus();
    });

    it("moves the focus to the first item of a group that takes a button's place", async () => {
      const { user, show } = await openChanging(goButton);
      await user.keyboard("{ArrowDown}");
      expect(goItem()).toHaveFocus();

      show(radioGroup);

      expect(screen.getByRole("menuitemradio", { name: "A" })).toHaveFocus();
    });

    it("skips a disabled first item of that group", async () => {
      const { user, show } = await openChanging(goButton);
      await user.keyboard("{ArrowDown}");

      show(() => (
        <DropdownMenuRadioGroup value="b">
          <DropdownMenuRadioItem value="a" disabled>
            A
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="b">B</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      ));

      expect(screen.getByRole("menuitemradio", { name: "B" })).toHaveFocus();
    });

    it("moves the focus from one kind of group to another", async () => {
      const { user, show } = await openChanging(div);
      await user.keyboard("{ArrowDown}");

      show(radioGroup);

      expect(screen.getByRole("menuitemradio", { name: "A" })).toHaveFocus();
    });

    it("follows a div that swaps its menu items for a text, and back", async () => {
      const { user, show } = await openChanging(div);
      await user.keyboard("{ArrowDown}");

      show(() => <div>Loading</div>);

      expect(screen.getByText("Loading")).toHaveFocus();
      await user.keyboard("{ArrowDown}");
      expect(screen.getByRole("menuitem", { name: "Last" })).toHaveFocus();

      show(div);
      await expectOneStopEach(user);
    });

    it("follows a fragment that swaps its menu items for a text", async () => {
      const { user, show } = await openChanging(() => twoItems);
      await user.keyboard("{ArrowDown}");

      show(() => "Working");

      expect(screen.getByRole("menuitem", { name: "Working" })).toHaveFocus();
    });

    it("keeps the state of a component whose own item comes and goes", async () => {
      const mounted = jest.fn();
      let setReady: (ready: boolean) => void = () => undefined;
      function LateItem() {
        const [ready, set] = React.useState(false);
        React.useEffect(() => {
          mounted();
          setReady = set;
        }, []);
        return ready ? <DropdownMenuItem>Own</DropdownMenuItem> : <p>Wait</p>;
      }
      const late = () => <LateItem />;
      const { show } = await openChanging(late);
      // Its item is seen, and it mounts once more without an item around it.
      act(() => setReady(true));
      show(late);
      const calls = mounted.mock.calls.length;

      show(late);
      act(() => setReady(true));
      show(late);
      expect(screen.getByRole("menuitem", { name: "Own" })).toBeInTheDocument();
      act(() => setReady(false));
      show(late);

      expect(screen.getByText("Wait")).toBeInTheDocument();
      expect(mounted).toHaveBeenCalledTimes(calls);
    });

    it("stays with a div whose item loads late", async () => {
      const mounted = jest.fn();
      let load: () => void = () => undefined;
      function LoadedItem() {
        const [ready, set] = React.useState(false);
        React.useEffect(() => {
          mounted();
          load = () => set(true);
        }, []);
        return ready ? <DropdownMenuItem>Own</DropdownMenuItem> : <p>Wait</p>;
      }
      const late = () => (
        <div>
          <LoadedItem />
        </div>
      );
      const { show } = await openChanging(late);
      act(() => load());
      // It mounts once more here, and loads again.
      show(late);
      const calls = mounted.mock.calls.length;
      show(late);
      act(() => load());
      show(late);

      expect(screen.getByRole("menuitem", { name: "Own" })).toBeInTheDocument();
      expect(mounted).toHaveBeenCalledTimes(calls);
    });

    describe("disabled", () => {
      // jsdom has the attribute but not what a browser does with it.
      const inert = (node: EventTarget | null) =>
        node instanceof Element && node.closest("[inert]") !== null;
      const realFocus = HTMLElement.prototype.focus;
      const swallow = (e: Event) => {
        if (inert(e.target)) e.stopImmediatePropagation();
      };
      beforeEach(() => {
        HTMLElement.prototype.focus = function (options) {
          if (!inert(this)) realFocus.call(this, options);
        };
        window.addEventListener("click", swallow, true);
      });
      afterEach(() => {
        HTMLElement.prototype.focus = realFocus;
        window.removeEventListener("click", swallow, true);
      });

      const group = () => (
        <DropdownMenuRadioGroup value="">
          <DropdownMenuRadioItem value="go" onSelect={select}>
            Go
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      );
      const OwnGo = item;
      const kinds: [string, () => React.ReactNode][] = [
        ["a radio group", group],
        ["a div", () => <div>{item()}</div>],
        ["a component with its own item", () => <OwnGo />],
      ];

      async function openWith(content: () => React.ReactNode, start: boolean) {
        const user = userEvent.setup();
        let disabled = start;
        const config = {
          columns,
          rowActions: [
            firstAction,
            { id: "r", disabled: () => disabled, render: content },
            lastAction,
          ],
          localization,
        } as unknown as MasterDataGridConfig<Row>;
        const grid = () => (
          <MasterDataGrid data={data} config={{ ...config }} />
        );
        const { rerender } = render(grid());
        screen.getByRole("button", { name: "Open menu" }).focus();
        await user.keyboard("{Enter}");
        const disable = (next: boolean) => {
          disabled = next;
          rerender(grid());
        };
        return { user, disable };
      }

      it.each(kinds)("covers %s", async (_name, content) => {
        const { user, disable } = await openWith(content, true);

        fireEvent.click(screen.getByText("Go"));
        expect(go).not.toHaveBeenCalled();
        expect(goItem()?.closest("[inert]")).toHaveClass("opacity-50");

        await user.keyboard("{Home}{ArrowDown}");
        expect(screen.getByRole("menuitem", { name: "Last" })).toHaveFocus();
        await user.keyboard("go");
        expect(screen.getByRole("menuitem", { name: "Last" })).toHaveFocus();

        disable(false);
        expect(goItem()?.closest("[inert]")).toBeNull();
      });

      it.each(kinds)(
        "moves the focus on when it starts for %s",
        async (_name, content) => {
          const { user, disable } = await openWith(content, false);
          await user.keyboard("{ArrowDown}");
          expect(goItem()).toHaveFocus();

          disable(true);

          expect(goItem()).not.toHaveFocus();
          expect(screen.getByRole("menu")).toContainElement(
            document.activeElement as HTMLElement
          );
          await user.keyboard("{End}");
          expect(screen.getByRole("menuitem", { name: "Last" })).toHaveFocus();
          expect(go).not.toHaveBeenCalled();
        }
      );

      it("closes a submenu that is open when it starts", async () => {
        const OwnSub = () => (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>Sub</DropdownMenuSubTrigger>
            <DropdownMenuPortal>
              <DropdownMenuSubContent>
                <DropdownMenuItem onSelect={select}>Inner</DropdownMenuItem>
              </DropdownMenuSubContent>
            </DropdownMenuPortal>
          </DropdownMenuSub>
        );
        const { user, disable } = await openWith(() => <OwnSub />, false);
        await user.keyboard("{ArrowDown}{ArrowRight}");
        expect(screen.getByRole("menuitem", { name: "Inner" })).toHaveFocus();

        disable(true);

        await waitFor(() => expect(screen.queryByText("Inner")).toBeNull());
        expect(screen.getByRole("menuitem", { name: "First" })).toHaveFocus();
      });
    });

    it("adds no stop for an element that gets its menu items later", async () => {
      const { user, show } = await openChanging(() => <div>Loading</div>);
      show(div);

      await expectOneStopEach(user);
    });
  });

  it("keeps a checkbox or radio item as the menu item", async () => {
    const check = jest.fn();
    const user = await openMenu([
      {
        id: "check",
        render: () => (
          <DropdownMenuCheckboxItem
            checked={false}
            onCheckedChange={check}
            onSelect={(e) => e.preventDefault()}
          >
            Check
          </DropdownMenuCheckboxItem>
        ),
      },
      {
        id: "radio",
        disabled: true,
        render: () => (
          <DropdownMenuRadioItem value="r">Radio</DropdownMenuRadioItem>
        ),
      },
      lastAction,
    ]);
    const item = screen.getByRole("menuitemcheckbox", { name: "Check" });
    expect(item).toHaveFocus();
    expect(screen.getAllByRole("menuitem")).toHaveLength(1);
    expect(screen.getByRole("menuitemradio")).toHaveAttribute(
      "aria-disabled",
      "true"
    );

    await user.keyboard("{Enter}");
    expect(check).toHaveBeenCalledTimes(1);
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("menuitem", { name: "Last" })).toHaveFocus();
  });

  it("adds no second stop around a menu item or submenu of its own", async () => {
    const own = jest.fn();
    const OwnItem = () => (
      <DropdownMenuItem onSelect={own}>Own</DropdownMenuItem>
    );
    const OwnSub = () => (
      <DropdownMenuSub>
        <DropdownMenuSubTrigger>Sub</DropdownMenuSubTrigger>
        <DropdownMenuSubContent>
          <DropdownMenuItem>Inner</DropdownMenuItem>
        </DropdownMenuSubContent>
      </DropdownMenuSub>
    );
    const user = await openMenu([
      { id: "sub", render: () => <OwnSub /> },
      { id: "own", render: () => <OwnItem /> },
      {
        id: "direct",
        render: () => <DropdownMenuItem>Direct</DropdownMenuItem>,
      },
      lastAction,
    ]);
    expect(screen.getByRole("menuitem", { name: "Sub" })).toHaveFocus();

    expect(
      screen.getAllByRole("menuitem").map((item) => item.textContent)
    ).toEqual(["Sub", "Own", "Direct", "Last"]);
    await user.keyboard("{Home}{ArrowDown}{ArrowDown}{ArrowDown}");
    expect(screen.getByRole("menuitem", { name: "Last" })).toHaveFocus();
    await user.keyboard("{Home}{ArrowDown}{Enter}");
    expect(own).toHaveBeenCalledTimes(1);
  });

  it("does not run a disabled action", async () => {
    const user = await openMenu([
      { id: "r", disabled: true, render: () => <Nothing /> },
      lastAction,
    ]);

    expect(screen.getByRole("menuitem", { name: "Last" })).toHaveFocus();
    const item = screen.getByRole("menuitem", { name: "Go" });
    expect(item).toHaveAttribute("aria-disabled", "true");
    expect(item).toHaveClass("data-disabled:pointer-events-none");
    await user.keyboard("{Home}{Enter}");
    expect(go).not.toHaveBeenCalled();
  });
});

describe("ConfirmDialog in the row menu", () => {
  it.each(["{Enter}", " "])(
    "opens with %p, takes typing, confirms once and returns to its item",
    async (key) => {
      const user = await openMenu([
        { id: "r", render: () => <Confirm /> },
        lastAction,
      ]);
      await user.keyboard(key);
      const input = await screen.findByRole("textbox", { name: "Reason" });
      expect(input).toHaveFocus();

      await user.keyboard("a b");
      expect(input).toHaveValue("a b");
      await user.tab();
      await user.tab();
      expect(screen.getByRole("button", { name: "Confirm" })).toHaveFocus();
      await user.keyboard(key);

      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      expect(onConfirm).toHaveBeenCalledTimes(1);
      await waitFor(() =>
        expect(screen.getByRole("menuitem", { name: "Go" })).toHaveFocus()
      );
      await user.keyboard("{ArrowDown}");
      expect(screen.getByRole("menuitem", { name: "Last" })).toHaveFocus();
    }
  );

  it("returns to its item after Escape", async () => {
    const user = await openMenu([{ id: "r", render: () => <Confirm /> }]);
    await user.keyboard("{Enter}");
    await screen.findByRole("dialog");
    await user.keyboard("{Escape}");

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(screen.getByRole("menuitem")).toHaveFocus());
  });

  it("does not take focus from the dialog when the mouse moves in it", async () => {
    const user = await openMenu([{ id: "r", render: () => <Confirm /> }]);
    await user.keyboard("{Enter}");
    const input = await screen.findByRole("textbox", { name: "Reason" });
    // The dialog's focus trap puts a stolen focus back at once, so only the
    // blur shows it.
    const blur = jest.fn();
    input.addEventListener("blur", blur);

    fireEvent.pointerMove(input, { pointerType: "mouse" });
    fireEvent.pointerUp(screen.getByText("Sure?"));

    expect(blur).not.toHaveBeenCalled();
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
  });

  it("lets its inputs take a click when the action turns disabled", async () => {
    let disabled = false;
    const rowActions: RowAction<Row>[] = [
      { id: "r", disabled: () => disabled, render: () => <Confirm /> },
    ];
    const user = userEvent.setup();
    const grid = () => (
      <MasterDataGrid
        data={data}
        config={
          {
            columns,
            rowActions,
            localization,
          } as unknown as MasterDataGridConfig<Row>
        }
      />
    );
    const { rerender } = render(grid());
    screen.getByRole("button", { name: "Open menu" }).focus();
    await user.keyboard("{Enter}{Enter}");
    const input = await screen.findByRole("textbox", { name: "Reason" });
    disabled = true;
    rerender(grid());
    expect(input).toBeInTheDocument();
    expect(document.querySelector("[role=menuitem]")).toHaveAttribute(
      "aria-disabled",
      "true"
    );

    // false would mean mousedown was prevented, so no focus in a browser.
    expect(fireEvent.mouseDown(input)).toBe(true);
  });

  it("survives a confirm that removes the row", async () => {
    function Removable() {
      const [rows, setRows] = React.useState(data);
      const config = React.useMemo(
        () =>
          ({
            columns,
            rowActions: [
              { id: "r", render: () => <Confirm confirm={() => setRows([])} /> },
            ],
            localization,
          }) as unknown as MasterDataGridConfig<Row>,
        []
      );
      return <MasterDataGrid data={rows} config={config} />;
    }
    const user = userEvent.setup();
    render(<Removable />);
    screen.getByRole("button", { name: "Open menu" }).focus();
    await user.keyboard("{Enter}{Enter}");
    await screen.findByRole("dialog");
    await user.click(screen.getByRole("button", { name: "Confirm" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await act(async () => undefined);
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.body.style.pointerEvents).not.toBe("none");
  });
});

describe("focus after a dialog action", () => {
  const files: RowAction<Row> = {
    id: "files",
    type: "dialog",
    label: "Files",
    title: "Files",
    children: () => <input aria-label="File name" />,
  };
  it.each([
    ["dropdown", "menuitem"],
    ["inline", "button"],
  ] as const)("goes back to what opened it (%s)", async (display, role) => {
    const user = userEvent.setup();
    renderGrid(data, {
      columns,
      rowActions: [files],
      rowActionsDisplay: display,
    });
    if (display === "dropdown") {
      menuButton().focus();
      await user.keyboard("{Enter}");
    } else {
      screen.getByRole("button", { name: "Files" }).focus();
    }
    await user.keyboard("{Enter}");
    await screen.findByRole("dialog");
    await user.keyboard("{Escape}");

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() =>
      expect(screen.getByRole(role, { name: "Files" })).toHaveFocus()
    );
  });
});

it("the column menu of a filterable column takes the arrow keys", async () => {
  const user = userEvent.setup();
  renderGrid(data, { columns });
  screen.getAllByRole("button", { name: /name/i })[0]!.focus();
  await user.keyboard("{Enter}");

  expect(screen.getByRole("menuitem", { name: "column.sortAsc" })).toHaveFocus();
  expect(screen.getByPlaceholderText("filter.value")).toBeInTheDocument();
  await user.keyboard("{End}");
  expect(screen.getByRole("menuitem", { name: "column.hide" })).toHaveFocus();
});

describe("TanstackTable menus", () => {
  const cols = tanstackTableCreateColumnsByRowData<Row>({
    rows: { id: { type: "string" }, name: { type: "string" } },
    localization: { locale: "en", timeZone: "UTC", lang: "en" },
  });
  const table = () =>
    render(
      <TanstackTable<Row, unknown>
        data={data}
        rowCount={1}
        columns={cols}
        rowActions={[
          { actionLocation: "row", cta: "Edit", type: "simple", onClick: go },
          {
            actionLocation: "row",
            cta: "Remove",
            type: "confirmation-dialog",
            title: "Sure?",
            description: "It goes away.",
            confirmationText: "Yes",
            cancelText: "No",
            onConfirm,
          },
        ]}
        tableActions={["New", "Import", "Export"].map((cta) => ({
          actionLocation: "table" as const,
          cta,
          type: "simple" as const,
          onClick: cta === "Export" ? go : last,
        }))}
      />
    );

  it.each([
    ["Edit", /Actions/],
    ["Export", "More actions"],
  ])("runs %s once for Enter, Space and a click", async (item, trigger) => {
    const user = userEvent.setup();
    table();
    let calls = 0;
    for (const key of ["{Enter}", " "]) {
      screen.getByRole("button", { name: trigger }).focus();
      await user.keyboard("{Enter}");
      expect(screen.getByRole("menuitem", { name: item })).toHaveFocus();
      await user.keyboard(key);
      expect(go).toHaveBeenCalledTimes(++calls);
      expect(screen.queryByRole("menu")).toBeNull();
    }
    await user.click(screen.getByRole("button", { name: trigger }));
    await user.click(screen.getByText(item));
    expect(go).toHaveBeenCalledTimes(++calls);
  });

  it("opens an action's dialog from the keyboard", async () => {
    const user = userEvent.setup();
    table();
    screen.getByRole("button", { name: /Actions/ }).focus();
    await user.keyboard("{Enter}{ArrowDown}{Enter}");
    await user.click(await screen.findByRole("button", { name: "Yes" }));

    expect(onConfirm).toHaveBeenCalledWith(data[0]);
  });
});
