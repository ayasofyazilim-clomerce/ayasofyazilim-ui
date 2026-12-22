import { createRef, StrictMode, useState } from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type Form from "@rjsf/core";
import type {
  ErrorSchema,
  FieldTemplateProps,
  RJSFSchema,
} from "@rjsf/utils";
import {
  SchemaForm,
  type SchemaFormProps,
  type SchemaFormServerError,
} from "../custom/schema-form";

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

    it("brings the errors in again with a new array, not with an equal one", () => {
      const form = (serverErrors: SchemaFormServerError[]) => (
        <SchemaForm schema={schema} serverErrors={serverErrors} />
      );
      const { rerender } = render(form([{ ...taken }]));
      type("email", "b");
      // An inline array: new on every render, but not news.
      rerender(form([{ ...taken }]));
      expect(errorsOf("email")).toEqual([]);
      rerender(form([{ message: "Blocked", members: ["email"] }]));
      expect(errorsOf("email")).toEqual(["Blocked"]);
    });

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

    it("clears on a new record, and on reset()", () => {
      const ref = createRef<Form>();
      const errors = [taken, { message: "No name", members: ["name"] }];
      const form = (formData: object) => (
        <SchemaForm
          ref={ref as never}
          schema={schema}
          formData={formData}
          serverErrors={errors}
        />
      );
      const { rerender } = render(form({ email: "a", name: "n" }));
      rerender(form({ email: "z", name: "n" }));
      expect(errorsOf("email")).toEqual([]);
      expect(errorsOf("name")).toEqual(["No name"]);
      act(() => ref.current!.reset());
      expect(errorsOf("name")).toEqual([]);
      expect(summary()).toBeNull();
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

    // The rows are all blank: only their order tells them apart.
    it("follows the row when one above it is removed, and drops a removed row's", () => {
      setup();
      click("items_0__remove");
      expect(shown()).toEqual([["1", "Last"]]);
      expect(summary()).toHaveTextContent("Check the marked field.");
    });

    it("follows moved rows", () => {
      setup();
      click("items_0__moveDown");
      expect(shown()).toEqual([
        ["1", "First"],
        ["2", "Last"],
      ]);
      click("items_2__moveUp");
      expect(shown()).toEqual([
        ["1", "Last"],
        ["2", "First"],
      ]);
      type("items_1_name", "x");
      expect(shown()).toEqual([["2", "First"]]);
    });

    it("keeps errors in place when a row is added, and moves them past a copy", async () => {
      setup();
      click("items__add");
      expect(shown()).toEqual([
        ["0", "First"],
        ["2", "Last"],
      ]);
      click("items_0__copy");
      // Lets the fields of the new last row settle.
      await act(async () => {});
      expect(shown()).toEqual([
        ["0", "First"],
        ["3", "Last"],
      ]);
      expect(summary()).toHaveTextContent("Check the 2 marked fields.");
    });

    it("leaves nothing behind in the form's own errors after a move", () => {
      const { rerender } = setup();
      click("items_0__moveDown");
      rerender(
        <SchemaForm
          schema={schema}
          uiSchema={{ items: { "ui:options": { copyable: true } } }}
          formData={{ items: rows }}
          onError={() => {}}
        />
      );
      expect(shown()).toEqual([]);
      submit();
      expect(shown()).toEqual([]);
    });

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
      expect(shown()).toEqual([["1", "Last"]]);
      type("items_1_name", "x");
      expect(shown()).toEqual([]);
      expect(sizeErrors()).toBe(2);
    });

    it("leaves nothing in an unseeded form's own errors after a move", () => {
      const form = (serverErrors?: SchemaFormServerError[]) => (
        <SchemaForm schema={schema} serverErrors={serverErrors} />
      );
      const { rerender } = render(form());
      for (let row = 0; row < 3; row += 1) click("items__add");
      rerender(form(lineErrors));
      click("items_0__moveDown");
      expect(shown()).toEqual([
        ["1", "First"],
        ["2", "Last"],
      ]);
      rerender(form());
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

    it("clears rows it can't follow: data replaced in one go", () => {
      const ref = createRef<Form>();
      setup({ ref: ref as never });
      act(() =>
        ref.current!.setFieldValue("items", [{ name: "" }, { name: "" }])
      );
      expect(shown()).toEqual([]);
      expect(summary()).toBeNull();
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
      expect(summary()?.textContent).toBe("Couldn't save.FirstLast");
      click("items_0__remove");
      await act(async () => rerender(form(false)));
      expect(shown()).toEqual([]);
      expect(summary()?.textContent).toBe("Couldn't save.FirstLast");
    });

    it("follows rows of a table array", async () => {
      setup({ useTableForArrayFields: true });
      expect(shown()).toEqual([
        ["0", "First"],
        ["2", "Last"],
      ]);
      await userEvent.click(
        screen.getAllByRole("button", { name: "Row actions" })[0]!
      );
      click("items_0__remove");
      expect(shown()).toEqual([["1", "Last"]]);
    });

    it("follows rows when the form itself is an array", () => {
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
      expect(errorsOf("0")).toEqual(["Bad"]);
      rerender(form());
      expect(errorsOf("0")).toEqual([]);
    });

    it("follows rows of an array inside an array", () => {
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
          formData={{ groups: [{ tags: [] }, { tags: ["", ""] }] }}
          serverErrors={[{ message: "Bad", members: ["groups[1].Tags[1]"] }]}
        />
      );
      expect(errorsOf("groups_1_tags_1")).toEqual(["Bad"]);
      click("groups_1_tags_0__remove");
      expect(errorsOf("groups_1_tags_0")).toEqual(["Bad"]);
      click("groups_0__remove");
      expect(errorsOf("groups_0_tags_0")).toEqual(["Bad"]);
      type("groups_0_tags_0", "x");
      expect(errorsOf("groups_0_tags_0")).toEqual([]);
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
        fields={{ ArrayField: () => <p>own array</p> }}
      />
    );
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
