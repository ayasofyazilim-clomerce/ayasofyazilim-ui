import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import FilterComponent, {
  type AsyncSelectType,
  type DateSelectType,
  type MultiSelectType,
} from "../custom/filter-component";

beforeAll(() => {
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.setPointerCapture = () => undefined;
  Element.prototype.releasePointerCapture = () => undefined;
  Element.prototype.scrollIntoView = () => undefined;
});

const dateSelect: DateSelectType[] = [
  {
    id: "created-at",
    title: "Created",
    value: "",
    onChange: jest.fn(),
    options: [{ label: "Last week", value: "last-week" }],
  },
];
const multiSelect: MultiSelectType[] = [
  {
    id: "status",
    title: "Status",
    value: [],
    onChange: jest.fn(),
    options: [{ label: "Open", value: "open" }],
  },
];
const asyncSelect: AsyncSelectType[] = [
  {
    id: "owner",
    title: "Owner",
    value: [],
    onChange: jest.fn(),
    fetchAction: async () => [],
  },
];

function renderFilters(
  props: Partial<ComponentProps<typeof FilterComponent>> = {}
) {
  return render(
    <FilterComponent
      dateSelect={dateSelect}
      multiSelect={multiSelect}
      asyncSelect={asyncSelect}
      onSubmit={jest.fn()}
      {...props}
    />
  );
}

describe("FilterComponent labels", () => {
  it("names each field's control with its title", () => {
    renderFilters();
    expect(screen.getByLabelText("Created")).toHaveAttribute("id", "created-at");
    expect(screen.getByLabelText("Status")).toHaveAttribute("id", "status");
    expect(screen.getByLabelText("Owner")).toHaveAttribute("id", "owner");
    expect(document.getElementById("refund-point")).toBeNull();
  });

  it("names the collapsible trigger with filtersText", () => {
    renderFilters({ filtersText: "Filtreler" });
    expect(
      screen.getByRole("button", { name: "Filtreler" })
    ).toHaveAttribute("aria-expanded", "true");
  });

  it("names the collapsible trigger Filters by default", () => {
    renderFilters();
    expect(
      screen.getByRole("button", { name: "Filters" })
    ).toBeInTheDocument();
  });

  it("shows Clear in the date field by default", async () => {
    renderFilters();
    await userEvent.click(screen.getByLabelText("Created"));
    expect(
      await screen.findByRole("button", { name: "Clear" })
    ).toBeInTheDocument();
  });

  it("uses clearText for the date field's clear button", async () => {
    renderFilters({ clearText: "Temizle" });
    await userEvent.click(screen.getByLabelText("Created"));
    expect(
      await screen.findByRole("button", { name: "Temizle" })
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Clear" })).toBeNull();
  });
});
