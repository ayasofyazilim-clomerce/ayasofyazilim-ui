import { fireEvent, render, screen } from "@testing-library/react";
import type { ErrorSchema, RJSFSchema } from "@rjsf/utils";
import { ErrorComponent } from "../custom/error-component";
import { SchemaForm } from "../custom/schema-form";

/**
 * Pins the exact markup of a `SchemaForm` without `serverErrors` and an
 * `ErrorComponent` without `reference`. The snapshots were captured on `main`
 * at 0.18.0, before either prop existed: a diff here means a form or an error
 * view that does not use them renders differently, so the change has to go,
 * not the snapshot. Two changes were made on purpose: an input with an error
 * has `aria-invalid`, and the classes that keep its colours; and the form has
 * `method="post"`.
 *
 * React's and Radix's generated ids depend on test order; they become
 * `_r_ID_`. A newline between adjacent tags points a diff at one element.
 */
jest.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: jest.fn(), replace: jest.fn() }),
}));
jest.mock("next/link", () => ({
  __esModule: true,
  default: ({ children, ...props }: React.ComponentProps<"a">) => (
    <a {...props}>{children}</a>
  ),
}));

const markup = (element: Element) =>
  element.innerHTML
    .replace(/_r_[0-9a-z]+_/g, "_r_ID_")
    .replace(/></g, ">\n<");

const schema: RJSFSchema = {
  type: "object",
  title: "Order",
  required: ["code"],
  properties: {
    code: { type: "string", title: "Code", description: "Short and unique" },
    active: { type: "boolean", title: "Active" },
    address: {
      type: "object",
      title: "Address",
      required: ["city"],
      properties: { city: { type: "string", title: "City" } },
    },
    contact: {
      title: "Contact",
      oneOf: [
        {
          title: "Mail",
          type: "object",
          properties: { mail: { type: "string", title: "Mail" } },
        },
        {
          title: "Phone",
          type: "object",
          properties: { phone: { type: "string", title: "Phone" } },
        },
      ],
    },
    lines: {
      type: "array",
      title: "Lines",
      items: {
        type: "object",
        required: ["name"],
        properties: { name: { type: "string", title: "Name" } },
      },
    },
  },
};

describe("markup without the new props", () => {
  it.each([false, true])(
    "SchemaForm, before and after a rejected submit (table arrays: %s)",
    (useTableForArrayFields) => {
      const { container } = render(
        <SchemaForm
          schema={schema}
          formData={{ address: {}, lines: [{ name: "a" }, {}] }}
          useTableForArrayFields={useTableForArrayFields}
          onError={() => {}}
        />
      );
      expect(markup(container)).toMatchSnapshot("fresh");
      fireEvent.click(screen.getByRole("button", { name: "Submit" }));
      expect(markup(container)).toMatchSnapshot("rejected");
    }
  );

  it("SchemaForm with the caller's own extraErrors", () => {
    const { container } = render(
      <SchemaForm
        schema={schema}
        formData={{ code: "a" }}
        extraErrors={{ code: { __errors: ["Taken"] } } as unknown as ErrorSchema}
      />
    );
    expect(markup(container)).toMatchSnapshot();
  });

  it("ErrorComponent", () => {
    const { container } = render(
      <ErrorComponent
        message="The list could not be loaded."
        missingPolicies={["Orders.Read"]}
        signOutHref="/logout"
      />
    );
    expect(markup(container)).toMatchSnapshot();
  });
});
