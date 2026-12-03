/**
 * @time-zone America/New_York
 */
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { RJSFSchema } from "@rjsf/utils";
import { SchemaForm } from "../custom/schema-form";

/**
 * A `format: "date"` field went through a Date and back:
 * - the saved "2024-05-06" was read as UTC midnight, so in a zone behind UTC
 *   the picker showed the 5th;
 * - a picked day was turned into midnight in the tenant's time zone and then
 *   cut from its UTC ISO string, so for a tenant zone ahead of UTC it was
 *   stored as the day before.
 * The widget now hands the calendar day over as it is, both ways.
 *
 * The process runs in New York (behind UTC) with a tenant in Istanbul (ahead).
 */
const schema: RJSFSchema = {
  type: "object",
  properties: {
    due: { type: "string", format: "date", title: "Due" },
  },
};

function segments(container: HTMLElement) {
  return Array.from(
    container.querySelectorAll<HTMLElement>(
      '[data-testid="root_due_calendar_input_1"] [role="spinbutton"]'
    )
  );
}

function segment(container: HTMLElement, type: string) {
  return segments(container).find(
    (el) => el.getAttribute("data-type") === type
  )!;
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

describe("SchemaForm date-only field across time zones", () => {
  it("runs behind UTC", () => {
    expect(new Date(2024, 4, 6).getTimezoneOffset()).toBeGreaterThan(0);
  });

  it("shows the saved calendar day", async () => {
    const { container } = render(
      <SchemaForm schema={schema} formData={{ due: "2024-05-06" }} />
    );
    await settle();
    expect(segment(container, "day").textContent).toBe("06");
    expect(segment(container, "month").textContent).toBe("05");
  });

  it("stores the picked calendar day", async () => {
    const onSubmit = jest.fn();
    const { container } = render(
      <SchemaForm
        schema={schema}
        formData={{ due: "2024-05-06" }}
        onSubmit={onSubmit}
      />
    );
    await settle();
    await userEvent.click(segment(container, "day"));
    await userEvent.keyboard("{ArrowUp}");
    await userEvent.click(screen.getByRole("button", { name: /submit/i }));

    expect(onSubmit.mock.calls[0][0].formData.due).toBe("2024-05-07");
  });

  it("reads formatMinimum as a calendar day", async () => {
    const { container } = render(
      <SchemaForm
        schema={{
          type: "object",
          properties: {
            due: {
              type: "string",
              format: "date",
              title: "Due",
              formatMinimum: "2024-05-06",
            },
          },
        }}
        formData={{ due: "2024-05-06" }}
      />
    );
    await settle();
    await userEvent.click(
      container.querySelector<HTMLElement>(
        '[data-testid="root_due_calendar_icon"]'
      )!
    );
    const cell = (day: string) =>
      screen
        .getAllByRole("button")
        .find(
          (el) =>
            el.closest('[role="gridcell"]') &&
            el.textContent === day &&
            !el.hasAttribute("data-outside-month")
        )!;
    // the minimum is the 6th itself, not the 5th (UTC midnight in New York)
    expect(cell("5")).toHaveAttribute("aria-disabled", "true");
    expect(cell("6")).not.toHaveAttribute("aria-disabled", "true");
  });
});
