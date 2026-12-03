import { render } from "@testing-library/react";
import type { RJSFSchema } from "@rjsf/utils";
import { SchemaForm } from "../custom/schema-form";

/**
 * The table-mode array header listed `Object.keys(items.properties)` while the
 * cells follow RJSF's property order (`ui:order`) and skip hidden fields, so a
 * table with `ui:order` or a hidden column put values under the wrong heading.
 * Headings also ignored the schema `title`, and `$ref` items had no columns.
 */
const schema: RJSFSchema = {
  type: "object",
  definitions: {
    row: {
      type: "object",
      properties: {
        id: { type: "string" },
        amount: { type: "number", title: "Amount" },
        currency: { type: "string" },
      },
    },
  },
  properties: {
    rows: { type: "array", items: { $ref: "#/definitions/row" } },
  },
};

function headings(container: HTMLElement) {
  return Array.from(container.querySelectorAll("thead th"))
    .map((th) => th.textContent)
    .filter(Boolean);
}

function cellIds(container: HTMLElement) {
  return Array.from(
    container.querySelectorAll("tbody tr:first-child td input")
  ).map((input) => input.id);
}

describe("SchemaForm table-mode array headers", () => {
  it("resolves $ref items, uses the schema title, and follows ui:order and hidden", () => {
    const { container } = render(
      <SchemaForm
        schema={schema}
        formData={{ rows: [{ id: "1", amount: 5, currency: "EUR" }] }}
        uiSchema={{
          rows: {
            items: {
              "ui:order": ["currency", "*"],
              id: { "ui:widget": "hidden" },
              currency: { "ui:title": "Currency" },
            },
          },
        }}
        useTableForArrayFields
      />
    );

    expect(headings(container)).toEqual(["Currency", "Amount"]);
    expect(cellIds(container)).toEqual([
      "root_rows_0_currency",
      "root_rows_0_amount",
    ]);
  });
});
