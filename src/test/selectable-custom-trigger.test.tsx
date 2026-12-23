import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { Button } from "../components/button";
import { Selectable, type SelectableProps } from "../custom/selectable";

interface Option {
  id: string;
  name: string;
}
const options: Option[] = [
  { id: "a", name: "Alpha" },
  { id: "b", name: "Beta" },
  { id: "c", name: "Gamma" },
];

/** A field whose parent renders on every change, with an inline renderTrigger. */
function Field(props: Partial<SelectableProps<Option>>) {
  const [picked, setPicked] = useState<Option[]>([]);
  return (
    <>
      <span id="label">Color</span>
      <Selectable<Option>
        options={options}
        getKey={(option) => option.id}
        getLabel={(option) => option.name}
        singular
        singleLine
        onChange={setPicked}
        renderTrigger={({ children, disabled }) => (
          <Button
            variant="outline"
            aria-labelledby="label value"
            disabled={disabled}
          >
            <span id="value">{children}</span>
          </Button>
        )}
        {...props}
      />
      <output>{picked.map((option) => option.name).join()}</output>
      <button type="button">After</button>
    </>
  );
}

const trigger = () => screen.getByRole("button", { name: /Color/ });

describe("Selectable with renderTrigger", () => {
  it.each(["{Enter}", " "])(
    "opens with %p and gives focus back on Escape",
    async (key) => {
      const user = userEvent.setup();
      render(<Field />);
      const button = trigger();
      button.focus();
      await user.keyboard(key);
      expect(await screen.findByRole("combobox")).toHaveFocus();

      await user.keyboard("{Escape}");

      await waitFor(() => expect(screen.queryByRole("combobox")).toBeNull());
      await waitFor(() => expect(button).toHaveFocus());
    }
  );

  it("gives focus back to the same button after a pick", async () => {
    const user = userEvent.setup();
    render(<Field />);
    const button = trigger();
    await user.click(button);
    await user.keyboard("{ArrowDown}{Enter}");

    expect(screen.getByRole("status")).toHaveTextContent("Beta");
    await waitFor(() => expect(button).toHaveFocus());
    expect(trigger()).toBe(button);
  });

  it("leaves focus where a click outside put it", async () => {
    const user = userEvent.setup();
    render(<Field />);
    await user.click(trigger());
    await user.click(screen.getByRole("button", { name: "After" }));

    await waitFor(() => expect(screen.queryByRole("combobox")).toBeNull());
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.getByRole("button", { name: "After" })).toHaveFocus();
  });

  it("does not take focus after a click on the empty page", async () => {
    const user = userEvent.setup();
    render(<Field />);
    await user.click(trigger());
    await user.click(document.body);

    await waitFor(() => expect(screen.queryByRole("combobox")).toBeNull());
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(document.body).toHaveFocus();
  });

  it("lets renderTrigger use hooks, also when it comes and goes", async () => {
    const user = userEvent.setup();
    const renderTrigger: SelectableProps<Option>["renderTrigger"] = ({
      children,
    }) => {
      // eslint-disable-next-line react-hooks/rules-of-hooks
      const [hovered, setHovered] = useState(false);
      return (
        <Button
          aria-labelledby="label"
          data-hovered={hovered}
          onMouseEnter={() => setHovered(true)}
        >
          {children}
        </Button>
      );
    };
    const { rerender } = render(<Field renderTrigger={renderTrigger} />);
    await user.hover(trigger());
    expect(trigger()).toHaveAttribute("data-hovered", "true");
    rerender(<Field renderTrigger={undefined} />);
    expect(screen.queryByRole("button", { name: /Color/ })).toBeNull();
    rerender(<Field renderTrigger={renderTrigger} />);
    expect(trigger()).toHaveAttribute("data-hovered", "false");
  });
});

describe("a chip that getDisabled locks", () => {
  const chips = {
    singular: false,
    singleLine: false,
    defaultValue: options.slice(0, 2),
    getDisabled: (option: Option) => option.id === "a",
  };
  // Not the page's own copy of what is picked.
  const chip = (name: string) =>
    screen.queryByText(name, { ignore: "output" });
  const crossOf = (name: string) =>
    chip(name)!.closest('[data-slot="badge"]')!.querySelector("svg");

  it("has no remove button on the default trigger", async () => {
    const user = userEvent.setup();
    render(<Field {...chips} renderTrigger={undefined} />);

    expect(crossOf("Alpha")).toBeNull();
    expect(screen.queryByRole("button", { name: "Remove Alpha" })).toBeNull();
    expect(crossOf("Beta")).not.toBeNull();
    // Its label stays in the trigger's name.
    expect(screen.getByRole("button", { name: "Alpha Beta" })).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Remove Beta" }));
    expect(chip("Beta")).toBeNull();
    expect(chip("Alpha")).toBeVisible();
  });

  it("has no cross with renderTrigger", async () => {
    const user = userEvent.setup();
    render(<Field {...chips} />);

    expect(crossOf("Alpha")).toBeNull();
    expect(chip("Alpha")).not.toHaveClass("hover:animate-pulse");
    expect(crossOf("Beta")).not.toBeNull();

    await user.click(chip("Beta")!);
    expect(chip("Beta")).toBeNull();
    expect(chip("Alpha")).toBeVisible();
  });
});
