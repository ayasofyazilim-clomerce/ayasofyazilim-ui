import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  Command,
  CommandDialog,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "../components/command";
import { Dialog, DialogContent, DialogTitle } from "../components/dialog";
import { Combobox } from "../custom/combobox";
import { COMMAND_DIALOG_SURFACE } from "../lib/theme";

/**
 * The theme's menu options (Menu colour, appearance and accent) reach the command palette (`CommandDialog`, the
 * AppShell's search) through `COMMAND_DIALOG_SURFACE`: a dialog whose own child is a Command list. Other dialogs keep
 * their look. None of the library's own dialogs holds a Command list; the cases below stand for an app's.
 */
jest.mock("../hooks/use-media-query", () => ({
  useMediaQuery: () => true,
}));

/** The selector of the translucent rule that clears the Command's own background. */
const PALETTE_COMMAND = `${COMMAND_DIALOG_SURFACE} [data-slot="command"]`;

const dialog = () => {
  const found = document.querySelector('[data-slot="dialog-content"]');
  if (!found) throw new Error("no open dialog");
  return found;
};

describe("COMMAND_DIALOG_SURFACE", () => {
  it("is a dialog whose own child is a Command list", () => {
    expect(COMMAND_DIALOG_SURFACE).toBe(
      '[data-slot="dialog-content"]:has(> [data-slot="command"] [data-slot="command-list"])',
    );
  });

  it("matches the open command palette and its Command", () => {
    render(
      <CommandDialog open title="Menu" description="Find things">
        <CommandInput placeholder="Search" />
        <CommandList>
          <CommandGroup heading="Pages">
            <CommandItem>Home</CommandItem>
          </CommandGroup>
        </CommandList>
      </CommandDialog>,
    );

    expect(dialog().matches(COMMAND_DIALOG_SURFACE)).toBe(true);
    expect(
      dialog().querySelector('[data-slot="command"]')?.matches(PALETTE_COMMAND),
    ).toBe(true);
  });

  it("does not match a plain dialog", () => {
    render(
      <Dialog open>
        <DialogContent>
          <DialogTitle>Delete the row?</DialogTitle>
        </DialogContent>
      </Dialog>,
    );

    expect(dialog().matches(COMMAND_DIALOG_SURFACE)).toBe(false);
    expect(document.querySelectorAll(COMMAND_DIALOG_SURFACE)).toHaveLength(0);
  });

  it("does not match a form dialog with a list further down", () => {
    render(
      <Dialog open>
        <DialogContent>
          <DialogTitle>Pick a role</DialogTitle>
          <form>
            <Command>
              <CommandList>
                <CommandItem>Admin</CommandItem>
              </CommandList>
            </Command>
          </form>
        </DialogContent>
      </Dialog>,
    );

    expect(dialog().matches(COMMAND_DIALOG_SURFACE)).toBe(false);
    expect(document.querySelectorAll(PALETTE_COMMAND)).toHaveLength(0);
  });

  it("does not match a dialog whose combobox opens its list in a portal", async () => {
    render(
      <Dialog open>
        <DialogContent>
          <DialogTitle>Edit</DialogTitle>
          <Combobox<{ id: string; name: string }>
            list={[{ id: "1", name: "One" }]}
            selectIdentifier="id"
            selectLabel="name"
          />
        </DialogContent>
      </Dialog>,
    );
    await userEvent.click(screen.getByRole("combobox"));

    expect(
      document.querySelector('[data-slot="popover-content"] [data-slot="command-list"]'),
    ).not.toBeNull();
    expect(dialog().matches(COMMAND_DIALOG_SURFACE)).toBe(false);
  });
});
