import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CountrySelector, type CountryItem } from "../custom/country-selector";

const countries: CountryItem[] = [
  { cultureName: "en", displayName: "English", flagIcon: "en" },
  { cultureName: "tr", displayName: "Türkçe", flagIcon: "tr" },
  { cultureName: "xx", displayName: "Other" },
];

describe("CountrySelector", () => {
  it("names the trigger with the English default label", () => {
    render(<CountrySelector countries={countries} />);
    expect(screen.getByRole("combobox", { name: "Country" })).toBeInTheDocument();
  });

  it("adds the selected country to the trigger's name and takes a label prop", () => {
    render(
      <CountrySelector countries={countries} defaultValue="tr" triggerLabel="Ülke" />
    );
    expect(
      screen.getByRole("combobox", { name: "Ülke Türkçe" })
    ).toBeInTheDocument();
  });

  it("marks the default value as selected when opened", async () => {
    render(<CountrySelector countries={countries} defaultValue="tr" />);
    await userEvent.click(screen.getByRole("combobox"));

    const turkish = await screen.findByRole("option", { name: /Türkçe/ });
    const english = screen.getByRole("option", { name: /English/ });
    expect(turkish).toHaveAttribute("aria-checked", "true");
    expect(turkish).toHaveAttribute("data-checked", "true");
    expect(english).toHaveAttribute("aria-checked", "false");
  });

  it("keeps the picked country and reports it", async () => {
    const onValueChange = jest.fn();
    render(
      <CountrySelector
        countries={countries}
        defaultValue="tr"
        onValueChange={onValueChange}
      />
    );
    await userEvent.click(screen.getByRole("combobox"));
    await userEvent.click(await screen.findByRole("option", { name: /English/ }));

    expect(onValueChange).toHaveBeenCalledWith("en");
    const trigger = screen.getByRole("combobox", { name: "Country English" });
    await userEvent.click(trigger);
    expect(
      await screen.findByRole("option", { name: /English/ })
    ).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("option", { name: /Türkçe/ })).toHaveAttribute(
      "aria-checked",
      "false"
    );
  });

  it("shows N/A for a country without a flag, and a replacement when passed", async () => {
    const { unmount } = render(<CountrySelector countries={countries} />);
    await userEvent.click(screen.getByRole("combobox"));
    expect(await screen.findByText("N/A")).toBeInTheDocument();
    unmount();

    render(<CountrySelector countries={countries} noFlagText="Yok" />);
    await userEvent.click(screen.getByRole("combobox"));
    expect(await screen.findByText("Yok")).toBeInTheDocument();
    expect(screen.queryByText("N/A")).not.toBeInTheDocument();
  });

  it("shows tooltipText in a tooltip on the trigger", async () => {
    render(<CountrySelector countries={countries} tooltipText="Pick a country" />);
    await userEvent.hover(screen.getByRole("combobox", { name: "Country" }));
    expect(
      (await screen.findAllByText("Pick a country")).length
    ).toBeGreaterThan(0);
  });
});
