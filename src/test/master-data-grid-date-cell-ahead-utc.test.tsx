/**
 * @time-zone Europe/Istanbul
 */
import { act, render, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Column, Row } from "@tanstack/react-table";
import { CellRenderer } from "../custom/master-data-grid/components/table/cell-renderer";

// #1166: editing a `format: "date"` cell with a tenant zone ahead of UTC.
// Without `useTime` the picker reports the picked day as midnight in
// `localStorage.tenantTimeZone`; the cell cut the day from that moment's UTC
// ISO string, so picking 10 Dec saved "2026-12-09".

type Item = { due: string };

function renderCell(value: string) {
  const onUpdate = jest.fn();
  const { container } = render(
    <CellRenderer<Item>
      value={value}
      row={{ original: { due: value } } as unknown as Row<Item>}
      column={{ id: "due" } as unknown as Column<Item>}
      columnId="due"
      fieldName="due"
      schemaProperty={{ type: "string", format: "date", title: "Due" }}
      isEditing
      editable
      onUpdate={onUpdate}
    />
  );
  return { container, onUpdate };
}

function segment(container: HTMLElement, type: string) {
  return container.querySelector<HTMLElement>(
    `[data-testid$="_calendar_input_1"] [role="spinbutton"][data-type="${type}"]`
  )!;
}

function shownDay(container: HTMLElement) {
  return ["year", "month", "day"]
    .map((type) => segment(container, type).textContent)
    .join("-");
}

async function settle() {
  // the picker is lazy-loaded
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

beforeEach(() => {
  localStorage.setItem("tenantTimeZone", "Europe/Istanbul");
});
afterEach(() => {
  localStorage.removeItem("tenantTimeZone");
});

describe("master-data-grid date cell editing with a zone ahead of UTC", () => {
  it("runs ahead of UTC", () => {
    expect(new Date(2026, 11, 10).getTimezoneOffset()).toBeLessThan(0);
  });

  it("opens a stored day on that day", async () => {
    const { container, onUpdate } = renderCell("2026-12-10");
    await settle();
    expect(shownDay(container)).toBe("2026-12-10");
    expect(onUpdate).not.toHaveBeenCalled();
  });

  it("saves the picked day, not the day before", async () => {
    const { container, onUpdate } = renderCell("2026-12-09");
    await settle();
    await userEvent.click(segment(container, "day"));
    await userEvent.keyboard("{ArrowUp}");

    expect(shownDay(container)).toBe("2026-12-10");
    await waitFor(() => expect(onUpdate).toHaveBeenCalled());
    expect(onUpdate).toHaveBeenLastCalledWith("2026-12-10");
  });
});
