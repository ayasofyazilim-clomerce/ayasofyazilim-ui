/**
 * The text-like widgets, the switch and the templates on the Reusables
 * primitives: keyboards, label links for screen readers, the array item
 * toolbar and the error list, with RJSF's English strings or the app's.
 */
import {
  englishStringTranslator,
  TranslatableString,
  type RJSFSchema,
} from "@rjsf/utils";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { createRef } from "react";
import {
  NativeSchemaForm,
  standInSubmitEvent,
  type NativeSchemaFormHandle,
} from "../src/schema-form";

const settle = () =>
  act(async () => {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  });

function textOf(testID: string) {
  const collect = (node: unknown): string => {
    if (typeof node === "string") return node;
    const n = node as { children?: unknown[] };
    return (n.children ?? []).map(collect).join("");
  };
  return collect(screen.getByTestId(testID));
}

describe("text-like widgets", () => {
  const schema: RJSFSchema = {
    type: "object",
    properties: {
      name: { type: "string", title: "Name" },
      email: { type: "string", title: "Email", format: "email" },
      site: { type: "string", title: "Site" },
      secret: { type: "string", title: "Secret" },
      age: { type: "integer", title: "Age" },
      notes: { type: "string", title: "Notes" },
      code: { type: "string" },
    },
  };
  const uiSchema = {
    site: { "ui:widget": "url" },
    secret: { "ui:widget": "password" },
    age: { "ui:widget": "updown" },
    notes: { "ui:widget": "textarea" },
    code: { "ui:autocomplete": "one-time-code" },
  };

  it("picks the keyboard and text entry from the widget", () => {
    render(<NativeSchemaForm schema={schema} uiSchema={uiSchema} />);
    const props = (id: string) => screen.getByTestId(id).props;
    expect(props("root_name").keyboardType).toBe("default");
    expect(props("root_name").multiline).toBeFalsy();
    expect(props("root_email")).toMatchObject({
      keyboardType: "email-address",
      autoCapitalize: "none",
      autoCorrect: false,
      autoComplete: "email",
    });
    expect(props("root_site")).toMatchObject({ keyboardType: "url", autoCapitalize: "none" });
    expect(props("root_secret")).toMatchObject({
      secureTextEntry: true,
      autoComplete: "password",
    });
    expect(props("root_age").keyboardType).toBe("numeric");
    expect(props("root_notes")).toMatchObject({
      multiline: true,
      textAlignVertical: "top",
    });
    expect(props("root_code").autoComplete).toBe("one-time-code");
  });

  it("names each input after its label, for screen readers", () => {
    render(<NativeSchemaForm schema={schema} uiSchema={uiSchema} />);
    expect(screen.getByTestId("root_name").props["aria-labelledby"]).toBe(
      "root_name_label"
    );
    expect(screen.getByTestId("root_name_label").props.nativeID).toBe(
      "root_name_label"
    );
  });

  it("falls back to the label text when the label is hidden", () => {
    render(
      <NativeSchemaForm
        schema={schema}
        uiSchema={{ ...uiSchema, name: { "ui:label": false } }}
      />
    );
    expect(screen.queryByTestId("root_name_label")).toBeNull();
    expect(screen.getByTestId("root_name").props["aria-label"]).toBe("Name");
  });

  it("marks an input with errors and shows them", async () => {
    const ref = createRef<NativeSchemaFormHandle>();
    render(
      <NativeSchemaForm
        formRef={ref}
        schema={{ ...schema, required: ["name"] }}
        uiSchema={uiSchema}
        onError={() => {}}
      />
    );
    await act(async () => {
      ref.current!.onSubmit(standInSubmitEvent());
    });
    expect(screen.getByTestId("root_name__error").props.role).toBe("alert");
    // no CSS registered here, so the classes are still visible: the
    // destructive border replaces the input border
    const classes = screen.getByTestId("root_name").props.className.split(" ");
    expect(classes).toContain("border-destructive");
    expect(classes).not.toContain("border-input");
  });
});

describe("switch", () => {
  const schema: RJSFSchema = {
    type: "object",
    properties: { newsletter: { type: "boolean", title: "Newsletter" } },
  };

  it("toggles from the switch and from its label", async () => {
    const onChange = jest.fn();
    render(
      <NativeSchemaForm
        schema={schema}
        uiSchema={{ newsletter: { "ui:widget": "switch" } }}
        onChange={onChange}
      />
    );
    const toggle = screen.getByTestId("root_newsletter");
    expect(toggle.props.role).toBe("switch");
    expect(toggle.props["aria-labelledby"]).toBe("root_newsletter_label");
    fireEvent.press(toggle);
    await settle();
    expect(onChange.mock.lastCall?.[0].formData).toEqual({ newsletter: true });
    fireEvent.press(screen.getByTestId("root_newsletter_label"));
    await settle();
    expect(onChange.mock.lastCall?.[0].formData).toEqual({ newsletter: false });
  });

  it("does not toggle when read-only", async () => {
    const onChange = jest.fn();
    render(
      <NativeSchemaForm
        schema={schema}
        uiSchema={{ newsletter: { "ui:widget": "switch", "ui:readonly": true } }}
        formData={{ newsletter: true }}
        onChange={onChange}
      />
    );
    fireEvent.press(screen.getByTestId("root_newsletter"));
    fireEvent.press(screen.getByTestId("root_newsletter_label"));
    await settle();
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByTestId("root_newsletter").props.accessibilityState).toMatchObject({
      checked: true,
      disabled: true,
    });
  });
});

