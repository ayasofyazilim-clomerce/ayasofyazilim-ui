import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { RJSFSchema, UiSchema } from "@rjsf/utils";
import { SchemaForm } from "../custom/schema-form";

/**
 * The email, password and url widgets against RJSF's widget contract:
 * - they read `readOnly`, but RJSF passes `readonly`, so a read-only form left
 *   them editable;
 * - they kept their own copy of the value, so a new seed (or reset) never
 *   reached them;
 * - email sent "" when cleared instead of the emptyValue, so a cleared
 *   required email passed validation.
 */
const schema: RJSFSchema = {
  type: "object",
  required: ["email"],
  properties: {
    email: { type: "string", title: "Email" },
    password: { type: "string", title: "Password" },
    site: { type: "string", title: "Site" },
  },
};

const uiSchema: UiSchema = {
  email: { "ui:widget": "email" },
  password: { "ui:widget": "password" },
  site: { "ui:widget": "url" },
};

const seed = { email: "ada@example.com", password: "s3cret", site: "a.io" };

function input(id: string) {
  const el = document.querySelector<HTMLInputElement>(`#root_${id}`);
  if (!el) throw new Error(`${id} not rendered`);
  return el;
}

describe("SchemaForm text widgets", () => {
  it.each(["email", "password", "site"])(
    "makes %s read-only on a readonly form",
    (id) => {
      render(
        <SchemaForm schema={schema} uiSchema={uiSchema} formData={seed} readonly />
      );
      expect(input(id)).toHaveAttribute("readonly");
    }
  );

  it.each(["email", "password", "site"])(
    "shows a new seed in %s",
    (id) => {
      const { rerender } = render(
        <SchemaForm schema={schema} uiSchema={uiSchema} formData={seed} />
      );
      const next = { email: "bob@example.com", password: "n3w", site: "b.io" };
      rerender(
        <SchemaForm schema={schema} uiSchema={uiSchema} formData={next} />
      );
      expect(input(id).value).toBe(next[id as keyof typeof next]);
    }
  );

  it("treats a cleared required email as missing", async () => {
    const onSubmit = jest.fn();
    render(
      <SchemaForm
        schema={schema}
        uiSchema={uiSchema}
        formData={seed}
        onSubmit={onSubmit}
      />
    );

    await userEvent.clear(input("email"));
    await userEvent.click(screen.getByRole("button", { name: /submit/i }));

    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("passes onFocus and onBlur through with the field id", async () => {
    const onFocus = jest.fn();
    const onBlur = jest.fn();
    render(
      <SchemaForm
        schema={schema}
        uiSchema={uiSchema}
        formData={seed}
        onFocus={onFocus}
        onBlur={onBlur}
      />
    );

    await userEvent.click(input("email"));
    await userEvent.click(input("site"));

    expect(onFocus).toHaveBeenCalledWith("root_email", "ada@example.com");
    expect(onBlur).toHaveBeenCalledWith("root_email", "ada@example.com");
    expect(onFocus).toHaveBeenCalledWith("root_site", "a.io");
  });
});
