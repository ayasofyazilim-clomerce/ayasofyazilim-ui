import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Combobox } from "../custom/combobox";

/** The field label names the trigger, and link icons have a name (#1177). */
let isDesktop = true;
jest.mock("../hooks/use-media-query", () => ({
  useMediaQuery: () => isDesktop,
}));

type Country = { id: string; name: string };

const countries: Country[] = [
  { id: "tr", name: "Turkey" },
  { id: "de", name: "Germany" },
];

function renderCombobox(
  props: Partial<React.ComponentProps<typeof Combobox<Country>>> = {}
) {
  return render(
    <Combobox<Country>
      list={countries}
      selectIdentifier="id"
      selectLabel="name"
      label="Country"
      {...props}
    />
  );
}

beforeEach(() => {
  isDesktop = true;
});

describe("Combobox accessible names", () => {
  it("names the desktop trigger after its label, with or without an id", () => {
    const { unmount } = renderCombobox({ id: "country" });
    expect(
      screen.getByRole("combobox", { name: "Country" })
    ).toBeInTheDocument();
    unmount();

    renderCombobox();
    expect(
      screen.getByRole("combobox", { name: "Country" })
    ).toBeInTheDocument();
  });

  it("keeps the required asterisk out of the name and marks the trigger required", () => {
    renderCombobox({ id: "country", required: true });
    const trigger = screen.getByRole("combobox", { name: "Country" });
    expect(trigger).toHaveAttribute("aria-required", "true");
  });

  it("names the mobile trigger after its label and current value", () => {
    isDesktop = false;
    renderCombobox({ id: "country", value: countries[1] });
    expect(
      screen.getByRole("button", { name: "Country Germany" })
    ).toBeInTheDocument();
  });

  it("leaves the trigger unlabelled by aria-labelledby when there is no label", () => {
    renderCombobox({ id: "country", label: undefined });
    expect(screen.getByRole("combobox")).not.toHaveAttribute(
      "aria-labelledby"
    );
  });

  it('names link icons "Open" by default', async () => {
    renderCombobox({
      id: "country",
      value: countries[0],
      link: { id: { linkBuilder: (item) => `/countries/${item.id}` } },
    });
    expect(screen.getByRole("link", { name: "Open" })).toHaveAttribute(
      "href",
      "/countries/tr"
    );

    await userEvent.click(screen.getByRole("combobox", { name: "Country" }));
    const option = await screen.findByRole("option", { name: /Germany/ });
    expect(option.querySelector("a")).toHaveAccessibleName("Open");
  });

  it("names link icons with the label passed in, else the tooltip", () => {
    const { unmount } = renderCombobox({
      value: countries[0],
      link: {
        id: {
          linkBuilder: (item) => `/countries/${item.id}`,
          label: "Ülkeyi aç",
        },
      },
    });
    expect(
      screen.getByRole("link", { name: "Ülkeyi aç" })
    ).toBeInTheDocument();
    unmount();

    renderCombobox({
      value: countries[0],
      link: {
        id: {
          linkBuilder: (item) => `/countries/${item.id}`,
          tooltip: "Open details",
        },
      },
    });
    expect(
      screen.getByRole("link", { name: "Open details" })
    ).toBeInTheDocument();
  });
});
