import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MultiSelect } from "../custom/multi-select";

// A disabled option can't be ticked or unticked one by one, and Select all, Clear and Backspace leave its value as it
// is: selected stays selected, unselected stays unselected. Select all takes the enabled options only, and "all
// selected" means every enabled option is selected.

const options = [
  { value: "locked", label: "Locked", disabled: true },
  { value: "1", label: "One" },
  { value: "2", label: "Two" },
  { value: "3", label: "Three" },
  { value: "4", label: "Four" },
];

const trigger = () => screen.getByRole("button", { expanded: false });

async function openList(
  props: Partial<React.ComponentProps<typeof MultiSelect>> = {}
) {
  const user = userEvent.setup();
  const onValueChange = jest.fn();
  render(
    <MultiSelect
      id="ms"
      options={options}
      onValueChange={onValueChange}
      {...props}
    />
  );
  await user.click(trigger());
  return { user, onValueChange };
}

/** The chips on the trigger name it; the open list's items don't. */
const chips = () => screen.getByTestId("ms");

/** The check box of the Select all row is filled when every enabled option is selected. */
const selectAllChecked = () =>
  !screen
    .getByTestId("ms_select_all")
    .querySelector("div")
    ?.className.includes("opacity-50");

describe("MultiSelect with a disabled option", () => {
  it("selects the enabled options only on Select all", async () => {
    const { user, onValueChange } = await openList();

    await user.click(screen.getByTestId("ms_select_all"));

    expect(onValueChange).toHaveBeenLastCalledWith(["1", "2", "3", "4"]);
    expect(selectAllChecked()).toBe(true);
    expect(screen.queryByRole("button", { name: "Remove Locked" })).toBeNull();
  });

  it("clears on the second click of Select all", async () => {
    const { user, onValueChange } = await openList();

    await user.click(screen.getByTestId("ms_select_all"));
    // The first click must not take the disabled option, or the second click would clear it from a selection of five.
    expect(onValueChange).toHaveBeenNthCalledWith(1, ["1", "2", "3", "4"]);
    await user.click(screen.getByTestId("ms_select_all"));

    expect(onValueChange).toHaveBeenCalledTimes(2);
    expect(onValueChange).toHaveBeenLastCalledWith([]);
    expect(selectAllChecked()).toBe(false);
  });

  it("clears when every enabled option is selected and the disabled one is not", async () => {
    // What an app that drops the disabled value from the selection ends up with: the old test compared the lengths of
    // the selection and of all options, so this selection never counted as "all selected" and Select all re-selected.
    const { user, onValueChange } = await openList({
      defaultValue: ["1", "2", "3", "4"],
    });

    expect(selectAllChecked()).toBe(true);
    await user.click(screen.getByTestId("ms_select_all"));

    expect(onValueChange).toHaveBeenLastCalledWith([]);
    expect(selectAllChecked()).toBe(false);
  });

  it("keeps a disabled option that was already selected on Select all", async () => {
    const { user, onValueChange } = await openList({
      defaultValue: ["locked"],
    });

    await user.click(screen.getByTestId("ms_select_all"));

    expect(onValueChange).toHaveBeenLastCalledWith([
      "locked",
      "1",
      "2",
      "3",
      "4",
    ]);
  });

  it("does not count a selected disabled option as an enabled one", async () => {
    // The selection is as long as the enabled list, but one enabled option is still missing.
    const { user, onValueChange } = await openList({
      defaultValue: ["locked", "1", "2", "3"],
    });

    expect(selectAllChecked()).toBe(false);
    await user.click(screen.getByTestId("ms_select_all"));

    expect(onValueChange).toHaveBeenLastCalledWith([
      "locked",
      "1",
      "2",
      "3",
      "4",
    ]);
    expect(selectAllChecked()).toBe(true);
  });

  it("clears the enabled options and keeps the disabled one on the second Select all click", async () => {
    const { user, onValueChange } = await openList({
      defaultValue: ["locked"],
    });

    await user.click(screen.getByTestId("ms_select_all"));
    await user.click(screen.getByTestId("ms_select_all"));

    expect(onValueChange).toHaveBeenLastCalledWith(["locked"]);
    expect(chips()).toHaveAccessibleName("Locked");
  });

  it("reports the disabled option it keeps when the list's Clear item runs", async () => {
    const { user, onValueChange } = await openList({
      defaultValue: ["locked", "1", "2"],
    });

    await user.click(screen.getByTestId("ms_clear"));

    expect(onValueChange).toHaveBeenLastCalledWith(["locked"]);
    expect(chips()).toHaveAccessibleName("Locked");
  });

  it("reports the disabled option it keeps when the clear button runs", async () => {
    const user = userEvent.setup();
    const onValueChange = jest.fn();
    render(
      <MultiSelect
        id="ms"
        options={options}
        defaultValue={["1", "locked", "2"]}
        onValueChange={onValueChange}
      />
    );

    await user.click(screen.getByRole("button", { name: "Clear all" }));

    expect(onValueChange).toHaveBeenLastCalledWith(["locked"]);
  });

  it("drops a selected value that has no option when it clears", async () => {
    const { user, onValueChange } = await openList({
      defaultValue: ["locked", "gone"],
    });

    await user.click(screen.getByTestId("ms_clear"));

    expect(onValueChange).toHaveBeenLastCalledWith(["locked"]);
  });

  it("removes the last enabled value on Backspace and skips a disabled one", async () => {
    const { user, onValueChange } = await openList({
      defaultValue: ["1", "locked"],
    });

    await user.click(screen.getByTestId("ms_search"));
    await user.keyboard("{Backspace}");

    expect(onValueChange).toHaveBeenLastCalledWith(["locked"]);
  });

  it("does nothing on Backspace when only a disabled value is selected", async () => {
    const { user, onValueChange } = await openList({
      defaultValue: ["locked"],
    });

    await user.click(screen.getByTestId("ms_search"));
    await user.keyboard("{Backspace}");

    expect(onValueChange).not.toHaveBeenCalled();
    expect(chips()).toHaveAccessibleName("Locked");
  });

  it("behaves as before when no option is disabled", async () => {
    const user = userEvent.setup();
    const onValueChange = jest.fn();
    render(
      <MultiSelect
        id="ms"
        options={options.map(({ value, label }) => ({ value, label }))}
        onValueChange={onValueChange}
      />
    );
    await user.click(trigger());

    await user.click(screen.getByTestId("ms_select_all"));
    expect(onValueChange).toHaveBeenLastCalledWith([
      "locked",
      "1",
      "2",
      "3",
      "4",
    ]);

    await user.click(screen.getByTestId("ms_select_all"));
    expect(onValueChange).toHaveBeenLastCalledWith([]);
  });
});
