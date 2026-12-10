/**
 * SchemaForm conformance cases: what a form spec (JSON Schema + portable
 * uiSchema) must do on EVERY platform. Each runner (web: jsdom + SchemaForm;
 * native: React Native Testing Library + the native registry) renders the case
 * and checks `expect` in its own terms. See
 * docs/plans/2026-12-03-schema-form-react-native.md (step 1).
 *
 * Plain data only: no functions, no platform names, so the same file can be
 * copied into, or published for, a React Native project.
 *
 * Field ids are RJSF's: `root_<path>` joined with "_".
 */

export type Step =
  /** Replace the text of a text-like field; "" clears it. */
  | { type: "input"; id: string; text: string }
  /** Press a checkbox or a switch: its value flips. */
  | { type: "toggle"; id: string }
  /**
   * Press one option of a radio group (`<id>-<n>`, selects it) or of a
   * checkboxes group (ticks or unticks it).
   */
  | { type: "choose"; id: string };

export interface Expectations {
  /**
   * These fields are rendered, in this order. A choice group (radio,
   * checkboxes) counts as rendered when its first option is.
   */
  fields?: string[];
  /** These fields are not rendered (hidden widgets count as not rendered). */
  absent?: string[];
  /** Visible label of each field, without the required marker; null = no label. */
  labels?: Record<string, string | null>;
  placeholders?: Record<string, string>;
  /** The user cannot change these (disabled or read-only). */
  locked?: string[];
  unlocked?: string[];
  /** Option labels of a radio-style choice, in order. */
  options?: Record<string, string[]>;
  /** Option labels that cannot be chosen. */
  disabledOptions?: Record<string, string[]>;
  /** Text of the submit button; null = no submit button. */
  submitText?: string | null;
  /** Arrays: is there an add button / a remove button on the first item. */
  canAdd?: Record<string, boolean>;
  canRemove?: Record<string, boolean>;
  /** Fields that sit in the same layout row, row by row. */
  rows?: string[][];
  /** Submit (through the form, not a button) and compare. */
  submit?: {
    /** onSubmit's formData; omit when submit must fail. */
    data?: unknown;
    /**
     * onError's errors as "<property>:<name>", sorted; omit when submit must
     * pass. The property is RJSF's path without its leading dot (RJSF writes
     * ".a.b" for nested fields but "a" for a root-level required error).
     */
    errors?: string[];
    /** After the submit: is an error message shown under the field. */
    errorShown?: Record<string, boolean>;
  };
}

export interface ConformanceCase {
  name: string;
  /** The portable uiSchema keys this case covers. */
  covers: string[];
  schema: Record<string, unknown>;
  uiSchema?: Record<string, unknown>;
  formData?: unknown;
  /**
   * Form props the case sets, as plain data: each runner passes them to its
   * SchemaForm. Only the props every platform has (`useTableForArrayFields`).
   */
  formProps?: { useTableForArrayFields?: boolean };
  steps?: Step[];
  expect: Expectations;
}

const abc = {
  type: "object",
  properties: {
    a: { type: "string", title: "A" },
    b: { type: "string", title: "B" },
    c: { type: "string", title: "C" },
  },
};

