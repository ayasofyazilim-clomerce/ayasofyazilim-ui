import { render } from "@testing-library/react";
import type { RJSFSchema } from "@rjsf/utils";
import { SchemaForm } from "../custom/schema-form";

/**
 * The table-mode FieldTemplate decided "am I inside an array?" with the regex
 * /root_\w+_\d+/ on the field id. Any form with its own `idPrefix` (two forms on
 * one page need one) never matched, so its array rows were rendered as plain
 * divs inside <tr> instead of table cells.
 */
const schema: RJSFSchema = {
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

describe("SchemaForm table-mode arrays", () => {
  it.each(["root", "invoice"])(
    "renders each item field as a table cell with idPrefix %s",
    (idPrefix) => {
      const { container } = render(
        <SchemaForm
          schema={schema}
          formData={{ rows: [{ label: "a" }] }}
          idPrefix={idPrefix}
          useTableForArrayFields
        />
      );
      const input = container.querySelector<HTMLInputElement>(
        `#${idPrefix}_rows_0_label`
      );
      expect(input).not.toBeNull();
      expect(input!.closest("td")).not.toBeNull();
    }
  );
});
