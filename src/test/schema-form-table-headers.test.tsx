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

  it("reads the row's ui:definitions entry, as RJSF does for a $ref item", () => {
    const { container } = render(
      <SchemaForm
        schema={schema}
        formData={{ rows: [{ id: "1", amount: 5, currency: "EUR" }] }}
        uiSchema={{
          "ui:definitions": {
            "#/definitions/row": {
              "ui:order": ["currency", "*"],
              id: { "ui:widget": "hidden" },
            },
          },
        }}
        useTableForArrayFields
      />
    );

    expect(cellIds(container)).toEqual([
      "root_rows_0_currency",
      "root_rows_0_amount",
    ]);
    expect(headings(container)).toEqual(["currency", "Amount"]);
  });
});

/**
 * The header left a column out only for `ui:widget: "hidden"`, but RJSF also
 * draws no cell for a `deprecated` field with `deprecatedHandling: "hide"`
 * (in its ui options or `ui:globalOptions`) and for an empty schema, so the
 * header had more columns than the row and later values sat under the wrong
 * heading.
 */
describe("SchemaForm table-mode array headers: fields RJSF does not draw", () => {
  const deprecatedSchema: RJSFSchema = {
    type: "object",
    definitions: {
      legacyCode: { type: "string", title: "Legacy code", deprecated: true },
    },
    properties: {
      rows: {
        type: "array",
        items: {
          type: "object",
          properties: {
            oldAmount: { type: "number", title: "Old amount", deprecated: true },
            code: { $ref: "#/definitions/legacyCode" },
            amount: { type: "number", title: "Amount" },
            // Empty schemas: RJSF draws nothing for either.
            note: {},
            extra: true,
          },
        },
      },
    },
  };
  const formData = { rows: [{ oldAmount: 4, code: "X", amount: 5 }] };

  function headerCells(container: HTMLElement) {
    return container.querySelectorAll("thead tr > th");
  }
  function firstRowCells(container: HTMLElement) {
    return container.querySelectorAll("tbody tr:first-child > td");
  }

  it("leaves out a deprecated field hidden by its own ui options", () => {
    const { container } = render(
      <SchemaForm
        schema={deprecatedSchema}
        formData={formData}
        uiSchema={{
          rows: {
            items: {
              oldAmount: { "ui:options": { deprecatedHandling: "hide" } },
              code: { "ui:options": { deprecatedHandling: "hide" } },
            },
          },
        }}
        useTableForArrayFields
      />
    );

    expect(headings(container)).toEqual(["Amount"]);
    expect(cellIds(container)).toEqual(["root_rows_0_amount"]);
    // A cell per heading, plus the add / row-button column on each side.
    expect(headerCells(container)).toHaveLength(
      firstRowCells(container).length
    );
  });

  it("leaves out deprecated fields hidden by ui:globalOptions", () => {
    const { container } = render(
      <SchemaForm
        schema={deprecatedSchema}
        formData={formData}
        uiSchema={{ "ui:globalOptions": { deprecatedHandling: "hide" } }}
        useTableForArrayFields
      />
    );

    expect(headings(container)).toEqual(["Amount"]);
    expect(cellIds(container)).toEqual(["root_rows_0_amount"]);
    expect(headerCells(container)).toHaveLength(
      firstRowCells(container).length
    );
  });

  it("keeps a deprecated field's column when it is only labelled", () => {
    const { container } = render(
      <SchemaForm
        schema={deprecatedSchema}
        formData={formData}
        useTableForArrayFields
      />
    );

    expect(headings(container)).toEqual(["Old amount", "Legacy code", "Amount"]);
    expect(cellIds(container)).toEqual([
      "root_rows_0_oldAmount",
      "root_rows_0_code",
      "root_rows_0_amount",
    ]);
    expect(headerCells(container)).toHaveLength(
      firstRowCells(container).length
    );
  });
});
