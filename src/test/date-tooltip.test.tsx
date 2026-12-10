import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import DateTooltip from "@ayasofyazilim-clomerce/ui/custom/date-tooltip";
import { formatToLocalizedDate } from "@ayasofyazilim-clomerce/ui/lib/format-date";

const date = "2026-12-10T10:00:00Z";
const localization = {
  lang: "tr",
  locale: "tr-TR",
  timeZone: "Europe/Istanbul",
};
const tenantDate = formatToLocalizedDate({
  localization,
  date,
  dateOptions: {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  },
  timeZone: localization.timeZone,
});

describe("DateTooltip", () => {
  it("reaches the date by keyboard and opens the breakdown on focus", async () => {
    const user = userEvent.setup();
    render(<DateTooltip date={date} localization={localization} />);

    await user.tab();
    const trigger = screen.getByRole("button", { name: tenantDate });
    expect(trigger).toHaveFocus();

    const tooltip = await screen.findByRole("tooltip");
    expect(tooltip).toHaveTextContent("UTC:");
    expect(tooltip).toHaveTextContent("Tenant:");
    expect(tooltip).toHaveTextContent("You:");
    expect(trigger).toHaveAttribute("aria-describedby", tooltip.id);
  });

  it("takes the row labels as props", async () => {
    const user = userEvent.setup();
    render(
      <DateTooltip
        date={date}
        localization={localization}
        labels={{ utc: "UTC'de:", tenant: "Kiracı:", user: "Siz:" }}
      />,
    );

    await user.tab();
    const tooltip = await screen.findByRole("tooltip");
    expect(tooltip).toHaveTextContent("UTC'de:");
    expect(tooltip).toHaveTextContent("Kiracı:");
    expect(tooltip).toHaveTextContent("Siz:");
    expect(tooltip).not.toHaveTextContent("Tenant:");
    expect(tooltip).not.toHaveTextContent("You:");
  });
});
