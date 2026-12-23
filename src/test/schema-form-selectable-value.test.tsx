import { fireEvent, render, screen } from "@testing-library/react";
import type { RJSFSchema } from "@rjsf/utils";
import { useState } from "react";
import type { SelectableProps } from "../custom/selectable";
import { SchemaForm } from "../custom/schema-form";
import { CustomSelectableWidget } from "../custom/schema-form/widgets/selectable";

/**
 * The openiddict application edit form feeds SchemaForm the saved application,
 * whose `scopes` is an array of scope names, and renders that field with
 * CustomSelectableWidget. Selectable keeps its selection in internal state, so
 * the widget has to seed it from the RJSF value; otherwise an application that
 * already has scopes opens showing the empty placeholder.
 */
interface Scope {
  name: string;
}

const scopes: Scope[] = [
  { name: "openid" },
  { name: "profile" },
  { name: "IdentityService" },
];

const scopesProperty: RJSFSchema = {
  uniqueItems: true,
  type: "array",
  title: "Scopes",
  items: { type: "string" },
  nullable: true,
};

const schema: RJSFSchema = {
  type: "object",
  properties: { scopes: scopesProperty },
};

function Harness({ formData }: { formData: object }) {
  return (
    <SchemaForm
      schema={schema}
      formData={formData}
      uiSchema={{ scopes: { "ui:widget": "Scopes" } }}
      widgets={{
        Scopes: CustomSelectableWidget<Scope>({
          options: scopes,
          getKey: (scope) => scope.name,
          getLabel: (scope) => scope.name,
        }),
      }}
    />
  );
}

describe("CustomSelectableWidget seeded from the form value", () => {
  it("renders the values already present in formData", () => {
    render(<Harness formData={{ scopes: ["openid", "profile"] }} />);

    expect(screen.getByText("openid")).toBeInTheDocument();
    expect(screen.getByText("profile")).toBeInTheDocument();
    expect(screen.queryByText("Make a choice...")).not.toBeInTheDocument();
  });

  it("shows the placeholder when the field holds no value", () => {
    render(<Harness formData={{}} />);

    expect(screen.getByText("Make a choice...")).toBeInTheDocument();
  });
});

interface Item {
  id: string;
  name: string;
  locked?: boolean;
}

const item = (id: string, locked?: boolean): Item => ({
  id,
  name: `Item ${id}`,
  locked,
});
const [A, B, C, L, X] = [
  item("A"),
  item("B"),
  item("C"),
  item("L", true),
  item("X"),
];

/** The widget with A and B as options, unless `props` says otherwise. */
const picks = (props: Partial<SelectableProps<Item>> = {}) =>
  CustomSelectableWidget<Item>({
    options: [A, B],
    getKey: (option) => option.id,
    getLabel: (option) => option.name,
    getDisabled: (option) => Boolean(option.locked),
    ...props,
  });

const picksSchema: RJSFSchema = {
  type: "object",
  properties: {
    picks: { type: "array", title: "Picks", items: { type: "string" } },
  },
};
const picksUiSchema = { picks: { "ui:widget": "Picks" } };

/** The form value after the last edit. */
let sent: unknown;

function PicksForm({
  widget,
  value,
  formContext,
}: {
  widget: ReturnType<typeof picks>;
  value?: unknown;
  formContext?: object;
}) {
  return (
    <SchemaForm
      schema={picksSchema}
      uiSchema={picksUiSchema}
      widgets={{ Picks: widget }}
      formData={value === undefined ? {} : { picks: value }}
      formContext={formContext}
      onChange={({ formData }) => {
        sent = (formData as { picks?: unknown }).picks;
      }}
    />
  );
}

/** The chips' texts; a chip that cannot be removed is marked "(locked)". */
const chips = () =>
  [...document.querySelectorAll('[id*="-chip-"]')].map((chip) =>
    chip.closest("button") ? chip.textContent : `${chip.textContent} (locked)`
  );
