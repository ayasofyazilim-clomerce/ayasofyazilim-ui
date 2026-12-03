import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { RJSFSchema } from "@rjsf/utils";
import { SchemaForm } from "../custom/schema-form";

/**
 * The switch and checkbox widgets against RJSF's widget contract:
 * - `readonly` was ignored, so a read-only form could still be toggled;
 * - `ui:label: false` did not hide the label (they read a non-standard
 *   `uiSchema.displayLabel`);
 * - the schema description was never shown: FieldTemplate leaves booleans to
 *   the widget, and the widget dropped it.
 */
const schema: RJSFSchema = {
  type: "object",
  properties: {
    active: {
      type: "boolean",
      title: "Active",
      description: "Visible to customers",
    },
  },
};

describe.each(["switch", "checkbox"])("SchemaForm %s widget", (widget) => {
  const uiSchema = { active: { "ui:widget": widget } };

  it("cannot be toggled on a readonly form", async () => {
    const onChange = jest.fn();
    render(
      <SchemaForm
        schema={schema}
        uiSchema={uiSchema}
        formData={{ active: false }}
        onChange={onChange}
        readonly
      />
    );

    await userEvent.click(document.querySelector<HTMLElement>("#root_active")!);

    expect(onChange).not.toHaveBeenCalled();
  });

  it("hides its label with ui:label false", () => {
    render(
      <SchemaForm
        schema={schema}
        uiSchema={{ active: { ...uiSchema.active, "ui:label": false } }}
      />
    );
    expect(screen.queryByText("Active")).not.toBeInTheDocument();
  });

  it("shows the schema description", () => {
    render(<SchemaForm schema={schema} uiSchema={uiSchema} />);
    expect(screen.getByText("Visible to customers")).toBeInTheDocument();
  });
});
