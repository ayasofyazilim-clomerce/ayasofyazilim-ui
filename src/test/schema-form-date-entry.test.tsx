import {
  Activity,
  type ComponentProps,
  createRef,
  type ReactNode,
  StrictMode,
  Suspense,
  use,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { RJSFSchema } from "@rjsf/utils";
import { SchemaForm, type SchemaFormProps } from "../custom/schema-form";
// The date widget loads this on demand, which can outlast a test's timeout.
import "../custom/date-picker";

const schema: RJSFSchema = {
  type: "object",
  properties: {
    name: { type: "string", title: "Name" },
    due: { type: "string", format: "date", title: "Due" },
    end: { type: "string", format: "date", title: "End" },
  },
};
type Data = Record<string, unknown>;
type Props = Partial<SchemaFormProps<Data>>;
const seed: Data = { due: "2026-12-31", end: "2026-05-31" };

const INCOMPLETE = "Enter the whole date, or clear it.";
const IMPOSSIBLE = "31/02/2026 is not a date. Enter another day.";
const ADJUSTED =
  "31/02/2026 is not a date, so it was changed to 28/02/2026. Check it and save again.";

const box = (id = "due") => document.getElementById(`root_${id}`)!;
const part = (type: string, id = "due") =>
  box(id).querySelector<HTMLElement>(`[data-type="${type}"]`)!;
const text = (id = "due") =>
  box(id).querySelector("[data-testid$=_calendar_input_1]")!.textContent;
const save = () =>
  document.querySelector<HTMLButtonElement>('button[type="submit"]')!;
const error = (message: string | RegExp) => screen.queryByText(message);
const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
  });

let clock = 0;
/** More than a double click later. */
const pause = () => {
  clock += 1000;
};
beforeEach(() => {
  const now = performance.now.bind(performance);
  jest.spyOn(performance, "now").mockImplementation(() => now() + clock);
});
afterEach(() => jest.restoreAllMocks());

function Controlled(props: SchemaFormProps<Data>) {
  const [data, setData] = useState(props.formData);
  return (
    <SchemaForm<Data>
      {...props}
      formData={data}
      onChange={(event) => {
        setData(event.formData);
        props.onChange?.(event);
      }}
    />
  );
}

async function setup(
  props: Props = {},
  wrap: (form: ReactNode, props: SchemaFormProps<Data>) => ReactNode = (form) =>
    form
) {
  const user = userEvent.setup();
  const onSubmit = jest.fn();
  const onError = jest.fn();
  const all: SchemaFormProps<Data> = {
    schema,
    formData: seed,
    formContext: { locale: "en-GB" },
    onSubmit: ({ formData }) => onSubmit(formData),
    onError,
    ...props,
  };
  const view = render(wrap(<SchemaForm<Data> {...all} />, all));
  await waitFor(() =>
    expect(document.querySelector('[data-type="month"]')).toBeTruthy()
  );
  await settle();
  return {
    ...view,
    user,
    onSubmit,
    onError,
    type: async (type: string, keys: string, id?: string) => {
      await user.click(part(type, id));
      await user.keyboard(keys);
    },
    submit: async () => {
      await user.click(save());
      await settle();
    },
  };
}

