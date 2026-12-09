import { render, screen } from "@testing-library/react";
import type { RJSFSchema } from "@rjsf/utils";
import { SchemaForm } from "../custom/schema-form";

/**
 * Since the object template draws a title and description, a table-mode
 * array's rows started with RJSF's item title ("rows-1") in a <div> directly
 * inside the <tr>: invalid table markup, and a stray heading on every row.
 * A row draws its parts alone; an object outside a table keeps its title.
 */
const schema: RJSFSchema = {
  type: "object",
  properties: {
    rows: {
      type: "array",
      title: "rows",
      items: {
        type: "object",
        title: "Row",
        description: "One line of the order.",
        properties: {
          amount: { type: "number" },
          currency: { type: "string" },
        },
      },
    },
    seller: {
      type: "object",
      title: "Seller",
      properties: { name: { type: "string" } },
    },
  },
};

const formData = {
  rows: [
    { amount: 5, currency: "EUR" },
    { amount: 6, currency: "TRY" },
  ],
  seller: { name: "A" },
};

describe("SchemaForm table-mode array rows", () => {
  it("holds only cells in a row: no item title or description", () => {
    const { container } = render(
      <SchemaForm schema={schema} formData={formData} useTableForArrayFields />
    );

    const rows = container.querySelectorAll("tbody tr");
    expect(rows).toHaveLength(2);
    expect(container.querySelectorAll("tr > :not(td, th)")).toHaveLength(0);
    // Each row: a cell per part plus the row's button cell.
    rows.forEach((row) =>
      expect(row.querySelectorAll(":scope > td")).toHaveLength(3)
    );
    expect(screen.queryByText("Row")).toBeNull();
    expect(screen.queryByText("One line of the order.")).toBeNull();
  });

  it("keeps an object's title outside a table", () => {
    render(
      <SchemaForm schema={schema} formData={formData} useTableForArrayFields />
    );
    expect(screen.getByText("Seller")).toBeInTheDocument();
  });

  it("keeps the item title on stacked rows, without useTableForArrayFields", () => {
    const { container } = render(
      <SchemaForm schema={schema} formData={formData} />
    );
    expect(container.querySelector("table")).toBeNull();
    expect(screen.getAllByText("Row")).toHaveLength(2);
  });
});
