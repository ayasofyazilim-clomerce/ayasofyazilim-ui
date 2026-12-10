import { act, render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { SchemaForm } from "../custom/schema-form";
import {
  cases,
  type ConformanceCase,
} from "../../packages/schema-form-core/conformance/cases";

/**
 * Web runner for the SchemaForm conformance cases: renders each case with
 * SchemaForm and checks its expectations against the DOM. A native runner
 * checks the same cases against the React Native registry.
 */

beforeAll(() => {
  // comboboxes and some primitives pick a layout with useMediaQuery
  window.matchMedia =
    window.matchMedia ||
    ((query: string) =>
      ({
        matches: false,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        dispatchEvent: () => false,
        onchange: null,
      }) as unknown as MediaQueryList);
});

const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

function byId(container: HTMLElement, id: string): HTMLElement | null {
  const el = container.querySelector<HTMLElement>(`#${CSS.escape(id)}`);
  if (el instanceof HTMLInputElement && el.type === "hidden") return null;
  return el;
}

/** The field's element, or for a choice group its first option. */
function fieldEl(container: HTMLElement, id: string): HTMLElement | null {
  return byId(container, id) ?? byId(container, `${id}-0`);
}

function isLocked(el: HTMLElement): boolean {
  return (
    el.hasAttribute("disabled") ||
    el.hasAttribute("readonly") ||
    el.getAttribute("aria-disabled") === "true" ||
    el.getAttribute("aria-readonly") === "true" ||
    el.hasAttribute("data-disabled")
  );
}

function labelOf(container: HTMLElement, id: string): string | null {
  const label = container.querySelector(`label[for="${CSS.escape(id)}"]`);
  if (!label) return null;
  return (label.textContent ?? "").replace(/\*\s*$/, "").trim();
}

function radioOptions(container: HTMLElement, id: string) {
  return Array.from(
    container.querySelectorAll<HTMLElement>(`[id^="${CSS.escape(id)}-"]`)
  ).map((item) => ({
    label: labelOf(container, item.id) ?? "",
    disabled: isLocked(item),
  }));
}

async function run(c: ConformanceCase) {
  const ref = createRef<{ submit: () => void }>();
  const onSubmit = jest.fn();
  const onError = jest.fn();
  const view = render(
    <SchemaForm
      ref={ref as never}
      schema={c.schema}
      uiSchema={c.uiSchema as never}
      formData={c.formData as never}
      useTableForArrayFields={c.formProps?.useTableForArrayFields}
      onSubmit={onSubmit}
      onError={onError}
    />
  );
  await settle();
  const { container } = view;

  for (const step of c.steps ?? []) {
    const el = byId(container, step.id);
    if (!el) throw new Error(`step target ${step.id} not rendered`);
    if (step.type === "input") {
      await userEvent.clear(el);
      if (step.text) await userEvent.type(el, step.text);
    } else {
      await userEvent.click(el);
    }
  }

  const e = c.expect;

  if (e.fields) {
    const found = e.fields.map((id) => ({ id, el: fieldEl(container, id) }));
    expect(found.filter((f) => !f.el).map((f) => f.id)).toEqual([]);
    const order = found
      .map((f) => f.el!)
      .every(
        (el, i, all) =>
          i === 0 ||
          Boolean(
            all[i - 1]!.compareDocumentPosition(el) &
              Node.DOCUMENT_POSITION_FOLLOWING
          )
      );
    expect({ order: e.fields, inOrder: order }).toEqual({
      order: e.fields,
      inOrder: true,
    });
  }
  for (const id of e.absent ?? []) {
    expect({ id, rendered: Boolean(byId(container, id)) }).toEqual({
      id,
      rendered: false,
    });
  }
  for (const [id, text] of Object.entries(e.labels ?? {})) {
    expect({ id, label: labelOf(container, id) }).toEqual({ id, label: text });
  }
  for (const [id, text] of Object.entries(e.placeholders ?? {})) {
    expect({ id, placeholder: byId(container, id)?.getAttribute("placeholder") }).toEqual({
      id,
      placeholder: text,
    });
  }
  for (const id of e.locked ?? []) {
    const el = byId(container, id);
    expect({ id, locked: Boolean(el && isLocked(el)) }).toEqual({ id, locked: true });
  }
  for (const id of e.unlocked ?? []) {
    const el = byId(container, id);
    expect({ id, locked: Boolean(el && isLocked(el)) }).toEqual({ id, locked: false });
  }
  for (const [id, labels] of Object.entries(e.options ?? {})) {
    expect({ id, options: radioOptions(container, id).map((o) => o.label) }).toEqual({
      id,
      options: labels,
    });
  }
  for (const [id, labels] of Object.entries(e.disabledOptions ?? {})) {
    expect({
      id,
      disabled: radioOptions(container, id)
        .filter((o) => o.disabled)
        .map((o) => o.label),
    }).toEqual({ id, disabled: labels });
  }
  if (e.submitText !== undefined) {
    const button = container.querySelector('button[type="submit"]');
    expect(button ? (button.textContent ?? "").trim() : null).toBe(e.submitText);
  }
  for (const [id, can] of Object.entries(e.canAdd ?? {})) {
    expect({ id, canAdd: Boolean(byId(container, `${id}__add`)) }).toEqual({ id, canAdd: can });
  }
  for (const [id, can] of Object.entries(e.canRemove ?? {})) {
    expect({ id, canRemove: Boolean(byId(container, `${id}_0__remove`)) }).toEqual({
      id,
      canRemove: can,
    });
  }
  if (e.rows) {
    const rowOf = (id: string) => byId(container, id)?.closest("[xs]")?.parentElement;
    for (const row of e.rows) {
      const rowEls = row.map(rowOf);
      expect({ row, sameRow: rowEls.every((r) => r && r === rowEls[0]) }).toEqual({
        row,
        sameRow: true,
      });
    }
    const firsts = e.rows.map((row) => rowOf(row[0]!));
    expect({ rows: e.rows.length, distinct: new Set(firsts).size }).toEqual({
      rows: e.rows.length,
      distinct: e.rows.length,
    });
  }

  if (e.submit) {
    await act(async () => {
      ref.current!.submit();
      await new Promise((resolve) => setTimeout(resolve, 0));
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
      ).toEqual(
        e.submit.errors
      );
    }
    for (const [id, shown] of Object.entries(e.submit.errorShown ?? {})) {
      const text = container.querySelector(`#${CSS.escape(`${id}__error`)}`)?.textContent ?? "";
      expect({ id, shown: text.trim().length > 0 }).toEqual({ id, shown });
    }
  }
}

describe("SchemaForm conformance (web)", () => {
  // the phone case types into a field that re-formats on every key: slower than Jest's 5 s default
  it.each(cases.map((c) => [c.name, c] as const))(
    "%s",
    async (_name, c) => {
      await run(c);
    },
    20_000
  );
});