describe("a half-typed date", () => {
  it("blocks every submit, on an optional field too, and takes the focus", async () => {
    const { type, submit, onSubmit, onError } = await setup();
    await type("day", "{Backspace}{Backspace}");
    expect(error(INCOMPLETE)).not.toBeInTheDocument();

    for (let attempt = 0; attempt < 3; attempt++) {
      await submit();
      pause();
    }
    expect(onSubmit).not.toHaveBeenCalled();
    expect(onError.mock.calls[0][0]).toEqual([
      expect.objectContaining({ property: ".due", message: INCOMPLETE }),
    ]);
    expect(error(INCOMPLETE)).toBeInTheDocument();
    expect(part("day")).toHaveFocus();
    expect(part("day")).toHaveAttribute("aria-invalid", "true");
  });

  it("is sent once it is whole, without a word of the error to the app", async () => {
    const onChange = jest.fn();
    const { type, submit, onSubmit } = await setup({ onChange });
    await type("month", "{Backspace}{Backspace}");
    await submit();
    onChange.mockClear();

    await type("month", "10");
    expect(onChange.mock.calls.at(-1)[0]).toMatchObject({
      errors: [],
      errorSchema: {},
    });
    expect(error(INCOMPLETE)).not.toBeInTheDocument();
    await submit();
    expect(onSubmit).toHaveBeenCalledWith({ ...seed, due: "2026-10-31" });
  });

  it("clears its error when the same month is typed again", async () => {
    const { type, submit, onSubmit } = await setup();
    await type("month", "{Backspace}{Backspace}");
    await submit();
    await type("month", "12");
    await settle();
    expect(error(INCOMPLETE)).not.toBeInTheDocument();
    await submit();
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("is no error when the user empties the box, and the app hears so", async () => {
    const onChange = jest.fn();
    const { type, submit, onSubmit } = await setup({ onChange });
    await type("month", "{Backspace}{Backspace}");
    await submit();
    onChange.mockClear();
    for (const name of ["day", "year"])
      await type(name, "{Backspace}{Backspace}{Backspace}{Backspace}");
    expect(onChange.mock.calls.at(-1)[0].errors).toEqual([]);
    await submit();
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0][0].due).toBeUndefined();
  });

  it("does not block while the field is disabled", async () => {
    const { type, submit, onSubmit, rerender } = await setup();
    await type("day", "{Backspace}{Backspace}");
    await submit();
    rerender(
      <SchemaForm<Data>
        schema={schema}
        formData={seed}
        formContext={{ locale: "en-GB" }}
        uiSchema={{ due: { "ui:disabled": true } }}
        onSubmit={({ formData }) => onSubmit(formData)}
      />
    );
    await settle();
    expect(error(INCOMPLETE)).not.toBeInTheDocument();
    await submit();
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});

describe("a date the picker changed", () => {
  it("blocks the click that made it leave the box, and the next one sends it", async () => {
    const { type, submit, onSubmit } = await setup();
    await type("month", "02");
    await submit();
    expect(text()).toBe("28/02/2026");
    expect(error(ADJUSTED)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();

    pause();
    await submit();
    expect(onSubmit).toHaveBeenCalledWith({ ...seed, due: "2026-02-28" });
    expect(error(ADJUSTED)).not.toBeInTheDocument();
  });

  it("shows nothing before a submit", async () => {
    const { type, user } = await setup();
    await type("month", "02");
    await user.tab();
    await user.click(screen.getByLabelText("Name"));
    await settle();
    expect(text()).toBe("28/02/2026");
    expect(error(ADJUSTED)).not.toBeInTheDocument();
  });

  it("is not sent by a double click or a held Enter", async () => {
    const { type, user, onSubmit } = await setup();
    await type("month", "02");
    await user.dblClick(save());
    for (let repeat = 0; repeat < 8; repeat++) {
      clock += 200;
      fireEvent.submit(document.querySelector("form")!);
    }
    await settle();
    expect(onSubmit).not.toHaveBeenCalled();
    pause();
    await user.click(save());
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("blocks once for two of them", async () => {
    const { type, submit, onSubmit } = await setup();
    await type("month", "02");
    await type("month", "02", "end");
    await submit();
    expect(screen.getAllByText(ADJUSTED)).toHaveLength(2);
    pause();
    await submit();
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("blocks again when it is changed a second time", async () => {
    const { type, submit, onSubmit } = await setup();
    await type("month", "02");
    await submit();
    pause();
    await type("day", "{ArrowUp}");
    await submit();
    expect(
      error(ADJUSTED.replace("31/02/2026", "29/02/2026"))
    ).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("counts as unseen after an error about something else", async () => {
    const { type, submit, onSubmit } = await setup();
    await type("month", "02");
    // Enter in another way than by leaving the box.
    act(() => document.querySelector("form")!.requestSubmit());
    expect(error(IMPOSSIBLE)).toBeInTheDocument();
    pause();
    await submit();
    expect(error(ADJUSTED)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    pause();
    await submit();
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("blocks after a half-typed one was shown", async () => {
    const { type, submit, onSubmit } = await setup();
    await type("month", "{Backspace}{Backspace}");
    await submit();
    pause();
    await type("month", "02");
    await submit();
    expect(error(ADJUSTED)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it.each(["due", "name"])(
    "blocks with a server error on %s",
    async (member) => {
      const { type, submit, onSubmit } = await setup({
        serverErrors: [{ message: "Rejected.", members: [member] }],
      });
      expect(error("Rejected.")).toBeInTheDocument();
      await type("month", "02");
      await submit();
      expect(error(ADJUSTED)).toBeInTheDocument();
      expect(Boolean(error("Rejected."))).toBe(member === "name");
      pause();
      await submit();
      expect(onSubmit).toHaveBeenCalledTimes(1);
    }
  );
});

describe.each([
  ["a form with formData", {}, undefined],
  ["StrictMode", {}, (form: ReactNode) => <StrictMode>{form}</StrictMode>],
  [
    "a controlled form",
    {},
    (_: ReactNode, props: SchemaFormProps<Data>) => <Controlled {...props} />,
  ],
  [
    "a form without formData",
    {
      formData: undefined,
      schema: {
        ...schema,
        properties: {
          ...schema.properties,
          due: { type: "string", format: "date", default: seed.due },
          end: { type: "string", format: "date", default: seed.end },
        },
      },
    },
    undefined,
  ],
  ["liveValidate", { liveValidate: true }, undefined],
  [
    "liveValidate in a controlled form",
    { liveValidate: true },
    (_: ReactNode, props: SchemaFormProps<Data>) => <Controlled {...props} />,
  ],
] as [string, Props, Parameters<typeof setup>[1]][])(
  "in %s",
  (_name, props, wrap) => {
    it("keeps the picker and its focus when a shown error clears", async () => {
      const { type, submit, onSubmit } = await setup(props, wrap);
      await type("month", "{Backspace}{Backspace}");
      await submit();
      expect(error(INCOMPLETE)).toBeInTheDocument();
      const before = box();

      await type("month", "7");
      await settle();
      expect(error(INCOMPLETE)).not.toBeInTheDocument();
      expect(box()).toBe(before);
      expect(before).toContainElement(document.activeElement as HTMLElement);
      await submit();
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ due: "2026-07-31" })
      );
    });

    it("keeps the error while another field is edited", async () => {
      const { type, user, submit } = await setup(props, wrap);
      await type("month", "{Backspace}{Backspace}");
      await submit();
      await user.type(screen.getByLabelText("Name"), "ab");
      await settle();
      expect(error(INCOMPLETE)).toBeInTheDocument();
      expect(text()).toBe("31/mm/2026");
    });

    it("asks once about a changed date", async () => {
      const { type, submit, onSubmit } = await setup(props, wrap);
      await type("month", "02");
      await submit();
      expect(error(ADJUSTED)).toBeInTheDocument();
      expect(onSubmit).not.toHaveBeenCalled();
      pause();
      await submit();
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ due: "2026-02-28" })
      );
    });
  }
);

describe("with RJSF's own props", () => {
  it("noValidate: blocks, shows it, and does not post the form", async () => {
    const { type, submit, onSubmit, onError } = await setup({
      noValidate: true,
    });
    await type("month", "02");
    await submit();
    expect(error(ADJUSTED)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
    expect(part("day")).toHaveFocus();
    pause();
    expect(fireEvent.submit(document.querySelector("form")!)).toBe(false);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("ref.submit() is blocked too", async () => {
    const ref = createRef<{ submit: () => void }>();
    const { type, onSubmit } = await setup({
      ref: ref as unknown as Props["ref"],
    });
    await type("day", "{Backspace}{Backspace}");
    act(() => ref.current!.submit());
    expect(error(INCOMPLETE)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    await type("day", "15");
    act(() => ref.current!.submit());
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("shows other errors in the same go, and leaves the focus then", async () => {
    const { type, submit, onError } = await setup({
      schema: { ...schema, required: ["name"] },
      customValidate: (_data, errors) => {
        errors.end?.addError("Too late.");
        return errors;
      },
    });
    await type("day", "{Backspace}{Backspace}");
    await submit();
    expect(
      onError.mock.calls[0][0].map((e: { property: string }) => e.property)
    ).toEqual(expect.arrayContaining(["name", ".end", ".due"]));
    expect(error("Too late.")).toBeInTheDocument();
    expect(part("day")).not.toHaveFocus();
  });

  it("keeps a caller's extraErrors, which still do not block", async () => {
    const { type, submit, onSubmit } = await setup({
      extraErrors: { name: { __errors: ["Looks odd."] } } as Props["extraErrors"],
    });
    await type("day", "{Backspace}{Backspace}");
    await submit();
    expect(error("Looks odd.")).toBeInTheDocument();
    expect(error(INCOMPLETE)).toBeInTheDocument();
    await type("day", "15");
    await submit();
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(error("Looks odd.")).toBeInTheDocument();
  });

  it("logs the errors without onError, as RJSF does", async () => {
    const log = jest.spyOn(console, "error").mockImplementation(() => {});
    const { type, submit } = await setup({ onError: undefined });
    await type("day", "{Backspace}{Backspace}");
    await submit();
    expect(log).toHaveBeenCalledWith("Form validation failed", [
      expect.objectContaining({ message: INCOMPLETE }),
    ]);
  });

  it("renders a caller's tagName, also one written inline", async () => {
    const App = () => {
      const [count, setCount] = useState(0);
      return (
        <>
          <button onClick={() => setCount(count + 1)}>again</button>
          <SchemaForm<Data>
            schema={schema}
            formData={seed}
            formContext={{ locale: "en-GB" }}
            tagName={
              ((props: ComponentProps<"form">) => (
                <form {...props} data-own />
              )) as unknown as Props["tagName"]
            }
          />
        </>
      );
    };
    const { type, user, submit } = await setup({}, () => <App />);
    jest.spyOn(console, "error").mockImplementation(() => {});
    await type("day", "{Backspace}{Backspace}");
    await submit();
    expect(error(INCOMPLETE)).toBeInTheDocument();
    const form = document.querySelector("form[data-own]");
    expect(form).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "again" }));
    expect(document.querySelector("form[data-own]")).toBe(form);
    expect(text()).toBe("dd/12/2026");
  });

  it("ignores the submit of a form in a dialog inside it", async () => {
    const onInner = jest.fn((event) => event.preventDefault());
    const { type, user } = await setup({
      children: (
        <>
          {createPortal(
            <form onSubmit={onInner}>
              <button>inner</button>
            </form>,
            document.body
          )}
          <button type="submit">Save</button>
        </>
      ),
    });
    await type("day", "{Backspace}{Backspace}");
    await user.click(screen.getByRole("button", { name: "inner" }));
    await settle();
    expect(onInner).toHaveBeenCalledTimes(1);
    expect(error(INCOMPLETE)).not.toBeInTheDocument();
  });
});

describe("in an array", () => {
  const rows: Props = {
    schema: {
      type: "object",
      properties: {
        rows: {
          type: "array",
          items: {
            type: "object",
            properties: { due: { type: "string", format: "date" } },
          },
        },
      },
    },
    formData: { rows: [{ due: "2026-12-31" }, { due: "2026-05-31" }] },
  };
  const errorsAt = (index: number) =>
    document.getElementById(`root_rows_${index}_due__error`)?.textContent ?? "";

  it("moves with its row, and leaves nothing behind", async () => {
    const { type, user, submit, onSubmit } = await setup(rows);
    await type("day", "{Backspace}{Backspace}", "rows_1_due");
    await submit();
    expect(errorsAt(1)).toContain(INCOMPLETE);

    await user.click(document.getElementById("root_rows_0__remove")!);
    await settle();
    expect(errorsAt(0)).toContain(INCOMPLETE);
    expect(screen.getAllByText(INCOMPLETE)).toHaveLength(1);
    expect(text("rows_0_due")).toBe("dd/05/2026");

    await type("day", "15", "rows_0_due");
    await settle();
    expect(error(INCOMPLETE)).not.toBeInTheDocument();
    await submit();
    expect(onSubmit).toHaveBeenCalledWith({ rows: [{ due: "2026-05-15" }] });
  });

  it("goes with its row", async () => {
    const { type, user, submit, onSubmit } = await setup(rows);
    await type("day", "{Backspace}{Backspace}", "rows_1_due");
    await submit();
    await user.click(document.getElementById("root_rows_1__remove")!);
    await settle();
    expect(error(INCOMPLETE)).not.toBeInTheDocument();
    await submit();
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("works in a new row", async () => {
    const { type, user, submit, onSubmit } = await setup(rows);
    await user.click(document.getElementById("root_rows__add")!);
    await waitFor(() => expect(box("rows_2_due")).toBeTruthy());
    await type("day", "15", "rows_2_due");
    await submit();
    expect(errorsAt(2)).toContain(INCOMPLETE);
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe("the texts", () => {
  it("come from the form, or from the field", async () => {
    const { type, submit } = await setup({
      dateEntryLabels: {
        incomplete: "Tam tarih girin.",
        adjusted: ({ typedText, text }) => `${typedText} > ${text}`,
      },
      uiSchema: {
        end: { "ui:options": { labels: { incomplete: "Bitiş eksik." } } },
      },
    });
    await type("day", "{Backspace}{Backspace}");
    await type("day", "{Backspace}{Backspace}", "end");
    await submit();
    expect(error("Tam tarih girin.")).toBeInTheDocument();
    expect(error("Bitiş eksik.")).toBeInTheDocument();
    await type("day", "31");
    await type("month", "02");
    await submit();
    expect(error("31/02/2026 > 28/02/2026")).toBeInTheDocument();
  });

  it.each([false, true])(
    "that throw keep the browser from posting the form (noValidate: %s)",
    async (noValidate) => {
      const { type, submit, onSubmit } = await setup({
        noValidate,
        dateEntryLabels: {
          incomplete: () => {
            throw new Error("no such text");
          },
        },
      });
      await type("day", "{Backspace}{Backspace}");

      const thrown: string[] = [];
      const posts: boolean[] = [];
      const onThrow = (event: ErrorEvent) => {
        event.preventDefault();
        thrown.push(event.message);
      };
      const onPost = (event: Event) => {
        posts.push(!event.defaultPrevented);
        event.preventDefault();
      };
      window.addEventListener("error", onThrow);
      window.addEventListener("submit", onPost);
      try {
        await submit();
      } finally {
        window.removeEventListener("error", onThrow);
        window.removeEventListener("submit", onPost);
      }

      expect(thrown).toEqual([expect.stringContaining("no such text")]);
      expect(posts).toEqual([false]);
      expect(onSubmit).not.toHaveBeenCalled();
    }
  );

  it("that throw do not count as shown: a changed date still waits", async () => {
    let isBroken = true;
    const { type, submit, onSubmit } = await setup({
      dateEntryLabels: {
        adjusted: ({ typedText }) => {
          // The second date's text, when the first one has its own already.
          if (isBroken && typedText?.startsWith("31/06"))
            throw new Error("no such text");
          return `Changed from ${typedText}`;
        },
      },
    });
    await type("month", "02");
    await type("month", "06", "end");

    const thrown: string[] = [];
    const onThrow = (event: ErrorEvent) => {
      event.preventDefault();
      thrown.push(event.message);
    };
    window.addEventListener("error", onThrow);
    try {
      await submit();
      pause();
      await submit();
      pause();
    } finally {
      window.removeEventListener("error", onThrow);
    }
    expect(thrown).toHaveLength(2);
    expect(onSubmit).not.toHaveBeenCalled();

    isBroken = false;
    await submit();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(error("Changed from 31/02/2026")).toBeInTheDocument();
    expect(error("Changed from 31/06/2026")).toBeInTheDocument();

    pause();
    await submit();
    expect(onSubmit).toHaveBeenCalledWith({
      due: "2026-02-28",
      end: "2026-06-30",
    });
  });
});

it("a new value from the app replaces a half-typed date and its error", async () => {
  const { type, submit, rerender } = await setup();
  await type("day", "{Backspace}{Backspace}");
  await submit();
  rerender(
    <SchemaForm<Data>
      schema={schema}
      formData={{ ...seed, due: "2026-03-05" }}
      formContext={{ locale: "en-GB" }}
    />
  );
  await settle();
  expect(text()).toBe("05/03/2026");
  expect(error(INCOMPLETE)).not.toBeInTheDocument();
});

it.each([false, true, "onBlur"] as const)(
  "keeps the error when the app changes another field, or resets (liveValidate: %s)",
  async (liveValidate) => {
    const ref = createRef<{ reset: () => void }>();
    const form = (formData: Data) => (
      <SchemaForm<Data>
        ref={ref as unknown as Props["ref"]}
        schema={schema}
        formData={formData}
        formContext={{ locale: "en-GB" }}
        liveValidate={liveValidate}
        onError={() => {}}
      />
    );
    const { type, submit, rerender } = await setup({}, () => form(seed));
    // One Backspace on month 5: the form still holds the date it was given.
    await type("month", "{Backspace}", "end");
    await submit();
    rerender(form({ ...seed, name: "New" }));
    await settle();
    expect(text("end")).toBe("31/mm/2026");
    expect(error(INCOMPLETE)).toBeInTheDocument();

    act(() => ref.current!.reset());
    await settle();
    expect(text("end")).toBe("31/mm/2026");
    expect(error(INCOMPLETE)).toBeInTheDocument();
  }
);

describe.each([
  ["empty", ""],
  ["blank", "  "],
  ["a function that returns nothing", (() => undefined) as never],
])("a text that is %s", (_, label) => {
  const labels = { incomplete: label, impossible: label, adjusted: label };

  it("still blocks a half-typed date, with the default text", async () => {
    const { type, submit, onSubmit } = await setup({ dateEntryLabels: labels });
    await type("day", "{Backspace}{Backspace}");
    await submit();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(error(INCOMPLETE)).toBeInTheDocument();
  });

  it("still asks about a changed day, with the default text", async () => {
    const { type, submit, onSubmit } = await setup({ dateEntryLabels: labels });
    await type("day", "31");
    await type("month", "02");
    await submit();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(error(ADJUSTED)).toBeInTheDocument();
  });

  it("gives way to the form's text when it is the field's", async () => {
    const { type, submit, onSubmit } = await setup({
      dateEntryLabels: { incomplete: "Eksik." },
      uiSchema: { due: { "ui:options": { labels } } },
    });
    await type("day", "{Backspace}{Backspace}");
    await submit();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(error("Eksik.")).toBeInTheDocument();
  });
});

describe("a date with a time", () => {
  const at: Props = {
    schema: {
      type: "object",
      properties: {
        name: { type: "string", title: "Name" },
        at: { type: "string", format: "date-time" },
      },
    },
  };
  const minuteOf = (data: Data) => new Date(String(data.at)).getMinutes();

  it.each([undefined, { at: new Date(2026, 11, 31, 10, 30).toISOString() }])(
    "asks about a changed day after the time was typed, too (formData: %j)",
    async (formData) => {
      const { type, user, submit, onSubmit } = await setup({ ...at, formData });
      await type("day", "31022026", "at");
      await user.click(part("hour", "at"));
      await user.keyboard("0945");
      await submit();
      expect(
        error(
          "31/02/2026 09:45 is not a date, so it was changed to 28/02/2026 09:45. Check it and save again."
        )
      ).toBeInTheDocument();
      expect(onSubmit).not.toHaveBeenCalled();

      // The question was about the day: another time does not raise it again.
      pause();
      await type("minute", "{ArrowUp}", "at");
      await submit();
      expect(onSubmit).toHaveBeenCalledTimes(1);
      expect(minuteOf(onSubmit.mock.calls[0][0])).toBe(46);
    }
  );

  it.each([
    ["is stopped by another field", { required: ["name"] }],
    ["is sent, and the form stays open", {}],
  ])("does not ask again after a yes that %s", async (_name, extra) => {
    const { type, user, submit, onSubmit } = await setup({
      schema: { ...at.schema!, ...extra },
      formData: { at: new Date(2026, 11, 31, 10, 30).toISOString() },
    });
    await type("month", "02", "at");
    await submit();
    pause();
    await submit();
    onSubmit.mockClear();

    await user.type(screen.getByLabelText(/Name/), "a");
    await type("minute", "{ArrowUp}", "at");
    await submit();
    expect(onSubmit).toHaveBeenCalledTimes(1);

    // Another day that does not exist is a new question.
    await type("day", "{ArrowUp}", "at");
    await submit();
    expect(error(/^29\/02\/2026 10:31 is not a date/)).toBeInTheDocument();
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("does not ask again after the minutes were missing", async () => {
    const { type, submit, onSubmit } = await setup({
      ...at,
      formData: { at: new Date(2026, 11, 31, 10, 30).toISOString() },
    });
    await type("month", "02", "at");
    await submit();
    await type("minute", "{Backspace}{Backspace}", "at");
    await submit();
    pause();
    await type("minute", "45", "at");
    await submit();
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("points at the part of the time that is missing", async () => {
    const { type, submit, onSubmit } = await setup({
      ...at,
      formData: { at: new Date(2026, 11, 31, 10, 30).toISOString() },
    });
    await type("minute", "{Backspace}{Backspace}", "at");
    await submit();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(
      error("Enter the whole date and time, or clear the date.")
    ).toBeInTheDocument();
    expect(part("minute", "at")).toHaveFocus();
  });

  it("takes the app's text for a date when it has none for a time", async () => {
    const { type, submit } = await setup({
      ...at,
      formData: { at: new Date(2026, 11, 31, 10, 30).toISOString() },
      dateEntryLabels: { incomplete: "Eksik." },
    });
    await type("minute", "{Backspace}{Backspace}", "at");
    await submit();
    expect(error("Eksik.")).toBeInTheDocument();
  });
});

describe("a form that React hides and shows again", () => {
  let hide: () => void;
  let show: () => void;
  const InActivity = ({ children }: { children: ReactNode }) => {
    const [isHidden, setHidden] = useState(false);
    hide = () => setHidden(true);
    show = () => setHidden(false);
    return (
      <Activity mode={isHidden ? "hidden" : "visible"}>{children}</Activity>
    );
  };
  const Wait = ({ on }: { on: Promise<void> | undefined }) => {
    if (on) use(on);
    return null;
  };
  const InSuspense = ({ children }: { children: ReactNode }) => {
    const [promise, setPromise] = useState<Promise<void>>();
    hide = () =>
      setPromise(
        new Promise((resolve) => {
          show = resolve;
        })
      );
    return (
      <Suspense fallback="Loading">
        <Wait on={promise} />
        {children}
      </Suspense>
    );
  };

  describe.each([
    ["Activity", InActivity],
    ["Suspense", InSuspense],
  ])("%s", (_name, Hiding) => {
    const wrap = (form: ReactNode) => <Hiding>{form}</Hiding>;
    const hideAndShow = async () => {
      await act(async () => hide());
      expect(save()).not.toBeVisible();
      await act(async () => show());
      await settle();
      expect(save()).toBeVisible();
    };

    it.each([false, true])(
      "still knows of a half-typed date (error shown: %s)",
      async (isShown) => {
        const { type, submit, onSubmit } = await setup({}, wrap);
        await type("day", "{Backspace}{Backspace}");
        if (isShown) await submit();
        await hideAndShow();
        expect(text()).toBe("dd/12/2026");
        expect(Boolean(error(INCOMPLETE))).toBe(isShown);
        await submit();
        expect(error(INCOMPLETE)).toBeInTheDocument();
        expect(onSubmit).not.toHaveBeenCalled();
      }
    );

    it("still asks about a changed one", async () => {
      const { type, user, submit, onSubmit } = await setup({}, wrap);
      await type("month", "02");
      await user.tab();
      await user.click(screen.getByLabelText("Name"));
      await hideAndShow();
      await submit();
      expect(error(ADJUSTED)).toBeInTheDocument();
      expect(onSubmit).not.toHaveBeenCalled();
    });
  });
});

it("a field locked while half typed shows the date the form sends", async () => {
  let lock = () => {};
  const Locking = ({ form }: { form: SchemaFormProps<Data> }) => {
    const [isLocked, setLocked] = useState(false);
    lock = () => setLocked(true);
    return <SchemaForm<Data> {...form} readonly={isLocked} />;
  };
  const { type, submit, onSubmit } = await setup({}, (_, form) => (
    <Locking form={form} />
  ));
  await type("month", "{Backspace}", "end");
  await submit();
  act(() => lock());
  await settle();
  expect(text("end")).toBe("31/05/2026");
  expect(error(INCOMPLETE)).not.toBeInTheDocument();
  await submit();
  expect(onSubmit).toHaveBeenCalledWith(seed);
});

it("leaves the focus to a caller's focusOnFirstError function", async () => {
  const { type, submit } = await setup({
    focusOnFirstError: () => screen.getByLabelText("Name").focus(),
  });
  await type("day", "{Backspace}{Backspace}");
  await submit();
  expect(screen.getByLabelText("Name")).toHaveFocus();
});

it("follows a caller's tagName when it changes", async () => {
  const One = (props: ComponentProps<"form">) => <form {...props} data-is="1" />;
  const Two = (props: ComponentProps<"form">) => <form {...props} data-is="2" />;
  const form = (tagName: unknown, disabled: boolean) => (
    <SchemaForm<Data>
      schema={schema}
      formData={seed}
      disabled={disabled}
      tagName={tagName as Props["tagName"]}
    />
  );
  const { rerender } = await setup({}, () => form(One, false));
  expect(document.querySelector("form")).toHaveAttribute("data-is", "1");
  // RJSF compares functions as equal: it takes the new one with another change.
  rerender(form(Two, true));
  await settle();
  expect(document.querySelector("form")).toHaveAttribute("data-is", "2");
});

it("follows a tagName that changes to or from an element's name", async () => {
  const Own = (props: ComponentProps<"form">) => <form {...props} data-is="own" />;
  const form = (tagName: unknown) => (
    <SchemaForm<Data>
      id="own-form"
      schema={schema}
      formData={seed}
      tagName={tagName as Props["tagName"]}
    />
  );
  const { rerender } = await setup({}, () => form("form"));
  const element = () => document.getElementById("own-form");
  rerender(form("div"));
  expect(element()?.tagName).toBe("DIV");
  rerender(form(Own));
  expect(element()).toHaveAttribute("data-is", "own");
  rerender(form(undefined));
  expect(element()?.tagName).toBe("FORM");
  expect(element()).not.toHaveAttribute("data-is");
});
