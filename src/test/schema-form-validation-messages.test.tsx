import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { RJSFSchema } from "@rjsf/utils";
import { SchemaForm, type DependencyConfig } from "../custom/schema-form";

/**
 * A `fieldDependencies` rule becomes one JSON Schema `oneOf` branch per value
 * of the controlling field. The validator checks every branch, so a REQUIRES
 * rule that is not met reported three errors, two of them about branches the
 * value never chose:
 *
 * - "must be equal to one of the allowed values" under the controlling field
 *   (a branch for another value);
 * - "must match exactly one schema in oneOf" on the form;
 * - "must have required property 'Months'" under the required field, the only
 *   one the user can act on.
 *
 * And every message was the validator's English, with no way to translate it.
 */
const schema: RJSFSchema = {
  type: "object",
  required: ["kind"],
  properties: {
    kind: { type: "string", enum: ["fixed", "open"], title: "Kind" },
    months: { type: "integer", minimum: 1, title: "Months" },
  },
};

const dependencies: DependencyConfig = {
  kind: {
    REQUIRES: [{ when: (value) => value === "fixed", targets: ["months"] }],
  },
};

const submit = () =>
  userEvent.click(screen.getByRole("button", { name: /submit/i }));

describe("SchemaForm validation messages", () => {
  it("reports only the rule the value chose, not the other branches", async () => {
    const onSubmit = jest.fn();
    render(
      <SchemaForm
        schema={schema}
        fieldDependencies={dependencies}
        formData={{ kind: "fixed" }}
        onSubmit={onSubmit}
      />
    );

    await submit();

    expect(
      await screen.findByText(/must have required property 'Months'/i)
    ).toBeInTheDocument();
    expect(screen.queryByText(/exactly one schema/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/allowed values/i)).not.toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("submits when the value chose a branch whose rule is met", async () => {
    const onSubmit = jest.fn();
    render(
      <SchemaForm
        schema={schema}
        fieldDependencies={dependencies}
        formData={{ kind: "open" }}
        onSubmit={onSubmit}
      />
    );

    await submit();

    expect(onSubmit).toHaveBeenCalled();
  });

  it("keeps a field's own errors next to a dependency", async () => {
    const onSubmit = jest.fn();
    render(
      <SchemaForm
        schema={schema}
        fieldDependencies={dependencies}
        formData={{ kind: "fixed", months: 0 }}
        onSubmit={onSubmit}
      />
    );

    await submit();

    expect(await screen.findByText(/must be >= 1/i)).toBeInTheDocument();
    expect(screen.queryByText(/exactly one schema/i)).not.toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("reads the value the validator checked, including a schema default", async () => {
    const onSubmit = jest.fn();
    render(
      <SchemaForm
        schema={{
          ...schema,
          properties: {
            ...schema.properties,
            kind: { ...(schema.properties?.kind as object), default: "fixed" },
          },
        }}
        fieldDependencies={dependencies}
        onSubmit={onSubmit}
      />
    );

    await submit();

    expect(
      await screen.findByText(/must have required property 'Months'/i)
    ).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("never lets a rule that is not met submit, when two values share it", async () => {
    // Both values' branches require Months with the same message, and the
    // validator keeps only the first copy: the branch of the value not chosen.
    const onSubmit = jest.fn();
    render(
      <SchemaForm
        schema={{
          ...schema,
          properties: {
            ...schema.properties,
            kind: { type: "string", enum: ["fixed", "open", "rolling"] },
          },
        }}
        fieldDependencies={{
          kind: {
            REQUIRES: [
              {
                when: (value) => value === "fixed" || value === "rolling",
                targets: ["months"],
              },
            ],
          },
        }}
        formData={{ kind: "rolling" }}
        onSubmit={onSubmit}
      />
    );

    await submit();

    expect(
      await screen.findByText(/must have required property 'Months'/i)
    ).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("keeps the oneOf error when a branch's condition is not an enum or const", async () => {
    const onSubmit = jest.fn();
    render(
      <SchemaForm
        schema={{
          type: "object",
          properties: {
            kind: { type: "string", title: "Kind" },
            months: { type: "integer", title: "Months" },
          },
          dependencies: {
            kind: {
              oneOf: [
                {
                  properties: { kind: { pattern: "^fixed" } },
                  required: ["months"],
                },
                { properties: { kind: { pattern: "^open" } } },
              ],
            },
          },
        }}
        formData={{ kind: "fixed-term" }}
        onSubmit={onSubmit}
      />
    );

    await submit();

    expect(
      await screen.findByText(/must have required property 'Months'/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/exactly one schema/i)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("keeps the oneOf error when the value matches more than one branch", async () => {
    const onSubmit = jest.fn();
    render(
      <SchemaForm
        schema={{
          type: "object",
          properties: {
            kind: { type: "string", enum: ["fixed", "open"], title: "Kind" },
          },
          dependencies: {
            kind: {
              oneOf: [
                { properties: { kind: { enum: ["fixed"] } } },
                { properties: { kind: { enum: ["fixed", "open"] } } },
              ],
            },
          },
        }}
        formData={{ kind: "fixed" }}
        onSubmit={onSubmit}
      />
    );

    await submit();

    expect(await screen.findByText(/exactly one schema/i)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("drops the other branches' errors for a rule inside a section", async () => {
    const onSubmit = jest.fn();
    render(
      <SchemaForm
        schema={{
          type: "object",
          properties: {
            validity: {
              type: "object",
              title: "Validity",
              properties: {
                kind: {
                  type: "string",
                  enum: ["fixed", "open"],
                  title: "Kind",
                },
                months: { type: "integer", title: "Months" },
              },
            },
          },
        }}
        fieldDependencies={{
          "validity.kind": {
            REQUIRES: [
              {
                when: (value) => value === "fixed",
                targets: ["validity.months"],
              },
            ],
          },
        }}
        formData={{ validity: { kind: "fixed" } }}
        onSubmit={onSubmit}
      />
    );

    await submit();

    expect(
      await screen.findByText(/must have required property 'Months'/i)
    ).toBeInTheDocument();
    expect(screen.queryByText(/exactly one schema/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/allowed values/i)).not.toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("shows the texts passed in errorMessages, by keyword", async () => {
    render(
      <SchemaForm
        schema={schema}
        fieldDependencies={dependencies}
        formData={{ kind: "fixed" }}
        errorMessages={{ required: "Bu alan zorunlu" }}
      />
    );

    await submit();

    expect(await screen.findByText("Bu alan zorunlu")).toBeInTheDocument();
    expect(
      screen.queryByText(/must have required property/i)
    ).not.toBeInTheDocument();
  });

  it("fills {placeholders} from the error's params", async () => {
    render(
      <SchemaForm
        schema={schema}
        formData={{ kind: "open", months: 0 }}
        errorMessages={{ minimum: "En az {limit} olmalı" }}
      />
    );

    await submit();

    expect(await screen.findByText("En az 1 olmalı")).toBeInTheDocument();
  });

  it("calls a function message with the error", async () => {
    render(
      <SchemaForm
        schema={schema}
        formData={{ kind: "open", months: 0 }}
        errorMessages={{
          minimum: (error) => `${error.title ?? "Value"}: at least ${error.params.limit}`,
        }}
      />
    );

    await submit();

    expect(
      await screen.findByText("Months: at least 1")
    ).toBeInTheDocument();
  });

  it("keeps the validator's text for keywords it is not given", async () => {
    render(
      <SchemaForm
        schema={schema}
        formData={{ kind: "open", months: 0 }}
        errorMessages={{ required: "Bu alan zorunlu" }}
      />
    );

    await submit();

    expect(await screen.findByText(/must be >= 1/i)).toBeInTheDocument();
  });

  it("gives the caller's transformErrors the translated errors", async () => {
    const transformErrors = jest.fn((errors) => errors);
    render(
      <SchemaForm
        schema={schema}
        fieldDependencies={dependencies}
        formData={{ kind: "fixed" }}
        errorMessages={{ required: "Bu alan zorunlu" }}
        transformErrors={transformErrors}
      />
    );

    await submit();

    await screen.findByText("Bu alan zorunlu");
    const seen = transformErrors.mock.calls.at(-1)?.[0] ?? [];
    expect(seen.map((error: { message?: string }) => error.message)).toEqual([
      "Bu alan zorunlu",
    ]);
  });
});
