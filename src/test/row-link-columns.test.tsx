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
  const nameUnderline = [
    "underline-offset-4",
    "group-hover/record-cell:underline",
    "group-focus-visible/record-cell:underline",
  ];
  /** A class of the cell's or the name's own that draws or styles an underline. */
  const underlines = (el: Element) =>
    classTokens(el).filter((token) => /underline|decoration/.test(token));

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

    it("underlines the name, not the cell, on the cell's hover and focus", () => {
      const container = cell({ ...form, badge: badge() });
      expect(underlines(container.firstElementChild!)).toEqual([]);
      expect(classTokens(container.firstElementChild!)).toContain(
        "group/record-cell",
      );
      const name = screen.getByText("Record");
      expect(classTokens(name)).toEqual(nameUnderline);
    });

    it.each([
      "block truncate max-w-40",
      "line-clamp-1",
    ])("keeps a text name inline under the cell's own %s", (classNames) => {
      const container = cell({
        ...form,
        badge: badge(),
        className: [{ className: classNames, conditions: [] }],
      });
      expect(classTokens(container.firstElementChild!)).toEqual(
        expect.arrayContaining(classNames.split(" ")),
      );
      const name = screen.getByText("Record");
      expect(name.tagName).toBe("SPAN");
      expect(classTokens(name).filter((t) => /flex|block/.test(t))).toEqual([]);
    });

    it("puts a name that is an element in an inline flex box", () => {
      const Icon = () => <svg data-testid="icon" />;
      cell({ ...form, badge: badge(), icon: { icon: Icon } });
      const name = screen.getByTestId("icon").parentElement!.parentElement!;
      expect(classTokens(name)).toEqual(["inline-flex", ...nameUnderline]);
    });
  });

  it.each(["", "   "])(
    "adds no element for the value %j beside a badge",
    (value) => {
      const container = cell({
        link,
        badge: badge(),
        row: { ...row, getValue: () => value } as unknown as Row<Item>,
      });
      expect(container.firstElementChild!.children).toHaveLength(1);
    },
  );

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
    expect(container.querySelector("[class*='record-cell']")).toBeNull();
    expect(container.textContent).toBe("NewRecord");
  });

  it.each([
    [
      "a faceted value",
      { faceted: [{ value: "Record", label: "Faceted" }] },
    ],
    ["custom content", { custom: { content: () => "Custom" } }],
  ])(
    "keeps the whole link's underline when %s replaces the badge",
    (_name, replacement) => {
      const container = cell({ link, badge: badge(), ...replacement });
      expect(badgeOf(container)).toBeNull();
      expect(underlines(container.firstElementChild!)).toEqual([
        "underline-offset-4",
        "hover:underline",
        "focus-visible:underline",
      ]);
    },
  );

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
