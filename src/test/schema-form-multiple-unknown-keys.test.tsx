import { act, fireEvent, render, screen } from "@testing-library/react";
import type { RJSFSchema, UiSchema } from "@rjsf/utils";
import { AsyncComboboxWidget, SchemaForm } from "../custom/schema-form";

/**
 * A saved key can have no option: it was removed, or lies outside the first
 * page of results. The multiple select and the multiple async combobox dropped
 * such keys with the next edit, so saving the form lost them.
 */

/** The form value after the last edit. */
let sent: unknown;
beforeEach(() => {
  sent = "no edit";
});

const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
const chips = () =>
  [...document.querySelectorAll('[id*="-chip-"]')].map(
    (chip) => chip.textContent
  );
const trigger = () =>
  document.querySelector<HTMLButtonElement>("button#root_picks")!;
const remove = (label: string) =>
  fireEvent.click(screen.getByRole("button", { name: `Remove ${label}` }));
const add = async (label: string) => {
  fireEvent.click(trigger());
  fireEvent.click(await screen.findByRole("option", { name: label }));
};
const onChange = ({ formData }: { formData?: unknown }) => {
  sent = (formData as { picks?: unknown }).picks;
};

describe("multiple select with a key that is not in the options", () => {
  const form = (
    value: unknown,
    {
      choices = ["a", "b"],
      options = {},
    }: { choices?: unknown[]; options?: UiSchema } = {}
  ) => (
    <SchemaForm
      schema={{
        type: "object",
        properties: {
          picks: {
            type: "array",
            title: "Picks",
            uniqueItems: true,
            items: { enum: choices } as RJSFSchema,
          },
        },
      }}
      uiSchema={{ picks: { "ui:widget": "select", "ui:options": options } }}
      formData={{ picks: value }}
      onChange={onChange}
    />
  );

  it.each(["realValue", "indexed"])(
    "shows, keeps and removes the key (optionValueFormat %s)",
    async (optionValueFormat) => {
      render(form(["x", "a"], { options: { optionValueFormat } }));

      expect(chips()).toEqual(["x", "a"]);
      await add("b");
      expect(sent).toEqual(["x", "a", "b"]);
      // The open list hides the rest of the page from the accessibility tree.
      fireEvent.keyDown(document.activeElement!, { key: "Escape" });
      remove("a");
      expect(sent).toEqual(["x", "b"]);
      remove("x");
      expect(sent).toEqual(["b"]);
    }
  );

  it("does not take a key for the option at that index", async () => {
    render(form(["1"], { options: { optionValueFormat: "indexed" } }));

    expect(chips()).toEqual(["1"]);
    await add("b");
    expect(sent).toEqual(["1", "b"]);
  });

  it("keeps the type of a number key, listed or not", async () => {
    render(form([7, 1], { choices: [1, 2] }));

    expect(chips()).toEqual(["7", "1"]);
    await add("2");
    expect(sent).toEqual([7, 1, 2]);
  });

  it("still sends a listed key as the option's own type", async () => {
    render(form(["1"], { choices: [1, 2] }));

    expect(chips()).toEqual(["1"]);
    await add("2");
    expect(sent).toEqual([1, 2]);
  });

  it("knows a key again when its option arrives later", async () => {
    const { rerender } = render(form(["a", "x"], { choices: ["a"] }));
    rerender(form(["a", "x"], { choices: ["a", "x", "b"] }));

    expect(chips()).toEqual(["a", "x"]);
    await add("b");
    expect(sent).toEqual(["a", "x", "b"]);
  });

  it.each([
    ["null", null],
    ["missing", undefined],
    ["empty", []],
  ])("is empty when the value is %s", async (_, value) => {
    render(form(value));

    expect(screen.getByText("Make a choice...")).toBeInTheDocument();
    await add("b");
    expect(sent).toEqual(["b"]);
  });
});

