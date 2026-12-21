import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { RJSFSchema } from "@rjsf/utils";
import {
  createSchemaSections,
  createUiSchemaWithResource,
  SchemaForm,
  type SchemaSection,
} from "../custom/schema-form";

/** A flat schema, as an API describes a record. */
const flat: RJSFSchema = {
  type: "object",
  required: ["code", "kind"],
  properties: {
    code: { type: "string" },
    name: { type: "string" },
    kind: { type: "string", enum: ["fixed", "open"] },
    months: { type: "integer" },
    note: { type: "string" },
  },
};

const sections: SchemaSection[] = [
  { key: "general", title: "General", fields: ["code", "name"] },
  { key: "validity", title: "Validity", fields: ["kind", "months"] },
];

const resources = {
  "Form.code": "Code",
  "Form.name": "Name",
  "Form.kind": "Kind",
  "Form.months": "Months",
  "Form.note": "Note",
};

const submit = () =>
  userEvent.click(screen.getByRole("button", { name: /submit/i }));

describe("createSchemaSections", () => {
  it("nests each section's fields and keeps the rest at the top level", () => {
    const { schema } = createSchemaSections({ schema: flat, sections });

    expect(Object.keys(schema.properties)).toEqual([
      "general",
      "validity",
      "note",
    ]);
    expect(schema.properties.validity).toEqual({
      type: "object",
      title: "Validity",
      properties: {
        kind: flat.properties!.kind,
        months: flat.properties!.months,
      },
      required: ["kind"],
    });
  });

  it("keeps each required field required in its section", () => {
    const { schema } = createSchemaSections({ schema: flat, sections });

    expect(schema.required).toBeUndefined();
    expect(schema.properties.general.required).toEqual(["code"]);
    expect(schema.properties.validity.required).toEqual(["kind"]);
  });

  it("round-trips the data, fields outside every section included", () => {
    const { nest, flatten } = createSchemaSections({ schema: flat, sections });
    const data = { code: "A1", name: "One", kind: "fixed", months: 12, note: "n" };

    expect(nest(data)).toEqual({
      general: { code: "A1", name: "One" },
      validity: { kind: "fixed", months: 12 },
      note: "n",
    });
    expect(flatten(nest(data))).toEqual(data);
  });

  it("gives every section an object, so a new record has them all", () => {
    const { nest, flatten } = createSchemaSections({ schema: flat, sections });

    expect(nest(undefined)).toEqual({ general: {}, validity: {} });
    expect(nest({})).toEqual({ general: {}, validity: {} });
    expect(flatten(nest({}))).toEqual({});
  });

  it("adds the sections a record has no value in, and keeps its values", () => {
    const { nest, flatten } = createSchemaSections({ schema: flat, sections });
    const data = { code: "A1", note: "n" };

    expect(nest(data)).toEqual({
      general: { code: "A1" },
      validity: {},
      note: "n",
    });
    expect(flatten(nest(data))).toEqual(data);
  });

  it("leaves out a section none of whose fields the schema has", () => {
    const { nest } = createSchemaSections({
      schema: flat,
      sections: [
        { key: "general", fields: ["code", "name"] },
        { key: "unknown", fields: ["missing"] },
      ],
    });

    expect(nest({})).toEqual({ general: {} });
  });

  it("gives each field its path for fieldDependencies", () => {
    const { path } = createSchemaSections({ schema: flat, sections });

    expect(path("months")).toBe("validity.months");
    expect(path("note")).toBe("note");
  });

  it("returns the schema and uiSchema unchanged with no sections", () => {
    const uiSchema = { code: { "ui:autofocus": true } };
    const result = createSchemaSections({ schema: flat, uiSchema, sections: [] });

    expect(result.schema).toBe(flat);
    expect(result.uiSchema).toBe(uiSchema);
    expect(result.flatten(result.nest({ code: "A1" }))).toEqual({ code: "A1" });
    expect(result.path("code")).toBe("code");
  });

  it("moves the uiSchema's field entries and rebuilds ui:order", () => {
    const { uiSchema } = createSchemaSections({
      schema: flat,
      sections,
      uiSchema: {
        "ui:order": ["code", "name", "kind", "months", "*"],
        "ui:submitButtonOptions": { submitText: "Save" },
        code: { "ui:autofocus": true },
        note: { "ui:widget": "textarea" },
      },
    });

    expect(uiSchema).toEqual({
      "ui:order": ["general", "validity", "*"],
      "ui:submitButtonOptions": { submitText: "Save" },
      note: { "ui:widget": "textarea" },
      general: { code: { "ui:autofocus": true }, "ui:order": ["code", "name"] },
      validity: { "ui:order": ["kind", "months"] },
    });
  });

  it("skips unknown fields and keeps a field listed twice in its first section", () => {
    const { schema } = createSchemaSections({
      schema: flat,
      sections: [
        { key: "a", fields: ["code", "missing"] },
        { key: "b", fields: ["code", "name"] },
      ],
    });

    expect(Object.keys(schema.properties.a.properties)).toEqual(["code"]);
    expect(Object.keys(schema.properties.b.properties)).toEqual(["name"]);
  });

  it("refuses a section key that is a field's name", () => {
    expect(() =>
      createSchemaSections({
        schema: flat,
        sections: [{ key: "note", fields: ["code"] }],
      })
    ).toThrow(/"note"/);
  });
});

