import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { RJSFSchema } from "@rjsf/utils";
import { SchemaForm } from "../custom/schema-form";

/**
 * RJSF's `allowClearTextInputs` option shows a clear button on text inputs;
 * SchemaForm's own BaseInputTemplate never rendered it.
 */
const schema: RJSFSchema = {
  type: "object",
  properties: { name: { type: "string", title: "Name" } },
};

describe("SchemaForm text inputs", () => {
  it("clears the value with the clear button when allowClearTextInputs is on", async () => {
    const onSubmit = jest.fn();
    render(
      <SchemaForm
        schema={schema}
        formData={{ name: "Ada" }}
        uiSchema={{ name: { "ui:options": { allowClearTextInputs: true } } }}
        onSubmit={onSubmit}
      />
    );

    await userEvent.click(screen.getByRole("button", { name: /clear/i }));
    expect(screen.getByLabelText("Name")).toHaveValue("");

    await userEvent.click(screen.getByRole("button", { name: /submit/i }));
    expect(onSubmit.mock.calls[0][0].formData.name).toBeUndefined();
  });

  it("shows no clear button by default", () => {
    render(<SchemaForm schema={schema} formData={{ name: "Ada" }} />);
    expect(screen.queryByRole("button", { name: /clear/i })).toBeNull();
  });
});