describe("array item toolbar", () => {
  const schema: RJSFSchema = {
    type: "object",
    properties: { tags: { type: "array", items: { type: "string" } } },
  };

  it("moves, copies and removes items with RJSF's English labels", async () => {
    const onChange = jest.fn();
    render(
      <NativeSchemaForm
        schema={schema}
        uiSchema={{ tags: { "ui:options": { copyable: true } } }}
        formData={{ tags: ["a", "b"] }}
        onChange={onChange}
      />
    );
    expect(textOf("root_tags_0__moveUp")).toBe("Move up");
    expect(textOf("root_tags_0__moveDown")).toBe("Move down");
    expect(textOf("root_tags_0__copy")).toBe("Copy");
    expect(textOf("root_tags_0__remove")).toBe("Remove");
    // the first item cannot move up, the last cannot move down
    expect(screen.getByTestId("root_tags_0__moveUp").props.accessibilityState).toMatchObject({
      disabled: true,
    });
    expect(screen.getByTestId("root_tags_1__moveDown").props.accessibilityState).toMatchObject({
      disabled: true,
    });

    fireEvent.press(screen.getByTestId("root_tags_0__moveDown"));
    await settle();
    expect(onChange.mock.lastCall?.[0].formData).toEqual({ tags: ["b", "a"] });

    fireEvent.press(screen.getByTestId("root_tags_0__copy"));
    await settle();
    expect(onChange.mock.lastCall?.[0].formData).toEqual({ tags: ["b", "b", "a"] });

    fireEvent.press(screen.getByTestId("root_tags_2__remove"));
    await settle();
    expect(onChange.mock.lastCall?.[0].formData).toEqual({ tags: ["b", "b"] });
  });

  it("uses the app's strings for the toolbar", () => {
    const own: Partial<Record<TranslatableString, string>> = {
      [TranslatableString.MoveUpButton]: "Yukarı",
      [TranslatableString.MoveDownButton]: "Aşağı",
      [TranslatableString.CopyButton]: "Kopyala",
    };
    render(
      <NativeSchemaForm
        schema={schema}
        uiSchema={{ tags: { "ui:options": { copyable: true } } }}
        formData={{ tags: ["a", "b"] }}
        translateString={(text, params) => own[text] ?? englishStringTranslator(text, params)}
      />
    );
    expect(textOf("root_tags_0__moveUp")).toBe("Yukarı");
    expect(textOf("root_tags_0__moveDown")).toBe("Aşağı");
    expect(textOf("root_tags_0__copy")).toBe("Kopyala");
  });

  it("shows no move buttons when the array is not orderable", () => {
    render(
      <NativeSchemaForm
        schema={schema}
        uiSchema={{ tags: { "ui:options": { orderable: false } } }}
        formData={{ tags: ["a", "b"] }}
      />
    );
    expect(screen.queryByTestId("root_tags_0__moveUp")).toBeNull();
    expect(screen.getByTestId("root_tags_0__remove")).toBeTruthy();
  });
});

describe("error list", () => {
  const schema: RJSFSchema = {
    type: "object",
    required: ["name"],
    properties: { name: { type: "string", title: "Name" } },
  };

  async function submitEmpty(extra: Record<string, unknown> = {}) {
    const ref = createRef<NativeSchemaFormHandle>();
    render(
      <NativeSchemaForm
        formRef={ref}
        schema={schema}
        onError={() => {}}
        {...extra}
      />
    );
    await act(async () => {
      ref.current!.onSubmit(standInSubmitEvent());
    });
  }

  it("is off by default, as on the web", async () => {
    await submitEmpty();
    expect(screen.queryByTestId("error-list")).toBeNull();
  });

  it("lists the errors under RJSF's label when an app turns it on", async () => {
    await submitEmpty({ showErrorList: "top" });
    expect(textOf("error-list")).toMatch(/^Errors.*required.*Name/);
  });

  it("uses the app's label", async () => {
    await submitEmpty({
      showErrorList: "top",
      translateString: (text: TranslatableString, params?: string[]) =>
        text === TranslatableString.ErrorsLabel ? "Hatalar" : englishStringTranslator(text, params),
    });
    expect(textOf("error-list")).toMatch(/^Hatalar/);
  });
});
