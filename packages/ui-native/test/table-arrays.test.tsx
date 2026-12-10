/**
 * Table mode (`useTableForArrayFields`): the native mirror of the web table
 * tests. The header lists the property titles, each item is a row of cells,
 * an error shows in its own cell, and add, remove and move work from the
 * table. With the prop off, the same array is drawn as cards.
 */
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ScrollView } from "react-native";
import type { RJSFSchema } from "@rjsf/utils";
import { NativeSchemaForm } from "../src/schema-form";

// the forms here are small, but the default 5 s is tight under CI load
jest.setTimeout(30_000);

const settle = () =>
  act(async () => {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  });

function textOf(node: unknown): string {
  if (typeof node === "string") return node;
  const n = node as { children?: unknown[] };
  return (n.children ?? []).map(textOf).join("");
}

/** The testIDs of the cells' controls, in render order. */
function controlIds(): string[] {
  const out: string[] = [];
  const walk = (node: unknown) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) return node.forEach(walk);
    const n = node as { props?: { testID?: string }; children?: unknown };
    if (n.props?.testID) out.push(n.props.testID);
    walk(n.children);
  };
  walk(screen.toJSON());
  return out.filter((id) => /^root_rows_\d+_[a-z]+$/.test(id));
}

const schema: RJSFSchema = {
  type: "object",
  properties: {
    rows: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string", title: "Name", minLength: 2 },
          amount: { type: "number", title: "Amount" },
        },
      },
    },
  },
};

