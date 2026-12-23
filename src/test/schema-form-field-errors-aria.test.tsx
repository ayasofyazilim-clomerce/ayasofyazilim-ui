import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ComponentType } from "react";
import type { FieldValidation, RJSFSchema, UiSchema } from "@rjsf/utils";
import {
  AsyncComboboxWidget,
  CustomComboboxWidget,
  CustomSelectableWidget,
  CustomStringArrayWidget,
  SchemaForm,
  type SchemaFormProps,
} from "../custom/schema-form";
import { PhoneInput } from "../custom/phone-input";
// The date widget loads this on demand, which can outlast a test's timeout.
import "../custom/date-picker";

/**
 * A field with an error has to say so to a screen reader: `aria-invalid` and
 * the error's id in `aria-describedby`, on the control that takes the focus.
 * Several widgets only drew it, or did nothing.
 */
type Item = { id: string; name: string };
const items: Item[] = [{ id: "a", name: "Alpha" }];
const languageData = {
  "Select.Placeholder": "Search",
  "Select.ResultLabel": "Results",
  "Select.EmptyValue": "Choose",
};
const asyncProps = {
  languageData,
  selectIdentifier: "id",
  selectLabel: "name",
  fetchAction: async () => items,
} as const;

const widgets: SchemaFormProps["widgets"] = {
  Combobox: CustomComboboxWidget<Item>({
    languageData,
    list: items,
    selectIdentifier: "id",
    selectLabel: "name",
  }),
  Async: AsyncComboboxWidget<Item>(asyncProps),
  AsyncMany: AsyncComboboxWidget<Item>({ ...asyncProps, multiple: true }),
  Selectable: CustomSelectableWidget<Item>({
    options: items,
    getKey: (item) => item.id,
    getLabel: (item) => item.name,
  }),
  Words: CustomStringArrayWidget(),
};

const text: RJSFSchema = { type: "string" };
const list: RJSFSchema = { type: "array", items: { type: "string" } };
const choices: RJSFSchema = {
  type: "array",
  uniqueItems: true,
  items: { type: "string", enum: ["a", "b"] },
};
/** Every field widget: its schema, and its `ui:widget` where RJSF needs one. */
const fields: Record<string, [RJSFSchema, string?]> = {
  text: [text],
  number: [{ type: "number" }],
  textarea: [text, "textarea"],
  checkboxes: [choices, "checkboxes"],
  combobox: [text, "Combobox"],
  async: [text, "Async"],
  asyncMany: [list, "AsyncMany"],
  date: [{ type: "string", format: "date" }],
  dateTime: [{ type: "string", format: "date-time" }],
  phone: [text, "phone"],
  phoneWithParse: [text, "phone-with-parse"],
  selectable: [list, "Selectable"],
  select: [{ type: "string", enum: ["a", "b"] }],
  selectMany: [choices, "select"],
  email: [{ type: "string", format: "email" }],
  password: [text, "password"],
  url: [text, "url"],
  checkbox: [{ type: "boolean" }],
  switch: [{ type: "boolean" }, "switch"],
  words: [list, "Words"],
};
const names = Object.keys(fields);

/** A form with one field; rendering them all in each test is slow. */
const schemaOf = (name: string): RJSFSchema => ({
  type: "object",
  properties: { [name]: { title: name, ...fields[name]![0] } },
});
const uiSchemaOf = (name: string): UiSchema => ({
  [name]: { "ui:widget": fields[name]![1] },
});

// Each test is the first to load something heavy on a busy machine.
jest.setTimeout(30_000);

/** The parts of a widget that take the focus. */
function controls(id: string): HTMLElement[] {
  if (/checkboxes$/.test(id)) {
    return [...document.querySelectorAll<HTMLElement>(`[id^="${id}-"]`)];
  }
  const el = document.getElementById(id)!;
  const segments = el.querySelectorAll<HTMLElement>('[role="spinbutton"]');
  return segments.length ? [...segments] : [el];
}
const marks = (id: string) =>
  controls(id).map((el) => el.getAttribute("aria-invalid"));

/** The messages a screen reader reads with the control that gets the focus. */
function describedBy(id: string) {
  // Only a picker's first segment is described, so it is not read on each one.
  const parts =
    /date$/.test(id) || /dateTime$/.test(id)
      ? controls(id).slice(0, 1)
      : controls(id);
  return parts.map((el) =>
    (el.getAttribute("aria-describedby") ?? "")
      .split(" ")
      .map((part) => document.getElementById(part)?.textContent ?? "")
      .join("")
  );
}

function expectInvalid(id: string, message: string) {
  expect({ id, marks: new Set(marks(id)) }).toEqual({
    id,
    marks: new Set(["true"]),
  });
  for (const read of describedBy(id)) expect(read).toContain(message);
}

/** The date pickers are lazy, and the async selects look their items up. */
const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

function form(name: string, props: Partial<SchemaFormProps> = {}) {
  return (
    <SchemaForm
      schema={schemaOf(name)}
      uiSchema={uiSchemaOf(name)}
      widgets={widgets}
      {...props}
    />
  );
}

