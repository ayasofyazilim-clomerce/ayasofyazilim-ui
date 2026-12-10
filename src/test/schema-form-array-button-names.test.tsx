import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  englishStringTranslator,
  type RJSFSchema,
  TranslatableString,
} from "@rjsf/utils";
import { CustomStringArrayWidget, SchemaForm } from "../custom/schema-form";

/**
 * The table-mode array's add, remove, row menu, copy and move buttons were
 * icon-only with no name, and CustomStringArrayWidget's add and remove
 * buttons were unnamed unless the app passed a label. Its duplicate / invalid
 * errors showed only in a tooltip, not tied to the input.
 */
const tableSchema: RJSFSchema = {
  type: "object",
  properties: {
    rows: {
      type: "array",
      items: {
        type: "object",
        properties: { label: { type: "string", title: "Label" } },
      },
    },
  },
};
const twoRows = { rows: [{ label: "a" }, { label: "b" }] };

describe("SchemaForm table-mode array buttons", () => {
  it("names the add and remove buttons with RJSF's English by default", () => {
    render(
      <SchemaForm
        schema={tableSchema}
        uiSchema={{ rows: { "ui:options": { orderable: false } } }}
        formData={twoRows}
        useTableForArrayFields
      />
    );
    expect(
      screen.getByRole("button", { name: "Add Item" })
    ).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Remove" })).toHaveLength(2);
  });

  it("names the row menu and every button in it", async () => {
    const user = userEvent.setup();
    render(
      <SchemaForm
        schema={tableSchema}
        uiSchema={{ rows: { "ui:options": { copyable: true } } }}
        formData={twoRows}
        useTableForArrayFields
      />
    );
    const menus = screen.getAllByRole("button", { name: "Row actions" });
    expect(menus).toHaveLength(2);
    await user.click(menus[0]!);
    for (const name of ["Copy", "Remove", "Move down"]) {
      expect(await screen.findByRole("button", { name })).toBeInTheDocument();
    }
  });

  it("takes the names from ui:options.labels, then translateString", async () => {
    const user = userEvent.setup();
    const translateString = (key: TranslatableString, params?: string[]) =>
      key === TranslatableString.AddItemButton
        ? "Satır ekle"
        : englishStringTranslator(key, params);
    render(
      <SchemaForm
        schema={tableSchema}
        uiSchema={{
          rows: {
            "ui:options": {
              labels: { actions: "İşlemler", moveUp: "Yukarı", remove: "Sil" },
            },
          },
        }}
        formData={twoRows}
        translateString={translateString}
        useTableForArrayFields
      />
    );
    expect(
      screen.getByRole("button", { name: "Satır ekle" })
    ).toBeInTheDocument();
    const menus = screen.getAllByRole("button", { name: "İşlemler" });
    await user.click(menus[1]!);
    expect(await screen.findByRole("button", { name: "Yukarı" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Sil" })).toBeInTheDocument();
  });
});

describe("CustomStringArrayWidget", () => {
  const schema: RJSFSchema = {
    type: "object",
    properties: {
      words: { type: "array", title: "Words", items: { type: "string" } },
    },
  };
  const uiSchema = { words: { "ui:widget": "Words" } };

  it("names its add and remove buttons in English by default", () => {
    render(
      <SchemaForm
        schema={schema}
        uiSchema={uiSchema}
        widgets={{ Words: CustomStringArrayWidget() }}
        formData={{ words: ["x"] }}
      />
    );
    expect(
      screen.getByRole("button", { name: "Add Item" })
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove" })).toBeInTheDocument();
  });

  it("keeps the labels the app passes", () => {
    render(
      <SchemaForm
        schema={schema}
        uiSchema={uiSchema}
        widgets={{
          Words: CustomStringArrayWidget({
            addButtonLabel: "Ekle",
            removeButtonLabel: "Kaldır",
          }),
        }}
        formData={{ words: ["x"] }}
      />
    );
    expect(screen.getByRole("button", { name: "Ekle" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Kaldır" })).toBeInTheDocument();
  });

  it("ties a duplicate error to the input and announces it", () => {
    render(
      <SchemaForm
        schema={schema}
        uiSchema={uiSchema}
        widgets={{
          Words: CustomStringArrayWidget({
            errorMessages: { duplicate: "Already in the list" },
          }),
        }}
        formData={{ words: ["x"] }}
      />
    );
    const input = screen.getByRole("textbox", { name: "Words" });
    expect(input).not.toHaveAttribute("aria-invalid");
    fireEvent.change(input, { target: { value: "x" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription("Already in the list");
    expect(input).toHaveAccessibleErrorMessage("Already in the list");
    expect(screen.getByRole("alert")).toHaveTextContent("Already in the list");
  });
});