describe("table-mode arrays", () => {
  it("draws a header of property titles and one row of cells per item", () => {
    render(
      <NativeSchemaForm
        schema={schema}
        formData={{
          rows: [
            { name: "Ada", amount: 1 },
            { name: "Bo", amount: 2 },
          ],
        }}
        useTableForArrayFields
      />
    );

    const header = textOf(screen.getByTestId("table-header"));
    expect(header.indexOf("Name")).toBeLessThan(header.indexOf("Amount"));
    expect(controlIds()).toEqual([
      "root_rows_0_name",
      "root_rows_0_amount",
      "root_rows_1_name",
      "root_rows_1_amount",
    ]);
  });

  it("puts the table in a horizontal ScrollView, so a wide table scrolls sideways", () => {
    render(
      <NativeSchemaForm
        schema={schema}
        formData={{ rows: [{ name: "Ada", amount: 1 }] }}
        useTableForArrayFields
      />
    );

    const scrollers = screen.UNSAFE_getAllByType(ScrollView);
    expect(scrollers.some((s) => s.props.horizontal === true)).toBe(true);
  });

  it("follows ui:order and leaves out a hidden column, as the web table does", () => {
    render(
      <NativeSchemaForm
        schema={schema}
        formData={{ rows: [{ name: "Ada", amount: 1 }] }}
        uiSchema={{
          rows: {
            items: {
              "ui:order": ["amount", "*"],
              name: { "ui:widget": "hidden" },
            },
          },
        }}
        useTableForArrayFields
      />
    );

    expect(controlIds()).toEqual(["root_rows_0_amount"]);
    expect(screen.queryByTestId("root_rows_0_name")).toBeNull();
  });

  it("resolves $ref items, uses the schema title, and follows ui:order and hidden (the web's headers)", () => {
    const refSchema: RJSFSchema = {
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
    render(
      <NativeSchemaForm
        schema={refSchema}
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

    const header = textOf(screen.getByTestId("table-header"));
    expect(header).toContain("Currency");
    expect(header.indexOf("Currency")).toBeLessThan(header.indexOf("Amount"));
    expect(header).not.toMatch(/\bid\b/i);
    expect(controlIds()).toEqual(["root_rows_0_currency", "root_rows_0_amount"]);
  });

  it("leaves out the columns RJSF draws no cell for: empty schemas and deprecated fields set to hide", () => {
    const depSchema: RJSFSchema = {
      type: "object",
      properties: {
        rows: {
          type: "array",
          items: {
            type: "object",
            properties: {
              old: { type: "number", title: "Old amount", deprecated: true },
              kept: { type: "string", title: "Kept", deprecated: true },
              amount: { type: "number", title: "Amount" },
              note: {},
              extra: true,
            },
          },
        },
      },
    };
    render(
      <NativeSchemaForm
        schema={depSchema}
        formData={{ rows: [{ old: 4, kept: "x", amount: 5 }] }}
        uiSchema={{ rows: { items: { old: { "ui:deprecatedHandling": "hide" } } } }}
        useTableForArrayFields
      />
    );

    const header = textOf(screen.getByTestId("table-header"));
    expect(header).toContain("Kept");
    expect(header).toContain("Amount");
    expect(header).not.toContain("Old amount");
    expect(controlIds()).toEqual(["root_rows_0_kept", "root_rows_0_amount"]);
  });

  it("shows an error in its own cell, and not in the other cells", async () => {
    render(
      <NativeSchemaForm
        schema={schema}
        formData={{
          rows: [
            { name: "A", amount: 1 },
            { name: "Bo", amount: 2 },
          ],
        }}
        useTableForArrayFields
        onError={jest.fn()}
      />
    );

    fireEvent.press(screen.getByTestId("submit"));
    await settle();

    expect(textOf(screen.getByTestId("root_rows_0_name__error"))).toMatch(
      /fewer than 2/i
    );
    expect(screen.queryByTestId("root_rows_0_amount__error")).toBeNull();
    expect(screen.queryByTestId("root_rows_1_name__error")).toBeNull();
  });

  it("adds a row from the header and removes one from its row", async () => {
    render(
      <NativeSchemaForm
        schema={schema}
        formData={{ rows: [{ name: "Ada", amount: 1 }] }}
        useTableForArrayFields
      />
    );

    fireEvent.press(screen.getByTestId("root_rows__add"));
    await settle();
    expect(controlIds()).toEqual([
      "root_rows_0_name",
      "root_rows_0_amount",
      "root_rows_1_name",
      "root_rows_1_amount",
    ]);

    fireEvent.press(screen.getByTestId("root_rows_0__remove"));
    await settle();
    expect(controlIds()).toEqual(["root_rows_0_name", "root_rows_0_amount"]);
  });

  it("moves a row up with its values", async () => {
    render(
      <NativeSchemaForm
        schema={schema}
        formData={{
          rows: [
            { name: "Ada", amount: 1 },
            { name: "Bo", amount: 2 },
          ],
        }}
        useTableForArrayFields
      />
    );

    fireEvent.press(screen.getByTestId("root_rows_1__moveUp"));
    await settle();

    expect(screen.getByTestId("root_rows_0_name").props.value).toBe("Bo");
    expect(screen.getByTestId("root_rows_1_name").props.value).toBe("Ada");
  });

  it("gives the cell's input no border, so the cell draws the grid", () => {
    render(
      <NativeSchemaForm
        schema={schema}
        formData={{ rows: [{ name: "Ada", amount: 1 }] }}
        useTableForArrayFields
      />
    );

    expect(screen.getByTestId("root_rows_0_name").props.className).toContain(
      "border-0"
    );
  });

  it("drops the border of a phone cell too, and keeps it outside a table", () => {
    const phoneSchema: RJSFSchema = {
      type: "object",
      properties: {
        rows: {
          type: "array",
          items: {
            type: "object",
            properties: { phone: { type: "string", title: "Phone" } },
          },
        },
      },
    };
    const uiSchema = { rows: { items: { phone: { "ui:widget": "phone" } } } };
    const data = { rows: [{ phone: "+905321234567" }] };

    const { unmount } = render(
      <NativeSchemaForm
        schema={phoneSchema}
        uiSchema={uiSchema}
        formData={data}
        useTableForArrayFields
      />
    );
    expect(screen.getByTestId("root_rows_0_phone").props.className).toContain(
      "border-0"
    );
    unmount();

    render(
      <NativeSchemaForm
        schema={phoneSchema}
        uiSchema={uiSchema}
        formData={data}
      />
    );
    expect(
      screen.getByTestId("root_rows_0_phone").props.className ?? ""
    ).not.toContain("border-0");
  });

  it("draws cards, with no header, when the prop is off (the default)", () => {
    render(
      <NativeSchemaForm
        schema={schema}
        formData={{ rows: [{ name: "Ada", amount: 1 }] }}
      />
    );

    expect(screen.queryByTestId("table-header")).toBeNull();
    expect(screen.getByTestId("root_rows_0__remove")).toBeTruthy();
  });
});
