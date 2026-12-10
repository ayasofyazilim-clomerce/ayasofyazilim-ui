import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Command, CommandInput } from "../components/command";
import { Popover, PopoverContent } from "../components/popover";
import { Combobox } from "../custom/combobox";
import { CountrySelector } from "../custom/country-selector";
import { MultiSelect } from "../custom/multi-select";
import { Selectable } from "../custom/selectable";
import { TanstackTableFacetedFilter } from "../custom/tanstack-table/fields/tanstack-table-filter-faceted";
import { COMBOBOX_SURFACE } from "../lib/theme";

/**
 * The theme's menu options (Menu colour, appearance and accent) reach the comboboxes built from Popover + Command
 * through `COMBOBOX_SURFACE`: a popover that holds a Command list. A plain popover has no list and keeps its look.
 */
jest.mock("../hooks/use-media-query", () => ({
  useMediaQuery: () => true,
}));

/** The selector of the translucent rule that clears the Command's own background. */
const COMBOBOX_COMMAND = `${COMBOBOX_SURFACE} [data-slot="command"]`;

const popover = () => {
  const found = document.querySelector('[data-slot="popover-content"]');
  if (!found) throw new Error("no open popover");
  return found;
};

const items = [
  { id: "1", name: "One" },
  { id: "2", name: "Two" },
];

describe("COMBOBOX_SURFACE", () => {
  it("is a popover that holds a Command list", () => {
    expect(COMBOBOX_SURFACE).toBe(
      '[data-slot="popover-content"]:has([data-slot="command-list"])',
    );
  });

  it.each([
    [
      "Combobox",
      () => (
        <Combobox<(typeof items)[number]>
          list={items}
          selectIdentifier="id"
          selectLabel="name"
        />
      ),
      () => screen.getByRole("combobox"),
    ],
    [
      "MultiSelect",
      () => (
        <MultiSelect
          options={items.map(({ id, name }) => ({ value: id, label: name }))}
        />
      ),
      () => screen.getByRole("button"),
    ],
    [
      "Selectable",
      () => (
        <Selectable<(typeof items)[number]>
          options={items}
          getKey={(item) => item.id}
          getLabel={(item) => item.name}
          onChange={() => {}}
        />
      ),
      () => screen.getByRole("button"),
    ],
    [
      // Its list sits inside a ScrollArea, deeper than a direct child.
      "CountrySelector",
      () => (
        <CountrySelector
          countries={[{ cultureName: "en", displayName: "English" }]}
        />
      ),
      () => screen.getByRole("combobox"),
    ],
  ])("matches the open %s popover", async (_name, ui, trigger) => {
    render(ui());
    await userEvent.click(trigger());

    expect(popover().matches(COMBOBOX_SURFACE)).toBe(true);
    expect(
      popover().querySelector('[data-slot="command"]')?.matches(COMBOBOX_COMMAND),
    ).toBe(true);
  });

  it("does not match a plain popover", () => {
    render(
      <Popover open>
        <PopoverContent>Some help text</PopoverContent>
      </Popover>,
    );

    expect(popover().matches(COMBOBOX_SURFACE)).toBe(false);
    expect(document.querySelectorAll(COMBOBOX_SURFACE)).toHaveLength(0);
  });

  it("does not match a popover whose Command has no list, such as a search box", () => {
    render(
      <Popover open>
        <PopoverContent>
          <Command>
            <CommandInput placeholder="Search" />
          </Command>
        </PopoverContent>
      </Popover>,
    );

    expect(popover().matches(COMBOBOX_SURFACE)).toBe(false);
    expect(document.querySelectorAll(COMBOBOX_COMMAND)).toHaveLength(0);
  });
});

/**
 * With the bold menu accent a highlighted row is `primary`, the colour of the option check boxes, so a box on that row
 * vanished. On the highlighted row (`data-selected="true"`, set by cmdk) the box now takes the row's colours.
 */
describe("option check boxes on a highlighted row", () => {
  const boxes = () =>
    [...popover().querySelectorAll('[data-slot="command-item"]')]
      .map((item) => item.querySelector("svg")?.parentElement)
      .filter((box): box is HTMLElement => !!box?.className.includes("border"));

  function expectHighlightColours(checked: boolean[]) {
    const found = boxes();
    expect(found.map((box) => box.className.includes("bg-primary"))).toEqual(
      checked,
    );
    for (const box of found) {
      expect(box).toHaveClass(
        "border-primary",
        "in-data-[selected=true]:border-accent-foreground",
      );
      if (box.classList.contains("bg-primary")) {
        expect(box).toHaveClass(
          "in-data-[selected=true]:bg-accent-foreground",
          "in-data-[selected=true]:text-accent",
        );
      }
    }
  }

  it("follow the row in MultiSelect", async () => {
    render(
      <MultiSelect
        options={items.map(({ id, name }) => ({ value: id, label: name }))}
        defaultValue={["2"]}
      />,
    );
    await userEvent.click(screen.getByRole("button", { expanded: false }));

    // "(Select all)", then One and Two.
    expectHighlightColours([false, false, true]);
  });

  it("follow the row in the faceted table filter", async () => {
    render(
      <TanstackTableFacetedFilter
        accessorKey="status"
        title="Status"
        options={items.map(({ id, name }) => ({ value: id, label: name }))}
        params={new URLSearchParams("status=1")}
        onFilter={() => {}}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: /Status/ }));

    expectHighlightColours([true, false]);
  });
});
