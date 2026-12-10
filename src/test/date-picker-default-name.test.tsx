import { act, render, screen } from "@testing-library/react";
import type { RJSFSchema } from "@rjsf/utils";
import { DatePicker, DateRangePicker } from "../custom/date-picker";
import { SchemaForm } from "../custom/schema-form";

/**
 * #1170: DatePicker and DateRangePicker were announced as "x" when no text was
 * passed, and the min/max range lived only in a hover tooltip on an icon that
 * keyboard and screen-reader users could not reach.
 */
async function settle() {
  // the SchemaForm date picker is lazy-loaded
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

describe("DatePicker default name", () => {
  it('is "Date" when no text is passed', () => {
    render(<DatePicker id="d" />);
    expect(screen.getByRole("group", { name: "Date" })).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "x" })).toBeNull();
  });

  it("still takes the name from translations", () => {
    render(<DatePicker id="d" translations={{ "DatePicker.label": "Tarih" }} />);
    expect(screen.getByRole("group", { name: "Tarih" })).toBeInTheDocument();
  });

  it("is the visible label alone when one is passed", () => {
    render(<DatePicker id="d" label="Due" />);
    expect(screen.getByRole("group", { name: "Due" })).toBeInTheDocument();
  });
});

describe("DateRangePicker default name", () => {
  it('is "Date range" when no text is passed', () => {
    render(<DateRangePicker id="r" />);
    expect(
      screen.getByRole("group", { name: "Date range" })
    ).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "x" })).toBeNull();
  });

  it("still takes the name from translations", () => {
    render(
      <DateRangePicker
        id="r"
        translations={{ "DatePicker.label": "Tarih aralığı" }}
      />
    );
    expect(
      screen.getByRole("group", { name: "Tarih aralığı" })
    ).toBeInTheDocument();
  });

  it("is the visible label alone when one is passed", () => {
    render(<DateRangePicker id="r" label="Stay" />);
    expect(screen.getByRole("group", { name: "Stay" })).toBeInTheDocument();
  });
});

describe("DatePicker min/max range", () => {
  const min = new Date(2026, 0, 5);
  const max = new Date(2026, 1, 10);

  it("describes both ends on the field", () => {
    render(<DatePicker id="d" locale="en-US" minDate={min} maxDate={max} />);
    expect(screen.getByRole("group", { name: "Date" })).toHaveAccessibleDescription(
      "Jan 5, 2026 – Feb 10, 2026"
    );
  });

  it("describes a lower bound with the From text passed in", () => {
    render(
      <DatePicker
        id="d"
        locale="en-US"
        minDate={min}
        translations={{ "DatePicker.from": "Başlangıç" }}
      />
    );
    expect(screen.getByRole("group", { name: "Date" })).toHaveAccessibleDescription(
      "Başlangıç Jan 5, 2026"
    );
  });

  it('describes an upper bound with "To" by default', () => {
    render(<DatePicker id="d" locale="en-US" maxDate={max} />);
    expect(screen.getByRole("group", { name: "Date" })).toHaveAccessibleDescription(
      "To Feb 10, 2026"
    );
  });

  it("adds no description without a range", () => {
    render(<DatePicker id="d" />);
    expect(
      screen.getByRole("group", { name: "Date" })
    ).not.toHaveAttribute("aria-describedby");
  });
});

describe("SchemaForm date field name", () => {
  it("is the field's title", async () => {
    const schema: RJSFSchema = {
      type: "object",
      properties: { due: { type: "string", format: "date", title: "Due" } },
    };
    render(<SchemaForm schema={schema} />);
    await settle();
    expect(screen.getByRole("group", { name: "Due" })).toBeInTheDocument();
  });

  it('is "Date" when the field has no label', async () => {
    const schema: RJSFSchema = { type: "string", format: "date" };
    render(<SchemaForm schema={schema} />);
    await settle();
    expect(screen.getByRole("group", { name: "Date" })).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "x" })).toBeNull();
  });
});
