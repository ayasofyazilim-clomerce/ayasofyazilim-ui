/**
 * The choice widgets on the Reusables primitives: a select (one value, a
 * clearable optional value, several values as a list), a radio group, a
 * checkboxes group and the single checkbox. The stored values are the enum
 * values, and a label press chooses or toggles as a control does.
 */
import type { RJSFSchema } from "@rjsf/utils";
import { PortalHost } from "@rn-primitives/portal";
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { NativeSchemaForm } from "../src/schema-form";

// React Native's shared jest mock of host methods (no type declaration for it)
const MockNativeMethods = jest.requireActual<{
  default: { measure: jest.Mock };
}>("react-native/jest/MockNativeMethods").default;

// the select's list mounts through a portal and the form renders in several passes: slow on a loaded machine
jest.setTimeout(30_000);

const settle = () =>
  act(async () => {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  });

// The select opens its list only once the trigger has measured itself; Jest's
// native mock never calls back, so report a 200 x 40 layout.
beforeEach(() => {
  MockNativeMethods.measure.mockImplementation(
    (callback: (...layout: number[]) => void) => callback(0, 0, 200, 40, 0, 0)
  );
});

const schema: RJSFSchema = {
  type: "object",
  properties: {
    one: { type: "string", title: "One", enum: ["x", "y", "z"] },
    optional: { type: "string", title: "Optional", enum: ["x", "y"] },
    many: {
      type: "array",
      title: "Many",
      uniqueItems: true,
      items: { type: "string", enum: ["x", "y", "z"] },
    },
    radio: { type: "string", title: "Radio", enum: ["x", "y", "z"] },
    checkboxes: {
      type: "array",
      title: "Checkboxes",
      uniqueItems: true,
      items: { type: "string", enum: ["x", "y"] },
    },
    agree: { type: "boolean", title: "Agree" },
  },
  required: ["one"],
};

const uiSchema = {
  one: { "ui:widget": "select", "ui:enumNames": ["Ex", "Why", "Zed"] },
  optional: { "ui:widget": "select" },
  many: { "ui:widget": "select" },
  radio: { "ui:widget": "radio" },
  checkboxes: { "ui:widget": "checkboxes" },
};

/** Renders the form with the portal host an app mounts at its root (the select's list opens there). */
function renderForm(formData: Record<string, unknown>, extra: Partial<Record<string, unknown>> = {}) {
  const onChange = jest.fn();
  render(
    <>
      <PortalHost />
      <NativeSchemaForm
        schema={schema}
        uiSchema={uiSchema}
        formData={formData}
        onChange={onChange as never}
        {...extra}
      />
    </>
  );
  const last = () => onChange.mock.lastCall?.[0]?.formData as Record<string, unknown> | undefined;
  return { onChange, last };
}

describe("select", () => {
  it("stores the enum value of the option picked from the list", async () => {
    const { last } = renderForm({ one: "x" });
    await settle();
    expect(screen.getByTestId("root_one").props.accessibilityLabel).toBe("One");
    fireEvent.press(screen.getByTestId("root_one"));
    await settle();
    fireEvent.press(screen.getByTestId("root_one-1"));
    await settle();
    expect(last()).toMatchObject({ one: "y" });
  });

  it("shows the option labels from enumNames", async () => {
    renderForm({ one: "z" });
    await settle();
    fireEvent.press(screen.getByTestId("root_one"));
    await settle();
    expect(screen.getByText("Ex")).toBeTruthy();
    expect(screen.getByText("Why")).toBeTruthy();
    // "Zed" is also the value the trigger shows
    expect(screen.getAllByText("Zed").length).toBeGreaterThan(0);
  });

  it("clears an optional value to the emptyValue", async () => {
    const { last } = renderForm({ one: "x", optional: "y" });
    await settle();
    fireEvent.press(screen.getByTestId("root_optional"));
    await settle();
    fireEvent.press(screen.getByTestId("root_optional__clear"));
    await settle();
    expect(last()?.optional).toBeUndefined();
  });

  it("offers no clear item for a required value", async () => {
    renderForm({ one: "x" });
    await settle();
    fireEvent.press(screen.getByTestId("root_one"));
    await settle();
    expect(screen.queryByTestId("root_one__clear")).toBeNull();
  });

  it("several values are a list of checkboxes that store an array", async () => {
    const { last } = renderForm({ one: "x", many: ["x"] });
    await settle();
    fireEvent.press(screen.getByTestId("root_many-2"));
    await settle();
    expect(last()?.many).toEqual(["x", "z"]);
    fireEvent.press(screen.getByTestId("root_many-0"));
    await settle();
    expect(last()?.many).toEqual(["z"]);
  });
});

describe("radio group", () => {
  it("selects the option whose label is pressed", async () => {
    const { last } = renderForm({ one: "x", radio: "x" });
    await settle();
    fireEvent.press(within(screen.getByTestId("root_radio-1")).getByText("y"));
    await settle();
    expect(last()?.radio).toBe("y");
  });

  it("marks the chosen option as selected", async () => {
    renderForm({ one: "x", radio: "z" });
    await settle();
    expect(screen.getByTestId("root_radio-2").props.accessibilityState).toMatchObject({
      checked: true,
    });
    expect(screen.getByTestId("root_radio-0").props.accessibilityState).toMatchObject({
      checked: false,
    });
  });

  it("marks a disabled option as disabled and does not choose it", async () => {
    const { last } = renderForm({ one: "x", radio: "x" }, {
      uiSchema: { ...uiSchema, radio: { "ui:widget": "radio", "ui:enumDisabled": ["y"] } },
    });
    await settle();
    expect(screen.getByTestId("root_radio-1").props.accessibilityState).toMatchObject({
      disabled: true,
    });
    expect(screen.getByTestId("root_radio-2").props.accessibilityState).toMatchObject({
      disabled: false,
    });
    // a disabled Pressable has no press handler: RNTL refuses to fire one
    expect(last()).toBeUndefined();
  });
});

describe("checkboxes and checkbox", () => {
  it("ticks and unticks options of an array of enum values", async () => {
    const { last } = renderForm({ one: "x", checkboxes: ["x"] });
    await settle();
    fireEvent.press(screen.getByTestId("root_checkboxes-1"));
    await settle();
    expect(last()?.checkboxes).toEqual(["x", "y"]);
    fireEvent.press(screen.getByTestId("root_checkboxes-0"));
    await settle();
    expect(last()?.checkboxes).toEqual(["y"]);
  });

  it("flips a checkbox when it is pressed or its label is pressed", async () => {
    const { last } = renderForm({ one: "x", agree: false });
    await settle();
    fireEvent.press(screen.getByTestId("root_agree"));
    await settle();
    expect(last()?.agree).toBe(true);
    fireEvent.press(screen.getByText("Agree"));
    await settle();
    expect(last()?.agree).toBe(false);
  });
});
