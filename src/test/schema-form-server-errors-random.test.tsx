import { createRef, StrictMode, useState } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import type Form from "@rjsf/core";
import type { RJSFSchema } from "@rjsf/utils";
import { customizeValidator } from "@rjsf/validator-ajv8";
import {
  SchemaForm,
  type SchemaFormProps,
  type SchemaFormServerError,
} from "../custom/schema-form";

/**
 * Random but repeatable use of a form with open server errors. RJSF works out
 * its errors anew at many moments, and each could lose a mark without a word.
 * A failure prints the seed and the steps that led to it.
 */
/**
 * A few, for speed; any number is a seed. Another step changes what each seed
 * does, so choose them again then. At least two of these fail without: the row
 * check (16, 21), the errors handed over after a report (15, 23) or with new
 * data (16, 21, 22), and the submitted rows (13, 22).
 */
const SEEDS = [2, 13, 15, 16, 21, 22, 23, 25];
const STEPS = 10;

type Data = {
  a?: string;
  b?: string;
  code?: string;
  items?: { id?: string; name?: string; size?: string }[];
};
type Props = Partial<SchemaFormProps>;

const text = { type: "string" } as const;
const makeSchema = (more: object = {}, required: string[] = []): RJSFSchema => ({
  type: "object",
  required,
  properties: {
    a: text,
    b: text,
    code: { type: "string", minLength: 3 },
    items: {
      type: "array",
      items: { type: "object", properties: { id: text, name: text, size: text } },
    },
    ...more,
  },
});
const schemas = [
  makeSchema(),
  makeSchema({ more: { type: "string", default: "K" } }),
  makeSchema({ more: text }, ["more"]),
  makeSchema({}, ["code"]),
];
const FAILURE = [
  { message: "SRV a", members: ["a"] },
  { message: "SRV b", members: ["b"] },
  { message: "SRV name", members: ["items[0].name"] },
  { message: "SRV size", members: ["items[1].size"] },
  { message: "SRV general", members: [] },
] satisfies SchemaFormServerError[];
const record = (): Data => ({
  a: "1",
  b: "2",
  code: "long",
  items: [
    { id: "r1", name: "n", size: "s" },
    { id: "r2", name: "n", size: "s" },
  ],
});

const byId = (id: string) =>
  document.getElementById(`root_${id}`) as HTMLInputElement | null;
const valueOf = (id: string) => byId(id)?.value;
const line = () => screen.queryByRole("alert");
/** The server errors on screen, as [field, message]. */
const marks = () =>
  Array.from(document.querySelectorAll("[id$=__error]"))
    .flatMap((slot) =>
      Array.from(slot.children, (node) => ({
        field: slot.id.replace(/^root_|__error$/g, ""),
        message: node.textContent ?? "",
      }))
    )
    .filter(({ message }) => message.startsWith("SRV"));
const settle = () => act(async () => {});