export const cases: ConformanceCase[] = [
  {
    name: "ui:order lists every field",
    covers: ["ui:order"],
    schema: abc,
    uiSchema: { "ui:order": ["c", "a", "b"] },
    expect: { fields: ["root_c", "root_a", "root_b"] },
  },
  {
    name: "ui:order with a wildcard",
    covers: ["ui:order"],
    schema: abc,
    uiSchema: { "ui:order": ["c", "*"] },
    expect: { fields: ["root_c", "root_a", "root_b"] },
  },
  {
    name: "ui:title and ui:placeholder",
    covers: ["ui:title", "ui:placeholder"],
    schema: {
      type: "object",
      properties: { name: { type: "string", title: "Name" } },
    },
    uiSchema: {
      name: { "ui:title": "Full name", "ui:placeholder": "Ada Lovelace" },
    },
    expect: {
      labels: { root_name: "Full name" },
      placeholders: { root_name: "Ada Lovelace" },
    },
  },
  {
    name: "ui:label false hides the label",
    covers: ["ui:label"],
    schema: {
      type: "object",
      properties: { name: { type: "string", title: "Name" } },
    },
    uiSchema: { name: { "ui:label": false } },
    expect: { fields: ["root_name"], labels: { root_name: null } },
  },
  {
    name: "ui:disabled and ui:readonly lock a field",
    covers: ["ui:disabled", "ui:readonly"],
    schema: abc,
    uiSchema: { a: { "ui:disabled": true }, b: { "ui:readonly": true } },
    formData: { a: "x", b: "y", c: "z" },
    expect: { locked: ["root_a", "root_b"], unlocked: ["root_c"] },
  },
  {
    name: "a hidden field is not rendered but keeps its value",
    covers: ["ui:widget: hidden"],
    schema: {
      type: "object",
      properties: {
        name: { type: "string", title: "Name" },
        secret: { type: "string" },
      },
    },
    uiSchema: { secret: { "ui:widget": "hidden" } },
    formData: { name: "Ada", secret: "s3" },
    expect: {
      fields: ["root_name"],
      absent: ["root_secret"],
      submit: { data: { name: "Ada", secret: "s3" } },
    },
  },
  {
    name: "ui:emptyValue is what a cleared field reports",
    covers: ["ui:emptyValue"],
    schema: {
      type: "object",
      properties: {
        note: { type: "string", title: "Note" },
        other: { type: "string", title: "Other" },
      },
    },
    uiSchema: { note: { "ui:emptyValue": "" } },
    formData: { note: "hi", other: "yo" },
    steps: [
      { type: "input", id: "root_note", text: "" },
      { type: "input", id: "root_other", text: "" },
    ],
    expect: { submit: { data: { note: "" } } },
  },
  {
    name: "ui:enumNames labels the options",
    covers: ["ui:enumNames", "ui:widget: radio"],
    schema: {
      type: "object",
      properties: { color: { type: "string", enum: ["r", "g"] } },
    },
    uiSchema: { color: { "ui:widget": "radio", "ui:enumNames": ["Red", "Green"] } },
    expect: { options: { root_color: ["Red", "Green"] } },
  },
  {
    name: "ui:enumOrder orders the options",
    covers: ["ui:enumOrder"],
    schema: {
      type: "object",
      properties: { size: { type: "string", enum: ["s", "m", "l"] } },
    },
    uiSchema: { size: { "ui:widget": "radio", "ui:enumOrder": ["l", "s", "m"] } },
    expect: { options: { root_size: ["l", "s", "m"] } },
  },
  {
    name: "ui:enumDisabled disables options",
    covers: ["ui:enumDisabled"],
    schema: {
      type: "object",
      properties: { size: { type: "string", enum: ["s", "m", "l"] } },
    },
    uiSchema: { size: { "ui:widget": "radio", "ui:enumDisabled": ["m"] } },
    expect: { disabledOptions: { root_size: ["m"] } },
  },
  {
    name: "ui:hideError keeps the error from showing, not from blocking",
    covers: ["ui:hideError"],
    schema: {
      type: "object",
      required: ["quiet", "loud"],
      properties: {
        quiet: { type: "string", title: "Quiet" },
        loud: { type: "string", title: "Loud" },
      },
    },
    uiSchema: { quiet: { "ui:hideError": true } },
    expect: {
      submit: {
        errors: ["loud:required", "quiet:required"],
        errorShown: { root_quiet: false, root_loud: true },
      },
    },
  },
  {
    name: "ui:submitButtonOptions.submitText",
    covers: ["ui:submitButtonOptions"],
    schema: abc,
    uiSchema: { "ui:submitButtonOptions": { submitText: "Save" } },
    expect: { submitText: "Save" },
  },
  {
    name: "ui:submitButtonOptions.norender",
    covers: ["ui:submitButtonOptions"],
    schema: abc,
    uiSchema: { "ui:submitButtonOptions": { norender: true } },
    formData: { a: "x" },
    expect: { submitText: null, submit: { data: { a: "x" } } },
  },
  {
    name: "arrays: addable and removable",
    covers: ["ui:addable", "ui:removable"],
    schema: {
      type: "object",
      properties: {
        fixed: { type: "array", title: "Fixed", items: { type: "string" } },
        open: { type: "array", title: "Open", items: { type: "string" } },
      },
    },
    uiSchema: { fixed: { "ui:options": { addable: false, removable: false } } },
    formData: { fixed: ["x"], open: ["y"] },
    expect: {
      canAdd: { root_fixed: false, root_open: true },
      canRemove: { root_fixed: false, root_open: true },
    },
  },
  {
    name: "every portable widget renders and round-trips its value",
    covers: [
      "ui:widget: text",
      "ui:widget: textarea",
      "ui:widget: password",
      "ui:widget: email",
      "ui:widget: url",
      "ui:widget: updown",
      "ui:widget: select",
      "ui:widget: radio",
      "ui:widget: checkbox",
      "ui:widget: checkboxes",
      "ui:widget: switch",
      "ui:widget: date",
      "ui:widget: date-time",
      "ui:widget: phone",
    ],
    schema: {
      type: "object",
      properties: {
        text: { type: "string", title: "Text" },
        textarea: { type: "string", title: "Textarea" },
        password: { type: "string", title: "Password" },
        email: { type: "string", format: "email", title: "Email" },
        url: { type: "string", title: "Url" },
        updown: { type: "integer", title: "Updown" },
        select: { type: "string", title: "Select", enum: ["x", "y"] },
        radio: { type: "string", title: "Radio", enum: ["x", "y"] },
        checkbox: { type: "boolean", title: "Checkbox" },
        checkboxes: {
          type: "array",
          title: "Checkboxes",
          uniqueItems: true,
          items: { type: "string", enum: ["x", "y"] },
        },
        switch: { type: "boolean", title: "Switch" },
        date: { type: "string", format: "date", title: "Date" },
        datetime: { type: "string", format: "date-time", title: "Date time" },
        phone: { type: "string", title: "Phone" },
      },
    },
    uiSchema: {
      textarea: { "ui:widget": "textarea" },
      password: { "ui:widget": "password" },
      url: { "ui:widget": "url" },
      updown: { "ui:widget": "updown" },
      radio: { "ui:widget": "radio" },
      checkboxes: { "ui:widget": "checkboxes" },
      switch: { "ui:widget": "switch" },
      phone: { "ui:widget": "phone" },
    },
    formData: {
      text: "t",
      textarea: "long text",
      password: "pw",
      email: "a@b.co",
      url: "a.io",
      updown: 3,
      select: "y",
      radio: "x",
      checkbox: true,
      checkboxes: ["y"],
      switch: false,
      date: "2024-05-06",
      datetime: "2024-05-06T10:00:00.000Z",
      phone: "+905321234567",
    },
    expect: {
      fields: [
        "root_text",
        "root_textarea",
        "root_password",
        "root_email",
        "root_url",
        "root_updown",
        "root_select",
        "root_radio",
        "root_checkbox",
        "root_checkboxes",
        "root_switch",
        "root_date",
        "root_datetime",
        "root_phone",
      ],
      submit: {
        data: {
          text: "t",
          textarea: "long text",
          password: "pw",
          email: "a@b.co",
          url: "a.io",
          updown: 3,
          select: "y",
          radio: "x",
          checkbox: true,
          checkboxes: ["y"],
          switch: false,
          date: "2024-05-06",
          datetime: "2024-05-06T10:00:00.000Z",
          phone: "+905321234567",
        },
      },
    },
  },
  {
    name: "checkbox and switch: pressing flips the value",
    covers: ["ui:widget: checkbox", "ui:widget: switch"],
    schema: {
      type: "object",
      properties: {
        checkbox: { type: "boolean", title: "Agree" },
        switch: { type: "boolean", title: "Notify" },
      },
    },
    uiSchema: { switch: { "ui:widget": "switch" } },
    formData: { checkbox: false, switch: false },
    steps: [
      { type: "toggle", id: "root_checkbox" },
      { type: "toggle", id: "root_switch" },
    ],
    expect: {
      fields: ["root_checkbox", "root_switch"],
      labels: { root_checkbox: "Agree", root_switch: "Notify" },
      submit: { data: { checkbox: true, switch: true } },
    },
  },
  {
    name: "radio and checkboxes: choosing an option stores its value",
    covers: ["ui:widget: radio", "ui:widget: checkboxes"],
    schema: {
      type: "object",
      properties: {
        radio: { type: "string", title: "Radio", enum: ["x", "y"] },
        checkboxes: {
          type: "array",
          title: "Checkboxes",
          uniqueItems: true,
          items: { type: "string", enum: ["x", "y", "z"] },
        },
      },
    },
    uiSchema: {
      radio: { "ui:widget": "radio" },
      checkboxes: { "ui:widget": "checkboxes" },
    },
    formData: { radio: "x", checkboxes: ["x"] },
    steps: [
      { type: "choose", id: "root_radio-1" },
      { type: "choose", id: "root_checkboxes-1" },
      { type: "choose", id: "root_checkboxes-0" },
    ],
    expect: {
      options: { root_radio: ["x", "y"] },
      submit: { data: { radio: "y", checkboxes: ["y"] } },
    },
  },
  {
    name: "select: one value, or several as a list",
    covers: ["ui:widget: select"],
    schema: {
      type: "object",
      properties: {
        one: { type: "string", title: "One", enum: ["x", "y"] },
        many: {
          type: "array",
          title: "Many",
          uniqueItems: true,
          items: { type: "string", enum: ["x", "y"] },
        },
      },
    },
    uiSchema: { one: { "ui:widget": "select" }, many: { "ui:widget": "select" } },
    formData: { one: "y", many: ["x", "y"] },
    expect: {
      fields: ["root_one", "root_many"],
      labels: { root_one: "One", root_many: "Many" },
      submit: { data: { one: "y", many: ["x", "y"] } },
    },
  },
  {
    name: "phone stores digits with a leading +, as the web phone widget does",
    covers: ["ui:widget: phone"],
    schema: {
      type: "object",
      properties: { phone: { type: "string", title: "Phone" } },
    },
    uiSchema: { phone: { "ui:widget": "phone" } },
    steps: [{ type: "input", id: "root_phone", text: "+905321234567" }],
    expect: { submit: { data: { phone: "+905321234567" } } },
  },
  {
    name: "ui:layoutGrid places fields in rows",
    covers: ["ui:layoutGrid"],
    schema: abc,
    uiSchema: {
      "ui:field": "LayoutGridField",
      "ui:layoutGrid": {
        "ui:row": {
          children: [
            {
              "ui:row": {
                children: [
                  { "ui:col": { xs: 12, sm: 6, children: ["a"] } },
                  { "ui:col": { xs: 12, sm: 6, children: ["b"] } },
                ],
              },
            },
            {
              "ui:row": {
                children: [{ "ui:col": { xs: 12, children: ["c"] } }],
              },
            },
          ],
        },
      },
    },
    expect: {
      fields: ["root_a", "root_b", "root_c"],
      rows: [["root_a", "root_b"], ["root_c"]],
    },
  },
  {
    name: "table-mode arrays: a row per item, a cell per property",
    covers: ["useTableForArrayFields"],
    schema: {
      type: "object",
      properties: {
        lines: {
          type: "array",
          title: "Lines",
          items: {
            type: "object",
            properties: {
              name: { type: "string", title: "Name" },
              qty: { type: "number", title: "Qty" },
              done: { type: "boolean", title: "Done" },
            },
          },
        },
      },
    },
    formProps: { useTableForArrayFields: true },
    formData: { lines: [{ name: "A", qty: 1, done: false }] },
    steps: [
      { type: "input", id: "root_lines_0_name", text: "B" },
      { type: "toggle", id: "root_lines_0_done" },
    ],
    expect: {
      fields: ["root_lines_0_name", "root_lines_0_qty", "root_lines_0_done"],
      canAdd: { root_lines: true },
      canRemove: { root_lines: true },
      submit: { data: { lines: [{ name: "B", qty: 1, done: true }] } },
    },
  },
  {
    name: "table-mode arrays: a cell's error is shown in that cell",
    covers: ["useTableForArrayFields"],
    schema: {
      type: "object",
      properties: {
        lines: {
          type: "array",
          items: {
            type: "object",
            properties: {
              name: { type: "string", title: "Name", minLength: 2 },
              qty: { type: "number", title: "Qty" },
            },
          },
        },
      },
    },
    formProps: { useTableForArrayFields: true },
    formData: { lines: [{ name: "A", qty: 1 }, { name: "Bo", qty: 2 }] },
    expect: {
      submit: {
        errors: ["lines.0.name:minLength"],
        errorShown: {
          root_lines_0_name: true,
          root_lines_0_qty: false,
          root_lines_1_name: false,
        },
      },
    },
  },
  {
    name: "table-mode arrays: ui:order and a hidden column",
    covers: ["useTableForArrayFields", "ui:order", "ui:widget: hidden"],
    schema: {
      type: "object",
      properties: {
        lines: {
          type: "array",
          items: {
            type: "object",
            properties: {
              a: { type: "string", title: "A" },
              b: { type: "string", title: "B" },
              c: { type: "string", title: "C" },
            },
          },
        },
      },
    },
    uiSchema: {
      lines: { items: { "ui:order": ["c", "*"], b: { "ui:widget": "hidden" } } },
    },
    formProps: { useTableForArrayFields: true },
    formData: { lines: [{ a: "1", b: "2", c: "3" }] },
    expect: {
      fields: ["root_lines_0_c", "root_lines_0_a"],
      absent: ["root_lines_0_b"],
    },
  },
];
