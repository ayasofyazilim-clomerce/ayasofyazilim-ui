/**
 * `phone` (the stored string of the web phone widget) and `ui:layoutGrid`
 * (the column spans per window width).
 */
import type { RJSFSchema } from "@rjsf/utils";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { NativeSchemaForm } from "../src/schema-form";
import { columnSpan } from "../src/schema-form/theme";
import { normalizePhone } from "../src/schema-form/widgets/phone";

const settle = () =>
  act(async () => {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  });

describe("normalizePhone", () => {
  it.each([
    ["+90 532 123 45 67", "+905321234567"],
    ["+1 (555) 123-4567", "+15551234567"],
    ["+", "+"],
    ["0532 123", "0532123"],
    ["(555) 123", "555123"],
    ["", ""],
  ])("keeps digits and a leading +: %p -> %p", (typed, stored) => {
    expect(normalizePhone(typed)).toBe(stored);
  });
});

describe("phone widget", () => {
  const schema: RJSFSchema = {
    type: "object",
    properties: { phone: { type: "string", title: "Phone" } },
  };
  const uiSchema = { phone: { "ui:widget": "phone" } };

  it("uses the phone keyboard", () => {
    render(<NativeSchemaForm schema={schema} uiSchema={uiSchema} />);
    expect(screen.getByTestId("root_phone").props).toMatchObject({
      keyboardType: "phone-pad",
      autoComplete: "tel",
    });
  });

  it("stores what is typed as digits, and the emptyValue when it is cleared", async () => {
    const onChange = jest.fn();
    render(<NativeSchemaForm schema={schema} uiSchema={uiSchema} onChange={onChange as never} />);
    fireEvent.changeText(screen.getByTestId("root_phone"), "+90 5");
    await settle();
    expect(onChange.mock.lastCall?.[0]?.formData).toMatchObject({ phone: "+905" });
    fireEvent.changeText(screen.getByTestId("root_phone"), "");
    await settle();
    expect(onChange.mock.lastCall?.[0]?.formData?.phone).toBeUndefined();
  });
});

describe("columnSpan", () => {
  it("takes the widest breakpoint the window reaches", () => {
    const spans = { xs: 12, sm: 6, lg: 4 };
    expect(columnSpan(spans, 400)).toBe(12);
    expect(columnSpan(spans, 700)).toBe(6);
    expect(columnSpan(spans, 1100)).toBe(4);
  });

  it("is undefined when no breakpoint at or below the width gives a span", () => {
    expect(columnSpan({ md: 4 }, 400)).toBeUndefined();
    expect(columnSpan({}, 1400)).toBeUndefined();
  });
});

describe("ui:layoutGrid", () => {
  it("puts the columns of a row in one row and stacks the rest", () => {
    const schema: RJSFSchema = {
      type: "object",
      properties: {
        a: { type: "string", title: "A" },
        b: { type: "string", title: "B" },
        c: { type: "string", title: "C" },
      },
    };
    render(
      <NativeSchemaForm
        schema={schema}
        uiSchema={{
          "ui:field": "LayoutGridField",
          "ui:layoutGrid": {
            "ui:row": {
              children: [
                {
                  "ui:row": {
                    children: [
                      { "ui:col": { xs: 12, sm: 6, children: ["a"] } },
                      { "ui:col": { xs: 12, sm: 6, children: ["b"] } },
                    ],
                  },
                },
                { "ui:row": { children: [{ "ui:col": { xs: 12, children: ["c"] } }] } },
              ],
            },
          },
        }}
      />
    );
    // the outer row, then the two rows inside it; three columns in all
    expect(screen.getAllByTestId("grid-row")).toHaveLength(3);
    expect(screen.getAllByTestId("grid-col")).toHaveLength(3);
  });
});
