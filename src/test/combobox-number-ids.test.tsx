import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { RJSFSchema } from "@rjsf/utils";
import { Combobox } from "../custom/combobox";
import { CustomComboboxWidget, SchemaForm } from "../custom/schema-form";

/**
 * A list whose `selectIdentifier` holds numbers, such as an integer enum
 * (0, 1, 2). cmdk only takes string values, and the filter called
 * `toLocaleLowerCase` on the id, so opening the list threw. Ids are now
 * compared as strings, and the widget still stores the number.
 */
jest.mock("../hooks/use-media-query", () => ({
  useMediaQuery: () => true,
}));

type State = { id: number; name: string };

const states: State[] = [
  { id: 0, name: "Passive" },
  { id: 1, name: "Active" },
  { id: 2, name: "Pending" },
];

function renderCombobox(
  props: Partial<React.ComponentProps<typeof Combobox<State>>> = {}
) {
  const onValueChange = jest.fn();
  render(
    <Combobox<State>
      list={states}
      selectIdentifier="id"
      selectLabel="name"
      onValueChange={onValueChange}
      {...props}
    />
  );
  return onValueChange;
}

const open = () => userEvent.click(screen.getByRole("combobox"));

describe("Combobox with number ids", () => {
  it("opens and lists every item", async () => {
    renderCombobox();
    await open();
    expect(
      screen.getAllByRole("option").map((option) => option.textContent)
    ).toEqual(["Passive", "Active", "Pending"]);
  });

  it("searches by label", async () => {
    renderCombobox();
    await open();
    await userEvent.type(screen.getByPlaceholderText("Search..."), "ive");
    // "Passive" and "Active" both contain "ive"; "Pending" does not.
    expect(
      screen.getAllByRole("option").map((option) => option.textContent)
    ).toEqual(["Passive", "Active"]);

    await userEvent.clear(screen.getByPlaceholderText("Search..."));
    await userEvent.type(screen.getByPlaceholderText("Search..."), "PEND");
    expect(
      screen.getAllByRole("option").map((option) => option.textContent)
    ).toEqual(["Pending"]);
  });

  it("selects an item, id 0 included, with its number id", async () => {
    const onValueChange = renderCombobox();
    await open();
    await userEvent.click(screen.getByRole("option", { name: "Passive" }));
    expect(onValueChange).toHaveBeenCalledWith({ id: 0, name: "Passive" });
  });

  it("shows the label and check mark of a selected id 0", async () => {
    renderCombobox({ value: states[0] });
    expect(screen.getByRole("combobox")).toHaveTextContent("Passive");
    await open();
    const option = (name: string) => screen.getByRole("option", { name });
    expect(option("Passive").querySelector("svg")).not.toBeNull();
    expect(option("Active").querySelector("svg")).toBeNull();
    expect(option("Pending").querySelector("svg")).toBeNull();
  });

  it("matches a value whose id came back as a string", async () => {
    renderCombobox({
      value: { id: "1", name: "Active" } as unknown as State,
    });
    expect(screen.getByRole("combobox")).toHaveTextContent("Active");
    await open();
    const active = screen.getByRole("option", { name: "Active" });
    expect(active.querySelector("svg")).not.toBeNull();
  });

  it("disables the items listed in disabledItems", async () => {
    renderCombobox({ disabledItems: [0, 2] });
    await open();
    expect(screen.getByRole("option", { name: "Passive" })).toHaveAttribute(
      "aria-disabled",
      "true"
    );
    expect(screen.getByRole("option", { name: "Active" })).toHaveAttribute(
      "aria-disabled",
      "false"
    );
    expect(screen.getByRole("option", { name: "Pending" })).toHaveAttribute(
      "aria-disabled",
      "true"
    );
  });
});

const schema: RJSFSchema = {
  type: "object",
  properties: {
    state: { type: "integer", title: "State", enum: [0, 1, 2] },
  },
};

const widgets = {
  State: CustomComboboxWidget<State>({
    languageData: {
      "Select.Placeholder": "Search...",
      "Select.ResultLabel": "No results",
      "Select.EmptyValue": "Choose a state",
    },
    list: states,
    selectIdentifier: "id",
    selectLabel: "name",
  }),
};

const uiSchema = { state: { "ui:widget": "State" } };

function renderForm(formData: object = {}) {
  const onSubmit = jest.fn();
  render(
    <SchemaForm
      schema={schema}
      uiSchema={uiSchema}
      widgets={widgets}
      formData={formData}
      onSubmit={({ formData: submitted }) => onSubmit(submitted)}
    />
  );
  return onSubmit;
}

const submit = () =>
  userEvent.click(screen.getByRole("button", { name: /submit/i }));

describe("CustomComboboxWidget with number ids", () => {
  it("stores the picked number id and submits as an integer", async () => {
    const onSubmit = renderForm();
    await open();
    await userEvent.click(screen.getByRole("option", { name: "Active" }));
    expect(screen.getByRole("combobox")).toHaveTextContent("Active");
    await submit();
    expect(onSubmit).toHaveBeenCalledWith({ state: 1 });
    expect(screen.queryByText(/must be integer/i)).not.toBeInTheDocument();
  });

  it("stores id 0 as the number 0", async () => {
    const onSubmit = renderForm();
    await open();
    await userEvent.click(screen.getByRole("option", { name: "Passive" }));
    await submit();
    expect(onSubmit).toHaveBeenCalledWith({ state: 0 });
  });

  it("shows a saved 0 and marks it in the list", async () => {
    renderForm({ state: 0 });
    expect(screen.getByRole("combobox")).toHaveTextContent("Passive");
    await open();
    const passive = screen.getByRole("option", { name: "Passive" });
    expect(passive.querySelector("svg")).not.toBeNull();
  });
});
