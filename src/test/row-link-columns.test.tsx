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

  const badge = {
    values: [
      {
        label: "New",
        badgeClassName: "ml-auto",
        conditions: [{ conditionAccessorKey: "name", when: () => true }],
      },
    ],
  };

  it.each([
    ["a link", { link: { prefix: "/records" } }, "link"],
    ["the expand-row button", { expandRowTrigger: true }, "button"],
  ] as const)(
    "keeps a badge's text out of the underline in %s, the badge still the cell's own item",
    (_name, form, role) => {
      render(
        <>
          {createCell<Item>({
            accessorKey: "name",
            row,
            badge,
            localization,
            ...form,
          })}
        </>,
      );
      const text = screen.getByText("New");
      expect(classTokens(text)).toContain("inline-block");
      const element = text.closest('[data-slot="badge"]')!;
      expect(classTokens(element)).toContain("ml-auto");
      expect(element.parentElement).toBe(screen.getByRole(role));
    },
  );

  it.each([
    ["has no link", {}],
    [
      "does not meet the link's conditions",
      {
        link: {
          prefix: "/records",
          conditions: [{ conditionAccessorKey: "name", when: () => false }],
        },
      },
    ],
  ])("leaves the badge as it was in a cell that %s", (_name, form) => {
    const { container } = render(
      <>
        {createCell<Item>({
          accessorKey: "name",
          row,
          badge,
          localization,
          ...form,
        })}
      </>,
    );
    const element = container.querySelector('[data-slot="badge"]')!;
    expect(element.innerHTML).toBe("New");
    expect(element.parentElement).toBe(container.firstElementChild);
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
