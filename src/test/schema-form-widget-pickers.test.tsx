import { render, screen } from "@testing-library/react";
import type { RJSFSchema } from "@rjsf/utils";
import {
  CustomComboboxWidget,
  CustomSelectableWidget,
  CustomStringArrayWidget,
  SchemaForm,
} from "../custom/schema-form";

/**
 * The selectable, combobox, string-array and phone widgets against RJSF's
 * widget contract: `readonly` must lock them, the field id must reach the
 * element the label points at, and a selectable must follow a new value.
 */
interface Item {
  id: string;
  name: string;
}
const items: Item[] = [
  { id: "a", name: "Alpha" },
  { id: "b", name: "Beta" },
];

const schema: RJSFSchema = {
  type: "object",
  properties: {
    picks: { type: "array", title: "Picks", items: { type: "string" } },
    choice: { type: "string", title: "Choice" },
    words: { type: "array", title: "Words", items: { type: "string" } },
    phone: { type: "string", title: "Phone" },
  },
};

const widgets = {
  Picks: CustomSelectableWidget<Item>({
    options: items,
    getKey: (item) => item.id,
    getLabel: (item) => item.name,
  }),
  Choice: CustomComboboxWidget<Item>({
    languageData: {
      "Select.Placeholder": "Search",
      "Select.ResultLabel": "Results",
      "Select.EmptyValue": "Choose",
    },
    list: items,
    selectIdentifier: "id",
    selectLabel: "name",
  }),
  Words: CustomStringArrayWidget(),
};

const uiSchema = {
  picks: { "ui:widget": "Picks" },
  choice: { "ui:widget": "Choice" },
  words: { "ui:widget": "Words" },
  phone: { "ui:widget": "phone" },
};

beforeAll(() => {
  // the combobox picks a drawer or a popover with useMediaQuery
  window.matchMedia =
    window.matchMedia ||
    ((query: string) =>
      ({
        matches: false,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        dispatchEvent: () => false,
        onchange: null,
      }) as unknown as MediaQueryList);
});

describe("SchemaForm picker widgets", () => {
  it("locks every picker on a readonly form", () => {
    const { container } = render(
      <SchemaForm
        schema={schema}
        uiSchema={uiSchema}
        widgets={widgets}
        formData={{ picks: ["a"], choice: "a", words: ["x"] }}
        readonly
      />
    );
    for (const id of ["root_picks", "root_choice", "root_words", "root_phone"]) {
      const el = container.querySelector<HTMLElement>(`#${id}`);
      expect({ id, found: Boolean(el) }).toEqual({ id, found: true });
      const locked =
        el!.hasAttribute("disabled") ||
        el!.getAttribute("aria-disabled") === "true" ||
        el!.getAttribute("data-disabled") !== null ||
        el!.querySelector("[disabled]") !== null;
      expect({ id, locked }).toEqual({ id, locked: true });
    }
  });

  it("shows a selectable's new value after a re-seed", () => {
    const { rerender } = render(
      <SchemaForm
        schema={schema}
        uiSchema={uiSchema}
        widgets={widgets}
        formData={{ picks: ["a"] }}
      />
    );
    expect(screen.getByText("Alpha")).toBeInTheDocument();

    rerender(
      <SchemaForm
        schema={schema}
        uiSchema={uiSchema}
        widgets={widgets}
        formData={{ picks: ["b"] }}
      />
    );
    expect(screen.getByText("Beta")).toBeInTheDocument();
    expect(screen.queryByText("Alpha")).not.toBeInTheDocument();
  });
});
