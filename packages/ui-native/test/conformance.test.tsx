/**
 * Native runner for the SchemaForm conformance cases
 * (packages/schema-form-core/conformance/cases.ts, shared with the web runner
 * in src/test/schema-form-conformance.test.tsx): renders each case with the
 * native theme, alone and through NativeSchemaForm (the shared core), and
 * checks the same expectations against the native tree.
 */
import { defaultValidator as validator } from "@ayasofyazilim-clomerce/schema-form-core";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { createRef } from "react";
import {
  cases,
  type ConformanceCase,
} from "../../schema-form-core/conformance/cases";
import {
  NativeForm,
  NativeSchemaForm,
  standInSubmitEvent,
  type NativeSchemaFormHandle,
} from "../src/schema-form";

type ReactTestInstance = ReturnType<typeof screen.getByTestId>;

// the cases render whole forms (choice widgets included) and run under load in CI: the default 5 s is too tight
jest.setTimeout(30_000);

const settle = () =>
  act(async () => {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  });

function textOf(node: ReactTestInstance | string): string {
  if (typeof node === "string") return node;
  return node.children.map(textOf).join("");
}

/** testIDs of host elements, in render order. */
function renderOrder(): string[] {
  const out: string[] = [];
  const walk = (node: unknown) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) return node.forEach(walk);
    const n = node as { props?: { testID?: string }; children?: unknown };
    if (n.props?.testID) out.push(n.props.testID);
    walk(n.children);
  };
  walk(screen.toJSON());
  return out;
}

function isLocked(el: ReactTestInstance): boolean {
  const p = el.props as Record<string, unknown> & {
    accessibilityState?: { disabled?: boolean };
  };
  return (
    p.editable === false ||
    p.disabled === true ||
    p.accessibilityState?.disabled === true ||
    p["aria-disabled"] === true
  );
}

function options(id: string) {
  return screen
    .queryAllByTestId(new RegExp(`^${id}-\\d+$`))
    .map((el) => ({ label: textOf(el), disabled: isLocked(el) }));
}

function ancestorWithTestId(el: ReactTestInstance, testID: string) {
  let node: ReactTestInstance | null = el.parent;
  while (node) {
    if ((node.props as { testID?: string }).testID === testID) return node;
    node = node.parent;
  }
  return null;
}

