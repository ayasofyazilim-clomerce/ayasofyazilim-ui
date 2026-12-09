/**
 * `date` and `date-time` without `@react-native-community/datetimepicker`
 * installed (the optional peer): the widget is a text input that stores the
 * typed string, and the form's format validation reports a wrong one.
 */
import type { RJSFSchema } from "@rjsf/utils";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { createRef } from "react";
import {
  NativeSchemaForm,
  standInSubmitEvent,
  type NativeSchemaFormHandle,
} from "../src/schema-form";
import { loadDateTimePicker } from "../src/schema-form/widgets/date";

// The workspace installs the picker (a devDependency, for the package's own
// checks), so this file makes it absent: the widget must not depend on it.
jest.mock(
  "@react-native-community/datetimepicker",
  () => {
    throw new Error("Cannot find module '@react-native-community/datetimepicker'");
  },
  { virtual: true }
);

const settle = () =>
  act(async () => {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  });

const schema: RJSFSchema = {
  type: "object",
  properties: {
    day: { type: "string", format: "date", title: "Day" },
    when: { type: "string", format: "date-time", title: "When" },
  },
};

describe("date without the picker installed", () => {
  it("has no picker module to load", () => {
    expect(loadDateTimePicker()).toBeNull();
  });

  it("is a text input with the stored format as its hint", () => {
    render(<NativeSchemaForm schema={schema} uiSchema={{ day: { "ui:widget": "date" } }} />);
    expect(screen.getByTestId("root_day").props.placeholder).toBe("YYYY-MM-DD");
    expect(screen.getByTestId("root_when").props.placeholder).toBe("YYYY-MM-DDTHH:mm:ss.sssZ");
  });

  it("stores the typed calendar day as it is typed", async () => {
    const onChange = jest.fn();
    render(
      <NativeSchemaForm
        schema={schema}
        uiSchema={{ day: { "ui:widget": "date" } }}
        onChange={onChange as never}
      />
    );
    fireEvent.changeText(screen.getByTestId("root_day"), "2024-05-06");
    await settle();
    expect(onChange.mock.lastCall?.[0]?.formData).toMatchObject({ day: "2024-05-06" });
  });

  it("clears to the emptyValue", async () => {
    const onChange = jest.fn();
    render(
      <NativeSchemaForm
        schema={schema}
        uiSchema={{ day: { "ui:widget": "date" } }}
        formData={{ day: "2024-05-06" }}
        onChange={onChange as never}
      />
    );
    fireEvent.changeText(screen.getByTestId("root_day"), "");
    await settle();
    expect(onChange.mock.lastCall?.[0]?.formData?.day).toBeUndefined();
  });

  it("reports a wrong format on submit, on the field", async () => {
    const ref = createRef<NativeSchemaFormHandle>();
    const onError = jest.fn();
    render(
      <NativeSchemaForm
        formRef={ref}
        schema={schema}
        uiSchema={{ day: { "ui:widget": "date" } }}
        formData={{ day: "2024-13-45" }}
        onError={onError}
        onSubmit={jest.fn()}
      />
    );
    await act(async () => {
      ref.current!.onSubmit(standInSubmitEvent());
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    });
    const errors = (onError.mock.lastCall?.[0] ?? []) as { property?: string; name?: string }[];
    expect(errors.map((e) => `${e.property}:${e.name}`)).toContain(".day:format");
    expect(screen.getByTestId("root_day__error")).toBeTruthy();
  });
});
