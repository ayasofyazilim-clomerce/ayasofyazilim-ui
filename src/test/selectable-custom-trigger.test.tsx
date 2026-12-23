import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Component, lazy, memo, Suspense, useState } from "react";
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

type TriggerProps = { children: React.ReactNode; disabled: boolean };

function PlainTrigger({ children, disabled }: TriggerProps) {
  return (
    <Button aria-labelledby="label" disabled={disabled}>
      {children}
    </Button>
  );
}
class ClassTrigger extends Component<TriggerProps> {
  render() {
    return <PlainTrigger {...this.props} />;
  }
}
/** Two triggers with different hooks. */
function OneHook(props: TriggerProps) {
  const [name] = useState("one");
  return <PlainTrigger {...props}>{name}</PlainTrigger>;
}
function TwoHooks(props: TriggerProps) {
  const [name] = useState("two");
  const [suffix] = useState("hooks");
  return (
    <PlainTrigger {...props}>
      {name} {suffix}
    </PlainTrigger>
  );
}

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

  it.each([
    ["memo", memo(PlainTrigger)],
    ["memo of a class", memo(ClassTrigger)],
    ["lazy", lazy(() => Promise.resolve({ default: PlainTrigger }))],
  ])("takes a %s component", async (_, renderTrigger) => {
    const user = userEvent.setup();
    await act(async () => {
      render(
        <Suspense fallback="Loading">
          <Field renderTrigger={renderTrigger} />
        </Suspense>
      );
    });
    const button = await screen.findByRole("button", { name: /Color/ });
    await user.click(button);
    await user.keyboard("{ArrowDown}{Enter}");

    expect(button).toHaveTextContent("Beta");
    await waitFor(() => expect(button).toHaveFocus());
  });

  it("does not take a class by type, as it cannot be called", () => {
    // @ts-expect-error a class component has no call signature
    const type: SelectableProps<Option>["renderTrigger"] = ClassTrigger;
    expect(type).toBeDefined();
  });

  it("can switch between triggers with different hooks", () => {
    const either = (one: boolean) =>
      function Either(props: TriggerProps) {
        return one ? <OneHook {...props} /> : <TwoHooks {...props} />;
      };
    const { rerender } = render(<Field renderTrigger={either(true)} />);
    expect(trigger()).toHaveTextContent("one");
    rerender(<Field renderTrigger={either(false)} />);
    expect(trigger()).toHaveTextContent("two hooks");

    const keyed = (key: string, renderTrigger: typeof OneHook) => (
      <>
        <span id="label">Color</span>
        <Selectable<Option>
          key={key}
          options={options}
          getKey={(option) => option.id}
          getLabel={(option) => option.name}
          onChange={jest.fn()}
          renderTrigger={renderTrigger}
        />
      </>
    );
    rerender(keyed("one", OneHook));
    expect(trigger()).toHaveTextContent("one");
    rerender(keyed("two", TwoHooks));
    expect(trigger()).toHaveTextContent("two hooks");
  });

  describe("with other controls before the opener", () => {
    const clear = jest.fn();
    const renderTrigger = ({ children }: TriggerProps) => (
      <>
        <input type="hidden" name="color" />
        <input aria-hidden tabIndex={-1} />
        <button type="button" disabled>
          Off
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            clear();
          }}
        >
          Clear
        </button>
        <Button aria-labelledby="label">{children}</Button>
      </>
    );
    const closeWithEscape = async (user: ReturnType<typeof userEvent.setup>) => {
      expect(await screen.findByRole("combobox")).toHaveFocus();
      await user.keyboard("{Escape}");
      await waitFor(() => expect(screen.queryByRole("combobox")).toBeNull());
    };

    it("gives focus back to the one that opened the list", async () => {
      const user = userEvent.setup();
      render(<Field renderTrigger={renderTrigger} />);
      trigger().focus();
      await user.keyboard("{Enter}");
      await closeWithEscape(user);

      await waitFor(() => expect(trigger()).toHaveFocus());
      await user.keyboard("{Enter}");
      expect(await screen.findByRole("combobox")).toHaveFocus();
      expect(clear).not.toHaveBeenCalled();
    });

    it("uses the first that takes focus when none had it", async () => {
      const user = userEvent.setup();
      render(<Field renderTrigger={renderTrigger} />);
      // An earlier opener is not used again.
      await user.click(trigger());
      await closeWithEscape(user);
      await waitFor(() => expect(trigger()).toHaveFocus());
      trigger().blur();

      // Safari: a click that does not move focus.
      fireEvent.click(trigger());
      await closeWithEscape(user);
      await waitFor(() =>
        expect(screen.getByRole("button", { name: "Clear" })).toHaveFocus()
      );
    });

    it("can give focus back to a textarea", async () => {
      const user = userEvent.setup();
      render(
        <Field renderTrigger={() => <textarea aria-label="Notes" readOnly />} />
      );
      fireEvent.click(screen.getByRole("textbox"));
      await closeWithEscape(user);
      await waitFor(() => expect(screen.getByRole("textbox")).toHaveFocus());
    });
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
