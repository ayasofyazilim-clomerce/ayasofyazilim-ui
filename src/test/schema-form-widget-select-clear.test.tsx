import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { RJSFSchema } from "@rjsf/utils";
import { SchemaForm } from "../custom/schema-form";

/**
 * A single SelectWidget could not be cleared once a value was picked, even
 * when the field is optional. It now shows a clear button for an optional,
 * editable field with a value, which reports the field's emptyValue.
 */
const schema: RJSFSchema = {
  type: "object",
  required: ["size"],
  properties: {
    color: { type: "string", title: "Color", enum: ["red", "green"] },
    size: { type: "string", title: "Size", enum: ["s", "m"] },
  },
};

describe("SchemaForm SelectWidget clear", () => {
  it("clears an optional select to its empty value", async () => {
    const onSubmit = jest.fn();
    render(
      <SchemaForm
        schema={schema}
        formData={{ color: "red", size: "s" }}
        onSubmit={onSubmit}
      />
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Clear selection" })
    );
    expect(
      screen.queryByRole("button", { name: "Clear selection" })
    ).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /submit/i }));
    expect(onSubmit.mock.calls[0][0].formData.color).toBeUndefined();
    expect(onSubmit.mock.calls[0][0].formData.size).toBe("s");
  });

  it("reports ui:emptyValue when one is set", async () => {
    const onChange = jest.fn();
    render(
      <SchemaForm
        schema={schema}
        formData={{ color: "red", size: "s" }}
        uiSchema={{ color: { "ui:emptyValue": "" } }}
        onChange={onChange}
      />
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Clear selection" })
    );
    expect(onChange.mock.calls.at(-1)[0].formData.color).toBe("");
  });

  it("takes its label from ui:options.labels.clear", () => {
    render(
      <SchemaForm
        schema={schema}
        formData={{ color: "red" }}
        uiSchema={{ color: { "ui:options": { labels: { clear: "Temizle" } } } }}
      />
    );
    expect(screen.getByRole("button", { name: "Temizle" })).toBeInTheDocument();
  });

  it("offers no clear for a required, empty, disabled or readonly select", () => {
    const { rerender } = render(
      <SchemaForm schema={schema} formData={{ size: "s" }} />
    );
    expect(
      screen.queryByRole("button", { name: "Clear selection" })
    ).not.toBeInTheDocument();

    rerender(
      <SchemaForm schema={schema} formData={{ color: "red" }} disabled />
    );
    expect(
      screen.queryByRole("button", { name: "Clear selection" })
    ).not.toBeInTheDocument();

    rerender(
      <SchemaForm schema={schema} formData={{ color: "red" }} readonly />
    );
    expect(
      screen.queryByRole("button", { name: "Clear selection" })
    ).not.toBeInTheDocument();
  });

  it("keeps the field id on the trigger", () => {
    const { container } = render(
      <SchemaForm schema={schema} formData={{ color: "red" }} />
    );
    expect(container.querySelector("#root_color")?.getAttribute("role")).toBe(
      "combobox"
    );
  });
});
