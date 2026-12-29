import { createEvent, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MultiSelect } from "../custom/multi-select";

const cities = [{ value: "1", label: "Istanbul" }];
const manage = <a href="#manage">Manage list</a>;

async function open(
  props: Partial<React.ComponentProps<typeof MultiSelect>> = {},
) {
  const user = userEvent.setup();
  const onValueChange = jest.fn();
  render(
    <MultiSelect options={cities} onValueChange={onValueChange} {...props} />,
  );
  await user.click(screen.getByRole("button", { expanded: false }));
  return { user, onValueChange };
}

const search = () => screen.getByPlaceholderText("Search...");
const status = () => screen.getByRole("status");

describe("MultiSelect empty state", () => {
  it("shows with no options, and describes the search box by it", async () => {
    await open({ options: [] });

    expect(status()).toHaveTextContent("No results found.");
    expect(search()).toHaveAccessibleDescription("No results found.");
  });

  it("is empty while options are listed", async () => {
    await open();
    expect(status()).toBeEmptyDOMElement();
  });

  // "sec" matches "(Select all)" and "cl" matches "Close", but no option.
  it.each(["sec", "cl", "zzz"])(
    'shows when no option matches "%s"',
    async (text) => {
      const { user } = await open();
      await user.type(search(), text);

      expect(status()).toHaveTextContent("No results found.");
    },
  );

  // "t " matches "(Select all)"; cmdk trims "Shut " and so drops it.
  it("matches the list's own items by their trimmed text", async () => {
    const { user } = await open({ closeText: "Shut " });
    await user.type(search(), "t ");

    expect(status()).toHaveTextContent("No results found.");
  });

  it('shows when only "Clear" matches the search', async () => {
    const { user } = await open({ defaultValue: ["1"] });
    await user.type(search(), "clear");

    expect(screen.getByRole("option", { name: "Clear" })).toBeInTheDocument();
    expect(status()).toHaveTextContent("No results found.");
  });

  it.each([
    ["link", <a href="#details">Details</a>],
    ["button", <button type="button">Details</button>],
  ] as const)(
    "leaves Enter to a %s in an option and picks nothing",
    async (role, children) => {
      const { onValueChange } = await open({
        options: [{ ...cities[0]!, children }],
      });
      const control = screen.getByRole(role, { name: "Details" });
      const enter = createEvent.keyDown(control, { key: "Enter" });
      fireEvent(control, enter);

      expect(enter.defaultPrevented).toBe(false);
      expect(onValueChange).not.toHaveBeenCalled();
    },
  );

  it("counts an option matched by the text of its children", async () => {
    const { user } = await open({
      options: [{ ...cities[0]!, children: <span>Marmara</span> }],
    });
    await user.type(search(), "marmara");

    expect(status()).toBeEmptyDOMElement();
  });

  it("gives emptyContent's function the trimmed text, outside the list", async () => {
    const { user } = await open({
      emptyContent: (text) => <a href="#manage">Add {text}</a>,
    });
    await user.type(search(), " zzz ");

    const link = screen.getByRole("link", { name: "Add zzz" });
    expect(link.closest('[role="listbox"]')).toBeNull();
    expect(status()).toContainElement(link);
  });

  it.each([false, true])(
    "leaves Enter to the link and keeps Tab inside (modal: %s)",
    async (modalPopover) => {
      const { user, onValueChange } = await open({
        emptyContent: manage,
        modalPopover,
      });
      await user.type(search(), "zzz");
      const link = screen.getByRole("link", { name: "Manage list" });

      await user.tab();
      expect(link).toHaveFocus();
      const enter = createEvent.keyDown(link, { key: "Enter" });
      fireEvent(link, enter);
      expect(enter.defaultPrevented).toBe(false);
      expect(onValueChange).not.toHaveBeenCalled();

      await user.tab();
      expect(search()).toHaveFocus();
      await user.tab({ shift: true });
      expect(link).toHaveFocus();
      await user.keyboard("{Escape}");
      expect(screen.queryByPlaceholderText("Search...")).not.toBeInTheDocument();
    },
  );
});
