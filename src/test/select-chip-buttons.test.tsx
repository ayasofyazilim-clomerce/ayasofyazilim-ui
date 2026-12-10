import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AsyncSelect from "../custom/async-select";
import { MultiSelect } from "../custom/multi-select";
import { Selectable } from "../custom/selectable";

// Issue #1176: the chip remove and clear actions were click handlers on icons
// inside the trigger button, with no name and no keyboard access.

const options = [
  { value: "1", label: "One" },
  { value: "2", label: "Two" },
  { value: "3", label: "Three" },
];

const trigger = () => screen.getByRole("button", { expanded: false });

function expectNoNestedButtons() {
  expect(document.querySelector("button button")).toBeNull();
}

describe("MultiSelect chip buttons", () => {
  it("names the remove and clear buttons with English defaults", () => {
    render(<MultiSelect options={options} defaultValue={["1", "2"]} />);

    expect(screen.getByRole("button", { name: "Remove One" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Remove Two" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Clear all" })).toBeVisible();
    expect(trigger()).toHaveAccessibleName("One Two");
    expectNoNestedButtons();
  });

  it("reaches a chip's remove button by keyboard and removes the chip", async () => {
    const user = userEvent.setup();
    const onValueChange = jest.fn();
    render(
      <MultiSelect
        options={options}
        defaultValue={["1", "2"]}
        onValueChange={onValueChange}
      />
    );

    await user.tab();
    expect(trigger()).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("button", { name: "Remove One" })).toHaveFocus();
    await user.keyboard("{Enter}");

    expect(onValueChange).toHaveBeenLastCalledWith(["2"]);
    expect(screen.queryByRole("button", { name: "Remove One" })).toBeNull();
    expect(trigger()).toHaveFocus();
  });

  it("clears every selection from the clear button", async () => {
    const user = userEvent.setup();
    const onValueChange = jest.fn();
    render(
      <MultiSelect
        options={options}
        defaultValue={["1", "2"]}
        onValueChange={onValueChange}
      />
    );

    await user.click(screen.getByRole("button", { name: "Clear all" }));

    expect(onValueChange).toHaveBeenLastCalledWith([]);
    expect(screen.getByText("Select options")).toBeVisible();
  });

  it("removes the selections past maxCount", async () => {
    const user = userEvent.setup();
    const onValueChange = jest.fn();
    render(
      <MultiSelect
        options={options}
        defaultValue={["1", "2", "3"]}
        maxCount={1}
        onValueChange={onValueChange}
      />
    );

    expect(screen.getByText("+ 2 more")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Remove 2 more" }));

    expect(onValueChange).toHaveBeenLastCalledWith(["1"]);
  });

  it("disables the remove buttons when the select is disabled", () => {
    render(
      <MultiSelect options={options} defaultValue={["1"]} disabled />
    );

    expect(screen.getByRole("button", { name: "Remove One" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Clear all" })).toBeDisabled();
  });

  it("names the animation toggle", () => {
    render(
      <MultiSelect options={options} defaultValue={["1"]} animation={2} />
    );

    expect(
      screen.getByRole("button", { name: "Toggle animation" })
    ).toHaveAttribute("aria-pressed", "false");
  });

  it("shows the list text with English defaults", async () => {
    const user = userEvent.setup();
    render(<MultiSelect options={options} defaultValue={["1"]} />);

    await user.click(trigger());
    expect(screen.getByPlaceholderText("Search...")).toBeVisible();
    expect(screen.getByText("Clear")).toBeVisible();
    expect(screen.getByText("Close")).toBeVisible();
    await user.type(screen.getByPlaceholderText("Search..."), "zzz");
    expect(screen.getByText("No results found.")).toBeVisible();
  });

  it("takes every text from props", async () => {
    const user = userEvent.setup();
    render(
      <MultiSelect
        options={options}
        defaultValue={["1", "2", "3"]}
        maxCount={2}
        animation={2}
        searchPlaceholder="Ara..."
        emptyText="Sonuç yok."
        clearText="Temizle"
        closeText="Kapat"
        moreText={(count) => `+${count} daha`}
        removeLabel={(label) => `${label} kaldır`}
        removeMoreLabel={(count) => `${count} tanesini kaldır`}
        clearAllLabel="Hepsini temizle"
        animationLabel="Animasyonu aç/kapat"
      />
    );

    expect(screen.getByRole("button", { name: "One kaldır" })).toBeVisible();
    expect(
      screen.getByRole("button", { name: "1 tanesini kaldır" })
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Hepsini temizle" })
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Animasyonu aç/kapat" })
    ).toBeVisible();
    expect(screen.getByText("+1 daha")).toBeVisible();
    expect(trigger()).toHaveAccessibleName("One Two +1 daha");

    await user.click(trigger());
    expect(screen.getByText("Temizle")).toBeVisible();
    expect(screen.getByText("Kapat")).toBeVisible();
    await user.type(screen.getByPlaceholderText("Ara..."), "zzz");
    expect(screen.getByText("Sonuç yok.")).toBeVisible();
  });
});

describe("AsyncSelect chip buttons", () => {
  const items = [
    { id: "1", name: "Alpha" },
    { id: "2", name: "Beta" },
    { id: "3", name: "Gamma" },
    { id: "4", name: "Delta" },
  ];
  const fetchAction = () => Promise.resolve(items);

  it("names the remove and clear buttons with English defaults", async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    render(
      <AsyncSelect
        id="pick"
        value={items}
        onChange={onChange}
        fetchAction={fetchAction}
      />
    );

    expect(screen.getByText("1 more")).toBeVisible();
    expect(screen.getByRole("button", { name: "Clear all" })).toBeVisible();
    expect(trigger()).toHaveAccessibleName("Alpha Beta Gamma 1 more");
    expectNoNestedButtons();

    await user.tab();
    await user.tab();
    expect(screen.getByRole("button", { name: "Remove Alpha" })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(onChange).toHaveBeenLastCalledWith(items.slice(1));

    await user.click(screen.getByRole("button", { name: "Clear all" }));
    expect(onChange).toHaveBeenLastCalledWith([]);
  });

  it("shows the default search text on the trigger when no searchText is given", () => {
    render(
      <AsyncSelect
        id="pick"
        value={[]}
        onChange={jest.fn()}
        fetchAction={fetchAction}
      />
    );

    expect(trigger()).toHaveTextContent("Search");
  });

  it("takes every text from props", async () => {
    const user = userEvent.setup();
    render(
      <AsyncSelect
        id="pick"
        value={items}
        onChange={jest.fn()}
        fetchAction={() => Promise.resolve([{ id: "5", name: "Epsilon" }])}
        suggestions={[{ id: "6", name: "Zeta" }]}
        selectedText="Seçilenler"
        suggestionsText="Öneriler"
        moreText={(count) => `${count} tane daha`}
        removeLabel={(label) => `${label} kaldır`}
        clearAllLabel="Hepsini temizle"
      />
    );

    expect(screen.getByRole("button", { name: "Alpha kaldır" })).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Hepsini temizle" })
    ).toBeVisible();
    expect(screen.getByText("1 tane daha")).toBeVisible();

    await user.click(trigger());
    expect(await screen.findByText("Seçilenler")).toBeVisible();
    await waitFor(() => expect(screen.getByText("Öneriler")).toBeVisible());
  });

  it("disables the chip buttons when the select is disabled", () => {
    render(
      <AsyncSelect
        id="pick"
        value={items.slice(0, 1)}
        onChange={jest.fn()}
        fetchAction={fetchAction}
        disabled
      />
    );

    expect(screen.getByRole("button", { name: "Remove Alpha" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Clear all" })).toBeDisabled();
  });
});

describe("Selectable chip buttons", () => {
  const items = [
    { id: "1", name: "Option 1" },
    { id: "2", name: "Option 2" },
  ];
  const props = {
    options: items,
    getKey: (item: (typeof items)[number]) => item.id,
    getLabel: (item: (typeof items)[number]) => item.name,
  };

  it("makes each chip a named remove button", async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    render(
      <>
        <label htmlFor="pick">Options</label>
        <Selectable {...props} id="pick" defaultValue={items} onChange={onChange} />
      </>
    );

    expect(trigger()).toHaveAccessibleName("Options Option 1 Option 2");
    expectNoNestedButtons();

    await user.tab();
    await user.tab();
    expect(
      screen.getByRole("button", { name: "Remove Option 1" })
    ).toHaveFocus();
    await user.keyboard("{Enter}");

    expect(onChange).toHaveBeenLastCalledWith([items[1]]);
    expect(trigger()).toHaveFocus();
  });

  it("takes the remove label from props", () => {
    render(
      <Selectable
        {...props}
        defaultValue={items.slice(0, 1)}
        onChange={jest.fn()}
        removeLabel={(label) => `${label} kaldır`}
      />
    );

    expect(
      screen.getByRole("button", { name: "Option 1 kaldır" })
    ).toBeVisible();
  });

  it("disables the remove buttons when disabled", () => {
    render(
      <Selectable
        {...props}
        defaultValue={items.slice(0, 1)}
        onChange={jest.fn()}
        disabled
      />
    );

    expect(
      screen.getByRole("button", { name: "Remove Option 1" })
    ).toBeDisabled();
  });
});
