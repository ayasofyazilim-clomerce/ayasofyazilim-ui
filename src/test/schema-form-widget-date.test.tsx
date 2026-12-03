import { act, render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { RJSFSchema } from "@rjsf/utils";
import { SchemaForm } from "../custom/schema-form";

/**
 * The date and date-time widgets against RJSF's widget contract:
 * - no element carried the field id, so the label pointed at nothing;
 * - the picker reported a change as soon as it mounted, so every form with a
 *   date fired onChange on load (and could rewrite the stored format);
 * - the value was read once, so a new seed or a reset never showed;
 * - `readonly` was ignored;
 * - a cleared date was never reported.
 */
const schema: RJSFSchema = {
  type: "object",
  properties: {
    due: { type: "string", format: "date", title: "Due" },
  },
};

function dateText(container: HTMLElement) {
  return (
    container.querySelector('[data-testid="root_due_calendar_input_1"]')
      ?.textContent ?? ""
  );
}

async function settle() {
  // the picker is lazy-loaded
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

describe("SchemaForm date widget", () => {
  it("puts the field id on the picker", async () => {
    const { container } = render(<SchemaForm schema={schema} />);
    await settle();
    expect(container.querySelector("#root_due")).not.toBeNull();
  });

  it("does not report a change when it mounts", async () => {
    const onChange = jest.fn();
    render(
      <SchemaForm
        schema={schema}
        formData={{ due: "2024-05-06" }}
        onChange={onChange}
      />
    );
    await settle();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("shows a new seed", async () => {
    const { container, rerender } = render(
      <SchemaForm schema={schema} formData={{ due: "2024-05-06" }} />
    );
    await settle();
    expect(dateText(container)).toContain("2024");

    rerender(<SchemaForm schema={schema} formData={{ due: "2031-01-02" }} />);
    await settle();
    expect(dateText(container)).toContain("2031");
  });

  it("is locked on a readonly form", async () => {
    const { container } = render(
      <SchemaForm schema={schema} formData={{ due: "2024-05-06" }} readonly />
    );
    await settle();
    const segment = container.querySelector(
      '[data-testid="root_due_calendar_input_1"] [role="spinbutton"]'
    );
    expect(segment).toHaveAttribute("aria-disabled", "true");
  });

  it("reports a cleared date as the empty value", async () => {
    const onSubmit = jest.fn();
    const { container, getByRole } = render(
      <SchemaForm
        schema={schema}
        formData={{ due: "2024-05-06" }}
        onSubmit={onSubmit}
      />
    );
    await settle();
    const segments = container.querySelectorAll<HTMLElement>(
      '[data-testid="root_due_calendar_input_1"] [role="spinbutton"]'
    );
    for (const segment of Array.from(segments)) {
      await userEvent.click(segment);
      await userEvent.keyboard("{Backspace}{Backspace}{Backspace}{Backspace}");
    }
    await userEvent.click(getByRole("button", { name: /submit/i }));

    expect(onSubmit.mock.calls[0][0].formData.due).toBeUndefined();
  });
});
