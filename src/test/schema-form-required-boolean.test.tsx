import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { RJSFSchema } from "@rjsf/utils";
import { SchemaForm } from "../custom/schema-form";

/**
 * From RJSF 6.9 a required boolean with no `default` starts as `false`, so a
 * required "I agree" switch submits `false` instead of failing. SchemaForm keeps
 * the old behaviour (left unset, so `required` still means "must be answered")
 * unless the caller opts into RJSF's.
 */
const schema: RJSFSchema = {
  type: "object",
  required: ["agree"],
  properties: { agree: { type: "boolean", title: "I agree" } },
};

describe("SchemaForm required booleans", () => {
  it("leaves a required boolean unset, so submitting untouched fails", async () => {
    const onSubmit = jest.fn();
    const onError = jest.fn();
    render(<SchemaForm schema={schema} onSubmit={onSubmit} onError={onError} />);

    await userEvent.click(screen.getByRole("button", { name: /submit/i }));

    expect(onSubmit).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalled();
  });

  it("follows RJSF when the caller asks for populateFalse", async () => {
    const onSubmit = jest.fn();
    render(
      <SchemaForm
        schema={schema}
        onSubmit={onSubmit}
        experimental_defaultFormStateBehavior={{
          requiredBooleanDefault: "populateFalse",
        }}
      />
    );

    await userEvent.click(screen.getByRole("button", { name: /submit/i }));

    expect(onSubmit).toHaveBeenCalled();
    expect(onSubmit.mock.calls[0][0].formData).toEqual({ agree: false });
  });
});
