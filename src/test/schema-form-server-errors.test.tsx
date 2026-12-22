import {
  Activity,
  type ComponentType,
  createRef,
  memo,
  StrictMode,
  useEffect,
  useState,
} from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { customizeValidator } from "@rjsf/validator-ajv8";
import type Form from "@rjsf/core";
import { getDefaultRegistry } from "@rjsf/core";
import type {
  ErrorSchema,
  FieldProps,
  FieldTemplateProps,
  RJSFSchema,
  WidgetProps,
} from "@rjsf/utils";
import {
  SchemaForm,
  type SchemaFormProps,
  type SchemaFormServerError,
} from "../custom/schema-form";
// The date widget loads this on demand, which can outlast a test's timeout.
import "../custom/date-picker";

/**
 * `serverErrors`: what the backend rejected in the last submit, shown on the
 * fields through RJSF's `extraErrors`, with a line above the form.
 */
const schema: RJSFSchema = {
  type: "object",
  properties: {
    email: { type: "string", title: "Email" },
    name: { type: "string", title: "Name" },
    company: {
      type: "object",
      title: "Company",
      properties: {
        registerNumber: { type: "string", title: "Register number" },
      },
    },
    items: {
      type: "array",
      title: "Items",
      items: {
        type: "object",
        properties: {
          name: { type: "string", title: "Item name" },
          size: { type: "string", title: "Item size" },
        },
      },
    },
  },
};

const summary = () => screen.queryByRole("alert");
/** The errors have found their fields: changes from now on are quiet. */
const settle = () => act(async () => {});
const field = (id: string) =>
  document.getElementById(`root_${id}`) as HTMLInputElement;
/** The messages under a field. */
const errorsOf = (id: string) =>
  Array.from(
    document.getElementById(`root_${id}__error`)?.children ?? [],
    (node) => node.textContent
  );
const isMarked = (id: string) =>
  field(id).className.split(" ").includes("border-destructive");
const type = (id: string, value: string) =>
  fireEvent.change(field(id), { target: { value } });
const click = (id: string) =>
  fireEvent.click(document.getElementById(`root_${id}`)!);
const submit = () =>
  fireEvent.click(screen.getByRole("button", { name: "Submit" }));

const taken: SchemaFormServerError = {
  message: "This email is taken.",
  members: ["email"],
};

