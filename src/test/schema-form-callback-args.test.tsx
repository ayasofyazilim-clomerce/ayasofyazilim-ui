import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { RJSFSchema, RJSFValidationError, UiSchema } from "@rjsf/utils";
import { SchemaForm } from "../custom/schema-form";

/**
 * RJSF calls `transformErrors(errors, uiSchema)` and
 * `customValidate(formData, errors, uiSchema, errorSchema)`. SchemaForm wraps
 * both and used to hand the caller `{}` for the uiSchema and drop the last two
 * `customValidate` arguments.
 */
const schema: RJSFSchema = {
  type: "object",
  required: ["name"],
  properties: { name: { type: "string", title: "Name" } },
};

const uiSchema: UiSchema = {
  name: { "ui:placeholder": "Your name" },
};

describe("SchemaForm forwards RJSF callback arguments", () => {
  it("gives transformErrors the form's uiSchema", async () => {
    const transformErrors = jest.fn<
      RJSFValidationError[],
      [RJSFValidationError[], UiSchema?]
    >((errors) => errors);
    render(
      <SchemaForm
        schema={schema}
        uiSchema={uiSchema}
        transformErrors={transformErrors}
      />
    );

    await userEvent.click(screen.getByRole("button", { name: /submit/i }));

    expect(transformErrors).toHaveBeenCalled();
    const [, receivedUiSchema] = transformErrors.mock.calls.at(-1)!;
    expect(receivedUiSchema).toEqual(uiSchema);
  });

  it("gives customValidate the uiSchema and the errorSchema", async () => {
    const customValidate = jest.fn((_formData, errors) => errors);
    render(
      <SchemaForm
        schema={schema}
        uiSchema={uiSchema}
        customValidate={customValidate}
      />
    );

    await userEvent.click(screen.getByRole("button", { name: /submit/i }));

    expect(customValidate).toHaveBeenCalled();
    const call = customValidate.mock.calls.at(-1)! as unknown[];
    expect(call[2]).toEqual(uiSchema);
    // The required error on `name` is already in the errorSchema RJSF passes.
    expect(call[3]).toMatchObject({
      name: { __errors: [expect.any(String)] },
    });
  });
});
