import { StrictMode, useState, type ReactNode } from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { RJSFSchema } from "@rjsf/utils";
import { SchemaForm, type SchemaFormServerError } from "../custom/schema-form";
// The date widget loads this on demand, which can outlast a test's timeout.
import "../custom/date-picker";

/**
 * The date picker keeps its own state and is mounted anew when the form's value
 * changes from outside. The user's own edit of a field with a server error must
 * not look like that: it would take the focus out of the box mid-typing.
 */
const schema: RJSFSchema = {
  type: "object",
  properties: {
    name: { type: "string", title: "Name" },
    due: { type: "string", format: "date", title: "Due" },
    at: { type: "string", format: "date-time", title: "At" },
  },
};
type Data = { name?: string; due?: string; at?: string };
const seed: Data = { due: "2026-12-31", at: "2026-12-31T10:30:00.000Z" };

const rejected = (member: string): SchemaFormServerError[] => [
  { message: "Not a working day.", members: [member] },
];

function Controlled({ errors }: { errors: SchemaFormServerError[] }) {
  const [data, setData] = useState<Data>(seed);
  return (
    <SchemaForm<Data>
      schema={schema}
      formData={data}
      onChange={({ formData }) => setData(formData ?? {})}
      serverErrors={errors}
    />
  );
}
const seeded = (errors: SchemaFormServerError[]) => (
  <SchemaForm<Data> schema={schema} formData={seed} serverErrors={errors} />
);
const strict = (node: ReactNode) => <StrictMode>{node}</StrictMode>;

const box = (id: string) => document.getElementById(`root_${id}`)!;
const month = (id: string) =>
  box(id).querySelector<HTMLElement>('[data-type="month"]')!;
const message = () => screen.queryByText("Not a working day.");

describe.each([
  ["a form with formData", seeded],
  ["StrictMode", (e: SchemaFormServerError[]) => strict(seeded(e))],
  ["a controlled form", (e: SchemaFormServerError[]) => <Controlled errors={e} />],
  [
    "a form without formData",
    (e: SchemaFormServerError[]) => (
      <SchemaForm<Data>
        schema={{
          ...schema,
          properties: {
            ...schema.properties,
            due: { type: "string", format: "date", default: seed.due },
            at: { type: "string", format: "date-time", default: seed.at },
          },
        }}
        serverErrors={e}
      />
    ),
  ],
] as const)("typing in a date field with a server error: %s", (_name, form) => {
  it.each(["due", "at"])("keeps the picker of %s and its focus", async (id) => {
    const user = userEvent.setup();
    render(form(rejected(id)));
    await waitFor(() => expect(month(id)).toBeTruthy());
    await act(async () => {});
    expect(message()).toBeInTheDocument();
    const before = box(id);

    await user.click(month(id));
    await user.keyboard("1");
    await user.keyboard("0");

    expect(message()).not.toBeInTheDocument();
    expect(box(id)).toBe(before);
    expect(before).toContainElement(document.activeElement as HTMLElement);
    expect(month(id)).toHaveTextContent("10");
  });
});

describe("around that fix", () => {
  it.each([false, true, "onBlur"] as const)(
    "tells the app without the error that the edit cleared (liveValidate: %s)",
    async (liveValidate) => {
      const user = userEvent.setup();
      const onChange = jest.fn();
      render(
        <SchemaForm<Data>
          schema={schema}
          formData={seed}
          liveValidate={liveValidate}
          serverErrors={rejected("due")}
          onChange={onChange}
        />
      );
      await waitFor(() => expect(month("due")).toBeTruthy());
      await act(async () => {});
      onChange.mockClear();

      await user.click(month("due"));
      await user.keyboard("1");

      expect(onChange).toHaveBeenCalledTimes(1);
      expect(onChange.mock.calls[0][0]).toMatchObject({
        formData: { due: "2026-01-31" },
        errors: [],
        errorSchema: {},
      });
    }
  );

  it("shows the date the app makes of the new one", async () => {
    const user = userEvent.setup();
    function Moving() {
      const [data, setData] = useState<Data>(seed);
      return (
        <SchemaForm<Data>
          schema={schema}
          formData={data}
          serverErrors={rejected("due")}
          onChange={() => setData({ ...seed, due: "2026-06-15" })}
        />
      );
    }
    render(<Moving />);
    await waitFor(() => expect(month("due")).toBeTruthy());
    await act(async () => {});

    await user.click(month("due"));
    await user.keyboard("1");

    await waitFor(() => expect(month("due")).toHaveTextContent("06"));
  });

  it("still takes a value the app sets", async () => {
    const { rerender } = render(seeded(rejected("due")));
    await waitFor(() => expect(month("due")).toBeTruthy());
    rerender(
      <SchemaForm<Data>
        schema={schema}
        formData={{ ...seed, due: "2026-03-05" }}
        serverErrors={rejected("due")}
      />
    );
    await waitFor(() => expect(month("due")).toHaveTextContent("03"));
  });
});