beforeAll(() => {
  // jsdom has no matchMedia; the combobox then draws its drawer (mobile).
  window.matchMedia ||= ((media: string) => ({
    matches: false,
    media,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
});

describe("SchemaForm fields with an error, for screen readers", () => {
  it.each(names)("marks nothing on a valid %s", async (name) => {
    render(form(name));
    await settle();

    expect(new Set(marks(`root_${name}`))).toEqual(new Set([null]));
  });

  it.each(names)("marks %s after client validation", async (name) => {
    render(
      form(name, {
        customValidate: (_, errors) => {
          const byName = errors as unknown as Record<string, FieldValidation>;
          byName[name]!.addError("Not allowed");
          return errors;
        },
      })
    );
    await settle();
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    await settle();

    expectInvalid(`root_${name}`, "Not allowed");
  });

  it.each(names)("marks %s for a server error", async (name) => {
    render(
      form(name, { serverErrors: [{ message: "Taken", members: [name] }] })
    );
    await settle();

    expectInvalid(`root_${name}`, "Taken");
  });

  it.each(names)("marks %s in a table array", async (name) => {
    render(
      form(name, {
        schema: {
          type: "object",
          properties: { rows: { type: "array", items: schemaOf(name) } },
        },
        uiSchema: { rows: { items: uiSchemaOf(name) } },
        formData: { rows: [{}, {}] },
        useTableForArrayFields: true,
        serverErrors: [{ message: "Taken", members: [`rows[1].${name}`] }],
      })
    );
    await settle();

    expectInvalid(`root_rows_1_${name}`, "Taken");
    expect(new Set(marks(`root_rows_0_${name}`))).toEqual(new Set([null]));
  });

  it("marks the combobox on a wide screen, where it is a popover", async () => {
    const spy = jest.spyOn(window, "matchMedia").mockImplementation(
      (media) =>
        ({
          matches: true,
          media,
          addEventListener: () => {},
          removeEventListener: () => {},
        }) as unknown as MediaQueryList
    );
    render(
      form("combobox", {
        serverErrors: [{ message: "Taken", members: ["combobox"] }],
      })
    );
    await settle();

    expect(document.getElementById("root_combobox")).toHaveAttribute(
      "role",
      "combobox"
    );
    expectInvalid("root_combobox", "Taken");
    spy.mockRestore();
  });

  it("marks a read-only select, which is an input", async () => {
    render(
      form("select", {
        readonly: true,
        serverErrors: [{ message: "Taken", members: ["select"] }],
      })
    );
    await settle();

    expect(document.getElementById("root_select")?.tagName).toBe("INPUT");
    expectInvalid("root_select", "Taken");
  });

  it("names the group of checkboxes and marks the checkboxes, not the group", async () => {
    render(
      form("checkboxes", {
        serverErrors: [{ message: "Taken", members: ["checkboxes"] }],
      })
    );
    await settle();

    const group = screen.getByRole("group", { name: "checkboxes" });
    // ARIA 1.2 lists aria-invalid for the checkbox role, not for a group.
    expect(group).not.toHaveAttribute("aria-invalid");
    expect(group).toContainElement(controls("root_checkboxes")[0]!);
  });

  it("clears the marks of the checkboxes with the error", async () => {
    const { rerender } = render(
      form("checkboxes", {
        serverErrors: [{ message: "Taken", members: ["checkboxes"] }],
      })
    );
    await settle();
    expectInvalid("root_checkboxes", "Taken");

    rerender(form("checkboxes", { serverErrors: undefined }));
    await settle();
    expect(new Set(marks("root_checkboxes"))).toEqual(new Set([null]));
  });

  it("does not mark a picker that the app draws inside a list", async () => {
    const inner = (id: string) => () => <PhoneInput id={id} />;
    render(
      <SchemaForm
        schema={{
          type: "object",
          properties: { one: text, many: list },
        }}
        uiSchema={{
          one: { "ui:widget": "One" },
          many: { "ui:widget": "Many" },
        }}
        widgets={{
          One: CustomComboboxWidget<Item>({
            languageData,
            list: items,
            selectIdentifier: "id",
            selectLabel: "name",
            customItemRenderer: inner("inOne"),
          }),
          Many: CustomSelectableWidget<Item>({
            options: items,
            getKey: (item) => item.id,
            getLabel: (item) => item.name,
            renderOption: inner("inMany"),
          }),
        }}
        formData={{ many: ["a"] }}
        serverErrors={[{ message: "Taken", members: ["one", "many"] }]}
      />
    );
    await settle();
    fireEvent.click(document.getElementById("root_one")!);
    await settle();
    fireEvent.click(document.getElementById("root_many")!);
    await settle();
    fireEvent.click(screen.getByText("Selected"));
    await settle();

    for (const id of ["inOne", "inMany"]) {
      const input = document.querySelector(`input#${id}`)!;
      expect(input).not.toHaveAttribute("aria-invalid");
      expect(input).not.toHaveAttribute("aria-describedby");
    }
  });

  it("draws a string array that has no id", () => {
    const Words = CustomStringArrayWidget() as ComponentType<object>;
    render(
      <Words
        {...{
          options: {},
          onChange: () => {},
          registry: { translateString: String },
        }}
      />
    );

    expect(screen.getByRole("textbox")).not.toHaveAttribute("aria-describedby");
  });
});