describe("SchemaForm serverErrors", () => {
  it("shows each message under its field, marks it, and keeps what was typed", () => {
    const { rerender } = render(<SchemaForm schema={schema} />);
    type("email", "a@example.com");
    type("name", "Ada");
    rerender(<SchemaForm schema={schema} serverErrors={[taken]} />);

    expect(errorsOf("email")).toEqual(["This email is taken."]);
    expect(isMarked("email")).toBe(true);
    expect(isMarked("name")).toBe(false);
    expect(field("email")).toHaveValue("a@example.com");
    expect(field("name")).toHaveValue("Ada");
    expect(field("email")).toHaveAccessibleDescription(
      expect.stringContaining("This email is taken.")
    );
  });

  it("maps a nested 400 body: ABP's casing, an index, several and unknown members", () => {
    // Made up, in the shape ABP answers with.
    const body = {
      error: {
        code: null,
        message: "Your request is not valid!",
        details: "The following errors were detected during validation.",
        data: {},
        validationErrors: [
          {
            message: "The field RegisterNumber must have 10 digits.",
            members: ["company.RegisterNumber"],
          },
          { message: "The Name field is required.", members: ["items[1].Name"] },
          {
            message: "Email and name do not belong together.",
            members: ["email", "name"],
          },
          { message: "The Region field is required.", members: ["region"] },
          { message: "The order is closed.", members: [] },
        ],
      },
    };
    render(
      <SchemaForm
        schema={schema}
        formData={{ items: [{ name: "a" }, { name: "" }] }}
        serverErrors={body.error.validationErrors}
      />
    );

    expect(errorsOf("company_registerNumber")).toEqual([
      "The field RegisterNumber must have 10 digits.",
    ]);
    expect(errorsOf("items_0_name")).toEqual([]);
    expect(errorsOf("items_1_name")).toEqual(["The Name field is required."]);
    expect(errorsOf("email")).toEqual([
      "Email and name do not belong together.",
    ]);
    expect(errorsOf("name")).toEqual([
      "Email and name do not belong together.",
    ]);
    // Four fields, from three of the messages.
    expect(summary()).toHaveTextContent(
      "Couldn't save. Check the 4 marked fields."
    );
    expect(
      within(summary()!)
        .getAllByRole("listitem")
        .map((item) => item.textContent)
    ).toEqual(["The Region field is required.", "The order is closed."]);
  });

  it("accepts a leading $. and missing members", () => {
    render(
      <SchemaForm
        schema={schema}
        serverErrors={[
          { message: "Bad email", members: ["$.email"] },
          { message: "No members" },
          { message: "Null members", members: null },
        ]}
      />
    );
    expect(errorsOf("email")).toEqual(["Bad email"]);
    expect(within(summary()!).getAllByRole("listitem")).toHaveLength(2);
  });

  it.each(["", "  ", null, undefined])(
    "marks and lists nothing for the message %j, but says the save failed",
    (message) => {
      const { rerender } = render(
        <SchemaForm
          schema={schema}
          serverErrors={[{ message, members: ["email"] }]}
        />
      );
      expect(summary()?.textContent).toBe("Couldn't save.");
      expect(isMarked("email")).toBe(false);
      rerender(
        <SchemaForm
          schema={schema}
          serverErrors={[
            { message, members: ["email"] },
            { message: "No name", members: ["name"] },
          ]}
        />
      );
      expect(summary()).toHaveTextContent("Check the marked field.");
      type("name", "b");
      expect(summary()).toBeNull();
    }
  );

  it("takes what a generated client has: null, and errors without a text", () => {
    type Response = {
      validationErrors?:
        | { message?: string | null; members?: string[] | null }[]
        | null;
    };
    const response: Response = { validationErrors: null };
    // Compiles without a cast: `pnpm type-check` covers this file.
    const { rerender } = render(
      <SchemaForm schema={schema} serverErrors={response.validationErrors} />
    );
    expect(summary()).toBeNull();
    const errors: Response["validationErrors"] = [
      { message: "Bad", members: ["email"] },
      { message: null, members: null },
      {},
    ];
    rerender(<SchemaForm schema={schema} serverErrors={errors} />);
    expect(errorsOf("email")).toEqual(["Bad"]);
    // @ts-expect-error a message is a text
    const wrong: SchemaFormProps["serverErrors"] = [{ message: 5 }];
    expect(wrong).toHaveLength(1);
  });

  it.each([
    ["TaxNo", "taxNo"],
    ["Items[0].Name", "items_0_name"],
    ["$.items[0].name", "items_0_name"],
    ["tags[0]", "tags_0"],
    ["items.0.name", null],
    ["/items/0/name", null],
    ["['taxNo']", null],
    ["input.taxNo", null],
  ])("takes the path %s as the docs say", (member, marked) => {
    render(
      <SchemaForm
        schema={{
          type: "object",
          properties: {
            taxNo: { type: "string" },
            items: schema.properties!.items!,
            tags: { type: "array", items: { type: "string" } },
          },
        }}
        formData={{ items: [{}], tags: [""] }}
        serverErrors={[{ message: "Bad", members: [member] }]}
      />
    );
    if (marked) expect(errorsOf(marked)).toEqual(["Bad"]);
    else expect(summary()?.textContent).toBe("Couldn't save.Bad");
  });

  it("takes a map of messages by path, turned into a list as the docs show", () => {
    const errors: Record<string, string[]> = {
      Email: ["Taken.", "Too long."],
      "Items[0].Name": ["The Name field is required."],
    };
    render(
      <SchemaForm
        schema={schema}
        formData={{ items: [{}] }}
        serverErrors={Object.entries(errors).flatMap(([member, messages]) =>
          messages.map((message) => ({ message, members: [member] }))
        )}
      />
    );
    expect(errorsOf("email")).toEqual(["Taken.", "Too long."]);
    expect(errorsOf("items_0_name")).toEqual(["The Name field is required."]);
  });

  it("can be scrolled to in an effect, as the docs show", async () => {
    const scrolled: (string | null)[] = [];
    Element.prototype.scrollIntoView = function () {
      scrolled.push(this.textContent);
    };
    function App() {
      const [serverErrors, setServerErrors] = useState<SchemaFormServerError[]>();
      useEffect(() => {
        requestAnimationFrame(() =>
          document
            .querySelector("[data-testid=schema-form-server-errors]")
            ?.scrollIntoView({ block: "center" })
        );
      }, [serverErrors]);
      return (
        <SchemaForm
          schema={schema}
          serverErrors={serverErrors}
          onSubmit={() => setServerErrors([taken])}
        />
      );
    }
    const nextFrame = () =>
      act(() => new Promise((done) => requestAnimationFrame(done)));
    render(<App />);
    await nextFrame();
    expect(scrolled).toEqual([]);
    submit();
    await nextFrame();
    expect(scrolled).toEqual(["Couldn't save. Check the marked field."]);
    delete (Element.prototype as Partial<Element>).scrollIntoView;
  });

  it("does not throw on a null member or error", () => {
    render(
      <SchemaForm
        schema={schema}
        serverErrors={
          [
            { message: "Odd", members: [null, 5] },
            null,
            { message: "Fine", members: [null, "email"] },
          ] as never
        }
      />
    );
    expect(errorsOf("email")).toEqual(["Fine"]);
    expect(within(summary()!).getAllByRole("listitem")).toHaveLength(1);
  });

  it("marks a date field", async () => {
    render(
      <SchemaForm
        schema={{
          type: "object",
          properties: { day: { type: "string", format: "date", title: "Day" } },
        }}
        serverErrors={[{ message: "Too late", members: ["day"] }]}
      />
    );
    expect(errorsOf("day")).toEqual(["Too late"]);
    await screen.findByRole("group", {}, { timeout: 20_000 });
    expect(document.querySelector(".date-input")).toHaveClass(
      "border-destructive"
    );
  }, 30_000);

  it("prefers the exact case when two keys differ only by case", () => {
    render(
      <SchemaForm
        schema={{
          type: "object",
          properties: {
            code: { type: "string", title: "Lower" },
            Code: { type: "string", title: "Upper" },
          },
        }}
        serverErrors={[{ message: "Bad", members: ["Code"] }]}
      />
    );
    expect(errorsOf("Code")).toEqual(["Bad"]);
    expect(errorsOf("code")).toEqual([]);
  });

  it("lists prototype names as unknown fields and pollutes nothing", () => {
    render(
      <SchemaForm
        schema={schema}
        serverErrors={[
          { message: "one", members: ["__proto__.polluted"] },
          { message: "two", members: ["constructor.prototype.polluted"] },
          { message: "three", members: ["toString"] },
        ]}
      />
    );
    expect(summary()).toHaveTextContent(/^Couldn't save\./);
    expect(within(summary()!).getAllByRole("listitem")).toHaveLength(3);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  describe("fields that do not show an error", () => {
    const listsIt = (props: Partial<SchemaFormProps>) => {
      render(
        <SchemaForm schema={schema} serverErrors={[taken]} {...props} />
      );
      expect(summary()?.textContent).toBe(
        "Couldn't save.This email is taken."
      );
      expect(errorsOf("email")).toEqual([]);
    };

    it("lists one the filter leaves out", () =>
      listsIt({ filter: { type: "exclude", keys: ["email"] } }));
    it("lists a hidden widget", () =>
      listsIt({ uiSchema: { email: { "ui:widget": "hidden" } } }));
    it("lists a field with ui:hideError", () =>
      listsIt({ uiSchema: { email: { "ui:hideError": true } } }));
    it("lists everything when the whole form hides its errors", () =>
      listsIt({ uiSchema: { "ui:hideError": true } }));
    it("lists a field whose own template draws no errors", () =>
      listsIt({
        templates: {
          FieldTemplate: ({ children }: FieldTemplateProps) => (
            <div>{children}</div>
          ),
        },
      }));
    it("lists an error on a whole table row", () => {
      render(
        <SchemaForm
          schema={schema}
          useTableForArrayFields
          formData={{ items: [{ name: "a" }] }}
          serverErrors={[
            { message: "Bad row", members: ["items[0]"] },
            { message: "Bad cell", members: ["items[0].name"] },
          ]}
        />
      );
      expect(errorsOf("items_0_name")).toEqual(["Bad cell"]);
      expect(summary()?.textContent).toBe(
        "Couldn't save. Check the marked field.Bad row"
      );
    });

    it("moves an error to the list when its field is hidden, and back", async () => {
      const dependent: RJSFSchema = {
        type: "object",
        properties: {
          kind: { type: "string", enum: ["fixed", "open"], title: "Kind" },
          months: { type: "string", title: "Months" },
        },
      };
      const ref = createRef<Form>();
      render(
        <SchemaForm
          ref={ref as never}
          schema={dependent}
          formData={{ kind: "fixed" }}
          fieldDependencies={{
            kind: {
              HIDES: [{ when: (v) => v !== "fixed", targets: ["months"] }],
            },
          }}
          serverErrors={[{ message: "Bad months", members: ["months"] }]}
        />
      );
      expect(errorsOf("months")).toEqual(["Bad months"]);
      await act(async () => ref.current!.setFieldValue("kind", "open"));
      expect(field("months")).toBeNull();
      expect(summary()?.textContent).toBe("Couldn't save.Bad months");
      await act(async () => ref.current!.setFieldValue("kind", "fixed"));
      expect(errorsOf("months")).toEqual(["Bad months"]);
      expect(summary()?.textContent).toBe(
        "Couldn't save. Check the marked field."
      );
    });
  });

  describe("the line above the form", () => {
    it("is singular for one field, however many messages it has", () => {
      render(
        <SchemaForm
          schema={schema}
          serverErrors={[taken, { message: "Too long.", members: ["Email"] }]}
        />
      );
      expect(errorsOf("email")).toEqual(["This email is taken.", "Too long."]);
      expect(summary()?.textContent).toBe(
        "Couldn't save. Check the marked field."
      );
    });

    it("counts down in silence as errors clear, and leaves with the last", async () => {
      const { rerender } = render(<SchemaForm schema={schema} />);
      await settle();
      rerender(
        <SchemaForm
          schema={schema}
          serverErrors={[taken, { message: "No name", members: ["name"] }]}
        />
      );
      await settle();
      expect(summary()).toHaveTextContent("Check the 2 marked fields.");
      expect(summary()).not.toHaveAttribute("aria-live");
      type("email", "b");
      expect(summary()).toHaveTextContent("Check the marked field.");
      expect(summary()).toHaveAttribute("aria-live", "off");
      type("name", "b");
      expect(summary()).toBeNull();
    });

    it("stays for the listed errors after every field is edited", () => {
      render(
        <SchemaForm
          schema={schema}
          serverErrors={[taken, { message: "Closed.", members: [] }]}
        />
      );
      type("email", "b");
      expect(summary()?.textContent).toBe("Couldn't save.Closed.");
    });

    it("takes labels as text with {count}, or as a function", () => {
      const errors = [taken, { message: "No name", members: ["name"] }];
      const { rerender } = render(
        <SchemaForm
          schema={schema}
          serverErrors={errors}
          serverErrorLabels={{
            notSaved: undefined,
            checkFields: "{count} alanı düzeltin, kaydedilemedi.",
          }}
        />
      );
      expect(summary()?.textContent).toBe("2 alanı düzeltin, kaydedilemedi.");
      rerender(
        <SchemaForm
          schema={schema}
          serverErrors={errors}
          serverErrorLabels={{ checkFields: (count) => `n=${count}` }}
        />
      );
      expect(summary()?.textContent).toBe("n=2");
      type("email", "b");
      // Not passed, so it keeps its default.
      expect(summary()?.textContent).toBe(
        "Couldn't save. Check the marked field."
      );
    });
  });

  describe("clearing and coming back", () => {
    it("clears an edited field's error only", () => {
      render(
        <SchemaForm
          schema={schema}
          serverErrors={[
            taken,
            { message: "Bad number", members: ["company.registerNumber"] },
          ]}
        />
      );
      type("email", "b");
      expect(errorsOf("email")).toEqual([]);
      expect(isMarked("email")).toBe(false);
      expect(errorsOf("company_registerNumber")).toEqual(["Bad number"]);
    });

    it("clears one field of an error that names two", () => {
      render(
        <SchemaForm
          schema={schema}
          serverErrors={[{ message: "Mismatch", members: ["email", "name"] }]}
        />
      );
      type("email", "b");
      expect(errorsOf("email")).toEqual([]);
      expect(errorsOf("name")).toEqual(["Mismatch"]);
      type("name", "b");
      expect(summary()).toBeNull();
    });

    it("keeps the error when a widget reports the value it already has", () => {
      const Same = ({ value, onChange }: WidgetProps) => (
        <button type="button" onClick={() => onChange(value)}>
          Same
        </button>
      );
      render(
        <SchemaForm
          schema={schema}
          uiSchema={{ email: { "ui:widget": Same } }}
          formData={{ email: "a" }}
          serverErrors={[taken]}
        />
      );
      fireEvent.click(screen.getByText("Same"));
      expect(errorsOf("email")).toEqual(["This email is taken."]);
    });

    it("takes a new array for a new failure, and the same one for the same", () => {
      const form = (serverErrors: SchemaFormServerError[], className = "") => (
        <SchemaForm
          schema={schema}
          className={className}
          serverErrors={serverErrors}
        />
      );
      const errors = [taken];
      const { rerender } = render(form(errors));
      type("email", "b");
      rerender(form(errors, "changed"));
      expect(errorsOf("email")).toEqual([]);
      expect(summary()).toBeNull();
      rerender(form([taken]));
      expect(errorsOf("email")).toEqual(["This email is taken."]);
      expect(summary()).not.toHaveAttribute("aria-live");
    });

    it("keeps an edited error away when the form is hidden and shown again", async () => {
      const errors = [taken, { message: "Too short", members: ["name"] }];
      const form = (mode: "hidden" | "visible") => (
        <Activity mode={mode}>
          <SchemaForm schema={schema} serverErrors={errors} />
        </Activity>
      );
      const { rerender } = render(form("visible"));
      type("email", "b");
      await act(async () => rerender(form("hidden")));
      await act(async () => rerender(form("visible")));
      expect(errorsOf("email")).toEqual([]);
      expect(errorsOf("name")).toEqual(["Too short"]);
    });

    it.each(["state", "inline"])(
      "never loses a repeated failure around a pending state (array %s)",
      async (kind) => {
        let answer: () => void = () => {};
        function App() {
          const [errors, setErrors] = useState<SchemaFormServerError[]>();
          const [isPending, setIsPending] = useState(false);
          return (
            <SchemaForm
              schema={schema}
              disabled={isPending}
              serverErrors={
                kind === "state" ? errors : errors?.map((e) => ({ ...e }))
              }
              onSubmit={() => {
                setIsPending(true);
                answer = () => {
                  setIsPending(false);
                  setErrors([{ ...taken }]);
                };
              }}
            />
          );
        }
        render(<App />);
        const shown = ["This email is taken."];
        submit();
        await act(async () => answer());
        expect(errorsOf("email")).toEqual(shown);
        type("email", "b");
        expect(errorsOf("email")).toEqual([]);
        submit();
        // Saving: an array in state is still the failure that was edited away.
        expect(errorsOf("email")).toEqual(kind === "state" ? [] : shown);
        type("email", "c");
        const before = summary();
        await act(async () => answer());
        expect(errorsOf("email")).toEqual(shown);
        expect(summary()).not.toBe(before);
        expect(summary()).not.toHaveAttribute("aria-live");
      }
    );

    it("shows and announces the same failure again after another submit", () => {
      function App() {
        const [errors, setErrors] = useState<SchemaFormServerError[]>();
        return (
          <SchemaForm
            schema={schema}
            serverErrors={errors}
            onSubmit={() => setErrors([{ ...taken }])}
          />
        );
      }
      render(<App />);
      submit();
      expect(errorsOf("email")).toEqual(["This email is taken."]);
      const first = summary();
      type("email", "b");
      expect(summary()).toBeNull();
      submit();
      expect(errorsOf("email")).toEqual(["This email is taken."]);
      const second = summary();
      submit();
      // A new element each time, or a screen reader says nothing.
      expect(summary()).not.toBe(second);
      expect(second).not.toBe(first);
    });

    it("goes away when the app passes nothing", () => {
      const { rerender } = render(
        <SchemaForm schema={schema} serverErrors={[taken]} />
      );
      rerender(<SchemaForm schema={schema} />);
      expect(summary()).toBeNull();
      expect(errorsOf("email")).toEqual([]);
    });

    it("stays when the app changes the value, also by reset()", () => {
      const ref = createRef<Form>();
      const errors = [taken, { message: "Closed.", members: [] }];
      const form = (formData: object) => (
        <SchemaForm
          ref={ref as never}
          schema={schema}
          formData={formData}
          serverErrors={errors}
        />
      );
      const { rerender } = render(form({ email: "a" }));
      rerender(form({ email: "z" }));
      expect(errorsOf("email")).toEqual(["This email is taken."]);
      act(() => ref.current!.setFieldValue("email", "q"));
      expect(errorsOf("email")).toEqual(["This email is taken."]);
      act(() => ref.current!.reset());
      expect(errorsOf("email")).toEqual(["This email is taken."]);
      expect(summary()).toHaveTextContent("Check the marked field.Closed.");
    });

    it.each([false, true, "onBlur"] as const)(
      "stays when the app leaves out a value that has a default (liveValidate: %s)",
      (liveValidate) => {
        const withDefault: RJSFSchema = {
          type: "object",
          properties: {
            a: { type: "string" },
            kind: { type: "string", default: "K" },
            b: { type: "string" },
          },
        };
        const errors = [
          { message: "Bad", members: ["b"] },
          { message: "Closed.", members: [] },
        ];
        function App() {
          const [data, setData] = useState<object>({ a: "", kind: "x", b: "" });
          return (
            <SchemaForm
              schema={withDefault}
              liveValidate={liveValidate}
              formData={data}
              serverErrors={errors}
              onChange={() => setData({ a: "z", b: "" })}
            />
          );
        }
        render(<App />);
        type("a", "z");
        expect(field("kind")).toHaveValue("K");
        expect(errorsOf("b")).toEqual(["Bad"]);
        expect(summary()).toHaveTextContent(
          "Couldn't save. Check the marked field.Closed."
        );
      }
    );

    it("clears what changed when a widget reports a whole object", () => {
      const company: RJSFSchema = {
        type: "object",
        properties: {
          company: {
            type: "object",
            properties: { no: { type: "string" }, city: { type: "string" } },
          },
        },
      };
      const Lookup = (props: FieldProps) => {
        const ObjectField = getDefaultRegistry().fields
          .ObjectField as ComponentType<FieldProps>;
        return (
          <>
            <ObjectField {...props} />
            <button
              type="button"
              onClick={() =>
                props.onChange({ no: "1", city: "New" }, props.fieldPathId.path)
              }
            >
              Look up
            </button>
          </>
        );
      };
      render(
        <SchemaForm
          schema={company}
          uiSchema={{ company: { "ui:field": Lookup } }}
          formData={{ company: { no: "1", city: "Old" } }}
          serverErrors={[
            { message: "No", members: ["company.no"] },
            { message: "City", members: ["company.city"] },
          ]}
        />
      );
      expect(errorsOf("company_city")).toEqual(["City"]);
      fireEvent.click(screen.getByText("Look up"));
      expect(errorsOf("company_no")).toEqual(["No"]);
      expect(errorsOf("company_city")).toEqual([]);
    });

    it("stays marked after reset() of a form without formData", () => {
      const ref = createRef<Form>();
      render(
        <SchemaForm ref={ref as never} schema={schema} serverErrors={[taken]} />
      );
      act(() => ref.current!.reset());
      expect(errorsOf("email")).toEqual(["This email is taken."]);
      expect(summary()).toHaveTextContent("Check the marked field.");
    });

    it("clears on an edit after arriving again, by exact case", () => {
      render(
        <SchemaForm
          schema={{
            type: "object",
            properties: {
              code: { type: "string", title: "Lower" },
              Code: { type: "string", title: "Upper" },
            },
          }}
          serverErrors={[{ message: "Bad", members: ["Code"] }]}
        />
      );
      type("code", "x");
      expect(errorsOf("Code")).toEqual(["Bad"]);
      type("Code", "x");
      expect(errorsOf("Code")).toEqual([]);
    });

    it("settles an error with an unknown member when its known field is edited", () => {
      render(
        <SchemaForm
          schema={schema}
          serverErrors={[{ message: "M", members: ["email", "ghost"] }]}
        />
      );
      expect(summary()?.textContent).toBe(
        "Couldn't save. Check the marked field."
      );
      type("email", "b");
      expect(summary()).toBeNull();
    });

    it("keeps the line quiet and in place when an unrelated field comes or goes", async () => {
      const errors = [taken];
      const form = (hidden: boolean) => (
        <SchemaForm
          schema={schema}
          uiSchema={{ name: { "ui:widget": hidden ? "hidden" : "text" } }}
          serverErrors={errors}
        />
      );
      const { rerender } = render(form(false));
      const line = summary();
      await act(async () => rerender(form(true)));
      expect(summary()).toBe(line);
      expect(line).not.toHaveAttribute("aria-live");
    });

    it("keeps errors that arrive together with a new record", () => {
      const { rerender } = render(
        <SchemaForm schema={schema} formData={{ email: "a" }} />
      );
      rerender(
        <SchemaForm
          schema={schema}
          formData={{ email: "b" }}
          serverErrors={[taken]}
        />
      );
      expect(errorsOf("email")).toEqual(["This email is taken."]);
    });

    it("does not take a default filled in on mount for an edit", () => {
      const withDefault: RJSFSchema = {
        type: "object",
        properties: {
          email: { type: "string", title: "Email", default: "a@example.com" },
        },
      };
      for (const formData of [undefined, {}]) {
        const { unmount } = render(
          <StrictMode>
            <SchemaForm
              schema={withDefault}
              formData={formData}
              serverErrors={[taken]}
            />
          </StrictMode>
        );
        expect(field("email")).toHaveValue("a@example.com");
        expect(errorsOf("email")).toEqual(["This email is taken."]);
        unmount();
      }
    });
  });

  // RJSF computes its errors anew for most changed props, and with live
  // validation it leaves out the ones it was given.
  describe.each([false, true, "onBlur"] as const)("liveValidate: %s", (liveValidate) => {
    const base: RJSFSchema = {
      type: "object",
      properties: {
        qty: { type: "string" },
        total: { type: "string" },
        email: { type: "string" },
        code: { type: "string", minLength: 3 },
      },
    };
    const withField = (extra: object): RJSFSchema => ({
      ...base,
      properties: { ...base.properties, more: { type: "string", ...extra } },
    });
    const errors = [taken];
    const isStillMarked = () => {
      expect(errorsOf("email")).toEqual(["This email is taken."]);
      expect(summary()?.textContent).toBe(
        "Couldn't save. Check the marked field."
      );
    };

    it.each(["a valid form", "a client-side error"])(
      "keeps the mark when the app recalculates a value, with %s",
      (name) => {
        function App() {
          const [data, setData] = useState<object>({
            qty: "1",
            total: "2",
            email: "a",
            code: name === "a valid form" ? "long" : "x",
          });
          return (
            <SchemaForm
              schema={base}
              liveValidate={liveValidate}
              formData={data}
              serverErrors={errors}
              onChange={({ formData }) => {
                const next = formData as { qty: string };
                setData({ ...next, total: String(2 * Number(next.qty)) });
              }}
            />
          );
        }
        render(<App />);
        type("qty", "5");
        expect(field("total")).toHaveValue("10");
        isStillMarked();
      }
    );

    it("keeps the other marks when the user edits a marked field or removes a row", () => {
      const both = [
        taken,
        { message: "No name", members: ["name"] },
        { message: "Row", members: ["items[1].name"] },
      ];
      render(
        <SchemaForm
          schema={schema}
          liveValidate={liveValidate}
          formData={{ email: "a", name: "b", items: [{ name: "" }, { name: "" }] }}
          serverErrors={both}
        />
      );
      click("items_0__remove");
      expect(errorsOf("email")).toEqual(["This email is taken."]);
      expect(errorsOf("name")).toEqual(["No name"]);
      expect(summary()?.textContent).toBe(
        "Couldn't save. Check the 2 marked fields.Row"
      );
      type("email", "c");
      expect(errorsOf("email")).toEqual([]);
      expect(errorsOf("name")).toEqual(["No name"]);
      expect(summary()?.textContent).toBe(
        "Couldn't save. Check the marked field.Row"
      );
    });

    const data = { qty: "1", total: "2", email: "a", code: "long" };
    const changes: [string, Partial<SchemaFormProps>][] = [
      ["formData", { formData: { ...data, qty: "9" } }],
      ["formData, now invalid", { formData: { ...data, code: "x" } }],
      ["schema", { schema: withField({}) }],
      ["schema, with a default", { schema: withField({ default: "K" }) }],
      ["schema and formData", { schema: withField({}), formData: { ...data, qty: "9" } }],
      ["schema, with a default, and formData", { schema: withField({ default: "K" }), formData: { ...data, code: "x" } }],
      ["uiSchema", { uiSchema: { qty: { "ui:title": "Quantity" } } }],
      ["liveValidate", { liveValidate: liveValidate ? false : true }],
      ["liveValidate and formData", { liveValidate: true, formData: { ...data, qty: "9" } }],
      ["noValidate", { noValidate: true }],
      ["noValidate and formData", { noValidate: true, formData: { ...data, qty: "9" } }],
      ["extraErrors", { extraErrors: { qty: { __errors: ["Own"] } } as never }],
      ["extraErrors and formData", { extraErrors: { qty: { __errors: ["Own"] } } as never, formData: { ...data, qty: "9" } }],
      ["validator", { validator: customizeValidator() as never }],
      ["validator and formData", { validator: customizeValidator() as never, formData: { ...data, qty: "9" } }],
      ["customValidate", { customValidate: (_data: unknown, e: unknown) => e as never }],
      ["disabled", { disabled: true }],
    ];
    it.each(changes)("keeps the mark when these props change: %s", (_name, change) => {
      // With an invalid code, the form has an error of its own too.
      for (const formData of [data, { ...data, code: "x" }, undefined]) {
        const form = (props: Partial<SchemaFormProps> = {}) => (
          <SchemaForm
            schema={base}
            liveValidate={liveValidate}
            formData={formData}
            serverErrors={errors}
            onError={() => {}}
            {...props}
          />
        );
        const { rerender, unmount } = render(form());
        submit();
        rerender(form(change));
        isStillMarked();
        rerender(form());
        isStillMarked();
        unmount();
      }
    });
  });

  describe("submitting", () => {
    it("is not blocked, even with extraErrorsBlockSubmit", () => {
      const onSubmit = jest.fn();
      render(
        <SchemaForm
          schema={schema}
          serverErrors={[taken]}
          extraErrorsBlockSubmit
          onSubmit={onSubmit}
        />
      );
      submit();
      expect(onSubmit).toHaveBeenCalledTimes(1);
      expect(errorsOf("email")).toEqual(["This email is taken."]);
    });

    it("still blocks on the caller's own extraErrors when asked to", () => {
      const onSubmit = jest.fn();
      render(
        <SchemaForm
          schema={schema}
          serverErrors={[taken]}
          extraErrors={{ name: { __errors: ["Own"] } } as unknown as ErrorSchema}
          extraErrorsBlockSubmit
          onSubmit={onSubmit}
          onError={() => {}}
        />
      );
      submit();
      expect(onSubmit).not.toHaveBeenCalled();
    });

    it("shows next to a client-side error, and the client one clears alone", () => {
      render(
        <SchemaForm
          schema={{ ...schema, required: ["name"] }}
          serverErrors={[taken]}
          onError={() => {}}
        />
      );
      submit();
      expect(errorsOf("name")).toHaveLength(1);
      expect(errorsOf("email")).toEqual(["This email is taken."]);
      type("name", "x");
      submit();
      expect(errorsOf("name")).toEqual([]);
      expect(errorsOf("email")).toEqual(["This email is taken."]);
    });

    it("works with live validation", () => {
      render(
        <SchemaForm
          schema={{
            type: "object",
            properties: {
              email: { type: "string", title: "Email", minLength: 3 },
              name: { type: "string", title: "Name" },
            },
          }}
          formData={{ email: "abc" }}
          liveValidate
          serverErrors={[taken]}
        />
      );
      type("name", "x");
      expect(errorsOf("email")).toEqual(["This email is taken."]);
      type("email", "a");
      expect(errorsOf("email")).toEqual([
        "must NOT have fewer than 3 characters",
      ]);
      type("email", "abcd");
      expect(errorsOf("email")).toEqual([]);
    });
  });

  describe("the caller's extraErrors", () => {
    it("merges with them and leaves them alone on an edit", () => {
      const extraErrors = {
        email: { __errors: ["Own email"] },
        name: { __errors: ["Own name"] },
      } as unknown as ErrorSchema;
      const before = structuredClone(extraErrors);
      render(
        <SchemaForm
          schema={schema}
          extraErrors={extraErrors}
          serverErrors={[taken]}
        />
      );
      expect(errorsOf("email")).toEqual(["Own email", "This email is taken."]);
      expect(errorsOf("name")).toEqual(["Own name"]);
      // Only server errors count.
      expect(summary()).toHaveTextContent("Check the marked field.");
      type("email", "b");
      expect(errorsOf("email")).toEqual(["Own email"]);
      expect(extraErrors).toEqual(before);
    });

    it("shows a message that is in both once", () => {
      render(
        <SchemaForm
          schema={schema}
          extraErrors={
            { email: { __errors: [taken.message] } } as unknown as ErrorSchema
          }
          serverErrors={[taken]}
        />
      );
      expect(errorsOf("email")).toEqual([taken.message]);
    });

    it("gives RJSF the same object until something changes", () => {
      const ref = createRef<Form>();
      const given = () => ref.current!.props.extraErrors;
      const form = (key: number, extraErrors?: ErrorSchema) => (
        <SchemaForm
          ref={ref as never}
          schema={schema}
          className={`k${key}`}
          extraErrors={extraErrors}
          serverErrors={[{ ...taken }, { message: "x", members: ["unknown"] }]}
        />
      );
      const { rerender } = render(form(1));
      const first = given();
      expect(first).toEqual({ email: { __errors: [taken.message] } });
      rerender(form(2));
      type("name", "b");
      rerender(form(3));
      expect(given()).toBe(first);

      const own = { name: { __errors: ["Own"] } } as unknown as ErrorSchema;
      rerender(form(4, own));
      const merged = given();
      rerender(form(5, own));
      expect(given()).toBe(merged);
      // With nothing of ours left, the caller's object itself.
      type("email", "b");
      expect(given()).toBe(own);
    });
  });

  describe("arrays", () => {
    const rows = [{ name: "" }, { name: "" }, { name: "" }];
    const lineErrors: SchemaFormServerError[] = [
      { message: "First", members: ["items[0].name"] },
      { message: "Last", members: ["items[2].name"] },
    ];
    const shown = () =>
      Array.from(document.querySelectorAll("[id$=_name__error]"), (node) => [
        node.id.replace(/^root_items_|_name__error$/g, ""),
        node.textContent,
      ]);
    const setup = (props: Partial<SchemaFormProps> = {}) =>
      render(
        <SchemaForm
          schema={schema}
          uiSchema={{ items: { "ui:options": { copyable: true } } }}
          formData={{ items: rows }}
          serverErrors={lineErrors}
          onError={() => {}}
          {...props}
        />
      );

    it("clears an edited cell and keeps the other rows", () => {
      setup();
      type("items_0_size", "x");
      expect(shown()).toEqual([
        ["0", "First"],
        ["2", "Last"],
      ]);
      type("items_0_name", "x");
      expect(shown()).toEqual([["2", "Last"]]);
    });

    const inList = () =>
      within(summary()!)
        .queryAllByRole("listitem")
        .map((item) => item.textContent);

    it.each(["items_0__remove", "items__add", "items_0__copy", "items_0__moveDown"])(
      "lists row errors after %s, and keeps them there",
      async (button) => {
        setup();
        await act(async () => click(button));
        expect(shown()).toEqual([]);
        expect(inList()).toEqual(["First", "Last"]);
        type("items_0_name", "x");
        type("items_1_name", "x");
        await act(async () => click("items__add"));
        expect(shown()).toEqual([]);
        expect(summary()?.textContent).toBe("Couldn't save.FirstLast");
      }
    );

    it("counts the fields still marked, in the same line, unannounced", async () => {
      setup({ serverErrors: [taken, ...lineErrors] });
      await settle();
      const line = summary();
      expect(line).toHaveTextContent("Check the 3 marked fields.");
      click("items_0__remove");
      expect(line?.textContent).toBe(
        "Couldn't save. Check the marked field.FirstLast"
      );
      type("email", "b");
      expect(line?.textContent).toBe("Couldn't save.FirstLast");
      // The element from when the failure arrived, and no longer live.
      expect(summary()).toBe(line);
      expect(line).toHaveAttribute("aria-live", "off");
    });

    it("goes back to the fields, and is announced, with a new failure", async () => {
      const form = (errors: SchemaFormServerError[]) => (
        <SchemaForm
          schema={schema}
          formData={{ items: rows }}
          serverErrors={errors}
        />
      );
      const { rerender } = render(form(lineErrors));
      await settle();
      click("items_0__moveDown");
      expect(summary()).toHaveAttribute("aria-live", "off");
      rerender(form([...lineErrors]));
      await settle();
      expect(shown()).toHaveLength(2);
      expect(summary()).not.toHaveAttribute("aria-live");
      type("items_0_name", "x");
      expect(summary()).toHaveAttribute("aria-live", "off");
    });

    it("lists an error on two rows once, also after one of them was edited", () => {
      setup({
        serverErrors: [
          { message: "Same name", members: ["items[0].name", "items[1].name"] },
        ],
      });
      type("items_0_name", "x");
      expect(shown()).toEqual([["1", "Same name"]]);
      click("items_2__remove");
      expect(inList()).toEqual(["Same name"]);
    });

    const Wrapped = (props: FieldProps) => {
      const ArrayField = getDefaultRegistry().fields
        .ArrayField as ComponentType<FieldProps>;
      return <ArrayField {...props} />;
    };
    const wrappers: [string, Partial<SchemaFormProps>][] = [
      ["SchemaForm's own", {}],
      ["ui:field", { uiSchema: { items: { "ui:field": Wrapped } } }],
      ["fields.ArrayField", { fields: { ArrayField: Wrapped } }],
    ];
    it.each(wrappers)(
      "leaves nothing in the form's own errors after row changes (%s)",
      (_name, props) => {
        const form = (serverErrors?: SchemaFormServerError[]) => (
          <SchemaForm
            schema={schema}
            serverErrors={serverErrors}
            {...props}
          />
        );
        const { rerender } = render(form());
        for (let row = 0; row < 4; row += 1) click("items__add");
        rerender(form([{ message: "Bad", members: ["items[3].name"] }]));
        expect(shown()).toEqual([["3", "Bad"]]);
        // Two in one React batch: RJSF has not rendered in between.
        act(() => {
          document.getElementById("root_items_0__remove")!.click();
          document.getElementById("root_items_0__remove")!.click();
        });
        expect(shown()).toEqual([]);
        expect(inList()).toEqual(["Bad"]);
        rerender(form());
        expect(shown()).toEqual([]);
      }
    );

    it("keeps the form's own row errors through a move", () => {
      const strict = structuredClone(schema) as RJSFSchema;
      (
        (strict.properties!.items as RJSFSchema).items as RJSFSchema
      ).required = ["size"];
      // Without a seed: RJSF drops a changed row's own errors on a new
      // `formData` prop, which is how a seeded form works.
      const form = (serverErrors?: SchemaFormServerError[]) => (
        <SchemaForm
          schema={strict}
          serverErrors={serverErrors}
          onError={() => {}}
        />
      );
      const { rerender } = render(form());
      for (let row = 0; row < 3; row += 1) click("items__add");
      submit();
      rerender(form(lineErrors));
      const sizeErrors = () =>
        document.querySelectorAll("[id$=_size__error]").length;
      expect(sizeErrors()).toBe(3);
      click("items_0__remove");
      expect(sizeErrors()).toBe(2);
      expect(shown()).toEqual([]);
    });

    it("clears the array's own error when a row is added", () => {
      setup({
        serverErrors: [{ message: "Too few", members: ["items"] }],
      });
      expect(errorsOf("items")).toEqual(["Too few"]);
      click("items__add");
      expect(errorsOf("items")).toEqual([]);
      expect(summary()).toBeNull();
    });

    it.each([true, false])(
      "is on its field after the app recalculates its row only with an id (id: %s)",
      (hasId) => {
        const errors = [{ message: "Last", members: ["items[2].name"] }];
        const start = rows.map((row, i) => (hasId ? { ...row, id: i + 1 } : row));
        function App() {
          const [data, setData] = useState({ items: start as object[] });
          return (
            <SchemaForm
              schema={schema}
              formData={data}
              serverErrors={errors}
              onChange={({ formData }) => {
                const { items } = formData as { items: { name: string }[] };
                const size = String(items[0]!.name.length);
                setData({ items: items.map((item) => ({ ...item, size })) });
              }}
            />
          );
        }
        render(<App />);
        type("items_0_name", "a");
        type("items_0_name", "ab");
        expect(field("items_2_size")).toHaveValue("2");
        expect(shown()).toEqual(hasId ? [["2", "Last"]] : []);
        expect(inList()).toEqual(hasId ? [] : ["Last"]);
      }
    );

    it.each([
      ["with an id", { id: 7, name: "a", size: "1" }],
      ["without an id", { name: "a", size: "1" }],
    ])("keeps a row's other marks when the user edits a field in it, %s", (_name, row) => {
      const errors = [
        { message: "Name", members: ["items[0].name"] },
        { message: "Size", members: ["items[0].size"] },
      ];
      function App({ isControlled }: { isControlled: boolean }) {
        const [data, setData] = useState<unknown>({ items: [row, row] });
        return (
          <SchemaForm
            schema={schema}
            formData={data}
            serverErrors={errors}
            onChange={({ formData }) => {
              if (isControlled) setData(JSON.parse(JSON.stringify(formData)));
            }}
          />
        );
      }
      for (const isControlled of [false, true]) {
        const { unmount } = render(<App isControlled={isControlled} />);
        type("items_0_name", "b");
        type("items_0_name", "bc");
        expect(errorsOf("items_0_name")).toEqual([]);
        expect(errorsOf("items_0_size")).toEqual(["Size"]);
        expect(inList()).toEqual([]);
        unmount();
      }
    });

    it("lists row errors when the user's choice makes the app load other rows", () => {
      const load = (names: string[]) => ({
        items: names.map((name) => ({ name, size: "1" })),
      });
      function App() {
        const [data, setData] = useState<object>(load(["Bolt", "Nut", "Cap"]));
        return (
          <SchemaForm
            schema={schema}
            formData={data}
            serverErrors={lineErrors}
            onChange={() => setData(load(["Screw", "Washer", "Lid"]))}
          />
        );
      }
      render(<App />);
      type("email", "b");
      expect(field("items_0_name")).toHaveValue("Screw");
      expect(shown()).toEqual([]);
      expect(inList()).toEqual(["First", "Last"]);
    });

    it("stays on its row when the app stops passing formData", () => {
      const form = (formData?: object) => (
        <SchemaForm
          schema={schema}
          formData={formData}
          serverErrors={lineErrors}
        />
      );
      const { rerender } = render(form({ items: rows }));
      rerender(form());
      expect(field("items_2_name")).toBeInTheDocument();
      expect(shown()).toHaveLength(2);
    });

    it("checks the rows of an array inside a row", () => {
      const nested: RJSFSchema = {
        type: "object",
        properties: {
          groups: {
            type: "array",
            items: {
              type: "object",
              properties: { items: schema.properties!.items! },
            },
          },
        },
      };
      const errors = [{ message: "Bad", members: ["groups[0].items[0].name"] }];
      const form = (name: string) => (
        <SchemaForm
          schema={nested}
          formData={{ groups: [{ id: 1, items: [{ name, size: "1" }] }] }}
          serverErrors={errors}
        />
      );
      const { rerender } = render(form("a"));
      expect(errorsOf("groups_0_items_0_name")).toEqual(["Bad"]);
      rerender(form("b"));
      expect(errorsOf("groups_0_items_0_name")).toEqual([]);
      expect(inList()).toEqual(["Bad"]);
    });

    it("stays on its row when the same rows are loaded again, not when others are", () => {
      const load = (ids: number[], stamp: string) => ({
        items: ids.map((id) => ({ id, name: "", stamp })),
      });
      const form = (formData: object) => (
        <SchemaForm
          schema={schema}
          formData={formData}
          serverErrors={lineErrors}
        />
      );
      const { rerender } = render(form(load([1, 2, 3], "a")));
      rerender(form(load([1, 2, 3], "b")));
      expect(shown()).toHaveLength(2);
      rerender(form(load([1, 3, 2], "c")));
      expect(shown()).toEqual([["0", "First"]]);
      expect(inList()).toEqual(["Last"]);
      rerender(form(load([1], "c")));
      expect(shown()).toEqual([]);
      expect(inList()).toEqual(["First", "Last"]);
    });

    it("lists row errors when the app sets the rows itself", () => {
      const ref = createRef<Form>();
      setup({ ref: ref as never });
      // An edit before it does not make it the user's.
      type("email", "b");
      act(() =>
        ref.current!.setFieldValue("items", [{ name: "" }, { name: "" }])
      );
      expect(shown()).toEqual([]);
      expect(inList()).toEqual(["First", "Last"]);
    });

    it("keeps the form's own error that an earlier failure also had", () => {
      const strict = structuredClone(schema) as RJSFSchema;
      (
        (strict.properties!.items as RJSFSchema).items as RJSFSchema
      ).required = ["name"];
      const form = (serverErrors?: SchemaFormServerError[]) => (
        <SchemaForm
          schema={strict}
          serverErrors={serverErrors}
          onError={() => {}}
        />
      );
      const { rerender } = render(form());
      for (let row = 0; row < 2; row += 1) click("items__add");
      submit();
      const own = shown();
      expect(own).toHaveLength(2);
      const message = own[0]![1]!;
      rerender(form([{ message, members: ["items[0].name"] }]));
      rerender(form());
      click("items__add");
      expect(shown()).toEqual(own);
    });

    describe("rows that change while the form is being saved", () => {
      const makeRows = (hasIds: boolean, names = ["bad", "ok"]) =>
        names.map((name, i) => ({ ...(hasIds && { id: `r${i}` }), name, size: "" }));
      const answer = [
        { message: "Bad name", members: ["Items[0].Name"] },
        taken,
      ];
      type AppProps = Partial<SchemaFormProps> & { data: object };
      let setErrors: (errors: SchemaFormServerError[] | undefined) => void;
      let setData: (data: object) => void;
      function App({ data, ...props }: AppProps) {
        const [serverErrors, setServerErrors] = useState<SchemaFormServerError[]>();
        const [formData, setFormData] = useState(data);
        setErrors = (errors) => act(() => setServerErrors(errors));
        setData = setFormData;
        return (
          <SchemaForm
            schema={schema}
            uiSchema={{ items: { "ui:options": { copyable: true } } }}
            formData={formData}
            serverErrors={serverErrors}
            onError={() => {}}
            {...props}
          />
        );
      }
      const expectListed = () => {
        expect(shown()).toEqual([]);
        expect(inList()).toEqual(["Bad name"]);
        // A field outside the rows is marked all the same.
        expect(errorsOf("email")).toEqual(["This email is taken."]);
      };
      const expectMarked = (row: string) => {
        expect(shown()).toEqual([[row, "Bad name"]]);
        expect(inList()).toEqual([]);
        expect(errorsOf("email")).toEqual(["This email is taken."]);
      };

      describe.each([true, false])("with ids: %s", (hasIds) => {
        it.each(["items_0__remove", "items_0__moveDown", "items__add", "items_0__copy"])(
          "lists the row errors after %s",
          async (button) => {
            render(
              <StrictMode>
                <App data={{ items: makeRows(hasIds) }} />
              </StrictMode>
            );
            submit();
            click(button);
            setErrors(answer);
            expectListed();
            await settle();
            expectListed();
          }
        );

        it("marks an unchanged row, also when another was edited", () => {
          render(<App data={{ items: makeRows(hasIds) }} />);
          submit();
          type("items_1_name", "x");
          type("email", "x");
          setErrors(answer);
          expectMarked("0");
        });

        it("marks a row edited since only if it has an id", () => {
          render(<App data={{ items: makeRows(hasIds) }} />);
          submit();
          type("items_0_size", "x");
          setErrors(answer);
          if (hasIds) expectMarked("0");
          else expectListed();
        });

        it("checks the rows an app changes in onSubmit", () => {
          const data = { items: makeRows(hasIds) };
          render(
            <App
              data={data}
              onSubmit={() =>
                setData({ items: data.items.map((row) => ({ ...row, size: "0" })) })
              }
            />
          );
          submit();
          expect(field("items_0_size")).toHaveValue("0");
          setErrors(answer);
          if (hasIds) expectMarked("0");
          else expectListed();
        });
      });

      it("looks at every array on the way", () => {
        const nested = {
          type: "object",
          properties: {
            email: { type: "string" },
            groups: {
              type: "array",
              items: { type: "object", properties: { items: schema.properties!.items! } },
            },
          },
        } as RJSFSchema;
        const data = {
          groups: [
            { id: 1, items: makeRows(true) },
            { id: 2, items: makeRows(true) },
          ],
        };
        const nestedAnswer = [
          { message: "Inner", members: ["groups[1].items[0].name"] },
          taken,
        ];
        for (const button of ["groups_0__remove", "groups_1_items_0__remove"]) {
          const { unmount } = render(<App schema={nested} data={data} uiSchema={{}} />);
          submit();
          click(button);
          setErrors(nestedAnswer);
          expect(inList()).toEqual(["Inner"]);
          unmount();
        }
        render(<App schema={nested} data={data} uiSchema={{}} />);
        submit();
        click("groups_0_items_0__remove");
        setErrors(nestedAnswer);
        expect(errorsOf("groups_1_items_0_name")).toEqual(["Inner"]);
      });

      it("compares with the last submit, also with older errors still open", async () => {
        render(<App data={{ items: makeRows(true) }} />);
        submit();
        setErrors([{ message: "Old", members: ["items[1].name"] }]);
        await settle();
        click("items_0__remove");
        submit();
        // An app may clear the errors first: that is no answer.
        setErrors(undefined);
        click("items__add");
        await settle();
        setErrors(answer);
        expectListed();
        // The submit is answered: without another, the rows on screen count.
        setErrors([...answer]);
        expectMarked("0");
      });

      it("compares only while the failure finds its fields", async () => {
        const data = { items: makeRows(false) };
        const { rerender } = render(<App data={data} />);
        submit();
        setErrors(answer);
        await settle();
        type("items_0_size", "x");
        // A field that appears later makes the store look at the fields again.
        const more = {
          ...schema,
          properties: { ...schema.properties, code: { type: "string" } },
        } as RJSFSchema;
        rerender(<App data={data} schema={more} />);
        await settle();
        expect(field("code")).toBeInTheDocument();
        expectMarked("0");
      });

      it("does not count a submit the form itself rejects", () => {
        const strict: RJSFSchema = {
          ...schema,
          required: ["code"],
          properties: { ...schema.properties, code: { type: "string" } },
        };
        render(<App schema={strict} data={{ items: makeRows(true) }} />);
        submit();
        click("items_0__remove");
        setErrors(answer);
        expectMarked("0");
      });

      it("takes the rows on screen when the app saves without a submit", () => {
        render(<App data={{ items: makeRows(true) }} />);
        click("items_0__remove");
        setErrors(answer);
        expectMarked("0");
      });
    });

    it("shows errors on rows that arrive with them, still announced", async () => {
      const form = (count: number, serverErrors?: SchemaFormServerError[]) => (
        <SchemaForm
          schema={schema}
          formData={{ items: Array.from({ length: count }, () => ({ name: "" })) }}
          serverErrors={serverErrors}
        />
      );
      const { rerender } = render(form(0));
      await act(async () => rerender(form(3, [...lineErrors])));
      expect(shown()).toHaveLength(2);
      expect(summary()).not.toHaveAttribute("aria-live");
      // A new failure with new rows is news too, and an edit after it is not.
      const line = summary();
      await act(async () =>
        rerender(form(5, [{ message: "New", members: ["items[4].name"] }, taken]))
      );
      expect(shown()).toEqual([["4", "New"]]);
      expect(summary()).not.toBe(line);
      expect(summary()).not.toHaveAttribute("aria-live");
      type("email", "b");
      expect(summary()).toHaveAttribute("aria-live", "off");
    });

    it("never places a listed row error on another row later", async () => {
      const form = (hidden: boolean) => (
        <SchemaForm
          schema={schema}
          uiSchema={{
            items: { items: { name: { "ui:widget": hidden ? "hidden" : "text" } } },
          }}
          formData={{ items: rows }}
          serverErrors={lineErrors}
        />
      );
      const { rerender } = render(form(true));
      await act(async () => {});
      expect(summary()?.textContent).toBe("Couldn't save.FirstLast");
      click("items_0__remove");
      await act(async () => rerender(form(false)));
      expect(shown()).toEqual([]);
      expect(summary()?.textContent).toBe("Couldn't save.FirstLast");
    });

    it("works in a table array", async () => {
      setup({ useTableForArrayFields: true });
      expect(shown()).toHaveLength(2);
      await userEvent.click(
        screen.getAllByRole("button", { name: "Row actions" })[0]!
      );
      click("items_0__remove");
      expect(shown()).toEqual([]);
      expect(inList()).toEqual(["First", "Last"]);
    });

    it("lists only the errors of the array that changed", () => {
      render(
        <SchemaForm
          schema={{
            type: "object",
            properties: {
              groups: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    tags: { type: "array", items: { type: "string" } },
                  },
                },
              },
            },
          }}
          formData={{ groups: [{ tags: [""] }, { tags: ["", ""] }] }}
          serverErrors={[
            { message: "A", members: ["groups[0].Tags[0]"] },
            { message: "B", members: ["groups[1].Tags[1]"] },
          ]}
        />
      );
      click("groups_1_tags_0__remove");
      expect(errorsOf("groups_0_tags_0")).toEqual(["A"]);
      expect(errorsOf("groups_1_tags_0")).toEqual([]);
      expect(inList()).toEqual(["B"]);
      click("groups_1__remove");
      expect(inList()).toEqual(["A", "B"]);
    });

    it("works when the form itself is an array", () => {
      const form = (serverErrors?: SchemaFormServerError[]) => (
        <SchemaForm
          schema={{ type: "array", items: { type: "string" } }}
          serverErrors={serverErrors}
        />
      );
      const { rerender } = render(form());
      click("_add");
      click("_add");
      rerender(form([{ message: "Bad", members: ["$[1]"] }]));
      expect(errorsOf("1")).toEqual(["Bad"]);
      click("0__remove");
      expect(errorsOf("0")).toEqual([]);
      expect(inList()).toEqual(["Bad"]);
    });
  });

  it("uses the caller's own error template and fields", () => {
    render(
      <SchemaForm
        schema={schema}
        serverErrors={[taken]}
        templates={{
          FieldErrorTemplate: ({ errors }) =>
            errors?.length ? <p data-testid="own">{errors}</p> : null,
        }}
        fields={{
          ArrayField: () => <p>own array</p>,
          SchemaField: (props: FieldProps) => {
            const SchemaField = getDefaultRegistry().fields
              .SchemaField as ComponentType<FieldProps>;
            return (
              <div data-own-field={props.name}>
                <SchemaField {...props} />
              </div>
            );
          },
        }}
      />
    );
    expect(document.querySelector("[data-own-field=email]")).not.toBeNull();
    expect(screen.getByTestId("own")).toHaveTextContent("This email is taken.");
    expect(screen.getByText("own array")).toBeInTheDocument();
  });

  it("keeps the focused field focused when the errors arrive", () => {
    const { rerender } = render(<SchemaForm schema={schema} />);
    const email = field("email");
    email.focus();
    rerender(<SchemaForm schema={schema} serverErrors={[taken]} />);
    expect(field("email")).toBe(email);
    expect(email).toHaveFocus();
  });

  it("lists the error of a field whose uiSchema has its own error template", () => {
    render(
      <SchemaForm
        schema={schema}
        uiSchema={{ email: { "ui:FieldErrorTemplate": () => null } }}
        serverErrors={[taken]}
      />
    );
    expect(summary()).toHaveTextContent("Couldn't save.This email is taken.");
  });

  it.each(["SchemaField", "FieldErrorTemplate"])(
    "does not mount an inline %s again while the user types",
    (name) => {
      const onMount = jest.fn();
      const Mount = () => {
        useEffect(() => onMount(), []);
        return null;
      };
      const SchemaField = getDefaultRegistry().fields
        .SchemaField as ComponentType<FieldProps>;
      function App() {
        const [, setData] = useState<unknown>();
        return (
          <SchemaForm
            schema={schema}
            onChange={({ formData }) => setData(formData)}
            {...(name === "SchemaField"
              ? {
                  fields: {
                    SchemaField: (props: FieldProps) => (
                      <>
                        <Mount />
                        <SchemaField {...props} />
                      </>
                    ),
                  },
                }
              : { templates: { FieldErrorTemplate: () => <Mount /> } })}
          />
        );
      }
      render(<App />);
      const mounts = onMount.mock.calls.length;
      expect(mounts).toBeGreaterThan(0);
      const email = field("email");
      email.focus();
      type("email", "a");
      type("email", "ab");
      expect(field("email")).toBe(email);
      expect(email).toHaveFocus();
      expect(onMount).toHaveBeenCalledTimes(mounts);
    }
  );

  it("does not render the fields for a new templates object with the same templates", () => {
    const FieldErrorTemplate = jest.fn(() => null);
    const form = (className: string) => (
      <SchemaForm
        schema={schema}
        className={className}
        templates={{ FieldErrorTemplate }}
      />
    );
    const { rerender } = render(form("a"));
    const renders = FieldErrorTemplate.mock.calls.length;
    rerender(form("a"));
    expect(FieldErrorTemplate).toHaveBeenCalledTimes(renders);
  });

  it("takes a template that is added later", () => {
    const { rerender } = render(
      <SchemaForm schema={schema} serverErrors={[taken]} />
    );
    const Own = memo(function Own() {
      return <p>Own</p>;
    });
    rerender(
      <SchemaForm
        schema={schema}
        serverErrors={[taken]}
        templates={{ FieldErrorTemplate: Own as never }}
      />
    );
    expect(screen.getAllByText("Own").length).toBeGreaterThan(0);
  });
});
