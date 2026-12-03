import { render, screen } from "@testing-library/react";
import type { RJSFSchema } from "@rjsf/utils";
import { SchemaForm } from "../custom/schema-form";

/**
 * SchemaForm's SelectWidget against RJSF's widget contract:
 * - a multi-select never seeded Selectable, so saved values opened as nothing
 *   selected;
 * - `ui:placeholder` was ignored (the emptyValue was shown instead);
 * - the readonly variant rendered an input with no id, so the label pointed at
 *   nothing;
 * - the trigger had no aria-describedby.
 */
const schema: RJSFSchema = {
  type: "object",
  properties: {
    color: {
      type: "string",
      title: "Color",
      enum: ["red", "green"],
    },
    tags: {
      type: "array",
      title: "Tags",
      uniqueItems: true,
      items: { type: "string", enum: ["alpha", "beta", "gamma"] },
    },
  },
};

describe("SchemaForm SelectWidget", () => {
  it("shows a multi-select's saved values as selected", () => {
    render(
      <SchemaForm
        schema={schema}
        formData={{ tags: ["beta"] }}
        uiSchema={{ tags: { "ui:widget": "select" } }}
      />
    );
    expect(screen.getByText("beta")).toBeInTheDocument();
    expect(screen.queryByText("alpha")).not.toBeInTheDocument();
  });

  it("shows ui:placeholder on an empty single select", () => {
    render(
      <SchemaForm
        schema={schema}
        uiSchema={{ color: { "ui:placeholder": "Pick a colour" } }}
      />
    );
    expect(screen.getByText("Pick a colour")).toBeInTheDocument();
  });

  it("gives the readonly variant the field id", () => {
    const { container } = render(
      <SchemaForm schema={schema} formData={{ color: "red" }} readonly />
    );
    const input = container.querySelector<HTMLInputElement>("#root_color");
    expect(input).not.toBeNull();
    expect(input!.value).toBe("red");
  });

  it("describes the trigger for assistive technology", () => {
    const { container } = render(<SchemaForm schema={schema} />);
    expect(
      container.querySelector("#root_color")?.getAttribute("aria-describedby")
    ).toContain("root_color__error");
  });
});
