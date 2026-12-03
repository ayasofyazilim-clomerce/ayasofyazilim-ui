import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { RJSFSchema } from "@rjsf/utils";
import {
  LEGACY_STRIP_SCHEMA_KEYS,
  SchemaForm,
} from "../custom/schema-form";

/**
 * SchemaForm used to delete every `additionalProperties` and `extraProperties`
 * key from the schema, at any depth, before RJSF saw it. That made
 * `additionalProperties` forms impossible and silently switched off
 * `additionalProperties: false`. It now passes the schema through as RJSF
 * does; `stripSchemaKeys` opts back into the old stripping.
 */
const closedSchema: RJSFSchema = {
  type: "object",
  additionalProperties: false,
  properties: { name: { type: "string", title: "Name" } },
};

const mapSchema: RJSFSchema = {
  type: "object",
  properties: {
    labels: {
      type: "object",
      title: "Labels",
      additionalProperties: { type: "string" },
    },
  },
};

describe("SchemaForm schema stripping", () => {
  it("keeps additionalProperties: false, so extra keys fail validation", async () => {
    const onSubmit = jest.fn();
    const onError = jest.fn();
    render(
      <SchemaForm
        schema={closedSchema}
        formData={{ name: "a", extra: 1 } as never}
        onSubmit={onSubmit}
        onError={onError}
      />
    );

    await userEvent.click(screen.getByRole("button", { name: /submit/i }));

    expect(onSubmit).not.toHaveBeenCalled();
    expect(onError.mock.calls[0][0]).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: "additionalProperties" }),
      ])
    );
  });

  it("renders an additionalProperties object with an add button", () => {
    const { container } = render(<SchemaForm schema={mapSchema} />);
    expect(container.querySelector("#root_labels__add")).not.toBeNull();
  });

  it("adds, renames and submits an additional property", async () => {
    const onSubmit = jest.fn();
    const { container } = render(
      <SchemaForm
        schema={mapSchema}
        formData={{ labels: { color: "red" } }}
        onSubmit={onSubmit}
      />
    );
    const key = container.querySelector<HTMLInputElement>(
      "#root_labels_color-key"
    );
    expect(key).not.toBeNull();

    await userEvent.clear(key!);
    await userEvent.type(key!, "tone");
    await userEvent.tab();
    await userEvent.click(screen.getByRole("button", { name: /submit/i }));

    expect(onSubmit.mock.calls[0][0].formData).toEqual({
      labels: { tone: "red" },
    });
  });

  it("restores the old stripping with LEGACY_STRIP_SCHEMA_KEYS", async () => {
    const onSubmit = jest.fn();
    const { container } = render(
      <SchemaForm
        schema={{
          ...closedSchema,
          properties: {
            ...closedSchema.properties,
            extraProperties: { type: "object", additionalProperties: {} },
          },
        }}
        formData={{ name: "a", extra: 1 } as never}
        stripSchemaKeys={LEGACY_STRIP_SCHEMA_KEYS}
        uiSchema={{ "ui:order": ["name"] }}
        onSubmit={onSubmit}
      />
    );
    expect(container.querySelector("[id^=root_extraProperties]")).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: /submit/i }));

    expect(onSubmit).toHaveBeenCalled();
    expect(onSubmit.mock.calls[0][0].formData).toEqual({ name: "a", extra: 1 });
  });
});
