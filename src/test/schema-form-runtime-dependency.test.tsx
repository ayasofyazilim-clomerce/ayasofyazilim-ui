import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { RJSFSchema } from "@rjsf/utils";
import { SchemaForm, type RuntimeDependencyConfig } from "../custom/schema-form";

/**
 * `runtimeDependencyConfig` makes a nested object optional until enough of its
 * trigger fields are filled. SchemaForm worked out "how many are filled" from
 * the `formData` PROP, so:
 * - an unseeded (create) form never relaxed the schema at all: the nested
 *   fields stayed required and an empty optional address blocked submit;
 * - a seeded form never noticed the user filling the triggers in, so the
 *   required markers never appeared.
 */
const schema: RJSFSchema = {
  type: "object",
  required: ["address"],
  properties: {
    address: {
      type: "object",
      required: ["city", "street"],
      properties: {
        city: { type: "string", title: "City" },
        street: { type: "string", title: "Street" },
      },
    },
  },
};

const config: RuntimeDependencyConfig = {
  address: {
    triggerFields: ["city", "street"],
    requiredFields: ["city", "street"],
    minFilledCount: 1,
  },
};

function label(id: string) {
  return screen.getByTestId(`${id}_label`);
}

describe("SchemaForm runtimeDependencyConfig", () => {
  it("lets an unseeded form submit with the optional object left empty", async () => {
    const onSubmit = jest.fn();
    render(
      <SchemaForm
        schema={schema}
        runtimeDependencyConfig={config}
        onSubmit={onSubmit}
      />
    );

    await userEvent.click(screen.getByRole("button", { name: /submit/i }));

    expect(onSubmit).toHaveBeenCalled();
  });

  it("marks the fields required once the user fills a trigger in", async () => {
    render(
      <SchemaForm
        schema={schema}
        formData={{ address: {} }}
        runtimeDependencyConfig={config}
      />
    );
    expect(label("root_address_street")).not.toHaveTextContent("*");

    await userEvent.type(
      document.querySelector<HTMLInputElement>("#root_address_city")!,
      "Istanbul"
    );

    expect(label("root_address_street")).toHaveTextContent("*");
  });

  it("honours minFilledCount in validation, not only in the schema", async () => {
    // The validator hard-coded "2 filled triggers", so with minFilledCount 3
    // two filled fields already raised errors on the third.
    const onSubmit = jest.fn();
    render(
      <SchemaForm
        schema={{
          type: "object",
          properties: {
            address: {
              type: "object",
              properties: {
                city: { type: "string", title: "City" },
                street: { type: "string", title: "Street" },
                zip: { type: "string", title: "Zip" },
              },
            },
          },
        }}
        formData={{ address: { city: "Istanbul", street: "Main" } }}
        runtimeDependencyConfig={{
          address: {
            triggerFields: ["city", "street", "zip"],
            requiredFields: ["city", "street", "zip"],
            minFilledCount: 3,
          },
        }}
        onSubmit={onSubmit}
      />
    );

    await userEvent.click(screen.getByRole("button", { name: /submit/i }));

    expect(onSubmit).toHaveBeenCalled();
  });
});
