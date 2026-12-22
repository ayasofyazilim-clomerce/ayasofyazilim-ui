import {
  Activity,
  type ComponentType,
  createRef,
  StrictMode,
  useState,
} from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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
      const blank = message as string;
      const { rerender } = render(
        <SchemaForm
          schema={schema}
          serverErrors={[{ message: blank, members: ["email"] }]}
        />
      );
      expect(summary()?.textContent).toBe("Couldn't save.");
      expect(isMarked("email")).toBe(false);
      rerender(
        <SchemaForm
          schema={schema}
          serverErrors={[
            { message: blank, members: ["email"] },
            { message: "No name", members: ["name"] },
          ]}
        />
      );
      expect(summary()).toHaveTextContent("Check the marked field.");
      type("name", "b");
      expect(summary()).toBeNull();
    }
  );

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

    it("counts down in silence as errors clear, and leaves with the last", () => {
      render(
        <SchemaForm
          schema={schema}
          serverErrors={[taken, { message: "No name", members: ["name"] }]}
        />
      );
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

    it("stays when the app changes the value, and goes with reset()", () => {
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
      expect(errorsOf("email")).toEqual([]);
      expect(summary()).toBeNull();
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

    it("counts the fields still marked, in the same line, unannounced", () => {
      setup({ serverErrors: [taken, ...lineErrors] });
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

    it("goes back to the fields, and is announced, with a new failure", () => {
      const form = (errors: SchemaFormServerError[]) => (
        <SchemaForm
          schema={schema}
          formData={{ items: rows }}
          serverErrors={errors}
        />
      );
      const { rerender } = render(form(lineErrors));
      click("items_0__moveDown");
      expect(summary()).toHaveAttribute("aria-live", "off");
      rerender(form([...lineErrors]));
      expect(shown()).toHaveLength(2);
      expect(summary()).not.toHaveAttribute("aria-live");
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

    it("stays on its row while the app recalculates others on every key", () => {
      const errors = [{ message: "Last", members: ["items[2].name"] }];
      function App() {
        const [data, setData] = useState({ items: rows as object[] });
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
      type("items_0_name", "abc");
      expect(field("items_2_size")).toHaveValue("3");
      expect(shown()).toEqual([["2", "Last"]]);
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

    it("lists row errors when look-alike rows are loaded some time after an edit", () => {
      const form = (size: string) => (
        <SchemaForm
          schema={schema}
          formData={{ items: rows.map((row) => ({ ...row, size })) }}
          serverErrors={lineErrors}
        />
      );
      const { rerender } = render(form("1"));
      type("email", "b");
      expect(shown()).toHaveLength(2);
      rerender(form("5"));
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

    it("shows errors on rows that arrive with them", async () => {
      const { rerender } = render(<SchemaForm schema={schema} formData={{}} />);
      await act(async () =>
        rerender(
          <SchemaForm
            schema={schema}
            formData={{ items: rows }}
            serverErrors={lineErrors}
          />
        )
      );
      expect(shown()).toHaveLength(2);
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
});
