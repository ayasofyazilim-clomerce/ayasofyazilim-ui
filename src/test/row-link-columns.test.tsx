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

  const badge = (badgeClassName?: string) => ({
    values: [
      {
        label: "New",
        badgeClassName,
        conditions: [{ conditionAccessorKey: "name", when: () => true }],
      },
    ],
  });
  const link = { prefix: "/records" };
  const cell = (
    props: Partial<Parameters<typeof createCell<Item>>[0]> = {},
  ) =>
    render(
      <>
        {createCell<Item>({ accessorKey: "name", row, localization, ...props })}
      </>,
    ).container;
  const badgeOf = (container: HTMLElement) =>
    container.querySelector('[data-slot="badge"]')!;
  const hidden = [
    "hover:decoration-transparent",
    "focus-visible:decoration-transparent",
  ];

  describe.each([
    ["a link", { link }],
    ["the expand-row button", { expandRowTrigger: true }],
  ])("%s with a badge", (_name, form) => {
    it.each([
      ["a plain badge", "ml-auto"],
      ["a truncated badge", "block truncate max-w-16"],
      ["a line-clamped badge", "line-clamp-1 max-w-16 whitespace-normal"],
    ])("leaves %s's own markup alone", (_kind, className) => {
      const container = cell({ ...form, badge: badge(className) });
      const element = badgeOf(container);
      // The text sits in the badge itself, where `text-overflow` and `line-clamp` act on it.
      expect(element.innerHTML).toBe("New");
      expect(classTokens(element)).toEqual(
        expect.arrayContaining(className.split(" ")),
      );
      expect(element.parentElement).toBe(container.firstElementChild);
    });

    it("draws the underline under the name only", () => {
      const container = cell({ ...form, badge: badge() });
      const tokens = classTokens(container.firstElementChild!);
      expect(tokens).toEqual(
        expect.arrayContaining([
          ...hidden,
          "group/record-cell",
          "hover:underline",
        ]),
      );
      // It would be inherited by a badge's own underline.
      expect(tokens).not.toContain("underline-offset-4");
      expect(classTokens(screen.getByText("Record"))).toEqual(
        expect.arrayContaining([
          "underline-offset-4",
          "decoration-current",
          "group-hover/record-cell:[text-decoration-line:inherit]",
          "group-focus-visible/record-cell:[text-decoration-line:inherit]",
        ]),
      );
    });
  });

  it("adds no element for an empty value beside a badge", () => {
    const container = cell({
      link,
      badge: badge(),
      row: { ...row, getValue: () => "" } as unknown as Row<Item>,
    });
    expect(container.firstElementChild!.children).toHaveLength(1);
  });

  it.each([
    ["has no link", {}],
    [
      "does not meet the link's conditions",
      {
        link: {
          ...link,
          conditions: [{ conditionAccessorKey: "name", when: () => false }],
        },
      },
    ],
  ])("renders a badge cell as before when it %s", (_name, form) => {
    const container = cell({ ...form, badge: badge() });
    expect(badgeOf(container).innerHTML).toBe("New");
    expect(container.querySelector("span.flex")).toBeNull();
    expect(container.textContent).toBe("NewRecord");
  });

  it("keeps the whole link's underline when a faceted value replaces the badge", () => {
    const container = cell({
      link,
      badge: badge(),
      faceted: [{ value: "Record", label: "Faceted" }],
    });
    const tokens = classTokens(container.firstElementChild!);
    expect(tokens).toContain("underline-offset-4");
    expect(tokens).not.toContain(hidden[0]);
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