describe("multiple AsyncComboboxWidget with a key that is not in the results", () => {
  type Item = { id: string | number; name: string };
  const A: Item = { id: "a", name: "Alpha" };
  const B: Item = { id: "b", name: "Beta" };
  const schema: RJSFSchema = {
    type: "object",
    properties: { picks: { type: "array", title: "Picks", items: {} } },
  };

  const renderForm = (
    value: unknown,
    props: Partial<Parameters<typeof AsyncComboboxWidget<Item>>[0]> = {}
  ) => {
    const Picks = AsyncComboboxWidget<Item>({
      languageData: {
        "Select.Placeholder": "Search",
        "Select.ResultLabel": "Results",
        "Select.EmptyValue": "Nothing",
      },
      selectIdentifier: "id",
      selectLabel: "name",
      fetchAction: async () => [A, B],
      multiple: true,
      ...props,
    });
    const form = (picks: unknown) => (
      <SchemaForm
        schema={schema}
        uiSchema={{ picks: { "ui:widget": "Picks" } }}
        widgets={{ Picks }}
        formData={{ picks }}
        onChange={onChange}
      />
    );
    const { rerender } = render(form(value));
    return (next: unknown) => rerender(form(next));
  };

  it("shows, keeps and removes the key", async () => {
    renderForm(["x", "a"]);
    await settle();

    expect(chips()).toEqual(["x", "Alpha"]);
    await add("Beta");
    expect(sent).toEqual(["x", "a", "b"]);
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    remove("Alpha");
    expect(sent).toEqual(["x", "b"]);
    remove("x");
    expect(sent).toEqual(["b"]);
  });

  it("keeps a key that resolveAction does not know", async () => {
    renderForm(["x", "a"], { resolveAction: async () => [A] });
    await settle();

    expect(chips()).toEqual(["x", "Alpha"]);
    remove("Alpha");
    expect(sent).toEqual(["x"]);
  });

  it("keeps the saved keys when the user picks before the lookup is done", async () => {
    renderForm(["x", "a"], { resolveAction: () => new Promise(() => {}) });
    await add("Beta");

    expect(sent).toEqual(["x", "a", "b"]);
  });

  it("keeps the label of a picked item that a later lookup misses", async () => {
    const X: Item = { id: "x", name: "Xi" };
    let page = [A, X];
    const show = renderForm(["a"], { fetchAction: async () => page });
    await settle();
    await add("Xi");
    page = [A, B];
    show(["a", "x", "b"]);
    await settle();

    expect(chips()).toEqual(["Alpha", "Xi", "Beta"]);
  });

  it("keeps the type of the saved keys", async () => {
    renderForm([7, "1"], {
      fetchAction: async () => [{ id: 1, name: "One" }, B],
    });
    await settle();
    await add("Beta");

    expect(sent).toEqual([7, "1", "b"]);
  });

  it("hands only real items to the widget's onChange", async () => {
    const onItems = jest.fn();
    renderForm(["x", "a"], { onChange: onItems });
    await settle();
    await add("Beta");

    expect(onItems).toHaveBeenCalledWith([A, B]);
  });

  it("asks the widget's badges about real items only", async () => {
    const code = jest.fn((item: Item) => `code ${item.name.toUpperCase()}`);
    renderForm(["x", "a"], {
      badges: [{ key: "code", value: code }, { key: "name" }],
    });
    await settle();
    fireEvent.click(trigger());
    await settle();

    const options = await screen.findAllByRole("option");
    expect(options.map((option) => option.textContent)).toEqual([
      "x",
      "Alphacode ALPHAAlpha",
      "Betacode BETABeta",
    ]);
    for (const [item] of code.mock.calls) expect([A, B]).toContain(item);
  });

  it("is empty when the value is null", async () => {
    renderForm(null);
    await settle();

    expect(chips()).toEqual([]);
    await add("Beta");
    expect(sent).toEqual(["b"]);
  });
});
