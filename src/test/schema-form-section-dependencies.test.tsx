import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { RJSFSchema } from "@rjsf/utils";
import {
  applyFieldDependencies,
  SchemaForm,
  type DependencyConfig,
} from "../custom/schema-form";

/**
 * A long form is split into sections with nested objects: each object is a
 * titled group of fields. `fieldDependencies` keys are dotted paths, but a
 * rule on a field inside a section did nothing right:
 *
 * - a HIDES target was looked up among the form's top-level fields, so the
 *   section's field never hid (and a top-level field of the same name hid
 *   instead);
 * - the per-value branches were keyed by the target's full path inside the
 *   section, so RJSF never showed or required the field from them.
 */
const schema: RJSFSchema = {
  type: "object",
  properties: {
    general: {
      type: "object",
      title: "General",
      properties: { name: { type: "string", title: "Name" } },
    },
    validity: {
      type: "object",
      title: "Validity",
      properties: {
        kind: { type: "string", enum: ["fixed", "open"], title: "Kind" },
        months: { type: "integer", title: "Months" },
        note: { type: "string", title: "Note" },
      },
    },
  },
};

const dependencies: DependencyConfig = {
  "validity.kind": {
    HIDES: [
      { when: (value) => value !== "fixed", targets: ["validity.months"] },
    ],
    REQUIRES: [
      { when: (value) => value === "fixed", targets: ["validity.months"] },
    ],
  },
};

const submit = () =>
  userEvent.click(screen.getByRole("button", { name: /submit/i }));

describe("SchemaForm fieldDependencies inside a section", () => {
  it("hides the section's field when the rule says so", () => {
    render(
      <SchemaForm
        schema={schema}
        fieldDependencies={dependencies}
        formData={{ validity: { kind: "open" } }}
      />
    );

    expect(screen.queryByLabelText(/months/i)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/note/i)).toBeInTheDocument();
  });

  it("shows and requires it for the other value", async () => {
    const onSubmit = jest.fn();
    render(
      <SchemaForm
        schema={schema}
        fieldDependencies={dependencies}
        formData={{ validity: { kind: "fixed" } }}
        onSubmit={onSubmit}
      />
    );

    expect(screen.getByLabelText(/months/i)).toBeInTheDocument();
    await submit();

    expect(
      await screen.findByText(/must have required property 'Months'/i)
    ).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("submits the section without the field it hides", async () => {
    const onSubmit = jest.fn();
    render(
      <SchemaForm
        schema={schema}
        fieldDependencies={dependencies}
        formData={{ validity: { kind: "open", months: 12, note: "kept" } }}
        onSubmit={({ formData }) => onSubmit(formData)}
      />
    );

    await submit();

    expect(onSubmit).toHaveBeenCalledWith({
      validity: { kind: "open", note: "kept" },
    });
  });

  it("leaves a top-level field of the same name alone", () => {
    render(
      <SchemaForm
        schema={{
          ...schema,
          properties: {
            ...schema.properties,
            months: { type: "integer", title: "Total months" },
          },
        }}
        fieldDependencies={dependencies}
        formData={{ validity: { kind: "open" } }}
      />
    );

    expect(screen.getByLabelText(/total months/i)).toBeInTheDocument();
  });

  it("ignores a target in another section, with one warning", () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    render(
      <SchemaForm
        schema={schema}
        fieldDependencies={{
          "validity.kind": {
            HIDES: [
              { when: (value) => value !== "fixed", targets: ["general.name"] },
            ],
          },
        }}
        formData={{ validity: { kind: "open" } }}
      />
    );

    expect(screen.getByLabelText(/name/i)).toBeInTheDocument();
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('"general.name"')
    );
    warn.mockRestore();
  });

  it("warns once per target, not once per value or render", () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    const rules: DependencyConfig = {
      "validity.kind": {
        HIDES: [
          { when: (value) => value !== "fixed", targets: ["general.title"] },
        ],
        REQUIRES: [
          { when: (value) => value === "fixed", targets: ["general.title"] },
        ],
      },
    };
    applyFieldDependencies(schema, rules);
    applyFieldDependencies(schema, rules);

    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it("still works on top-level fields", async () => {
    const flat: RJSFSchema = {
      type: "object",
      properties: {
        kind: { type: "string", enum: ["fixed", "open"], title: "Kind" },
        months: { type: "integer", title: "Months" },
      },
    };
    render(
      <SchemaForm
        schema={flat}
        fieldDependencies={{
          kind: {
            HIDES: [{ when: (value) => value !== "fixed", targets: ["months"] }],
          },
        }}
        formData={{ kind: "open" }}
      />
    );

    expect(screen.queryByLabelText(/months/i)).not.toBeInTheDocument();
  });
});
