import { render, screen } from "@testing-library/react";
import type { Row } from "@tanstack/react-table";
import { createCell } from "../custom/tanstack-table/utils/columns-by-row-data";

type Item = { name: string };

const row = {
  original: { name: "Record" },
  getValue: () => "Record",
  getToggleExpandedHandler: () => () => {},
} as unknown as Row<Item>;

const localization = { locale: "en", timeZone: "UTC", lang: "en" };

const underline = [
  "underline-offset-4",
  "hover:underline",
  "focus-visible:underline",
];

const classTokens = (el: Element) =>
  (el.getAttribute("class") ?? "").split(/\s+/);

describe("record names in a column built from row data", () => {
  it("underlines the link on hover and keyboard focus", () => {
    render(
      <>
        {createCell<Item>({
          accessorKey: "name",
          row,
          link: { prefix: "/records" },
          localization,
        })}
      </>,
    );
    const link = screen.getByRole("link", { name: "Record" });
    expect(classTokens(link)).toEqual(
      expect.arrayContaining(["font-medium", "text-link", ...underline]),
    );
  });

  it("keeps a badge out of the underline, in a span of its own", () => {
    render(
      <>
        {createCell<Item>({
          accessorKey: "name",
          row,
          link: { prefix: "/records" },
          badge: {
            values: [
              {
                label: "New",
                conditions: [
                  { conditionAccessorKey: "name", when: () => true },
                ],
              },
            ],
          },
          localization,
        })}
      </>,
    );
    const badge = screen.getByText("New");
    const wrapper = badge.parentElement!;
    expect(wrapper.tagName).toBe("SPAN");
    // A class could make the span a flex box, which would hand the underline on to the badge.
    expect(wrapper.getAttribute("class")).toBeNull();
    expect(wrapper.parentElement).toBe(screen.getByRole("link"));
  });

  it("underlines the expand-row button the same way", () => {
    render(
      <>
        {createCell<Item>({
          accessorKey: "name",
          row,
          expandRowTrigger: true,
          localization,
        })}
      </>,
    );
    const button = screen.getByRole("button", { name: "Record" });
    expect(classTokens(button)).toEqual(
      expect.arrayContaining(["font-medium", "text-link", ...underline]),
    );
  });
});
