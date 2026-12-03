import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { RJSFSchema } from "@rjsf/utils";
import { PhoneInput } from "../custom/phone-input";
import { SchemaForm } from "../custom/schema-form";

/**
 * - `phone-with-parse` handed RJSF's onChange the `{ value, parsed }` object,
 *   so a string field stored an object (and failed `type: "string"`).
 * - PhoneInput read its value once, so a new seed or a reset never showed.
 */
const schema: RJSFSchema = {
  type: "object",
  properties: { tel: { type: "string", title: "Phone" } },
};

function telInput(container: HTMLElement) {
  return container.querySelector<HTMLInputElement>("input#root_tel")!;
}

describe("SchemaForm phone-with-parse widget", () => {
  it("stores the number as a string and hands the parsed number to ui:options.onParsedChange", async () => {
    const onSubmit = jest.fn();
    const onParsedChange = jest.fn();
    const { container } = render(
      <SchemaForm
        schema={schema}
        onSubmit={onSubmit}
        uiSchema={{
          tel: { "ui:widget": "phone-with-parse", "ui:options": { onParsedChange } },
        }}
      />
    );
    const input = telInput(container);
    await userEvent.clear(input);
    // one paste rather than 13 keystrokes, each re-rendering the form
    await userEvent.paste("+442071838750");
    await userEvent.click(screen.getByRole("button", { name: /submit/i }));

    expect(onSubmit).toHaveBeenCalled();
    expect(onSubmit.mock.calls[0][0].formData.tel).toBe("+442071838750");
    const parsed = onParsedChange.mock.calls.at(-1)?.[0];
    expect(parsed?.country).toBe("GB");
    expect(parsed?.nationalNumber).toBe("2071838750");
  });
});

describe.each(["phone", "phone-with-parse"])("SchemaForm %s widget", (widget) => {
  it("shows a new seed", () => {
    const uiSchema = { tel: { "ui:widget": widget } };
    const { container, rerender } = render(
      <SchemaForm
        schema={schema}
        uiSchema={uiSchema}
        formData={{ tel: "+14155552671" }}
      />
    );
    expect(telInput(container).value.replace(/\s/g, "")).toBe("+14155552671");

    rerender(
      <SchemaForm
        schema={schema}
        uiSchema={uiSchema}
        formData={{ tel: "+442071838750" }}
      />
    );
    expect(telInput(container).value.replace(/\s/g, "")).toBe("+442071838750");
  });
});

describe("PhoneInput", () => {
  it("follows its value prop", () => {
    const { container, rerender } = render(
      <PhoneInput id="tel" value="+14155552671" />
    );
    const input = () => container.querySelector<HTMLInputElement>("input#tel")!;
    expect(input().value.replace(/\s/g, "")).toBe("+14155552671");

    rerender(<PhoneInput id="tel" value="+442071838750" />);
    expect(input().value.replace(/\s/g, "")).toBe("+442071838750");

    rerender(<PhoneInput id="tel" value={undefined} />);
    expect(input().value.replace(/\s/g, "")).toBe("+1");
  });

  it("keeps the user's typing when the value prop does not change", async () => {
    const { container } = render(<PhoneInput id="tel" />);
    const input = container.querySelector<HTMLInputElement>("input#tel")!;
    await userEvent.clear(input);
    await userEvent.paste("+442071838750");
    expect(input.value.replace(/\s/g, "")).toBe("+442071838750");
  });
});
