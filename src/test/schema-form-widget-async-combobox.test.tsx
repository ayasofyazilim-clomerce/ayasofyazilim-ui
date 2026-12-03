import { render, screen, waitFor } from "@testing-library/react";
import type { RJSFSchema } from "@rjsf/utils";
import { AsyncComboboxWidget, SchemaForm } from "../custom/schema-form";

/**
 * AsyncComboboxWidget resolved saved ids only through `fetchAction("")`, the
 * first page of results, so a saved id outside that page showed as nothing
 * selected. An optional `resolveAction(ids)` now looks the saved ids up;
 * without it the widget falls back to the first page, as before.
 */
type Item = { id: string; name: string };
const firstPage: Item[] = [{ id: "a", name: "Alpha" }];
const all: Item[] = [...firstPage, { id: "z", name: "Zeta" }];
const languageData = {
  "Select.Placeholder": "Search",
  "Select.ResultLabel": "Results",
  "Select.EmptyValue": "Choose",
};

const schema: RJSFSchema = {
  type: "object",
  properties: {
    one: { type: "string", title: "One" },
    many: { type: "array", title: "Many", items: { type: "string" } },
  },
};

function renderForm(
  formData: Record<string, unknown>,
  resolveAction?: (ids: string[]) => Promise<Item[]>
) {
  const fetchAction = jest.fn(async (search: string) =>
    search ? all.filter((i) => i.name.includes(search)) : firstPage
  );
  const widgets = {
    One: AsyncComboboxWidget<Item>({
      languageData,
      selectIdentifier: "id",
      selectLabel: "name",
      fetchAction,
      resolveAction,
    }),
    Many: AsyncComboboxWidget<Item>({
      languageData,
      selectIdentifier: "id",
      selectLabel: "name",
      fetchAction,
      resolveAction,
      multiple: true,
    }),
  };
  render(
    <SchemaForm
      schema={schema}
      formData={formData}
      widgets={widgets}
      uiSchema={{ one: { "ui:widget": "One" }, many: { "ui:widget": "Many" } }}
    />
  );
  return { fetchAction };
}

describe("AsyncComboboxWidget", () => {
  it("resolves a saved id outside the first page through resolveAction", async () => {
    const resolveAction = jest.fn(async (ids: string[]) =>
      all.filter((i) => ids.includes(i.id))
    );
    renderForm({ one: "z" }, resolveAction);
    expect(await screen.findByText("Zeta")).toBeInTheDocument();
    expect(resolveAction).toHaveBeenCalledWith(["z"]);
  });

  it("resolves a multi-select's saved ids in one call", async () => {
    const resolveAction = jest.fn(async (ids: string[]) =>
      all.filter((i) => ids.includes(i.id))
    );
    renderForm({ many: ["a", "z"] }, resolveAction);
    expect(await screen.findByText("Zeta")).toBeInTheDocument();
    expect(screen.getByText("Alpha")).toBeInTheDocument();
    expect(resolveAction).toHaveBeenCalledWith(["a", "z"]);
  });

  it("falls back to the first page without resolveAction", async () => {
    const { fetchAction } = renderForm({ one: "a" });
    expect(await screen.findByText("Alpha")).toBeInTheDocument();
    await waitFor(() => expect(fetchAction).toHaveBeenCalledWith(""));
  });
});