async function play(seed: number, liveValidate: Props["liveValidate"]) {
  let state = seed;
  const random = (n: number) => {
    state = (state * 1103515245 + 12345) & 0x7fffffff;
    return (state >> 8) % n;
  };
  const isSeeded = random(4) > 0;
  const isRecalculated = isSeeded && random(2) === 0;
  const isStrict = random(2) === 0;

  const rowIds = () => ({
    "SRV name": valueOf("items_0_id"),
    "SRV size": valueOf("items_1_id"),
  });
  /** The rows the form was submitted with, when it was valid. */
  let submitted: ReturnType<typeof rowIds> | undefined;

  const ref = createRef<Form>();
  let update: (change: (props: Props) => Props) => void = () => {};
  function App() {
    const [props, setProps] = useState<Props>({
      schema: schemas[0],
      liveValidate,
      ...(isSeeded && { formData: record() }),
    });
    update = (change) => act(() => setProps(change));
    return (
      <SchemaForm
        {...props}
        schema={props.schema!}
        ref={ref as never}
        uiSchema={{ items: { "ui:options": { copyable: true } }, ...props.uiSchema }}
        onError={() => {}}
        onSubmit={() => (submitted = rowIds())}
        onChange={(event) => {
          if (!isRecalculated) return;
          const data = event.formData as Data;
          setProps((old) => ({
            ...old,
            formData: {
              ...data,
              code: `c${data.a}`,
              items: data.items?.map((row) => ({ ...row })),
            },
          }));
        }}
      />
    );
  }
  const { unmount } = render(
    isStrict ? (
      <StrictMode>
        <App />
      </StrictMode>
    ) : (
      <App />
    )
  );

  const change = (id: string, value: string) => {
    if (byId(id)) fireEvent.change(byId(id)!, { target: { value } });
  };
  const click = (id: string) => {
    if (byId(id)) fireEvent.click(byId(id)!);
  };
  /** Another version of the record, as an app would load it. */
  const load = (props: Props): Data => {
    const data = structuredClone((props.formData as Data) ?? record());
    data.code = ["x", "long", "longer"][random(3)];
    if (random(3) === 0) data.items?.reverse();
    if (random(4) === 0) data.a = `app${random(9)}`;
    if (random(4) === 0) data.items?.forEach((row) => (row.name = `app${random(9)}`));
    // The test's own realm: RJSF compares constructors too.
    return JSON.parse(JSON.stringify(data)) as Data;
  };

  let settled = new Set<string>();
  /** The id of the row each row error is about. */
  let rowOf: Record<string, string | undefined> = {};
  let alert: HTMLElement | null = null;
  const fail = async (rows = rowIds()) => {
    settled = new Set();
    update((old) => ({ ...old, serverErrors: [...FAILURE] }));
    await settle();
    rowOf = rows;
    alert = line();
  };
  /** The user edits a field: what it shows is settled. */
  const edit = (id: string, value: string) => {
    if (!byId(id)) return;
    for (const mark of marks()) if (mark.field === id) settled.add(mark.message);
    change(id, value);
  };

  if (!isSeeded) {
    for (const row of [0, 1]) {
      click("items__add");
      change(`items_${row}_id`, `r${row + 1}`);
    }
  }
  await fail();

  const liveModes = [false, true, "onBlur"] as const;
  const own = () =>
    (random(2) ? { a: { __errors: ["Own"] } } : undefined) as Props["extraErrors"];
  const withLoad = (props: Props): Props =>
    isSeeded ? { ...props, formData: load(props) } : props;
  const steps: Record<string, (step: number) => unknown> = {
    "edit a": (step) => edit("a", `u${step}`),
    "edit b": (step) => edit("b", `u${step}`),
    "edit code": (step) => edit("code", random(2) ? "y" : `long${step}`),
    "edit row 0 name": (step) => edit("items_0_name", `u${step}`),
    "edit row 0 size": (step) => edit("items_0_size", `u${step}`),
    "add a row": () => click("items__add"),
    "remove row 0": () => click("items_0__remove"),
    "move row 0 down": () => click("items_0__moveDown"),
    "copy row 0": () => click("items_0__copy"),
    blur: () => byId("code") && fireEvent.blur(byId("code")!),
    submit: () => fireEvent.click(screen.getByRole("button", { name: "Submit" })),
    reset: () => act(() => ref.current!.reset()),
    setFieldValue: (step) => act(() => ref.current!.setFieldValue("a", `s${step}`)),
    "new failure": () => fail(),
    "submit, change rows, then the answer": async (step) => {
      submitted = undefined;
      change("code", "long");
      steps.submit!(step);
      const rowChanges = ["add a row", "remove row 0", "move row 0 down", "copy row 0", "edit row 0 size", "load", "blur"];
      await steps[rowChanges[random(rowChanges.length)]!]!(step);
      if (random(2)) await settle();
      await fail(submitted);
    },
    load: () => update(withLoad),
    schema: () => update((old) => ({ ...old, schema: schemas[random(4)] })),
    "schema and load": () =>
      update((old) => withLoad({ ...old, schema: schemas[random(4)] })),
    extraErrors: () => update((old) => ({ ...old, extraErrors: own() })),
    "extraErrors and load": () =>
      update((old) => withLoad({ ...old, extraErrors: own() })),
    "liveValidate and load": () =>
      update((old) => withLoad({ ...old, liveValidate: liveModes[random(3)] })),
    "validator and noValidate": () =>
      update((old) => ({
        ...old,
        validator: customizeValidator() as never,
        noValidate: random(3) === 0,
      })),
    "uiSchema and omitting": () =>
      update((old) => ({
        ...old,
        uiSchema: { b: { "ui:title": `T${random(5)}` } },
        omitExtraData: random(2) === 0,
        liveOmit: random(2) === 0,
      })),
    "formData away or back": () =>
      isSeeded &&
      update((old) => ({ ...old, formData: old.formData ? undefined : record() })),
  };

  const findProblems = () => {
    const problems: string[] = [];
    const marked = marks();
    const said = line()?.firstElementChild?.textContent ?? "";
    const count = /the (\d+) marked/.exec(said)?.[1] ?? (said.includes("the marked") ? 1 : 0);
    if (Number(count) !== marked.length)
      problems.push(`the line says ${count}, ${marked.length} are marked`);
    const listed = Array.from(line()?.querySelectorAll("li") ?? [], (li) => li.textContent);
    for (const { message, members } of FAILURE) {
      const at = marked.filter((mark) => mark.message === message);
      const shown = at.length + listed.filter((item) => item === message).length;
      if (shown !== (settled.has(message) ? 0 : 1))
        problems.push(`${message} shows ${shown} times`);
      for (const { field } of at) {
        const row = /^items_(\d+)_/.exec(field)?.[1];
        if (row === undefined ? field !== members[0] : valueOf(`items_${row}_id`) !== rowOf[message])
          problems.push(`${message} is on ${field}`);
      }
    }
    if (line() !== alert) problems.push("the line is another element");
    return problems;
  };

  const trail: string[] = [];
  const names = Object.keys(steps);
  for (let step = 0; step < STEPS; step += 1) {
    const name = names[random(names.length)]!;
    trail.push(name);
    await steps[name]!(step);
    if (random(2)) await settle();
    const problems = findProblems();
    if (problems.length > 0)
      throw new Error(
        `seed ${seed}, step ${step}: ${problems.join("; ")}\n${JSON.stringify({ liveValidate, isSeeded, isRecalculated, isStrict, trail })}`
      );
  }
  unmount();
}

describe("SchemaForm serverErrors, used at random", () => {
  it.each([false, true, "onBlur"] as const)(
    "keeps the line, the marks and the list in step (liveValidate: %s)",
    async (liveValidate) => {
      for (const seed of SEEDS) await play(seed, liveValidate);
    },
    60_000
  );
});
