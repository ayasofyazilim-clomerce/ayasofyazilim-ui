import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { RJSFSchema } from "@rjsf/utils";
import { PasswordInput } from "../custom/password-input";
import { PhoneInput } from "../custom/phone-input";
import { DatePicker } from "../custom/date-picker";
import { SchemaForm } from "../custom/schema-form";

/**
 * PasswordInput, PhoneInput and DatePicker had English aria text with no way
 * to replace it ("Show password", "Select country", "Time", and the picker's
 * aria-label, "Date" since #1170). Each now takes the text as an optional prop
 * with an English default, and SchemaForm's widgets pass it from
 * `ui:options.labels`.
 */
async function settle() {
  // the SchemaForm date picker is lazy-loaded
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

describe("PasswordInput labels", () => {
  it("keeps the English defaults", async () => {
    render(<PasswordInput showGenerator />);
    expect(
      screen.getByRole("button", { name: "Show password" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Generate password" })
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect(
      screen.getByRole("button", { name: "Hide password" })
    ).toBeInTheDocument();
  });

  it("uses the labels passed in", async () => {
    render(
      <PasswordInput
        showGenerator
        labels={{ show: "Göster", hide: "Gizle", generate: "Oluştur" }}
      />
    );
    expect(screen.getByRole("button", { name: "Göster" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Oluştur" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Göster" }));
    expect(screen.getByRole("button", { name: "Gizle" })).toBeInTheDocument();
  });
});

describe("PhoneInput labels", () => {
  it("names the country select, in English by default", () => {
    render(<PhoneInput id="phone" />);
    expect(
      screen.getByRole("combobox", { name: "Select country" })
    ).toBeInTheDocument();
  });

  it("uses the label passed in", () => {
    render(<PhoneInput id="phone" labels={{ selectCountry: "Ülke seçin" }} />);
    expect(
      screen.getByRole("combobox", { name: "Ülke seçin" })
    ).toBeInTheDocument();
  });

  it("keeps the input's id and test id", () => {
    const { container } = render(
      <PhoneInput id="phone" labels={{ selectCountry: "Ülke seçin" }} />
    );
    const input = container.querySelector('[data-testid="phone"]');
    expect(input?.tagName).toBe("INPUT");
    expect(input?.id).toBe("phone");
  });
});

describe("DatePicker labels", () => {
  it("keeps the defaults", () => {
    render(<DatePicker id="due" useTime />);
    expect(screen.getByRole("group", { name: "Date" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Time" })).toBeInTheDocument();
  });

  it("uses the labels passed in", () => {
    render(
      <DatePicker
        id="due"
        useTime
        translations={{
          "DatePicker.from": "Başlangıç",
          "DatePicker.to": "Bitiş",
          "DatePicker.label": "Tarih",
          "DatePicker.time": "Saat",
        }}
      />
    );
    expect(screen.getByRole("group", { name: "Tarih" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Saat" })).toBeInTheDocument();
  });

  it("keeps the English time label when only the range words are passed", () => {
    render(
      <DatePicker
        id="due"
        useTime
        translations={{ "DatePicker.from": "Başlangıç", "DatePicker.to": "Bitiş" }}
      />
    );
    expect(screen.getByRole("group", { name: "Time" })).toBeInTheDocument();
  });
});

describe("SchemaForm widgets pass ui:options.labels", () => {
  it("password", () => {
    const schema: RJSFSchema = {
      type: "object",
      properties: { secret: { type: "string", title: "Secret" } },
    };
    render(
      <SchemaForm
        schema={schema}
        uiSchema={{
          secret: {
            "ui:widget": "password",
            "ui:showGenerator": true,
            "ui:options": {
              labels: { show: "Göster", hide: "Gizle", generate: "Oluştur" },
            },
          },
        }}
      />
    );
    expect(screen.getByRole("button", { name: "Göster" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Oluştur" })).toBeInTheDocument();
  });

  it.each(["phone", "phone-with-parse"])("%s", (widget) => {
    const schema: RJSFSchema = {
      type: "object",
      properties: { tel: { type: "string", title: "Phone" } },
    };
    render(
      <SchemaForm
        schema={schema}
        uiSchema={{
          tel: {
            "ui:widget": widget,
            "ui:options": { labels: { selectCountry: "Ülke seçin" } },
          },
        }}
      />
    );
    expect(
      screen.getByRole("combobox", { name: "Ülke seçin" })
    ).toBeInTheDocument();
  });

  it("date-time", async () => {
    const schema: RJSFSchema = {
      type: "object",
      properties: { at: { type: "string", format: "date-time", title: "At" } },
    };
    render(
      <SchemaForm
        schema={schema}
        uiSchema={{
          at: { "ui:options": { labels: { date: "Tarih", time: "Saat" } } },
        }}
      />
    );
    await settle();
    expect(screen.getByRole("group", { name: "Tarih" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Saat" })).toBeInTheDocument();
  });
});
