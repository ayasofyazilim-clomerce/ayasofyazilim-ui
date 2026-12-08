import { render } from "@testing-library/react";
import type { RJSFSchema } from "@rjsf/utils";
import {
  bulkCreateUiSchema,
  createUiSchemaWithResource,
  type UiSchema,
} from "@ayasofyazilim-clomerce/schema-form-core";
import { SchemaForm } from "../custom/schema-form";

/**
 * The ui schema helpers clean their result with filterUndefinedAndEmpty, which
 * rebuilt every array as an object: `["A", "B", "C"]` came out as
 * `{ "0": "A", "1": "B", "2": "C" }`. RJSF reads a non-array `ui:enumNames` as
 * keyed by value, so an integer enum 1..n showed the label of value + 1 for
 * each option: the user picked one label and another value was saved.
 */
const schema: RJSFSchema = {
  type: "object",
  properties: {
    kind: { type: "integer", enum: [1, 2, 3, 4, 5, 6, 7] },
    isActive: { type: "boolean" },
  },
};

const resources: Record<string, string> = {
  "Form.kind": "Kind",
  "Form.kind.1": "One",
  "Form.kind.2": "Two",
  "Form.kind.3": "Three",
  "Form.kind.4": "Four",
  "Form.kind.5": "Five",
  "Form.kind.6": "Six",
  "Form.kind.7": "Seven",
};

const labels = ["One", "Two", "Three", "Four", "Five", "Six", "Seven"];

type KindUiSchema = { kind: Record<string, unknown> };
type Field = Record<string, unknown>;

describe("schema-form-core ui schema helpers keep arrays", () => {
  it("createUiSchemaWithResource returns ui:enumNames as an array in enum order", () => {
    const uiSchema = createUiSchemaWithResource({
      schema,
      resources,
    }) as KindUiSchema;

    expect(Array.isArray(uiSchema.kind["ui:enumNames"])).toBe(true);
    expect(uiSchema.kind["ui:enumNames"]).toEqual(labels);
  });

  it("keeps ui:enumNames an array when extend is passed", () => {
    const uiSchema = createUiSchemaWithResource({
      schema,
      resources,
      extend: { isActive: { "ui:widget": "switch" } },
    }) as KindUiSchema & { isActive: Record<string, unknown> };

    expect(Array.isArray(uiSchema.kind["ui:enumNames"])).toBe(true);
    expect(uiSchema.kind["ui:enumNames"]).toEqual(labels);
    expect(uiSchema.isActive["ui:widget"]).toBe("switch");
  });

  it("falls back to the enum value for a label with no resource", () => {
    const uiSchema = createUiSchemaWithResource({
      schema,
      resources: { "Form.kind.2": "Two" },
    }) as KindUiSchema;

    expect(uiSchema.kind["ui:enumNames"]).toEqual([1, "Two", 3, 4, 5, 6, 7]);
  });

  it("keeps ui:order and other arrays from bulkCreateUiSchema", () => {
    const uiSchema = bulkCreateUiSchema<{ a: unknown; b: unknown }>({
      elements: ["a", "b"],
      config: {
        "ui:order": ["second", "first", "*"],
        "ui:enumNames": ["A", "B"],
      },
    }) as { a: Field; b: Field };

    expect(uiSchema.a["ui:order"]).toEqual(["second", "first", "*"]);
    expect(uiSchema.b["ui:enumNames"]).toEqual(["A", "B"]);
  });

  it("keeps array positions: an undefined or empty element is not dropped", () => {
    const uiSchema = bulkCreateUiSchema<{ a: unknown }>({
      elements: ["a"],
      // Built as a plain value: UiSchema types neither an undefined label nor
      // a per-position items array, but both reach the helper at run time.
      config: {
        "ui:enumNames": ["A", undefined, "C"],
        items: [{}, { "ui:widget": "textarea" }],
      } as unknown as UiSchema<{ a: unknown }>,
    }) as { a: Field };

    expect(uiSchema.a["ui:enumNames"]).toEqual(["A", undefined, "C"]);
    expect(uiSchema.a["ui:enumNames"]).toHaveLength(3);
    expect(uiSchema.a.items).toEqual([{}, { "ui:widget": "textarea" }]);
  });

  it("still removes undefined values and empty objects", () => {
    const uiSchema = bulkCreateUiSchema<{ a: unknown; b: unknown }>({
      elements: ["a", "b"],
      config: {
        "ui:placeholder": undefined,
        "ui:options": {},
        "ui:enumNames": [],
      },
    });

    expect(uiSchema).toEqual({});
  });

  it("drops the undefined labels of an enum field with no resources", () => {
    const uiSchema = createUiSchemaWithResource({
      schema,
      resources: {},
    }) as KindUiSchema;

    expect(uiSchema.kind).toEqual({
      "ui:title": "Kind",
      "ui:enumNames": [1, 2, 3, 4, 5, 6, 7],
      "ui:options": { label: true },
    });
  });

  it("keeps a component passed as ui:widget", () => {
    const Widget = () => null;
    const uiSchema = bulkCreateUiSchema<{ a: unknown }>({
      elements: ["a"],
      config: { "ui:widget": Widget },
    }) as { a: Field };

    expect(uiSchema.a["ui:widget"]).toBe(Widget);
  });

  it("shows the label of the saved value in a SchemaForm select", () => {
    const uiSchema = createUiSchemaWithResource({ schema, resources });

    const { container } = render(
      <SchemaForm schema={schema} uiSchema={uiSchema} formData={{ kind: 1 }} />
    );

    expect(
      container.querySelector('[data-slot="select-value"]')
    ).toHaveTextContent(/^One$/);
    const options = Array.from(
      container.querySelectorAll<HTMLOptionElement>("option[value]"),
      (option) => [option.value, option.textContent]
    ).filter(([value]) => value !== "");
    expect(options).toEqual([
      ["1", "One"],
      ["2", "Two"],
      ["3", "Three"],
      ["4", "Four"],
      ["5", "Five"],
      ["6", "Six"],
      ["7", "Seven"],
    ]);
  });
});
