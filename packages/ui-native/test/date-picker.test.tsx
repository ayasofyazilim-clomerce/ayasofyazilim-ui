/**
 * `date` and `date-time` with the optional picker installed. The module is
 * mocked as virtual (the workspace does not install it); the mock records the
 * props the widget passes, so each test drives the picker's events.
 *
 * Platform: iOS shows the spinner inline until "Done"; Android shows the
 * dialog, and date-time asks for the day, then the time.
 */
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Platform } from "react-native";
import { NativeSchemaForm } from "../src/schema-form";

type PickerProps = {
  value: Date;
  mode?: string;
  display?: string;
  onChange?: (event: { type: string }, date?: Date) => void;
  minimumDate?: Date;
  maximumDate?: Date;
};

jest.setTimeout(30_000);

const mockPicker = { props: undefined as PickerProps | undefined };

// the factory runs before the imports, so it requires what it needs
/* eslint-disable @typescript-eslint/no-require-imports */
jest.mock(
  "@react-native-community/datetimepicker",
  () => {
    const React = require("react");
    const { View } = require("react-native");
    return {
      __esModule: true,
      // a host node while mounted, so a test can see whether the picker is open
      default: (props: unknown) => {
        mockPicker.props = props as PickerProps;
        return React.createElement(View, { testID: "date-picker" });
      },
    };
  },
  { virtual: true }
);

const settle = () =>
  act(async () => {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  });

// formatMinimum is RJSF's own `format` bound (not in the JSON Schema types)
const schema = {
  type: "object",
  properties: {
    day: { type: "string", format: "date", title: "Day", formatMinimum: "2024-01-01" },
    when: { type: "string", format: "date-time", title: "When" },
    required: { type: "string", format: "date", title: "Required day" },
  },
  required: ["required"],
};

const uiSchema = {
  day: { "ui:widget": "date" },
  when: { "ui:widget": "date-time" },
  required: { "ui:widget": "date" },
};

function renderForm(formData: Record<string, unknown>) {
  const onChange = jest.fn();
  render(
    <NativeSchemaForm
      schema={schema}
      uiSchema={uiSchema}
      formData={formData}
      onChange={onChange as never}
    />
  );
  const last = () => onChange.mock.lastCall?.[0]?.formData as Record<string, unknown> | undefined;
  return { last };
}

/** Local time, as the picker reports it. */
const local = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min);

describe("date with the picker", () => {
  beforeEach(() => {
    mockPicker.props = undefined;
  });

  it("opens the picker on iOS inline and stores the calendar day", async () => {
    jest.replaceProperty(Platform, "OS", "ios");
    const { last } = renderForm({ required: "2024-02-01" });
    await settle();
    fireEvent.press(screen.getByTestId("root_day"));
    await settle();
    expect(mockPicker.props).toMatchObject({ mode: "date", display: "spinner" });
    expect(mockPicker.props?.minimumDate).toEqual(local(2024, 1, 1));
    act(() => mockPicker.props?.onChange?.({ type: "set" }, local(2024, 5, 6, 15, 30)));
    await settle();
    expect(last()?.day).toBe("2024-05-06");
    // iOS keeps the picker open until Done
    expect(screen.getByTestId("root_day__done")).toBeTruthy();
    fireEvent.press(screen.getByTestId("root_day__done"));
    await settle();
    expect(screen.queryByTestId("date-picker")).toBeNull();
  });

  it("stores an ISO instant for date-time, as the web widget does", async () => {
    jest.replaceProperty(Platform, "OS", "ios");
    const { last } = renderForm({ required: "2024-02-01" });
    await settle();
    fireEvent.press(screen.getByTestId("root_when"));
    await settle();
    expect(mockPicker.props?.mode).toBe("datetime");
    act(() => mockPicker.props?.onChange?.({ type: "set" }, local(2024, 5, 6, 10, 30)));
    await settle();
    expect(last()?.when).toBe(local(2024, 5, 6, 10, 30).toISOString());
  });

  it("closes the Android dialog on a set and stores the day", async () => {
    jest.replaceProperty(Platform, "OS", "android");
    const { last } = renderForm({ required: "2024-02-01" });
    await settle();
    fireEvent.press(screen.getByTestId("root_day"));
    await settle();
    expect(mockPicker.props).toMatchObject({ mode: "date" });
    expect(mockPicker.props?.display).toBeUndefined();
    act(() => mockPicker.props?.onChange?.({ type: "set" }, local(2024, 12, 31)));
    await settle();
    expect(last()?.day).toBe("2024-12-31");
    expect(screen.queryByTestId("date-picker")).toBeNull();
  });

  it("keeps the value when the Android dialog is dismissed", async () => {
    jest.replaceProperty(Platform, "OS", "android");
    const { last } = renderForm({ required: "2024-02-01", day: "2024-03-03" });
    await settle();
    fireEvent.press(screen.getByTestId("root_day"));
    await settle();
    act(() => mockPicker.props?.onChange?.({ type: "dismissed" }));
    await settle();
    expect(last()).toBeUndefined(); // no change was reported
    expect(screen.queryByTestId("date-picker")).toBeNull();
  });

  it("asks for the day, then the time, on Android for date-time", async () => {
    jest.replaceProperty(Platform, "OS", "android");
    const { last } = renderForm({ required: "2024-02-01" });
    await settle();
    fireEvent.press(screen.getByTestId("root_when"));
    await settle();
    expect(mockPicker.props?.mode).toBe("date");
    act(() => mockPicker.props?.onChange?.({ type: "set" }, local(2024, 5, 6)));
    await settle();
    expect(mockPicker.props?.mode).toBe("time");
    act(() => mockPicker.props?.onChange?.({ type: "set" }, local(2024, 1, 1, 9, 15)));
    await settle();
    expect(last()?.when).toBe(local(2024, 5, 6, 9, 15).toISOString());
    expect(screen.queryByTestId("date-picker")).toBeNull();
  });

  it("clears an optional value to the emptyValue, and offers no clear for a required one", async () => {
    jest.replaceProperty(Platform, "OS", "ios");
    const { last } = renderForm({ required: "2024-02-01", day: "2024-03-03" });
    await settle();
    fireEvent.press(screen.getByTestId("root_day__clear"));
    await settle();
    expect(last()?.day).toBeUndefined();
    expect(screen.queryByTestId("root_required__clear")).toBeNull();
  });

  it("shows the stored day in the field", async () => {
    jest.replaceProperty(Platform, "OS", "ios");
    renderForm({ required: "2024-02-01", when: local(2024, 5, 6, 8, 5).toISOString() });
    await settle();
    expect(textOf("root_when")).toBe("2024-05-06 08:05");
    expect(textOf("root_required")).toBe("2024-02-01");
  });
});

function textOf(testID: string): string {
  const collect = (node: unknown): string => {
    if (typeof node === "string") return node;
    const n = node as { children?: unknown[] };
    return (n.children ?? []).map(collect).join("");
  };
  return collect(screen.getByTestId(testID));
}
