import { render, screen } from "@testing-library/react";
import type { RJSFSchema } from "@rjsf/utils";
import { SchemaForm } from "../custom/schema-form";

/**
 * SchemaForm's ObjectFieldTemplate rendered only an object's properties: a
 * nested object's title and description were dropped, and so was the
 * optional-data control. RJSF renders them; so does SchemaForm now.
 */
const schema: RJSFSchema = {
  type: "object",
  properties: {
    address: {
      type: "object",
      title: "Address",
      description: "Where we send the invoice",
      properties: { city: { type: "string", title: "City" } },
    },
  },
};

describe("SchemaForm object template", () => {
  it("renders a nested object's title and description", () => {
    const { container } = render(<SchemaForm schema={schema} />);
    expect(container.querySelector("#root_address__title")).toHaveTextContent(
      "Address"
    );
    expect(
      container.querySelector("#root_address__description")
    ).toHaveTextContent("Where we send the invoice");
  });

  it("takes the title from ui:title", () => {
    const { container } = render(
      <SchemaForm
        schema={schema}
        uiSchema={{ address: { "ui:title": "Billing address" } }}
      />
    );
    expect(container.querySelector("#root_address__title")).toHaveTextContent(
      "Billing address"
    );
  });

  it("hides the title with ui:label false", () => {
    const { container } = render(
      <SchemaForm
        schema={schema}
        uiSchema={{ address: { "ui:label": false } }}
      />
    );
    expect(container.querySelector("#root_address__title")).toBeNull();
  });

  it("keeps the properties as direct children for ui:classNames grids", () => {
    const { container } = render(
      <SchemaForm
        schema={schema}
        uiSchema={{ address: { "ui:classNames": "grid grid-cols-2" } }}
      />
    );
    const grid = container.querySelector(".grid.grid-cols-2")!;
    const city = container.querySelector("#root_address_city")!;
    // the City field's own wrapper is a grid item
    expect(
      Array.from(grid.children).some((child) => child.contains(city))
    ).toBe(true);
    expect(grid.firstElementChild).toHaveClass("col-span-full");
  });

  it("shows the optional-data control for an optional object", () => {
    render(
      <SchemaForm
        schema={schema}
        uiSchema={{
          "ui:globalOptions": { enableOptionalDataFieldForType: ["object"] },
        }}
      />
    );
    expect(
      screen.getByRole("button", { name: /add|address/i })
    ).toBeInTheDocument();
  });
});