const trigger = () =>
  document.querySelector<HTMLButtonElement>("button#root_picks")!;
const remove = (label: string) =>
  fireEvent.click(screen.getByRole("button", { name: `Remove ${label}` }));
const add = async (label: string) => {
  fireEvent.click(trigger());
  fireEvent.click(await screen.findByRole("option", { name: label }));
};
const searchAndAdd = async (label: string) => {
  fireEvent.click(trigger());
  fireEvent.change(await screen.findByPlaceholderText("Search..."), {
    target: { value: label },
  });
  fireEvent.click(
    // Selectable waits 500 ms before it searches.
    await screen.findByRole("option", { name: label }, { timeout: 3000 })
  );
};

describe("CustomSelectableWidget follows the form value", () => {
  beforeEach(() => {
    sent = "no edit";
  });

  it("shows the form value after a refresh, not the older defaultValue", () => {
    const widget = picks({ options: [A, B, C], defaultValue: [A, B] });
    const { rerender } = render(
      <PicksForm widget={widget} value={["A", "B"]} />
    );
    rerender(<PicksForm widget={widget} value={["C", "A", "B"]} />);

    expect(chips()).toEqual(["Item C", "Item A", "Item B"]);
    remove("Item A");
    expect(sent).toEqual(["C", "B"]);
  });

  it("follows a list that was changed elsewhere", async () => {
    const widget = picks({ defaultValue: [A] });
    const { rerender } = render(<PicksForm widget={widget} value={["A"]} />);
    rerender(<PicksForm widget={widget} value={["B"]} />);

    expect(chips()).toEqual(["Item B"]);
    await add("Item A");
    expect(sent).toEqual(["B", "A"]);
  });

  it("keeps the user's edits when a formContext change makes a new widget", async () => {
    const form = (version: number) => (
      <PicksForm
        widget={picks({ defaultValue: [A] })}
        value={["A"]}
        formContext={{ version }}
      />
    );
    const { rerender } = render(form(1));
    await add("Item B");
    rerender(form(2));

    expect(chips()).toEqual(["Item A", "Item B"]);
    remove("Item A");
    expect(sent).toEqual(["B"]);
  });

  it("still sends a picked search result after a formContext change", async () => {
    const form = (version: number) => (
      <PicksForm
        widget={picks({ defaultValue: [A], onSearch: async () => [X] })}
        value={["A"]}
        formContext={{ version }}
      />
    );
    const { rerender } = render(form(1));
    await searchAndAdd("Item X");
    expect(sent).toEqual(["A", "X"]);
    rerender(form(2));

    remove("Item A");
    expect(sent).toEqual(["X"]);
  });

  it("shows a new label and a new lock after a formContext change", () => {
    const { rerender } = render(
      <PicksForm
        widget={picks({ options: [A], defaultValue: [A] })}
        value={["A", "B"]}
        formContext={{ options: [A] }}
      />
    );
    expect(chips()).toEqual(["Item A", "B"]);

    rerender(
      <PicksForm
        widget={picks({ options: [A, B], defaultValue: [item("A", true)] })}
        value={["A", "B"]}
        formContext={{ options: [A, B] }}
      />
    );
    expect(chips()).toEqual(["Item A (locked)", "Item B"]);
  });

  it.each([
    { change: "without", locked: false, chip: "N" },
    { change: "without", locked: true, chip: "N" },
    { change: "with", locked: false, chip: "Item N" },
    { change: "with", locked: true, chip: "Item N (locked)" },
  ])(
    "takes new items and a new value in one render $change a formContext change (new item locked: $locked)",
    ({ change, locked, chip }) => {
      const N = item("N", locked);
      const { rerender } = render(
        <PicksForm
          widget={picks({ defaultValue: [A, B] })}
          value={["A", "B"]}
          formContext={{ version: 1 }}
        />
      );
      rerender(
        <PicksForm
          widget={picks({ options: [A, B, N], defaultValue: [N, B, A] })}
          value={["N", "B", "A"]}
          formContext={{ version: change === "with" ? 2 : 1 }}
        />
      );

      expect(chips()).toEqual([chip, "Item B", "Item A"]);
      remove("Item A");
      expect(sent).toEqual(["N", "B"]);
    }
  );

  it.each([
    ["empty", []],
    ["null", null],
    ["missing", undefined],
  ])(
    "shows nothing when the list is %s, also with defaultValue",
    async (_, value) => {
      render(<PicksForm widget={picks({ defaultValue: [A] })} value={value} />);

      expect(screen.getByText("Make a choice...")).toBeInTheDocument();
      await add("Item B");
      expect(sent).toEqual(["B"]);
    }
  );

  it("shows, keeps and removes a key without an item", async () => {
    render(<PicksForm widget={picks()} value={["X", "A"]} />);

    expect(chips()).toEqual(["X", "Item A"]);
    await add("Item B");
    expect(sent).toEqual(["X", "A", "B"]);
    // The open list hides the rest of the page from the accessibility tree.
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    remove("X");
    expect(sent).toEqual(["A", "B"]);
  });

  it("shows a key without an item with singular, and replaces it", async () => {
    render(<PicksForm widget={picks({ singular: true })} value={["X"]} />);

    expect(trigger()).toHaveTextContent("X");
    await add("Item A");
    expect(sent).toEqual(["A"]);
  });

  it("keeps a locked item that is only in defaultValue", () => {
    render(
      <PicksForm widget={picks({ defaultValue: [L] })} value={["L", "A"]} />
    );

    expect(chips()).toEqual(["Item L (locked)", "Item A"]);
    remove("Item A");
    expect(sent).toEqual(["L"]);
  });

  it("takes the lock from defaultValue when options has the same item without it", () => {
    render(
      <PicksForm
        widget={picks({ options: [item("L"), A], defaultValue: [L] })}
        value={["L"]}
      />
    );

    expect(chips()).toEqual(["Item L (locked)"]);
  });

  it("keeps the label of a picked search result after a refresh", async () => {
    const widget = picks({ onSearch: async () => [X] });
    const { rerender } = render(<PicksForm widget={widget} value={["A"]} />);
    await searchAndAdd("Item X");
    expect(sent).toEqual(["A", "X"]);
    rerender(<PicksForm widget={widget} value={["X", "A"]} />);

    expect(chips()).toEqual(["Item X", "Item A"]);
  });

  it('matches 1 and "1" once and sends the original value', async () => {
    render(
      <PicksForm widget={picks({ options: [A, item("1")] })} value={[1, "1"]} />
    );

    expect(chips()).toEqual(["Item 1"]);
    await add("Item A");
    expect(sent).toEqual([1, "A"]);
  });

  it("keeps the order of the form value", () => {
    render(<PicksForm widget={picks()} value={["B", "A"]} />);

    expect(chips()).toEqual(["Item B", "Item A"]);
  });

  it("keeps the list open when the widget reports its own change", async () => {
    const widget = picks({ options: [A, B, C] });
    function Controlled() {
      const [formData, setFormData] = useState<object>({ picks: ["A"] });
      return (
        <SchemaForm
          schema={picksSchema}
          uiSchema={picksUiSchema}
          widgets={{ Picks: widget }}
          formData={formData}
          onChange={(event) => setFormData(event.formData as object)}
        />
      );
    }
    render(<Controlled />);
    const before = trigger();
    await add("Item B");

    expect(chips()).toEqual(["Item A", "Item B"]);
    expect(screen.getByRole("option", { name: "Item C" })).toBeInTheDocument();
    // The same element: a remount would have made a new one.
    expect(trigger()).toBe(before);
  });

  it("shows defaultValue for an undefined value", () => {
    const Widget = picks({ defaultValue: [A] }) as React.ComponentType<object>;
    render(<Widget />);

    expect(chips()).toEqual(["Item A"]);
  });
});
