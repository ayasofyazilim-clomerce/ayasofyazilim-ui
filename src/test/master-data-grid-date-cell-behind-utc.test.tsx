/**
 * @time-zone America/New_York
 */
import { act, render, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Column, Row } from "@tanstack/react-table";
import { CellRenderer } from "../custom/master-data-grid/components/table/cell-renderer";

// #1166: editing a `format: "date"` cell in a browser behind UTC. The cell
// read a stored "2026-12-10" with `new Date(...)`, UTC midnight, and the
// picker reads its `defaultValue` in the browser's zone, so the cell opened
// on 9 Dec; a pick from there then saved the day before the one meant.

type Item = { due: string };

function renderCell(value: string, format: "date" | "date-time" = "date") {
  const onUpdate = jest.fn();
  const { container } = render(
    <CellRenderer<Item>
      value={value}
      row={{ original: { due: value } } as unknown as Row<Item>}
      column={{ id: "due" } as unknown as Column<Item>}
      columnId="due"
      fieldName="due"
      schemaProperty={{ type: "string", format, title: "Due" }}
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

afterEach(() => {
  localStorage.removeItem("tenantTimeZone");
});

describe("master-data-grid date cell editing in a browser behind UTC", () => {
  it("runs behind UTC", () => {
    expect(new Date(2026, 11, 10).getTimezoneOffset()).toBeGreaterThan(0);
  });

  it("opens a stored day on that day", async () => {
    const { container, onUpdate } = renderCell("2026-12-10");
    await settle();
    expect(shownDay(container)).toBe("2026-12-10");
    expect(onUpdate).not.toHaveBeenCalled();
  });

  it("saves the picked day with no tenant zone (UTC)", async () => {
    const { container, onUpdate } = renderCell("2026-12-10");
    await settle();
    await userEvent.click(segment(container, "day"));
    await userEvent.keyboard("{ArrowUp}");

    expect(shownDay(container)).toBe("2026-12-11");
    await waitFor(() => expect(onUpdate).toHaveBeenCalled());
    expect(onUpdate).toHaveBeenLastCalledWith("2026-12-11");
  });

  it("saves the picked day with a tenant zone ahead of UTC", async () => {
    localStorage.setItem("tenantTimeZone", "Europe/Istanbul");
    const { container, onUpdate } = renderCell("2026-12-10");
    await settle();
    await userEvent.click(segment(container, "day"));
    await userEvent.keyboard("{ArrowUp}");

    expect(shownDay(container)).toBe("2026-12-11");
    await waitFor(() => expect(onUpdate).toHaveBeenCalled());
    expect(onUpdate).toHaveBeenLastCalledWith("2026-12-11");
  });

  it("still saves a date-time cell as an ISO moment", async () => {
    const { container, onUpdate } = renderCell(
      "2026-12-10T15:30:00.000Z",
      "date-time"
    );
    await settle();
    await userEvent.click(segment(container, "day"));
    await userEvent.keyboard("{ArrowUp}");

    await waitFor(() => expect(onUpdate).toHaveBeenCalled());
    expect(onUpdate).toHaveBeenLastCalledWith("2026-12-11T15:30:00.000Z");
  });
});
