import { render, screen } from "@testing-library/react";
import type { RJSFSchema } from "@rjsf/utils";
import { TreeItemLabel } from "../custom/tree";
import { CustomComboboxWidget, SchemaForm } from "../custom/schema-form";

const classTokens = (el: Element | null) =>
  (el?.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);

beforeAll(() => {
  window.matchMedia ||= ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  })) as unknown as typeof window.matchMedia;
});

describe("theme token classes", () => {
  it("tree search matches keep a visible tint that follows the link token", () => {
    const item = { isFolder: () => false, getItemName: () => "Alpha" };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    render(<TreeItemLabel item={item as any} />);
    const tokens = classTokens(screen.getByText("Alpha"));
    expect(tokens).toContain("in-data-[search-match=true]:bg-link/20!");
    expect(tokens).not.toContain("in-data-[search-match=true]:bg-primary/10!");
  });

  it("schema-form combobox trigger keeps the background on hover", () => {
    const schema: RJSFSchema = {
      type: "object",
      properties: { one: { type: "string", title: "One" } },
    };
    const widget = CustomComboboxWidget<{ id: string; name: string }>({
      languageData: {
        "Select.Placeholder": "Search",
        "Select.ResultLabel": "Results",
        "Select.EmptyValue": "Choose",
      },
      selectIdentifier: "id",
      selectLabel: "name",
      list: [{ id: "a", name: "Alpha" }],
    });
    render(
      <SchemaForm
        schema={schema}
        widgets={{ One: widget }}
        uiSchema={{ one: { "ui:widget": "One" } }}
      />,
    );
    const trigger = screen.getByTestId("root_one");
    const tokens = classTokens(trigger);
    expect(tokens).toContain("hover:bg-background");
    expect(tokens).not.toContain("hover:bg-accent");
  });
});