async function run(c: ConformanceCase, withCore: boolean) {
  const ref = createRef<NativeSchemaFormHandle>();
  const onSubmit = jest.fn();
  const onError = jest.fn();
  render(
    withCore ? (
      <NativeSchemaForm
        formRef={ref}
        schema={c.schema}
        uiSchema={c.uiSchema as never}
        formData={c.formData as never}
        useTableForArrayFields={c.formProps?.useTableForArrayFields}
        onSubmit={onSubmit}
        onError={onError}
      />
    ) : (
      <NativeForm
        ref={ref as never}
        schema={c.schema as never}
        uiSchema={c.uiSchema as never}
        formData={c.formData}
        validator={validator}
        showErrorList={false}
        formContext={{
          submit: () => ref.current?.onSubmit(standInSubmitEvent()),
          useTableForArrayFields: c.formProps?.useTableForArrayFields,
        }}
        onSubmit={onSubmit}
        onError={onError}
      />
    )
  );
  await settle();

  for (const step of c.steps ?? []) {
    if (step.type === "input") {
      fireEvent.changeText(screen.getByTestId(step.id), step.text);
    } else {
      fireEvent.press(screen.getByTestId(step.id));
    }
    await settle();
  }

  const e = c.expect;

  if (e.fields) {
    const order = renderOrder();
    expect(e.fields.filter((id) => !order.includes(id))).toEqual([]);
    expect(order.filter((id) => e.fields!.includes(id))).toEqual(e.fields);
  }
  for (const id of e.absent ?? []) {
    expect({ id, rendered: screen.queryByTestId(id) !== null }).toEqual({
      id,
      rendered: false,
    });
  }
  for (const [id, text] of Object.entries(e.labels ?? {})) {
    const label = screen.queryByTestId(`${id}_label`);
    expect({
      id,
      label: label ? textOf(label).replace(/\*\s*$/, "").trim() : null,
    }).toEqual({ id, label: text });
  }
  for (const [id, text] of Object.entries(e.placeholders ?? {})) {
    expect({
      id,
      placeholder: screen.getByTestId(id).props.placeholder,
    }).toEqual({ id, placeholder: text });
  }
  for (const id of e.locked ?? []) {
    expect({ id, locked: isLocked(screen.getByTestId(id)) }).toEqual({
      id,
      locked: true,
    });
  }
  for (const id of e.unlocked ?? []) {
    expect({ id, locked: isLocked(screen.getByTestId(id)) }).toEqual({
      id,
      locked: false,
    });
  }
  for (const [id, labels] of Object.entries(e.options ?? {})) {
    expect({ id, options: options(id).map((o) => o.label) }).toEqual({
      id,
      options: labels,
    });
  }
  for (const [id, labels] of Object.entries(e.disabledOptions ?? {})) {
    expect({
      id,
      disabled: options(id)
        .filter((o) => o.disabled)
        .map((o) => o.label),
    }).toEqual({ id, disabled: labels });
  }
  if (e.submitText !== undefined) {
    const button = screen.queryByTestId("submit");
    expect(button ? textOf(button).trim() : null).toBe(e.submitText);
  }
  for (const [id, can] of Object.entries(e.canAdd ?? {})) {
    expect({
      id,
      canAdd: screen.queryByTestId(`${id}__add`) !== null,
    }).toEqual({ id, canAdd: can });
  }
  for (const [id, can] of Object.entries(e.canRemove ?? {})) {
    expect({
      id,
      canRemove: screen.queryByTestId(`${id}_0__remove`) !== null,
    }).toEqual({ id, canRemove: can });
  }
  if (e.rows) {
    const rowOf = (id: string) => {
      const col = ancestorWithTestId(screen.getByTestId(id), "grid-col");
      return col ? ancestorWithTestId(col, "grid-row") : null;
    };
    for (const row of e.rows) {
      const rowEls = row.map(rowOf);
      expect({
        row,
        sameRow: rowEls.every((r) => r && r === rowEls[0]),
      }).toEqual({ row, sameRow: true });
    }
    const firsts = e.rows.map((row) => rowOf(row[0]!));
    expect({ rows: e.rows.length, distinct: new Set(firsts).size }).toEqual({
      rows: e.rows.length,
      distinct: e.rows.length,
    });
  }

  if (e.submit) {
    await act(async () => {
      ref.current!.onSubmit(standInSubmitEvent());
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    });
    if ("data" in e.submit) {
      expect(onError).not.toHaveBeenCalled();
      expect(onSubmit.mock.calls[0]?.[0]?.formData).toEqual(e.submit.data);
    }
    if (e.submit.errors) {
      expect(onSubmit).not.toHaveBeenCalled();
      const errors = (onError.mock.calls.at(-1)?.[0] ?? []) as {
        property?: string;
        name?: string;
      }[];
      expect(
        errors
          .map((er) => `${(er.property ?? "").replace(/^\./, "")}:${er.name}`)
          .sort()
      ).toEqual(e.submit.errors);
    }
    for (const [id, shown] of Object.entries(e.submit.errorShown ?? {})) {
      const err = screen.queryByTestId(`${id}__error`);
      expect({ id, shown: Boolean(err && textOf(err).trim()) }).toEqual({
        id,
        shown,
      });
    }
  }
}

describe("SchemaForm conformance (native theme, plain RJSF Form)", () => {
  it.each(cases.map((c) => [c.name, c] as const))("%s", async (_name, c) => {
    await run(c, false);
  });
});

describe("SchemaForm conformance (NativeSchemaForm: native theme + shared core)", () => {
  it.each(cases.map((c) => [c.name, c] as const))("%s", async (_name, c) => {
    await run(c, true);
  });
});
