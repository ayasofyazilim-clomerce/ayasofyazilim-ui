import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { RJSFSchema, UiSchema } from "@rjsf/utils";
import { SchemaForm } from "../custom/schema-form";

/**
 * `ui:widget` "textarea", "radio" and "checkboxes" used the `@rjsf/shadcn` widgets, which draw their own copies of the
 * Textarea, RadioGroup and Checkbox with a transparent fill. On a filled AppShell's gray page that left them without a
 * surface. The library's own widgets replace them, so the fields use the theme's field fill (`--field`).
 */

const submitValue = async (onSubmit: jest.Mock) => {
  await userEvent.click(screen.getByRole("button", { name: /submit/i }));
  return onSubmit.mock.calls.at(-1)![0].formData;
};

describe("SchemaForm textarea widget", () => {
  const schema: RJSFSchema = {
    type: "object",
    properties: { notes: { type: "string", title: "Notes" } },
  };
  const uiSchema: UiSchema = { notes: { "ui:widget": "textarea" } };

  it("draws the textarea with the field fill", () => {
    render(<SchemaForm schema={schema} uiSchema={uiSchema} />);
    const textarea = screen.getByLabelText("Notes");
    expect(textarea.tagName).toBe("TEXTAREA");
    expect(textarea).toHaveClass("bg-field");
    expect(textarea).not.toHaveClass("bg-transparent");
    // The stock widget sets the height from `rows`; a content-sized box would shrink every textarea.
    expect(textarea).not.toHaveClass("field-sizing-content");
  });

  it("keeps the row count, the value and the empty value", async () => {
    const onSubmit = jest.fn();
    render(
      <SchemaForm
        schema={schema}
        uiSchema={{
          notes: { "ui:widget": "textarea", "ui:options": { rows: 3 } },
        }}
        formData={{ notes: "first" }}
        onSubmit={onSubmit}
      />
    );
    const textarea = screen.getByLabelText("Notes");
    expect(textarea).toHaveAttribute("rows", "3");
    expect(textarea).toHaveValue("first");

    await userEvent.clear(textarea);
    await userEvent.type(textarea, "second");
    expect((await submitValue(onSubmit)).notes).toBe("second");

    await userEvent.clear(textarea);
    expect((await submitValue(onSubmit)).notes).toBeUndefined();
  });

  it("defaults to five rows and respects disabled and read-only", () => {
    const { rerender } = render(
      <SchemaForm schema={schema} uiSchema={uiSchema} />
    );
    expect(screen.getByLabelText("Notes")).toHaveAttribute("rows", "5");
    rerender(
      <SchemaForm
        schema={schema}
        uiSchema={{ notes: { "ui:widget": "textarea", "ui:readonly": true } }}
      />
    );
    expect(screen.getByLabelText("Notes")).toHaveAttribute("readonly");
    rerender(
      <SchemaForm
        schema={schema}
        uiSchema={{ notes: { "ui:widget": "textarea", "ui:disabled": true } }}
      />
    );
    expect(screen.getByLabelText("Notes")).toBeDisabled();
  });
});

describe("SchemaForm radio widget", () => {
  const schema: RJSFSchema = {
    type: "object",
    properties: {
      size: { type: "string", title: "Size", enum: ["s", "m", "l"] },
    },
  };
  const uiSchema: UiSchema = { size: { "ui:widget": "radio" } };

  it("draws the library's radio buttons with the field fill", () => {
    render(<SchemaForm schema={schema} uiSchema={uiSchema} />);
    const radios = screen.getAllByRole("radio");
    expect(radios).toHaveLength(3);
    for (const radio of radios) {
      expect(radio).toHaveClass("bg-field");
      expect(radio).not.toHaveClass("bg-transparent");
    }
  });

  it("selects and submits the chosen option", async () => {
    const onSubmit = jest.fn();
    render(
      <SchemaForm
        schema={schema}
        uiSchema={uiSchema}
        formData={{ size: "s" }}
        onSubmit={onSubmit}
      />
    );
    expect(screen.getByRole("radio", { name: "s" })).toBeChecked();
    await userEvent.click(screen.getByRole("radio", { name: "l" }));
    expect(screen.getByRole("radio", { name: "l" })).toBeChecked();
    expect((await submitValue(onSubmit)).size).toBe("l");
  });
});

describe("SchemaForm checkboxes widget", () => {
  const schema: RJSFSchema = {
    type: "object",
    properties: {
      tags: {
        type: "array",
        title: "Tags",
        uniqueItems: true,
        items: { type: "string", enum: ["a", "b", "c"] },
      },
    },
  };

  const uiSchema: UiSchema = { tags: { "ui:widget": "checkboxes" } };

  it("draws the checkboxes with the field fill", () => {
    render(<SchemaForm schema={schema} uiSchema={uiSchema} />);
    const boxes = screen.getAllByRole("checkbox");
    expect(boxes).toHaveLength(3);
    for (const box of boxes) {
      expect(box).toHaveClass("bg-field");
      expect(box).not.toHaveClass("bg-transparent");
    }
  });

  it("adds and removes values", async () => {
    const onSubmit = jest.fn();
    render(
      <SchemaForm
        schema={schema}
        uiSchema={uiSchema}
        formData={{ tags: ["a"] }}
        onSubmit={onSubmit}
      />
    );
    expect(screen.getByRole("checkbox", { name: "a" })).toBeChecked();
    await userEvent.click(screen.getByRole("checkbox", { name: "c" }));
    expect((await submitValue(onSubmit)).tags).toEqual(["a", "c"]);
    await userEvent.click(screen.getByRole("checkbox", { name: "a" }));
    expect((await submitValue(onSubmit)).tags).toEqual(["c"]);
  });
});