describe("SchemaForm with sections", () => {
  function SectionedForm({
    formData,
    onSubmit,
  }: {
    formData: Record<string, unknown>;
    onSubmit?: (data: Record<string, unknown>) => void;
  }) {
    const sectioned = createSchemaSections({
      schema: flat,
      uiSchema: createUiSchemaWithResource({ schema: flat, resources }),
      sections,
    });
    const { path } = sectioned;
    return (
      <SchemaForm
        fieldDependencies={{
          [path("kind")]: {
            HIDES: [
              { when: (value) => value !== "fixed", targets: [path("months")] },
            ],
            REQUIRES: [
              { when: (value) => value === "fixed", targets: [path("months")] },
            ],
          },
        }}
        formData={sectioned.nest(formData)}
        onSubmit={({ formData: values }) => onSubmit?.(sectioned.flatten(values))}
        schema={sectioned.schema}
        uiSchema={sectioned.uiSchema}
      />
    );
  }

  it("shows the section headings and the labels made for the flat schema", () => {
    render(<SectionedForm formData={{ kind: "fixed" }} />);

    expect(screen.getByText("General")).toBeInTheDocument();
    expect(screen.getByText("Validity")).toBeInTheDocument();
    expect(screen.getByLabelText(/^code/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^months/i)).toBeInTheDocument();
  });

  it("hides a section's field from another field of that section", () => {
    render(<SectionedForm formData={{ kind: "open" }} />);

    expect(screen.queryByLabelText(/^months/i)).not.toBeInTheDocument();
  });

  it("requires it for the other value, and submits flat data", async () => {
    const onSubmit = jest.fn();
    const { unmount } = render(
      <SectionedForm formData={{ code: "A1", kind: "fixed" }} onSubmit={onSubmit} />
    );

    await submit();
    expect(
      await screen.findByText(/must have required property 'Months'/i)
    ).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    unmount();

    render(
      <SectionedForm
        formData={{ code: "A1", kind: "open", months: 3, note: "n" }}
        onSubmit={onSubmit}
      />
    );
    await submit();
    expect(onSubmit).toHaveBeenCalledWith({ code: "A1", kind: "open", note: "n" });
  });

  it("checks the required fields of a new record that has no values", async () => {
    const onSubmit = jest.fn();
    render(<SectionedForm formData={{}} onSubmit={onSubmit} />);

    await submit();

    // One required field in each section, none with a default.
    expect(
      await screen.findByText(/must have required property 'Code'/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/must have required property 'Kind'/i)
    ).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("checks a section's required fields when the record has no value in it", async () => {
    const onSubmit = jest.fn();
    render(<SectionedForm formData={{ code: "A1" }} onSubmit={onSubmit} />);

    await submit();

    expect(
      await screen.findByText(/must have required property 'Kind'/i)
    ).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
