import { render } from "@testing-library/react";
import type { RJSFSchema, WidgetProps } from "@rjsf/utils";
import { SchemaForm } from "../custom/schema-form";

/**
 * SchemaForm merged each form's `widgets` and `templates` INTO its module-level
 * defaults, so whatever one form registered stayed registered for every form
 * rendered after it in the same session - including the table-mode array
 * templates of a form that set `useTableForArrayFields`.
 */
const textSchema: RJSFSchema = {
  type: "object",
  properties: { name: { type: "string", title: "Name" } },
};

const arraySchema: RJSFSchema = {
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

function ProbeWidget(props: WidgetProps) {
  return <span data-testid="probe-widget">{props.id}</span>;
}

describe("SchemaForm registries stay per form", () => {
  it("does not leak one form's widgets into the next form", () => {
    const first = render(
      <SchemaForm schema={textSchema} widgets={{ TextWidget: ProbeWidget }} />
    );
    expect(first.queryByTestId("probe-widget")).not.toBeNull();
    first.unmount();

    const second = render(<SchemaForm schema={textSchema} />);
    expect(second.queryByTestId("probe-widget")).toBeNull();
    expect(second.container.querySelector("input#root_name")).not.toBeNull();
  });

  it("does not leak the table-mode array templates into the next form", () => {
    const first = render(
      <SchemaForm
        schema={arraySchema}
        formData={{ rows: [{ label: "a" }] }}
        useTableForArrayFields
      />
    );
    expect(first.container.querySelector("table")).not.toBeNull();
    first.unmount();

    const second = render(
      <SchemaForm schema={arraySchema} formData={{ rows: [{ label: "a" }] }} />
    );
    expect(second.container.querySelector("table")).toBeNull();
  });

  it("lets a caller's template win over the table-mode ones", () => {
    function OwnArrayTemplate() {
      return <div data-testid="own-array-template" />;
    }
    const { queryByTestId, container } = render(
      <SchemaForm
        schema={arraySchema}
        formData={{ rows: [{ label: "a" }] }}
        templates={{ ArrayFieldTemplate: OwnArrayTemplate }}
        useTableForArrayFields
      />
    );
    expect(queryByTestId("own-array-template")).not.toBeNull();
    expect(container.querySelector("table")).toBeNull();
  });
});
