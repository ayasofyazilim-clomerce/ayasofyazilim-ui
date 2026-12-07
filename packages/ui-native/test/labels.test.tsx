/**
 * Text comes in as props: every button and label of the native theme goes
 * through RJSF's translateString, with RJSF's English strings by default.
 */
import { render, screen } from "@testing-library/react-native";
import {
  englishStringTranslator,
  TranslatableString,
  type RJSFSchema,
} from "@rjsf/utils";
import { NativeSchemaForm } from "../src/schema-form";

const schema: RJSFSchema = {
  type: "object",
  properties: {
    items: { type: "array", items: { type: "string" } },
  },
};

function textOf(testID: string) {
  const collect = (node: unknown): string => {
    if (typeof node === "string") return node;
    const n = node as { children?: unknown[] };
    return (n.children ?? []).map(collect).join("");
  };
  return collect(screen.getByTestId(testID));
}

it("uses RJSF's English strings by default", () => {
  render(<NativeSchemaForm schema={schema} formData={{ items: ["a"] }} />);
  expect(textOf("root_items__add")).toBe("Add Item");
  expect(textOf("root_items_0__remove")).toBe("Remove");
  expect(textOf("submit")).toBe("Submit");
});

it("uses the app's strings passed through translateString", () => {
  const own: Partial<Record<TranslatableString, string>> = {
    [TranslatableString.AddItemButton]: "Kişi ekle",
    [TranslatableString.RemoveButton]: "Kaldır",
  };
  render(
    <NativeSchemaForm
      schema={schema}
      formData={{ items: ["a"] }}
      uiSchema={{ "ui:submitButtonOptions": { submitText: "Gönder" } }}
      translateString={(text, params) =>
        own[text] ?? englishStringTranslator(text, params)
      }
    />
  );
  expect(textOf("root_items__add")).toBe("Kişi ekle");
  expect(textOf("root_items_0__remove")).toBe("Kaldır");
  expect(textOf("submit")).toBe("Gönder");
});
